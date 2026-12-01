// The image API (ADR 007): GET /api/og?d=<share payload> or simple query
// parameters → PNG. It runs the same layout engine and the same SVG serializer
// as the editor; text is drawn as glyph outlines because the rasterizer
// (resvg) cannot load our @font-face rules.
import { Resvg } from '@resvg/resvg-js';
import { SAMPLES } from '../src/data/samples.js';
import { EMPTY_CONTENT, FIELDS, type Design } from '../src/engine/design.js';
import { buildScene } from '../src/engine/layouts.js';
import { normalizeDesign } from '../src/engine/schema.js';
import { fromSharePayload } from '../src/engine/share.js';
import { SIZE_IDS, type SizeId } from '../src/engine/sizes.js';
import { sceneToSvg } from '../src/render/svg.js';
import { nodeMeasurer } from './fonts.js';

export const MAX_QUERY_CHARS = 14_000;

export type OgResult =
  | { ok: true; png: Uint8Array; design: Design; warnings: number }
  | { ok: false; status: 400; error: string };

/** Builds a design from query parameters: either ?d=<payload> or individual fields. */
export function designFromQuery(params: URLSearchParams): { ok: true; design: Design } | { ok: false; error: string } {
  const now = 0;
  const newId = () => 'api';
  const d = params.get('d');
  let design: Design;
  if (d) {
    const r = fromSharePayload(d, { newId, now });
    if (!r.ok) return r;
    design = r.design;
  } else {
    const base = SAMPLES[0]!;
    const content = { ...EMPTY_CONTENT };
    let any = false;
    for (const f of FIELDS) {
      const v = params.get(f);
      if (v !== null) {
        content[f] = v.replace(/\\n/g, '\n');
        any = true;
      }
    }
    if (!any) return { ok: false, error: 'Pass a design with ?d=<share payload>, or at least one field such as ?title=Hello.' };
    const raw = {
      ...base,
      name: 'api',
      layoutId: params.get('layout') ?? base.layoutId,
      sizeId: params.get('size') ?? base.sizeId,
      themeId: params.get('theme') ?? base.themeId,
      fontPairId: params.get('fonts') ?? base.fontPairId,
      accent: params.get('accent'),
      typeScale: { base: Number(params.get('base') ?? base.typeScale.base), ratio: Number(params.get('ratio') ?? base.typeScale.ratio) },
      content,
    };
    const n = normalizeDesign(raw, { newId, now });
    if (!n) return { ok: false, error: 'Invalid design.' };
    design = n;
  }
  const size = params.get('size');
  if (size && (SIZE_IDS as string[]).includes(size)) design = { ...design, sizeId: size as SizeId };
  return { ok: true, design: { ...design, image: null, logo: null, customFont: null } };
}

export function renderDesignPng(design: Design): { png: Uint8Array; svg: string; warnings: number } {
  const m = nodeMeasurer();
  const scene = buildScene(design, m);
  const svg = sceneToSvg(scene, { outlineWith: m, idPrefix: 'og' });
  const png = new Resvg(svg, { fitTo: { mode: 'original' }, font: { loadSystemFonts: false }, shapeRendering: 2, textRendering: 1 })
    .render()
    .asPng();
  return { png: new Uint8Array(png), svg, warnings: scene.warnings.filter((w) => w.severity === 'warning').length };
}

export function handleOg(url: URL): OgResult {
  if (url.search.length > MAX_QUERY_CHARS) return { ok: false, status: 400, error: 'Query string is too long.' };
  const r = designFromQuery(url.searchParams);
  if (!r.ok) return { ok: false, status: 400, error: r.error };
  const out = renderDesignPng(r.design);
  return { ok: true, png: out.png, design: r.design, warnings: out.warnings };
}
