import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { FIELDS, type Design, type Field } from '../engine/design';
import { buildScene } from '../engine/layouts';
import type { Scene } from '../engine/scene';
import type { FontAssets } from '../render/fonts';
import { useEditor } from '../store/editor';

export type InspectorTab = 'content' | 'appearance' | 'assets';
export type LibraryTab = 'templates' | 'designs';
export type UiTheme = 'dark' | 'light';
/** Phone-only sheet opened from the bottom navigation. */
export type PhoneSheet = null | 'templates' | 'content' | 'style' | 'assets';
export type Dialog = null | 'export' | 'share' | 'brand' | 'restore' | 'help' | 'context';

const THEME_KEY = 'coverlab.uiTheme';
const PANELS_KEY = 'coverlab.panels';

function readTheme(): UiTheme {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === 'dark' || v === 'light') return v;
  } catch {
    /* storage unavailable */
  }
  return 'dark';
}

function readPanels(): { left: boolean; right: boolean } {
  try {
    const v = JSON.parse(localStorage.getItem(PANELS_KEY) ?? 'null') as { left?: unknown; right?: unknown } | null;
    if (v) return { left: v.left !== false, right: v.right !== false };
  } catch {
    /* ignore */
  }
  return { left: true, right: true };
}

type UiState = {
  fonts: FontAssets | null;
  /** Bumped whenever more font files load, so scenes are re-measured. */
  fontsVersion: number;
  fontError: string | null;
  announcement: string;
  /** Message shown after opening a share link (or why it failed). */
  shareNotice: { kind: 'ok' | 'error'; text: string } | null;
  /** Short-lived message with an optional action (e.g. Undo after moving to trash). */
  toast: { text: string; action?: { label: string; run(): void } } | null;
  uiTheme: UiTheme;
  leftOpen: boolean;
  rightOpen: boolean;
  inspectorTab: InspectorTab;
  libraryTab: LibraryTab;
  view: 'editor' | 'all';
  /** 'fit' or an explicit zoom factor (1 = 100%). Never changes the artwork size. */
  zoom: 'fit' | number;
  fullscreen: boolean;
  checksOpen: boolean;
  selectedField: Field | null;
  editingField: Field | null;
  phoneSheet: PhoneSheet;
  dialog: Dialog;
  setDialog(d: Dialog): void;
  announce(msg: string): void;
  bumpFonts(): void;
  setUiTheme(t: UiTheme): void;
  setPanels(p: Partial<{ leftOpen: boolean; rightOpen: boolean }>): void;
  showToast(t: UiState['toast'], ms?: number): void;
  /** Selects a text block: switches to Content and focuses its field. */
  selectField(field: Field | null, opts?: { focus?: boolean }): void;
};

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const useUi = create<UiState>((set, get) => ({
  fonts: null,
  fontsVersion: 0,
  fontError: null,
  announcement: '',
  shareNotice: null,
  toast: null,
  uiTheme: readTheme(),
  ...(() => {
    const p = readPanels();
    return { leftOpen: p.left, rightOpen: p.right };
  })(),
  inspectorTab: 'content',
  libraryTab: 'designs',
  view: 'editor',
  zoom: 'fit',
  fullscreen: false,
  checksOpen: false,
  selectedField: null,
  editingField: null,
  phoneSheet: null,
  dialog: null,
  setDialog: (dialog) => set({ dialog }),
  // Toggling through an empty string makes repeated identical messages re-announce.
  announce: (msg) => {
    set({ announcement: '' });
    requestAnimationFrame(() => set({ announcement: msg }));
  },
  bumpFonts: () => set((s) => ({ fontsVersion: s.fontsVersion + 1 })),
  setUiTheme: (uiTheme) => {
    set({ uiTheme });
    try {
      localStorage.setItem(THEME_KEY, uiTheme);
    } catch {
      /* ignore */
    }
  },
  setPanels: (p) => {
    set(p);
    const { leftOpen, rightOpen } = get();
    try {
      localStorage.setItem(PANELS_KEY, JSON.stringify({ left: leftOpen, right: rightOpen }));
    } catch {
      /* ignore */
    }
  },
  showToast: (toast, ms = 6000) => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast });
    if (toast) toastTimer = setTimeout(() => set({ toast: null }), ms);
  },
  selectField: (field, opts) => {
    set({ selectedField: field, ...(field ? { inspectorTab: 'content' as const, rightOpen: true } : {}) });
    if (field && opts?.focus !== false) {
      requestAnimationFrame(() => {
        // An inline edit started in the meantime (double-click) keeps the focus.
        if (useUi.getState().editingField) return;
        const el = document.getElementById(`field-${field}`);
        el?.scrollIntoView({ block: 'nearest' });
        el?.focus({ preventScroll: true });
      });
    }
  },
}));

/** All text in a design, for deciding which character-set files to load. */
export function designText(design: Design): string {
  return FIELDS.map((f) => design.content[f]).join('');
}

/** Loads any extra character sets a design needs, then re-measures. */
export async function ensureFontsFor(designs: Design[]): Promise<void> {
  const fonts = useUi.getState().fonts;
  if (!fonts) return;
  const loaded = await fonts.ensure(designs.map(designText).join(''));
  if (loaded) useUi.getState().bumpFonts();
}

/** The scene for a design (optionally at another size), re-measured when fonts change. */
export function useScene(design: Design | null, sizeId?: Design['sizeId']): Scene | null {
  const fonts = useUi((s) => s.fonts);
  const version = useUi((s) => s.fontsVersion);
  const text = design ? designText(design) : '';
  useEffect(() => {
    if (design && fonts) void ensureFontsFor([design]);
    // Re-check only when the text changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, fonts]);
  return useMemo(
    () => (design && fonts ? buildScene(sizeId ? { ...design, sizeId } : design, fonts.measurer) : null),
    // `version` invalidates the memo when new font files change measurements.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [design, fonts, version, sizeId],
  );
}

export function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}

/** Object URLs for a design's picture and logo, for on-screen previews. */
export function usePictureHrefs(design: Design | null): { imageHref: string | null; logoHref: string | null } {
  const urls = useEditor((s) => s.imageUrls);
  return {
    imageHref: design?.image ? (urls[design.image.blobId] ?? null) : null,
    logoHref: design?.logo ? (urls[design.logo.blobId] ?? null) : null,
  };
}

/** Tracks a CSS media query (used for the phone layout). */
export function useMedia(query: string): boolean {
  const get = () => (typeof window !== 'undefined' ? window.matchMedia(query).matches : false);
  const subscribe = (cb: () => void) => {
    const m = window.matchMedia(query);
    m.addEventListener('change', cb);
    return () => m.removeEventListener('change', cb);
  };
  return useSyncExternalStore(subscribe, get, () => false);
}
