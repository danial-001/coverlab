import { zipSync } from 'fflate';
import type { Design } from '../engine/design';
import { buildScene } from '../engine/layouts';
import { SIZE_IDS, SIZES, type SizeId } from '../engine/sizes';
import type { FontAssets } from './fonts';
import { buildPdf, type PdfPage } from './pdf';
import { sceneToSvg } from './svg';

export type ExportFormat = 'png' | 'jpeg' | 'webp' | 'svg';
export const EXPORT_FORMATS: ExportFormat[] = ['png', 'jpeg', 'webp', 'svg'];
export type ExportScale = 1 | 2;
/** Optional size limit for JPEG/WebP, in bytes. */
export type SizeTarget = null | 200_000 | 500_000 | 1_000_000;

export type ExportOptions = { format: ExportFormat; scale: ExportScale; maxBytes: SizeTarget };

/** Everything an export needs besides the design. */
export type ExportAssets = { fonts: FontAssets; imageBlob: Blob | null; logoBlob: Blob | null };

export type ExportResult = { blob: Blob; filename: string; note?: string };

const MIME: Record<Exclude<ExportFormat, 'svg'>, string> = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' };
const EXT: Record<ExportFormat, string> = { png: 'png', jpeg: 'jpg', webp: 'webp', svg: 'svg' };

export function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^\w\s-]/g, '')
      .trim()
      .replace(/[\s_-]+/g, '-')
      .slice(0, 48) || 'design'
  );
}

export function exportFilename(design: Design, format: ExportFormat, scale: ExportScale, sizeId: SizeId = design.sizeId): string {
  const size = SIZES[sizeId];
  const suffix = format !== 'svg' && scale === 2 ? '@2x' : '';
  return `coverlab-${slugify(design.name)}-${size.width}x${size.height}${suffix}.${EXT[format]}`;
}

export function exportPixelSize(design: Design, format: ExportFormat, scale: ExportScale, sizeId: SizeId = design.sizeId) {
  const size = SIZES[sizeId];
  const s = format === 'svg' ? 1 : scale;
  return { width: size.width * s, height: size.height * s };
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** The export SVG: same scene and serializer as the preview, with fonts and pictures embedded. */
export async function buildExportSvg(design: Design, assets: ExportAssets): Promise<string> {
  const scene = buildScene(design, assets.fonts.measurer);
  const [imageHref, logoHref] = await Promise.all([
    assets.imageBlob ? blobToDataUrl(assets.imageBlob) : null,
    assets.logoBlob ? blobToDataUrl(assets.logoBlob) : null,
  ]);
  return sceneToSvg(scene, { embedFonts: assets.fonts.embed, imageHref, logoHref, idPrefix: 'x' });
}

export async function svgToCanvas(svg: string, width: number, height: number, scale: ExportScale): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.width = width;
  img.height = height;
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  // Safari can paint an SVG image before its embedded fonts are ready on the
  // first draw; a second draw on the next frame picks them up.
  await new Promise((r) => requestAnimationFrame(r));
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function encode(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image encoding failed'))), mime, quality),
  );
}

export class UnsupportedFormatError extends Error {}

/**
 * Finds the highest quality whose output fits `maxBytes` (binary search over
 * 0.35–0.95). If even the lowest quality is too large, returns that smallest
 * result with `fits: false`.
 */
export async function searchQuality(
  encodeAt: (quality: number) => Promise<Blob>,
  maxBytes: number,
  steps = 7,
): Promise<{ blob: Blob; quality: number; fits: boolean }> {
  const top = await encodeAt(0.95);
  if (top.size <= maxBytes) return { blob: top, quality: 0.95, fits: true };
  let lo = 0.35;
  let hi = 0.95;
  const floor = await encodeAt(lo);
  if (floor.size > maxBytes) return { blob: floor, quality: lo, fits: false };
  let best = { blob: floor, quality: lo };
  for (let i = 0; i < steps; i++) {
    const mid = (lo + hi) / 2;
    const b = await encodeAt(mid);
    if (b.size <= maxBytes) {
      best = { blob: b, quality: mid };
      lo = mid;
    } else hi = mid;
  }
  return { ...best, fits: true };
}

export function formatBytes(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1000))} KB`;
}

async function rasterize(svg: string, design: Design, sizeId: SizeId, opts: ExportOptions): Promise<{ blob: Blob; note?: string }> {
  const size = SIZES[sizeId];
  const canvas = await svgToCanvas(svg, size.width, size.height, opts.scale);
  if (opts.format === 'svg') throw new Error('unreachable');
  const mime = MIME[opts.format];
  if (opts.format === 'png' || opts.maxBytes === null) {
    const blob = await encode(canvas, mime, opts.format === 'png' ? undefined : 0.92);
    if (blob.type !== mime) throw new UnsupportedFormatError(`This browser cannot encode ${opts.format.toUpperCase()} images.`);
    return { blob };
  }
  const r = await searchQuality((q) => encode(canvas, mime, q), opts.maxBytes);
  if (r.blob.type !== mime) throw new UnsupportedFormatError(`This browser cannot encode ${opts.format.toUpperCase()} images.`);
  const pct = Math.round(r.quality * 100);
  return {
    blob: r.blob,
    note: r.fits
      ? `${formatBytes(r.blob.size)} at quality ${pct}% (limit ${formatBytes(opts.maxBytes)}).`
      : `Could not get under ${formatBytes(opts.maxBytes)} for ${design.name || 'this design'}; smallest was ${formatBytes(r.blob.size)}. Try 1× or a simpler background.`,
  };
}

export async function exportDesign(design: Design, assets: ExportAssets, opts: ExportOptions): Promise<ExportResult> {
  const svg = await buildExportSvg(design, assets);
  const filename = exportFilename(design, opts.format, opts.scale);
  if (opts.format === 'svg') return { blob: new Blob([svg], { type: 'image/svg+xml' }), filename };
  const r = await rasterize(svg, design, design.sizeId, opts);
  return { blob: r.blob, filename, note: r.note };
}

/** All four sizes of one design in a ZIP (PNGs are already compressed, so files are stored). */
/** Progress and cancellation for multi-file exports. */
export type ExportControl = { onProgress?(done: number, total: number): void; signal?: AbortSignal };

export class ExportCancelled extends Error {
  constructor() {
    super('Export cancelled');
  }
}

function checkCancelled(signal?: AbortSignal) {
  if (signal?.aborted) throw new ExportCancelled();
}

export async function exportAllSizes(design: Design, assets: ExportAssets, opts: ExportOptions, control: ExportControl = {}): Promise<ExportResult> {
  const files: Record<string, Uint8Array> = {};
  const notes: string[] = [];
  for (const [i, sizeId] of SIZE_IDS.entries()) {
    checkCancelled(control.signal);
    control.onProgress?.(i, SIZE_IDS.length);
    const d = { ...design, sizeId };
    const svg = await buildExportSvg(d, assets);
    let blob: Blob;
    if (opts.format === 'svg') blob = new Blob([svg], { type: 'image/svg+xml' });
    else {
      const r = await rasterize(svg, d, sizeId, opts);
      blob = r.blob;
      if (r.note && r.note.startsWith('Could not')) notes.push(`${SIZES[sizeId].ratioLabel}: ${r.note}`);
    }
    files[exportFilename(d, opts.format, opts.scale)] = new Uint8Array(await blob.arrayBuffer());
  }
  const zip = zipSync(files, { level: opts.format === 'svg' ? 6 : 0 });
  return {
    blob: new Blob([zip as BlobPart], { type: 'application/zip' }),
    filename: `coverlab-${slugify(design.name)}-all-sizes.zip`,
    note: notes.join(' ') || undefined,
  };
}

export type CarouselSize = Extract<SizeId, 'square' | 'portrait'>;

/** Several designs, rendered at one size, as one PDF (one page per design). */
export async function exportCarousel(
  slides: { design: Design; assets: ExportAssets }[],
  sizeId: CarouselSize,
  name: string,
  control: ExportControl = {},
): Promise<ExportResult> {
  const size = SIZES[sizeId];
  const pages: PdfPage[] = [];
  for (const [i, { design, assets }] of slides.entries()) {
    checkCancelled(control.signal);
    control.onProgress?.(i, slides.length);
    const d = { ...design, sizeId };
    const svg = await buildExportSvg(d, assets);
    // 2× keeps text crisp when LinkedIn shows the page full screen.
    const canvas = await svgToCanvas(svg, size.width, size.height, 2);
    const jpeg = await encode(canvas, 'image/jpeg', 0.9);
    pages.push({
      jpeg: new Uint8Array(await jpeg.arrayBuffer()),
      pixelWidth: canvas.width,
      pixelHeight: canvas.height,
      pageWidth: size.width * 0.75,
      pageHeight: size.height * 0.75,
    });
  }
  const pdf = buildPdf(pages, name);
  return {
    blob: new Blob([pdf as BlobPart], { type: 'application/pdf' }),
    filename: `coverlab-${slugify(name)}-carousel-${size.width}x${size.height}.pdf`,
  };
}

export function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
