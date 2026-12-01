// Deterministic fix suggestions for checks. Each candidate is tried with the real
// engine and offered only if it clears that warning without adding a new one.
// Fixes never edit the user's words and never push text below its readable size.

import { THEMES } from '../data/themes.js';
import { LAYOUT_FIELDS, LAYOUT_IDS, LAYOUT_NAMES, BASE_MAX, type Design } from './design.js';
import { buildScene } from './layouts.js';
import type { Measurer } from './measure.js';
import type { Warning } from './scene.js';
import { SIZE_IDS, SIZES } from './sizes.js';

export type Fix = { id: string; label: string; apply(d: Design): Design };

const openIds = (d: Design, m: Measurer) =>
  new Set(buildScene(d, m).warnings.filter((w) => w.severity === 'warning').map((w) => w.id));

export function suggestFixes(design: Design, warning: Warning, m: Measurer, limit = 3): Fix[] {
  const before = openIds(design, m);
  const candidates: Fix[] = [];
  const add = (id: string, label: string, apply: (d: Design) => Design) => candidates.push({ id, label, apply });

  switch (warning.kind) {
    case 'overflow-lines':
    case 'overflow-height':
    case 'word-too-long':
    case 'code-too-wide': {
      if (design.composition.density !== 'compact') {
        add('density', 'Use compact spacing', (d) => ({ ...d, composition: { ...d.composition, density: 'compact' } }));
      }
      for (const sizeId of SIZE_IDS) {
        if (sizeId === design.sizeId || SIZES[sizeId].height <= SIZES[design.sizeId].height) continue;
        add(`size-${sizeId}`, `Switch to ${SIZES[sizeId].ratioLabel} (${SIZES[sizeId].width}×${SIZES[sizeId].height})`, (d) => ({ ...d, sizeId }));
      }
      for (const layoutId of LAYOUT_IDS) {
        if (layoutId === design.layoutId) continue;
        // Only layouts that show the affected field keep the user's text visible.
        if (warning.field && !LAYOUT_FIELDS[layoutId].some((f) => f.field === warning.field)) continue;
        add(`layout-${layoutId}`, `Try the ${LAYOUT_NAMES[layoutId]} layout`, (d) => ({ ...d, layoutId }));
      }
      break;
    }
    case 'contrast': {
      if (design.accent) add('accent', 'Use the theme’s own accent', (d) => ({ ...d, accent: null }));
      const theme = THEMES[design.themeId];
      add('partner', `Switch to the ${THEMES[theme.partner].name} theme`, (d) => ({ ...d, themeId: theme.partner }));
      if (design.decor === 'glow') add('decor', 'Remove the glow', (d) => ({ ...d, decor: 'none' }));
      break;
    }
    case 'below-min': {
      const base = design.typeScale.base;
      for (let b = base + 1; b <= BASE_MAX; b++) {
        const next = b;
        add(`base-${b}`, `Set base size to ${b}px`, (d) => ({ ...d, typeScale: { ...d.typeScale, base: next } }));
      }
      break;
    }
    default:
      return [];
  }

  const out: Fix[] = [];
  for (const c of candidates) {
    const after = openIds(c.apply(design), m);
    const cleared = !after.has(warning.id);
    const noNew = [...after].every((id) => before.has(id));
    if (cleared && noNew) {
      out.push(c);
      // Only the smallest base-size step is worth offering.
      if (c.id.startsWith('base-')) break;
    }
    if (out.length >= limit) break;
  }
  return out;
}
