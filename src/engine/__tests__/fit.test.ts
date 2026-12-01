import { describe, expect, it } from 'vitest';
import { buildScene } from '../layouts';
import type { SceneText } from '../scene';
import { makeDesign, realMeasurer } from './helpers';

const m = realMeasurer();
const textNode = (nodes: ReturnType<typeof buildScene>['nodes'], field: string) =>
  nodes.find((n): n is SceneText => n.kind === 'text' && n.field === field);

describe('text-fit solver with real fonts', () => {
  it('lays out the launch sample at 1200×630 with no warnings (known answer)', () => {
    const scene = buildScene(makeDesign(), m);
    expect(scene.warnings).toEqual([]);
    const title = textNode(scene.nodes, 'title')!;
    expect(title.lines.map((l) => l.text)).toMatchInlineSnapshot(`
      [
        "CoverLab: cover images that",
        "survive every aspect ratio",
      ]
    `);
    expect(Math.round(title.size)).toMatchInlineSnapshot(`69`);
  });

  it('reflows the same title onto more lines in portrait instead of clipping', () => {
    const og = textNode(buildScene(makeDesign({ sizeId: 'og' }), m).nodes, 'title')!;
    const portrait = buildScene(makeDesign({ sizeId: 'portrait' }), m);
    const pt = textNode(portrait.nodes, 'title')!;
    expect(pt.lines.length).toBeGreaterThanOrEqual(og.lines.length);
    expect(portrait.warnings.filter((w) => w.field === 'title')).toEqual([]);
  });

  it('shrinks a long title before giving up', () => {
    const longer = 'CoverLab: cover images that survive every aspect ratio, every platform, and every late-night edit';
    const scene = buildScene(makeDesign({ content: { title: longer } as never }), m);
    const t = textNode(scene.nodes, 'title')!;
    const preferred = 22 * 1.333 ** 4;
    expect(t.size).toBeLessThan(preferred);
    expect(t.size).toBeGreaterThanOrEqual(32);
    expect(t.lines.length).toBeLessThanOrEqual(3);
  });

  it('warns with a character estimate when the title cannot fit at the minimum size', () => {
    const huge = 'A very long title '.repeat(20).trim();
    const scene = buildScene(makeDesign({ content: { title: huge } as never }), m);
    const w = scene.warnings.find((x) => x.id === 'overflow-lines:title');
    expect(w).toBeDefined();
    expect(w!.message).toMatch(/Title needs \d+ lines at the smallest readable size; this layout allows 3\./);
    expect(w!.fix).toMatch(/Shorten it by about \d+ characters/);
    expect(textNode(scene.nodes, 'title')!.size).toBeCloseTo(32, 5);
  });

  it('flags a word wider than the line', () => {
    const scene = buildScene(
      makeDesign({ layoutId: 'statement', content: { title: 'Supercalifragilisticexpialidocious'.repeat(3) } as never }),
      m,
    );
    expect(scene.warnings.some((w) => w.kind === 'word-too-long' && w.field === 'title')).toBe(true);
  });

  it('warns when the type scale puts labels below the readable minimum', () => {
    const scene = buildScene(makeDesign({ typeScale: { base: 14, ratio: 1.2 } }), m);
    expect(scene.warnings.map((w) => w.id)).toContain('below-min:eyebrow');
  });

  it('warns about low contrast for a yellow accent on the Paper theme', () => {
    const scene = buildScene(makeDesign({ themeId: 'paper', accent: '#FFD24A' }), m);
    const w = scene.warnings.find((x) => x.id === 'contrast:eyebrow');
    expect(w?.message).toMatch(/contrast ratio of 1\.\d:1/);
  });

  it('adds an info note when Split image has no image', () => {
    const scene = buildScene(makeDesign({ layoutId: 'split' }), m);
    expect(scene.warnings.find((w) => w.kind === 'image-missing')?.severity).toBe('info');
  });

  it('crops an image around its focal point', () => {
    const scene = buildScene(
      makeDesign({ layoutId: 'split', image: { blobId: 'x', width: 2000, height: 1000, focalX: 1, focalY: 0.5, fit: 'fill', scale: 1 } }),
      m,
    );
    const img = scene.nodes.find((n) => n.kind === 'image');
    expect(img).toBeDefined();
    // Focal point at the right edge: the image's right edge aligns with the clip's right edge.
    expect(img!.x + img!.w).toBeCloseTo(img!.clip.x + img!.clip.w, 5);
  });

  it('flags code lines that are too wide', () => {
    const scene = buildScene(makeDesign({ layoutId: 'code', content: { code: 'x'.repeat(400) } as never }, 1), m);
    expect(scene.warnings.some((w) => w.kind === 'code-too-wide')).toBe(true);
  });

  it('keeps every field when switching layout (content is layout-independent)', () => {
    const d = makeDesign();
    const scene = buildScene({ ...d, layoutId: 'number' }, m);
    expect(textNode(scene.nodes, 'number')!.lines[0]!.text).toBe('50');
    expect(d.content.title.length).toBeGreaterThan(0);
  });
});
