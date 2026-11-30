import { CODE_FACE, type FaceId, type FontPair } from '../data/fonts';
import type { Theme } from '../data/themes';
import { worstContrast } from './contrast';
import type { Design, Field } from './design';
import type { Measurer } from './measure';
import type { BlockReport, Rect, SceneNode, SceneText, Warning } from './scene';
import type { Size } from './sizes';
import { wrapText } from './wrap';

export type Role =
  | 'eyebrow'
  | 'author'
  | 'title'
  | 'statement'
  | 'quote'
  | 'subtitle'
  | 'number'
  | 'numberLabel'
  | 'code';

type FaceKind = 'display' | 'body' | 'label' | 'code';

/** Type-scale step, readable minimum (px on the reference card), and line height per role. */
export const ROLES: Record<Role, { face: FaceKind; step: number; min: number; lh: number }> = {
  eyebrow: { face: 'label', step: 0, min: 16, lh: 1.25 },
  author: { face: 'label', step: 0, min: 16, lh: 1.25 },
  title: { face: 'display', step: 4, min: 32, lh: 1.08 },
  statement: { face: 'display', step: 5, min: 36, lh: 1.08 },
  quote: { face: 'display', step: 3, min: 28, lh: 1.2 },
  subtitle: { face: 'body', step: 1, min: 20, lh: 1.35 },
  number: { face: 'display', step: 7, min: 64, lh: 1.0 },
  numberLabel: { face: 'body', step: 2, min: 20, lh: 1.25 },
  code: { face: 'code', step: 0, min: 14, lh: 1.5 },
};

/** Fraction of the region width text may use, leaving room for renderer differences (ADR 002). */
export const WIDTH_SAFETY = 0.98;

export type BlockSpec = {
  field: Field;
  label: string;
  role: Role;
  maxLines: number;
  /** Lower numbers shrink first when the stack is too tall. */
  priority: number;
  /** Space above this block, in px, when a previous block is present. */
  gapBefore: number;
  color: string;
  prefix?: string;
};

export type StackSpec = {
  rect: Rect;
  align: 'start' | 'middle';
  vAlign: 'start' | 'center' | 'end';
  blocks: BlockSpec[];
};

export type FitContext = {
  measurer: Measurer;
  design: Design;
  size: Size;
  pair: FontPair;
  theme: Theme;
  /** Scale factor relative to the reference card. */
  k: number;
};

export type StackResult = {
  nodes: SceneNode[];
  warnings: Warning[];
  reports: BlockReport[];
  /** Top of the first block (px). */
  top: number;
  /** Total stack height (px); 0 when every block is empty. */
  height: number;
};

type Working = {
  spec: BlockSpec;
  text: string;
  face: FaceId;
  tracking: number;
  pref: number;
  min: number;
  floor: number;
  size: number;
  lines: string[];
  brokeWord: boolean;
  maxWidth: number;
  isCode: boolean;
  lh: number;
};

function faceFor(kind: FaceKind, pair: FontPair): FaceId {
  if (kind === 'code') return CODE_FACE;
  return pair[kind];
}

export function preferredSize(ctx: FitContext, role: Role): number {
  const { base, ratio } = ctx.design.typeScale;
  return base * ratio ** ROLES[role].step * ctx.k;
}

function nextSmaller(size: number, floor: number): number {
  return Math.max(floor, size - Math.max(0.5, size * 0.02));
}

function codePadding(ctx: FitContext): number {
  return 22 * ctx.k;
}

export function fitStack(ctx: FitContext, spec: StackSpec): StackResult {
  const { measurer, pair, theme, k } = ctx;
  const warnings: Warning[] = [];
  const working: Working[] = [];

  for (const block of spec.blocks) {
    const raw = ctx.design.content[block.field] ?? '';
    if (raw.trim().length === 0) continue;
    const role = ROLES[block.role];
    const isLabel = role.face === 'label';
    let text = (block.prefix ?? '') + raw.replace(/\r/g, '');
    if (role.face === 'code') text = text.replace(/\t/g, '  ').replace(/\s+$/, '');
    else text = text.trim();
    if (isLabel && pair.labelUppercase) text = text.toUpperCase();

    const face = faceFor(role.face, pair);
    const tracking = isLabel ? pair.labelTracking : 0;
    const pref = preferredSize(ctx, block.role);
    const min = role.min * k;
    const floor = Math.min(min, pref);
    const isCode = role.face === 'code';
    const maxWidth = (isCode ? spec.rect.w - 2 * codePadding(ctx) : spec.rect.w) * WIDTH_SAFETY;

    if (pref < min - 0.01) {
      warnings.push({
        id: `below-min:${block.field}`,
        field: block.field,
        kind: 'below-min',
        severity: 'warning',
        message: `${block.label} is ${Math.round(pref)}px; the readable minimum at this size is ${Math.round(min)}px.`,
        fix: 'Increase the base size in Type scale.',
      });
    }

    const w: Working = {
      spec: block,
      text,
      face,
      tracking,
      pref,
      min,
      floor,
      size: pref,
      lines: [],
      brokeWord: false,
      maxWidth,
      isCode,
      lh: role.lh,
    };
    if (isCode) fitCode(ctx, w, warnings);
    else fitLines(measurer, w);
    working.push(w);
  }

  const gapsAndHeights = () =>
    working.reduce((sum, w, i) => sum + (i > 0 ? w.spec.gapBefore : 0) + blockHeight(ctx, w), 0);

  let total = gapsAndHeights();
  let heightOverflow = false;
  while (total > spec.rect.h + 0.5) {
    const candidate = working
      .filter((w) => w.size > w.floor + 0.01)
      .sort((a, b) => a.spec.priority - b.spec.priority)[0];
    if (!candidate) {
      heightOverflow = true;
      break;
    }
    candidate.size = Math.max(candidate.floor, candidate.size - Math.max(0.5, candidate.size * 0.03));
    if (!candidate.isCode) rewrap(measurer, candidate);
    total = gapsAndHeights();
  }

  if (heightOverflow) {
    const biggest = [...working].sort((a, b) => blockHeight(ctx, b) - blockHeight(ctx, a))[0];
    warnings.push({
      id: `overflow-height:${biggest?.spec.field ?? 'stack'}`,
      field: biggest?.spec.field ?? null,
      kind: 'overflow-height',
      severity: 'warning',
      message: `The text is too tall for ${ctx.size.width} × ${ctx.size.height} even at the smallest readable sizes.`,
      fix: `Shorten ${biggest?.spec.label ?? 'the text'}, or switch to a taller size.`,
    });
  }

  for (const w of working) {
    if (!w.isCode && w.lines.length > w.spec.maxLines) {
      warnings.push({
        id: `overflow-lines:${w.spec.field}`,
        field: w.spec.field,
        kind: 'overflow-lines',
        severity: 'warning',
        message: `${w.spec.label} needs ${w.lines.length} lines at the smallest readable size; this layout allows ${w.spec.maxLines}.`,
        fix: `Shorten it by about ${charsToCut(measurer, w)} characters, or pick a size with more room.`,
      });
    }
    if (w.isCode && w.lines.length > w.spec.maxLines) {
      warnings.push({
        id: `overflow-lines:${w.spec.field}`,
        field: w.spec.field,
        kind: 'overflow-lines',
        severity: 'warning',
        message: `${w.spec.label} has ${w.lines.length} lines; this layout shows at most ${w.spec.maxLines}.`,
        fix: `Remove ${w.lines.length - w.spec.maxLines} line${w.lines.length - w.spec.maxLines === 1 ? '' : 's'}.`,
      });
    }
    if (w.brokeWord) {
      const longest = w.text.split(/\s+/).sort((a, b) => b.length - a.length)[0] ?? '';
      warnings.push({
        id: `word-too-long:${w.spec.field}`,
        field: w.spec.field,
        kind: 'word-too-long',
        severity: 'warning',
        message: `“${truncate(longest, 24)}” in ${w.spec.label} is wider than the line, so it is split mid-word.`,
        fix: 'Shorten or hyphenate that word.',
      });
    }
  }

  // Position the stack.
  const overflowing = total > spec.rect.h;
  let top: number;
  if (overflowing || spec.vAlign === 'start') top = spec.rect.y;
  else if (spec.vAlign === 'center') top = spec.rect.y + (spec.rect.h - total) / 2;
  else top = spec.rect.y + spec.rect.h - total;

  const nodes: SceneNode[] = [];
  const reports: BlockReport[] = [];
  let y = top;
  working.forEach((w, i) => {
    if (i > 0) y += w.spec.gapBefore;
    const h = blockHeight(ctx, w);
    const node = placeBlock(ctx, spec, w, y);
    if (w.isCode) {
      nodes.push({
        kind: 'rect',
        x: spec.rect.x,
        y,
        w: spec.rect.w,
        h,
        fill: theme.panel,
        rx: 14 * k,
      });
    }
    nodes.push(node);

    const bg = w.isCode ? [theme.panel] : theme.backgroundSamples;
    const ratio = worstContrast(w.spec.color, bg);
    const required = w.size >= 48 * k ? 3 : 4.5;
    if (ratio < required) {
      warnings.push({
        id: `contrast:${w.spec.field}`,
        field: w.spec.field,
        kind: 'contrast',
        severity: 'warning',
        message: `${w.spec.label} has a contrast ratio of ${ratio.toFixed(1)}:1 against the background; it needs at least ${required}:1.`,
        fix: 'Pick a different accent colour or theme.',
      });
    }

    const blockWarn = warnings.some((x) => x.field === w.spec.field && x.kind !== 'contrast' && x.kind !== 'below-min');
    reports.push({
      field: w.spec.field,
      label: w.spec.label,
      bounds: w.isCode ? { x: spec.rect.x, y, w: spec.rect.w, h } : node.bounds,
      size: w.size,
      lines: w.lines.length,
      ok: !blockWarn,
    });
    y += h;
  });

  return { nodes, warnings, reports, top, height: total };
}

function fitLines(measurer: Measurer, w: Working): void {
  let size = w.pref;
  for (;;) {
    w.size = size;
    rewrap(measurer, w);
    const fits = w.lines.length <= w.spec.maxLines && !w.brokeWord;
    if (fits || size <= w.floor) return;
    size = nextSmaller(size, w.floor);
  }
}

function rewrap(measurer: Measurer, w: Working): void {
  const res = wrapText(w.text, w.maxWidth, (s) => measurer.width(s, w.face, w.size, w.tracking));
  w.lines = res.lines;
  w.brokeWord = res.brokeWord;
}

function fitCode(ctx: FitContext, w: Working, warnings: Warning[]): void {
  w.lines = w.text.split('\n');
  const widest = Math.max(...w.lines.map((l) => ctx.measurer.width(l, w.face, 1)));
  const fitSize = widest > 0 ? w.maxWidth / widest : w.pref;
  w.size = Math.max(w.floor, Math.min(w.pref, fitSize));
  if (fitSize < w.floor - 0.01) {
    const charWidth = ctx.measurer.width('0', w.face, w.floor);
    const fitChars = Math.floor(w.maxWidth / charWidth);
    warnings.push({
      id: `code-too-wide:${w.spec.field}`,
      field: w.spec.field,
      kind: 'code-too-wide',
      severity: 'warning',
      message: `The longest line in ${w.spec.label} does not fit, even at the ${Math.round(w.floor)}px minimum.`,
      fix: `Keep code lines under about ${fitChars} characters.`,
    });
  }
}

function blockHeight(ctx: FitContext, w: Working): number {
  const textH = w.lines.length * w.size * w.lh;
  return w.isCode ? textH + 2 * codePadding(ctx) : textH;
}

function placeBlock(ctx: FitContext, spec: StackSpec, w: Working, top: number): SceneText {
  const { ascender, descender } = ctx.measurer.metrics(w.face);
  const lineBox = w.size * w.lh;
  const glyphBox = (ascender - descender) * w.size;
  const inset = w.isCode ? codePadding(ctx) : 0;
  const x0 = spec.rect.x + inset;
  const anchor = spec.align === 'middle' && !w.isCode ? 'middle' : 'start';
  const x = anchor === 'middle' ? spec.rect.x + spec.rect.w / 2 : x0;

  const lines = w.lines.map((text, i) => ({
    text,
    x,
    y: top + inset + i * lineBox + (lineBox - glyphBox) / 2 + ascender * w.size,
  }));
  const widest = Math.max(0, ...w.lines.map((l) => ctx.measurer.width(l, w.face, w.size, w.tracking)));
  const bx = anchor === 'middle' ? x - widest / 2 : x0;
  return {
    kind: 'text',
    field: w.spec.field,
    face: w.face,
    size: w.size,
    fill: w.spec.color,
    anchor,
    tracking: w.tracking,
    lines,
    bounds: { x: bx, y: top + inset, w: widest, h: w.lines.length * lineBox },
    preserveSpace: w.isCode,
  };
}

function charsToCut(measurer: Measurer, w: Working): number {
  const flat = w.text.replace(/\n/g, ' ');
  const total = measurer.width(flat, w.face, w.size, w.tracking);
  const capacity = w.spec.maxLines * w.maxWidth * 0.9;
  const chars = [...flat].length;
  return Math.max(1, Math.ceil(chars * (1 - capacity / total)));
}

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}
