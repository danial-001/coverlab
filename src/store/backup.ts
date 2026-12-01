// JSON backup and restore, and single-design bundles. A file holds designs, the
// pictures they use, custom fonts, and (for full backups) the brand kits.
//
// Restoring is two steps: parseBackup() validates everything and returns a
// summary without touching storage; applyBackup() then merges (adds copies) or
// replaces (moves current designs to the trash first, so nothing is erased).

import type { BrandKit, Design } from '../engine/design';
import { normalizeBrandKitStore, normalizeDesign, type BrandKitStore } from '../engine/schema';
import { arrayBufferToBase64, inspectFontFile, type FontFormat, type InspectedFont } from '../render/fonts';
import { svgProblem } from '../render/sanitize';
import { useEditor, visibleDesigns } from './editor';

export const BACKUP_APP = 'coverlab';
/** 1 = v1.1 (single brandKit); 2 = v1.2 (brandKits, bundles). Both are read. */
export const BACKUP_VERSION = 2;
export const MAX_BACKUP_BYTES = 60 * 1024 * 1024;
export const MAX_BACKUP_DESIGNS = 500;

export type Backup = {
  app: typeof BACKUP_APP;
  version: number;
  kind: 'backup' | 'bundle';
  exportedAt: string;
  designs: Design[];
  /** Data URLs by blob id. */
  images: Record<string, string>;
  fonts: { id: string; name: string; format: FontFormat; data: string }[];
  brandKits?: BrandKitStore;
};

async function blobToBase64(blob: Blob): Promise<string> {
  return arrayBufferToBase64(await blob.arrayBuffer());
}

/** A full backup, or (with designIds) a bundle of just those designs and their assets. */
export async function createBackup(designIds?: string[]): Promise<Blob> {
  const ed = useEditor.getState();
  const designs = designIds ? ed.designs.filter((d) => designIds.includes(d.id)) : ed.designs;
  const blobIds = new Set<string>();
  for (const d of designs) {
    if (d.image) blobIds.add(d.image.blobId);
    if (d.logo) blobIds.add(d.logo.blobId);
  }
  if (!designIds) for (const k of ed.kits.kits) if (k.logo) blobIds.add(k.logo.blobId);

  const images: Record<string, string> = {};
  for (const id of blobIds) {
    const blob = await ed.getBlob(id);
    if (blob) images[id] = `data:${blob.type || 'image/png'};base64,${await blobToBase64(blob)}`;
  }
  const fontIds = new Set(designs.map((d) => d.customFont?.id).filter(Boolean));
  if (!designIds) for (const k of ed.kits.kits) if (k.customFont) fontIds.add(k.customFont.id);
  const fonts: Backup['fonts'] = [];
  for (const f of ed.customFonts) {
    if (designIds && !fontIds.has(f.id)) continue;
    const buf = await ed.getFontBuffer(f.id);
    if (buf) fonts.push({ ...f, data: arrayBufferToBase64(buf) });
  }
  const backup: Backup = {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    kind: designIds ? 'bundle' : 'backup',
    exportedAt: new Date().toISOString(),
    designs,
    images,
    fonts,
    ...(designIds ? {} : { brandKits: ed.kits }),
  };
  return new Blob([JSON.stringify(backup)], { type: 'application/json' });
}

const IMAGE_DATA_RE = /^data:(image\/(?:png|jpeg|webp|svg\+xml));base64,([A-Za-z0-9+/=]+)$/;

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function dataUrlToBlob(url: string): Blob | null {
  const m = IMAGE_DATA_RE.exec(url);
  if (!m) return null;
  const blob = new Blob([base64ToBytes(m[2]!) as BlobPart], { type: m[1] });
  return blob;
}

export type ParsedBackup = {
  kind: 'backup' | 'bundle';
  version: number;
  exportedAt: string | null;
  designs: Design[];
  /** Designs that were not valid and will be skipped. */
  skipped: number;
  images: Map<string, Blob>;
  fonts: { oldId: string; font: InspectedFont }[];
  /** Assets that were invalid (unsafe SVG, bad data) and will be skipped. */
  rejectedAssets: number;
  kits: BrandKitStore | null;
};

/** Validates a backup or bundle file without writing anything. Returns a summary or a message. */
export async function parseBackup(file: File): Promise<ParsedBackup | string> {
  if (file.size > MAX_BACKUP_BYTES) return 'That file is larger than 60 MB.';
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    return 'That file is not valid JSON, so nothing was imported.';
  }
  const b = data as Partial<Backup> & { brandKit?: unknown };
  if (typeof data !== 'object' || data === null || b.app !== BACKUP_APP) return 'That file is not a CoverLab backup.';
  if (b.version !== 1 && b.version !== 2) {
    return typeof b.version === 'number' && b.version > BACKUP_VERSION
      ? 'That backup was made by a newer version of CoverLab. Reload the page to update, then try again.'
      : 'That backup version is not supported.';
  }
  const raws = Array.isArray(b.designs) ? b.designs : [];
  if (raws.length > MAX_BACKUP_DESIGNS) return `That backup has ${raws.length} designs; the limit is ${MAX_BACKUP_DESIGNS}.`;
  const now = Date.now();
  const designs: Design[] = [];
  let skipped = 0;
  for (const raw of raws) {
    const d = normalizeDesign(raw, { newId: () => crypto.randomUUID(), now });
    if (d) designs.push(d);
    else skipped++;
  }

  let rejectedAssets = 0;
  const images = new Map<string, Blob>();
  for (const [oldId, url] of Object.entries(b.images ?? {})) {
    const blob = typeof url === 'string' ? dataUrlToBlob(url) : null;
    if (!blob || (blob.type === 'image/svg+xml' && svgProblem(await blob.text()))) {
      rejectedAssets++;
      continue;
    }
    images.set(oldId, blob);
  }

  const fonts: ParsedBackup['fonts'] = [];
  for (const f of Array.isArray(b.fonts) ? b.fonts : []) {
    if (typeof f?.data !== 'string' || typeof f.id !== 'string') {
      rejectedAssets++;
      continue;
    }
    let bytes: Uint8Array;
    try {
      bytes = base64ToBytes(f.data);
    } catch {
      rejectedAssets++;
      continue;
    }
    const inspected = await inspectFontFile(new File([bytes as BlobPart], `${f.name ?? 'font'}.font`));
    if (typeof inspected === 'string') {
      rejectedAssets++;
      continue;
    }
    fonts.push({ oldId: f.id, font: { ...inspected, name: typeof f.name === 'string' ? f.name.slice(0, 60) : inspected.name } });
  }

  const kits = b.version === 1 ? normalizeBrandKitStore(undefined, b.brandKit) : b.brandKits ? normalizeBrandKitStore(b.brandKits, undefined) : null;
  return {
    kind: b.kind === 'bundle' ? 'bundle' : 'backup',
    version: b.version,
    exportedAt: typeof b.exportedAt === 'string' ? b.exportedAt : null,
    designs,
    skipped,
    images,
    fonts,
    rejectedAssets,
    kits: kits && kits.kits.length ? kits : null,
  };
}

export type RestoreMode = 'merge' | 'replace';
export type RestoreResult = { designs: number; fonts: number; skipped: number; kits: number; trashed: number };

/**
 * Writes a parsed backup. Merge adds every design as a new copy; replace first
 * moves the current designs to the trash (restorable). Kits are added by name,
 * never overwriting an existing kit.
 */
export async function applyBackup(
  parsed: ParsedBackup,
  mode: RestoreMode,
  registerFont: (id: string, buf: ArrayBuffer, format: FontFormat) => Promise<void>,
): Promise<RestoreResult> {
  const ed = useEditor.getState();

  // Pictures and fonts get new ids in this browser.
  const blobMap = new Map<string, string>();
  for (const [oldId, blob] of parsed.images) blobMap.set(oldId, await ed.storePicture(blob));
  const fontMap = new Map<string, string>();
  for (const { oldId, font } of parsed.fonts) {
    const info = await ed.addFont(font);
    await registerFont(info.id, font.buffer, font.format);
    fontMap.set(oldId, info.id);
  }

  let trashed = 0;
  if (mode === 'replace') {
    const ids = visibleDesigns(useEditor.getState().designs).map((d) => d.id);
    await useEditor.getState().trashMany(ids);
    trashed = ids.length;
  }

  const remap = (d: Design): Design => ({
    ...d,
    id: crypto.randomUUID(),
    deletedAt: null,
    image: d.image && blobMap.has(d.image.blobId) ? { ...d.image, blobId: blobMap.get(d.image.blobId)! } : null,
    logo: d.logo && blobMap.has(d.logo.blobId) ? { ...d.logo, blobId: blobMap.get(d.logo.blobId)! } : null,
    customFont: d.customFont ? { ...d.customFont, id: fontMap.get(d.customFont.id) ?? d.customFont.id } : null,
  });

  let count = 0;
  for (const d of [...parsed.designs].reverse()) {
    if (d.deletedAt !== null) continue; // trashed designs in the file stay out
    await useEditor.getState().addDesign(remap(d));
    count++;
  }

  let kits = 0;
  if (parsed.kits) {
    const existing = useEditor.getState().kits;
    const names = new Set(existing.kits.map((k) => k.name));
    const added: BrandKit[] = [];
    for (const k of parsed.kits.kits) {
      if (names.has(k.name)) continue;
      added.push({
        ...k,
        id: crypto.randomUUID().slice(0, 12),
        logo: k.logo && blobMap.has(k.logo.blobId) ? { ...k.logo, blobId: blobMap.get(k.logo.blobId)! } : null,
        customFont: k.customFont ? { ...k.customFont, id: fontMap.get(k.customFont.id) ?? k.customFont.id } : null,
      });
    }
    if (added.length) {
      const store = { kits: [...existing.kits, ...added].slice(0, 12), defaultId: existing.defaultId };
      useEditor.setState({ kits: store });
      await useEditor.getState().updateKit(store.kits[0]!.id, {}); // persists the store
      kits = added.length;
    }
  }
  const skipped = parsed.skipped + parsed.designs.filter((d) => d.deletedAt !== null).length;
  if (count === 0 && visibleDesigns(useEditor.getState().designs).length === 0) await useEditor.getState().newDesign();
  return { designs: count, fonts: fontMap.size, skipped, kits, trashed };
}
