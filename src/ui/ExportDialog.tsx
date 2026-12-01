import { AlertTriangle, ArrowDown, ArrowUp, GripVertical, X } from 'lucide-react';
import { useMemo, useRef, useState, type DragEvent } from 'react';
import type { Design } from '../engine/design';
import { buildScene } from '../engine/layouts';
import { SIZES } from '../engine/sizes';
import {
  download,
  ExportCancelled,
  exportAllSizes,
  exportCarousel,
  exportDesign,
  exportFilename,
  exportPixelSize,
  UnsupportedFormatError,
  type CarouselSize,
  type ExportAssets,
  type ExportFormat,
  type ExportResult,
  type ExportScale,
  type SizeTarget,
} from '../render/export';
import type { FontAssets } from '../render/fonts';
import { useEditor, visibleDesigns } from '../store/editor';
import { AppDialog, Badge, Button, cx, Segmented } from './primitives';
import { ensureFontsFor, useScene, useUi } from './state';
import { Thumb } from './Thumb';

type Mode = 'single' | 'all' | 'carousel';
const FORMAT_LABEL: Record<ExportFormat, string> = { png: 'PNG', jpeg: 'JPEG', webp: 'WebP', svg: 'SVG' };
export const MAX_SLIDES = 20;

async function assetsFor(design: Design, fonts: FontAssets): Promise<ExportAssets> {
  const ed = useEditor.getState();
  const [imageBlob, logoBlob] = await Promise.all([ed.getImageBlob(design), ed.getLogoBlob(design)]);
  return { fonts, imageBlob, logoBlob };
}

export function ExportDialog() {
  const open = useUi((s) => s.dialog === 'export');
  const current = useEditor((s) => s.current);
  const designs = useEditor((s) => s.designs);
  const fonts = useUi((s) => s.fonts);
  const scene = useScene(current);
  const [mode, setMode] = useState<Mode>('single');
  const [format, setFormat] = useState<ExportFormat>('png');
  const [scale, setScale] = useState<ExportScale>(2);
  const [maxBytes, setMaxBytes] = useState<SizeTarget>(null);
  const [carouselSize, setCarouselSize] = useState<CarouselSize>('portrait');
  const [picked, setSlides] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const lossy = format === 'jpeg' || format === 'webp';
  const open$ = scene?.warnings.filter((w) => w.severity === 'warning') ?? [];
  const live = useMemo(() => visibleDesigns(designs), [designs]);
  // The deck starts with the current design until the user changes it.
  const slides = useMemo(() => picked ?? (current ? [current.id] : []), [picked, current]);
  // Stable across renders so slide checks are measured only when the deck or its designs change.
  const slideDesigns = useMemo(() => {
    const byId = new Map(live.map((d) => [d.id, d]));
    return slides.map((id) => byId.get(id)).filter((d): d is Design => !!d);
  }, [slides, live]);

  // Checks for "all sizes" (each size separately) and for each carousel slide at the deck size.
  const allSizeIssues = useMemo(() => {
    if (!fonts || !current || mode !== 'all') return 0;
    return Object.keys(SIZES).filter((s) => buildScene({ ...current, sizeId: s as Design['sizeId'] }, fonts.measurer).warnings.some((w) => w.severity === 'warning')).length;
  }, [fonts, current, mode]);
  const slideIssues = useMemo(() => {
    if (!fonts || mode !== 'carousel') return new Map<string, number>();
    return new Map(slideDesigns.map((d) => [d.id, buildScene({ ...d, sizeId: carouselSize }, fonts.measurer).warnings.filter((w) => w.severity === 'warning').length]));
  }, [fonts, mode, slideDesigns, carouselSize]);
  const issueCount = mode === 'single' ? open$.length : mode === 'all' ? allSizeIssues : [...slideIssues.values()].filter((n) => n > 0).length;

  function onOpenChange(next: boolean) {
    if (!next && busy) abort.current?.abort();
    useUi.getState().setDialog(next ? 'export' : null);
    if (next) {
      setNote(null);
      setError(null);
    }
  }

  async function run() {
    if (!current || !fonts || busy) return;
    const controller = new AbortController();
    abort.current = controller;
    setBusy({ done: 0, total: 1 });
    setError(null);
    setNote(null);
    const control = { signal: controller.signal, onProgress: (done: number, total: number) => setBusy({ done, total }) };
    try {
      let out: ExportResult;
      const opts = { format, scale, maxBytes: lossy ? maxBytes : null };
      if (mode === 'carousel') {
        if (slideDesigns.length === 0) throw new Error('Add at least one design to the carousel.');
        await ensureFontsFor(slideDesigns);
        const items = await Promise.all(slideDesigns.map(async (design) => ({ design, assets: await assetsFor(design, fonts) })));
        out = await exportCarousel(items, carouselSize, current.name, control);
      } else {
        await ensureFontsFor([current]);
        const assets = await assetsFor(current, fonts);
        out = mode === 'all' ? await exportAllSizes(current, assets, opts, control) : await exportDesign(current, assets, opts);
      }
      download(out.blob, out.filename);
      useUi.getState().announce(`Exported ${out.filename}`);
      if (out.note) setNote(out.note);
      else useUi.getState().setDialog(null);
    } catch (e) {
      if (e instanceof ExportCancelled) setNote('Export cancelled. Nothing was downloaded.');
      else if (e instanceof UnsupportedFormatError) setError(`${e.message} Try PNG or JPEG.`);
      else setError(`Export failed: ${(e as Error).message}. Try again, or export SVG instead.`);
    } finally {
      setBusy(null);
      abort.current = null;
    }
  }

  const px = current ? exportPixelSize(current, format, scale) : null;
  const action = mode === 'carousel' ? 'Download PDF' : mode === 'all' ? `Download ZIP (${FORMAT_LABEL[format]})` : `Download ${FORMAT_LABEL[format]}`;

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Export"
      description="Files are rendered in your browser from the same layout as the preview."
      width="md:max-w-xl"
      footer={
        <>
          {busy && (
            <span className="mr-auto text-xs text-fg-2" role="status">
              Rendering {Math.min(busy.done + 1, busy.total)} of {busy.total}…
            </span>
          )}
          {busy ? (
            <Button variant="secondary" onClick={() => abort.current?.abort()} disabled={mode === 'single'}>
              Cancel
            </Button>
          ) : (
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          )}
          <Button variant="primary" onClick={run} disabled={!!busy || (mode === 'carousel' && slideDesigns.length === 0)}>
            {busy ? 'Exporting…' : issueCount > 0 ? `${action} anyway` : action}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented<Mode>
          label="What to export"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'single', label: 'This size', content: 'This size' },
            { value: 'all', label: 'All 4 sizes (ZIP)', content: 'All sizes (ZIP)' },
            { value: 'carousel', label: 'Carousel PDF', content: 'Carousel PDF' },
          ]}
        />

        {mode !== 'carousel' ? (
          <>
            <Field label="Format">
              <Segmented<ExportFormat>
                label="Format"
                value={format}
                onChange={setFormat}
                options={(['png', 'jpeg', 'webp', 'svg'] as const).map((f) => ({ value: f, label: FORMAT_LABEL[f] }))}
              />
            </Field>
            <Field label="Scale">
              <Segmented
                label="Scale"
                value={String(scale) as '1' | '2'}
                onChange={(v) => setScale(Number(v) as ExportScale)}
                options={[
                  { value: '1', label: '1×', disabled: format === 'svg' },
                  { value: '2', label: '2×', disabled: format === 'svg' },
                ]}
              />
            </Field>
            {lossy && (
              <Field label="Max file size">
                <Segmented
                  label="Max file size"
                  value={String(maxBytes ?? 'off')}
                  onChange={(v) => setMaxBytes(v === 'off' ? null : (Number(v) as SizeTarget))}
                  options={[
                    { value: 'off', label: 'No limit', content: 'Off' },
                    { value: '1000000', label: '1 MB' },
                    { value: '500000', label: '500 KB' },
                    { value: '200000', label: '200 KB' },
                  ]}
                />
              </Field>
            )}
            {px && current && (
              <dl className="rounded-lg bg-sunken px-3 py-2 font-mono text-xs text-fg-2">
                {mode === 'single' ? (
                  <>
                    <div className="flex justify-between gap-3">
                      <dt>Pixels</dt>
                      <dd className="text-fg" data-testid="export-pixels">
                        {px.width} × {px.height}
                        {format === 'svg' ? ' (vector)' : ''}
                      </dd>
                    </div>
                    <div className="mt-1 flex min-w-0 gap-3">
                      <dt className="sr-only">File name</dt>
                      <dd className="truncate" title={exportFilename(current, format, scale)}>
                        {exportFilename(current, format, scale)}
                      </dd>
                    </div>
                  </>
                ) : (
                  <div>
                    <dt className="sr-only">Files</dt>
                    <dd>
                    4 files:{' '}
                    {Object.values(SIZES)
                      .map((s) => `${s.width * (format === 'svg' ? 1 : scale)}×${s.height * (format === 'svg' ? 1 : scale)}`)
                      .join(', ')}
                    </dd>
                  </div>
                )}
              </dl>
            )}
            {format === 'svg' && <p className="text-xs text-fg-2">SVG files embed the fonts (and any image or logo) so they open correctly on their own.</p>}
            {format === 'jpeg' && <p className="text-xs text-fg-2">JPEG has no transparency; cards always have a solid or gradient background, so nothing is lost.</p>}
          </>
        ) : (
          <CarouselPicker designs={live} slides={slides} setSlides={setSlides} size={carouselSize} setSize={setCarouselSize} issues={slideIssues} />
        )}

        {issueCount > 0 && (
          <div className="flex items-start gap-2 rounded-lg bg-warn-bg px-3 py-2.5 text-[13px] text-warn-fg">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              {mode === 'single' && `${issueCount} check${issueCount === 1 ? '' : 's'} still open: ${open$[0]!.message}`}
              {mode === 'all' && `${issueCount} of 4 sizes have open checks.`}
              {mode === 'carousel' && `${issueCount} slide${issueCount === 1 ? ' has' : 's have'} open checks at this page size.`}
              <div className="mt-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-7 text-xs"
                  onClick={() => {
                    useUi.setState({ checksOpen: true, rightOpen: true, view: mode === 'all' ? 'all' : 'editor' });
                    useUi.getState().setDialog(null);
                  }}
                >
                  Review issues
                </Button>
              </div>
            </div>
          </div>
        )}
        {note && (
          <p role="status" className="rounded-lg bg-raised px-3 py-2 text-xs" data-testid="export-note">
            {note}
          </p>
        )}
        {error && (
          <p role="alert" className="text-xs text-err">
            {error}
          </p>
        )}
      </div>
    </AppDialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-[13px] font-medium">{label}</span>
      {children}
    </div>
  );
}

function CarouselPicker({
  designs,
  slides,
  setSlides,
  size,
  setSize,
  issues,
}: {
  designs: Design[];
  slides: string[];
  setSlides(s: string[]): void;
  size: CarouselSize;
  setSize(s: CarouselSize): void;
  issues: Map<string, number>;
}) {
  const [dragId, setDragId] = useState<string | null>(null);
  const byId = new Map(designs.map((d) => [d.id, d]));
  const shown = slides.filter((id) => byId.has(id));
  const unpicked = designs.filter((d) => !shown.includes(d.id));
  const move = (i: number, d: -1 | 1) => {
    const next = [...shown];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j]!, next[i]!];
    setSlides(next);
  };
  const remove = (id: string) => setSlides(shown.filter((s) => s !== id));
  const onDrop = (e: DragEvent, targetId: string) => {
    e.preventDefault();
    if (!dragId || dragId === targetId) return;
    const next = shown.filter((s) => s !== dragId);
    next.splice(next.indexOf(targetId), 0, dragId);
    setSlides(next);
    setDragId(null);
  };
  return (
    <div className="space-y-3">
      <Field label="Page size">
        <Segmented<CarouselSize>
          label="Carousel page size"
          value={size}
          onChange={setSize}
          options={[
            { value: 'portrait', label: '4:5, 1080 by 1350', content: '4:5' },
            { value: 'square', label: '1:1, 1080 by 1080', content: '1:1' },
          ]}
        />
      </Field>
      <div>
        <p className="mb-1.5 text-[13px] font-medium">
          Slides in order <span className="font-mono text-xs text-fg-2">({shown.length}/{MAX_SLIDES})</span>
        </p>
        {shown.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line p-4 text-center text-xs text-fg-2">Add at least one design below.</p>
        ) : (
          <ol className="flex gap-2 overflow-x-auto pb-2" aria-label="Carousel slides">
            {shown.map((id, i) => {
              const d = byId.get(id)!;
              const n = issues.get(id) ?? 0;
              return (
                <li
                  key={id}
                  draggable
                  onDragStart={() => setDragId(id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => onDrop(e, id)}
                  onDragEnd={() => setDragId(null)}
                  className={cx('w-28 shrink-0 rounded-lg border bg-sunken p-1.5', dragId === id ? 'border-accent opacity-60' : 'border-line')}
                >
                  <div className="mb-1 flex items-center justify-between text-[11px] text-fg-2">
                    <span className="inline-flex items-center gap-0.5 font-mono">
                      <GripVertical size={12} aria-hidden="true" />
                      {i + 1}
                    </span>
                    {n > 0 ? <Badge tone="warn">{n}</Badge> : <Badge tone="ok">ok</Badge>}
                  </div>
                  <Thumb design={d} sizeId={size} />
                  <p className="mt-1 truncate text-[11px]" title={d.name}>
                    {d.name || 'Untitled'}
                  </p>
                  <div className="mt-1 flex justify-between">
                    <button type="button" aria-label={`Move ${d.name} up`} disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1 text-fg-2 hover:bg-raised disabled:opacity-30">
                      <ArrowUp size={12} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${d.name} down`}
                      disabled={i === shown.length - 1}
                      onClick={() => move(i, 1)}
                      className="rounded p-1 text-fg-2 hover:bg-raised disabled:opacity-30"
                    >
                      <ArrowDown size={12} />
                    </button>
                    <button type="button" aria-label={`Remove ${d.name} from carousel`} onClick={() => remove(id)} className="rounded p-1 text-fg-2 hover:bg-raised hover:text-err">
                      <X size={12} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        <p className="text-[11px] text-fg-2">Drag to reorder, or use the arrow buttons. Badges show open checks at {SIZES[size].width}×{SIZES[size].height}.</p>
      </div>
      {unpicked.length > 0 && (
        <div>
          <p className="mb-1 text-[13px] font-medium">Add a design</p>
          <ul className="scroll-panel max-h-40 space-y-0.5 overflow-y-auto rounded-lg border border-line p-1">
            {unpicked.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  onClick={() => setSlides([...shown, d.id])}
                  disabled={shown.length >= MAX_SLIDES}
                  className="w-full truncate rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-raised disabled:opacity-40"
                >
                  + {d.name || 'Untitled'}
                </button>
              </li>
            ))}
          </ul>
          {shown.length >= MAX_SLIDES && <p className="mt-1 text-xs text-warn-fg">A carousel can have up to {MAX_SLIDES} slides.</p>}
        </div>
      )}
    </div>
  );
}
