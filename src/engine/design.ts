import type { FontPairId } from '../data/fonts.js';
import type { ThemeId } from '../data/themes.js';
import type { SizeId } from './sizes.js';

export type Field =
  | 'eyebrow'
  | 'title'
  | 'subtitle'
  | 'author'
  | 'code'
  | 'number'
  | 'numberLabel'
  | 'tags'
  | 'leftLabel'
  | 'left'
  | 'rightLabel'
  | 'right'
  | 'items'
  | 'stats';
export const FIELDS: Field[] = [
  'eyebrow',
  'title',
  'subtitle',
  'author',
  'code',
  'number',
  'numberLabel',
  'tags',
  'leftLabel',
  'left',
  'rightLabel',
  'right',
  'items',
  'stats',
];
export type Content = Record<Field, string>;

export type LayoutId =
  | 'headline'
  | 'statement'
  | 'split'
  | 'code'
  | 'number'
  | 'quote'
  | 'project'
  | 'compare'
  | 'checklist'
  | 'stats';
export const LAYOUT_IDS: LayoutId[] = [
  'headline',
  'statement',
  'split',
  'code',
  'number',
  'quote',
  'project',
  'compare',
  'checklist',
  'stats',
];

export type ScaleRatio = 1.2 | 1.25 | 1.333 | 1.5;
export const SCALE_RATIOS: ScaleRatio[] = [1.2, 1.25, 1.333, 1.5];

export type TypeScale = {
  /** Base size in px on the 1200×630 reference card. */
  base: number;
  ratio: ScaleRatio;
};

export const BASE_MIN = 14;
export const BASE_MAX = 30;

export type DesignImage = {
  blobId: string;
  width: number;
  height: number;
  /** Focal point, 0..1 from the left/top edge. */
  focalX: number;
  focalY: number;
  /** 'fill' crops to cover the image area; 'fit' shows the whole image inside it. */
  fit: ImageFit;
  /** Extra zoom for 'fill' (1 = cover exactly, up to 3). */
  scale: number;
};

export type ImageFit = 'fill' | 'fit';

/** How much breathing room a layout gets: padding and gaps scale together. */
export type Density = 'compact' | 'balanced' | 'spacious';
export const DENSITIES: Density[] = ['compact', 'balanced', 'spacious'];
export const DENSITY_FACTOR: Record<Density, number> = { compact: 0.78, balanced: 1, spacious: 1.28 };

/** 'auto' keeps the layout's own choice for the aspect class. */
export type VAlignChoice = 'auto' | 'start' | 'center' | 'end';
export type AlignChoice = 'auto' | 'start' | 'center';
export type Leading = 'tight' | 'normal' | 'loose';
export const LEADING_FACTOR: Record<Leading, number> = { tight: 0.92, normal: 1, loose: 1.12 };

export type Composition = {
  density: Density;
  vAlign: VAlignChoice;
  align: AlignChoice;
  leading: Leading;
  /** Extra letter spacing for display text, in em (-0.03..0.06). */
  tracking: number;
};

export const DEFAULT_COMPOSITION: Composition = { density: 'balanced', vAlign: 'auto', align: 'auto', leading: 'normal', tracking: 0 };

/** Per-size presentation overrides. Content is shared; only presentation can differ per size. */
export type SizeOverride = Partial<Pick<Composition, 'density' | 'vAlign' | 'align'>> & {
  focalX?: number;
  focalY?: number;
  imageScale?: number;
};

/** Background treatments used by presets. All are drawn by the engine, so every output shows them. */
export type Decor = 'none' | 'grid' | 'shapes' | 'glow' | 'frame';
export const DECORS: Decor[] = ['none', 'grid', 'shapes', 'glow', 'frame'];
export const DECOR_NAMES: Record<Decor, string> = {
  none: 'None',
  grid: 'Grid',
  shapes: 'Shapes',
  glow: 'Glow',
  frame: 'Browser frame',
};

export const SCHEMA_VERSION = 2;

export type DesignLogo = {
  blobId: string;
  width: number;
  height: number;
};

export type CustomFontChoice = {
  /** Id of the uploaded font in local storage. */
  id: string;
  /** Display name, kept so a missing font can be named in the warning. */
  name: string;
  /** Headings only, or every role except code. */
  use: 'display' | 'all';
};

export type Design = {
  id: string;
  name: string;
  layoutId: LayoutId;
  sizeId: SizeId;
  themeId: ThemeId;
  fontPairId: FontPairId;
  /** Optional accent override; null uses the theme accent. */
  accent: string | null;
  customFont: CustomFontChoice | null;
  typeScale: TypeScale;
  content: Content;
  image: DesignImage | null;
  logo: DesignLogo | null;
  /** Stored-data version (see schema.ts). */
  schemaVersion: number;
  /**
   * Layout behaviour revision. 1 = v1.0/1.1 compositions, kept for designs made
   * then so they render unchanged; 2 = improved portrait compositions.
   */
  layoutRevision: 1 | 2;
  composition: Composition;
  overrides: Partial<Record<SizeId, SizeOverride>>;
  decor: Decor;
  /** Optional collection name for grouping in the library. */
  collection: string | null;
  /** Set when the design is in the trash. */
  deletedAt: number | null;
  createdAt: number;
  updatedAt: number;
};

/** Composition for one size: design-level values with that size's overrides applied. */
export function compositionFor(design: Design, sizeId: SizeId = design.sizeId): Composition & { focalX?: number; focalY?: number; imageScale?: number } {
  const o = design.overrides[sizeId] ?? {};
  return {
    ...design.composition,
    ...(o.density ? { density: o.density } : {}),
    ...(o.vAlign ? { vAlign: o.vAlign } : {}),
    ...(o.align ? { align: o.align } : {}),
    focalX: o.focalX,
    focalY: o.focalY,
    imageScale: o.imageScale,
  };
}

/** Which layouts draw the design image (others ignore it). */
export const IMAGE_LAYOUTS: LayoutId[] = ['split', 'project'];

/** Saved once, applied to new designs (and on request to the current one). */
export type BrandKit = {
  /** Named kits (v1.2); the v1.1 single kit migrates to "Default". */
  id: string;
  name: string;
  /** Extra brand colours offered as accent swatches. */
  palette: string[];
  author: string;
  themeId: ThemeId;
  fontPairId: FontPairId;
  accent: string | null;
  customFont: CustomFontChoice | null;
  logo: DesignLogo | null;
};

export const ACCENT_OPTIONS = ['#FF6A3D', '#FFD24A', '#7BE3A9', '#3B82F6', '#E11D48'] as const;

export const EMPTY_CONTENT: Content = {
  eyebrow: '',
  title: '',
  subtitle: '',
  author: '',
  code: '',
  number: '',
  numberLabel: '',
  tags: '',
  leftLabel: '',
  left: '',
  rightLabel: '',
  right: '',
  items: '',
  stats: '',
};

export type FieldSpec = { field: Field; label: string; multiline?: boolean; hint?: string };

/** Which fields each layout shows, in inspector order, with layout-specific labels. */
export const LAYOUT_FIELDS: Record<LayoutId, FieldSpec[]> = {
  headline: [
    { field: 'eyebrow', label: 'Eyebrow' },
    { field: 'title', label: 'Title', multiline: true },
    { field: 'subtitle', label: 'Subtitle', multiline: true },
    { field: 'author', label: 'Author / brand' },
  ],
  statement: [
    { field: 'title', label: 'Statement', multiline: true },
    { field: 'author', label: 'Author / brand' },
  ],
  split: [
    { field: 'eyebrow', label: 'Eyebrow' },
    { field: 'title', label: 'Title', multiline: true },
    { field: 'subtitle', label: 'Subtitle', multiline: true },
    { field: 'author', label: 'Author / brand' },
  ],
  code: [
    { field: 'eyebrow', label: 'Eyebrow' },
    { field: 'title', label: 'Title', multiline: true },
    { field: 'code', label: 'Code', multiline: true },
    { field: 'author', label: 'Author / brand' },
  ],
  number: [
    { field: 'eyebrow', label: 'Eyebrow' },
    { field: 'number', label: 'Number' },
    { field: 'numberLabel', label: 'Label', multiline: true },
    { field: 'author', label: 'Author / brand' },
  ],
  quote: [
    { field: 'title', label: 'Quote', multiline: true },
    { field: 'author', label: 'Attribution' },
  ],
  project: [
    { field: 'eyebrow', label: 'Series' },
    { field: 'number', label: 'Progress', hint: 'e.g. 01/50 — drawn as a bar' },
    { field: 'title', label: 'Project name', multiline: true },
    { field: 'subtitle', label: 'One-liner', multiline: true },
    { field: 'tags', label: 'Tags', hint: 'Comma-separated' },
    { field: 'author', label: 'Author / brand' },
  ],
  compare: [
    { field: 'title', label: 'Title', multiline: true },
    { field: 'leftLabel', label: 'First label' },
    { field: 'left', label: 'First side', multiline: true },
    { field: 'rightLabel', label: 'Second label' },
    { field: 'right', label: 'Second side', multiline: true },
    { field: 'author', label: 'Author / brand' },
  ],
  checklist: [
    { field: 'eyebrow', label: 'Eyebrow' },
    { field: 'title', label: 'Title', multiline: true },
    { field: 'items', label: 'Items', multiline: true, hint: 'One per line' },
    { field: 'author', label: 'Author / brand' },
  ],
  stats: [
    { field: 'eyebrow', label: 'Eyebrow' },
    { field: 'title', label: 'Title', multiline: true },
    { field: 'stats', label: 'Stats', multiline: true, hint: 'One per line: value | label' },
    { field: 'author', label: 'Author / brand' },
  ],
};

export const LAYOUT_NAMES: Record<LayoutId, string> = {
  headline: 'Headline',
  statement: 'Statement',
  split: 'Split image',
  code: 'Code snippet',
  number: 'Big number',
  quote: 'Quote',
  project: 'Project card',
  compare: 'Before / after',
  checklist: 'Checklist',
  stats: 'Stat grid',
};
