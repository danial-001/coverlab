import * as Popover from '@radix-ui/react-popover';
import { Download, Grid3x3, Redo2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { SIZE_IDS, SIZES, type SizeId } from '../engine/sizes';
import {
  download,
  exportDesign,
  exportFilename,
  exportPixelSize,
  type ExportFormat,
  type ExportScale,
} from '../render/export';
import { useEditor } from '../store/editor';
import { RadioGroup } from './RadioGroup';
import { useScene, useUi } from './state';

export function TopBar() {
  const current = useEditor((s) => s.current);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const showGuides = useEditor((s) => s.showGuides);
  const { undo, redo, toggleGuides, set } = useEditor.getState();

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-hair bg-panel px-3 md:px-4">
      <div className="flex items-center gap-2">
        <Logo />
        <span className="hidden font-semibold tracking-tight sm:inline">CoverLab</span>
      </div>
      <div className="mx-1 hidden h-6 w-px bg-hair md:block" />
      {current && (
        <label className="hidden min-w-0 md:block">
          <span className="sr-only">Design name</span>
          <input
            value={current.name}
            onChange={(e) => set('name', e.target.value)}
            className="w-56 truncate rounded px-2 py-1 text-sm hover:bg-paste focus:bg-white"
          />
        </label>
      )}

      <div className="mx-auto min-w-0">{current && <SizeSwitcher value={current.sizeId} onChange={(v) => set('sizeId', v)} />}</div>

      <div className="flex items-center gap-1">
        <IconButton label="Undo (Ctrl+Z)" onClick={undo} disabled={!canUndo} className="hidden md:inline-flex">
          <Undo2 size={18} />
        </IconButton>
        <IconButton label="Redo (Ctrl+Shift+Z)" onClick={redo} disabled={!canRedo} className="hidden md:inline-flex">
          <Redo2 size={18} />
        </IconButton>
        <IconButton label="Show guides (G)" onClick={toggleGuides} pressed={showGuides} className="hidden md:inline-flex">
          <Grid3x3 size={18} />
        </IconButton>
        <ExportPopover />
      </div>
    </header>
  );
}

function Logo() {
  return (
    <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#17171C" />
      <rect x="7" y="9" width="18" height="14" rx="2" fill="none" stroke="#F5F3EE" strokeWidth="2" />
      <rect x="7" y="9" width="8" height="2.5" fill="#E8481C" />
    </svg>
  );
}

function RatioGlyph({ id }: { id: SizeId }) {
  const s = SIZES[id];
  const max = 14;
  const w = s.width >= s.height ? max : (max * s.width) / s.height;
  const h = s.height >= s.width ? max : (max * s.height) / s.width;
  return (
    <svg width={max} height={max} viewBox={`0 0 ${max} ${max}`} aria-hidden="true">
      <rect x={(max - w) / 2 + 0.75} y={(max - h) / 2 + 0.75} width={w - 1.5} height={h - 1.5} rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

export function SizeSwitcher({ value, onChange }: { value: SizeId; onChange(v: SizeId): void }) {
  return (
    <RadioGroup
      label="Canvas size"
      value={value}
      onChange={onChange}
      className="flex rounded-lg border border-hair bg-paste p-0.5"
      itemClassName={(sel) =>
        `flex items-center gap-1 rounded-md px-1.5 py-1 text-sm sm:gap-1.5 sm:px-2.5 ${
          sel ? 'bg-white text-ink shadow-sm ring-1 ring-signal/60' : 'text-muted hover:text-ink'
        }`
      }
      options={SIZE_IDS.map((id, i) => ({
        value: id,
        label: `${SIZES[id].ratioLabel}, ${SIZES[id].width} by ${SIZES[id].height}, ${SIZES[id].use} (shortcut ${i + 1})`,
        content: (
          <>
            <RatioGlyph id={id} />
            <span className="font-mono text-xs">{SIZES[id].ratioLabel}</span>
          </>
        ),
      }))}
    />
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  pressed,
  className = '',
  children,
}: {
  label: string;
  onClick(): void;
  disabled?: boolean;
  pressed?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={`h-9 w-9 items-center justify-center rounded-md text-ink hover:bg-paste disabled:opacity-35 disabled:hover:bg-transparent ${
        pressed ? 'bg-paste text-signal' : ''
      } ${className}`}
    >
      {children}
    </button>
  );
}

function ExportPopover() {
  const open = useUi((s) => s.exportOpen);
  const setOpen = useUi((s) => s.setExportOpen);
  const current = useEditor((s) => s.current);
  const scene = useScene(current);
  const fonts = useUi((s) => s.fonts);
  const [format, setFormat] = useState<ExportFormat>('png');
  const [scale, setScale] = useState<ExportScale>(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const warnings = scene?.warnings.filter((w) => w.severity === 'warning').length ?? 0;

  async function run() {
    if (!current || !fonts) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await useEditor.getState().getImageBlob();
      const out = await exportDesign(current, fonts, blob, format, scale);
      download(out.blob, out.filename);
      useUi.getState().announce(`Exported ${out.filename}`);
      setOpen(false);
    } catch (e) {
      setError(
        format === 'png'
          ? 'PNG export failed in this browser. Try again, or export SVG instead.'
          : `Export failed: ${(e as Error).message}`,
      );
    } finally {
      setBusy(false);
    }
  }

  const px = current ? exportPixelSize(current, format, scale) : null;

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          disabled={!current || !fonts}
          className="ml-1 inline-flex h-9 shrink-0 items-center gap-2 rounded-md bg-ink px-2.5 sm:px-3.5 text-sm font-medium text-white hover:bg-ink/90 disabled:opacity-50"
        >
          <Download size={16} aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Export</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="z-50 w-80 rounded-xl border border-hair bg-panel p-4 shadow-xl"
          aria-label="Export"
        >
          <h2 className="mb-3 text-sm font-semibold">Export</h2>
          <div className="space-y-3">
            <Field label="Format">
              <RadioGroup<ExportFormat>
                label="Format"
                value={format}
                onChange={setFormat}
                className="flex gap-1"
                itemClassName={segment}
                options={[
                  { value: 'png', label: 'PNG', content: 'PNG' },
                  { value: 'svg', label: 'SVG', content: 'SVG' },
                ]}
              />
            </Field>
            <Field label="Scale">
              <RadioGroup
                label="Scale"
                value={String(scale) as '1' | '2'}
                onChange={(v) => setScale(Number(v) as ExportScale)}
                className="flex gap-1"
                itemClassName={segment}
                options={[
                  { value: '1', label: '1×', content: '1×', disabled: format === 'svg' },
                  { value: '2', label: '2×', content: '2×', disabled: format === 'svg' },
                ]}
              />
            </Field>
            {px && current && (
              <dl className="rounded-md bg-paste px-3 py-2 font-mono text-xs text-muted">
                <div className="flex justify-between">
                  <dt>Pixels</dt>
                  <dd className="text-ink">
                    {px.width} × {px.height}
                    {format === 'svg' ? ' (vector)' : ''}
                  </dd>
                </div>
                <div className="mt-1 truncate" title={exportFilename(current, format, scale)}>
                  {exportFilename(current, format, scale)}
                </div>
              </dl>
            )}
            {warnings > 0 && (
              <p className="rounded-md bg-warn-bg px-3 py-2 text-xs text-warn-fg">
                {warnings} check{warnings === 1 ? '' : 's'} still open. You can export anyway.
              </p>
            )}
            {error && (
              <p role="alert" className="text-xs text-err">
                {error}
              </p>
            )}
            <button
              type="button"
              onClick={run}
              disabled={busy}
              className="w-full rounded-md bg-ink py-2 text-sm font-medium text-white hover:bg-ink/90 disabled:opacity-60"
            >
              {busy ? 'Exporting…' : `Download ${format.toUpperCase()}`}
            </button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const segment = (sel: boolean) =>
  `rounded-md border px-3 py-1 text-sm disabled:opacity-40 ${
    sel ? 'border-ink bg-ink text-white' : 'border-hair bg-white text-ink hover:border-muted'
  }`;

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-xs font-medium text-muted">{label}</span>
      {children}
    </div>
  );
}
