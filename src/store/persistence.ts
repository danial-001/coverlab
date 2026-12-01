import { openDB, type DBSchema } from 'idb';
import type { Design } from '../engine/design';
import type { FontFormat } from '../render/fonts';

export type FontRecord = { id: string; name: string; format: FontFormat; blob: Blob };

export interface Persistence {
  /** Raw records: callers normalize them (older versions saved fewer fields). */
  loadDesigns(): Promise<unknown[]>;
  saveDesign(design: Design): Promise<void>;
  deleteDesign(id: string): Promise<void>;
  saveImage(blob: Blob): Promise<string>;
  getImage(id: string): Promise<Blob | undefined>;
  deleteImage(id: string): Promise<void>;
  saveFont(font: FontRecord): Promise<void>;
  loadFonts(): Promise<FontRecord[]>;
  deleteFont(id: string): Promise<void>;
  getSetting(key: string): Promise<unknown>;
  setSetting(key: string, value: unknown): Promise<void>;
}

/**
 * Binary data is stored as bytes, not Blobs: some WebKit builds cannot put a
 * Blob into IndexedDB. Images saved by v1 as Blobs are still read.
 */
type StoredBytes = { type: string; bytes: ArrayBuffer };
type StoredFont = Omit<FontRecord, 'blob'> & StoredBytes;

async function toStored(blob: Blob): Promise<StoredBytes> {
  return { type: blob.type, bytes: await blob.arrayBuffer() };
}

function fromStored(v: Blob | StoredBytes | undefined): Blob | undefined {
  if (!v) return undefined;
  return v instanceof Blob ? v : new Blob([v.bytes], { type: v.type });
}

interface CoverLabDB extends DBSchema {
  designs: { key: string; value: Design };
  images: { key: string; value: Blob | StoredBytes };
  fonts: { key: string; value: StoredFont };
  settings: { key: string; value: unknown };
}

/** IndexedDB-backed storage; resolves to null when IndexedDB is unavailable (e.g. some private modes). */
export async function openPersistence(): Promise<Persistence | null> {
  try {
    if (typeof indexedDB === 'undefined') return null;
    const db = await openDB<CoverLabDB>('coverlab', 2, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          db.createObjectStore('designs', { keyPath: 'id' });
          db.createObjectStore('images');
        }
        if (oldVersion < 2) {
          db.createObjectStore('fonts', { keyPath: 'id' });
          db.createObjectStore('settings');
        }
      },
    });
    return {
      loadDesigns: () => db.getAll('designs'),
      saveDesign: async (d) => {
        await db.put('designs', d);
      },
      deleteDesign: (id) => db.delete('designs', id),
      saveImage: async (blob) => {
        const id = crypto.randomUUID();
        await db.put('images', await toStored(blob), id);
        return id;
      },
      getImage: async (id) => fromStored(await db.get('images', id)),
      deleteImage: (id) => db.delete('images', id),
      saveFont: async ({ blob, ...rest }) => {
        await db.put('fonts', { ...rest, ...(await toStored(blob)) });
      },
      loadFonts: async () =>
        (await db.getAll('fonts')).map(({ type, bytes, ...rest }) => ({ ...rest, blob: new Blob([bytes], { type }) })),
      deleteFont: (id) => db.delete('fonts', id),
      getSetting: (key) => db.get('settings', key),
      setSetting: async (key, value) => {
        await db.put('settings', value, key);
      },
    };
  } catch {
    return null;
  }
}

/** In-memory storage: used when IndexedDB is unavailable, and in tests. */
export function memoryPersistence(): Persistence {
  const designs = new Map<string, Design>();
  const images = new Map<string, Blob>();
  const fonts = new Map<string, FontRecord>();
  const settings = new Map<string, unknown>();
  return {
    loadDesigns: async () => [...designs.values()].map((d) => structuredClone(d)),
    saveDesign: async (d) => void designs.set(d.id, structuredClone(d)),
    deleteDesign: async (id) => void designs.delete(id),
    saveImage: async (blob) => {
      const id = crypto.randomUUID();
      images.set(id, blob);
      return id;
    },
    getImage: async (id) => images.get(id),
    deleteImage: async (id) => void images.delete(id),
    saveFont: async (f) => void fonts.set(f.id, f),
    loadFonts: async () => [...fonts.values()],
    deleteFont: async (id) => void fonts.delete(id),
    getSetting: async (key) => structuredClone(settings.get(key)),
    setSetting: async (key, value) => void settings.set(key, structuredClone(value)),
  };
}
