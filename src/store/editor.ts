import { create } from 'zustand';
import { SAMPLES } from '../data/samples';
import { EMPTY_CONTENT, type BrandKit, type Design, type DesignLogo, type Field } from '../engine/design';
import { applyBrandKit, DEFAULT_BRAND_KIT, normalizeBrandKit, normalizeDesign } from '../engine/schema';
import type { FontFormat, InspectedFont } from '../render/fonts';
import type { Persistence } from './persistence';

export const MAX_HISTORY = 100;
export const COALESCE_MS = 800;
export const SAVE_DEBOUNCE_MS = 400;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const LOGO_TYPES = [...IMAGE_TYPES, 'image/svg+xml'];

export type CustomFontInfo = { id: string; name: string; format: FontFormat };

type EditorState = {
  ready: boolean;
  /** False when designs cannot be persisted (in-memory only). */
  storageOk: boolean;
  designs: Design[];
  current: Design | null;
  past: Design[];
  future: Design[];
  /** Object URLs for stored pictures (design images and logos), by blob id. */
  imageUrls: Record<string, string>;
  showGuides: boolean;
  brandKit: BrandKit;
  customFonts: CustomFontInfo[];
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
  addDesign(design: Design): Promise<void>;
  duplicate(id: string): Promise<void>;
  remove(id: string): Promise<void>;
  setImage(file: File): Promise<string | null>;
  clearImage(): void;
  setLogo(file: File): Promise<string | null>;
  clearLogo(): void;
  getBlob(blobId: string | undefined): Promise<Blob | null>;
  /** Saves a picture and returns its blob id. */
  storePicture(blob: Blob): Promise<string>;
  getImageBlob(design?: Design | null): Promise<Blob | null>;
  getLogoBlob(design?: Design | null): Promise<Blob | null>;
  toggleGuides(): void;
  setBrandKit(patch: Partial<BrandKit>): Promise<void>;
  setBrandKitLogo(file: File): Promise<string | null>;
  applyBrandKitToCurrent(): void;
  addFont(font: InspectedFont): Promise<CustomFontInfo>;
  removeFont(id: string): Promise<void>;
  getFontBuffer(id: string): Promise<ArrayBuffer | null>;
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

async function readImage(file: File, types: string[], maxBytes: number): Promise<{ width: number; height: number } | string> {
  if (!types.includes(file.type)) return types.includes('image/svg+xml') ? 'Use a PNG, JPEG, WebP, or SVG image.' : 'Use a PNG, JPEG, or WebP image.';
  if (file.size > maxBytes) return `That image is larger than ${Math.round(maxBytes / 1024 / 1024)} MB.`;
  try {
    if (file.type === 'image/svg+xml') {
      // createImageBitmap does not accept SVG everywhere; decode through an <img>.
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        if (!img.naturalWidth || !img.naturalHeight) return 'That SVG has no size. Add width and height to it.';
        return { width: img.naturalWidth, height: img.naturalHeight };
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    const bmp = await createImageBitmap(file);
    const size = { width: bmp.width, height: bmp.height };
    bmp.close();
    return size;
  } catch {
    return 'That file could not be read as an image.';
  }
}

export const useEditor = create<EditorStore>((set, get) => {
  async function loadUrl(blobId: string | undefined) {
    if (!blobId || !persistence || get().imageUrls[blobId]) return;
    const blob = await persistence.getImage(blobId);
    if (blob) set((s) => ({ imageUrls: { ...s.imageUrls, [blobId]: URL.createObjectURL(blob) } }));
  }
  async function loadPictures(design: Design | null) {
    await Promise.all([loadUrl(design?.image?.blobId), loadUrl(design?.logo?.blobId)]);
  }

  function replace(design: Design) {
    set((s) => ({ designs: s.designs.map((d) => (d.id === design.id ? design : d)) }));
  }

  async function storeLogo(file: File): Promise<DesignLogo | string> {
    const r = await readImage(file, LOGO_TYPES, MAX_LOGO_BYTES);
    if (typeof r === 'string') return r;
    const blobId = persistence ? await persistence.saveImage(file) : crypto.randomUUID();
    set((s) => ({ imageUrls: { ...s.imageUrls, [blobId]: URL.createObjectURL(file) } }));
    return { blobId, ...r };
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
    brandKit: { ...DEFAULT_BRAND_KIT },
    customFonts: [],

    async init(p, storageOk) {
      persistence = p;
      const now = Date.now();
      const raw = await p.loadDesigns();
      // Older versions saved fewer fields; normalizing fills them in.
      let designs = raw
        .map((r) => normalizeDesign(r, { newId: () => crypto.randomUUID(), now }))
        .filter((d): d is Design => d !== null);
      if (designs.length === 0) {
        // Newest first: the launch sample ends up on top.
        designs = SAMPLES.map((_, i) => fromSample(i, now - i));
        await Promise.all(designs.map((d) => p.saveDesign(d)));
      }
      designs.sort((a, b) => b.updatedAt - a.updatedAt);
      const brandKit = normalizeBrandKit(await p.getSetting('brandKit'));
      const customFonts = (await p.loadFonts()).map(({ id, name, format }) => ({ id, name, format }));
      const current = designs[0] ?? null;
      set({ ready: true, storageOk, designs, current, past: [], future: [], brandKit, customFonts });
      await Promise.all([loadPictures(current), loadUrl(brandKit.logo?.blobId)]);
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
      await loadPictures(design);
    },

    async newDesign(sampleIndex) {
      const now = Date.now();
      let design = sampleIndex === undefined ? blankDesign(now) : fromSample(sampleIndex, now);
      const kit = get().brandKit;
      if (kit.applyToNew) design = applyBrandKit(design, kit);
      await get().addDesign(design);
    },

    async addDesign(design) {
      set((s) => ({ designs: [design, ...s.designs], current: design, past: [], future: [] }));
      lastKey = null;
      await persistence?.saveDesign(design);
      await loadPictures(design);
    },

    async duplicate(id) {
      const src = get().designs.find((d) => d.id === id);
      if (!src) return;
      const now = Date.now();
      const copy: Design = { ...structuredClone(src), id: crypto.randomUUID(), name: `${src.name} (copy)`, createdAt: now, updatedAt: now };
      await get().addDesign(copy);
    },

    async remove(id) {
      const { designs, current, brandKit } = get();
      const target = designs.find((d) => d.id === id);
      if (!target) return;
      const rest = designs.filter((d) => d.id !== id);
      const t = saveTimers.get(id);
      if (t) clearTimeout(t);
      saveTimers.delete(id);
      await persistence?.deleteDesign(id);
      // Delete pictures only if nothing else uses them (duplicates and the brand kit share blobs).
      const inUse = (blobId: string) =>
        rest.some((d) => d.image?.blobId === blobId || d.logo?.blobId === blobId) || brandKit.logo?.blobId === blobId;
      for (const blobId of [target.image?.blobId, target.logo?.blobId]) {
        if (blobId && !inUse(blobId)) await persistence?.deleteImage(blobId);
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
      const r = await readImage(file, IMAGE_TYPES, MAX_IMAGE_BYTES);
      if (typeof r === 'string') return r;
      const blobId = persistence ? await persistence.saveImage(file) : crypto.randomUUID();
      set((s) => ({ imageUrls: { ...s.imageUrls, [blobId]: URL.createObjectURL(file) } }));
      get().update((d) => ({ ...d, image: { blobId, ...r, focalX: 0.5, focalY: 0.5 } }));
      return null;
    },

    clearImage() {
      get().update((d) => ({ ...d, image: null }));
    },

    async setLogo(file) {
      const logo = await storeLogo(file);
      if (typeof logo === 'string') return logo;
      get().update((d) => ({ ...d, logo }));
      return null;
    },

    clearLogo() {
      get().update((d) => ({ ...d, logo: null }));
    },

    async getBlob(blobId) {
      if (!blobId) return null;
      const fromDb = await persistence?.getImage(blobId);
      if (fromDb) return fromDb;
      const url = get().imageUrls[blobId];
      return url ? await (await fetch(url)).blob() : null;
    },

    async storePicture(blob) {
      const blobId = persistence ? await persistence.saveImage(blob) : crypto.randomUUID();
      set((s) => ({ imageUrls: { ...s.imageUrls, [blobId]: URL.createObjectURL(blob) } }));
      return blobId;
    },

    getImageBlob(design) {
      return get().getBlob((design === undefined ? get().current : design)?.image?.blobId);
    },

    getLogoBlob(design) {
      return get().getBlob((design === undefined ? get().current : design)?.logo?.blobId);
    },

    toggleGuides() {
      set((s) => ({ showGuides: !s.showGuides }));
    },

    async setBrandKit(patch) {
      const brandKit = { ...get().brandKit, ...patch };
      set({ brandKit });
      await persistence?.setSetting('brandKit', brandKit);
    },

    async setBrandKitLogo(file) {
      const logo = await storeLogo(file);
      if (typeof logo === 'string') return logo;
      await get().setBrandKit({ logo });
      return null;
    },

    applyBrandKitToCurrent() {
      const kit = get().brandKit;
      get().update((d) => applyBrandKit(d, kit));
    },

    async addFont(font) {
      const info: CustomFontInfo = { id: crypto.randomUUID(), name: font.name, format: font.format };
      await persistence?.saveFont({ ...info, blob: new Blob([font.buffer]) });
      set((s) => ({ customFonts: [...s.customFonts, info] }));
      return info;
    },

    async removeFont(id) {
      await persistence?.deleteFont(id);
      set((s) => ({ customFonts: s.customFonts.filter((f) => f.id !== id) }));
      if (get().brandKit.customFont?.id === id) await get().setBrandKit({ customFont: null });
    },

    async getFontBuffer(id) {
      const rec = (await persistence?.loadFonts())?.find((f) => f.id === id);
      return rec ? await rec.blob.arrayBuffer() : null;
    },
  };
});
