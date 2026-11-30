import { useMemo } from 'react';
import { create } from 'zustand';
import type { Design } from '../engine/design';
import { buildScene } from '../engine/layouts';
import type { Scene } from '../engine/scene';
import type { FontAssets } from '../render/fonts';

type UiState = {
  fonts: FontAssets | null;
  fontError: string | null;
  exportOpen: boolean;
  announcement: string;
  setExportOpen(open: boolean): void;
  announce(msg: string): void;
};

export const useUi = create<UiState>((set) => ({
  fonts: null,
  fontError: null,
  exportOpen: false,
  announcement: '',
  setExportOpen: (exportOpen) => set({ exportOpen }),
  // Toggling through an empty string makes repeated identical messages re-announce.
  announce: (msg) => {
    set({ announcement: '' });
    requestAnimationFrame(() => set({ announcement: msg }));
  },
}));

export function useScene(design: Design | null): Scene | null {
  const fonts = useUi((s) => s.fonts);
  return useMemo(() => (design && fonts ? buildScene(design, fonts.measurer) : null), [design, fonts]);
}

export function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}
