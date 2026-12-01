// Reads pair kerning (GPOS lookup type 2, including type 9 extension lookups)
// straight from a font file. opentype.js 2.x does not follow extension lookups,
// so for Inter, Source Sans 3 and IBM Plex Sans it reported zero kerning and
// the measurer over-estimated widths (found by the server/browser parity test).

import { unzlibSync } from 'fflate';

export type PairKerning = (left: number, right: number) => number;

class Reader {
  private v: DataView;
  constructor(buf: ArrayBuffer) {
    this.v = new DataView(buf);
  }
  u16 = (o: number) => this.v.getUint16(o);
  i16 = (o: number) => this.v.getInt16(o);
  u32 = (o: number) => this.v.getUint32(o);
  tag = (o: number) => String.fromCharCode(this.v.getUint8(o), this.v.getUint8(o + 1), this.v.getUint8(o + 2), this.v.getUint8(o + 3));
}

/** Returns the raw bytes of one table from a TTF/OTF/WOFF file, or null. */
export function readTable(file: ArrayBuffer, wanted: string): ArrayBuffer | null {
  const r = new Reader(file);
  const sig = r.tag(0);
  if (sig === 'wOFF') {
    const n = r.u16(12);
    for (let i = 0; i < n; i++) {
      const e = 44 + i * 20;
      if (r.tag(e) !== wanted) continue;
      const off = r.u32(e + 4);
      const comp = r.u32(e + 8);
      const orig = r.u32(e + 12);
      const bytes = new Uint8Array(file, off, comp);
      const data = comp < orig ? unzlibSync(bytes) : bytes.slice();
      return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
    }
    return null;
  }
  const n = r.u16(4);
  for (let i = 0; i < n; i++) {
    const e = 12 + i * 16;
    if (r.tag(e) !== wanted) continue;
    const off = r.u32(e + 8);
    const len = r.u32(e + 12);
    return file.slice(off, off + len);
  }
  return null;
}

const popcount = (n: number) => {
  let c = 0;
  for (; n; n &= n - 1) c++;
  return c;
};
/** Offset of XAdvance inside a value record, or -1 when the format has none. */
const xAdvanceAt = (fmt: number) => (fmt & 0x0004 ? 2 * popcount(fmt & 0x0003) : -1);

function coverageIndex(r: Reader, at: number, glyph: number): number {
  const format = r.u16(at);
  if (format === 1) {
    let lo = 0;
    let hi = r.u16(at + 2) - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const g = r.u16(at + 4 + mid * 2);
      if (g === glyph) return mid;
      if (g < glyph) lo = mid + 1;
      else hi = mid - 1;
    }
    return -1;
  }
  if (format === 2) {
    const n = r.u16(at + 2);
    for (let i = 0; i < n; i++) {
      const rec = at + 4 + i * 6;
      const start = r.u16(rec);
      if (glyph >= start && glyph <= r.u16(rec + 2)) return r.u16(rec + 4) + glyph - start;
    }
  }
  return -1;
}

function classOf(r: Reader, at: number, glyph: number): number {
  const format = r.u16(at);
  if (format === 1) {
    const start = r.u16(at + 2);
    const count = r.u16(at + 4);
    return glyph >= start && glyph < start + count ? r.u16(at + 6 + (glyph - start) * 2) : 0;
  }
  if (format === 2) {
    const n = r.u16(at + 2);
    for (let i = 0; i < n; i++) {
      const rec = at + 4 + i * 6;
      if (glyph >= r.u16(rec) && glyph <= r.u16(rec + 2)) return r.u16(rec + 4);
    }
  }
  return 0;
}

/** Kerning (font units) from one PairPos subtable at `at`, or null when it does not cover the pair. */
function pairPos(r: Reader, at: number, left: number, right: number): number | null {
  const format = r.u16(at);
  const cov = coverageIndex(r, at + r.u16(at + 2), left);
  if (cov < 0) return null;
  const vf1 = r.u16(at + 4);
  const vf2 = r.u16(at + 6);
  const size1 = 2 * popcount(vf1);
  const size2 = 2 * popcount(vf2);
  const xa = xAdvanceAt(vf1);
  if (format === 1) {
    const set = at + r.u16(at + 10 + cov * 2);
    const count = r.u16(set);
    const rec = 2 + size1 + size2;
    let lo = 0;
    let hi = count - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const p = set + 2 + mid * rec;
      const g = r.u16(p);
      if (g === right) return xa >= 0 ? r.i16(p + 2 + xa) : 0;
      if (g < right) lo = mid + 1;
      else hi = mid - 1;
    }
    return null;
  }
  if (format === 2) {
    const c1 = classOf(r, at + r.u16(at + 8), left);
    const c2 = classOf(r, at + r.u16(at + 10), right);
    const class2Count = r.u16(at + 14);
    const p = at + 16 + (c1 * class2Count + c2) * (size1 + size2);
    return xa >= 0 ? r.i16(p + xa) : 0;
  }
  return null;
}

/**
 * Builds a pair-kerning function from the font's GPOS `kern` feature, or
 * returns null when the font has no such feature (callers then fall back to
 * the legacy `kern` table via opentype.js).
 */
export function readPairKerning(file: ArrayBuffer): PairKerning | null {
  let gpos: ArrayBuffer | null;
  try {
    gpos = readTable(file, 'GPOS');
  } catch {
    return null;
  }
  if (!gpos) return null;
  const r = new Reader(gpos);
  const featureList = r.u16(6);
  const lookupList = r.u16(8);

  const lookupIndices = new Set<number>();
  const featureCount = r.u16(featureList);
  for (let i = 0; i < featureCount; i++) {
    const rec = featureList + 2 + i * 6;
    if (r.tag(rec) !== 'kern') continue;
    const feature = featureList + r.u16(rec + 4);
    const n = r.u16(feature + 2);
    for (let j = 0; j < n; j++) lookupIndices.add(r.u16(feature + 4 + j * 2));
  }
  if (lookupIndices.size === 0) return null;

  // Each kern lookup becomes a list of absolute PairPos subtable offsets.
  const lookups: number[][] = [];
  for (const index of [...lookupIndices].sort((a, b) => a - b)) {
    const lookup = lookupList + r.u16(lookupList + 2 + index * 2);
    const type = r.u16(lookup);
    const subCount = r.u16(lookup + 4);
    const subs: number[] = [];
    for (let s = 0; s < subCount; s++) {
      const sub = lookup + r.u16(lookup + 6 + s * 2);
      if (type === 2) subs.push(sub);
      else if (type === 9 && r.u16(sub + 2) === 2) subs.push(sub + r.u32(sub + 4));
    }
    if (subs.length) lookups.push(subs);
  }
  if (lookups.length === 0) return null;

  const cache = new Map<number, number>();
  return (left, right) => {
    const key = left * 65536 + right;
    let v = cache.get(key);
    if (v !== undefined) return v;
    v = 0;
    for (const subs of lookups) {
      // Within a lookup the first subtable that covers the pair wins.
      for (const sub of subs) {
        const k = pairPos(r, sub, left, right);
        if (k !== null) {
          v += k;
          break;
        }
      }
    }
    cache.set(key, v);
    return v;
  };
}
