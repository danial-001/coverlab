// Every font face CoverLab renders on a card. Each face gets its own CSS family
// name so the page, the measurer, and exported SVGs all refer to one exact file.

export const FACES = {
  'space-grotesk-700': { family: 'CL Space Grotesk 700', file: 'space-grotesk-latin-700-normal.woff' },
  'inter-400': { family: 'CL Inter 400', file: 'inter-latin-400-normal.woff' },
  'inter-600': { family: 'CL Inter 600', file: 'inter-latin-600-normal.woff' },
  'fraunces-600': { family: 'CL Fraunces 600', file: 'fraunces-latin-600-normal.woff' },
  'source-sans-3-400': { family: 'CL Source Sans 3 400', file: 'source-sans-3-latin-400-normal.woff' },
  'source-sans-3-600': { family: 'CL Source Sans 3 600', file: 'source-sans-3-latin-600-normal.woff' },
  'ibm-plex-sans-400': { family: 'CL IBM Plex Sans 400', file: 'ibm-plex-sans-latin-400-normal.woff' },
  'ibm-plex-sans-700': { family: 'CL IBM Plex Sans 700', file: 'ibm-plex-sans-latin-700-normal.woff' },
  'ibm-plex-mono-500': { family: 'CL IBM Plex Mono 500', file: 'ibm-plex-mono-latin-500-normal.woff' },
  'jetbrains-mono-400': { family: 'CL JetBrains Mono 400', file: 'jetbrains-mono-latin-400-normal.woff' },
} as const;

export type FaceId = keyof typeof FACES;
export const FACE_IDS = Object.keys(FACES) as FaceId[];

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

export function fontUrl(face: FaceId): string {
  return `/fonts/${FACES[face].file}`;
}
