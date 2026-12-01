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
};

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
  createdAt: number;
  updatedAt: number;
};

/** Saved once, applied to new designs (and on request to the current one). */
export type BrandKit = {
  author: string;
  themeId: ThemeId;
  fontPairId: FontPairId;
  accent: string | null;
  customFont: CustomFontChoice | null;
  logo: DesignLogo | null;
  applyToNew: boolean;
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
