// JSON backup and restore: every design, the pictures they use, custom fonts,
// and the brand kit, in one file. Restoring never overwrites: designs come back
// as new copies, so importing the same file twice is harmless.

import type { BrandKit, Design } from '../engine/design';
import { normalizeBrandKit, normalizeDesign } from '../engine/schema';
import { arrayBufferToBase64, inspectFontFile, type FontFormat } from '../render/fonts';
import { useEditor } from './editor';

export const BACKUP_APP = 'coverlab';
export const BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 60 * 1024 * 1024;

export type Backup = {
  app: typeof BACKUP_APP;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  designs: Design[];
  /** Data URLs by blob id. */
  images: Record<string, string>;
  fonts: { id: string; name: string; format: FontFormat; data: string }[];
  brandKit: BrandKit;
};

async function blobToBase64(blob: Blob): Promise<string> {
  return arrayBufferToBase64(await blob.arrayBuffer());
}

export async function createBackup(): Promise<Blob> {
  const ed = useEditor.getState();
  const blobIds = new Set<string>();
  for (const d of ed.designs) {
    if (d.image) blobIds.add(d.image.blobId);
    if (d.logo) blobIds.add(d.logo.blobId);
  }
  if (ed.brandKit.logo) blobIds.add(ed.brandKit.logo.blobId);

  const images: Record<string, string> = {};
  for (const id of blobIds) {
    const blob = await ed.getBlob(id);
    if (blob) images[id] = `data:${blob.type || 'image/png'};base64,${await blobToBase64(blob)}`;
  }
  const fonts: Backup['fonts'] = [];
  for (const f of ed.customFonts) {
    const buf = await ed.getFontBuffer(f.id);
    if (buf) fonts.push({ ...f, data: arrayBufferToBase64(buf) });
  }
  const backup: Backup = {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    designs: ed.designs,
    images,
    fonts,
    brandKit: ed.brandKit,
  };
  return new Blob([JSON.stringify(backup)], { type: 'application/json' });
}

const IMAGE_DATA_RE = /^data:(image\/(?:png|jpeg|webp|svg\+xml));base64,([A-Za-z0-9+/=]+)$/;

function dataUrlToBlob(url: string): Blob | null {
  const m = IMAGE_DATA_RE.exec(url);
  if (!m) return null;
  const bin = atob(m[2]!);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: m[1] });
}

export type RestoreResult = { designs: number; fonts: number; skipped: number; brandKitRestored: boolean };

/**
 * Restores a backup file. Returns a summary, or a message when the file is not
 * a CoverLab backup. `registerFont` makes restored fonts usable immediately.
 */
export async function restoreBackup(
  file: File,
  registerFont: (id: string, buf: ArrayBuffer, format: FontFormat) => Promise<void>,
): Promise<RestoreResult | string> {
  if (file.size > MAX_BACKUP_BYTES) return 'That file is larger than 60 MB.';
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    return 'That file is not valid JSON.';
  }
  const b = data as Partial<Backup>;
  if (typeof data !== 'object' || data === null || b.app !== BACKUP_APP || b.version !== BACKUP_VERSION) {
    return 'That file is not a CoverLab backup.';
  }
  const ed = useEditor.getState();
  const now = Date.now();

  // Pictures get new ids in this browser.
  const blobMap = new Map<string, string>();
  for (const [oldId, url] of Object.entries(b.images ?? {})) {
    const blob = typeof url === 'string' ? dataUrlToBlob(url) : null;
    if (!blob) continue;
    blobMap.set(oldId, await ed.storePicture(blob));
  }

  // Fonts are re-validated like an upload.
  const fontMap = new Map<string, string>();
  let fonts = 0;
  for (const f of Array.isArray(b.fonts) ? b.fonts : []) {
    if (typeof f?.data !== 'string' || typeof f.id !== 'string') continue;
    let bytes: Uint8Array;
    try {
      const bin = atob(f.data);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } catch {
      continue;
    }
    const inspected = await inspectFontFile(new File([bytes as BlobPart], `${f.name ?? 'font'}.font`));
    if (typeof inspected === 'string') continue;
    const info = await ed.addFont({ ...inspected, name: typeof f.name === 'string' ? f.name.slice(0, 60) : inspected.name });
    await registerFont(info.id, inspected.buffer, inspected.format);
    fontMap.set(f.id, info.id);
    fonts++;
  }

  const remap = (d: Design): Design => ({
    ...d,
    image: d.image && blobMap.has(d.image.blobId) ? { ...d.image, blobId: blobMap.get(d.image.blobId)! } : null,
    logo: d.logo && blobMap.has(d.logo.blobId) ? { ...d.logo, blobId: blobMap.get(d.logo.blobId)! } : null,
    customFont: d.customFont ? { ...d.customFont, id: fontMap.get(d.customFont.id) ?? d.customFont.id } : null,
  });

  let count = 0;
  let skipped = 0;
  const raws = Array.isArray(b.designs) ? b.designs : [];
  for (const raw of [...raws].reverse()) {
    const d = normalizeDesign(raw, { newId: () => crypto.randomUUID(), now });
    if (!d) {
      skipped++;
      continue;
    }
    await ed.addDesign(remap({ ...d, id: crypto.randomUUID() }));
    count++;
  }

  // The brand kit is only restored into a browser that has not set one up yet.
  let brandKitRestored = false;
  const current = useEditor.getState().brandKit;
  const untouched = !current.author && !current.logo && !current.customFont;
  if (b.brandKit && untouched) {
    const kit = normalizeBrandKit(b.brandKit);
    const logo = kit.logo && blobMap.has(kit.logo.blobId) ? { ...kit.logo, blobId: blobMap.get(kit.logo.blobId)! } : null;
    const customFont = kit.customFont ? { ...kit.customFont, id: fontMap.get(kit.customFont.id) ?? kit.customFont.id } : null;
    await ed.setBrandKit({ ...kit, logo, customFont });
    brandKitRestored = true;
  }
  return { designs: count, fonts, skipped, brandKitRestored };
}
