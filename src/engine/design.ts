import type { FontPairId } from '../data/fonts';
import type { ThemeId } from '../data/themes';
import type { SizeId } from './sizes';

export type Field = 'eyebrow' | 'title' | 'subtitle' | 'author' | 'code' | 'number' | 'numberLabel';
export type Content = Record<Field, string>;

export type LayoutId = 'headline' | 'statement' | 'split' | 'code' | 'number' | 'quote';
export const LAYOUT_IDS: LayoutId[] = ['headline', 'statement', 'split', 'code', 'number', 'quote'];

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

export type Design = {
  id: string;
  name: string;
  layoutId: LayoutId;
  sizeId: SizeId;
  themeId: ThemeId;
  fontPairId: FontPairId;
  /** Optional accent override; null uses the theme accent. */
  accent: string | null;
  typeScale: TypeScale;
  content: Content;
  image: DesignImage | null;
  createdAt: number;
  updatedAt: number;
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
};

/** Which fields each layout shows, in inspector order, with layout-specific labels. */
export const LAYOUT_FIELDS: Record<LayoutId, { field: Field; label: string; multiline?: boolean }[]> = {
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
};

export const LAYOUT_NAMES: Record<LayoutId, string> = {
  headline: 'Headline',
  statement: 'Statement',
  split: 'Split image',
  code: 'Code snippet',
  number: 'Big number',
  quote: 'Quote',
};
