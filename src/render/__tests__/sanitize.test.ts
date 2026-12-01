import { describe, expect, it } from 'vitest';
import { checkPicture, sniffImage, svgProblem } from '../sanitize';

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const WEBP = new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ');
const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10">${body}</svg>`;

describe('file sniffing', () => {
  it('identifies images by their bytes', () => {
    expect(sniffImage(PNG)).toBe('image/png');
    expect(sniffImage(JPEG)).toBe('image/jpeg');
    expect(sniffImage(WEBP)).toBe('image/webp');
    expect(sniffImage(new TextEncoder().encode('<?xml version="1.0"?>\n' + svg('')))).toBe('image/svg+xml');
    expect(sniffImage(new TextEncoder().encode('GIF89a...'))).toBeNull();
    expect(sniffImage(new TextEncoder().encode('<html><body>hi</body></html>'))).toBeNull();
  });

  it('rejects a misleading extension or MIME type', async () => {
    const fake = new File([new TextEncoder().encode('not an image')], 'photo.png', { type: 'image/png' });
    expect(await checkPicture(fake, false)).toEqual({ error: 'That file is not a PNG, JPEG, or WebP image.' });
    const jpegAsPng = new File([JPEG], 'photo.png', { type: 'image/png' });
    expect(await checkPicture(jpegAsPng, false)).toMatchObject({ error: expect.stringMatching(/do not match/) });
    expect(await checkPicture(new File([PNG], 'ok.png', { type: 'image/png' }), false)).toEqual({ type: 'image/png' });
  });

  it('only accepts SVG where allowed (logos)', async () => {
    const f = new File([svg('<rect width="10" height="10"/>')], 'logo.svg', { type: 'image/svg+xml' });
    expect(await checkPicture(f, false)).toMatchObject({ error: expect.any(String) });
    expect(await checkPicture(f, true)).toEqual({ type: 'image/svg+xml' });
  });
});

describe('SVG logo safety', () => {
  it('accepts plain shapes, internal references, and inline images', () => {
    expect(svgProblem(svg('<defs><linearGradient id="g"/></defs><rect fill="url(#g)" width="5" height="5"/><use href="#g"/>'))).toBeNull();
    expect(svgProblem(svg('<image href="data:image/png;base64,AAAA" width="5" height="5"/>'))).toBeNull();
  });

  it.each([
    ['script', svg('<script>alert(1)</script>')],
    ['event handler', svg('<rect onload="alert(1)"/>')],
    ['foreignObject', svg('<foreignObject><div>hi</div></foreignObject>')],
    ['javascript link', svg('<a href="javascript:alert(1)"><rect/></a>')],
    ['external image', svg('<image href="https://example.com/x.png"/>')],
    ['external xlink', svg('<use xlink:href="other.svg#a"/>')],
    ['external css url', svg('<rect style="fill:url(https://example.com/f.svg#a)"/>')],
    ['css import', svg('<style>@import "https://example.com/x.css";</style>')],
    ['entity', '<!DOCTYPE svg [<!ENTITY x "y">]>' + svg('')],
  ])('rejects %s', (_, text) => {
    expect(svgProblem(text)).toMatch(/cannot be used as a logo/);
  });
});
