import * as Popover from '@radix-ui/react-popover';
import { ArrowDown, ArrowUp, Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Design } from '../engine/design';
import { buildScene } from '../engine/layouts';
import { SIZES } from '../engine/sizes';
import {
  download,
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
import { useEditor } from '../store/editor';
import { popoverClass, primaryButton, Row, segment } from './controls';
import { RadioGroup } from './RadioGroup';
import { ensureFontsFor, useScene, useUi } from './state';

type Mode = 'single' | 'all' | 'carousel';

const FORMAT_LABEL: Record<ExportFormat, string> = { png: 'PNG', jpeg: 'JPEG', webp: 'WebP', svg: 'SVG' };
const MAX_SLIDES = 20;

async function assetsFor(design: Design, fonts: FontAssets): Promise<ExportAssets> {
  const ed = useEditor.getState();
  const [imageBlob, logoBlob] = await Promise.all([ed.getImageBlob(design), ed.getLogoBlob(design)]);
  return { fonts, imageBlob, logoBlob };
}

export function ExportPopover() {
  const open = useUi((s) => s.exportOpen);
  const setOpen = useUi((s) => s.setExportOpen);
  const current = useEditor((s) => s.current);
  const designs = useEditor((s) => s.designs);
  const scene = useScene(current);
  const fonts = useUi((s) => s.fonts);
  const [mode, setMode] = useState<Mode>('single');
  const [format, setFormat] = useState<ExportFormat>('png');
  const [scale, setScale] = useState<ExportScale>(2);
  const [maxBytes, setMaxBytes] = useState<SizeTarget>(null);
  const [carouselSize, setCarouselSize] = useState<CarouselSize>('portrait');
  const [slides, setSlides] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const warnings = scene?.warnings.filter((w) => w.severity === 'warning').length ?? 0;
  const lossy = format === 'jpeg' || format === 'webp';
  const slideDesigns = slides.map((id) => designs.find((d) => d.id === id)).filter((d): d is Design => !!d);

  const slideWarnings = useMemo(() => {
    if (!fonts || mode !== 'carousel') return 0;
    return slideDesigns.filter((d) => buildScene({ ...d, sizeId: carouselSize }, fonts.measurer).warnings.some((w) => w.severity === 'warning'))
      .length;
  }, [fonts, mode, slideDesigns, carouselSize]);

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setNote(null);
      setError(null);
      if (current && slides.length === 0) setSlides([current.id]);
    }
  }

  async function run() {
    if (!current || !fonts) return;
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      let out: ExportResult;
      const opts = { format, scale, maxBytes: lossy ? maxBytes : null };
      if (mode === 'carousel') {
        if (slideDesigns.length === 0) throw new Error('Pick at least one design for the carousel.');
        await ensureFontsFor(slideDesigns);
        const items = await Promise.all(slideDesigns.map(async (design) => ({ design, assets: await assetsFor(design, fonts) })));
        out = await exportCarousel(items, carouselSize, current.name);
      } else {
        await ensureFontsFor([current]);
        const assets = await assetsFor(current, fonts);
        out = mode === 'all' ? await exportAllSizes(current, assets, opts) : await exportDesign(current, assets, opts);
      }
      download(out.blob, out.filename);
      useUi.getState().announce(`Exported ${out.filename}`);
      if (out.note) setNote(out.note);
      else setOpen(false);
    } catch (e) {
      if (e instanceof UnsupportedFormatError) setError(`${e.message} Try PNG or JPEG.`);
      else if (format === 'png' && mode !== 'carousel') setError('PNG export failed in this browser. Try again, or export SVG instead.');
      else setError(`Export failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  const px = current ? exportPixelSize(current, format, scale) : null;
  const label =
    mode === 'carousel' ? 'Download PDF' : mode === 'all' ? `Download ZIP (${FORMAT_LABEL[format]})` : `Download ${FORMAT_LABEL[format]}`;

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>
        <button
          type="button"
          disabled={!current || !fonts}
          className="ml-1 inline-flex h-9 shrink-0 items-center gap-2 rounded-md bg-ink px-2.5 text-sm font-medium text-white hover:bg-ink/90 disabled:opacity-50 sm:px-3.5"
        >
          <Download size={16} aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Export</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} className={`${popoverClass} w-[22rem]`} aria-label="Export">
          <h2 className="mb-3 text-sm font-semibold">Export</h2>
          <div className="space-y-3">
            <RadioGroup<Mode>
              label="What to export"
              value={mode}
              onChange={setMode}
              className="grid grid-cols-3 gap-1"
              itemClassName={(sel) => `${segment(sel)} text-xs`}
              options={[
                { value: 'single', label: 'This size', content: 'This size' },
                { value: 'all', label: 'All 4 sizes (ZIP)', content: 'All sizes' },
                { value: 'carousel', label: 'Carousel PDF', content: 'Carousel' },
              ]}
            />

            {mode !== 'carousel' ? (
              <>
                <Row label="Format">
                  <RadioGroup<ExportFormat>
                    label="Format"
                    value={format}
                    onChange={setFormat}
                    className="flex gap-1"
                    itemClassName={segment}
                    options={(['png', 'jpeg', 'webp', 'svg'] as const).map((f) => ({ value: f, label: FORMAT_LABEL[f], content: FORMAT_LABEL[f] }))}
                  />
                </Row>
                <Row label="Scale">
                  <RadioGroup
                    label="Scale"
                    value={String(scale) as '1' | '2'}
                    onChange={(v) => setScale(Number(v) as ExportScale)}
                    className="flex gap-1"
                    itemClassName={segment}
                    options={[
                      { value: '1', label: '1×', content: '1×', disabled: format === 'svg' },
                      { value: '2', label: '2×', content: '2×', disabled: format === 'svg' },
                    ]}
                  />
                </Row>
                {lossy && (
                  <Row label="Max file size">
                    <RadioGroup
                      label="Max file size"
                      value={String(maxBytes ?? 'off')}
                      onChange={(v) => setMaxBytes(v === 'off' ? null : (Number(v) as SizeTarget))}
                      className="flex gap-1"
                      itemClassName={(s) => `${segment(s)} px-2 text-xs`}
                      options={[
                        { value: 'off', label: 'No limit', content: 'Off' },
                        { value: '1000000', label: '1 MB', content: '1 MB' },
                        { value: '500000', label: '500 KB', content: '500 KB' },
                        { value: '200000', label: '200 KB', content: '200 KB' },
                      ]}
                    />
                  </Row>
                )}
                {px && current && (
                  <dl className="rounded-md bg-paste px-3 py-2 font-mono text-xs text-muted">
                    {mode === 'single' ? (
                      <>
                        <div className="flex justify-between">
                          <dt>Pixels</dt>
                          <dd className="text-ink" data-testid="export-pixels">
                            {px.width} × {px.height}
                            {format === 'svg' ? ' (vector)' : ''}
                          </dd>
                        </div>
                        <div className="mt-1 truncate" title={exportFilename(current, format, scale)}>
                          {exportFilename(current, format, scale)}
                        </div>
                      </>
                    ) : (
                      <div>
                        4 files:{' '}
                        {Object.values(SIZES)
                          .map((s) => `${s.width * (format === 'svg' ? 1 : scale)}×${s.height * (format === 'svg' ? 1 : scale)}`)
                          .join(', ')}
                      </div>
                    )}
                  </dl>
                )}
                {mode === 'single' && warnings > 0 && (
                  <p className="rounded-md bg-warn-bg px-3 py-2 text-xs text-warn-fg">
                    {warnings} check{warnings === 1 ? '' : 's'} still open. You can export anyway.
                  </p>
                )}
                {mode === 'all' && (
                  <p className="text-xs text-muted">Text is re-fitted for each size; check each size before posting.</p>
                )}
              </>
            ) : (
              <CarouselPicker
                designs={designs}
                slides={slides}
                setSlides={setSlides}
                size={carouselSize}
                setSize={setCarouselSize}
                warnings={slideWarnings}
              />
            )}

            {note && (
              <p role="status" className="rounded-md bg-paste px-3 py-2 text-xs" data-testid="export-note">
                {note}
              </p>
            )}
            {error && (
              <p role="alert" className="text-xs text-err">
                {error}
              </p>
            )}
            <button type="button" onClick={run} disabled={busy || (mode === 'carousel' && slides.length === 0)} className={primaryButton}>
              {busy ? 'Exporting…' : label}
            </button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function CarouselPicker({
  designs,
  slides,
  setSlides,
  size,
  setSize,
  warnings,
}: {
  designs: Design[];
  slides: string[];
  setSlides(s: string[]): void;
  size: CarouselSize;
  setSize(s: CarouselSize): void;
  warnings: number;
}) {
  const move = (i: number, d: -1 | 1) => {
    const next = [...slides];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j]!, next[i]!];
    setSlides(next);
  };
  const toggle = (id: string) =>
    setSlides(slides.includes(id) ? slides.filter((s) => s !== id) : slides.length < MAX_SLIDES ? [...slides, id] : slides);
  const unpicked = designs.filter((d) => !slides.includes(d.id));
  const byId = new Map(designs.map((d) => [d.id, d]));

  return (
    <div className="space-y-3">
      <Row label="Page size">
        <RadioGroup<CarouselSize>
          label="Carousel page size"
          value={size}
          onChange={setSize}
          className="flex gap-1"
          itemClassName={segment}
          options={[
            { value: 'portrait', label: '4:5, 1080 by 1350', content: '4:5' },
            { value: 'square', label: '1:1, 1080 by 1080', content: '1:1' },
          ]}
        />
      </Row>
      <div>
        <p className="mb-1 text-xs font-medium text-muted">
          Slides in order ({slides.length}/{MAX_SLIDES})
        </p>
        <ol className="space-y-1" aria-label="Carousel slides">
          {slides.map((id, i) => {
            const d = byId.get(id);
            if (!d) return null;
            return (
              <li key={id} className="flex items-center gap-1 rounded-md bg-white px-2 py-1 text-sm ring-1 ring-hair">
                <span className="w-5 font-mono text-xs text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{d.name || 'Untitled'}</span>
                <button type="button" aria-label={`Move ${d.name} up`} disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1 hover:bg-paste disabled:opacity-30">
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${d.name} down`}
                  disabled={i === slides.length - 1}
                  onClick={() => move(i, 1)}
                  className="rounded p-1 hover:bg-paste disabled:opacity-30"
                >
                  <ArrowDown size={13} />
                </button>
                <button type="button" aria-label={`Remove ${d.name} from carousel`} onClick={() => toggle(id)} className="rounded px-1.5 text-xs text-muted hover:bg-paste hover:text-err">
                  Remove
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      {unpicked.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-medium text-muted">Add a design</p>
          <ul className="max-h-36 space-y-0.5 overflow-y-auto">
            {unpicked.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  onClick={() => toggle(d.id)}
                  disabled={slides.length >= MAX_SLIDES}
                  className="w-full truncate rounded px-2 py-1 text-left text-sm hover:bg-paste disabled:opacity-40"
                >
                  + {d.name || 'Untitled'}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs text-muted">
        Each slide is rendered at {SIZES[size].width} × {SIZES[size].height}.{' '}
        {warnings > 0 ? (
          <span className="text-warn-fg">
            {warnings} slide{warnings === 1 ? ' has' : 's have'} open checks at this size.
          </span>
        ) : (
          'All slides fit at this size.'
        )}
      </p>
    </div>
  );
}
