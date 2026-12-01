import { familyOf, type FaceId } from '../data/fonts.js';
import type { Paint } from '../data/themes.js';
import type { Measurer } from '../engine/measure.js';
import type { Scene, SceneNode, SceneText } from '../engine/scene.js';

/** One font file to embed in an export, limited to the characters it serves. */
export type EmbeddedFontFile = {
  base64: string;
  /** CSS unicode-range, or null for a single-file (custom) font. */
  unicodeRange: string | null;
  format: 'woff' | 'truetype' | 'opentype';
};

/** Returns the files needed to draw `text` in `face`. */
export type FontEmbedder = (face: FaceId, text: string) => EmbeddedFontFile[];

export type SvgOptions = {
  /** When given, fonts are embedded as @font-face rules (SVG and PNG exports). */
  embedFonts?: FontEmbedder;
  /**
   * When given, text is drawn as glyph outlines instead of <text> (server
   * rendering, where no font engine is available). See ADR 007.
   */
  outlineWith?: Measurer;
  /** href for the design image (object URL in preview, data URL in export). */
  imageHref?: string | null;
  /** href for the brand logo. */
  logoHref?: string | null;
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

/** All text drawn per face, so exports embed only the files those characters need. */
export function textByFace(scene: Scene): Map<FaceId, string> {
  const map = new Map<FaceId, string>();
  for (const node of scene.nodes) {
    if (node.kind !== 'text') continue;
    map.set(node.face, (map.get(node.face) ?? '') + node.lines.map((l) => l.text).join(''));
  }
  return map;
}

export function fontFaceCss(scene: Scene, embed: FontEmbedder): string {
  const rules: string[] = [];
  for (const [face, text] of textByFace(scene)) {
    for (const file of embed(face, text)) {
      const mime = file.format === 'woff' ? 'font/woff' : file.format === 'truetype' ? 'font/ttf' : 'font/otf';
      rules.push(
        `@font-face{font-family:'${familyOf(face)}';src:url(data:${mime};base64,${file.base64}) format('${file.format}');` +
          (file.unicodeRange ? `unicode-range:${file.unicodeRange};` : '') +
          `}`,
      );
    }
  }
  return rules.join('');
}

/**
 * The single serializer used for preview, SVG export, PNG/JPEG/WebP/PDF export,
 * and the server image API (ADR 003). Only plain SVG elements are emitted; all
 * user text is escaped.
 */
export function sceneToSvg(scene: Scene, opts: SvgOptions = {}): string {
  const prefix = opts.idPrefix ?? 'cl';
  const defs: string[] = [];
  const body: string[] = [];

  if (opts.embedFonts && !opts.outlineWith) {
    const css = fontFaceCss(scene, opts.embedFonts);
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

function textToPaths(node: SceneText, m: Measurer): string {
  const paths = node.lines.map((l) => {
    const w = m.width(l.text, node.face, node.size, node.tracking);
    const x = node.anchor === 'middle' ? l.x - w / 2 : node.anchor === 'end' ? l.x - w : l.x;
    return m.outline(l.text, node.face, node.size, node.tracking, x, l.y);
  });
  const d = paths.join('');
  if (!d) return '';
  return `<path d="${d}" fill="${node.fill}"${node.field ? ` data-field="${node.field}"` : ''}/>`;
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
    case 'glow': {
      defs.push(
        `<radialGradient id="${id}-g" cx="${n(node.cx)}" cy="${n(node.cy)}" r="${n(node.r)}" gradientUnits="userSpaceOnUse">` +
          `<stop offset="0" stop-color="${node.color}" stop-opacity="${node.opacity}"/>` +
          `<stop offset="1" stop-color="${node.color}" stop-opacity="0"/></radialGradient>`,
      );
      return `<circle cx="${n(node.cx)}" cy="${n(node.cy)}" r="${n(node.r)}" fill="url(#${id}-g)"/>`;
    }
    case 'path': {
      const attrs = [
        `d="${node.d}"`,
        `fill="${node.fill ?? 'none'}"`,
        node.opacity !== undefined ? `opacity="${node.opacity}"` : '',
        node.stroke
          ? `stroke="${node.stroke}" stroke-width="${n(node.strokeWidth ?? 1)}" stroke-linecap="round" stroke-linejoin="round"`
          : '',
      ];
      return `<path ${attrs.filter(Boolean).join(' ')}/>`;
    }
    case 'image': {
      const href = node.src === 'logo' ? opts.logoHref : opts.imageHref;
      if (!href) return '';
      const c = node.clip;
      defs.push(
        `<clipPath id="${id}-clip"><rect x="${n(c.x)}" y="${n(c.y)}" width="${n(c.w)}" height="${n(c.h)}" rx="${n(c.rx)}"/></clipPath>`,
      );
      return (
        `<image href="${escapeXml(href)}" x="${n(node.x)}" y="${n(node.y)}" width="${n(node.w)}" ` +
        `height="${n(node.h)}" preserveAspectRatio="${node.src === 'logo' ? 'xMidYMid meet' : 'none'}" clip-path="url(#${id}-clip)"/>`
      );
    }
    case 'text': {
      if (opts.outlineWith) return textToPaths(node, opts.outlineWith);
      const attrs = [
        `font-family="'${familyOf(node.face)}'"`,
        `font-size="${n(node.size)}"`,
        `fill="${node.fill}"`,
        node.anchor !== 'start' ? `text-anchor="${node.anchor}"` : '',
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
