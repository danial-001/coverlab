import { useEffect } from 'react';
import { SIZE_IDS } from '../engine/sizes';
import { useEditor } from '../store/editor';
import { ZOOM_STEPS } from './Stage';
import { isTypingTarget, useUi } from './state';

/**
 * Global shortcuts. Single-key shortcuts never fire while typing, while a
 * dialog is open, or with modifiers other than the documented ones.
 */
export function useShortcuts() {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const mod = e.ctrlKey || e.metaKey;
      const ed = useEditor.getState();
      const ui = useUi.getState();
      const key = e.key.toLowerCase();
      const typing = isTypingTarget(e.target);

      if (e.key === 'Escape') {
        if (ui.fullscreen) {
          e.preventDefault();
          useUi.setState({ fullscreen: false });
        } else if (ui.selectedField && !ui.dialog && !typing) {
          useUi.setState({ selectedField: null });
        }
        return;
      }
      if (ui.dialog || ui.phoneSheet) return;

      if (mod && !e.altKey && key === 'z') {
        if (typing) return; // let text fields keep their own undo
        e.preventDefault();
        if (e.shiftKey) ed.redo();
        else ed.undo();
        return;
      }
      if (mod && !e.altKey && !e.shiftKey && key === 'y') {
        if (typing) return;
        e.preventDefault();
        ed.redo();
        return;
      }
      if (mod && !e.altKey && !e.shiftKey && key === 'e') {
        e.preventDefault();
        ui.setDialog('export');
        return;
      }
      if (mod || e.altKey || typing) return;

      const scale = (() => {
        const z = ui.zoom;
        if (z !== 'fit') return z;
        const label = document.querySelector('[data-testid="zoom-level"]')?.textContent ?? '100%';
        return Number.parseInt(label, 10) / 100;
      })();

      switch (e.key) {
        case 'g':
        case 'G':
          ed.toggleGuides();
          return;
        case 'a':
        case 'A':
          useUi.setState({ view: ui.view === 'all' ? 'editor' : 'all' });
          return;
        case 'f':
        case 'F':
          useUi.setState({ fullscreen: true });
          return;
        case '?':
          ui.setDialog('help');
          return;
        case '[':
          ui.setPanels({ leftOpen: !ui.leftOpen });
          return;
        case ']':
          ui.setPanels({ rightOpen: !ui.rightOpen });
          return;
        case '+':
        case '=': {
          const next = ZOOM_STEPS.find((z) => z > scale + 0.001);
          if (next) useUi.setState({ zoom: next });
          return;
        }
        case '-': {
          const next = [...ZOOM_STEPS].reverse().find((z) => z < scale - 0.001);
          if (next) useUi.setState({ zoom: next });
          return;
        }
        case '0':
          useUi.setState({ zoom: 'fit' });
          return;
      }
      const n = Number(e.key);
      if (n >= 1 && n <= SIZE_IDS.length) ed.set('sizeId', SIZE_IDS[n - 1]!);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
