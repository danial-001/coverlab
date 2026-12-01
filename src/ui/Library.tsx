import * as Tabs from '@radix-ui/react-tabs';
import { ArchiveRestore, Copy, Download, FolderInput, MoreHorizontal, Pencil, Plus, Search, Trash2, Upload, Wand2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { DIRECTIONS, PRESETS, type Direction } from '../data/presets';
import { LAYOUT_NAMES, type Design } from '../engine/design';
import { SIZES } from '../engine/sizes';
import { download, slugify } from '../render/export';
import { createBackup } from '../store/backup';
import { trashedDesigns, useEditor, visibleDesigns } from '../store/editor';
import { Button, cx, inputClass, Menu, menuContent, MenuItem, menuLabel, menuSeparator, tabList, tabTrigger } from './primitives';
import { Thumb } from './Thumb';
import { useUi } from './state';

/** Left panel on desktop; also rendered inside the phone "Templates" sheet. */
export function Library({ inSheet }: { inSheet?: boolean }) {
  const tab = useUi((s) => s.libraryTab);
  return (
    <aside
      aria-label="Library"
      className={cx('relative flex h-full min-h-0 min-w-0 flex-col bg-panel', !inSheet && 'border-r border-line')}
    >
      <Tabs.Root value={tab} onValueChange={(v) => useUi.setState({ libraryTab: v as 'templates' | 'designs' })} className="flex min-h-0 flex-1 flex-col">
        <Tabs.List className={tabList} aria-label="Library sections">
          <Tabs.Trigger value="designs" className={tabTrigger}>
            My designs
          </Tabs.Trigger>
          <Tabs.Trigger value="templates" className={tabTrigger}>
            Templates
          </Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="designs" className="flex min-h-0 flex-1 flex-col focus:outline-none">
          <MyDesigns />
        </Tabs.Content>
        <Tabs.Content value="templates" className="flex min-h-0 flex-1 flex-col focus:outline-none">
          <Templates />
        </Tabs.Content>
      </Tabs.Root>
    </aside>
  );
}

function SearchBox({ value, onChange, label }: { value: string; onChange(v: string): void; label: string }) {
  return (
    <div className="relative">
      <Search size={14} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-fg-2" aria-hidden="true" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} aria-label={label} className={cx(inputClass, 'pl-8')} />
    </div>
  );
}

function Templates() {
  const [q, setQ] = useState('');
  const [dir, setDir] = useState<Direction | 'all'>('all');
  const current = useEditor((s) => s.current);
  const { newFromPreset, applyPreset } = useEditor.getState();
  const list = PRESETS.filter(
    (p) => (dir === 'all' || p.direction === dir) && (q.trim() === '' || `${p.design.name} ${p.direction} ${LAYOUT_NAMES[p.design.layoutId]}`.toLowerCase().includes(q.toLowerCase())),
  );
  return (
    <>
      <div className="space-y-2.5 border-b border-line p-3">
        <SearchBox value={q} onChange={setQ} label="Search templates" />
        <div role="group" aria-label="Filter by direction" className="flex flex-wrap gap-1">
          {[{ id: 'all' as const, name: 'All' }, ...DIRECTIONS].map((d) => (
            <button
              key={d.id}
              type="button"
              aria-pressed={dir === d.id}
              onClick={() => setDir(d.id)}
              className={cx(
                'ui-transition rounded-full border px-2.5 py-0.5 text-xs',
                dir === d.id ? 'border-accent bg-accent-soft text-accent-fg' : 'border-line text-fg-2 hover:border-line-strong hover:text-fg',
              )}
            >
              {d.name}
            </button>
          ))}
        </div>
      </div>
      <ul className="scroll-panel relative min-h-0 flex-1 space-y-3 overflow-y-auto p-3" aria-label="Templates">
        {list.length === 0 && <li className="px-1 py-6 text-center text-sm text-fg-2">No templates match “{q}”.</li>}
        {list.map((p) => {
          const preview = { ...p.design, id: p.id, createdAt: 0, updatedAt: 0 } as Design;
          return (
            <li key={p.id} className="group rounded-lg border border-line bg-sunken p-2 hover:border-line-strong">
              <button type="button" onClick={() => void newFromPreset(p.id)} className="block w-full text-left" aria-label={`New design from ${p.design.name} template`}>
                <Thumb design={preview} sizeId="og" />
              </button>
              <div className="mt-2 flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium">{p.design.name}</p>
                  <p className="truncate text-[11px] text-fg-2">
                    {DIRECTIONS.find((d) => d.id === p.direction)!.name} · {LAYOUT_NAMES[p.design.layoutId]}
                  </p>
                </div>
                <Button size="sm" variant="secondary" onClick={() => void newFromPreset(p.id)} aria-label={`Use ${p.design.name}`}>
                  Use
                </Button>
                <Menu.Root>
                  <Menu.Trigger asChild>
                    <button type="button" aria-label={`More options for ${p.design.name}`} className="rounded-md p-1.5 text-fg-2 hover:bg-raised hover:text-fg">
                      <MoreHorizontal size={16} />
                    </button>
                  </Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Content align="end" sideOffset={4} collisionPadding={8} className={menuContent}>
                      <MenuItem icon={<Plus size={14} />} onSelect={() => void newFromPreset(p.id)}>
                        New design from this template
                      </MenuItem>
                      <MenuItem
                        icon={<Wand2 size={14} />}
                        disabled={!current}
                        onSelect={() => {
                          applyPreset(p.id);
                          useUi.getState().showToast({ text: `Applied the ${p.design.name} look. Your text is unchanged.`, action: { label: 'Undo', run: () => useEditor.getState().undo() } });
                        }}
                      >
                        Apply look to current design
                      </MenuItem>
                    </Menu.Content>
                  </Menu.Portal>
                </Menu.Root>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

const TRASH = '__trash__';

function MyDesigns() {
  const designs = useEditor((s) => s.designs);
  const currentId = useEditor((s) => s.current?.id);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<string>('all');
  const [editing, setEditing] = useState<{ id: string; kind: 'rename' | 'collection'; value: string } | null>(null);
  const ed = useEditor.getState();
  const collections = useMemo(() => [...new Set(visibleDesigns(designs).map((d) => d.collection).filter((c): c is string => !!c))].sort(), [designs]);
  const trash = trashedDesigns(designs);
  const inTrash = filter === TRASH;
  const base = inTrash ? trash : visibleDesigns(designs).filter((d) => filter === 'all' || d.collection === filter);
  const needle = q.trim().toLowerCase();
  const list = needle
    ? base.filter((d) => `${d.name} ${d.content.title} ${d.content.eyebrow} ${d.collection ?? ''}`.toLowerCase().includes(needle))
    : base;

  function commitEdit() {
    if (!editing) return;
    if (editing.kind === 'rename') ed.rename(editing.id, editing.value.trim() || 'Untitled');
    else ed.moveToCollection(editing.id, editing.value);
    setEditing(null);
  }

  async function trashDesign(d: Design) {
    await ed.remove(d.id);
    useUi.getState().showToast({ text: `Moved “${d.name}” to the trash.`, action: { label: 'Undo', run: () => void useEditor.getState().restore(d.id) } });
  }

  async function downloadBundle(d: Design) {
    download(await createBackup([d.id]), `${slugify(d.name)}.coverlab.json`);
  }

  return (
    <>
      <div className="space-y-2 border-b border-line p-3">
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <SearchBox value={q} onChange={setQ} label="Search designs" />
          </div>
          <NewMenu />
        </div>
        <label className="flex items-center gap-2 text-xs text-fg-2">
          <span className="shrink-0">Show</span>
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className={cx(inputClass, 'h-8 py-0 text-[13px]')} aria-label="Show collection">
            <option value="all">All designs ({visibleDesigns(designs).length})</option>
            {collections.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
            <option value={TRASH}>Trash ({trash.length})</option>
          </select>
        </label>
      </div>
      <ul className="scroll-panel relative min-h-0 flex-1 space-y-1 overflow-y-auto p-2" aria-label={inTrash ? 'Trash' : 'Designs'}>
        {list.length === 0 && (
          <li className="px-2 py-8 text-center text-sm text-fg-2">{inTrash ? 'The trash is empty.' : needle ? `No designs match “${q}”.` : 'No designs in this collection.'}</li>
        )}
        {list.map((d) => {
          const active = d.id === currentId && !inTrash;
          if (editing?.id === d.id) {
            return (
              <li key={d.id} className="rounded-lg bg-raised p-2">
                <label className="mb-1 block text-xs text-fg-2" htmlFor={`edit-${d.id}`}>
                  {editing.kind === 'rename' ? 'Rename design' : 'Collection name (empty to remove)'}
                </label>
                <input
                  id={`edit-${d.id}`}
                  autoFocus
                  value={editing.value}
                  list={editing.kind === 'collection' ? 'collection-names' : undefined}
                  onChange={(e) => setEditing({ ...editing, value: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitEdit();
                    if (e.key === 'Escape') setEditing(null);
                  }}
                  className={inputClass}
                />
                <datalist id="collection-names">
                  {collections.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
                <div className="mt-2 flex justify-end gap-1.5">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                  <Button size="sm" variant="primary" onClick={commitEdit}>
                    Save
                  </Button>
                </div>
              </li>
            );
          }
          return (
            <li key={d.id} className={cx('group flex items-center gap-2 rounded-lg p-1.5', active ? 'bg-raised ring-1 ring-line-strong' : 'hover:bg-raised')}>
              <button
                type="button"
                onClick={() => !inTrash && void ed.open(d.id)}
                aria-current={active ? 'true' : undefined}
                disabled={inTrash}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left disabled:cursor-default"
              >
                <span className="flex h-11 w-16 shrink-0 items-center justify-center">
                  <Thumb design={d} className={SIZES[d.sizeId].height > SIZES[d.sizeId].width ? 'h-full' : 'w-full'} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium">{d.name || 'Untitled'}</span>
                  <span className="block truncate font-mono text-[11px] text-fg-2">
                    {LAYOUT_NAMES[d.layoutId]} · {SIZES[d.sizeId].ratioLabel}
                    {d.collection ? ` · ${d.collection}` : ''}
                  </span>
                </span>
              </button>
              <Menu.Root>
                <Menu.Trigger asChild>
                  <button
                    type="button"
                    aria-label={`Actions for ${d.name}`}
                    className="shrink-0 rounded-md p-1.5 text-fg-2 opacity-70 group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-panel hover:text-fg data-[state=open]:opacity-100"
                  >
                    <MoreHorizontal size={16} />
                  </button>
                </Menu.Trigger>
                <Menu.Portal>
                  <Menu.Content align="end" sideOffset={4} collisionPadding={8} className={menuContent}>
                    {inTrash ? (
                      <>
                        <MenuItem icon={<ArchiveRestore size={14} />} onSelect={() => void ed.restore(d.id)}>
                          Restore
                        </MenuItem>
                        <Menu.Separator className={menuSeparator} />
                        <MenuItem danger icon={<Trash2 size={14} />} onSelect={() => void ed.deleteForever(d.id)}>
                          Delete forever
                        </MenuItem>
                      </>
                    ) : (
                      <>
                        <MenuItem icon={<Pencil size={14} />} onSelect={() => setEditing({ id: d.id, kind: 'rename', value: d.name })}>
                          Rename
                        </MenuItem>
                        <MenuItem icon={<Copy size={14} />} onSelect={() => void ed.duplicate(d.id)}>
                          Duplicate
                        </MenuItem>
                        <MenuItem icon={<FolderInput size={14} />} onSelect={() => setEditing({ id: d.id, kind: 'collection', value: d.collection ?? '' })}>
                          {d.collection ? 'Change collection…' : 'Add to collection…'}
                        </MenuItem>
                        <MenuItem icon={<Download size={14} />} onSelect={() => void downloadBundle(d)}>
                          Download design file
                        </MenuItem>
                        <Menu.Separator className={menuSeparator} />
                        <MenuItem danger icon={<Trash2 size={14} />} onSelect={() => void trashDesign(d)}>
                          Move to trash
                        </MenuItem>
                      </>
                    )}
                  </Menu.Content>
                </Menu.Portal>
              </Menu.Root>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-1.5 border-t border-line p-2.5">
        {inTrash ? (
          <Button size="sm" variant="danger" disabled={trash.length === 0} onClick={() => void ed.emptyTrash()} icon={<Trash2 size={14} aria-hidden="true" />}>
            Empty trash
          </Button>
        ) : (
          <>
            <Button size="sm" variant="ghost" onClick={() => void backupAll()} icon={<Download size={14} aria-hidden="true" />}>
              Back up all
            </Button>
            <Button size="sm" variant="ghost" onClick={() => useUi.getState().setDialog('restore')} icon={<Upload size={14} aria-hidden="true" />}>
              Restore…
            </Button>
          </>
        )}
        <p className="w-full px-1 text-[11px] leading-relaxed text-fg-2">Saved in this browser only. Nothing is uploaded.</p>
      </div>
    </>
  );
}

async function backupAll() {
  const blob = await createBackup();
  download(blob, `coverlab-backup-${new Date().toISOString().slice(0, 10)}.json`);
  useUi.getState().showToast({ text: 'Backup downloaded. Keep it somewhere safe.' });
}

function NewMenu() {
  const { newDesign } = useEditor.getState();
  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <Button size="md" variant="primary" icon={<Plus size={16} aria-hidden="true" />} aria-label="New">
          New
        </Button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={6} collisionPadding={8} className={menuContent} aria-label="New design">
          <MenuItem icon={<Plus size={14} />} onSelect={() => void newDesign()}>
            Blank design
          </MenuItem>
          <Menu.Separator className={menuSeparator} />
          <Menu.Label className={menuLabel}>From a template</Menu.Label>
          {PRESETS.slice(0, 6).map((p) => (
            <MenuItem key={p.id} onSelect={() => void useEditor.getState().newFromPreset(p.id)}>
              {p.design.name}
            </MenuItem>
          ))}
          <MenuItem onSelect={() => useUi.setState({ libraryTab: 'templates', leftOpen: true })}>All templates…</MenuItem>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
