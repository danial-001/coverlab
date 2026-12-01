// Background treatments used by the preset directions. They are scene nodes
// like everything else, so every output (preview, exports, image API) draws
// them identically. Each one also reports the colours text may sit on, so the
// contrast check tests the composited background, not just the theme colour.

import { hexToRgb } from './contrast.js';
import type { Decor } from './design.js';
import type { Rect, SceneNode } from './scene.js';
import type { AspectClass } from './sizes.js';
import type { Theme } from '../data/themes.js';

export type DecorPlan = {
  /** Nodes drawn behind the layout. */
  nodes: SceneNode[];
  /** Extra background colours text may overlap anywhere (for the contrast check). */
  samples: string[];
  /** Background colours under a specific rectangle, when they vary by position (glow). */
  samplesAt?: (r: Rect) => string[];
  /** Area the layout may use; smaller than the card when a colour block takes space. */
  area: { W: number; H: number };
};

/** Mixes `fg` over `bg` at `alpha`, as the renderer composites it. */
export function blend(fg: string, bg: string, alpha: number): string {
  const a = hexToRgb(fg);
  const b = hexToRgb(bg);
  const mix = a.map((c, i) => Math.round(c * alpha + b[i]! * (1 - alpha)));
  return `#${mix.map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

const r2 = (v: number) => Math.round(v * 100) / 100;

export function planDecor(
  decor: Decor,
  opts: { W: number; H: number; p: number; k: number; cls: AspectClass; theme: Theme; accent: string; safe: Rect },
): DecorPlan {
  const { W, H, p, k, cls, theme, accent } = opts;
  const none: DecorPlan = { nodes: [], samples: [], area: { W, H } };

  switch (decor) {
    case 'grid': {
      // A quiet 12-column grid with matching rows, plus accent ticks just outside the safe area.
      const opacity = 0.07;
      const col = (W - 2 * p) / 12;
      let d = '';
      for (let x = p; x <= W - p + 0.5; x += col) d += `M${r2(x)} 0V${r2(H)}`;
      for (let y = p; y <= H; y += col) d += `M0 ${r2(y)}H${r2(W)}`;
      const t = 18 * k;
      const o = p / 2;
      const ticks =
        `M${r2(o)} ${r2(o + t)}V${r2(o)}H${r2(o + t)}` +
        `M${r2(W - o - t)} ${r2(o)}H${r2(W - o)}V${r2(o + t)}` +
        `M${r2(o)} ${r2(H - o - t)}V${r2(H - o)}H${r2(o + t)}` +
        `M${r2(W - o - t)} ${r2(H - o)}H${r2(W - o)}V${r2(H - o - t)}`;
      const bg = theme.backgroundSamples[0]!;
      return {
        nodes: [
          { kind: 'path', d, stroke: theme.text, strokeWidth: Math.max(1, k), opacity },
          { kind: 'path', d: ticks, stroke: accent, strokeWidth: 2.5 * k },
        ],
        samples: [blend(theme.text, bg, opacity)],
        area: { W, H },
      };
    }
    case 'glow': {
      // A soft accent glow from the top-right corner. The gradient fades linearly to
      // the radius, so each text block is checked against the strongest blend it overlaps.
      // Lighter on light themes, where an accent glow darkens the area behind dark text.
      const opacity = theme.mode === 'light' ? 0.16 : 0.32;
      const r = Math.max(W, H) * 0.75;
      const cx = W;
      const cy = 0;
      return {
        nodes: [{ kind: 'glow', cx, cy, r, color: accent, opacity }],
        samples: [],
        samplesAt: (box) => {
          const nx = Math.max(box.x, Math.min(cx, box.x + box.w));
          const ny = Math.max(box.y, Math.min(cy, box.y + box.h));
          const a = opacity * Math.max(0, 1 - Math.hypot(nx - cx, ny - cy) / r);
          return theme.backgroundSamples.flatMap((bg) => [bg, blend(accent, bg, a)]);
        },
        area: { W, H },
      };
    }
    case 'shapes': {
      // Colour blocking: an accent band beside (landscape) or below (square/portrait)
      // the text area, with a circle and square in theme colours. No text sits on it.
      if (cls === 'landscape') {
        const bandX = Math.round(W * 0.7);
        const cx = bandX + (W - bandX) / 2;
        const rr = Math.min(W - bandX, H) * 0.32;
        const sq = rr * 0.9;
        return {
          nodes: [
            { kind: 'rect', x: bandX, y: 0, w: W - bandX, h: H, fill: accent },
            { kind: 'rect', x: cx - rr, y: H * 0.34 - rr, w: 2 * rr, h: 2 * rr, rx: rr, fill: theme.panel },
            { kind: 'rect', x: cx - sq / 2 + rr * 0.35, y: H * 0.62, w: sq, h: sq, rx: 6 * k, fill: theme.backgroundSamples[0] },
          ],
          samples: [],
          area: { W: bandX - p * 0.25, H },
        };
      }
      const bandY = Math.round(H * (cls === 'square' ? 0.74 : 0.76));
      const cy = bandY + (H - bandY) / 2;
      const rr = Math.min(W, H - bandY) * 0.3;
      return {
        nodes: [
          { kind: 'rect', x: 0, y: bandY, w: W, h: H - bandY, fill: accent },
          { kind: 'rect', x: W * 0.68 - rr, y: cy - rr, w: 2 * rr, h: 2 * rr, rx: rr, fill: theme.panel },
          { kind: 'rect', x: W * 0.84, y: cy - rr * 0.45, w: rr * 0.9, h: rr * 0.9, rx: 6 * k, fill: theme.backgroundSamples[0] },
        ],
        samples: [],
        area: { W, H: bandY - p * 0.25 },
      };
    }
    case 'frame':
    case 'none':
    default:
      // 'frame' is drawn by the image layouts themselves.
      return none;
  }
}
