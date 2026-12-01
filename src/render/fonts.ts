import opentype from 'opentype.js';
import {
  customFaceId,
  FACE_IDS,
  familyOf,
  fontUrl,
  inRanges,
  latinSubset,
  parseUnicodeRange,
  subsetsOf,
  type BuiltinFaceId,
  type FaceId,
} from '../data/fonts';
import type { FontSubset } from '../data/fontSubsets';
import { createOpentypeMeasurer, type Measurer } from '../engine/measure';
import type { EmbeddedFontFile, FontEmbedder } from './svg';

export type FontFormat = EmbeddedFontFile['format'];

export type FontAssets = {
  measurer: Measurer;
  /** Embeds the files a piece of text needs (exports). */
  embed: FontEmbedder;
  /**
   * Loads any character-set files needed to draw `text` in the built-in faces.
   * Resolves true when something new was loaded (callers re-measure).
   */
  ensure(text: string): Promise<boolean>;
  addCustom(id: string, buffer: ArrayBuffer, format: FontFormat): Promise<void>;
  hasCustom(id: string): boolean;
};

export function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

type LoadedFile = { base64: string; unicodeRange: string | null; ranges: [number, number][] | null; format: FontFormat };

/** Which built-in character-set files cover the characters in `text` (definition order). */
export function subsetsFor(face: BuiltinFaceId, text: string): FontSubset[] {
  const subsets = subsetsOf(face);
  const parsed = subsets.map((s) => parseUnicodeRange(s.unicodeRange));
  const needed = new Set<number>();
  for (const ch of new Set(text)) {
    const cp = ch.codePointAt(0)!;
    // Last-defined file wins, as with @font-face.
    for (let i = subsets.length - 1; i >= 0; i--) {
      if (inRanges(cp, parsed[i]!)) {
        needed.add(i);
        break;
      }
    }
  }
  return subsets.filter((_, i) => needed.has(i));
}

/** Fetches a font file, retrying a stalled or failed request (8 s per try, 3 tries). */
async function fetchFont(url: string, tries = 3): Promise<ArrayBuffer> {
  let lastError: unknown;
  for (let i = 0; i < tries; i++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.arrayBuffer();
    } catch (e) {
      lastError = e;
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(`Could not load font ${url}: ${(lastError as Error)?.message ?? 'unknown error'}`);
}

let pending: Promise<FontAssets> | null = null;

/**
 * Loads every card font once. The same bytes are registered with the page
 * (FontFace), parsed for measurement, and kept as base64 for exports. Latin
 * files load up front; other character sets load the first time text needs them.
 */
export function loadFontAssets(): Promise<FontAssets> {
  pending ??= (async () => {
    const measurer = createOpentypeMeasurer();
    const files = new Map<FaceId, Map<string, LoadedFile>>();
    const inflight = new Map<string, Promise<void>>();

    async function register(face: FaceId, key: string, buf: ArrayBuffer, unicodeRange: string | null, format: FontFormat) {
      const descriptors: FontFaceDescriptors = unicodeRange ? { unicodeRange } : {};
      const ff = new FontFace(familyOf(face), buf.slice(0), descriptors);
      await ff.load();
      document.fonts.add(ff);
      measurer.add({ face, unicodeRange, buffer: buf });
      const map = files.get(face) ?? new Map<string, LoadedFile>();
      map.set(key, {
        base64: arrayBufferToBase64(buf),
        unicodeRange,
        ranges: unicodeRange ? parseUnicodeRange(unicodeRange) : null,
        format,
      });
      files.set(face, map);
    }

    function loadSubset(face: BuiltinFaceId, subset: FontSubset): Promise<void> {
      const key = `${face}|${subset.file}`;
      let p = inflight.get(key);
      if (!p) {
        p = (async () => {
          await register(face, subset.file, await fetchFont(fontUrl(subset.file)), subset.unicodeRange, 'woff');
        })();
        inflight.set(key, p);
      }
      return p;
    }

    await Promise.all(FACE_IDS.map((id) => loadSubset(id, latinSubset(id))));

    return {
      measurer,
      embed(face, text) {
        const map = files.get(face);
        if (!map) return [];
        const out: EmbeddedFontFile[] = [];
        const cps = [...new Set(text)].map((c) => c.codePointAt(0)!);
        for (const f of map.values()) {
          if (f.ranges === null || cps.some((cp) => inRanges(cp, f.ranges!))) {
            out.push({ base64: f.base64, unicodeRange: f.unicodeRange, format: f.format });
          }
        }
        return out;
      },
      async ensure(text) {
        const probe = text + text.toUpperCase();
        const jobs: Promise<void>[] = [];
        for (const face of FACE_IDS) {
          for (const subset of subsetsFor(face, probe)) {
            if (!files.get(face)?.has(subset.file)) jobs.push(loadSubset(face, subset));
          }
        }
        if (jobs.length === 0) return false;
        await Promise.all(jobs);
        return true;
      },
      async addCustom(id, buffer, format) {
        const face = customFaceId(id);
        if (files.get(face)?.size) return;
        await register(face, 'custom', buffer, null, format);
      },
      hasCustom(id) {
        return (files.get(customFaceId(id))?.size ?? 0) > 0;
      },
    };
  })();
  return pending;
}

export const MAX_FONT_BYTES = 5 * 1024 * 1024;

export type InspectedFont = { name: string; format: FontFormat; buffer: ArrayBuffer };

/** Checks an uploaded font file; returns the parsed details or a message for the user. */
export async function inspectFontFile(file: File): Promise<InspectedFont | string> {
  if (file.size > MAX_FONT_BYTES) return 'That font is larger than 5 MB.';
  const buffer = await file.arrayBuffer();
  const tag = new TextDecoder('latin1').decode(new Uint8Array(buffer.slice(0, 4)));
  let format: FontFormat;
  if (tag === 'wOFF') format = 'woff';
  else if (tag === 'OTTO') format = 'opentype';
  else if (tag === '\u0000\u0001\u0000\u0000' || tag === 'true') format = 'truetype';
  else if (tag === 'wOF2') return 'WOFF2 files are not supported yet. Use TTF, OTF, or WOFF.';
  else return 'That file is not a TTF, OTF, or WOFF font.';
  try {
    const font = opentype.parse(buffer.slice(0));
    if (font.charToGlyphIndex('A') === 0 || font.charToGlyphIndex('a') === 0) {
      return 'That font has no Latin letters, so it cannot be used for card text.';
    }
    const names = font.names as unknown as Record<string, Record<string, string> | undefined>;
    const name = names.fullName?.en ?? names.fontFamily?.en ?? file.name.replace(/\.[^.]+$/, '');
    return { name: name.slice(0, 60), format, buffer };
  } catch {
    return 'That font file could not be read.';
  }
}

