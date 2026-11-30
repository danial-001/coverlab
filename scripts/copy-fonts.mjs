// Copies the exact font files CoverLab uses from Fontsource into public/fonts.
// The same files are loaded by the page (@font-face), measured by opentype.js,
// and embedded in SVG/PNG exports, so measurement and rendering agree.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'fonts');
mkdirSync(out, { recursive: true });

export const FONT_FILES = [
  ['space-grotesk', 'space-grotesk-latin-700-normal.woff'],
  ['inter', 'inter-latin-400-normal.woff'],
  ['inter', 'inter-latin-600-normal.woff'],
  ['fraunces', 'fraunces-latin-600-normal.woff'],
  ['source-sans-3', 'source-sans-3-latin-400-normal.woff'],
  ['source-sans-3', 'source-sans-3-latin-600-normal.woff'],
  ['ibm-plex-sans', 'ibm-plex-sans-latin-400-normal.woff'],
  ['ibm-plex-sans', 'ibm-plex-sans-latin-500-normal.woff'],
  ['ibm-plex-sans', 'ibm-plex-sans-latin-600-normal.woff'],
  ['ibm-plex-sans', 'ibm-plex-sans-latin-700-normal.woff'],
  ['ibm-plex-mono', 'ibm-plex-mono-latin-400-normal.woff'],
  ['ibm-plex-mono', 'ibm-plex-mono-latin-500-normal.woff'],
  ['jetbrains-mono', 'jetbrains-mono-latin-400-normal.woff'],
];

for (const [pkg, file] of FONT_FILES) {
  copyFileSync(join(root, 'node_modules', '@fontsource', pkg, 'files', file), join(out, file));
}
console.log(`copied ${FONT_FILES.length} font files to public/fonts`);
