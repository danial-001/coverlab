// Image helpers for comparing renders by geometry rather than exact pixels.
import { PNG } from 'pngjs';

export type Line = { y0: number; y1: number; x0: number; x1: number };

/** Differences beyond tolerance: ±2 px for line edges; widths as described below. */
export function lineProblems(a: Line[], b: Line[]): string[] {
  if (a.length !== b.length) return [`${a.length} lines vs ${b.length}`];
  const out: string[] = [];
  a.forEach((l, i) => {
    const m = b[i]!;
    if (Math.abs(l.y0 - m.y0) > 2 || Math.abs(l.y1 - m.y1) > 2) out.push(`line ${i}: rows ${l.y0}-${l.y1} vs ${m.y0}-${m.y1}`);
    if (Math.abs(l.x0 - m.x0) > 2) out.push(`line ${i}: starts at x=${l.x0} vs ${m.x0}`);
    // `a` is what the browser drew, `b` is the measured layout (server outlines).
    // Wider than measured risks overflow, so only the 2% safety margin is allowed.
    // Narrower is safe (Chromium on Linux draws hinted body text ~2.4% narrower),
    // but more than 5% would mean the wrong font or a broken measurement.
    const drawn = l.x1 - l.x0;
    const measured = m.x1 - m.x0;
    if (drawn > measured * 1.02 + 2) out.push(`line ${i}: drawn ${drawn}px wide, measured ${measured}px (more than the 2% margin)`);
    if (drawn < measured * 0.95 - 2) out.push(`line ${i}: drawn ${drawn}px wide, measured ${measured}px (over 5% narrower)`);
  });
  return out;
}

/** Horizontal bands of "ink" (pixels unlike the background), with their extents. */
export function inkLines(png: PNG): { y0: number; y1: number; x0: number; x1: number }[] {
  const bg = [png.data[0]!, png.data[1]!, png.data[2]!];
  const ink = (x: number, y: number) => {
    const i = (y * png.width + x) * 4;
    return Math.abs(png.data[i]! - bg[0]!) + Math.abs(png.data[i + 1]! - bg[1]!) + Math.abs(png.data[i + 2]! - bg[2]!) > 90;
  };
  const lines: { y0: number; y1: number; x0: number; x1: number }[] = [];
  let cur: { y0: number; y1: number; x0: number; x1: number } | null = null;
  for (let y = 0; y < png.height; y++) {
    let x0 = -1;
    let x1 = -1;
    for (let x = 0; x < png.width; x++) {
      if (ink(x, y)) {
        if (x0 < 0) x0 = x;
        x1 = x;
      }
    }
    if (x0 >= 0) {
      if (cur) {
        cur.y1 = y;
        cur.x0 = Math.min(cur.x0, x0);
        cur.x1 = Math.max(cur.x1, x1);
      } else cur = { y0: y, y1: y, x0, x1 };
    } else if (cur) {
      lines.push(cur);
      cur = null;
    }
  }
  if (cur) lines.push(cur);
  // Ignore specks (anti-aliasing fringes) shorter than 3 px.
  return lines.filter((l) => l.y1 - l.y0 >= 2);
}

export function shift(png: PNG, dx: number): PNG {
  const out = new PNG({ width: png.width, height: png.height });
  png.data.copy(out.data);
  for (let y = 0; y < png.height; y++) {
    for (let x = png.width - 1; x >= dx; x--) {
      png.data.copy(out.data, (y * png.width + x) * 4, (y * png.width + x - dx) * 4, (y * png.width + x - dx) * 4 + 4);
    }
  }
  return out;
}
