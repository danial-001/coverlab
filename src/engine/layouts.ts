import { FONT_PAIRS } from '../data/fonts';
import { THEMES } from '../data/themes';
import { LAYOUT_FIELDS, type Design, type Field } from './design';
import { fitStack, preferredSize, type BlockSpec, type FitContext, type StackResult } from './fit';
import type { Measurer } from './measure';
import type { Rect, Scene, SceneNode, Warning } from './scene';
import { aspectClass, sizeFactor, SIZES, type AspectClass } from './sizes';

type LayoutCtx = FitContext & {
  W: number;
  H: number;
  p: number;
  cls: AspectClass;
  accent: string;
  nodes: SceneNode[];
  warnings: Warning[];
  reports: Scene['blocks'];
};

const byClass = <T,>(cls: AspectClass, v: Record<AspectClass, T>): T => v[cls];

function label(ctx: LayoutCtx, field: Field): string {
  return LAYOUT_FIELDS[ctx.design.layoutId].find((f) => f.field === field)?.label ?? field;
}

function block(ctx: LayoutCtx, b: Omit<BlockSpec, 'label'>): BlockSpec {
  return { ...b, label: label(ctx, b.field) };
}

function collect(ctx: LayoutCtx, r: StackResult): StackResult {
  ctx.nodes.push(...r.nodes);
  ctx.warnings.push(...r.warnings);
  ctx.reports.push(...r.reports);
  return r;
}

/** Fits the author line at the bottom of a column and returns the y where content above must end. */
function footer(ctx: LayoutCtx, x: number, w: number, bottom: number, align: 'start' | 'middle', prefix = ''): number {
  const r = collect(
    ctx,
    fitStack(ctx, {
      rect: { x, y: ctx.p, w, h: bottom - ctx.p },
      align,
      vAlign: 'end',
      blocks: [
        block(ctx, { field: 'author', role: 'author', maxLines: 1, priority: 5, gapBefore: 0, color: ctx.theme.muted, prefix }),
      ],
    }),
  );
  return r.height > 0 ? r.top - 40 * ctx.k : bottom;
}

function headline(ctx: LayoutCtx): void {
  const { p, W, H, k, cls, theme, accent } = ctx;
  ctx.nodes.push({ kind: 'rect', x: p, y: p, w: 56 * k, h: 6 * k, fill: accent });
  const end = footer(ctx, p, W - 2 * p, H - p, 'start');
  const top = p + 6 * k + 32 * k;
  collect(
    ctx,
    fitStack(ctx, {
      rect: { x: p, y: top, w: W - 2 * p, h: end - top },
      align: 'start',
      vAlign: byClass(cls, { landscape: 'center', square: 'end', portrait: 'end' }),
      blocks: [
        block(ctx, { field: 'eyebrow', role: 'eyebrow', maxLines: 1, priority: 4, gapBefore: 0, color: accent }),
        block(ctx, {
          field: 'title',
          role: 'title',
          maxLines: byClass(cls, { landscape: 3, square: 4, portrait: 5 }),
          priority: 1,
          gapBefore: 18 * k,
          color: theme.text,
        }),
        block(ctx, {
          field: 'subtitle',
          role: 'subtitle',
          maxLines: byClass(cls, { landscape: 2, square: 3, portrait: 4 }),
          priority: 2,
          gapBefore: 22 * k,
          color: theme.muted,
        }),
      ],
    }),
  );
}

function statement(ctx: LayoutCtx): void {
  const { p, W, H, k, cls, theme, accent } = ctx;
  const inset = p / 2;
  ctx.nodes.push({
    kind: 'rect',
    x: inset,
    y: inset,
    w: W - 2 * inset,
    h: H - 2 * inset,
    stroke: accent,
    strokeWidth: 3 * k,
    rx: 10 * k,
    opacity: 0.7,
  });
  const end = footer(ctx, p, W - 2 * p, H - p, 'middle');
  collect(
    ctx,
    fitStack(ctx, {
      rect: { x: p, y: p, w: W - 2 * p, h: end - p },
      align: 'middle',
      vAlign: 'center',
      blocks: [
        block(ctx, {
          field: 'title',
          role: 'statement',
          maxLines: byClass(cls, { landscape: 3, square: 5, portrait: 6 }),
          priority: 1,
          gapBefore: 0,
          color: theme.text,
        }),
      ],
    }),
  );
}

function split(ctx: LayoutCtx): void {
  const { p, W, H, k, cls, theme, accent, design } = ctx;
  let imageRect: Rect;
  let textRect: Rect;
  if (cls === 'landscape') {
    imageRect = { x: W * 0.56, y: 0, w: W * 0.44, h: H };
    textRect = { x: p, y: p, w: W * 0.56 - p - p * 0.75, h: H - 2 * p };
  } else {
    const ih = H * (cls === 'square' ? 0.44 : 0.5);
    imageRect = { x: 0, y: 0, w: W, h: ih };
    textRect = { x: p, y: ih + p * 0.75, w: W - 2 * p, h: H - ih - p * 0.75 - p };
  }

  if (design.image) {
    const { width: iw, height: ih, focalX, focalY } = design.image;
    const s = Math.max(imageRect.w / iw, imageRect.h / ih);
    const dw = iw * s;
    const dh = ih * s;
    ctx.nodes.push({
      kind: 'image',
      x: imageRect.x - (dw - imageRect.w) * focalX,
      y: imageRect.y - (dh - imageRect.h) * focalY,
      w: dw,
      h: dh,
      clip: { ...imageRect, rx: 0 },
    });
  } else {
    ctx.nodes.push({ kind: 'rect', ...imageRect, fill: theme.panel });
    const r = Math.min(imageRect.w, imageRect.h) * 0.18;
    ctx.nodes.push({
      kind: 'rect',
      x: imageRect.x + imageRect.w / 2 - r,
      y: imageRect.y + imageRect.h / 2 - r,
      w: 2 * r,
      h: 2 * r,
      rx: r,
      fill: accent,
      opacity: 0.85,
    });
    ctx.warnings.push({
      id: 'image-missing:split',
      field: null,
      kind: 'image-missing',
      severity: 'info',
      message: 'This layout has no image yet, so it shows a placeholder shape.',
      fix: 'Add an image in the Image section.',
    });
  }

  const end = footer(ctx, textRect.x, textRect.w, textRect.y + textRect.h, 'start');
  collect(
    ctx,
    fitStack(ctx, {
      rect: { ...textRect, h: end - textRect.y },
      align: 'start',
      vAlign: cls === 'landscape' ? 'center' : 'start',
      blocks: [
        block(ctx, { field: 'eyebrow', role: 'eyebrow', maxLines: 1, priority: 4, gapBefore: 0, color: accent }),
        block(ctx, {
          field: 'title',
          role: 'title',
          maxLines: byClass(cls, { landscape: 4, square: 3, portrait: 3 }),
          priority: 1,
          gapBefore: 16 * k,
          color: theme.text,
        }),
        block(ctx, {
          field: 'subtitle',
          role: 'subtitle',
          maxLines: 3,
          priority: 2,
          gapBefore: 20 * k,
          color: theme.muted,
        }),
      ],
    }),
  );
}

function code(ctx: LayoutCtx): void {
  const { p, W, H, k, cls, theme, accent } = ctx;
  const end = footer(ctx, p, W - 2 * p, H - p, 'start');
  collect(
    ctx,
    fitStack(ctx, {
      rect: { x: p, y: p, w: W - 2 * p, h: end - p },
      align: 'start',
      vAlign: cls === 'landscape' ? 'center' : 'start',
      blocks: [
        block(ctx, { field: 'eyebrow', role: 'eyebrow', maxLines: 1, priority: 4, gapBefore: 0, color: accent }),
        block(ctx, {
          field: 'title',
          role: 'title',
          maxLines: byClass(cls, { landscape: 2, square: 3, portrait: 3 }),
          priority: 2,
          gapBefore: 14 * k,
          color: theme.text,
        }),
        block(ctx, {
          field: 'code',
          role: 'code',
          maxLines: byClass(cls, { landscape: 8, square: 14, portrait: 18 }),
          priority: 1,
          gapBefore: 28 * k,
          color: theme.text,
        }),
      ],
    }),
  );
}

function number(ctx: LayoutCtx): void {
  const { p, W, H, k, cls, theme, accent } = ctx;
  const end = footer(ctx, p, W - 2 * p, H - p, 'start');
  ctx.nodes.push({ kind: 'rect', x: p, y: p, w: 56 * k, h: 6 * k, fill: accent });
  const top = p + 6 * k + 28 * k;
  collect(
    ctx,
    fitStack(ctx, {
      rect: { x: p, y: top, w: W - 2 * p, h: end - top },
      align: 'start',
      vAlign: byClass(cls, { landscape: 'center', square: 'center', portrait: 'end' }),
      blocks: [
        block(ctx, { field: 'eyebrow', role: 'eyebrow', maxLines: 1, priority: 4, gapBefore: 0, color: theme.muted }),
        block(ctx, { field: 'number', role: 'number', maxLines: 1, priority: 1, gapBefore: 10 * k, color: accent }),
        block(ctx, {
          field: 'numberLabel',
          role: 'numberLabel',
          maxLines: byClass(cls, { landscape: 2, square: 3, portrait: 3 }),
          priority: 2,
          gapBefore: 14 * k,
          color: theme.text,
        }),
      ],
    }),
  );
}

function quote(ctx: LayoutCtx): void {
  const { p, W, H, k, cls, theme, accent, pair } = ctx;
  const markSize = Math.max(120 * k, preferredSize(ctx, 'quote') * 2.6);
  const asc = ctx.measurer.metrics(pair.display).ascender;
  const markBaseline = p + asc * markSize * 0.95;
  ctx.nodes.push({
    kind: 'text',
    field: null,
    face: pair.display,
    size: markSize,
    fill: accent,
    anchor: 'start',
    tracking: 0,
    lines: [{ text: '“', x: p - 4 * k, y: markBaseline }],
    bounds: { x: p, y: p, w: markSize * 0.5, h: markSize * 0.5 },
  });
  const end = footer(ctx, p, W - 2 * p, H - p, 'start', '— ');
  const top = p + markSize * 0.42;
  collect(
    ctx,
    fitStack(ctx, {
      rect: { x: p, y: top, w: W - 2 * p, h: end - top },
      align: 'start',
      vAlign: 'center',
      blocks: [
        block(ctx, {
          field: 'title',
          role: 'quote',
          maxLines: byClass(cls, { landscape: 4, square: 7, portrait: 9 }),
          priority: 1,
          gapBefore: 0,
          color: theme.text,
        }),
      ],
    }),
  );
}

const LAYOUTS = { headline, statement, split, code, number, quote };

/** Pure: turns a design into positioned scene nodes plus warnings. */
export function buildScene(design: Design, measurer: Measurer): Scene {
  const size = SIZES[design.sizeId];
  const k = sizeFactor(size);
  const p = Math.round(64 * k);
  const theme = THEMES[design.themeId];
  const ctx: LayoutCtx = {
    measurer,
    design,
    size,
    pair: FONT_PAIRS[design.fontPairId],
    theme,
    k,
    W: size.width,
    H: size.height,
    p,
    cls: aspectClass(size),
    accent: design.accent ?? theme.accent,
    nodes: [],
    warnings: [],
    reports: [],
  };
  LAYOUTS[design.layoutId](ctx);

  // De-duplicate warnings by id (e.g. contrast reported once per field).
  const seen = new Set<string>();
  const warnings = ctx.warnings.filter((w) => (seen.has(w.id) ? false : (seen.add(w.id), true)));

  const ariaLabel = LAYOUT_FIELDS[design.layoutId]
    .map(({ field }) => design.content[field]?.trim())
    .filter(Boolean)
    .join('. ');

  return {
    width: size.width,
    height: size.height,
    background: theme.background,
    nodes: ctx.nodes,
    warnings,
    blocks: ctx.reports,
    safeArea: { x: p, y: p, w: size.width - 2 * p, h: size.height - 2 * p },
    ariaLabel: ariaLabel || 'Empty cover image',
  };
}
