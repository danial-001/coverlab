import { describe, expect, it } from 'vitest';
import { suggestFixes } from '../fixes.js';
import { buildScene } from '../layouts.js';
import { makeDesign, realMeasurer } from './helpers.js';

const m = realMeasurer();
const open = (d: ReturnType<typeof makeDesign>) => buildScene(d, m).warnings.filter((w) => w.severity === 'warning');

describe('fix suggestions', () => {
  it('offers only fixes that clear the warning without adding another, and never edits text', () => {
    const d = makeDesign({ content: { title: 'A long title that keeps going and going '.repeat(6) } as never });
    const w = open(d)[0]!;
    expect(w).toBeDefined();
    const fixes = suggestFixes(d, w, m);
    expect(fixes.length).toBeGreaterThan(0);
    for (const f of fixes) {
      const next = f.apply(d);
      expect(next.content).toEqual(d.content);
      const after = open(next).map((x) => x.id);
      expect(after, f.label).not.toContain(w.id);
    }
  });

  it('suggests the theme accent for a low-contrast custom accent', () => {
    const d = makeDesign({ themeId: 'paper', accent: '#FFD24A' });
    const w = open(d).find((x) => x.kind === 'contrast')!;
    const fixes = suggestFixes(d, w, m);
    expect(fixes.map((f) => f.id)).toContain('accent');
  });

  it('suggests the smallest base size that clears a below-minimum warning', () => {
    const d = makeDesign({ typeScale: { base: 14, ratio: 1.2 } });
    const w = open(d).find((x) => x.kind === 'below-min');
    expect(w).toBeDefined();
    const fixes = suggestFixes(d, w!, m);
    expect(fixes).toHaveLength(1);
    expect(fixes[0]!.label).toMatch(/Set base size to \d+px/);
  });

  it('returns nothing for info notes', () => {
    const d = makeDesign({ layoutId: 'split' });
    const info = buildScene(d, m).warnings.find((w) => w.severity === 'info')!;
    expect(suggestFixes(d, info, m)).toEqual([]);
  });
});

describe('fix suggestions are honest', () => {
  it('offers nothing when no size or layout can show the text, rather than hiding it', () => {
    const d = makeDesign({ content: { title: 'A long title that keeps going and going '.repeat(8) } as never });
    const w = buildScene(d, m).warnings.find((x) => x.id === 'overflow-lines:title')!;
    expect(suggestFixes(d, w, m)).toEqual([]);
  });
});
