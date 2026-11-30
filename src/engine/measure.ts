import opentype from 'opentype.js';
import type { FaceId } from '../data/fonts';

export type FontMetrics = {
  /** Ascender in em (positive). */
  ascender: number;
  /** Descender in em (negative). */
  descender: number;
};

export interface Measurer {
  /** Advance width in px, including kerning and per-character tracking (em). */
  width(text: string, face: FaceId, size: number, tracking?: number): number;
  metrics(face: FaceId): FontMetrics;
}

/**
 * Builds a measurer from the raw font files.
 *
 * Widths are glyph advances plus pair kerning, read directly from the font.
 * We do not run opentype.js's shaping pipeline: our fonts are Latin-only and
 * its composition step fails on some lookups. Ligatures (e.g. "fi") are not
 * applied; their width difference is covered by the solver's safety margin.
 */
export function createOpentypeMeasurer(buffers: Record<FaceId, ArrayBuffer>): Measurer {
  const fonts = new Map<FaceId, opentype.Font>();
  for (const [face, buf] of Object.entries(buffers) as [FaceId, ArrayBuffer][]) {
    fonts.set(face, opentype.parse(buf));
  }
  const cache = new Map<string, number>();

  function font(face: FaceId): opentype.Font {
    const f = fonts.get(face);
    if (!f) throw new Error(`Font not loaded: ${face}`);
    return f;
  }

  /** Width in em. */
  function advance(f: opentype.Font, text: string): number {
    let units = 0;
    let prev: opentype.Glyph | null = null;
    for (const ch of text) {
      const g = f.charToGlyph(ch);
      if (prev) units += f.getKerningValue(prev, g);
      units += g.advanceWidth ?? 0;
      prev = g;
    }
    return units / f.unitsPerEm;
  }

  return {
    width(text, face, size, tracking = 0) {
      if (text.length === 0) return 0;
      const key = `${face}\u0000${text}`;
      let em = cache.get(key);
      if (em === undefined) {
        em = advance(font(face), text);
        cache.set(key, em);
      }
      const chars = [...text].length;
      return em * size + tracking * size * chars;
    },
    metrics(face) {
      const f = font(face);
      return { ascender: f.ascender / f.unitsPerEm, descender: f.descender / f.unitsPerEm };
    },
  };
}
