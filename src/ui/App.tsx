import { useEffect, useState } from 'react';
import { loadFontAssets } from '../render/fonts';
import { flushSaves, useEditor } from '../store/editor';
import { memoryPersistence, openPersistence } from '../store/persistence';
import { Canvas } from './Canvas';
import { Inspector } from './Inspector';
import { LeftRail } from './LeftRail';
import { useUi } from './state';
import { TopBar } from './TopBar';
import { useShortcuts } from './useShortcuts';

export function App() {
  const ready = useEditor((s) => s.ready);
  const storageOk = useEditor((s) => s.storageOk);
  const announcement = useUi((s) => s.announcement);

  useEffect(() => {
    void (async () => {
      const p = await openPersistence();
      await useEditor.getState().init(p ?? memoryPersistence(), p !== null);
    })();
    loadFontAssets().then(
      (fonts) => useUi.setState({ fonts }),
      () => useUi.setState({ fontError: 'Fonts failed to load. Check your connection and reload.' }),
    );
    const onHide = () => void flushSaves();
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, []);

  useShortcuts();

  return (
    <div className="flex h-full flex-col">
      <a
        href="#inspector"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-ink focus:px-3 focus:py-2 focus:text-white"
      >
        Skip to editor controls
      </a>
      <TopBar />
      {!storageOk && (
        <p role="status" className="border-b border-hair bg-warn-bg px-4 py-2 text-sm text-warn-fg">
          This browser is not allowing local storage, so designs will not be saved after you close the tab. Export
          anything you want to keep.
        </p>
      )}
      <HintStrip />
      <div className="flex min-h-0 flex-1">
        <LeftRail />
        <main className="flex min-w-0 flex-1 flex-col" aria-label="Canvas">
          {ready ? <Canvas /> : <div className="pasteboard flex-1" />}
        </main>
        <Inspector />
      </div>
      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </div>
  );
}

const HINT_KEY = 'coverlab.hintDismissed';

function HintStrip() {
  const [show, setShow] = useState(() => {
    try {
      return localStorage.getItem(HINT_KEY) !== '1';
    } catch {
      return true;
    }
  });
  if (!show) return null;
  const dismiss = () => {
    setShow(false);
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      /* storage unavailable: hint returns next visit */
    }
  };
  return (
    <div className="hidden items-center gap-6 border-b border-hair bg-panel px-4 py-2 text-sm md:flex">
      <ol className="flex flex-wrap gap-x-6 gap-y-1 text-muted">
        {['Pick a layout on the left', 'Edit the text on the right', 'Switch sizes, then Export'].map((t, i) => (
          <li key={t}>
            <span className="mr-1.5 font-mono text-signal">{i + 1}</span>
            {t}
          </li>
        ))}
      </ol>
      <button type="button" onClick={dismiss} className="ml-auto rounded px-2 py-1 text-muted hover:bg-paste hover:text-ink">
        Got it
      </button>
    </div>
  );
}
