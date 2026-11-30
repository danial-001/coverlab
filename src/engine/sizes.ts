export type SizeId = 'og' | 'square' | 'portrait' | 'wide';
export type AspectClass = 'landscape' | 'square' | 'portrait';

export type Size = {
  id: SizeId;
  label: string;
  ratioLabel: string;
  use: string;
  width: number;
  height: number;
};

export const SIZES: Record<SizeId, Size> = {
  og: { id: 'og', label: 'Link preview', ratioLabel: '1.91:1', use: 'LinkedIn link / Open Graph', width: 1200, height: 630 },
  square: { id: 'square', label: 'Square', ratioLabel: '1:1', use: 'Square feed post', width: 1080, height: 1080 },
  portrait: { id: 'portrait', label: 'Portrait', ratioLabel: '4:5', use: 'Portrait feed post', width: 1080, height: 1350 },
  wide: { id: 'wide', label: 'Wide', ratioLabel: '16:9', use: 'Blogs, X, slides', width: 1600, height: 900 },
};

export const SIZE_IDS: SizeId[] = ['og', 'square', 'portrait', 'wide'];

export function aspectClass(size: Size): AspectClass {
  const r = size.width / size.height;
  if (r > 1.2) return 'landscape';
  if (r < 0.9) return 'portrait';
  return 'square';
}

/**
 * Scale factor relative to the 1200×630 reference card, based on area, so type
 * scale settings feel the same across sizes.
 */
export function sizeFactor(size: Size): number {
  return Math.sqrt((size.width * size.height) / (1200 * 630));
}
