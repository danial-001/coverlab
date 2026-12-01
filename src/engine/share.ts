// Share links (ADR 008). A design's settings and text are JSON-encoded,
// deflated, and base64url-encoded into the URL fragment (#d=…), which browsers
// never send to the server. The same payload drives the image API (?d=…).
// Pictures, logos, and custom fonts are not included: they live only on the
// device that made the design.

import { deflateSync, Inflate } from 'fflate';
import { DEFAULT_COMPOSITION, type Design } from './design.js';
import { normalizeDesign } from './schema.js';

/** Version 2 (v1.2) adds composition, per-size overrides, decor, and layout revision. Version 1 links still open. */
export const SHARE_VERSION = 2;
export const SUPPORTED_SHARE_VERSIONS = [1, 2];
/** Longest payload accepted (characters). Links this long still work in every major browser. */
export const MAX_PAYLOAD_CHARS = 12_000;
/** Largest decompressed JSON accepted (bytes), so a tiny payload cannot expand without limit. */
export const MAX_INFLATED_BYTES = 64 * 1024;

type SharedDesign = Pick<
  Design,
  'name' | 'layoutId' | 'sizeId' | 'themeId' | 'fontPairId' | 'accent' | 'typeScale' | 'composition' | 'overrides' | 'decor' | 'layoutRevision'
> & {
  content: Partial<Design['content']>;
};
type SharedPayload = Omit<SharedDesign, 'composition' | 'overrides' | 'decor'> & Partial<Pick<SharedDesign, 'composition' | 'overrides' | 'decor'>>;

export function toSharePayload(design: Design): string {
  const content: Partial<Design['content']> = {};
  for (const [k, v] of Object.entries(design.content) as [keyof Design['content'], string][]) if (v) content[k] = v;
  const shared: SharedPayload = {
    name: design.name,
    layoutId: design.layoutId,
    sizeId: design.sizeId,
    themeId: design.themeId,
    fontPairId: design.fontPairId,
    accent: design.accent,
    typeScale: design.typeScale,
    layoutRevision: design.layoutRevision,
    content,
  };
  // Defaults are left out to keep links short; the decoder fills them back in.
  if (JSON.stringify(design.composition) !== JSON.stringify(DEFAULT_COMPOSITION)) shared.composition = design.composition;
  if (Object.keys(design.overrides).length) shared.overrides = design.overrides;
  if (design.decor !== 'none') shared.decor = design.decor;
  const json = JSON.stringify({ v: SHARE_VERSION, d: shared });
  return base64url(deflateSync(new TextEncoder().encode(json), { level: 9 }));
}

export type DecodeResult = { ok: true; design: Design } | { ok: false; error: string };

export function fromSharePayload(payload: string, opts: { newId: () => string; now: number }): DecodeResult {
  if (payload.length > MAX_PAYLOAD_CHARS) return { ok: false, error: 'This link is too long to be a CoverLab design.' };
  let bytes: Uint8Array;
  try {
    bytes = fromBase64url(payload);
  } catch {
    return { ok: false, error: 'This link is damaged (it is not valid base64).' };
  }
  let json: string;
  try {
    json = new TextDecoder().decode(inflateLimited(bytes, MAX_INFLATED_BYTES));
  } catch (e) {
    return { ok: false, error: (e as Error).message.startsWith('limit') ? 'This link expands to too much data.' : 'This link is damaged.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: 'This link is damaged (bad JSON).' };
  }
  const version = typeof parsed === 'object' && parsed !== null ? (parsed as { v?: unknown }).v : undefined;
  if (typeof version !== 'number' || !SUPPORTED_SHARE_VERSIONS.includes(version)) {
    return {
      ok: false,
      error:
        typeof version === 'number' && version > SHARE_VERSION
          ? 'This link was made by a newer version of CoverLab. Reload the page to update, then open it again.'
          : 'This link was made by a different version of CoverLab.',
    };
  }
  const raw = (parsed as { d?: unknown }).d;
  // Never trust ids or picture references from a link.
  const cleaned = typeof raw === 'object' && raw !== null ? { ...raw, id: undefined, image: null, logo: null, customFont: null } : raw;
  const design = normalizeDesign(cleaned, { newId: opts.newId, now: opts.now });
  if (!design) return { ok: false, error: 'This link does not contain a design.' };
  design.createdAt = opts.now;
  design.updatedAt = opts.now;
  return { ok: true, design };
}

function inflateLimited(data: Uint8Array, limit: number): Uint8Array {
  const parts: Uint8Array[] = [];
  let total = 0;
  const inf = new Inflate((chunk) => {
    total += chunk.length;
    if (total > limit) throw new Error('limit exceeded');
    parts.push(chunk);
  });
  inf.push(data, true);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export function base64url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64url(s: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('bad base64url');
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function shareUrl(origin: string, design: Design): string {
  return `${origin}/#d=${toSharePayload(design)}`;
}

export function imageApiUrl(origin: string, design: Design): string {
  return `${origin}/api/og?d=${toSharePayload(design)}`;
}
