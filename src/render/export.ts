import type { Design } from '../engine/design';
import { buildScene } from '../engine/layouts';
import { SIZES } from '../engine/sizes';
import type { FontAssets } from './fonts';
import { sceneToSvg } from './svg';

export type ExportFormat = 'png' | 'svg';
export type ExportScale = 1 | 2;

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

export function exportFilename(design: Design, format: ExportFormat, scale: ExportScale): string {
  const size = SIZES[design.sizeId];
  const suffix = format === 'png' && scale === 2 ? '@2x' : '';
  return `coverlab-${slugify(design.name)}-${size.width}x${size.height}${suffix}.${format}`;
}

export function exportPixelSize(design: Design, format: ExportFormat, scale: ExportScale) {
  const size = SIZES[design.sizeId];
  const s = format === 'png' ? scale : 1;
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

/** The export SVG: same scene and serializer as the preview, with fonts and image embedded. */
export async function buildExportSvg(design: Design, fonts: FontAssets, imageBlob: Blob | null): Promise<string> {
  const scene = buildScene(design, fonts.measurer);
  const imageHref = imageBlob ? await blobToDataUrl(imageBlob) : null;
  return sceneToSvg(scene, { embeddedFonts: fonts.base64, imageHref, idPrefix: 'x' });
}

export async function svgToPng(svg: string, width: number, height: number, scale: ExportScale): Promise<Blob> {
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

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed'))), 'image/png'),
  );
}

export async function exportDesign(
  design: Design,
  fonts: FontAssets,
  imageBlob: Blob | null,
  format: ExportFormat,
  scale: ExportScale,
): Promise<{ blob: Blob; filename: string }> {
  const svg = await buildExportSvg(design, fonts, imageBlob);
  const filename = exportFilename(design, format, scale);
  if (format === 'svg') return { blob: new Blob([svg], { type: 'image/svg+xml' }), filename };
  const size = SIZES[design.sizeId];
  return { blob: await svgToPng(svg, size.width, size.height, scale), filename };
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
