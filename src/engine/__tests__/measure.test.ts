import { describe, expect, it } from 'vitest';
import { realMeasurer } from './helpers';

const m = realMeasurer();

describe('measurer (ADR 005)', () => {
  const contours = (d: string) => (d.match(/M/g) ?? []).length;

  it('applies standard ligatures: "fi" in Space Grotesk is drawn as one glyph', () => {
    // f (1 contour) + i (stem + dot) = 3 contours; the fi ligature has 2.
    expect(contours(m.outline('fi', 'space-grotesk-700', 100, 0, 0, 0))).toBe(2);
  });

  it('measures the width change a ligature causes (Source Sans 3 "ft")', () => {
    const lig = m.width('ft', 'source-sans-3-400', 100);
    const apart = m.width('ft', 'source-sans-3-400', 100, 1e-9);
    expect(apart - lig).toBeGreaterThan(3);
  });

  it('skips ligatures when letter-spacing is set, as browsers do', () => {
    expect(contours(m.outline('fi', 'space-grotesk-700', 100, 0.1, 0, 0))).toBe(3);
  });

  it('fonts without a liga table measure the same with or without ligatures', () => {
    const w = m.width('office', 'inter-400', 100);
    const sum = [...'office'].reduce((s, c) => s + m.width(c, 'inter-400', 100), 0);
    // Kerning may differ slightly, but there is no ligature substitution.
    expect(Math.abs(w - sum)).toBeLessThan(6);
  });

  it('measures Cyrillic, Greek, Latin Extended and Vietnamese with their own character-set files', () => {
    for (const text of ['Привет', 'Ελλάδα', 'Łódź', 'Tiếng Việt']) {
      expect(m.missing(text, 'inter-400'), text).toEqual([]);
      expect(m.width(text, 'inter-400', 40)).toBeGreaterThan(40);
    }
  });

  it('reports characters a face cannot draw', () => {
    expect(m.missing('Привет', 'space-grotesk-700')).toEqual(['П', 'р', 'и', 'в', 'е', 'т']);
    expect(m.missing('Hello world', 'space-grotesk-700')).toEqual([]);
  });

  it('outlines text whose extent matches the measured width', () => {
    const d = m.outline('CoverLab', 'space-grotesk-700', 100, 0, 10, 100);
    expect(d).toMatch(/^M/);
    const xs = [...d.matchAll(/[MLQCZ]\s*(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((x) => Number(x[1]));
    const width = m.width('CoverLab', 'space-grotesk-700', 100);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(10 - 5);
    expect(Math.max(...xs)).toBeLessThanOrEqual(10 + width + 1);
    expect(Math.max(...xs)).toBeGreaterThan(10 + width * 0.9);
  });
});
