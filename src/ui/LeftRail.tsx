import { Copy, Plus, Trash2 } from 'lucide-react';
import * as Popover from '@radix-ui/react-popover';
import { memo, useMemo, useRef, useState } from 'react';
import { SAMPLES } from '../data/samples';
import { download } from '../render/export';
import { createBackup, restoreBackup } from '../store/backup';
import { LAYOUT_IDS, LAYOUT_NAMES, type Design, type LayoutId } from '../engine/design';
import { buildScene } from '../engine/layouts';
import { SIZES } from '../engine/sizes';
import { sceneToSvg } from '../render/svg';
import { useEditor } from '../store/editor';
import { RadioGroup } from './RadioGroup';
import { usePictureHrefs, useUi } from './state';

export function LeftRail() {
  const current = useEditor((s) => s.current);
  return (
    <aside
      aria-label="Layouts and saved designs"
      className="relative hidden w-64 shrink-0 flex-col overflow-y-auto border-r border-hair bg-panel md:flex xl:w-72"
    >
      <section className="border-b border-hair p-4">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">Layouts</h2>
        {current && <LayoutPicker design={current} />}
      </section>
      <DesignsList />
    </aside>
  );
}

function LayoutPicker({ design }: { design: Design }) {
  const set = useEditor((s) => s.set);
  return (
    <RadioGroup
      label="Layout"
      value={design.layoutId}
      onChange={(v) => set('layoutId', v)}
      className="grid grid-cols-2 gap-2"
      itemClassName={(sel) =>
        `group rounded-lg p-1 text-left ${sel ? 'bg-white ring-2 ring-signal' : 'hover:bg-paste'}`
      }
      options={LAYOUT_IDS.map((id) => ({
        value: id,
        label: LAYOUT_NAMES[id],
        content: (
          <>
            <LayoutThumb design={design} layoutId={id} />
            <span className="mt-1 block px-0.5 text-xs text-muted group-aria-checked:text-ink">{LAYOUT_NAMES[id]}</span>
          </>
        ),
      }))}
    />
  );
}

/** A live thumbnail: the user's own design rendered in another layout. */
const LayoutThumb = memo(function LayoutThumb({ design, layoutId }: { design: Design; layoutId: LayoutId }) {
  const fonts = useUi((s) => s.fonts);
  const version = useUi((s) => s.fontsVersion);
  const { imageHref, logoHref } = usePictureHrefs(design);
  const svg = useMemo(() => {
    if (!fonts) return '';
    const scene = buildScene({ ...design, layoutId }, fonts.measurer);
    return sceneToSvg(scene, { imageHref, logoHref, idPrefix: `t-${layoutId}` });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [design, layoutId, fonts, imageHref, logoHref, version]);
  const s = SIZES[design.sizeId];
  return (
    <div
      className="card-svg overflow-hidden rounded border border-hair bg-paste"
      style={{ aspectRatio: `${s.width} / ${s.height}` }}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
});

function DesignsList() {
  const designs = useEditor((s) => s.designs);
  const currentId = useEditor((s) => s.current?.id);
  const { open, duplicate, remove } = useEditor.getState();
  const [confirming, setConfirming] = useState<string | null>(null);

  return (
    <section className="flex-1 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">Designs</h2>
        <NewMenu />
      </div>
      <ul className="space-y-1">
        {designs.map((d) => {
          const active = d.id === currentId;
          return (
            <li key={d.id} className={`group rounded-md ${active ? 'bg-white ring-1 ring-hair' : 'hover:bg-paste'}`}>
              {confirming === d.id ? (
                <div className="flex items-center gap-2 px-2 py-1.5 text-xs" role="group" aria-label={`Delete ${d.name}?`}>
                  <span className="flex-1 truncate">Delete “{d.name}”?</span>
                  <button
                    type="button"
                    className="rounded bg-err px-2 py-0.5 font-medium text-white"
                    onClick={() => {
                      setConfirming(null);
                      void remove(d.id);
                    }}
                  >
                    Delete
                  </button>
                  <button type="button" className="rounded px-2 py-0.5 hover:bg-paste" onClick={() => setConfirming(null)}>
                    Cancel
                  </button>
                </div>
              ) : (
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={() => void open(d.id)}
                    aria-current={active ? 'true' : undefined}
                    className="min-w-0 flex-1 px-2 py-1.5 text-left"
                  >
                    <span className="block truncate text-sm">{d.name || 'Untitled'}</span>
                    <span className="block font-mono text-[11px] text-muted">
                      {LAYOUT_NAMES[d.layoutId]} · {SIZES[d.sizeId].ratioLabel}
                    </span>
                  </button>
                  <div className="flex pr-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
                    <button
                      type="button"
                      aria-label={`Duplicate ${d.name}`}
                      title="Duplicate"
                      onClick={() => void duplicate(d.id)}
                      className="rounded p-1.5 text-muted hover:bg-paste hover:text-ink"
                    >
                      <Copy size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${d.name}`}
                      title="Delete"
                      onClick={() => setConfirming(d.id)}
                      className="rounded p-1.5 text-muted hover:bg-paste hover:text-err"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-[11px] leading-relaxed text-muted">Designs are saved in this browser only. Nothing is uploaded.</p>
      <BackupControls />
    </section>
  );
}

function NewMenu() {
  const { newDesign } = useEditor.getState();
  const [open, setOpen] = useState(false);
  const pick = (i?: number) => {
    setOpen(false);
    void newDesign(i);
  };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button type="button" className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium hover:bg-paste">
          <Plus size={14} aria-hidden="true" /> New
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} className="z-50 w-64 rounded-lg border border-hair bg-panel p-1 shadow-xl" aria-label="New design">
          <button type="button" onClick={() => pick()} className="w-full rounded px-2.5 py-1.5 text-left text-sm hover:bg-paste">
            Blank design
          </button>
          <p className="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted">From a template</p>
          {SAMPLES.map((s, i) => (
            <button key={s.name} type="button" onClick={() => pick(i)} className="w-full rounded px-2.5 py-1.5 text-left text-sm hover:bg-paste">
              <span className="block truncate">{s.name}</span>
              <span className="block font-mono text-[11px] text-muted">
                {LAYOUT_NAMES[s.layoutId]} · {SIZES[s.sizeId].ratioLabel}
              </span>
            </button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function BackupControls() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function backup() {
    setBusy(true);
    try {
      const blob = await createBackup();
      download(blob, `coverlab-backup-${new Date().toISOString().slice(0, 10)}.json`);
      setStatus({ kind: 'ok', text: 'Backup downloaded.' });
    } catch (e) {
      setStatus({ kind: 'error', text: `Backup failed: ${(e as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  async function restore(file: File) {
    setBusy(true);
    try {
      const r = await restoreBackup(file, async (id, buf, format) => {
        const fonts = useUi.getState().fonts;
        if (fonts) await fonts.addCustom(id, buf, format);
      });
      useUi.getState().bumpFonts();
      if (typeof r === 'string') setStatus({ kind: 'error', text: r });
      else
        setStatus({
          kind: 'ok',
          text:
            `Restored ${r.designs} design${r.designs === 1 ? '' : 's'}` +
            (r.fonts ? `, ${r.fonts} font${r.fonts === 1 ? '' : 's'}` : '') +
            (r.brandKitRestored ? ', and the brand kit' : '') +
            (r.skipped ? ` (${r.skipped} skipped)` : '') +
            '.',
        });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <input
        ref={inputRef}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        aria-label="Restore from backup file"
        data-testid="restore-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void restore(file);
        }}
      />
      <button type="button" disabled={busy} onClick={() => void backup()} className="rounded border border-hair px-2 py-1 text-[11px] hover:border-muted disabled:opacity-50">
        Back up all
      </button>
      <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} className="rounded border border-hair px-2 py-1 text-[11px] hover:border-muted disabled:opacity-50">
        Restore…
      </button>
      {status && (
        <p role={status.kind === 'error' ? 'alert' : 'status'} className={`w-full text-[11px] ${status.kind === 'error' ? 'text-err' : 'text-ok-fg'}`}>
          {status.text}
        </p>
      )}
    </div>
  );
}
