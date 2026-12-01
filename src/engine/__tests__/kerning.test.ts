import opentype from 'opentype.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readPairKerning } from '../gposKern.js';

const load = (file: string) => {
  const b = readFileSync(join(process.cwd(), 'public', 'fonts', file));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
const PAIRS = ['AV', 'To', 'Te', 'Ty', 'LT', 'Yo', 'r.', 'f,', 'P.', 'WA', 'av', 'ky'];

describe('GPOS pair kerning reader', () => {
  it('agrees with opentype.js on fonts opentype.js can read (Space Grotesk, Fraunces)', () => {
    for (const file of ['space-grotesk-latin-700-normal.woff', 'fraunces-latin-600-normal.woff']) {
      const buf = load(file);
      const font = opentype.parse(buf);
      const kern = readPairKerning(buf)!;
      expect(kern, file).not.toBeNull();
      for (const [a, b] of PAIRS.map((p) => [...p])) {
        const ga = font.charToGlyph(a!);
        const gb = font.charToGlyph(b!);
        expect(kern(ga.index, gb.index), `${file} ${a}${b}`).toBe(font.getKerningValue(ga, gb));
      }
    }
  });

  it('reads kerning that opentype.js misses (extension lookups in Inter, Source Sans 3, IBM Plex Sans)', () => {
    for (const file of ['inter-latin-400-normal.woff', 'source-sans-3-latin-400-normal.woff', 'ibm-plex-sans-latin-400-normal.woff']) {
      const buf = load(file);
      const font = opentype.parse(buf);
      const kern = readPairKerning(buf)!;
      const av = kern(font.charToGlyphIndex('A'), font.charToGlyphIndex('V'));
      const to = kern(font.charToGlyphIndex('T'), font.charToGlyphIndex('o'));
      expect(font.getKerningValue(font.charToGlyph('A'), font.charToGlyph('V')), `${file}: opentype.js reports 0`).toBe(0);
      expect(av, `${file} AV`).toBeLessThan(0);
      expect(to, `${file} To`).toBeLessThan(0);
      // Pairs that should not kern stay at zero.
      expect(kern(font.charToGlyphIndex('H'), font.charToGlyphIndex('H')), `${file} HH`).toBe(0);
    }
  });

  it('returns null for a font without a GPOS kern feature (JetBrains Mono)', () => {
    expect(readPairKerning(load('jetbrains-mono-latin-400-normal.woff'))).toBeNull();
  });
});
