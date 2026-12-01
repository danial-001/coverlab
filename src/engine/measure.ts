import opentype from 'opentype.js';
import { inRanges, parseUnicodeRange, type FaceId } from '../data/fonts.js';
import { readPairKerning, type PairKerning } from './gposKern.js';

export type FontMetrics = {
  /** Ascender in em (positive). */
  ascender: number;
  /** Descender in em (negative). */
  descender: number;
};

export interface Measurer {
  /** Advance width in px, including kerning, ligatures, and per-character tracking (em). */
  width(text: string, face: FaceId, size: number, tracking?: number): number;
  metrics(face: FaceId): FontMetrics;
  /** Whether any file for this face is loaded (custom fonts may be absent). */
  has(face: FaceId): boolean;
  /** Characters in `text` that no loaded file for `face` can draw (unique, in order). */
  missing(text: string, face: FaceId): string[];
  /**
   * SVG path data for `text` drawn as glyph outlines with its left edge at x
   * and baseline at y. Used by the server renderer (ADR 007).
   */
  outline(text: string, face: FaceId, size: number, tracking: number, x: number, y: number): string;
}

export type FontSource = {
  face: FaceId;
  /** CSS unicode-range of this file; null means the file covers everything it contains. */
  unicodeRange: string | null;
  buffer: ArrayBuffer;
};

export interface MutableMeasurer extends Measurer {
  add(source: FontSource): void;
}

type Loaded = {
  font: opentype.Font;
  ranges: [number, number][] | null;
  /** First glyph index → ligatures starting with it, longest first. */
  ligatures: Map<number, { sub: number[]; by: number }[]>;
  /** GPOS pair kerning read by us (null: use opentype.js, which reads the legacy kern table). */
  kern: PairKerning | null;
};

type Run = { file: Loaded; glyphs: opentype.Glyph[]; chars: number };

function readLigatures(font: opentype.Font): Loaded['ligatures'] {
  const map: Loaded['ligatures'] = new Map();
  let list: { sub: number[]; by: number }[] = [];
  try {
    // Present in opentype.js 2.x, missing from its published typings.
    const sub = font.substitution as unknown as { getLigatures(f: string, s: string, l: string): { sub: number[]; by: number }[] };
    list = sub.getLigatures('liga', 'latn', 'dflt');
  } catch {
    // Fonts without (or with unreadable) ligature tables are measured without them.
  }
  for (const lig of list) {
    const first = lig.sub[0];
    if (first === undefined) continue;
    const arr = map.get(first) ?? [];
    arr.push(lig);
    map.set(first, arr);
  }
  for (const arr of map.values()) arr.sort((a, b) => b.sub.length - a.sub.length);
  return map;
}

/**
 * Builds a measurer from raw font files (ADR 002, ADR 005).
 *
 * Each face may be split into several character-set files. A character is
 * drawn by the last-defined file whose unicode-range covers it and that has a
 * glyph for it, which is how browsers resolve @font-face rules sharing a family.
 *
 * Widths are glyph advances plus pair kerning (GPOS, read in gposKern.ts because
 * opentype.js skips extension lookups) plus standard ligatures (`liga`),
 * read directly from the font tables. We do not run opentype.js's full shaping
 * pipeline because it throws on contextual lookups in some of our fonts.
 * Browsers turn off optional ligatures when letter-spacing is set, so tracked
 * text is measured without them.
 */
export function createOpentypeMeasurer(sources: FontSource[] = []): MutableMeasurer {
  const files = new Map<FaceId, Loaded[]>();
  const cache = new Map<string, number>();

  function filesOf(face: FaceId): Loaded[] {
    const f = files.get(face);
    if (!f || f.length === 0) throw new Error(`Font not loaded: ${face}`);
    return f;
  }

  /** Resolves each character to a file and glyph, grouped into same-file runs. */
  function runs(text: string, face: FaceId): Run[] {
    const list = filesOf(face);
    const out: Run[] = [];
    for (const ch of text) {
      const cp = ch.codePointAt(0)!;
      let file: Loaded | undefined;
      for (let i = list.length - 1; i >= 0; i--) {
        const f = list[i]!;
        if ((f.ranges === null || inRanges(cp, f.ranges)) && f.font.charToGlyphIndex(ch) > 0) {
          file = f;
          break;
        }
      }
      // No file has it: the browser shows the primary file's missing-glyph box.
      file ??= list[list.length - 1]!;
      const glyph = file.font.charToGlyph(ch);
      const last = out[out.length - 1];
      if (last && last.file === file) {
        last.glyphs.push(glyph);
        last.chars++;
      } else out.push({ file, glyphs: [glyph], chars: 1 });
    }
    return out;
  }

  function applyLigatures(run: Run): opentype.Glyph[] {
    const { font, ligatures } = run.file;
    if (ligatures.size === 0) return run.glyphs;
    const out: opentype.Glyph[] = [];
    const g = run.glyphs;
    for (let i = 0; i < g.length; ) {
      const candidates = ligatures.get(g[i]!.index);
      const match = candidates?.find((l) => l.sub.every((idx, j) => g[i + j]?.index === idx));
      if (match) {
        out.push(font.glyphs.get(match.by));
        i += match.sub.length;
      } else {
        out.push(g[i]!);
        i++;
      }
    }
    return out;
  }

  /** Walks the shaped glyphs, calling `draw` with each glyph's pen position in em. */
  function shape(text: string, face: FaceId, tracking: number, draw?: (g: opentype.Glyph, f: opentype.Font, xEm: number) => void): number {
    let em = 0;
    for (const run of runs(text, face)) {
      const { font } = run.file;
      const glyphs = tracking === 0 ? applyLigatures(run) : run.glyphs;
      let prev: opentype.Glyph | null = null;
      for (const g of glyphs) {
        if (prev) em += (run.file.kern ? run.file.kern(prev.index, g.index) : font.getKerningValue(prev, g)) / font.unitsPerEm;
        draw?.(g, font, em);
        em += (g.advanceWidth ?? 0) / font.unitsPerEm + tracking;
        prev = g;
      }
    }
    return em;
  }

  const measurer: MutableMeasurer = {
    add({ face, unicodeRange, buffer }) {
      const font = opentype.parse(buffer);
      const list = files.get(face) ?? [];
      list.push({
        font,
        ranges: unicodeRange ? parseUnicodeRange(unicodeRange) : null,
        ligatures: readLigatures(font),
        kern: readPairKerning(buffer),
      });
      files.set(face, list);
      // Widths for this face may change now that more characters resolve.
      for (const key of cache.keys()) if (key.startsWith(`${face}\u0000`)) cache.delete(key);
    },

    width(text, face, size, tracking = 0) {
      if (text.length === 0) return 0;
      const key = `${face}\u0000${tracking}\u0000${text}`;
      let em = cache.get(key);
      if (em === undefined) {
        em = shape(text, face, tracking);
        cache.set(key, em);
      }
      return em * size;
    },

    metrics(face) {
      const list = filesOf(face);
      const f = list[list.length - 1]!.font;
      return { ascender: f.ascender / f.unitsPerEm, descender: f.descender / f.unitsPerEm };
    },

    has(face) {
      return (files.get(face)?.length ?? 0) > 0;
    },

    missing(text, face) {
      const list = filesOf(face);
      const out: string[] = [];
      for (const ch of new Set(text)) {
        if (/\s/.test(ch)) continue;
        const cp = ch.codePointAt(0)!;
        const ok = list.some((f) => (f.ranges === null || inRanges(cp, f.ranges)) && f.font.charToGlyphIndex(ch) > 0);
        if (!ok) out.push(ch);
      }
      return out;
    },

    outline(text, face, size, tracking, x, y) {
      let d = '';
      shape(text, face, tracking, (g, _f, xEm) => {
        d += g.getPath(x + xEm * size, y, size).toPathData(2);
      });
      return d;
    },
  };
  for (const src of sources) measurer.add(src);
  return measurer;
}
