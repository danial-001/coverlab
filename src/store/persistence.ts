import { openDB, type DBSchema } from 'idb';
import type { Design } from '../engine/design';

export interface Persistence {
  loadDesigns(): Promise<Design[]>;
  saveDesign(design: Design): Promise<void>;
  deleteDesign(id: string): Promise<void>;
  saveImage(blob: Blob): Promise<string>;
  getImage(id: string): Promise<Blob | undefined>;
  deleteImage(id: string): Promise<void>;
}

interface CoverLabDB extends DBSchema {
  designs: { key: string; value: Design };
  images: { key: string; value: Blob };
}

/** IndexedDB-backed storage; resolves to null when IndexedDB is unavailable (e.g. some private modes). */
export async function openPersistence(): Promise<Persistence | null> {
  try {
    if (typeof indexedDB === 'undefined') return null;
    const db = await openDB<CoverLabDB>('coverlab', 1, {
      upgrade(db) {
        db.createObjectStore('designs', { keyPath: 'id' });
        db.createObjectStore('images');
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
        await db.put('images', blob, id);
        return id;
      },
      getImage: (id) => db.get('images', id),
      deleteImage: (id) => db.delete('images', id),
    };
  } catch {
    return null;
  }
}

/** In-memory storage: used when IndexedDB is unavailable, and in tests. */
export function memoryPersistence(): Persistence {
  const designs = new Map<string, Design>();
  const images = new Map<string, Blob>();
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
  };
}
