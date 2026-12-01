import { useEffect, useState } from 'react';
import { fromSharePayload } from '../engine/share';
import { loadFontAssets, type FontAssets } from '../render/fonts';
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
    const editorReady = (async () => {
      const p = await openPersistence();
      await useEditor.getState().init(p ?? memoryPersistence(), p !== null);
    })();
    const fontsReady = loadFontAssets().then(
      (fonts) => {
        useUi.setState({ fonts });
        return fonts;
      },
      () => {
        useUi.setState({ fontError: 'Fonts failed to load. Check your connection and reload.' });
        return null;
      },
    );
    void (async () => {
      await editorReady;
      const fonts = await fontsReady;
      if (fonts) await loadCustomFonts(fonts);
      await openSharedLink();
    })();
    const onHash = () => void openSharedLink();
    window.addEventListener('hashchange', onHash);
    const onHide = () => void flushSaves();
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('hashchange', onHash);
    };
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
      <ShareNotice />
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

/** Registers every uploaded font so designs that use them render. */
async function loadCustomFonts(fonts: FontAssets) {
  const ed = useEditor.getState();
  let added = false;
  for (const f of ed.customFonts) {
    if (fonts.hasCustom(f.id)) continue;
    const buf = await ed.getFontBuffer(f.id);
    if (!buf) continue;
    try {
      await fonts.addCustom(f.id, buf, f.format);
      added = true;
    } catch {
      // A font that no longer loads falls back to the pairing (with an info note on the card).
    }
  }
  if (added) useUi.getState().bumpFonts();
}

/** Opens a #d=… share link as a new design, then clears the fragment. */
async function openSharedLink() {
  const hash = window.location.hash;
  if (!hash.startsWith('#d=')) return;
  history.replaceState(null, '', window.location.pathname + window.location.search);
  const r = fromSharePayload(hash.slice(3), { newId: () => crypto.randomUUID(), now: Date.now() });
  if (!r.ok) {
    useUi.setState({ shareNotice: { kind: 'error', text: r.error } });
    return;
  }
  await useEditor.getState().addDesign({ ...r.design, name: `${r.design.name} (shared)` });
  const text = `Opened a shared design: “${r.design.name}”. It is saved as a copy in this browser.`;
  useUi.setState({ shareNotice: { kind: 'ok', text } });
  useUi.getState().announce(text);
}

function ShareNotice() {
  const notice = useUi((s) => s.shareNotice);
  if (!notice) return null;
  return (
    <div
      role="status"
      data-testid="share-notice"
      className={`flex items-center gap-3 border-b border-hair px-4 py-2 text-sm ${
        notice.kind === 'ok' ? 'bg-ok-bg text-ok-fg' : 'bg-warn-bg text-warn-fg'
      }`}
    >
      <span className="flex-1">{notice.text}</span>
      <button type="button" onClick={() => useUi.setState({ shareNotice: null })} className="rounded px-2 py-0.5 hover:bg-black/5">
        Dismiss
      </button>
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
