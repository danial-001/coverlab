import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { buildScene } from '../../engine/layouts';
import { makeDesign, realMeasurer } from '../../engine/__tests__/helpers';
import { searchQuality } from '../export';
import { buildPdf } from '../pdf';
import { sceneToSvg } from '../svg';

// Smallest valid baseline JPEG (1×1 px), enough for the PDF structure.
const JPEG_1PX = Uint8Array.from(
  atob(
    '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  ),
  (c) => c.charCodeAt(0),
);

describe('carousel PDF writer', () => {
  it('writes one page per slide at the requested size, readable by pdf-lib', async () => {
    const bytes = buildPdf(
      [
        { jpeg: JPEG_1PX, pixelWidth: 1, pixelHeight: 1, pageWidth: 810, pageHeight: 1012.5 },
        { jpeg: JPEG_1PX, pixelWidth: 1, pixelHeight: 1, pageWidth: 810, pageHeight: 1012.5 },
        { jpeg: JPEG_1PX, pixelWidth: 1, pixelHeight: 1, pageWidth: 810, pageHeight: 1012.5 },
      ],
      'Carousel (test) \\ ü',
    );
    expect(new TextDecoder().decode(bytes.slice(0, 8))).toBe('%PDF-1.4');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(3);
    expect(doc.getPage(0).getSize()).toEqual({ width: 810, height: 1012.5 });
    // Non-ASCII is dropped; brackets and backslashes survive escaping.
    expect(doc.getTitle()).toBe('Carousel (test) \\ ');
  });

  it('refuses an empty carousel', () => {
    expect(() => buildPdf([])).toThrow();
  });
});

describe('file-size target search', () => {
  // A fake encoder whose output shrinks linearly with quality.
  const encoder = (bytesAtFull: number) => async (q: number) => new Blob([new Uint8Array(Math.round(bytesAtFull * q))]);

  it('keeps full quality when it already fits', async () => {
    const r = await searchQuality(encoder(100_000), 200_000);
    expect(r).toMatchObject({ quality: 0.95, fits: true });
  });

  it('finds the highest quality under the limit', async () => {
    const r = await searchQuality(encoder(1_000_000), 500_000);
    expect(r.fits).toBe(true);
    expect(r.blob.size).toBeLessThanOrEqual(500_000);
    expect(r.quality).toBeGreaterThan(0.45);
    expect(r.quality).toBeLessThanOrEqual(0.5);
  });

  it('reports when even the lowest quality is too large', async () => {
    const r = await searchQuality(encoder(10_000_000), 200_000);
    expect(r).toMatchObject({ quality: 0.35, fits: false });
  });
});

describe('outlined SVG (image API mode)', () => {
  const m = realMeasurer();
  it('draws text as paths with no <text> elements or font rules', () => {
    const svg = sceneToSvg(buildScene(makeDesign(), m), { outlineWith: m, embedFonts: () => [] });
    expect(svg).not.toContain('<text');
    expect(svg).not.toContain('@font-face');
    expect(svg).toMatch(/<path d="M[^"]+" fill="#F5F3EE" data-field="title"\/>/);
  });

  it('includes the logo only when an href is given', () => {
    const scene = buildScene(makeDesign({ logo: { blobId: 'l', width: 200, height: 50 } }), m);
    expect(sceneToSvg(scene)).not.toContain('<image');
    expect(sceneToSvg(scene, { logoHref: 'data:image/png;base64,AAAA' })).toContain('preserveAspectRatio="xMidYMid meet"');
  });
});
