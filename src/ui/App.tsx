import { useEffect, useLayoutEffect, useState } from 'react';
import { fromSharePayload } from '../engine/share';
import { loadFontAssets, type FontAssets } from '../render/fonts';
import { flushSaves, useEditor } from '../store/editor';
import { memoryPersistence, openPersistence } from '../store/persistence';
import { BrandDialog } from './BrandDialog';
import { ContextPreviewDialog } from './ContextPreviewDialog';
import { ExportDialog } from './ExportDialog';
import { HelpDialog } from './HelpDialog';
import { Inspector } from './Inspector';
import { Library } from './Library';
import { PhoneNav } from './PhoneNav';
import { cx, TooltipProvider } from './primitives';
import { RestoreDialog } from './RestoreDialog';
import { ShareDialog } from './ShareDialog';
import { Stage } from './Stage';
import { useMedia, useUi } from './state';
import { Toast } from './Toast';
import { TopBar } from './TopBar';
import { useShortcuts } from './useShortcuts';

export const HINT_KEY = 'coverlab.hintDismissed';

export function App() {
  const storageOk = useEditor((s) => s.storageOk);
  const announcement = useUi((s) => s.announcement);
  const uiTheme = useUi((s) => s.uiTheme);
  const leftOpen = useUi((s) => s.leftOpen);
  const rightOpen = useUi((s) => s.rightOpen);
  const fullscreen = useUi((s) => s.fullscreen);
  const wide = useMedia('(min-width: 768px)');
  // Below 1024px the library and inspector are drawers over the canvas, so the canvas keeps its size.
  const docked = useMedia('(min-width: 1024px)');
  const roomy = useMedia('(min-width: 1280px)');
  useEffect(() => {
    if (!docked) useUi.setState({ leftOpen: false, rightOpen: false });
  }, [docked]);
  // Small laptops start with the library closed so the canvas stays usable.
  useEffect(() => {
    if (docked && !roomy) useUi.setState({ leftOpen: false });
  }, [docked, roomy]);

  useLayoutEffect(() => {
    document.documentElement.dataset.uiTheme = uiTheme;
  }, [uiTheme]);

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
    <TooltipProvider>
      {/* A fixed-height grid: nothing inside can make the document taller or wider than the viewport. */}
      <div className="app-shell grid min-h-0 grid-rows-[auto_auto_minmax(0,1fr)_auto] overflow-hidden">
        <a
          href="#inspector"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[80] focus:rounded focus:bg-accent focus:px-3 focus:py-2 focus:text-on-accent"
        >
          Skip to editor controls
        </a>
        <TopBar />
        <div className="relative">
          {!storageOk && (
            <p role="status" className="border-b border-line bg-warn-bg px-4 py-2 text-sm text-warn-fg">
              This browser is not allowing local storage, so designs will not be saved after you close the tab. Export anything you want to keep.
            </p>
          )}
          <ShareNotice />
          <HintStrip />
        </div>
        <div
          className={cx(
            'relative grid min-h-0 min-w-0',
            docked && !fullscreen
              ? leftOpen && rightOpen
                ? 'grid-cols-[minmax(0,14rem)_minmax(0,1fr)_minmax(0,19rem)] xl:grid-cols-[minmax(0,16.5rem)_minmax(0,1fr)_minmax(0,21.5rem)]'
                : leftOpen
                  ? 'grid-cols-[minmax(0,14rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,16.5rem)_minmax(0,1fr)]'
                  : rightOpen
                    ? 'grid-cols-[minmax(0,1fr)_minmax(0,19rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,21.5rem)]'
                    : 'grid-cols-[minmax(0,1fr)]'
              : 'grid-cols-[minmax(0,1fr)]',
          )}
        >
          {docked && leftOpen && !fullscreen && <Library />}
          <main className="relative flex min-h-0 min-w-0 flex-col" aria-label="Canvas">
            <Stage />
          </main>
          {docked && rightOpen && !fullscreen && <Inspector />}
          {wide && !docked && !fullscreen && (leftOpen || rightOpen) && (
            <>
              <button
                type="button"
                aria-label="Close panel"
                className="absolute inset-0 z-20 bg-black/40"
                onClick={() => useUi.getState().setPanels({ leftOpen: false, rightOpen: false })}
              />
              <div className={cx('absolute inset-y-0 z-30 flex w-[min(22rem,85vw)] shadow-[var(--shadow-pop)]', leftOpen ? 'left-0' : 'right-0')}>
                <div className="flex min-h-0 min-w-0 flex-1 flex-col">{leftOpen ? <Library /> : <Inspector />}</div>
              </div>
            </>
          )}
        </div>
        {!wide && <PhoneNav />}
        <div aria-live="polite" className="sr-only">
          {announcement}
        </div>
      </div>
      <ExportDialog />
      <ShareDialog />
      <BrandDialog />
      <RestoreDialog />
      <HelpDialog />
      <ContextPreviewDialog />
      <Toast />
    </TooltipProvider>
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
      className={cx('flex items-center gap-3 border-b border-line px-4 py-2 text-sm', notice.kind === 'ok' ? 'bg-ok-bg text-ok-fg' : 'bg-warn-bg text-warn-fg')}
    >
      <span className="min-w-0 flex-1">{notice.text}</span>
      <button type="button" onClick={() => useUi.setState({ shareNotice: null })} className="rounded px-2 py-0.5 hover:bg-black/10">
        Dismiss
      </button>
    </div>
  );
}

export function readHintDismissed(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) === '1';
  } catch {
    return false;
  }
}

/** Brief onboarding; dismissible, and reopened from Help. */
function HintStrip() {
  const [show, setShow] = useState(() => !readHintDismissed());
  useEffect(() => {
    const onShow = () => setShow(true);
    window.addEventListener('coverlab:show-hint', onShow);
    return () => window.removeEventListener('coverlab:show-hint', onShow);
  }, []);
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
    <div className="hidden items-center gap-6 border-b border-line bg-panel px-4 py-2 text-[13px] md:flex">
      <ol className="flex min-w-0 flex-wrap gap-x-6 gap-y-1 text-fg-2">
        {['Pick a template or design on the left', 'Click text on the canvas to edit it', 'Check every size, then Export'].map((t, i) => (
          <li key={t}>
            <span className="mr-1.5 font-mono text-accent-fg">{i + 1}</span>
            {t}
          </li>
        ))}
      </ol>
      <button type="button" onClick={dismiss} className="ml-auto shrink-0 rounded px-2 py-1 text-fg-2 hover:bg-raised hover:text-fg">
        Got it
      </button>
    </div>
  );
}
