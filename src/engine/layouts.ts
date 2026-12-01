import { customFaceId, FONT_PAIRS, type FontPair } from '../data/fonts.js';
import { THEMES } from '../data/themes.js';
import { fitChecklist, fitChips, splitItems, type ListResult } from './blocks.js';
import { LAYOUT_FIELDS, type Design, type Field } from './design.js';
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
  return top < bottom ? top - 40 * k : bottom;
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
      src: 'image',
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

function project(ctx: LayoutCtx): void {
  const { p, W, H, k, cls, theme, accent, pair, measurer, design } = ctx;
  const footerTop = footer(ctx, p, W - 2 * p, H - p, 'start');

  // Tag chips sit directly above the footer.
  const chips = fitChips(ctx, {
    field: 'tags',
    label: label(ctx, 'tags'),
    x: p,
    w: W - 2 * p,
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

  collect(
    ctx,
    fitStack(ctx, {
      rect: { x: p, y: top, w: W - 2 * p, h: end - top },
      align: 'start',
      vAlign: byClass(cls, { landscape: 'center', square: 'end', portrait: 'end' }),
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
    fitStack(ctx, { rect: { x: p, y: p, w: W - 2 * p, h: (end - p) * share }, align: 'start', vAlign: 'start', blocks }),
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
  const p = Math.round(64 * k);
  const theme = THEMES[design.themeId];
  const early: Warning[] = [];
  const ctx: LayoutCtx = {
    measurer,
    design,
    size,
    pair: effectivePair(design, measurer, early),
    theme,
    k,
    W: size.width,
    H: size.height,
    p,
    cls: aspectClass(size),
    accent: design.accent ?? theme.accent,
    nodes: [],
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
    safeArea: { x: p, y: p, w: size.width - 2 * p, h: size.height - 2 * p },
    ariaLabel: ariaLabel || 'Empty cover image',
  };
}
