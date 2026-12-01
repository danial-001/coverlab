// Copies the exact font files CoverLab uses from Fontsource into public/fonts.
// The same files are loaded by the page (@font-face), measured by opentype.js,
// embedded in SVG/PNG exports, and outlined by the image API, so measurement
// and rendering agree.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FONT_FACES, SUBSETS } from './font-faces.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'fonts');
mkdirSync(out, { recursive: true });

let n = 0;
for (const { pkg, weight } of FONT_FACES) {
  for (const subset of SUBSETS) {
    const file = `${pkg}-${subset}-${weight}-normal.woff`;
    const src = join(root, 'node_modules', '@fontsource', pkg, 'files', file);
    if (!existsSync(src)) continue;
    copyFileSync(src, join(out, file));
    n++;
  }
}
console.log(`copied ${n} font files to public/fonts`);
