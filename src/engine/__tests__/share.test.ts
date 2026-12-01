import { deflateSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { applyBrandKit, defaultBrandKit, normalizeBrandKit, normalizeBrandKitStore, normalizeDesign } from '../schema';
import { base64url, fromSharePayload, MAX_PAYLOAD_CHARS, toSharePayload } from '../share';
import { makeDesign } from './helpers';

const opts = { newId: () => 'new-id', now: 123 };

describe('normalizeDesign', () => {
  it('fills in fields that v1 designs did not have', () => {
    const v1 = { ...makeDesign(), customFont: undefined, logo: undefined, content: { title: 'Old', eyebrow: 'E' } };
    const d = normalizeDesign(v1, opts)!;
    expect(d.logo).toBeNull();
    expect(d.customFont).toBeNull();
    expect(d.content.title).toBe('Old');
    expect(d.content.items).toBe('');
    expect(d.id).toBe('test');
  });

  it('replaces unknown or unsafe values with defaults', () => {
    const d = normalizeDesign(
      {
        id: '../../etc',
        layoutId: 'evil',
        themeId: 42,
        accent: 'red" onload="x',
        typeScale: { base: 9999, ratio: 7 },
        content: { title: 'x'.repeat(5000), nope: 'y' },
        image: { blobId: 'ok', width: -1, height: 10 },
      },
      opts,
    )!;
    expect(d.id).toBe('new-id');
    expect(d.layoutId).toBe('headline');
    expect(d.themeId).toBe('ink');
    expect(d.accent).toBeNull();
    expect(d.typeScale).toEqual({ base: 30, ratio: 1.333 });
    expect(d.content.title).toHaveLength(2000);
    expect('nope' in d.content).toBe(false);
    expect(d.image).toBeNull();
  });

  it('rejects things that are not objects', () => {
    expect(normalizeDesign(null, opts)).toBeNull();
    expect(normalizeDesign('design', opts)).toBeNull();
    expect(normalizeDesign([1], opts)).toBeNull();
  });
});

describe('brand kit', () => {
  it('applies look and author, keeps the content', () => {
    const kit = { ...defaultBrandKit(), author: 'Brand Name', themeId: 'mint' as const, accent: '#3B82F6' };
    const d = applyBrandKit(makeDesign(), kit);
    expect(d.themeId).toBe('mint');
    expect(d.accent).toBe('#3B82F6');
    expect(d.content.author).toBe('Brand Name');
    expect(d.content.title).toBe(makeDesign().content.title);
  });

  it('normalizes stored kits', () => {
    expect(normalizeBrandKit(undefined)).toEqual(defaultBrandKit());
    const k = normalizeBrandKit({ themeId: 'nope', palette: ['#ff0000', 'red', '#FF0000', '#00ff00'], name: '  ' });
    expect(k).toMatchObject({ themeId: 'ink', name: 'Default', palette: ['#FF0000', '#00FF00'] });
  });

  it('migrates the v1.1 single kit into a named default kit', () => {
    const legacy = { author: 'Old Author', themeId: 'mint', fontPairId: 'editorial', accent: '#3B82F6', customFont: null, logo: null, applyToNew: true };
    const store = normalizeBrandKitStore(undefined, legacy);
    expect(store.kits).toHaveLength(1);
    expect(store.kits[0]).toMatchObject({ id: 'default', name: 'Default', author: 'Old Author', themeId: 'mint' });
    expect(store.defaultId).toBe('default');
    expect(normalizeBrandKitStore(undefined, { ...legacy, applyToNew: false }).defaultId).toBeNull();
    expect(normalizeBrandKitStore(undefined, undefined)).toEqual({ kits: [], defaultId: null });
  });

  it('keeps several kits, drops duplicates and unknown default ids', () => {
    const store = normalizeBrandKitStore(
      { kits: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'a', name: 'dup' }], defaultId: 'zzz' },
      undefined,
    );
    expect(store.kits.map((k) => k.name)).toEqual(['A', 'B']);
    expect(store.defaultId).toBeNull();
  });
});

describe('share links (ADR 008)', () => {
  it('round-trips a design and drops ids, pictures, and custom fonts', () => {
    const src = makeDesign({
      layoutId: 'stats',
      accent: '#FFD24A',
      image: { blobId: 'img', width: 10, height: 10, focalX: 0.5, focalY: 0.5, fit: 'fill', scale: 1 },
      logo: { blobId: 'logo', width: 10, height: 10 },
      customFont: { id: 'font', name: 'F', use: 'all' },
      content: { title: 'Ünïcödé — Привет', stats: '1 | a\n2 | b' } as never,
    });
    const payload = toSharePayload(src);
    expect(payload).toMatch(/^[A-Za-z0-9_-]+$/);
    const r = fromSharePayload(payload, opts);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.design.id).toBe('new-id');
    expect(r.design.layoutId).toBe('stats');
    expect(r.design.accent).toBe('#FFD24A');
    expect(r.design.content.title).toBe('Ünïcödé — Привет');
    expect(r.design.image).toBeNull();
    expect(r.design.logo).toBeNull();
    expect(r.design.customFont).toBeNull();
  });

  it('carries composition, per-size overrides, decor, and layout revision (v2)', () => {
    const src = makeDesign({
      decor: 'grid',
      composition: { density: 'spacious', vAlign: 'end', align: 'center', leading: 'loose', tracking: 0.02 },
      overrides: { portrait: { density: 'compact', focalX: 0.2 } },
    });
    const r = fromSharePayload(toSharePayload(src), opts);
    expect(r.ok && r.design).toMatchObject({
      decor: 'grid',
      layoutRevision: 2,
      composition: src.composition,
      overrides: { portrait: { density: 'compact', focalX: 0.2 } },
    });
  });

  it('keeps typical links short', () => {
    expect(toSharePayload(makeDesign()).length).toBeLessThan(500);
  });

  it('rejects damaged, oversized, and foreign payloads with a message', () => {
    expect(fromSharePayload('not*base64', opts)).toMatchObject({ ok: false });
    expect(fromSharePayload('AAAA', opts)).toMatchObject({ ok: false });
    expect(fromSharePayload('A'.repeat(MAX_PAYLOAD_CHARS + 1), opts)).toMatchObject({ ok: false, error: expect.stringMatching(/too long/) });
    const other = base64url(deflateSync(new TextEncoder().encode(JSON.stringify({ v: 99, d: {} }))));
    expect(fromSharePayload(other, opts)).toMatchObject({ ok: false, error: expect.stringMatching(/newer version/) });
    const v1 = base64url(deflateSync(new TextEncoder().encode(JSON.stringify({ v: 1, d: { name: 'Old link', layoutId: 'quote', content: { title: 'Hi' } } }))));
    const r = fromSharePayload(v1, opts);
    expect(r).toMatchObject({ ok: true, design: { name: 'Old link', layoutId: 'quote', layoutRevision: 1, decor: 'none' } });
  });

  it('refuses payloads that expand to too much data', () => {
    const bomb = base64url(deflateSync(new Uint8Array(5_000_000), { level: 9 }));
    expect(bomb.length).toBeLessThan(MAX_PAYLOAD_CHARS);
    expect(fromSharePayload(bomb, opts)).toMatchObject({ ok: false, error: expect.stringMatching(/too much data/) });
  });
});
