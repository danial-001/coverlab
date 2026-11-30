import { create } from 'zustand';
import { SAMPLES } from '../data/samples';
import { EMPTY_CONTENT, type Design, type Field } from '../engine/design';
import type { Persistence } from './persistence';

export const MAX_HISTORY = 100;
export const COALESCE_MS = 800;
export const SAVE_DEBOUNCE_MS = 400;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

type EditorState = {
  ready: boolean;
  /** False when designs cannot be persisted (in-memory only). */
  storageOk: boolean;
  designs: Design[];
  current: Design | null;
  past: Design[];
  future: Design[];
  imageUrls: Record<string, string>;
  showGuides: boolean;
};

type EditorActions = {
  init(persistence: Persistence, storageOk: boolean): Promise<void>;
  update(recipe: (d: Design) => Design, coalesceKey?: string): void;
  setField(field: Field, value: string): void;
  set<K extends keyof Design>(key: K, value: Design[K]): void;
  undo(): void;
  redo(): void;
  open(id: string): Promise<void>;
  newDesign(sampleIndex?: number): Promise<void>;
  duplicate(id: string): Promise<void>;
  remove(id: string): Promise<void>;
  setImage(file: File): Promise<string | null>;
  clearImage(): void;
  getImageBlob(): Promise<Blob | null>;
  toggleGuides(): void;
};

export type EditorStore = EditorState & EditorActions;

let persistence: Persistence | null = null;
let lastKey: string | null = null;
let lastAt = 0;
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();

function scheduleSave(design: Design) {
  const p = persistence;
  if (!p) return;
  const t = saveTimers.get(design.id);
  if (t) clearTimeout(t);
  saveTimers.set(
    design.id,
    setTimeout(() => {
      saveTimers.delete(design.id);
      void p.saveDesign(design);
    }, SAVE_DEBOUNCE_MS),
  );
}

/** Writes any pending saves immediately (used before unload and in tests). */
export async function flushSaves(): Promise<void> {
  const designs = useEditor.getState().designs;
  const ids = [...saveTimers.keys()];
  for (const id of ids) {
    clearTimeout(saveTimers.get(id));
    saveTimers.delete(id);
    const d = designs.find((x) => x.id === id);
    if (d && persistence) await persistence.saveDesign(d);
  }
}

function fromSample(index: number, now: number): Design {
  const s = SAMPLES[index] ?? SAMPLES[0]!;
  return { ...structuredClone(s), id: crypto.randomUUID(), createdAt: now, updatedAt: now };
}

function blankDesign(now: number): Design {
  const base = fromSample(0, now);
  return {
    ...base,
    name: 'Untitled cover',
    content: { ...EMPTY_CONTENT, title: 'Your title goes here', author: base.content.author },
  };
}

export const useEditor = create<EditorStore>((set, get) => {
  async function loadImageUrl(design: Design | null) {
    if (!design?.image || !persistence) return;
    const { blobId } = design.image;
    if (get().imageUrls[blobId]) return;
    const blob = await persistence.getImage(blobId);
    if (blob) set((s) => ({ imageUrls: { ...s.imageUrls, [blobId]: URL.createObjectURL(blob) } }));
  }

  function replace(design: Design) {
    set((s) => ({ designs: s.designs.map((d) => (d.id === design.id ? design : d)) }));
  }

  return {
    ready: false,
    storageOk: true,
    designs: [],
    current: null,
    past: [],
    future: [],
    imageUrls: {},
    showGuides: false,

    async init(p, storageOk) {
      persistence = p;
      let designs = await p.loadDesigns();
      if (designs.length === 0) {
        const now = Date.now();
        // Newest first: the launch sample ends up on top.
        designs = SAMPLES.map((_, i) => fromSample(i, now - i));
        await Promise.all(designs.map((d) => p.saveDesign(d)));
      }
      designs.sort((a, b) => b.updatedAt - a.updatedAt);
      const current = designs[0] ?? null;
      set({ ready: true, storageOk, designs, current, past: [], future: [] });
      await loadImageUrl(current);
    },

    update(recipe, coalesceKey) {
      const { current, past } = get();
      if (!current) return;
      const next = { ...recipe(current), updatedAt: Date.now() };
      const now = Date.now();
      const coalesce = coalesceKey !== undefined && coalesceKey === lastKey && now - lastAt < COALESCE_MS;
      lastKey = coalesceKey ?? null;
      lastAt = now;
      set({
        current: next,
        past: coalesce ? past : [...past, current].slice(-MAX_HISTORY),
        future: [],
      });
      replace(next);
      scheduleSave(next);
    },

    setField(field, value) {
      get().update((d) => ({ ...d, content: { ...d.content, [field]: value } }), `content.${field}`);
    },

    set(key, value) {
      get().update((d) => ({ ...d, [key]: value }), key === 'typeScale' || key === 'name' || key === 'image' ? key : undefined);
    },

    undo() {
      const { past, current, future } = get();
      const prev = past[past.length - 1];
      if (!prev || !current) return;
      lastKey = null;
      set({ past: past.slice(0, -1), current: prev, future: [current, ...future] });
      replace(prev);
      scheduleSave(prev);
    },

    redo() {
      const { past, current, future } = get();
      const next = future[0];
      if (!next || !current) return;
      lastKey = null;
      set({ past: [...past, current], current: next, future: future.slice(1) });
      replace(next);
      scheduleSave(next);
    },

    async open(id) {
      const design = get().designs.find((d) => d.id === id);
      if (!design) return;
      lastKey = null;
      set({ current: design, past: [], future: [] });
      await loadImageUrl(design);
    },

    async newDesign(sampleIndex) {
      const now = Date.now();
      const design = sampleIndex === undefined ? blankDesign(now) : fromSample(sampleIndex, now);
      set((s) => ({ designs: [design, ...s.designs], current: design, past: [], future: [] }));
      lastKey = null;
      await persistence?.saveDesign(design);
    },

    async duplicate(id) {
      const src = get().designs.find((d) => d.id === id);
      if (!src) return;
      const now = Date.now();
      const copy: Design = { ...structuredClone(src), id: crypto.randomUUID(), name: `${src.name} (copy)`, createdAt: now, updatedAt: now };
      set((s) => ({ designs: [copy, ...s.designs], current: copy, past: [], future: [] }));
      lastKey = null;
      await persistence?.saveDesign(copy);
    },

    async remove(id) {
      const { designs, current } = get();
      const target = designs.find((d) => d.id === id);
      if (!target) return;
      const rest = designs.filter((d) => d.id !== id);
      const t = saveTimers.get(id);
      if (t) clearTimeout(t);
      saveTimers.delete(id);
      await persistence?.deleteDesign(id);
      // Delete the image only if no other design uses it (duplicates share blobs).
      if (target.image && !rest.some((d) => d.image?.blobId === target.image!.blobId)) {
        await persistence?.deleteImage(target.image.blobId);
      }
      if (rest.length === 0) {
        set({ designs: [] });
        await get().newDesign();
        return;
      }
      set({ designs: rest });
      if (current?.id === id) await get().open(rest[0]!.id);
    },

    async setImage(file) {
      if (!IMAGE_TYPES.includes(file.type)) return 'Use a PNG, JPEG, or WebP image.';
      if (file.size > MAX_IMAGE_BYTES) return 'That image is larger than 8 MB.';
      let width: number;
      let height: number;
      try {
        const bmp = await createImageBitmap(file);
        width = bmp.width;
        height = bmp.height;
        bmp.close();
      } catch {
        return 'That file could not be read as an image.';
      }
      const blobId = persistence ? await persistence.saveImage(file) : crypto.randomUUID();
      set((s) => ({ imageUrls: { ...s.imageUrls, [blobId]: URL.createObjectURL(file) } }));
      get().update((d) => ({ ...d, image: { blobId, width, height, focalX: 0.5, focalY: 0.5 } }));
      return null;
    },

    clearImage() {
      get().update((d) => ({ ...d, image: null }));
    },

    async getImageBlob() {
      const img = get().current?.image;
      if (!img) return null;
      const fromDb = await persistence?.getImage(img.blobId);
      if (fromDb) return fromDb;
      const url = get().imageUrls[img.blobId];
      return url ? await (await fetch(url)).blob() : null;
    },

    toggleGuides() {
      set((s) => ({ showGuides: !s.showGuides }));
    },
  };
});
