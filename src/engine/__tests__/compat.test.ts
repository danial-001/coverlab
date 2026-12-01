// Designs saved by v1.1 must render byte-for-byte the same after the v1.2
// migration (layoutRevision 1, default composition, no overrides, no decor).
// Fixtures: 10 layouts × 4 sizes × {plain, with image + logo + accent}, rendered
// by the v1.1 engine (commit f146213) and stored as SHA-256 of the SVG.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildScene } from '../layouts.js';
import { normalizeDesign } from '../schema.js';
import { sceneToSvg } from '../../render/svg.js';
import { realMeasurer } from './helpers.js';

type Fixture = { design: Record<string, unknown>; sha256: string };
const fixtures = JSON.parse(readFileSync(join(__dirname, 'fixtures-v11-scenes.json'), 'utf8')) as Fixture[];
const m = realMeasurer();

describe('v1.1 designs render unchanged after migration', () => {
  it('has fixtures for every layout and size', () => {
    expect(fixtures).toHaveLength(80);
  });

  for (const f of fixtures) {
    it(f.design.id as string, () => {
      const design = normalizeDesign(f.design, { newId: () => 'x', now: 1 })!;
      expect(design.layoutRevision).toBe(1);
      // v1.1 records had no fit/scale on images: the defaults reproduce the old crop.
      const svg = sceneToSvg(buildScene(design, m), { imageHref: 'data:image/png;base64,AA', logoHref: 'data:image/png;base64,BB' });
      expect(createHash('sha256').update(svg).digest('hex')).toBe(f.sha256);
    });
  }
});
