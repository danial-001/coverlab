import { describe, expect, it } from 'vitest';
import { buildScene } from '../../engine/layouts';
import { makeDesign, realMeasurer } from '../../engine/__tests__/helpers';
import { exportFilename, exportPixelSize, slugify } from '../export';
import { escapeXml, sceneToSvg } from '../svg';

const m = realMeasurer();

describe('sceneToSvg', () => {
  it('escapes user text so it cannot inject markup', () => {
    const scene = buildScene(makeDesign({ content: { title: '<script>alert("x")</script> & co' } as never }), m);
    const svg = sceneToSvg(scene);
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg).toContain('&amp; co');
  });

  it('never uses foreignObject', () => {
    const svg = sceneToSvg(buildScene(makeDesign({ layoutId: 'code' }, 1), m));
    expect(svg).not.toContain('foreignObject');
  });

  it('declares the exact canvas size', () => {
    const svg = sceneToSvg(buildScene(makeDesign({ sizeId: 'portrait' }), m));
    expect(svg).toMatch(/^<svg [^>]*width="1080" height="1350" viewBox="0 0 1080 1350"/);
  });

  it('embeds only the fonts the scene uses', () => {
    const scene = buildScene(makeDesign(), m);
    const svg = sceneToSvg(scene, {
      embeddedFonts: { 'space-grotesk-700': 'AAAA', 'inter-400': 'BBBB', 'inter-600': 'CCCC', 'fraunces-600': 'ZZZZ' },
    });
    expect(svg).toContain("font-family:'CL Space Grotesk 700'");
    expect(svg).not.toContain('ZZZZ');
  });

  it('renders a gradient background for the Signal theme', () => {
    const svg = sceneToSvg(buildScene(makeDesign({ themeId: 'signal' }), m));
    expect(svg).toContain('<linearGradient id="cl-bg"');
    expect(svg).toContain('fill="url(#cl-bg)"');
  });

  it('preserves spaces in code', () => {
    const svg = sceneToSvg(buildScene(makeDesign({}, 1), m));
    expect(svg).toContain('xml:space="preserve"');
    expect(svg).toContain('>  maxWidth: region.w,<');
  });
});

describe('escapeXml', () => {
  it('escapes all five XML entities', () => {
    expect(escapeXml(`<>&"'`)).toBe('&lt;&gt;&amp;&quot;&apos;');
  });
});

describe('export naming and dimensions', () => {
  it('slugifies names', () => {
    expect(slugify('Project 1 of 50: CoverLab!')).toBe('project-1-of-50-coverlab');
    expect(slugify('***')).toBe('design');
  });

  it('builds filenames with size and scale', () => {
    const d = makeDesign();
    expect(exportFilename(d, 'png', 1)).toBe('coverlab-project-1-of-50-coverlab-1200x630.png');
    expect(exportFilename(d, 'png', 2)).toBe('coverlab-project-1-of-50-coverlab-1200x630@2x.png');
    expect(exportFilename(d, 'svg', 2)).toBe('coverlab-project-1-of-50-coverlab-1200x630.svg');
  });

  it('computes exact pixel sizes', () => {
    expect(exportPixelSize(makeDesign(), 'png', 2)).toEqual({ width: 2400, height: 1260 });
    expect(exportPixelSize(makeDesign({ sizeId: 'wide' }), 'png', 1)).toEqual({ width: 1600, height: 900 });
    expect(exportPixelSize(makeDesign({ sizeId: 'square' }), 'svg', 2)).toEqual({ width: 1080, height: 1080 });
  });
});
