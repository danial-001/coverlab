import { DEFAULT_COMPOSITION, EMPTY_CONTENT, SCHEMA_VERSION, type Design } from '../engine/design.js';

export type DesignSeed = Omit<Design, 'id' | 'createdAt' | 'updatedAt'>;

type SampleInput = Pick<Design, 'name' | 'layoutId' | 'sizeId' | 'themeId' | 'fontPairId'> &
  Partial<Pick<Design, 'accent' | 'composition' | 'decor' | 'typeScale' | 'overrides'>> & {
    content: Partial<Design['content']>;
  };

const DEFAULT_SCALE: Design['typeScale'] = { base: 22, ratio: 1.333 };

/** A complete new design (layout revision 2) from the fields that matter for a sample or preset. */
export function sample(input: SampleInput): DesignSeed {
  return {
    name: input.name,
    layoutId: input.layoutId,
    sizeId: input.sizeId,
    themeId: input.themeId,
    fontPairId: input.fontPairId,
    accent: input.accent ?? null,
    customFont: null,
    image: null,
    logo: null,
    typeScale: input.typeScale ?? DEFAULT_SCALE,
    content: { ...EMPTY_CONTENT, ...input.content },
    schemaVersion: SCHEMA_VERSION,
    layoutRevision: 2,
    composition: { ...DEFAULT_COMPOSITION, ...input.composition },
    overrides: input.overrides ?? {},
    decor: input.decor ?? 'none',
    collection: null,
    deletedAt: null,
  };
}

export const SAMPLES = [
  sample({
    name: 'Project 1 of 50: CoverLab',
    layoutId: 'headline',
    sizeId: 'og',
    themeId: 'ink',
    fontPairId: 'grotesk',
    content: {
      eyebrow: '50 Projects Challenge · 01/50',
      title: 'CoverLab: cover images that survive every aspect ratio',
      subtitle: 'A text-fit engine that reflows, warns, and exports exactly what you see.',
      author: 'Danial Wajahat',
      code: 'const fit = fitText(title, region);',
      number: '50',
      numberLabel: 'products, one at a time',
    },
  }),
  sample({
    name: 'Blog cover with code',
    layoutId: 'code',
    sizeId: 'og',
    themeId: 'forest',
    fontPairId: 'technical',
    content: {
      eyebrow: 'TypeScript',
      title: 'Fit text without guessing',
      code: 'const block = fitText(title, {\n  maxWidth: region.w,\n  maxLines: 3,\n  minSize: 32,\n});',
      author: 'Danial Wajahat',
    },
  }),
  sample({
    name: '50 products · 10 domains',
    layoutId: 'number',
    sizeId: 'square',
    themeId: 'signal',
    fontPairId: 'grotesk',
    content: {
      eyebrow: 'The challenge',
      number: '50',
      numberLabel: 'products across 10 engineering domains, built and shipped one at a time',
      author: 'Danial Wajahat',
    },
  }),
  sample({
    name: 'One decision per project',
    layoutId: 'quote',
    sizeId: 'portrait',
    themeId: 'paper',
    fontPairId: 'editorial',
    content: {
      title: 'Make every project demonstrate one engineering decision a reviewer can inspect in under a minute.',
      author: '50 Projects Challenge playbook',
    },
  }),
  sample({
    name: 'Project card: CoverLab',
    layoutId: 'project',
    sizeId: 'portrait',
    themeId: 'ink',
    fontPairId: 'grotesk',
    content: {
      eyebrow: '50 Projects Challenge',
      number: '01/50',
      title: 'CoverLab',
      subtitle: 'Cover images that survive every aspect ratio.',
      tags: 'Creative, React, TypeScript, opentype.js',
      author: 'Danial Wajahat',
    },
  }),
  sample({
    name: 'Before / after',
    layoutId: 'compare',
    sizeId: 'og',
    themeId: 'paper',
    fontPairId: 'editorial',
    content: {
      title: 'Resizing a cover image',
      leftLabel: 'Before',
      left: 'Title clipped at 4:5, found after posting.',
      rightLabel: 'After',
      right: 'Title reflows, or a warning names the field and the fix.',
      author: 'CoverLab',
    },
  }),
  sample({
    name: 'Launch checklist',
    layoutId: 'checklist',
    sizeId: 'square',
    themeId: 'mint',
    fontPairId: 'technical',
    content: {
      eyebrow: 'Definition of done',
      title: 'Before a project ships',
      items: 'Product doc approved\nCore behaviour tested\nDeployed with a live URL\nREADME explains one decision',
      author: 'Danial Wajahat',
    },
  }),
  sample({
    name: 'Stat grid',
    layoutId: 'stats',
    sizeId: 'og',
    themeId: 'carbon',
    fontPairId: 'grotesk',
    content: {
      eyebrow: 'CoverLab v1.1',
      title: 'What ships in the box',
      stats: '10 | layouts\n4 | sizes\n8 | themes\n5 | export formats',
      author: 'Danial Wajahat',
    },
  }),
];
