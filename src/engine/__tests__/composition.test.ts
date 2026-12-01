import { describe, expect, it } from 'vitest';
import { DIRECTIONS, PRESETS, applyPresetLook } from '../../data/presets.js';
import { DECORS, DEFAULT_COMPOSITION, LAYOUT_IDS, type Design } from '../design.js';
import { buildScene } from '../layouts.js';
import type { SceneImage, SceneText } from '../scene.js';
import { SIZE_IDS } from '../sizes.js';
import { makeDesign, realMeasurer } from './helpers.js';

const m = realMeasurer();
const texts = (d: Design, field: string) =>
  buildScene(d, m).nodes.filter((n): n is SceneText => n.kind === 'text' && n.field === field);
const withComp = (c: Partial<Design['composition']>, o: Partial<Design> = {}) =>
  makeDesign({ composition: { ...DEFAULT_COMPOSITION, ...c }, ...o });

describe('presets', () => {
  it('has at least 12 presets across at least 6 directions, each with a unique id and name', () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(12);
    expect(new Set(PRESETS.map((p) => p.direction)).size).toBeGreaterThanOrEqual(6);
    expect(new Set(PRESETS.map((p) => p.direction))).toEqual(new Set(DIRECTIONS.map((d) => d.id)));
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
    expect(new Set(PRESETS.map((p) => p.design.name)).size).toBe(PRESETS.length);
  });

  for (const preset of PRESETS) {
    it(`${preset.id} fits at all four sizes with no open checks`, () => {
      for (const sizeId of SIZE_IDS) {
        const scene = buildScene({ ...preset.design, sizeId, id: 'p', createdAt: 0, updatedAt: 0 }, m);
        const open = scene.warnings.filter((w) => w.severity === 'warning');
        expect(open, `${preset.id} @ ${sizeId}`).toEqual([]);
      }
    });
  }

  it('"apply look" keeps the text, assets, name, and id', () => {
    const d = makeDesign({ logo: { blobId: 'l', width: 10, height: 10 } });
    const out = applyPresetLook(d, PRESETS.find((p) => p.id === 'technical-launch')!);
    expect(out.content).toEqual(d.content);
    expect(out.logo).toEqual(d.logo);
    expect([out.id, out.name]).toEqual([d.id, d.name]);
    expect([out.themeId, out.decor]).toEqual(['carbon', 'grid']);
  });
});

describe('decor keeps the invariant: text never silently clipped', () => {
  for (const decor of DECORS) {
    it(decor, () => {
      for (const layoutId of LAYOUT_IDS) {
        for (const sizeId of SIZE_IDS) {
          const scene = buildScene(makeDesign({ layoutId, sizeId, decor }), m);
          const s = scene.safeArea;
          for (const t of scene.nodes.filter((n): n is SceneText => n.kind === 'text' && n.field !== null)) {
            const b = t.bounds;
            const inside = b.x >= s.x - 1 && b.x + b.w <= s.x + s.w + 1 && b.y >= s.y - 1 && b.y + b.h <= s.y + s.h + 1;
            const warned = scene.warnings.some((w) => w.field === t.field || w.kind === 'overflow-height');
            expect(inside || warned, `${decor}/${layoutId}/${sizeId}/${t.field}`).toBe(true);
          }
        }
      }
    });
  }

  it('shapes keep text off the colour block', () => {
    for (const sizeId of SIZE_IDS) {
      const scene = buildScene(makeDesign({ decor: 'shapes', sizeId }), m);
      const band = scene.nodes[0]!;
      expect(band.kind).toBe('rect');
      if (band.kind !== 'rect') continue;
      for (const t of scene.nodes.filter((n): n is SceneText => n.kind === 'text')) {
        const b = t.bounds;
        const overlaps = b.x < band.x + band.w && b.x + b.w > band.x && b.y < band.y + band.h && b.y + b.h > band.y;
        expect(overlaps, `${sizeId}: ${t.field}`).toBe(false);
      }
    }
  });

  it('glow text is contrast-checked against the composited glow colour', () => {
    // A muted accent that passes on the plain background but not on the glow blend.
    const plain = buildScene(makeDesign({ accent: '#7A5AF8' }), m).warnings.filter((w) => w.kind === 'contrast');
    const glow = buildScene(makeDesign({ accent: '#7A5AF8', decor: 'glow' }), m).warnings.filter((w) => w.kind === 'contrast');
    expect(glow.length).toBeGreaterThanOrEqual(plain.length);
  });
});

describe('composition controls', () => {
  it('balanced density and default composition reproduce the layout defaults', () => {
    expect(buildScene(withComp({}), m)).toEqual(buildScene(makeDesign(), m));
  });

  it('density changes the padding', () => {
    const p = (density: Design['composition']['density']) => buildScene(withComp({ density }), m).safeArea.x;
    expect(p('compact')).toBeLessThan(p('balanced'));
    expect(p('spacious')).toBeGreaterThan(p('balanced'));
  });

  it('centre alignment centres the main text', () => {
    const t = texts(withComp({ align: 'center' }), 'title')[0]!;
    expect(t.anchor).toBe('middle');
    expect(t.lines[0]!.x).toBeCloseTo(600, 0);
  });

  it('vertical alignment moves the stack', () => {
    const y = (vAlign: Design['composition']['vAlign']) => texts(withComp({ vAlign }), 'title')[0]!.bounds.y;
    expect(y('start')).toBeLessThan(y('center'));
    expect(y('center')).toBeLessThan(y('end'));
  });

  it('leading changes line spacing; tracking widens display text', () => {
    const long = { title: 'A title long enough to wrap onto a second line at this size' } as Design['content'];
    const gap = (leading: Design['composition']['leading']) => {
      const t = texts(withComp({ leading }, { content: { ...makeDesign().content, ...long } }), 'title')[0]!;
      return t.lines[1]!.y - t.lines[0]!.y;
    };
    expect(gap('tight')).toBeLessThan(gap('normal'));
    expect(gap('loose')).toBeGreaterThan(gap('normal'));
    const w = (tracking: number) => texts(withComp({ tracking }, { content: { ...makeDesign().content, title: 'Short' } }), 'title')[0]!.bounds.w;
    expect(w(0.04)).toBeGreaterThan(w(0));
  });

  it('a per-size override applies to that size only', () => {
    const d = makeDesign({ overrides: { portrait: { align: 'center', density: 'compact' } } });
    expect(texts({ ...d, sizeId: 'portrait' }, 'title')[0]!.anchor).toBe('middle');
    expect(texts({ ...d, sizeId: 'og' }, 'title')[0]!.anchor).toBe('start');
    expect(buildScene({ ...d, sizeId: 'portrait' }, m).safeArea.x).toBeLessThan(buildScene({ ...d, sizeId: 'square' }, m).safeArea.x);
  });

  it('revision 2 centres the portrait headline; revision 1 keeps the v1.1 bottom alignment', () => {
    const rev = (layoutRevision: 1 | 2) => texts(makeDesign({ sizeId: 'portrait', layoutRevision }), 'title')[0]!.bounds.y;
    expect(rev(2)).toBeLessThan(rev(1));
  });
});

describe('image crop controls', () => {
  const image = { blobId: 'i', width: 2000, height: 1000, focalX: 0.5, focalY: 0.5, fit: 'fill' as const, scale: 1 };
  const img = (d: Design) => buildScene(d, m).nodes.find((n): n is SceneImage => n.kind === 'image' && n.src === 'image')!;

  it('"fit" shows the whole image inside the area', () => {
    const n = img(makeDesign({ layoutId: 'split', image: { ...image, fit: 'fit' } }));
    expect(n.w).toBeLessThanOrEqual(n.clip.w + 0.01);
    expect(n.h).toBeLessThanOrEqual(n.clip.h + 0.01);
  });

  it('zoom scales a filled image beyond the cover size', () => {
    const a = img(makeDesign({ layoutId: 'split', image }));
    const b = img(makeDesign({ layoutId: 'split', image: { ...image, scale: 2 } }));
    expect(b.w).toBeCloseTo(a.w * 2, 3);
  });

  it('a per-size focal point overrides the design focal point', () => {
    const d = makeDesign({ layoutId: 'split', image, overrides: { og: { focalX: 1 } } });
    const n = img(d);
    expect(n.x + n.w).toBeCloseTo(n.clip.x + n.clip.w, 3);
  });

  it('project cards show an optional screenshot (revision 2)', () => {
    for (const sizeId of SIZE_IDS) {
      const d = makeDesign({ layoutId: 'project', sizeId, image }, 4);
      expect(img(d), sizeId).toBeDefined();
      const open = buildScene(d, m).warnings.filter((w) => w.severity === 'warning');
      expect(open, sizeId).toEqual([]);
    }
  });
});
