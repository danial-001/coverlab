import { create } from 'zustand';
import { PRESETS, applyPresetLook } from '../data/presets';
import { SAMPLES } from '../data/samples';
import {
  EMPTY_CONTENT,
  type BrandKit,
  type Composition,
  type Design,
  type DesignLogo,
  type Field,
  type SizeOverride,
} from '../engine/design';
import { applyBrandKit, defaultBrandKit, MAX_KITS, normalizeAccent, normalizeBrandKitStore, normalizeDesign, type BrandKitStore } from '../engine/schema';
import type { SizeId } from '../engine/sizes';
import type { FontFormat, InspectedFont } from '../render/fonts';
import { checkPicture } from '../render/sanitize';
import type { Persistence } from './persistence';

export const MAX_HISTORY = 100;
export const COALESCE_MS = 800;
export const SAVE_DEBOUNCE_MS = 400;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_LOGO_BYTES = 2 * 1024 * 1024;
export const MAX_RECENT_COLORS = 8;
/** Designs in the trash are kept until emptied (no automatic expiry). */

export type CustomFontInfo = { id: string; name: string; format: FontFormat };

/** Persistence status shown in the toolbar; "saved" only after IndexedDB confirms the write. */
export type SaveState = { status: 'saved' | 'saving' | 'error'; message?: string };

type EditorState = {
  ready: boolean;
  /** False when designs cannot be persisted (in-memory only). */
  storageOk: boolean;
  /** Every design, including those in the trash (deletedAt set). */
  designs: Design[];
  current: Design | null;
  past: Design[];
  future: Design[];
  /** Object URLs for stored pictures (design images and logos), by blob id. */
  imageUrls: Record<string, string>;
  showGuides: boolean;
  kits: BrandKitStore;
  recentColors: string[];
  customFonts: CustomFontInfo[];
  saveState: SaveState;
};

type EditorActions = {
  init(persistence: Persistence, storageOk: boolean): Promise<void>;
  update(recipe: (d: Design) => Design, coalesceKey?: string): void;
  setField(field: Field, value: string): void;
  set<K extends keyof Design>(key: K, value: Design[K]): void;
  setComposition(patch: Partial<Composition>, coalesceKey?: string): void;
  /** Sets (or with null, resets) per-size override values for one size. */
  setOverride(sizeId: SizeId, patch: { [K in keyof SizeOverride]?: SizeOverride[K] | null }, coalesceKey?: string): void;
  resetOverrides(sizeId: SizeId): void;
  undo(): void;
  redo(): void;
  open(id: string): Promise<void>;
  newDesign(sampleIndex?: number): Promise<void>;
  newFromPreset(presetId: string): Promise<void>;
  applyPreset(presetId: string): void;
  addDesign(design: Design): Promise<void>;
  rename(id: string, name: string): void;
  duplicate(id: string): Promise<void>;
  moveToCollection(id: string, collection: string | null): void;
  /** Moves a design to the trash (recoverable). */
  remove(id: string): Promise<void>;
  /** Moves several designs to the trash without opening or creating another (used by restore). */
  trashMany(ids: string[]): Promise<void>;
  restore(id: string): Promise<void>;
  deleteForever(id: string): Promise<void>;
  emptyTrash(): Promise<void>;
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
  addKit(name: string, fromCurrent?: boolean): Promise<string | null>;
  updateKit(id: string, patch: Partial<Omit<BrandKit, 'id'>>): Promise<void>;
  deleteKit(id: string): Promise<void>;
  setDefaultKit(id: string | null): Promise<void>;
  setKitLogo(id: string, file: File): Promise<string | null>;
  /** Applies a kit to the current design as one undo step. */
  applyKit(id: string): void;
  addRecentColor(hex: string): Promise<void>;
  addFont(font: InspectedFont): Promise<CustomFontInfo>;
  removeFont(id: string): Promise<void>;
  getFontBuffer(id: string): Promise<ArrayBuffer | null>;
};

export type EditorStore = EditorState & EditorActions;

let persistence: Persistence | null = null;
let lastKey: string | null = null;
let lastAt = 0;
const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();
const inflight = new Set<Promise<void>>();

function describeSaveError(e: unknown): string {
  const name = (e as { name?: string })?.name;
  if (name === 'QuotaExceededError') return 'Browser storage is full. Delete designs or images, or export a backup.';
  return 'Could not save to browser storage. Export a backup to keep your work.';
}

function writeDesign(design: Design): Promise<void> {
  const p = persistence;
  if (!p) return Promise.resolve();
  useEditor.setState({ saveState: { status: 'saving' } });
  const job = p
    .saveDesign(design)
    .then(() => {
      inflight.delete(job);
      if (inflight.size === 0 && saveTimers.size === 0 && useEditor.getState().saveState.status !== 'error') {
        useEditor.setState({ saveState: { status: 'saved' } });
      }
    })
    .catch((e: unknown) => {
      inflight.delete(job);
      useEditor.setState({ saveState: { status: 'error', message: describeSaveError(e) } });
    });
  inflight.add(job);
  return job;
}

function scheduleSave(design: Design) {
  if (!persistence) return;
  const t = saveTimers.get(design.id);
  if (t) clearTimeout(t);
  useEditor.setState({ saveState: { status: 'saving' } });
  saveTimers.set(
    design.id,
    setTimeout(() => {
      saveTimers.delete(design.id);
      void writeDesign(design);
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
    if (d) await writeDesign(d);
  }
  await Promise.all([...inflight]);
}

function fromSeed(seed: Omit<Design, 'id' | 'createdAt' | 'updatedAt'>, now: number): Design {
  return { ...structuredClone(seed), id: crypto.randomUUID(), createdAt: now, updatedAt: now };
}

function blankDesign(now: number): Design {
  const base = fromSeed(SAMPLES[0]!, now);
  return {
    ...base,
    name: 'Untitled cover',
    content: { ...EMPTY_CONTENT, title: 'Your title goes here', author: base.content.author },
  };
}

/** Validates an uploaded picture by its bytes and returns its pixel size, or a message. */
async function readPicture(file: File, allowSvg: boolean, maxBytes: number): Promise<{ width: number; height: number } | string> {
  if (file.size > maxBytes) return `That image is larger than ${Math.round(maxBytes / 1024 / 1024)} MB.`;
  const checked = await checkPicture(file, allowSvg);
  if ('error' in checked) return checked.error;
  try {
    if (checked.type === 'image/svg+xml') {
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
    if (size.width > 12000 || size.height > 12000) return 'That image is larger than 12,000 pixels on a side.';
    return size;
  } catch {
    return 'That file could not be decoded as an image.';
  }
}

export const visibleDesigns = (designs: Design[]) => designs.filter((d) => d.deletedAt === null);
export const trashedDesigns = (designs: Design[]) => designs.filter((d) => d.deletedAt !== null);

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

  /** Changes a design that may not be the current one (no undo history), and saves it. */
  function patchDesign(id: string, recipe: (d: Design) => Design) {
    const d = get().designs.find((x) => x.id === id);
    if (!d) return;
    if (get().current?.id === id) {
      get().update(recipe);
      return;
    }
    const next = { ...recipe(d), updatedAt: Date.now() };
    replace(next);
    scheduleSave(next);
  }

  async function storeLogo(file: File): Promise<DesignLogo | string> {
    const r = await readPicture(file, true, MAX_LOGO_BYTES);
    if (typeof r === 'string') return r;
    const blobId = await get().storePicture(file);
    return { blobId, ...r };
  }

  async function saveKits(kits: BrandKitStore) {
    set({ kits });
    await persistence?.setSetting('brandKits', kits);
  }

  function blobInUse(blobId: string, except?: string) {
    const { designs, kits } = get();
    return (
      designs.some((d) => d.id !== except && (d.image?.blobId === blobId || d.logo?.blobId === blobId)) ||
      kits.kits.some((k) => k.logo?.blobId === blobId)
    );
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
    kits: { kits: [], defaultId: null },
    recentColors: [],
    customFonts: [],
    saveState: { status: 'saved' },

    async init(p, storageOk) {
      persistence = p;
      const now = Date.now();
      const raw = await p.loadDesigns();
      // Older versions saved fewer fields; normalizing fills them in (schema.ts).
      let designs = raw
        .map((r) => normalizeDesign(r, { newId: () => crypto.randomUUID(), now }))
        .filter((d): d is Design => d !== null);
      if (designs.length === 0) {
        // Newest first: the launch sample ends up on top.
        designs = SAMPLES.map((s, i) => fromSeed(s, now - i));
        await Promise.all(designs.map((d) => p.saveDesign(d)));
      }
      designs.sort((a, b) => b.updatedAt - a.updatedAt);
      const kits = normalizeBrandKitStore(await p.getSetting('brandKits'), await p.getSetting('brandKit'));
      const recent = await p.getSetting('recentColors');
      const recentColors = Array.isArray(recent) ? recent.map(normalizeAccent).filter((c): c is string => !!c).slice(0, MAX_RECENT_COLORS) : [];
      const customFonts = (await p.loadFonts()).map(({ id, name, format }) => ({ id, name, format }));
      const current = visibleDesigns(designs)[0] ?? null;
      set({ ready: true, storageOk, designs, current, past: [], future: [], kits, recentColors, customFonts, saveState: { status: 'saved' } });
      await Promise.all([loadPictures(current), ...kits.kits.map((k) => loadUrl(k.logo?.blobId))]);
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

    setComposition(patch, coalesceKey) {
      get().update((d) => ({ ...d, composition: { ...d.composition, ...patch } }), coalesceKey);
    },

    setOverride(sizeId, patch, coalesceKey) {
      get().update((d) => {
        const cur: Record<string, unknown> = { ...(d.overrides[sizeId] ?? {}) };
        for (const [k, v] of Object.entries(patch)) {
          if (v === null || v === undefined) delete cur[k];
          else cur[k] = v;
        }
        const overrides = { ...d.overrides };
        if (Object.keys(cur).length) overrides[sizeId] = cur as SizeOverride;
        else delete overrides[sizeId];
        return { ...d, overrides };
      }, coalesceKey);
    },

    resetOverrides(sizeId) {
      get().update((d) => {
        const overrides = { ...d.overrides };
        delete overrides[sizeId];
        return { ...d, overrides };
      });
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
      const design = get().designs.find((d) => d.id === id && d.deletedAt === null);
      if (!design) return;
      lastKey = null;
      set({ current: design, past: [], future: [] });
      await loadPictures(design);
    },

    async newDesign(sampleIndex) {
      const now = Date.now();
      let design = sampleIndex === undefined ? blankDesign(now) : fromSeed(SAMPLES[sampleIndex] ?? SAMPLES[0]!, now);
      const { kits } = get();
      const kit = kits.kits.find((k) => k.id === kits.defaultId);
      if (kit) design = applyBrandKit(design, kit);
      await get().addDesign(design);
    },

    async newFromPreset(presetId) {
      const preset = PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      const { kits } = get();
      const kit = kits.kits.find((k) => k.id === kits.defaultId);
      let design = fromSeed(preset.design, Date.now());
      // A default kit supplies the author line and logo; the preset keeps its look.
      if (kit) design = { ...design, logo: kit.logo, content: kit.author ? { ...design.content, author: kit.author } : design.content };
      await get().addDesign(design);
    },

    applyPreset(presetId) {
      const preset = PRESETS.find((p) => p.id === presetId);
      if (preset) get().update((d) => applyPresetLook(d, preset));
    },

    async addDesign(design) {
      set((s) => ({ designs: [design, ...s.designs], current: design, past: [], future: [] }));
      lastKey = null;
      await writeDesign(design);
      await loadPictures(design);
    },

    rename(id, name) {
      patchDesign(id, (d) => ({ ...d, name: name.slice(0, 120) }));
    },

    async duplicate(id) {
      const src = get().designs.find((d) => d.id === id);
      if (!src) return;
      const now = Date.now();
      const copy: Design = { ...structuredClone(src), id: crypto.randomUUID(), name: `${src.name} (copy)`, createdAt: now, updatedAt: now, deletedAt: null };
      await get().addDesign(copy);
    },

    moveToCollection(id, collection) {
      const name = collection?.trim().slice(0, 40) || null;
      patchDesign(id, (d) => ({ ...d, collection: name }));
    },

    async remove(id) {
      const { designs, current } = get();
      const target = designs.find((d) => d.id === id);
      if (!target) return;
      const t = saveTimers.get(id);
      if (t) clearTimeout(t);
      saveTimers.delete(id);
      const trashed = { ...target, deletedAt: Date.now() };
      replace(trashed);
      await writeDesign(trashed);
      const rest = visibleDesigns(get().designs);
      if (rest.length === 0) {
        await get().newDesign();
        return;
      }
      if (current?.id === id) await get().open(rest[0]!.id);
    },

    async trashMany(ids) {
      const now = Date.now();
      for (const id of ids) {
        const target = get().designs.find((d) => d.id === id);
        if (!target || target.deletedAt !== null) continue;
        const trashed = { ...target, deletedAt: now };
        replace(trashed);
        await writeDesign(trashed);
      }
    },

    async restore(id) {
      const target = get().designs.find((d) => d.id === id);
      if (!target || target.deletedAt === null) return;
      const restored = { ...target, deletedAt: null, updatedAt: Date.now() };
      replace(restored);
      await writeDesign(restored);
    },

    async deleteForever(id) {
      const target = get().designs.find((d) => d.id === id);
      if (!target) return;
      set((s) => ({ designs: s.designs.filter((d) => d.id !== id) }));
      await persistence?.deleteDesign(id);
      // Delete pictures only if nothing else uses them (duplicates and kits share blobs).
      for (const blobId of [target.image?.blobId, target.logo?.blobId]) {
        if (blobId && !blobInUse(blobId, id)) {
          await persistence?.deleteImage(blobId);
          const url = get().imageUrls[blobId];
          if (url) URL.revokeObjectURL(url);
        }
      }
      if (get().current?.id === id) {
        const rest = visibleDesigns(get().designs);
        if (rest.length) await get().open(rest[0]!.id);
        else await get().newDesign();
      }
    },

    async emptyTrash() {
      for (const d of trashedDesigns(get().designs)) await get().deleteForever(d.id);
    },

    async setImage(file) {
      const r = await readPicture(file, false, MAX_IMAGE_BYTES);
      if (typeof r === 'string') return r;
      const blobId = await get().storePicture(file);
      get().update((d) => ({ ...d, image: { blobId, ...r, focalX: 0.5, focalY: 0.5, fit: 'fill', scale: 1 } }));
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

    async addKit(name, fromCurrent) {
      const { kits, current } = get();
      if (kits.kits.length >= MAX_KITS) return null;
      const id = crypto.randomUUID().slice(0, 12);
      let kit = defaultBrandKit(id, name.trim().slice(0, 40) || 'Untitled kit');
      if (fromCurrent && current) {
        kit = {
          ...kit,
          themeId: current.themeId,
          fontPairId: current.fontPairId,
          accent: current.accent,
          customFont: current.customFont,
          logo: current.logo,
          author: current.content.author,
        };
      }
      await saveKits({ kits: [...kits.kits, kit], defaultId: kits.defaultId ?? id });
      return id;
    },

    async updateKit(id, patch) {
      const { kits } = get();
      await saveKits({ ...kits, kits: kits.kits.map((k) => (k.id === id ? { ...k, ...patch, id } : k)) });
    },

    async deleteKit(id) {
      const { kits } = get();
      await saveKits({ kits: kits.kits.filter((k) => k.id !== id), defaultId: kits.defaultId === id ? null : kits.defaultId });
    },

    async setDefaultKit(id) {
      await saveKits({ ...get().kits, defaultId: id });
    },

    async setKitLogo(id, file) {
      const logo = await storeLogo(file);
      if (typeof logo === 'string') return logo;
      await get().updateKit(id, { logo });
      return null;
    },

    applyKit(id) {
      const kit = get().kits.kits.find((k) => k.id === id);
      if (kit) get().update((d) => applyBrandKit(d, kit));
    },

    async addRecentColor(hex) {
      const c = normalizeAccent(hex);
      if (!c) return;
      const recentColors = [c, ...get().recentColors.filter((x) => x !== c)].slice(0, MAX_RECENT_COLORS);
      set({ recentColors });
      await persistence?.setSetting('recentColors', recentColors);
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
      const { kits } = get();
      if (kits.kits.some((k) => k.customFont?.id === id)) {
        await saveKits({ ...kits, kits: kits.kits.map((k) => (k.customFont?.id === id ? { ...k, customFont: null } : k)) });
      }
    },

    async getFontBuffer(id) {
      const rec = (await persistence?.loadFonts())?.find((f) => f.id === id);
      return rec ? await rec.blob.arrayBuffer() : null;
    },
  };
});
