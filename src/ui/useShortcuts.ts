import { useEffect } from 'react';
import { SIZE_IDS } from '../engine/sizes';
import { useEditor } from '../store/editor';
import { isTypingTarget, useUi } from './state';

export function useShortcuts() {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const mod = e.ctrlKey || e.metaKey;
      const ed = useEditor.getState();
      const key = e.key.toLowerCase();

      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) ed.redo();
        else ed.undo();
        return;
      }
      if (mod && key === 'y') {
        e.preventDefault();
        ed.redo();
        return;
      }
      if (mod && key === 'e') {
        e.preventDefault();
        useUi.getState().setExportOpen(true);
        return;
      }
      if (mod || e.altKey || isTypingTarget(e.target)) return;
      if (key === 'g') {
        ed.toggleGuides();
        return;
      }
      const n = Number(e.key);
      if (n >= 1 && n <= SIZE_IDS.length) ed.set('sizeId', SIZE_IDS[n - 1]!);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
