import { FACES, type FaceId } from '../data/fonts';
import type { Paint } from '../data/themes';
import type { Scene, SceneNode } from '../engine/scene';

export type SvgOptions = {
  /** Base64 WOFF data per face; when given, fonts are embedded (exports). */
  embeddedFonts?: Partial<Record<FaceId, string>>;
  /** href for the design image (object URL in preview, data URL in export). */
  imageHref?: string | null;
  /** Prefix for ids, so several SVGs can share a page. */
  idPrefix?: string;
};

export function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const n = (v: number) => (Math.round(v * 100) / 100).toString();

function gradientCoords(angle: number) {
  // CSS angle: 0deg points up, 90deg points right.
  const rad = ((angle - 90) * Math.PI) / 180;
  const dx = Math.cos(rad) / 2;
  const dy = Math.sin(rad) / 2;
  return { x1: 0.5 - dx, y1: 0.5 - dy, x2: 0.5 + dx, y2: 0.5 + dy };
}

function paintDef(paint: Paint, id: string): { fill: string; def: string } {
  if (typeof paint === 'string') return { fill: paint, def: '' };
  const c = gradientCoords(paint.angle);
  const stops = paint.stops.map((s) => `<stop offset="${s.offset}" stop-color="${s.color}"/>`).join('');
  return {
    fill: `url(#${id})`,
    def: `<linearGradient id="${id}" x1="${n(c.x1)}" y1="${n(c.y1)}" x2="${n(c.x2)}" y2="${n(c.y2)}">${stops}</linearGradient>`,
  };
}

export function usedFaces(scene: Scene): FaceId[] {
  return [...new Set(scene.nodes.filter((x) => x.kind === 'text').map((x) => x.face))];
}

export function fontFaceCss(faces: FaceId[], embedded: Partial<Record<FaceId, string>>): string {
  return faces
    .filter((f) => embedded[f])
    .map(
      (f) =>
        `@font-face{font-family:'${FACES[f].family}';src:url(data:font/woff;base64,${embedded[f]}) format('woff');}`,
    )
    .join('');
}

/**
 * The single serializer used for preview, SVG export, and PNG export (ADR 003).
 * Only plain SVG elements are emitted; all user text is escaped.
 */
export function sceneToSvg(scene: Scene, opts: SvgOptions = {}): string {
  const prefix = opts.idPrefix ?? 'cl';
  const defs: string[] = [];
  const body: string[] = [];

  if (opts.embeddedFonts) {
    const css = fontFaceCss(usedFaces(scene), opts.embeddedFonts);
    if (css) defs.push(`<style>${css}</style>`);
  }

  const bg = paintDef(scene.background, `${prefix}-bg`);
  if (bg.def) defs.push(bg.def);
  body.push(`<rect width="${scene.width}" height="${scene.height}" fill="${bg.fill}"/>`);

  scene.nodes.forEach((node, i) => body.push(nodeToSvg(node, `${prefix}-${i}`, defs, opts)));

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${scene.width}" height="${scene.height}" ` +
    `viewBox="0 0 ${scene.width} ${scene.height}" role="img" aria-label="${escapeXml(scene.ariaLabel)}">` +
    (defs.length ? `<defs>${defs.join('')}</defs>` : '') +
    body.join('') +
    `</svg>`
  );
}

function nodeToSvg(node: SceneNode, id: string, defs: string[], opts: SvgOptions): string {
  switch (node.kind) {
    case 'rect': {
      const attrs = [
        `x="${n(node.x)}"`,
        `y="${n(node.y)}"`,
        `width="${n(node.w)}"`,
        `height="${n(node.h)}"`,
        node.rx ? `rx="${n(node.rx)}"` : '',
        `fill="${node.fill ?? 'none'}"`,
        node.stroke ? `stroke="${node.stroke}" stroke-width="${n(node.strokeWidth ?? 1)}"` : '',
        node.opacity !== undefined ? `opacity="${node.opacity}"` : '',
      ];
      return `<rect ${attrs.filter(Boolean).join(' ')}/>`;
    }
    case 'image': {
      if (!opts.imageHref) return '';
      const c = node.clip;
      defs.push(
        `<clipPath id="${id}-clip"><rect x="${n(c.x)}" y="${n(c.y)}" width="${n(c.w)}" height="${n(c.h)}" rx="${n(c.rx)}"/></clipPath>`,
      );
      return (
        `<image href="${escapeXml(opts.imageHref)}" x="${n(node.x)}" y="${n(node.y)}" width="${n(node.w)}" ` +
        `height="${n(node.h)}" preserveAspectRatio="none" clip-path="url(#${id}-clip)"/>`
      );
    }
    case 'text': {
      const attrs = [
        `font-family="'${FACES[node.face].family}'"`,
        `font-size="${n(node.size)}"`,
        `fill="${node.fill}"`,
        node.anchor === 'middle' ? 'text-anchor="middle"' : '',
        node.tracking ? `letter-spacing="${n(node.tracking * node.size)}"` : '',
        node.preserveSpace ? 'xml:space="preserve" style="white-space:pre"' : '',
        node.field ? `data-field="${node.field}"` : '',
      ];
      const spans = node.lines
        .map((l) => `<tspan x="${n(l.x)}" y="${n(l.y)}">${escapeXml(l.text)}</tspan>`)
        .join('');
      return `<text ${attrs.filter(Boolean).join(' ')}>${spans}</text>`;
    }
  }
}
