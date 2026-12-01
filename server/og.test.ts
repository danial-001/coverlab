import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { makeDesign } from '../src/engine/__tests__/helpers.js';
import { toSharePayload } from '../src/engine/share.js';
import { designFromQuery, handleOg } from './og.js';

const url = (q: string) => new URL(`https://coverlab.test/api/og?${q}`);

describe('image API (ADR 007)', () => {
  it('renders a shared design to a PNG of the exact size', () => {
    const r = handleOg(url(`d=${toSharePayload(makeDesign({ sizeId: 'square' }))}`));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const png = PNG.sync.read(Buffer.from(r.png));
    expect([png.width, png.height]).toEqual([1080, 1080]);
    expect(r.warnings).toBe(0);
    // Not blank: the title pixels differ from the background.
    const colors = new Set<number>();
    for (let i = 0; i < png.data.length; i += 4 * 997) colors.add(png.data.readUInt32BE(i));
    expect(colors.size).toBeGreaterThan(2);
  });

  it('accepts simple query parameters and a size override', () => {
    const r = designFromQuery(url('title=Hello%20API&layout=quote&theme=paper&size=wide&accent=%23E11D48').searchParams);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.design).toMatchObject({ layoutId: 'quote', themeId: 'paper', sizeId: 'wide', accent: '#E11D48' });
    expect(r.design.content.title).toBe('Hello API');
  });

  it('ignores invalid parameter values instead of failing', () => {
    const r = designFromQuery(url('title=x&layout=<svg>&theme=nope&accent=javascript:1&base=1e9').searchParams);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.design).toMatchObject({ layoutId: 'headline', themeId: 'ink', accent: null });
    expect(r.design.typeScale.base).toBe(30);
  });

  it('returns 400 with a message for empty or damaged requests', () => {
    expect(handleOg(url(''))).toMatchObject({ ok: false, status: 400 });
    expect(handleOg(url('d=%%%'))).toMatchObject({ ok: false, status: 400 });
    expect(handleOg(url(`title=${'x'.repeat(20_000)}`))).toMatchObject({ ok: false, status: 400, error: expect.stringMatching(/too long/) });
  });
});
