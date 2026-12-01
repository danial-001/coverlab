import {
  CircleHelp,
  Download,
  Grid3x3,
  LayoutGrid,
  Moon,
  MoreHorizontal,
  PanelLeft,
  PanelRight,
  Redo2,
  Share2,
  Stamp,
  Sun,
  Undo2,
  Upload,
  Eye,
} from 'lucide-react';
import { useState } from 'react';
import { SIZE_IDS, SIZES, type SizeId } from '../engine/sizes';
import { useEditor } from '../store/editor';
import { Button, cx, IconButton, Menu, menuContent, MenuItem, menuSeparator, Tip } from './primitives';
import { RadioGroup } from './RadioGroup';
import { useMedia, useUi } from './state';

export function TopBar() {
  const current = useEditor((s) => s.current);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const showGuides = useEditor((s) => s.showGuides);
  const { undo, redo, toggleGuides, set } = useEditor.getState();
  const ui = useUi();
  const wide = useMedia('(min-width: 768px)');
  const roomy = useMedia('(min-width: 1180px)');

  return (
    <header className="relative z-10 flex h-14 min-w-0 items-center gap-1.5 border-b border-line bg-panel px-2 sm:px-3">
      <div className="flex min-w-0 shrink items-center gap-2">
        <Logo />
        <span className="hidden font-semibold tracking-tight lg:inline">CoverLab</span>
        {wide && (
          <IconButton
            label={ui.leftOpen ? 'Hide library' : 'Show library'}
            shortcut="["
            pressed={ui.leftOpen}
            onClick={() => ui.setPanels({ leftOpen: !ui.leftOpen, ...(window.innerWidth < 1024 ? { rightOpen: false } : {}) })}
          >
            <PanelLeft size={18} />
          </IconButton>
        )}
        {current && <DesignName />}
      </div>

      <div className="mx-auto flex min-w-0 items-center gap-1.5">
        {current && <SizeSwitcher value={current.sizeId} onChange={(v) => set('sizeId', v)} />}
        {wide && (
          <IconButton
            label={ui.view === 'all' ? 'Back to editor' : 'All sizes'}
            shortcut="A"
            pressed={ui.view === 'all'}
            onClick={() => useUi.setState({ view: ui.view === 'all' ? 'editor' : 'all' })}
          >
            <LayoutGrid size={18} />
          </IconButton>
        )}
      </div>

      <div className="flex min-w-0 shrink-0 items-center gap-0.5">
        {wide && (
          <>
            <IconButton label="Undo" shortcut="Ctrl+Z" onClick={undo} disabled={!canUndo}>
              <Undo2 size={18} />
            </IconButton>
            <IconButton label="Redo" shortcut="Ctrl+Shift+Z" onClick={redo} disabled={!canRedo}>
              <Redo2 size={18} />
            </IconButton>
            <IconButton label="Guides" shortcut="G" onClick={toggleGuides} pressed={showGuides}>
              <Grid3x3 size={18} />
            </IconButton>
          </>
        )}
        {roomy ? (
          <>
            <IconButton label={ui.uiTheme === 'dark' ? 'Light interface' : 'Dark interface'} onClick={() => ui.setUiTheme(ui.uiTheme === 'dark' ? 'light' : 'dark')}>
              {ui.uiTheme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </IconButton>
            <IconButton label="Help and shortcuts" shortcut="?" onClick={() => ui.setDialog('help')}>
              <CircleHelp size={18} />
            </IconButton>
            <div className="mx-1 h-6 w-px bg-line" />
            <Button variant="ghost" size="sm" icon={<Stamp size={16} aria-hidden="true" />} onClick={() => ui.setDialog('brand')}>
              Brand kits
            </Button>
            <Button variant="ghost" size="sm" icon={<Share2 size={16} aria-hidden="true" />} onClick={() => ui.setDialog('share')}>
              Share
            </Button>
          </>
        ) : (
          <OverflowMenu />
        )}
        {wide && (
          <IconButton
            label={ui.rightOpen ? 'Hide inspector' : 'Show inspector'}
            shortcut="]"
            pressed={ui.rightOpen}
            onClick={() => ui.setPanels({ rightOpen: !ui.rightOpen, ...(window.innerWidth < 1024 ? { leftOpen: false } : {}) })}
          >
            <PanelRight size={18} />
          </IconButton>
        )}
        <Tip label={<span>Export <kbd className="ml-1 font-mono text-fg-2">Ctrl+E</kbd></span>}>
          <Button
            variant="primary"
            size="sm"
            className="ml-1"
            disabled={!current || !ui.fonts}
            onClick={() => ui.setDialog('export')}
            icon={<Download size={16} aria-hidden="true" />}
            aria-label="Export"
          >
            <span className="hidden sm:inline">Export</span>
          </Button>
        </Tip>
      </div>
    </header>
  );
}

function OverflowMenu() {
  const ui = useUi();
  return (
    <Menu.Root>
      <Tip label="More">
        <Menu.Trigger asChild>
          <button type="button" aria-label="More actions" className="ui-transition inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-ctl)] text-fg-2 hover:bg-raised hover:text-fg">
            <MoreHorizontal size={18} />
          </button>
        </Menu.Trigger>
      </Tip>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={6} collisionPadding={8} className={menuContent}>
          <MenuItem icon={<Stamp size={14} />} onSelect={() => ui.setDialog('brand')}>
            Brand kits
          </MenuItem>
          <MenuItem icon={<Share2 size={14} />} onSelect={() => ui.setDialog('share')}>
            Share
          </MenuItem>
          <MenuItem icon={<Eye size={14} />} onSelect={() => ui.setDialog('context')}>
            Preview in context
          </MenuItem>
          <MenuItem icon={<Upload size={14} />} onSelect={() => ui.setDialog('restore')}>
            Restore or import…
          </MenuItem>
          <Menu.Separator className={menuSeparator} />
          <MenuItem icon={ui.uiTheme === 'dark' ? <Sun size={14} /> : <Moon size={14} />} onSelect={() => ui.setUiTheme(ui.uiTheme === 'dark' ? 'light' : 'dark')}>
            {ui.uiTheme === 'dark' ? 'Light interface' : 'Dark interface'}
          </MenuItem>
          <MenuItem icon={<CircleHelp size={14} />} onSelect={() => ui.setDialog('help')}>
            Help and shortcuts
          </MenuItem>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

/** Editable design name with the real save status next to it. */
function DesignName() {
  const current = useEditor((s) => s.current)!;
  const save = useEditor((s) => s.saveState);
  const set = useEditor((s) => s.set);
  const [focused, setFocused] = useState(false);
  const status = save.status === 'error' ? 'Not saved' : save.status === 'saving' ? 'Saving…' : 'Saved';
  return (
    <div className="hidden min-w-0 items-center gap-2 lg:flex">
      <label className="min-w-0">
        <span className="sr-only">Design name</span>
        <input
          value={current.name}
          onChange={(e) => set('name', e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          title={current.name}
          aria-label="Design name"
          className={cx(
            'ui-transition h-8 w-[clamp(8rem,18vw,16rem)] min-w-0 truncate rounded-md border border-transparent bg-transparent px-2 text-sm font-medium text-fg hover:border-line focus:border-select focus:bg-sunken focus:outline-none',
            focused && 'bg-sunken',
          )}
        />
      </label>
      <Tip label={save.message ?? (save.status === 'saved' ? 'Saved in this browser' : 'Writing to browser storage')}>
        <span
          role="status"
          data-testid="save-status"
          className={cx('shrink-0 font-mono text-[11px]', save.status === 'error' ? 'text-err' : 'text-fg-2')}
        >
          {status}
        </span>
      </Tip>
    </div>
  );
}

function Logo() {
  return (
    <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
      <rect width="32" height="32" rx="7" fill="#22252C" />
      <rect x="7" y="9" width="18" height="14" rx="2" fill="none" stroke="#F3F4F6" strokeWidth="2" />
      <rect x="7" y="9" width="8" height="2.5" fill="#F47B5B" />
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
      className="flex min-w-0 rounded-[var(--radius-ctl)] bg-sunken p-0.5"
      itemClassName={(sel) =>
        cx(
          'ui-transition flex items-center gap-1 rounded-[6px] px-1.5 py-1 text-sm sm:gap-1.5 sm:px-2.5',
          sel ? 'bg-panel text-fg shadow-sm ring-1 ring-line-strong' : 'text-fg-2 hover:text-fg',
        )
      }
      options={SIZE_IDS.map((id, i) => ({
        value: id,
        label: `${SIZES[id].ratioLabel}, ${SIZES[id].width} by ${SIZES[id].height}, ${SIZES[id].use} (shortcut ${i + 1})`,
        content: (
          <>
            <span className="hidden min-[400px]:inline-flex">
              <RatioGlyph id={id} />
            </span>
            <span className="font-mono text-xs">{SIZES[id].ratioLabel}</span>
          </>
        ),
      }))}
    />
  );
}
