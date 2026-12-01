import { describe, expect, it } from 'vitest';
import { THEME_IDS, THEMES } from '../../data/themes';
import { worstContrast } from '../contrast';
import { EMPTY_CONTENT, LAYOUT_IDS } from '../design';
import { buildScene, parseProgress, parseStats } from '../layouts';
import type { SceneImage, SceneRect, SceneText } from '../scene';
import { SIZE_IDS } from '../sizes';
import { makeDesign, realMeasurer } from './helpers';

const m = realMeasurer();
const texts = (scene: ReturnType<typeof buildScene>, field: string) =>
  scene.nodes.filter((n): n is SceneText => n.kind === 'text' && n.field === field);

describe('themes', () => {
  it('every theme passes WCAG 4.5:1 for text, muted text, and accent on its background and panel', () => {
    for (const id of THEME_IDS) {
      const t = THEMES[id];
      for (const color of [t.text, t.muted, t.accent]) {
        expect(worstContrast(color, t.backgroundSamples), `${id} ${color}`).toBeGreaterThanOrEqual(4.5);
      }
      expect(worstContrast(t.text, [t.panel]), `${id} text on panel`).toBeGreaterThanOrEqual(4.5);
      expect(worstContrast(t.muted, [t.panel]), `${id} muted on panel`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('every theme has a light/dark partner that points back', () => {
    for (const id of THEME_IDS) {
      const t = THEMES[id];
      const partner = THEMES[t.partner];
      expect(partner.partner).toBe(id);
      expect(partner.mode).not.toBe(t.mode);
    }
  });

  it('every layout × theme renders the sample content with no contrast warnings', () => {
    for (const layoutId of LAYOUT_IDS) {
      for (const themeId of THEME_IDS) {
        for (let i = 0; i < 8; i++) {
          const scene = buildScene(makeDesign({ layoutId, themeId }, i), m);
          const contrast = scene.warnings.filter((w) => w.kind === 'contrast');
          expect(contrast, `${layoutId}/${themeId}/sample ${i}`).toEqual([]);
        }
      }
    }
  });
});

describe('project card', () => {
  it('parses progress in several forms', () => {
    expect(parseProgress('01/50')).toEqual({ done: 1, total: 50 });
    expect(parseProgress('Project 7 of 50')).toEqual({ done: 7, total: 50 });
    expect(parseProgress('60 / 50')).toEqual({ done: 50, total: 50 });
    expect(parseProgress('soon')).toBeNull();
    expect(parseProgress('1/0')).toBeNull();
  });

  it('draws the progress bar in proportion', () => {
    const scene = buildScene(makeDesign({}, 4), m); // Project card sample, 01/50
    const rects = scene.nodes.filter((n): n is SceneRect => n.kind === 'rect');
    const track = rects.find((r) => r.w > 800 && r.h < 10)!;
    const fill = rects.find((r) => r !== track && r.y === track.y && r.h === track.h)!;
    expect(fill.w).toBeCloseTo(Math.max(track.h, track.w / 50), 1);
  });

  it('flows tags into chips and warns when they need too many rows', () => {
    const ok = buildScene(makeDesign({}, 4), m);
    expect(texts(ok, 'tags').map((t) => t.lines[0]!.text)).toEqual(['CREATIVE', 'REACT', 'TYPESCRIPT', 'OPENTYPE.JS']);
    const many = buildScene(
      makeDesign({ sizeId: 'og', content: { ...EMPTY_CONTENT, title: 'X', tags: Array.from({ length: 20 }, (_, i) => `Tag ${i}`).join(',') } }, 4),
      m,
    );
    expect(many.warnings.some((w) => w.field === 'tags' && w.kind === 'overflow-lines')).toBe(true);
  });
});

describe('checklist, compare, stats', () => {
  it('checklist warns when there are more items than the layout shows', () => {
    const items = Array.from({ length: 6 }, (_, i) => `Item ${i}`).join('\n');
    const scene = buildScene(makeDesign({ sizeId: 'og', content: { ...EMPTY_CONTENT, title: 'T', items } }, 6), m);
    const w = scene.warnings.find((x) => x.field === 'items');
    expect(w?.message).toMatch(/6 items; this layout shows at most 4/);
  });

  it('checklist draws one check mark per item', () => {
    const scene = buildScene(makeDesign({}, 6), m);
    expect(scene.nodes.filter((n) => n.kind === 'path')).toHaveLength(4);
  });

  it('before/after sides share one text size', () => {
    const scene = buildScene(makeDesign({}, 5), m);
    const left = texts(scene, 'left')[0]!;
    const right = texts(scene, 'right')[0]!;
    expect(left.size).toBeCloseTo(right.size, 5);
  });

  it('stat grid parses "value | label" lines and warns past four', () => {
    expect(parseStats('10 | layouts\n4|sizes\n\n99')).toEqual([
      { value: '10', label: 'layouts' },
      { value: '4', label: 'sizes' },
      { value: '99', label: '' },
    ]);
    const stats = Array.from({ length: 5 }, (_, i) => `${i} | x`).join('\n');
    const scene = buildScene(makeDesign({ content: { ...EMPTY_CONTENT, title: 'T', stats } }, 7), m);
    expect(scene.warnings.find((w) => w.field === 'stats')?.message).toMatch(/5 entries; this layout shows the first 4/);
  });

  it('stat grid values share one size', () => {
    const scene = buildScene(makeDesign({}, 7), m);
    const sizes = new Set(texts(scene, 'stats').filter((t) => t.lines.length === 1 && /^\d+$/.test(t.lines[0]!.text)).map((t) => t.size.toFixed(3)));
    expect(sizes.size).toBe(1);
  });
});

describe('brand logo and custom fonts', () => {
  const logo = { blobId: 'logo', width: 400, height: 100 };

  it('every layout and size places the logo inside the safe area', () => {
    for (const layoutId of LAYOUT_IDS) {
      for (const sizeId of SIZE_IDS) {
        const scene = buildScene(makeDesign({ layoutId, sizeId, logo }), m);
        const img = scene.nodes.find((n): n is SceneImage => n.kind === 'image' && n.src === 'logo');
        expect(img, `${layoutId}/${sizeId}`).toBeDefined();
        const s = scene.safeArea;
        expect(img!.x).toBeGreaterThanOrEqual(s.x - 0.5);
        expect(img!.x + img!.w).toBeLessThanOrEqual(s.x + s.w + 0.5);
        expect(img!.y + img!.h).toBeLessThanOrEqual(s.y + s.h + 0.5);
      }
    }
  });

  it('the author line makes room for the logo', () => {
    const scene = buildScene(makeDesign({ logo }), m);
    const author = texts(scene, 'author')[0]!;
    const img = scene.nodes.find((n): n is SceneImage => n.kind === 'image' && n.src === 'logo')!;
    expect(author.bounds.x + author.bounds.w).toBeLessThan(img.x);
  });

  it('a custom font that is not loaded falls back to the pairing with an info note', () => {
    const scene = buildScene(makeDesign({ customFont: { id: 'gone', name: 'Gone Sans', use: 'all' } }), m);
    const w = scene.warnings.find((x) => x.kind === 'font-missing');
    expect(w?.severity).toBe('info');
    expect(w?.message).toContain('Gone Sans');
    expect(texts(scene, 'title')[0]!.face).toBe('space-grotesk-700');
  });

  it('a character the font cannot draw is named in a warning', () => {
    const scene = buildScene(makeDesign({ content: { title: 'Привет мир' } as never }), m);
    const w = scene.warnings.find((x) => x.kind === 'missing-glyph' && x.field === 'title');
    expect(w?.message).toContain('“П”');
  });
});
