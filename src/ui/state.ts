import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { FIELDS, type Design } from '../engine/design';
import { buildScene } from '../engine/layouts';
import type { Scene } from '../engine/scene';
import type { FontAssets } from '../render/fonts';
import { useEditor } from '../store/editor';

type UiState = {
  fonts: FontAssets | null;
  /** Bumped whenever more font files load, so scenes are re-measured. */
  fontsVersion: number;
  fontError: string | null;
  exportOpen: boolean;
  announcement: string;
  /** Message shown after opening a share link (or why it failed). */
  shareNotice: { kind: 'ok' | 'error'; text: string } | null;
  setExportOpen(open: boolean): void;
  announce(msg: string): void;
  bumpFonts(): void;
};

export const useUi = create<UiState>((set) => ({
  fonts: null,
  fontsVersion: 0,
  fontError: null,
  exportOpen: false,
  announcement: '',
  shareNotice: null,
  setExportOpen: (exportOpen) => set({ exportOpen }),
  // Toggling through an empty string makes repeated identical messages re-announce.
  announce: (msg) => {
    set({ announcement: '' });
    requestAnimationFrame(() => set({ announcement: msg }));
  },
  bumpFonts: () => set((s) => ({ fontsVersion: s.fontsVersion + 1 })),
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

export function useScene(design: Design | null): Scene | null {
  const fonts = useUi((s) => s.fonts);
  const version = useUi((s) => s.fontsVersion);
  const text = design ? designText(design) : '';
  useEffect(() => {
    if (design && fonts) void ensureFontsFor([design]);
    // Re-check only when the text changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, fonts]);
  return useMemo(
    () => (design && fonts ? buildScene(design, fonts.measurer) : null),
    // `version` invalidates the memo when new font files change measurements.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [design, fonts, version],
  );
}

export function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}

/** Object URLs for a design's picture and logo, for the on-screen preview. */
export function usePictureHrefs(design: Design | null): { imageHref: string | null; logoHref: string | null } {
  const urls = useEditor((s) => s.imageUrls);
  return {
    imageHref: design?.image ? (urls[design.image.blobId] ?? null) : null,
    logoHref: design?.logo ? (urls[design.logo.blobId] ?? null) : null,
  };
}
