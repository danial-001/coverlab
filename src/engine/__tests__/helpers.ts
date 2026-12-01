import { nodeMeasurer } from '../../../server/fonts';
import { SAMPLES } from '../../data/samples';
import type { Design } from '../design';
import type { Measurer } from '../measure';

/** The production measurer, loaded from the same font files the app serves (every character set). */
export function realMeasurer(): Measurer {
  return nodeMeasurer();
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
