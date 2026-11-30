import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FACE_IDS, FACES, type FaceId } from '../../data/fonts';
import { SAMPLES } from '../../data/samples';
import type { Design } from '../design';
import { createOpentypeMeasurer, type Measurer } from '../measure';

let cached: Measurer | null = null;

/** The production measurer, loaded from the same font files the app serves. */
export function realMeasurer(): Measurer {
  if (cached) return cached;
  const buffers = {} as Record<FaceId, ArrayBuffer>;
  for (const id of FACE_IDS) {
    const buf = readFileSync(join(process.cwd(), 'public', 'fonts', FACES[id].file));
    buffers[id] = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
  }
  cached = createOpentypeMeasurer(buffers);
  return cached;
}

export function makeDesign(overrides: Partial<Design> = {}, sampleIndex = 0): Design {
  const s = SAMPLES[sampleIndex]!;
  return {
    ...s,
    id: 'test',
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
    content: { ...s.content, ...(overrides.content ?? {}) },
  };
}
