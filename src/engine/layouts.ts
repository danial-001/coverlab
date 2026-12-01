import { customFaceId, FONT_PAIRS, type FontPair } from '../data/fonts.js';
import { THEMES } from '../data/themes.js';
import { fitChecklist, fitChips, splitItems, type ListResult } from './blocks.js';
import { compositionFor, DENSITY_FACTOR, LAYOUT_FIELDS, LEADING_FACTOR, type Design, type Field } from './design.js';
import { planDecor } from './decor.js';
import { fitStack, preferredSize, WIDTH_SAFETY, type BlockSpec, type FitContext, type StackResult, type StackSpec } from './fit.js';
import type { Measurer } from './measure.js';
import type { Rect, Scene, SceneNode, Warning } from './scene.js';
import { aspectClass, sizeFactor, SIZES, type AspectClass } from './sizes.js';

type LayoutCtx = FitContext & {
  W: number;
  H: number;
  p: number;
  cls: AspectClass;
  accent: string;
  /** Composition for this size (design values with per-size overrides). */
  comp: ReturnType<typeof compositionFor>;
  rev: 1 | 2;
  nodes: SceneNode[];
  warnings: Warning[];
  reports: Scene['blocks'];
};

const byClass = <T,>(cls: AspectClass, v: Record<AspectClass, T>): T => v[cls];

type VAlign = StackSpec['vAlign'];

/**
 * Main-stack vertical alignment: the composition's explicit choice, otherwise
 * the layout default. Revision 2 designs use the improved default when given.
 */
function va(ctx: LayoutCtx, def: VAlign, rev2?: VAlign): VAlign {
  if (ctx.comp.vAlign !== 'auto') return ctx.comp.vAlign;
  return ctx.rev === 2 && rev2 ? rev2 : def;
}

/** Horizontal alignment of the main text: the composition's choice or the layout default. */
function al(ctx: LayoutCtx, def: 'start' | 'middle'): 'start' | 'middle' {
  if (ctx.comp.align === 'center') return 'middle';
  if (ctx.comp.align === 'start') return 'start';
  return def;
}

/** Draws the design image into `area`: crop to fill (focal point, zoom) or fit inside. */
function placeImage(ctx: LayoutCtx, area: Rect, rx: number): void {
  const img = ctx.design.image!;
  const fx = ctx.comp.focalX ?? img.focalX;
  const fy = ctx.comp.focalY ?? img.focalY;
  if (img.fit === 'fit') {
    const s = Math.min(area.w / img.width, area.h / img.height);
    const dw = img.width * s;
    const dh = img.height * s;
    ctx.nodes.push({ kind: 'rect', ...area, rx, fill: ctx.theme.panel });
    const x = area.x + (area.w - dw) / 2;
    const y = area.y + (area.h - dh) / 2;
    ctx.nodes.push({ kind: 'image', src: 'image', x, y, w: dw, h: dh, clip: { ...area, rx } });
    return;
  }
  const scale = ctx.comp.imageScale ?? img.scale;
  const s = Math.max(area.w / img.width, area.h / img.height) * scale;
  const dw = img.width * s;
  const dh = img.height * s;
  ctx.nodes.push({
    kind: 'image',
    src: 'image',
    x: area.x - (dw - area.w) * fx,
    y: area.y - (dh - area.h) * fy,
    w: dw,
    h: dh,
    clip: { ...area, rx },
  });
}

/** An original, generic browser-window frame; returns the content area inside it. */
function browserFrame(ctx: LayoutCtx, r: Rect): Rect {
  const { k, theme, accent } = ctx;
  const bar = 30 * k;
  const rx = 12 * k;
  ctx.nodes.push({ kind: 'rect', ...r, rx, fill: theme.panel, stroke: theme.muted, strokeWidth: 1.5 * k });
  const dot = 5 * k;
  [accent, theme.muted, theme.muted].forEach((fill, i) => {
    const cx = r.x + 18 * k + i * 16 * k;
    ctx.nodes.push({ kind: 'rect', x: cx - dot, y: r.y + bar / 2 - dot, w: 2 * dot, h: 2 * dot, rx: dot, fill });
  });
  const inset = 2 * k;
  return { x: r.x + inset, y: r.y + bar, w: r.w - 2 * inset, h: r.h - bar - inset };
}

/** Clearly-placeholder skeleton lines shown inside an empty frame. */
function skeleton(ctx: LayoutCtx, r: Rect): void {
  const { k, theme } = ctx;
  const fill = theme.backgroundSamples[0]!;
  const pad = 22 * k;
  const lines = [0.55, 0.85, 0.7, 0.4];
  ctx.nodes.push({ kind: 'rect', x: r.x + pad, y: r.y + pad, w: r.w * 0.3, h: 14 * k, rx: 4 * k, fill, opacity: 0.9 });
  lines.forEach((f, i) => {
    ctx.nodes.push({ kind: 'rect', x: r.x + pad, y: r.y + pad + (40 + i * 26) * k, w: (r.w - 2 * pad) * f, h: 10 * k, rx: 4 * k, fill, opacity: 0.6 });
  });
  const boxTop = r.y + pad + (40 + lines.length * 26 + 12) * k;
  if (boxTop + 40 * k < r.y + r.h - pad) {
    ctx.nodes.push({ kind: 'rect', x: r.x + pad, y: boxTop, w: r.w - 2 * pad, h: r.y + r.h - pad - boxTop, rx: 8 * k, fill, opacity: 0.45 });
  }
}

function label(ctx: LayoutCtx, field: Field): string {
  return LAYOUT_FIELDS[ctx.design.layoutId].find((f) => f.field === field)?.label ?? field;
}

function block(ctx: LayoutCtx, b: Omit<BlockSpec, 'label'>): BlockSpec {
  return { ...b, label: label(ctx, b.field) };
}

function collect<R extends StackResult | ListResult>(ctx: LayoutCtx, r: R): R {
  ctx.nodes.push(...r.nodes);
  ctx.warnings.push(...r.warnings);
  ctx.reports.push(...r.reports);
  return r;
}

/**
 * Fits the author line (and the brand logo, if any) at the bottom of a column
 * and returns the y where content above must end.
 */
function footer(ctx: LayoutCtx, x: number, w: number, bottom: number, align: 'start' | 'middle', prefix = ''): number {
  const { k, design } = ctx;
  let lw = 0;
  let lh = 0;
  if (design.logo && design.logo.width > 0 && design.logo.height > 0) {
    const aspect = design.logo.width / design.logo.height;
    lh = 44 * k;
    lw = lh * aspect;
    if (lw > 200 * k) {
      lw = 200 * k;
      lh = lw / aspect;
    }
  }
  const logoGap = 24 * k;
  const authorRect =
    align === 'start'
      ? { x, y: ctx.p, w: lw ? w - lw - logoGap : w, h: bottom - ctx.p }
      : { x, y: ctx.p, w, h: (lh ? bottom - lh - 16 * k : bottom) - ctx.p };
  const r = collect(
    ctx,
    fitStack(ctx, {
      rect: authorRect,
      align,
      vAlign: 'end',
      blocks: [
        block(ctx, { field: 'author', role: 'author', maxLines: 1, priority: 5, gapBefore: 0, color: ctx.theme.muted, prefix }),
      ],
    }),
  );
  let top = r.height > 0 ? r.top : bottom;
  if (lw) {
    let lx: number;
    let ly: number;
    if (align === 'start') {
      lx = x + w - lw;
      ly = r.height > 0 ? Math.min(bottom - lh, r.top + r.height / 2 - lh / 2) : bottom - lh;
    } else {
      lx = x + (w - lw) / 2;
      ly = bottom - lh;
    }
    ctx.nodes.push({ kind: 'image', src: 'logo', x: lx, y: ly, w: lw, h: lh, clip: { x: lx, y: ly, w: lw, h: lh, rx: 0 } });
    top = Math.min(top, ly);
  }
  return top < bottom ? top - 40 * k * (ctx.gapScale ?? 1) : bottom;
}

function headline(ctx: LayoutCtx): void {
  const { p, W, H, k, cls, theme, accent } = ctx;
  const align = al(ctx, 'start');
  ctx.nodes.push({ kind: 'rect', x: align === 'middle' ? (W - 56 * k) / 2 : p, y: p, w: 56 * k, h: 6 * k, fill: accent });
  const end = footer(ctx, p, W - 2 * p, H - p, align);
  const top = p + 6 * k + 32 * k;
  collect(
    ctx,
    fitStack(ctx, {
      rect: { x: p, y: top, w: W - 2 * p, h: end - top },
      align,
      vAlign: va(ctx, byClass(cls, { landscape: 'center', square: 'end', portrait: 'end' }), cls === 'portrait' ? 'center' : undefined),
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
  const align = al(ctx, 'middle');
  const end = footer(ctx, p, W - 2 * p, H - p, align);
  collect(
    ctx,
    fitStack(ctx, {
      rect: { x: p, y: p, w: W - 2 * p, h: end - p },
      align,
      vAlign: va(ctx, 'center'),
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
  const framed = design.decor === 'frame';
  let imageRect: Rect;
  let textRect: Rect;
  if (cls === 'landscape') {
    imageRect = framed ? { x: W * 0.52, y: p, w: W * 0.48 - p, h: H - 2 * p } : { x: W * 0.56, y: 0, w: W * 0.44, h: H };
    textRect = { x: p, y: p, w: (framed ? W * 0.52 : W * 0.56) - p - p * 0.75, h: H - 2 * p };
  } else {
    const ih = H * (cls === 'square' ? 0.44 : 0.5);
    imageRect = framed ? { x: p, y: p, w: W - 2 * p, h: ih - p * 0.5 } : { x: 0, y: 0, w: W, h: ih };
    textRect = { x: p, y: ih + p * 0.75, w: W - 2 * p, h: H - ih - p * 0.75 - p };
  }
  const contentRect = framed ? browserFrame(ctx, imageRect) : imageRect;

  if (design.image) {
    placeImage(ctx, contentRect, 0);
  } else if (framed) {
    skeleton(ctx, contentRect);
    ctx.warnings.push({
      id: 'image-missing:split',
      field: null,
      kind: 'image-missing',
      severity: 'info',
      message: 'The browser frame shows placeholder lines until you add a screenshot.',
      fix: 'Add a screenshot under Assets → Image.',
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
      fix: 'Add an image under Assets → Image.',
    });
  }

  const align = al(ctx, 'start');
  const end = footer(ctx, textRect.x, textRect.w, textRect.y + textRect.h, align);
  collect(
    ctx,
    fitStack(ctx, {
      rect: { ...textRect, h: end - textRect.y },
      align,
      vAlign: va(ctx, cls === 'landscape' ? 'center' : 'start'),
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
      vAlign: va(ctx, cls === 'landscape' ? 'center' : 'start'),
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
  const align = al(ctx, 'start');
  const end = footer(ctx, p, W - 2 * p, H - p, align);
  ctx.nodes.push({ kind: 'rect', x: align === 'middle' ? (W - 56 * k) / 2 : p, y: p, w: 56 * k, h: 6 * k, fill: accent });
  const top = p + 6 * k + 28 * k;
  collect(
    ctx,
    fitStack(ctx, {
      rect: { x: p, y: top, w: W - 2 * p, h: end - top },
      align,
      vAlign: va(ctx, byClass(cls, { landscape: 'center', square: 'center', portrait: 'end' }), 'center'),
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
    anchor: al(ctx, 'start') === 'middle' ? 'middle' : 'start',
    tracking: 0,
    lines: [{ text: '“', x: al(ctx, 'start') === 'middle' ? W / 2 : p - 4 * k, y: markBaseline }],
    bounds: { x: p, y: p, w: markSize * 0.5, h: markSize * 0.5 },
  });
  const align = al(ctx, 'start');
  const end = footer(ctx, p, W - 2 * p, H - p, align, '— ');
  const top = p + markSize * 0.42;
  collect(
    ctx,
    fitStack(ctx, {
      rect: { x: p, y: top, w: W - 2 * p, h: end - top },
      align,
      vAlign: va(ctx, 'center'),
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

function project(ctx: LayoutCtx): void {
  const { p, W, H, k, cls, theme, accent, pair, measurer, design } = ctx;
  const footerTop = footer(ctx, p, W - 2 * p, H - p, 'start');
  // An optional screenshot (revision 2 designs; v1.1 cards ignored the image) takes the
  // right column in landscape, or a band under the progress bar otherwise.
  const shot = ctx.rev === 2 ? design.image : null;
  const sideImage = !!shot && cls === 'landscape';
  const textW = sideImage ? (W - 2 * p) * 0.56 : W - 2 * p;

  // Tag chips sit directly above the footer.
  const chips = fitChips(ctx, {
    field: 'tags',
    label: label(ctx, 'tags'),
    x: p,
    w: textW,
    maxRows: byClass(cls, { landscape: 1, square: 2, portrait: 3 }),
    fill: theme.panel,
    color: theme.text,
  });
  let end = footerTop;
  if (chips.height > 0) {
    const r = collect(ctx, chips.place(footerTop - chips.height));
    end = footerTop - r.height - 32 * k;
  }

  // Top row: series on the left, progress text on the right, then the bar.
  const progressRaw = design.content.number.trim();
  const labelSize = preferredSize(ctx, 'eyebrow');
  const rowH = labelSize * 1.25 + 0.5;
  const hasRow = progressRaw.length > 0 || design.content.eyebrow.trim().length > 0;
  let progressW = 0;
  if (progressRaw) {
    const text = pair.labelUppercase ? progressRaw.toUpperCase() : progressRaw;
    progressW = Math.min((W - 2 * p) * 0.4, measurer.width(text, pair.label, labelSize, pair.labelTracking) / WIDTH_SAFETY + 2);
    collect(
      ctx,
      fitStack(ctx, {
        rect: { x: W - p - progressW, y: p, w: progressW, h: rowH },
        align: 'end',
        vAlign: 'start',
        blocks: [block(ctx, { field: 'number', role: 'eyebrow', maxLines: 1, priority: 1, gapBefore: 0, color: theme.muted })],
      }),
    );
  }
  collect(
    ctx,
    fitStack(ctx, {
      rect: { x: p, y: p, w: W - 2 * p - (progressW ? progressW + 24 * k : 0), h: rowH },
      align: 'start',
      vAlign: 'start',
      blocks: [block(ctx, { field: 'eyebrow', role: 'eyebrow', maxLines: 1, priority: 1, gapBefore: 0, color: accent })],
    }),
  );

  let top = hasRow ? p + rowH + 16 * k : p;
  const progress = parseProgress(progressRaw);
  if (progress) {
    const bw = W - 2 * p;
    const bh = 6 * k;
    ctx.nodes.push({ kind: 'rect', x: p, y: top, w: bw, h: bh, rx: bh / 2, fill: theme.panel });
    ctx.nodes.push({ kind: 'rect', x: p, y: top, w: Math.max(bh, (bw * progress.done) / progress.total), h: bh, rx: bh / 2, fill: accent });
    top += bh;
  }
  top += byClass(cls, { landscape: 28, square: 40, portrait: 48 }) * k;

  if (shot) {
    const framed = design.decor === 'frame';
    const box: Rect = sideImage
      ? { x: p + textW + 40 * k, y: top, w: W - p - (p + textW + 40 * k), h: footerTop - top - 8 * k }
      : { x: p, y: top, w: W - 2 * p, h: (end - top) * 0.46 };
    placeImage(ctx, framed ? browserFrame(ctx, box) : box, framed ? 0 : 14 * k);
    if (!sideImage) top = box.y + box.h + 36 * k;
  }

  collect(
    ctx,
    fitStack(ctx, {
      rect: { x: p, y: top, w: textW, h: end - top },
      align: al(ctx, 'start'),
      vAlign: va(ctx, byClass(cls, { landscape: 'center', square: 'end', portrait: 'end' }), shot ? 'start' : 'center'),
      blocks: [
        block(ctx, {
          field: 'title',
          role: 'title',
          maxLines: byClass(cls, { landscape: 2, square: 3, portrait: 4 }),
          priority: 1,
          gapBefore: 0,
          color: theme.text,
        }),
        block(ctx, {
          field: 'subtitle',
          role: 'subtitle',
          maxLines: byClass(cls, { landscape: 2, square: 3, portrait: 4 }),
          priority: 2,
          gapBefore: 18 * k,
          color: theme.muted,
        }),
      ],
    }),
  );
}

/** "01/50", "1 / 50", or "1 of 50" → { done, total }. */
export function parseProgress(raw: string): { done: number; total: number } | null {
  const m = /(\d+)\s*(?:\/|of)\s*(\d+)/i.exec(raw);
  if (!m) return null;
  const total = Number(m[2]);
  if (!(total > 0)) return null;
  return { done: Math.min(total, Math.max(0, Number(m[1]))), total };
}

/** Title (and optional eyebrow) at the top of a column, capped to a share of the height. */
function header(ctx: LayoutCtx, end: number, share: number, withEyebrow: boolean): number {
  const { p, W, k, cls, theme, accent } = ctx;
  const blocks: BlockSpec[] = [];
  if (withEyebrow) blocks.push(block(ctx, { field: 'eyebrow', role: 'eyebrow', maxLines: 1, priority: 4, gapBefore: 0, color: accent }));
  blocks.push(
    block(ctx, {
      field: 'title',
      role: 'title',
      maxLines: byClass(cls, { landscape: 2, square: 3, portrait: 3 }),
      priority: 1,
      gapBefore: 14 * k,
      color: theme.text,
    }),
  );
  const r = collect(
    ctx,
    fitStack(ctx, { rect: { x: p, y: p, w: W - 2 * p, h: (end - p) * share }, align: al(ctx, 'start'), vAlign: 'start', blocks }),
  );
  return r.height > 0 ? p + r.height + 36 * k : p;
}

const inset = (r: Rect, d: number): Rect => ({ x: r.x + d, y: r.y + d, w: r.w - 2 * d, h: r.h - 2 * d });

function compare(ctx: LayoutCtx): void {
  const { p, W, k, cls, theme, accent } = ctx;
  const end = footer(ctx, p, W - 2 * p, ctx.H - p, 'start');
  const top = header(ctx, end, 0.34, false);
  const aw = W - 2 * p;
  const ah = end - top;
  const gap = 24 * k;
  const panels: Rect[] =
    cls === 'landscape'
      ? [
          { x: p, y: top, w: (aw - gap) / 2, h: ah },
          { x: p + (aw + gap) / 2, y: top, w: (aw - gap) / 2, h: ah },
        ]
      : [
          { x: p, y: top, w: aw, h: (ah - gap) / 2 },
          { x: p, y: top + (ah + gap) / 2, w: aw, h: (ah - gap) / 2 },
        ];
  const sides = [
    { labelField: 'leftLabel', field: 'left' },
    { labelField: 'rightLabel', field: 'right' },
  ] as const;
  const specs = (maxBody?: number): StackSpec[] =>
    sides.map((s, i) => ({
      rect: inset(panels[i]!, 28 * k),
      align: 'start',
      vAlign: 'start',
      background: [theme.panel],
      blocks: [
        block(ctx, { field: s.labelField, role: 'eyebrow', maxLines: 1, priority: 4, gapBefore: 0, color: theme.muted }),
        block(ctx, {
          field: s.field,
          role: 'compareBody',
          maxLines: byClass(cls, { landscape: 6, square: 4, portrait: 5 }),
          priority: 1,
          gapBefore: 14 * k,
          color: theme.text,
          maxSize: maxBody,
        }),
      ],
    }));
  // Fit both sides, then refit with the smaller body size so they match.
  const first = specs().map((sp) => fitStack(ctx, sp));
  const sizes = first.flatMap((r, i) => r.reports.filter((b) => b.field === sides[i]!.field).map((b) => b.size));
  const final = sizes.length === 2 ? specs(Math.min(...sizes)).map((sp) => fitStack(ctx, sp)) : first;
  panels.forEach((r, i) => {
    ctx.nodes.push({
      kind: 'rect',
      ...r,
      rx: 18 * k,
      fill: theme.panel,
      ...(i === 1 ? { stroke: accent, strokeWidth: 3 * k } : {}),
    });
    collect(ctx, final[i]!);
  });
}

function checklist(ctx: LayoutCtx): void {
  const { p, W, H, cls, theme, accent } = ctx;
  const end = footer(ctx, p, W - 2 * p, H - p, 'start');
  const top = header(ctx, end, 0.4, true);
  collect(
    ctx,
    fitChecklist(ctx, {
      field: 'items',
      label: label(ctx, 'items'),
      rect: { x: p, y: top, w: W - 2 * p, h: end - top },
      maxItems: byClass(cls, { landscape: 4, square: 6, portrait: 7 }),
      maxLinesPerItem: 2,
      color: theme.text,
      mark: accent,
      markInk: theme.backgroundSamples[0]!,
    }),
  );
}

export const MAX_STATS = 4;

export function parseStats(raw: string): { value: string; label: string }[] {
  return splitItems(raw).map((line) => {
    const [value, ...rest] = line.split('|');
    return { value: value!.trim(), label: rest.join('|').trim() };
  });
}

function stats(ctx: LayoutCtx): void {
  const { p, W, H, k, cls, theme, accent } = ctx;
  const end = footer(ctx, p, W - 2 * p, H - p, 'start');
  const top = header(ctx, end, 0.38, true);
  const all = parseStats(ctx.design.content.stats);
  const statsLabel = label(ctx, 'stats');
  if (all.length > MAX_STATS) {
    ctx.warnings.push({
      id: 'overflow-lines:stats',
      field: 'stats',
      kind: 'overflow-lines',
      severity: 'warning',
      message: `${statsLabel} has ${all.length} entries; this layout shows the first ${MAX_STATS}.`,
      fix: `Remove ${all.length - MAX_STATS} entr${all.length - MAX_STATS === 1 ? 'y' : 'ies'}.`,
    });
  }
  const cells = all.slice(0, MAX_STATS);
  if (cells.length === 0) return;
  const cols = cls === 'landscape' ? cells.length : Math.min(2, cells.length);
  const rows = Math.ceil(cells.length / cols);
  const gap = 28 * k;
  const aw = W - 2 * p;
  const ah = end - top;
  const cw = (aw - (cols - 1) * gap) / cols;
  const barH = 5 * k;
  const pad = 20 * k;

  const rectsFor = (cellH: number, y0: number): Rect[] =>
    cells.map((_, i) => ({
      x: p + (i % cols) * (cw + gap),
      y: y0 + Math.floor(i / cols) * (cellH + gap),
      w: cw,
      h: cellH,
    }));
  const specs = (rects: Rect[], caps?: { value: number; label: number }): StackSpec[] =>
    cells.map((c, i) => ({
      rect: { x: rects[i]!.x, y: rects[i]!.y + barH + pad, w: rects[i]!.w, h: rects[i]!.h - barH - pad },
      align: 'start',
      vAlign: 'start',
      blocks: [
        block(ctx, { field: 'stats', text: c.value, role: 'statNumber', maxLines: 1, priority: 2, gapBefore: 0, color: theme.text, maxSize: caps?.value }),
        block(ctx, {
          field: 'stats',
          text: c.label,
          role: 'statLabel',
          maxLines: byClass(cls, { landscape: 3, square: 2, portrait: 3 }),
          priority: 1,
          gapBefore: 10 * k,
          color: theme.muted,
          maxSize: caps?.label,
        }),
      ],
    }));

  const maxCellH = (ah - (rows - 1) * gap) / rows;
  // Pass 1 finds each cell's sizes; later passes share the smallest so cells match.
  const first = specs(rectsFor(maxCellH, top)).map((sp) => fitStack(ctx, sp));
  const sizeOf = (r: StackResult, role: 0 | 1) => r.reports[role]?.size ?? Infinity;
  const caps = {
    value: Math.min(...first.map((r) => sizeOf(r, 0))),
    label: Math.min(...first.map((r) => sizeOf(r, 1))),
  };
  // Shrink cells to their content and centre the grid in the remaining space.
  const pass2 = specs(rectsFor(maxCellH, top), caps).map((sp) => fitStack(ctx, sp));
  const natural = Math.max(...pass2.map((r) => r.height)) + barH + pad;
  const cellH = Math.min(maxCellH, natural);
  const gridH = rows * cellH + (rows - 1) * gap;
  const y0 = top + Math.max(0, (ah - gridH) / 2);
  const rects = rectsFor(cellH, y0);
  const final = specs(rects, caps).map((sp) => fitStack(ctx, sp));
  rects.forEach((r, i) => {
    ctx.nodes.push({ kind: 'rect', x: r.x, y: r.y, w: Math.min(r.w, 72 * k), h: barH, rx: barH / 2, fill: accent });
    collect(ctx, final[i]!);
  });
}

const LAYOUTS = { headline, statement, split, code, number, quote, project, compare, checklist, stats };

/** The font pairing actually used: the chosen pair, with the custom font swapped in when it is available. */
function effectivePair(design: Design, measurer: Measurer, warnings: Warning[]): FontPair {
  const base = FONT_PAIRS[design.fontPairId];
  const cf = design.customFont;
  if (!cf) return base;
  const face = customFaceId(cf.id);
  if (!measurer.has(face)) {
    warnings.push({
      id: 'font-missing',
      field: null,
      kind: 'font-missing',
      severity: 'info',
      message: `The custom font “${cf.name}” is not in this browser, so the ${base.name} fonts are used.`,
      fix: 'Upload the font again under Style → Custom font, or remove it.',
    });
    return base;
  }
  return cf.use === 'display' ? { ...base, display: face } : { ...base, display: face, body: face, label: face };
}


/** Pure: turns a design into positioned scene nodes plus warnings. */
export function buildScene(design: Design, measurer: Measurer): Scene {
  const size = SIZES[design.sizeId];
  const k = sizeFactor(size);
  const comp = compositionFor(design);
  const density = DENSITY_FACTOR[comp.density];
  // Density scales the outer padding and the gaps between blocks; 'balanced' is the v1.1 spacing.
  const p = Math.round(64 * k * density);
  const baseTheme = THEMES[design.themeId];
  const accent = design.accent ?? baseTheme.accent;
  const cls = aspectClass(size);
  const plan = planDecor(design.decor, {
    W: size.width,
    H: size.height,
    p,
    k,
    cls,
    theme: baseTheme,
    accent,
    safe: { x: p, y: p, w: size.width - 2 * p, h: size.height - 2 * p },
  });
  // Text is checked against every colour it may sit on, including decor blends.
  const theme = plan.samples.length
    ? { ...baseTheme, backgroundSamples: [...baseTheme.backgroundSamples, ...plan.samples] }
    : baseTheme;
  const early: Warning[] = [];
  const ctx: LayoutCtx = {
    measurer,
    design,
    size,
    pair: effectivePair(design, measurer, early),
    theme,
    k,
    leading: LEADING_FACTOR[comp.leading],
    displayTracking: comp.tracking,
    gapScale: density,
    backgroundAt: plan.samplesAt ? (r) => [...theme.backgroundSamples, ...plan.samplesAt!(r)] : undefined,
    W: plan.area.W,
    H: plan.area.H,
    p,
    cls,
    accent,
    comp,
    rev: design.layoutRevision,
    nodes: [...plan.nodes],
    warnings: early,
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
    safeArea: { x: p, y: p, w: ctx.W - 2 * p, h: ctx.H - 2 * p },
    ariaLabel: ariaLabel || 'Empty cover image',
  };
}
