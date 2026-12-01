import { FileUp } from 'lucide-react';
import { useRef, useState } from 'react';
import { applyBackup, parseBackup, type ParsedBackup, type RestoreMode } from '../store/backup';
import { useEditor, visibleDesigns } from '../store/editor';
import { AppDialog, Button, Segmented } from './primitives';
import { useUi } from './state';

export function RestoreDialog() {
  const open = useUi((s) => s.dialog === 'restore');
  const existing = useEditor((s) => visibleDesigns(s.designs).length);
  const [parsed, setParsed] = useState<ParsedBackup | null>(null);
  const [fileName, setFileName] = useState('');
  const [mode, setMode] = useState<RestoreMode>('merge');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  function reset() {
    setParsed(null);
    setFileName('');
    setMode('merge');
    setMessage(null);
  }

  async function pick(file: File) {
    setMessage(null);
    setParsed(null);
    setFileName(file.name);
    const r = await parseBackup(file);
    if (typeof r === 'string') setMessage({ kind: 'error', text: `${r} Nothing was changed.` });
    else setParsed(r);
  }

  async function apply() {
    if (!parsed) return;
    setBusy(true);
    try {
      const r = await applyBackup(parsed, mode, async (id, buf, format) => {
        const fonts = useUi.getState().fonts;
        if (fonts) await fonts.addCustom(id, buf, format);
      });
      useUi.getState().bumpFonts();
      const parts = [`Restored ${r.designs} design${r.designs === 1 ? '' : 's'}`];
      if (r.fonts) parts.push(`${r.fonts} font${r.fonts === 1 ? '' : 's'}`);
      if (r.kits) parts.push(`${r.kits} brand kit${r.kits === 1 ? '' : 's'}`);
      let text = parts.join(', ') + '.';
      if (r.trashed) text += ` ${r.trashed} existing design${r.trashed === 1 ? ' was' : 's were'} moved to the trash.`;
      if (r.skipped) text += ` ${r.skipped} skipped.`;
      setParsed(null);
      setMessage({ kind: 'ok', text });
      useUi.getState().announce(text);
    } catch (e) {
      setMessage({ kind: 'error', text: `Restore failed: ${(e as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppDialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        useUi.getState().setDialog(o ? 'restore' : null);
      }}
      title="Restore or import"
      description="Open a CoverLab backup or design file. You will see what it contains before anything changes."
      footer={
        <>
          <Button variant="ghost" onClick={() => useUi.getState().setDialog(null)}>
            {message?.kind === 'ok' ? 'Done' : 'Cancel'}
          </Button>
          {parsed && (
            <Button variant="primary" onClick={() => void apply()} disabled={busy}>
              {busy ? 'Restoring…' : mode === 'merge' ? 'Add to my designs' : 'Replace my designs'}
            </Button>
          )}
        </>
      }
    >
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        aria-label="Choose backup or design file"
        data-testid="restore-input"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void pick(f);
        }}
      />
      <div className="space-y-4">
        <Button onClick={() => input.current?.click()} icon={<FileUp size={16} aria-hidden="true" />}>
          {fileName ? 'Choose another file' : 'Choose file…'}
        </Button>
        {fileName && <p className="truncate font-mono text-xs text-fg-2">{fileName}</p>}
        {parsed && (
          <div className="space-y-3">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg bg-sunken p-3 text-[13px]" data-testid="restore-summary">
              <dt className="text-fg-2">Type</dt>
              <dd>{parsed.kind === 'bundle' ? 'Design file' : 'Full backup'} (version {parsed.version})</dd>
              <dt className="text-fg-2">Designs</dt>
              <dd>{parsed.designs.filter((d) => d.deletedAt === null).length}</dd>
              <dt className="text-fg-2">Pictures</dt>
              <dd>{parsed.images.size}</dd>
              <dt className="text-fg-2">Fonts</dt>
              <dd>{parsed.fonts.length}</dd>
              <dt className="text-fg-2">Brand kits</dt>
              <dd>{parsed.kits?.kits.length ?? 0}</dd>
              {(parsed.skipped > 0 || parsed.rejectedAssets > 0) && (
                <>
                  <dt className="text-warn-fg">Will skip</dt>
                  <dd className="text-warn-fg">
                    {parsed.skipped} invalid design{parsed.skipped === 1 ? '' : 's'}, {parsed.rejectedAssets} unsafe or damaged asset{parsed.rejectedAssets === 1 ? '' : 's'}
                  </dd>
                </>
              )}
            </dl>
            <Segmented<RestoreMode>
              label="How to restore"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'merge', label: 'Merge: add as copies' },
                { value: 'replace', label: 'Replace: move my designs to the trash first' },
              ]}
            />
            <p className="text-xs text-fg-2">
              {mode === 'merge'
                ? 'Your current designs stay; restored designs are added as new copies.'
                : `Your ${existing} current design${existing === 1 ? '' : 's'} will be moved to the trash (restorable), then the file’s designs are added.`}{' '}
              Brand kits with a name you already use are skipped.
            </p>
          </div>
        )}
        {message && (
          <p role={message.kind === 'error' ? 'alert' : 'status'} className={message.kind === 'error' ? 'text-[13px] text-err' : 'text-[13px] text-ok-fg'}>
            {message.text}
          </p>
        )}
      </div>
    </AppDialog>
  );
}
