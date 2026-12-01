// Every font face CoverLab renders on a card. Each face gets its own CSS family
// name so the page, the measurer, and exported SVGs all refer to one exact set
// of files. Built-in faces are split into character-set files (fontSubsets.ts);
// custom faces are a single uploaded file.

import { FONT_SUBSETS, type FontSubset } from './fontSubsets.js';

export const FACES = {
  'space-grotesk-700': { family: 'CL Space Grotesk 700', name: 'Space Grotesk Bold' },
  'inter-400': { family: 'CL Inter 400', name: 'Inter' },
  'inter-600': { family: 'CL Inter 600', name: 'Inter SemiBold' },
  'fraunces-600': { family: 'CL Fraunces 600', name: 'Fraunces SemiBold' },
  'source-sans-3-400': { family: 'CL Source Sans 3 400', name: 'Source Sans 3' },
  'source-sans-3-600': { family: 'CL Source Sans 3 600', name: 'Source Sans 3 SemiBold' },
  'ibm-plex-sans-400': { family: 'CL IBM Plex Sans 400', name: 'IBM Plex Sans' },
  'ibm-plex-sans-700': { family: 'CL IBM Plex Sans 700', name: 'IBM Plex Sans Bold' },
  'ibm-plex-mono-500': { family: 'CL IBM Plex Mono 500', name: 'IBM Plex Mono Medium' },
  'jetbrains-mono-400': { family: 'CL JetBrains Mono 400', name: 'JetBrains Mono' },
} as const;

export type BuiltinFaceId = keyof typeof FACES;
export type CustomFaceId = `custom:${string}`;
export type FaceId = BuiltinFaceId | CustomFaceId;
export const FACE_IDS = Object.keys(FACES) as BuiltinFaceId[];

export function isCustomFace(face: FaceId): face is CustomFaceId {
  return face.startsWith('custom:');
}

export function customFaceId(fontId: string): CustomFaceId {
  return `custom:${fontId}`;
}

/** The CSS family name used on the page and in exported SVGs. */
export function familyOf(face: FaceId): string {
  return isCustomFace(face) ? `CL Custom ${face.slice(7)}` : FACES[face].family;
}

export function subsetsOf(face: BuiltinFaceId): readonly FontSubset[] {
  return FONT_SUBSETS[face];
}

export function latinSubset(face: BuiltinFaceId): FontSubset {
  return subsetsOf(face).find((s) => s.subset === 'latin')!;
}

export function fontUrl(file: string): string {
  return `/fonts/${file}`;
}

/** Parses a CSS unicode-range ("U+0000-00FF,U+0131") into inclusive code point ranges. */
export function parseUnicodeRange(range: string): [number, number][] {
  return range.split(',').map((part) => {
    const [a, b] = part.trim().replace(/^U\+/i, '').split('-');
    const start = parseInt(a!, 16);
    return [start, b ? parseInt(b, 16) : start];
  });
}

export function inRanges(cp: number, ranges: readonly [number, number][]): boolean {
  return ranges.some(([a, b]) => cp >= a && cp <= b);
}

export type FontPair = {
  id: FontPairId;
  name: string;
  display: FaceId;
  body: FaceId;
  label: FaceId;
  labelUppercase: boolean;
  /** Letter spacing for labels, in em. */
  labelTracking: number;
};

export const FONT_PAIRS = {
  grotesk: {
    id: 'grotesk',
    name: 'Grotesk',
    display: 'space-grotesk-700',
    body: 'inter-400',
    label: 'inter-600',
    labelUppercase: true,
    labelTracking: 0.08,
  },
  editorial: {
    id: 'editorial',
    name: 'Editorial',
    display: 'fraunces-600',
    body: 'source-sans-3-400',
    label: 'source-sans-3-600',
    labelUppercase: true,
    labelTracking: 0.1,
  },
  technical: {
    id: 'technical',
    name: 'Technical',
    display: 'ibm-plex-sans-700',
    body: 'ibm-plex-sans-400',
    label: 'ibm-plex-mono-500',
    labelUppercase: false,
    labelTracking: 0,
  },
} as const satisfies Record<string, FontPair>;

export type FontPairId = 'grotesk' | 'editorial' | 'technical';
export const FONT_PAIR_IDS: FontPairId[] = ['grotesk', 'editorial', 'technical'];

export const CODE_FACE: FaceId = 'jetbrains-mono-400';
