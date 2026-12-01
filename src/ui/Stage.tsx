import { AlertTriangle, CheckCircle2, Eye, Maximize2, Minimize2, Minus, Pencil, Plus } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { familyOf } from '../data/fonts';
import { LAYOUT_FIELDS, type Design, type Field } from '../engine/design';
import type { Rect, Scene, SceneText } from '../engine/scene';
import { SIZE_IDS, SIZES, type SizeId } from '../engine/sizes';
import { sceneToSvg } from '../render/svg';
import { useEditor } from '../store/editor';
import { Badge, Button, cx, IconButton } from './primitives';
import { usePictureHrefs, useScene, useUi } from './state';
import { Thumb } from './Thumb';

export const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2];

export function Stage() {
  const view = useUi((s) => s.view);
  const fullscreen = useUi((s) => s.fullscreen);
  if (fullscreen) return <Fullscreen />;
  return view === 'all' ? <AllSizes /> : <EditorStage />;
}

/** Union of all block bounds per field (lists, chips, and stat cells have several). */
function fieldRects(scene: Scene): { field: Field; rect: Rect }[] {
  const map = new Map<Field, Rect>();
  for (const b of scene.blocks) {
    const r = map.get(b.field);
    if (!r) map.set(b.field, { ...b.bounds });
    else {
      const x = Math.min(r.x, b.bounds.x);
      const y = Math.min(r.y, b.bounds.y);
      map.set(b.field, { x, y, w: Math.max(r.x + r.w, b.bounds.x + b.bounds.w) - x, h: Math.max(r.y + r.h, b.bounds.y + b.bounds.h) - y });
    }
  }
  return [...map].map(([field, rect]) => ({ field, rect }));
}

function useAvailable(ref: React.RefObject<HTMLElement | null>) {
  const [box, setBox] = useState({ w: 800, h: 600 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setBox({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return box;
}

function EditorStage() {
  const current = useEditor((s) => s.current);
  const showGuides = useEditor((s) => s.showGuides);
  const fontError = useUi((s) => s.fontError);
  const zoom = useUi((s) => s.zoom);
  const selected = useUi((s) => s.selectedField);
  const editing = useUi((s) => s.editingField);
  const scene = useScene(current);
  const viewportRef = useRef<HTMLDivElement>(null);
  const avail = useAvailable(viewportRef);
  const { imageHref, logoHref } = usePictureHrefs(current);
  const svg = useMemo(() => (scene ? sceneToSvg(scene, { imageHref, logoHref, idPrefix: 'pv' }) : ''), [scene, imageHref, logoHref]);

  const size = current ? SIZES[current.sizeId] : SIZES.og;
  const pad = 40;
  const fitScale = Math.max(0.05, Math.min((avail.w - pad * 2) / size.width, (avail.h - pad * 2) / size.height));
  const scale = zoom === 'fit' ? fitScale : zoom;
  const cardW = size.width * scale;
  const cardH = size.height * scale;
  const zoomed = zoom !== 'fit' && (cardW > avail.w - 16 || cardH > avail.h - 16);

  useWarningAnnouncements(scene);

  // Clear selection when the design changes.
  useEffect(() => useUi.setState({ selectedField: null, editingField: null }), [current?.id]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={viewportRef}
        className={cx('stage scroll-panel relative min-h-0 flex-1', zoomed ? 'overflow-auto' : 'overflow-hidden')}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) useUi.setState({ selectedField: null });
        }}
      >
        {/* The artboard is positioned inside the viewport; zooming scrolls here, never the page. */}
        <div
          className={cx('flex', zoomed ? 'min-h-full min-w-full p-6' : 'absolute inset-0 items-center justify-center')}
          style={zoomed ? { width: cardW + 48, height: cardH + 48 } : undefined}
        >
          <div
            className="card-frame relative shrink-0 shadow-[0_1px_2px_rgba(0,0,0,0.3),0_16px_40px_rgba(0,0,0,0.35)]"
            style={{ width: cardW, height: cardH, margin: zoomed ? 'auto' : undefined }}
          >
            {fontError ? (
              <div role="alert" className="flex h-full items-center justify-center bg-panel p-6 text-center text-sm text-err">
                {fontError}
              </div>
            ) : scene && current ? (
              <>
                <div className="card-svg" data-testid="card-preview" dangerouslySetInnerHTML={{ __html: svg }} />
                {showGuides && <Guides scene={scene} />}
                <Selection scene={scene} design={current} scale={scale} selected={selected} editing={editing} />
              </>
            ) : (
              <div className="h-full w-full animate-pulse bg-panel/60" aria-label="Loading fonts" role="status" />
            )}
          </div>
        </div>
      </div>
      <StatusBar scene={scene} fitScale={fitScale} scale={scale} />
    </div>
  );
}

/** Interactive layer over the artwork: hover/selection bounds, contextual toolbar, inline editing. */
function Selection({ scene, design, scale, selected, editing }: { scene: Scene; design: Design; scale: number; selected: Field | null; editing: Field | null }) {
  const rects = fieldRects(scene);
  const labels = Object.fromEntries(LAYOUT_FIELDS[design.layoutId].map((f) => [f.field, f.label])) as Partial<Record<Field, string>>;
  const warned = new Set(scene.warnings.filter((w) => w.severity === 'warning').map((w) => w.field));
  return (
    <div className="absolute inset-0" data-testid="selection-layer">
      {rects.map(({ field, rect }) => {
        const label = labels[field] ?? field;
        const isSel = selected === field;
        const style: CSSProperties = { left: rect.x * scale - 4, top: rect.y * scale - 4, width: Math.max(rect.w, 8) * scale + 8, height: rect.h * scale + 8 };
        return (
          <div key={field} className="absolute" style={style}>
            <button
              type="button"
              data-block={field}
              aria-label={`${label} text block. Enter to edit on the canvas`}
              aria-pressed={isSel}
              onClick={() => useUi.getState().selectField(field)}
              onDoubleClick={() => useUi.setState({ selectedField: field, editingField: field })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'F2') {
                  e.preventDefault();
                  useUi.setState({ selectedField: field, editingField: field });
                }
              }}
              className={cx(
                'ui-transition absolute inset-0 cursor-text rounded-[3px] outline-none',
                isSel ? 'ring-2 ring-select' : 'ring-1 ring-transparent hover:ring-select/70 focus-visible:ring-2 focus-visible:ring-select',
                warned.has(field) && !isSel && 'ring-1 ring-warn-fg/70',
              )}
            />
            {isSel && editing !== field && (
              <div className="absolute -top-9 left-0 z-10 flex items-center gap-1 rounded-lg border border-line bg-raised p-1 text-xs shadow-[var(--shadow-pop)]" role="toolbar" aria-label={`${label} actions`}>
                <span className="px-1.5 font-medium">{label}</span>
                <Button size="sm" variant="ghost" className="h-6 px-2 text-xs" icon={<Pencil size={12} aria-hidden="true" />} onClick={() => useUi.setState({ editingField: field })}>
                  Edit
                </Button>
              </div>
            )}
          </div>
        );
      })}
      {editing && <InlineEditor key={editing} field={editing} scene={scene} design={design} scale={scale} rect={rects.find((r) => r.field === editing)?.rect ?? null} />}
    </div>
  );
}

/**
 * HTML editing overlay. The scene stays authoritative: this only edits the
 * field's text, and the card re-renders through the normal engine on commit.
 */
function InlineEditor({ field, scene, design, scale, rect }: { field: Field; scene: Scene; design: Design; scale: number; rect: Rect | null }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [value, setValue] = useState(design.content[field]);
  const composing = useRef(false);
  const spec = LAYOUT_FIELDS[design.layoutId].find((f) => f.field === field);
  const node = scene.nodes.find((n): n is SceneText => n.kind === 'text' && n.field === field);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  if (!rect) return null;
  const done = (commit: boolean) => {
    if (commit && value !== design.content[field]) useEditor.getState().setField(field, value);
    useUi.setState({ editingField: null });
  };
  const onKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    // Never act while an IME composition is in progress.
    if (composing.current || e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      done(false);
    } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || !spec?.multiline)) {
      e.preventDefault();
      done(true);
    }
  };
  const fontSize = (node?.size ?? 32) * scale;
  return (
    <div className="absolute z-20" style={{ left: rect.x * scale - 6, top: rect.y * scale - 6, width: Math.max(rect.w * scale + 12, 220), minHeight: rect.h * scale + 12 }}>
      <textarea
        ref={ref}
        value={value}
        aria-label={`Edit ${spec?.label ?? field}`}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => done(true)}
        onKeyDown={onKeyDown}
        onCompositionStart={() => (composing.current = true)}
        onCompositionEnd={() => (composing.current = false)}
        rows={Math.max(1, value.split('\n').length)}
        className="block w-full resize-none rounded-md border-2 border-select bg-panel/95 p-1 text-fg shadow-[var(--shadow-pop)] focus:outline-none"
        style={{ fontFamily: node ? `'${familyOf(node.face)}'` : undefined, fontSize: Math.max(13, fontSize), lineHeight: 1.15, minHeight: rect.h * scale + 12 }}
      />
      <p className="mt-1 rounded bg-raised px-1.5 py-0.5 text-[11px] text-fg-2 shadow">
        {spec?.multiline ? 'Ctrl+Enter or click away to apply · Enter for a new line' : 'Enter or click away to apply'} · Esc to cancel
      </p>
    </div>
  );
}

function StatusBar({ scene, fitScale, scale }: { scene: Scene | null; fitScale: number; scale: number }) {
  const current = useEditor((s) => s.current);
  const zoom = useUi((s) => s.zoom);
  if (!current) return <div className="h-11 border-t border-line bg-panel" />;
  const size = SIZES[current.sizeId];
  const open = scene?.warnings.filter((w) => w.severity === 'warning').length ?? 0;
  const step = (dir: 1 | -1) => {
    const cur = scale;
    const next = dir > 0 ? ZOOM_STEPS.find((z) => z > cur + 0.001) : [...ZOOM_STEPS].reverse().find((z) => z < cur - 0.001);
    if (next) useUi.setState({ zoom: next });
  };
  return (
    <div className="flex h-11 min-w-0 shrink-0 items-center gap-2 overflow-x-auto border-t border-line bg-panel px-2 text-xs sm:px-3">
      <span className="shrink-0 font-mono text-fg-2" data-testid="dimensions">
        {size.width} × {size.height} · {size.ratioLabel}
      </span>
      {scene &&
        (open === 0 ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ok-bg px-2 py-0.5 text-ok-fg" data-testid="fit-status">
            <CheckCircle2 size={12} aria-hidden="true" />
            All text fits
          </span>
        ) : (
          <button
            type="button"
            data-testid="fit-status"
            onClick={() => useUi.setState({ checksOpen: true, rightOpen: true, phoneSheet: window.innerWidth < 768 ? 'content' : null })}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warn-bg px-2 py-0.5 text-warn-fg hover:underline"
          >
            <AlertTriangle size={12} aria-hidden="true" />
            {open} check{open === 1 ? '' : 's'}
          </button>
        ))}
      <div className="ml-auto flex shrink-0 items-center gap-0.5">
        <IconButton label="Preview in context" tipSide="top" onClick={() => useUi.getState().setDialog('context')} className="h-8 w-8">
          <Eye size={16} />
        </IconButton>
        <span className="hidden items-center gap-0.5 sm:flex">
        <IconButton label="Zoom out" shortcut="-" tipSide="top" onClick={() => step(-1)} disabled={scale <= ZOOM_STEPS[0]! + 0.001} className="h-8 w-8">
          <Minus size={16} />
        </IconButton>
        <span className="w-11 text-center font-mono text-fg-2" aria-live="off" data-testid="zoom-level">
          {Math.round(scale * 100)}%
        </span>
        <IconButton label="Zoom in" shortcut="+" tipSide="top" onClick={() => step(1)} disabled={scale >= ZOOM_STEPS[ZOOM_STEPS.length - 1]! - 0.001} className="h-8 w-8">
          <Plus size={16} />
        </IconButton>
        <Button size="sm" variant={zoom === 'fit' ? 'secondary' : 'ghost'} className="h-7 px-2 text-xs" aria-pressed={zoom === 'fit'} onClick={() => useUi.setState({ zoom: 'fit' })}>
          Fit
        </Button>
        <Button size="sm" variant={zoom === 1 ? 'secondary' : 'ghost'} className="h-7 px-2 text-xs" aria-pressed={zoom === 1} onClick={() => useUi.setState({ zoom: 1 })}>
          100%
        </Button>
        </span>
        <IconButton label="Full-screen preview" shortcut="F" tipSide="top" onClick={() => useUi.setState({ fullscreen: true })} className="h-8 w-8">
          <Maximize2 size={16} />
        </IconButton>
        <span className="sr-only">Fit zoom is {Math.round(fitScale * 100)}%.</span>
      </div>
    </div>
  );
}

function Fullscreen() {
  const current = useEditor((s) => s.current);
  const scene = useScene(current);
  const ref = useRef<HTMLDivElement>(null);
  const avail = useAvailable(ref);
  const { imageHref, logoHref } = usePictureHrefs(current);
  const svg = useMemo(() => (scene ? sceneToSvg(scene, { imageHref, logoHref, idPrefix: 'fs' }) : ''), [scene, imageHref, logoHref]);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus(), []);
  if (!current) return null;
  const size = SIZES[current.sizeId];
  const s = Math.min((avail.w - 48) / size.width, (avail.h - 48) / size.height);
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-black" role="dialog" aria-modal="true" aria-label="Full-screen preview">
      <div ref={ref} className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        <div className="card-svg" style={{ width: size.width * s }} dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
      <div className="absolute top-3 right-3">
        <Button ref={closeRef} variant="secondary" size="sm" icon={<Minimize2 size={14} aria-hidden="true" />} onClick={() => useUi.setState({ fullscreen: false })}>
          Exit (Esc)
        </Button>
      </div>
    </div>
  );
}

/** Every size side by side, each with its fit status and a way into that size's editor. */
function AllSizes() {
  const current = useEditor((s) => s.current);
  if (!current) return null;
  return (
    <div className="stage scroll-panel relative min-h-0 flex-1 overflow-y-auto p-4 md:p-6" data-testid="all-sizes">
      <h2 className="mb-1 text-sm font-semibold">All sizes</h2>
      <p className="mb-4 text-[13px] text-fg-2">One content record, four layouts. Per-size changes are marked.</p>
      <ul className="grid gap-5 sm:grid-cols-2">
        {SIZE_IDS.map((sizeId) => (
          <SizeCard key={sizeId} design={current} sizeId={sizeId} />
        ))}
      </ul>
    </div>
  );
}

function SizeCard({ design, sizeId }: { design: Design; sizeId: SizeId }) {
  const scene = useScene(design, sizeId);
  const size = SIZES[sizeId];
  const open = scene?.warnings.filter((w) => w.severity === 'warning') ?? [];
  const overridden = Object.keys(design.overrides[sizeId] ?? {}).length > 0;
  return (
    <li className="flex flex-col rounded-xl border border-line bg-panel p-3">
      <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg bg-sunken p-3">
        {/* Size each card by one dimension only: a height cap on a full-width card cropped square and wide previews. */}
        <Thumb design={design} sizeId={sizeId} className={size.height >= size.width ? 'h-72 w-auto max-w-full' : 'w-full max-w-[32rem]'} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="font-mono text-[13px]">
          {size.ratioLabel} · {size.width}×{size.height}
        </span>
        {open.length === 0 ? (
          <Badge tone="ok">fits</Badge>
        ) : (
          <Badge tone="warn">
            {open.length} check{open.length === 1 ? '' : 's'}
          </Badge>
        )}
        {overridden && <Badge tone="accent">overrides</Badge>}
        {sizeId === design.sizeId && <Badge tone="neutral">editing</Badge>}
        <Button
          size="sm"
          className="ml-auto"
          onClick={() => {
            useEditor.getState().set('sizeId', sizeId);
            useUi.setState({ view: 'editor' });
          }}
          aria-label={`Edit this size (${size.ratioLabel})`}
        >
          Edit this size
        </Button>
      </div>
      {open.length > 0 && <p className="mt-2 text-xs text-warn-fg">{open[0]!.message}</p>}
    </li>
  );
}

function useWarningAnnouncements(scene: Scene | null) {
  const count = scene?.warnings.filter((w) => w.severity === 'warning').length ?? null;
  const prev = useRef<number | null>(null);
  useEffect(() => {
    if (count === null) return;
    const before = prev.current;
    prev.current = count;
    if (before === null || before === count) return;
    // Debounced so typing does not flood screen readers.
    const t = setTimeout(() => useUi.getState().announce(count === 0 ? 'All text fits.' : `${count} layout check${count === 1 ? '' : 's'} open.`), 900);
    return () => clearTimeout(t);
  }, [count]);
}

/** Overlay that is never exported: safe area, 12-column grid, text blocks, and the link-preview crop band. */
function Guides({ scene }: { scene: Scene }) {
  const { width: W, height: H, safeArea: s } = scene;
  const col = s.w / 12;
  const cropH = W / 1.91;
  const showCrop = cropH < H - 1;
  const stroke = Math.max(W, H) / 600;
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" data-testid="guides">
      {Array.from({ length: 13 }, (_, i) => (
        <line key={i} x1={s.x + i * col} x2={s.x + i * col} y1={0} y2={H} stroke="#00B3FF" strokeOpacity={0.25} strokeWidth={stroke} />
      ))}
      <rect x={s.x} y={s.y} width={s.w} height={s.h} fill="none" stroke="#00B3FF" strokeWidth={stroke * 1.5} strokeDasharray={`${stroke * 6} ${stroke * 4}`} />
      {showCrop && <rect x={0} y={(H - cropH) / 2} width={W} height={cropH} fill="none" stroke="#FF3DCB" strokeWidth={stroke * 1.5} strokeDasharray={`${stroke * 2} ${stroke * 3}`} />}
      {scene.blocks.map((b, i) => (
        <rect
          key={`${b.field}-${i}`}
          x={b.bounds.x}
          y={b.bounds.y}
          width={Math.max(b.bounds.w, 1)}
          height={b.bounds.h}
          fill={b.ok ? 'rgba(0,179,255,0.06)' : 'rgba(245,158,11,0.12)'}
          stroke={b.ok ? '#00B3FF' : '#F59E0B'}
          strokeWidth={stroke * (b.ok ? 1 : 2.5)}
          strokeDasharray={b.ok ? undefined : `${stroke * 5} ${stroke * 3}`}
        />
      ))}
    </svg>
  );
}
