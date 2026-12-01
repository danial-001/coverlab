// Template presets: complete designs in six visual directions. "New from preset"
// creates a design; "Apply look" keeps the current design's text and takes only
// the preset's layout, theme, fonts, accent, composition, and decor.
// All content is original sample text; no third-party names or assets.

import type { Design } from '../engine/design.js';
import { sample, type DesignSeed } from './samples.js';

export type Direction = 'editorial' | 'technical' | 'product' | 'geometric' | 'gradient' | 'data';

export const DIRECTIONS: { id: Direction; name: string; blurb: string }[] = [
  { id: 'editorial', name: 'Editorial', blurb: 'Serif headlines on paper tones' },
  { id: 'technical', name: 'Technical', blurb: 'Dark cards with a quiet grid' },
  { id: 'product', name: 'Product', blurb: 'Screenshot-led announcements' },
  { id: 'geometric', name: 'Geometric', blurb: 'Colour blocks and shapes' },
  { id: 'gradient', name: 'Gradient', blurb: 'Soft glows, checked for contrast' },
  { id: 'data', name: 'Data', blurb: 'Numbers first' },
];

export type Preset = { id: string; direction: Direction; design: DesignSeed };

const AUTHOR = 'Danial Wajahat';

export const PRESETS: Preset[] = [
  {
    id: 'editorial-essay',
    direction: 'editorial',
    design: sample({
      name: 'Essay cover',
      layoutId: 'headline',
      sizeId: 'og',
      themeId: 'paper',
      fontPairId: 'editorial',
      composition: { density: 'spacious', vAlign: 'auto', align: 'auto', leading: 'normal', tracking: -0.01 },
      content: {
        eyebrow: 'Field notes · Issue 12',
        title: 'Why constraints make better cover images',
        subtitle: 'A layout that knows its limits can adapt to every size without surprises.',
        author: AUTHOR,
      },
    }),
  },
  {
    id: 'editorial-quote',
    direction: 'editorial',
    design: sample({
      name: 'Pull quote',
      layoutId: 'quote',
      sizeId: 'portrait',
      themeId: 'paper',
      fontPairId: 'editorial',
      composition: { density: 'spacious', vAlign: 'auto', align: 'auto', leading: 'loose', tracking: 0 },
      content: {
        title: 'Good tools make the right thing easy and the wrong thing visible.',
        author: 'A note from the build log',
      },
    }),
  },
  {
    id: 'technical-launch',
    direction: 'technical',
    design: sample({
      name: 'Technical launch',
      layoutId: 'headline',
      sizeId: 'og',
      themeId: 'carbon',
      fontPairId: 'technical',
      decor: 'grid',
      accent: '#7BE3A9',
      content: {
        eyebrow: 'v1.2 · release notes',
        title: 'Per-size overrides, live canvas editing, and an All sizes view',
        subtitle: 'One content record, four aspect ratios, no silent clipping.',
        author: AUTHOR,
      },
    }),
  },
  {
    id: 'technical-code',
    direction: 'technical',
    design: sample({
      name: 'Code tip',
      layoutId: 'code',
      sizeId: 'og',
      themeId: 'ink',
      fontPairId: 'technical',
      decor: 'grid',
      content: {
        eyebrow: 'TypeScript tip',
        title: 'Narrow unions with a type guard',
        code: "function isCard(x: Node): x is Card {\n  return x.kind === 'card';\n}",
        author: AUTHOR,
      },
    }),
  },
  {
    id: 'product-screenshot',
    direction: 'product',
    design: sample({
      name: 'Product announcement',
      layoutId: 'split',
      sizeId: 'og',
      themeId: 'mono',
      fontPairId: 'grotesk',
      decor: 'frame',
      accent: '#E11D48',
      content: {
        eyebrow: 'Now available',
        title: 'Your dashboard, rebuilt for speed',
        subtitle: 'Faster loads, clearer charts, and a layout that works on any screen.',
        author: AUTHOR,
      },
    }),
  },
  {
    id: 'product-project',
    direction: 'product',
    design: sample({
      name: 'Project card',
      layoutId: 'project',
      sizeId: 'portrait',
      themeId: 'ink',
      fontPairId: 'grotesk',
      content: {
        eyebrow: '50 Projects Challenge',
        number: '01/50',
        title: 'CoverLab',
        subtitle: 'Cover images that survive every aspect ratio.',
        tags: 'Creative, React, TypeScript',
        author: AUTHOR,
      },
    }),
  },
  {
    id: 'geometric-statement',
    direction: 'geometric',
    design: sample({
      name: 'Bold statement',
      layoutId: 'statement',
      sizeId: 'square',
      themeId: 'forest',
      fontPairId: 'grotesk',
      decor: 'shapes',
      composition: { density: 'balanced', vAlign: 'auto', align: 'start', leading: 'tight', tracking: -0.01 },
      content: { title: 'Ship small. Ship often. Show the hard part.', author: AUTHOR },
    }),
  },
  {
    id: 'geometric-compare',
    direction: 'geometric',
    design: sample({
      name: 'Before and after',
      layoutId: 'compare',
      sizeId: 'og',
      themeId: 'mint',
      fontPairId: 'grotesk',
      decor: 'shapes',
      content: {
        title: 'Resizing a cover',
        leftLabel: 'Before',
        left: 'The title is clipped at 4:5 and nobody notices.',
        rightLabel: 'After',
        right: 'Text reflows, or a check names the field.',
        author: AUTHOR,
      },
    }),
  },
  {
    id: 'gradient-headline',
    direction: 'gradient',
    design: sample({
      name: 'Glow headline',
      layoutId: 'headline',
      sizeId: 'og',
      themeId: 'ink',
      fontPairId: 'grotesk',
      decor: 'glow',
      accent: '#FFD24A',
      content: {
        eyebrow: 'Launch week · Day 1',
        title: 'From one idea to four perfect sizes',
        subtitle: 'Edit once; every ratio follows.',
        author: AUTHOR,
      },
    }),
  },
  {
    id: 'gradient-checklist',
    direction: 'gradient',
    design: sample({
      name: 'Release checklist',
      layoutId: 'checklist',
      sizeId: 'square',
      themeId: 'sunrise',
      fontPairId: 'editorial',
      decor: 'glow',
      content: {
        eyebrow: 'Before you post',
        title: 'Cover image checklist',
        items: 'Title fits at every size\nContrast passes WCAG\nLogo is crisp at 2×\nFile is under the size limit',
        author: AUTHOR,
      },
    }),
  },
  {
    id: 'data-number',
    direction: 'data',
    design: sample({
      name: 'Headline number',
      layoutId: 'number',
      sizeId: 'square',
      themeId: 'signal',
      fontPairId: 'grotesk',
      content: {
        eyebrow: 'Challenge progress',
        number: '1/50',
        numberLabel: 'products shipped, each with docs, tests, and a live demo',
        author: AUTHOR,
      },
    }),
  },
  {
    id: 'data-stats',
    direction: 'data',
    design: sample({
      name: 'Release in numbers',
      layoutId: 'stats',
      sizeId: 'og',
      themeId: 'carbon',
      fontPairId: 'technical',
      decor: 'grid',
      content: {
        eyebrow: 'CoverLab in numbers',
        title: 'What one engine renders',
        stats: '10 | layouts\n4 | sizes\n8 | themes\n6 | export formats',
        author: AUTHOR,
      },
    }),
  },
];

/** Applies a preset's look to an existing design, keeping its text, assets, name, and id. */
export function applyPresetLook(design: Design, preset: Preset): Design {
  const d = preset.design;
  return {
    ...design,
    layoutId: d.layoutId,
    themeId: d.themeId,
    fontPairId: d.fontPairId,
    accent: d.accent,
    composition: d.composition,
    decor: d.decor,
    typeScale: d.typeScale,
  };
}
