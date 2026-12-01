// The font faces CoverLab renders, as Fontsource package + weight.
// Shared by copy-fonts.mjs (postinstall) and build-font-manifest.mjs.
export const FONT_FACES = [
  { id: 'space-grotesk-700', pkg: 'space-grotesk', weight: 700 },
  { id: 'inter-400', pkg: 'inter', weight: 400 },
  { id: 'inter-600', pkg: 'inter', weight: 600 },
  { id: 'fraunces-600', pkg: 'fraunces', weight: 600 },
  { id: 'source-sans-3-400', pkg: 'source-sans-3', weight: 400 },
  { id: 'source-sans-3-600', pkg: 'source-sans-3', weight: 600 },
  { id: 'ibm-plex-sans-400', pkg: 'ibm-plex-sans', weight: 400 },
  { id: 'ibm-plex-sans-700', pkg: 'ibm-plex-sans', weight: 700 },
  { id: 'ibm-plex-mono-500', pkg: 'ibm-plex-mono', weight: 500 },
  { id: 'jetbrains-mono-400', pkg: 'jetbrains-mono', weight: 400 },
];

/** Character sets we ship. Others (e.g. greek-ext) are skipped to keep the font folder small. */
export const SUBSETS = ['latin', 'latin-ext', 'vietnamese', 'cyrillic', 'cyrillic-ext', 'greek'];
