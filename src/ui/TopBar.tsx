import { Grid3x3, Redo2, Undo2 } from 'lucide-react';
import { SIZE_IDS, SIZES, type SizeId } from '../engine/sizes';
import { useEditor } from '../store/editor';
import { RadioGroup } from './RadioGroup';
import { BrandKitPopover } from './BrandKitPopover';
import { ExportPopover } from './ExportPopover';
import { SharePopover } from './SharePopover';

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
        <div className="mx-1 hidden h-6 w-px bg-hair md:block" />
        <BrandKitPopover />
        <SharePopover />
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
