// Fitting for repeated elements: checklist items and tag chips. Both follow the
// solver's rule: one shared size, shrink to the readable minimum, then warn.

import type { Field } from './design.js';
import { contrastWarning, faceFor, missingGlyphWarning, nextSmaller, preferredSize, ROLES, WIDTH_SAFETY, type FitContext } from './fit.js';
import type { BlockReport, Rect, SceneNode, Warning } from './scene.js';
import { wrapText } from './wrap.js';

export type ListResult = {
  nodes: SceneNode[];
  warnings: Warning[];
  reports: BlockReport[];
  height: number;
};

export function splitItems(raw: string): string[] {
  return raw
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * A checklist: each item wraps beside a check mark, all items share one size,
 * and the size shrinks until every item fits its line limit and the list fits
 * the region height.
 */
export function fitChecklist(
  ctx: FitContext,
  opts: { field: Field; label: string; rect: Rect; maxItems: number; maxLinesPerItem: number; color: string; mark: string; markInk: string },
): ListResult {
  const { measurer, k, pair, theme } = ctx;
  const items = splitItems(ctx.design.content[opts.field] ?? '');
  const warnings: Warning[] = [];
  if (items.length === 0) return { nodes: [], warnings, reports: [], height: 0 };

  const role = ROLES.listItem;
  const face = faceFor(role.face, pair);
  const pref = preferredSize(ctx, 'listItem');
  const min = role.min * k;
  const floor = Math.min(min, pref);

  const all = items.join(' ');
  const missing = measurer.missing(all, face);
  if (missing.length) warnings.push(missingGlyphWarning(opts.field, opts.label, missing));

  const layout = (size: number) => {
    const markSize = size * 0.95;
    const indent = markSize + size * 0.6;
    const maxWidth = (opts.rect.w - indent) * WIDTH_SAFETY;
    let brokeWord = false;
    const wrapped = items.map((t) => {
      const r = wrapText(t, maxWidth, (s) => measurer.width(s, face, size));
      brokeWord ||= r.brokeWord;
      return r.lines;
    });
    const gap = size * 0.55;
    const height = wrapped.reduce((h, lines, i) => h + (i > 0 ? gap : 0) + lines.length * size * role.lh * (ctx.leading ?? 1), 0);
    const tooManyLines = wrapped.some((l) => l.length > opts.maxLinesPerItem);
    return { size, markSize, indent, wrapped, gap, height, brokeWord, tooManyLines };
  };

  let size = pref;
  let res = layout(size);
  while ((res.tooManyLines || res.brokeWord || res.height > opts.rect.h + 0.5) && size > floor) {
    size = nextSmaller(size, floor);
    res = layout(size);
  }

  if (items.length > opts.maxItems) {
    warnings.push({
      id: `overflow-lines:${opts.field}`,
      field: opts.field,
      kind: 'overflow-lines',
      severity: 'warning',
      message: `${opts.label} has ${items.length} items; this layout shows at most ${opts.maxItems} at this size.`,
      fix: `Remove ${items.length - opts.maxItems} item${items.length - opts.maxItems === 1 ? '' : 's'}, or pick a taller size.`,
    });
  } else if (res.tooManyLines) {
    warnings.push({
      id: `overflow-lines:${opts.field}`,
      field: opts.field,
      kind: 'overflow-lines',
      severity: 'warning',
      message: `An item in ${opts.label} needs more than ${opts.maxLinesPerItem} lines at the smallest readable size.`,
      fix: 'Shorten the longest item.',
    });
  }
  if (res.height > opts.rect.h + 0.5 && items.length <= opts.maxItems && !res.tooManyLines) {
    warnings.push({
      id: `overflow-height:${opts.field}`,
      field: opts.field,
      kind: 'overflow-height',
      severity: 'warning',
      message: `${opts.label} is too tall for this size even at the smallest readable size.`,
      fix: 'Shorten or remove an item, or pick a taller size.',
    });
  }
  if (res.brokeWord) {
    warnings.push({
      id: `word-too-long:${opts.field}`,
      field: opts.field,
      kind: 'word-too-long',
      severity: 'warning',
      message: `A word in ${opts.label} is wider than the line, so it is split mid-word.`,
      fix: 'Shorten or hyphenate that word.',
    });
  }
  const bgs = ctx.backgroundAt ? ctx.backgroundAt({ ...opts.rect, h: res.height }) : theme.backgroundSamples;
  const contrast = contrastWarning(ctx, opts.field, opts.label, opts.color, size, bgs);
  if (contrast) warnings.push(contrast);

  const { ascender, descender } = measurer.metrics(face);
  const lineBox = size * role.lh * (ctx.leading ?? 1);
  const glyphBox = (ascender - descender) * size;
  const nodes: SceneNode[] = [];
  const top = opts.rect.y + Math.max(0, (opts.rect.h - res.height) / 2);
  let y = top;
  let widest = 0;
  res.wrapped.forEach((lines, i) => {
    if (i > 0) y += res.gap;
    const m = res.markSize;
    const mx = opts.rect.x;
    const my = y + (lineBox - m) / 2;
    nodes.push({ kind: 'rect', x: mx, y: my, w: m, h: m, rx: m * 0.22, fill: opts.mark });
    nodes.push({
      kind: 'path',
      d: `M${r2(mx + m * 0.24)} ${r2(my + m * 0.52)} L${r2(mx + m * 0.43)} ${r2(my + m * 0.7)} L${r2(mx + m * 0.77)} ${r2(my + m * 0.32)}`,
      stroke: opts.markInk,
      strokeWidth: m * 0.13,
    });
    const tx = opts.rect.x + res.indent;
    const w = Math.max(0, ...lines.map((l) => measurer.width(l, face, size)));
    widest = Math.max(widest, res.indent + w);
    nodes.push({
      kind: 'text',
      field: opts.field,
      face,
      size,
      fill: opts.color,
      anchor: 'start',
      tracking: 0,
      lines: lines.map((text, j) => ({ text, x: tx, y: y + j * lineBox + (lineBox - glyphBox) / 2 + ascender * size })),
      bounds: { x: tx, y, w, h: lines.length * lineBox },
    });
    y += lines.length * lineBox;
  });

  const blockWarn = warnings.some((w) => w.kind !== 'contrast' && w.kind !== 'below-min');
  return {
    nodes,
    warnings,
    reports: [
      {
        field: opts.field,
        label: opts.label,
        bounds: { x: opts.rect.x, y: top, w: widest, h: res.height },
        size,
        lines: res.wrapped.reduce((n, l) => n + l.length, 0),
        ok: !blockWarn,
      },
    ],
    height: res.height,
  };
}

export function splitTags(raw: string): string[] {
  return raw
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Tag chips, flowed into rows from the bottom of `rect` upward is not needed:
 * rows are laid out top-down and the caller positions the block by its height.
 */
export function fitChips(
  ctx: FitContext,
  opts: { field: Field; label: string; x: number; w: number; maxRows: number; fill: string; color: string },
): { height: number; place(top: number): ListResult } {
  const { measurer, k, pair } = ctx;
  const tags = splitTags(ctx.design.content[opts.field] ?? '');
  const warnings: Warning[] = [];
  const empty = { height: 0, place: () => ({ nodes: [], warnings: [], reports: [], height: 0 }) };
  if (tags.length === 0) return empty;

  const role = ROLES.chip;
  const face = faceFor(role.face, pair);
  const upper = pair.labelUppercase;
  const tracking = pair.labelTracking;
  const texts = tags.map((t) => (upper ? t.toUpperCase() : t));
  const pref = preferredSize(ctx, 'chip');
  const floor = Math.min(role.min * k, pref);
  const missing = measurer.missing(texts.join(''), face);
  if (missing.length) warnings.push(missingGlyphWarning(opts.field, opts.label, missing));

  const layout = (size: number) => {
    const padX = size * 0.85;
    const padY = size * 0.5;
    const gap = size * 0.6;
    const chipH = size * role.lh + 2 * padY;
    const rows: { text: string; w: number }[][] = [[]];
    let rowW = 0;
    let tooWide = false;
    for (const text of texts) {
      const w = measurer.width(text, face, size, tracking) + 2 * padX;
      if (w > opts.w) tooWide = true;
      const row = rows[rows.length - 1]!;
      if (row.length > 0 && rowW + gap + w > opts.w) {
        rows.push([{ text, w }]);
        rowW = w;
      } else {
        row.push({ text, w });
        rowW += (row.length > 1 ? gap : 0) + w;
      }
    }
    return { size, padX, padY, gap, chipH, rows, tooWide, height: rows.length * chipH + (rows.length - 1) * gap };
  };

  let size = pref;
  let res = layout(size);
  while ((res.rows.length > opts.maxRows || res.tooWide) && size > floor) {
    size = nextSmaller(size, floor);
    res = layout(size);
  }
  if (res.rows.length > opts.maxRows) {
    warnings.push({
      id: `overflow-lines:${opts.field}`,
      field: opts.field,
      kind: 'overflow-lines',
      severity: 'warning',
      message: `${opts.label} need ${res.rows.length} rows at the smallest readable size; this layout allows ${opts.maxRows}.`,
      fix: 'Remove a tag or shorten them.',
    });
  }
  if (res.tooWide) {
    warnings.push({
      id: `word-too-long:${opts.field}`,
      field: opts.field,
      kind: 'word-too-long',
      severity: 'warning',
      message: `A tag in ${opts.label} is wider than the card.`,
      fix: 'Shorten the longest tag.',
    });
  }
  const contrast = contrastWarning(ctx, opts.field, opts.label, opts.color, size, [opts.fill]);
  if (contrast) warnings.push(contrast);

  return {
    height: res.height,
    place(top: number) {
      const { ascender, descender } = measurer.metrics(face);
      const glyphBox = (ascender - descender) * size;
      const nodes: SceneNode[] = [];
      let widest = 0;
      res.rows.forEach((row, r) => {
        let x = opts.x;
        const y = top + r * (res.chipH + res.gap);
        for (const chip of row) {
          nodes.push({ kind: 'rect', x, y, w: chip.w, h: res.chipH, rx: res.chipH / 2, fill: opts.fill });
          nodes.push({
            kind: 'text',
            field: opts.field,
            face,
            size,
            fill: opts.color,
            anchor: 'start',
            tracking,
            lines: [{ text: chip.text, x: x + res.padX, y: y + (res.chipH - glyphBox) / 2 + ascender * size }],
            bounds: { x, y, w: chip.w, h: res.chipH },
          });
          x += chip.w + res.gap;
        }
        widest = Math.max(widest, x - res.gap - opts.x);
      });
      const blockWarn = warnings.some((w) => w.kind !== 'contrast' && w.kind !== 'below-min');
      return {
        nodes,
        warnings,
        reports: [
          {
            field: opts.field,
            label: opts.label,
            bounds: { x: opts.x, y: top, w: widest, h: res.height },
            size,
            lines: res.rows.length,
            ok: !blockWarn,
          },
        ],
        height: res.height,
      };
    },
  };
}

const r2 = (v: number) => Math.round(v * 100) / 100;
