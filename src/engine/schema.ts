// Validation for designs that come from outside the editor: IndexedDB records
// saved by older versions, backup files, share links, and the image API. Every
// value is checked against a whitelist or clamped; anything unknown falls back
// to a default, so a bad field never reaches the renderer.

import { FONT_PAIR_IDS, type FontPairId } from '../data/fonts.js';
import { THEME_IDS, type ThemeId } from '../data/themes.js';
import {
  BASE_MAX,
  BASE_MIN,
  EMPTY_CONTENT,
  FIELDS,
  LAYOUT_IDS,
  SCALE_RATIOS,
  DEFAULT_COMPOSITION,
  DECORS,
  DENSITIES,
  SCHEMA_VERSION,
  type BrandKit,
  type Composition,
  type Decor,
  type SizeOverride,
  type Content,
  type CustomFontChoice,
  type Design,
  type DesignImage,
  type DesignLogo,
  type LayoutId,
  type ScaleRatio,
} from './design.js';
import { SIZE_IDS, type SizeId } from './sizes.js';

export const MAX_FIELD_CHARS = 2000;
export const MAX_CODE_CHARS = 4000;
export const MAX_NAME_CHARS = 120;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const ID_RE = /^[\w-]{1,64}$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

function str(v: unknown, max: number, fallback = ''): string {
  return typeof v === 'string' ? v.split(String.fromCharCode(0)).join('').slice(0, max) : fallback;
}

function num(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

export function normalizeAccent(v: unknown): string | null {
  return typeof v === 'string' && HEX_RE.test(v) ? v.toUpperCase() : null;
}

export function normalizeContent(v: unknown): Content {
  const src = isObj(v) ? v : {};
  const out = { ...EMPTY_CONTENT };
  for (const f of FIELDS) out[f] = str(src[f], f === 'code' ? MAX_CODE_CHARS : MAX_FIELD_CHARS);
  return out;
}

function normalizeImage(v: unknown): DesignImage | null {
  if (!isObj(v) || typeof v.blobId !== 'string' || !ID_RE.test(v.blobId)) return null;
  const width = num(v.width, 0, 100_000, 0);
  const height = num(v.height, 0, 100_000, 0);
  if (width <= 0 || height <= 0) return null;
  return {
    blobId: v.blobId,
    width,
    height,
    focalX: num(v.focalX, 0, 1, 0.5),
    focalY: num(v.focalY, 0, 1, 0.5),
    fit: oneOf(v.fit, ['fill', 'fit'] as const, 'fill'),
    scale: num(v.scale, 1, 3, 1),
  };
}

export function normalizeLogo(v: unknown): DesignLogo | null {
  const img = normalizeImage(v);
  return img ? { blobId: img.blobId, width: img.width, height: img.height } : null;
}

export function normalizeCustomFont(v: unknown): CustomFontChoice | null {
  if (!isObj(v) || typeof v.id !== 'string' || !ID_RE.test(v.id)) return null;
  return { id: v.id, name: str(v.name, 60, 'Custom font') || 'Custom font', use: oneOf(v.use, ['display', 'all'] as const, 'display') };
}

const V_ALIGNS = ['auto', 'start', 'center', 'end'] as const;
const ALIGNS = ['auto', 'start', 'center'] as const;
const LEADINGS = ['tight', 'normal', 'loose'] as const;

export function normalizeComposition(v: unknown): Composition {
  const src = isObj(v) ? v : {};
  return {
    density: oneOf(src.density, DENSITIES, DEFAULT_COMPOSITION.density),
    vAlign: oneOf(src.vAlign, V_ALIGNS, DEFAULT_COMPOSITION.vAlign),
    align: oneOf(src.align, ALIGNS, DEFAULT_COMPOSITION.align),
    leading: oneOf(src.leading, LEADINGS, DEFAULT_COMPOSITION.leading),
    tracking: Math.round(num(src.tracking, -0.03, 0.06, 0) * 1000) / 1000,
  };
}

export function normalizeOverrides(v: unknown): Partial<Record<SizeId, SizeOverride>> {
  const out: Partial<Record<SizeId, SizeOverride>> = {};
  if (!isObj(v)) return out;
  for (const sizeId of SIZE_IDS) {
    const o = v[sizeId];
    if (!isObj(o)) continue;
    const r: SizeOverride = {};
    if (o.density !== undefined) r.density = oneOf(o.density, DENSITIES, 'balanced');
    if (o.vAlign !== undefined) r.vAlign = oneOf(o.vAlign, V_ALIGNS, 'auto');
    if (o.align !== undefined) r.align = oneOf(o.align, ALIGNS, 'auto');
    if (typeof o.focalX === 'number') r.focalX = num(o.focalX, 0, 1, 0.5);
    if (typeof o.focalY === 'number') r.focalY = num(o.focalY, 0, 1, 0.5);
    if (typeof o.imageScale === 'number') r.imageScale = num(o.imageScale, 1, 3, 1);
    if (Object.keys(r).length) out[sizeId] = r;
  }
  return out;
}

export type NormalizeOptions = { newId: () => string; now: number };

/** Returns a safe, complete Design, or null when the input is not a design at all. */
export function normalizeDesign(raw: unknown, opts: NormalizeOptions): Design | null {
  if (!isObj(raw)) return null;
  const ts = isObj(raw.typeScale) ? raw.typeScale : {};
  const ratio = SCALE_RATIOS.includes(ts.ratio as ScaleRatio) ? (ts.ratio as ScaleRatio) : 1.333;
  return {
    id: typeof raw.id === 'string' && ID_RE.test(raw.id) ? raw.id : opts.newId(),
    name: str(raw.name, MAX_NAME_CHARS, 'Untitled cover'),
    layoutId: oneOf<LayoutId>(raw.layoutId, LAYOUT_IDS, 'headline'),
    sizeId: oneOf<SizeId>(raw.sizeId, SIZE_IDS, 'og'),
    themeId: oneOf<ThemeId>(raw.themeId, THEME_IDS, 'ink'),
    fontPairId: oneOf<FontPairId>(raw.fontPairId, FONT_PAIR_IDS, 'grotesk'),
    accent: normalizeAccent(raw.accent),
    customFont: normalizeCustomFont(raw.customFont),
    typeScale: { base: Math.round(num(ts.base, BASE_MIN, BASE_MAX, 22)), ratio },
    content: normalizeContent(raw.content),
    image: normalizeImage(raw.image),
    logo: normalizeLogo(raw.logo),
    schemaVersion: SCHEMA_VERSION,
    // Records saved before v1.2 have no revision: keep their v1.1 compositions.
    layoutRevision: raw.layoutRevision === 2 ? 2 : 1,
    composition: normalizeComposition(raw.composition),
    overrides: normalizeOverrides(raw.overrides),
    decor: oneOf<Decor>(raw.decor, DECORS, 'none'),
    collection: typeof raw.collection === 'string' && raw.collection.trim() ? str(raw.collection.trim(), 40) : null,
    deletedAt: typeof raw.deletedAt === 'number' && Number.isFinite(raw.deletedAt) ? raw.deletedAt : null,
    createdAt: num(raw.createdAt, 0, 8.64e15, opts.now),
    updatedAt: num(raw.updatedAt, 0, 8.64e15, opts.now),
  };
}

export const MAX_KITS = 12;
export const MAX_PALETTE = 8;

export function defaultBrandKit(id = 'default', name = 'Default'): BrandKit {
  return { id, name, palette: [], author: '', themeId: 'ink', fontPairId: 'grotesk', accent: null, customFont: null, logo: null };
}

export function normalizeBrandKit(raw: unknown, fallbackId = 'default'): BrandKit {
  if (!isObj(raw)) return defaultBrandKit(fallbackId);
  const palette = Array.isArray(raw.palette) ? raw.palette.map(normalizeAccent).filter((c): c is string => !!c) : [];
  return {
    id: typeof raw.id === 'string' && ID_RE.test(raw.id) ? raw.id : fallbackId,
    name: str(raw.name, 40, 'Default').trim() || 'Default',
    palette: [...new Set(palette)].slice(0, MAX_PALETTE),
    author: str(raw.author, 200),
    themeId: oneOf<ThemeId>(raw.themeId, THEME_IDS, 'ink'),
    fontPairId: oneOf<FontPairId>(raw.fontPairId, FONT_PAIR_IDS, 'grotesk'),
    accent: normalizeAccent(raw.accent),
    customFont: normalizeCustomFont(raw.customFont),
    logo: normalizeLogo(raw.logo),
  };
}

/** All kits plus which one new designs use (null: none). */
export type BrandKitStore = { kits: BrandKit[]; defaultId: string | null };

/**
 * Reads the stored kits. v1.1 kept one kit under 'brandKit' with an
 * applyToNew flag; it becomes the kit named "Default".
 */
export function normalizeBrandKitStore(stored: unknown, legacy: unknown): BrandKitStore {
  if (isObj(stored) && Array.isArray(stored.kits)) {
    const seen = new Set<string>();
    const kits = stored.kits
      .map((k, i) => normalizeBrandKit(k, `kit-${i}`))
      .filter((k) => (seen.has(k.id) ? false : (seen.add(k.id), true)))
      .slice(0, MAX_KITS);
    const defaultId = typeof stored.defaultId === 'string' && kits.some((k) => k.id === stored.defaultId) ? stored.defaultId : null;
    return { kits, defaultId };
  }
  if (isObj(legacy)) {
    const kit = normalizeBrandKit({ ...legacy, id: 'default', name: 'Default' });
    return { kits: [kit], defaultId: legacy.applyToNew === false ? null : 'default' };
  }
  return { kits: [], defaultId: null };
}

/** Applies a brand kit's look (not its content, apart from the author line). */
export function applyBrandKit(design: Design, kit: BrandKit): Design {
  return {
    ...design,
    themeId: kit.themeId,
    fontPairId: kit.fontPairId,
    accent: kit.accent,
    customFont: kit.customFont,
    logo: kit.logo,
    content: kit.author ? { ...design.content, author: kit.author } : design.content,
  };
}
