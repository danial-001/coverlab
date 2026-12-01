// Loads every built-in font file from public/fonts into a measurer, for the
// image API and for tests. Same files, same measurer as the browser (ADR 002).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FACE_IDS, subsetsOf } from '../src/data/fonts.js';
import { createOpentypeMeasurer, type Measurer } from '../src/engine/measure.js';

let cached: Measurer | null = null;

export function fontsDir(): string {
  return join(process.cwd(), 'public', 'fonts');
}

export function nodeMeasurer(dir = fontsDir()): Measurer {
  if (cached) return cached;
  const m = createOpentypeMeasurer();
  for (const face of FACE_IDS) {
    for (const s of subsetsOf(face)) {
      const buf = readFileSync(join(dir, s.file));
      m.add({ face, unicodeRange: s.unicodeRange, buffer: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer });
    }
  }
  cached = m;
  return m;
}
