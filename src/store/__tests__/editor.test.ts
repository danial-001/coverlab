import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SAMPLES } from '../../data/samples';
import { flushSaves, trashedDesigns, useEditor, visibleDesigns } from '../editor';
import { memoryPersistence, type Persistence } from '../persistence';
import type { Design } from '../../engine/design';

let p: Persistence;
const st = () => useEditor.getState();

beforeEach(async () => {
  vi.useRealTimers();
  p = memoryPersistence();
  useEditor.setState({ ready: false, designs: [], current: null, past: [], future: [], imageUrls: {}, customFonts: [], kits: { kits: [], defaultId: null } });
  await st().init(p, true);
});

describe('editor store', () => {
  it('seeds the samples on first run, launch sample first', async () => {
    expect(st().designs).toHaveLength(SAMPLES.length);
    expect(st().current?.name).toBe('Project 1 of 50: CoverLab');
    expect(await p.loadDesigns()).toHaveLength(SAMPLES.length);
  });

  it('undoes and redoes edits', () => {
    const original = st().current!.content.title;
    st().set('themeId', 'paper');
    st().set('sizeId', 'square');
    expect(st().current!.sizeId).toBe('square');
    st().undo();
    expect(st().current!.sizeId).toBe('og');
    expect(st().current!.themeId).toBe('paper');
    st().undo();
    expect(st().current!.themeId).toBe('ink');
    st().redo();
    expect(st().current!.themeId).toBe('paper');
    expect(st().current!.content.title).toBe(original);
  });

  it('coalesces rapid typing in one field into one undo step', () => {
    const original = st().current!.content.title;
    for (const ch of ['H', 'He', 'Hel', 'Hell', 'Hello']) st().setField('title', ch);
    expect(st().past).toHaveLength(1);
    st().undo();
    expect(st().current!.content.title).toBe(original);
  });

  it('does not coalesce edits to different fields', () => {
    st().setField('title', 'A');
    st().setField('subtitle', 'B');
    expect(st().past).toHaveLength(2);
  });

  it('a new edit clears the redo stack', () => {
    st().set('themeId', 'paper');
    st().undo();
    expect(st().future).toHaveLength(1);
    st().set('themeId', 'forest');
    expect(st().future).toHaveLength(0);
  });

  it('switching layout keeps every field', () => {
    const before = structuredClone(st().current!.content);
    st().set('layoutId', 'quote');
    st().set('layoutId', 'number');
    expect(st().current!.content).toEqual(before);
  });

  it('autosaves edits', async () => {
    st().setField('title', 'Saved title');
    await flushSaves();
    const saved = (await p.loadDesigns()).find((d) => (d as Design).id === st().current!.id) as Design | undefined;
    expect(saved?.content.title).toBe('Saved title');
  });

  it('duplicates and opens the copy', async () => {
    const id = st().current!.id;
    await st().duplicate(id);
    expect(st().designs).toHaveLength(SAMPLES.length + 1);
    expect(st().current!.id).not.toBe(id);
    expect(st().current!.name).toMatch(/\(copy\)$/);
  });

  it('deleting moves a design to the trash; it can be restored or deleted for good', async () => {
    const first = st().current!.id;
    await st().remove(first);
    expect(visibleDesigns(st().designs).some((d) => d.id === first)).toBe(false);
    expect(trashedDesigns(st().designs).map((d) => d.id)).toEqual([first]);
    expect(st().current!.id).not.toBe(first);
    await flushSaves();
    expect(((await p.loadDesigns()).find((d) => (d as Design).id === first) as Design).deletedAt).not.toBeNull();

    await st().restore(first);
    expect(visibleDesigns(st().designs).some((d) => d.id === first)).toBe(true);

    await st().remove(first);
    await st().deleteForever(first);
    expect(st().designs.some((d) => d.id === first)).toBe(false);
    expect((await p.loadDesigns()).some((d) => (d as Design).id === first)).toBe(false);
  });

  it('trashing the last visible design creates a blank one; empty trash removes the rest', async () => {
    for (const d of visibleDesigns(st().designs)) await st().remove(d.id);
    expect(visibleDesigns(st().designs)).toHaveLength(1);
    expect(st().current!.name).toBe('Untitled cover');
    await st().emptyTrash();
    expect(trashedDesigns(st().designs)).toHaveLength(0);
  });

  it('renames and groups designs that are not open, without touching undo history', async () => {
    const other = visibleDesigns(st().designs)[2]!;
    st().rename(other.id, 'Renamed');
    st().moveToCollection(other.id, '  Launch posts ');
    const d = st().designs.find((x) => x.id === other.id)!;
    expect([d.name, d.collection]).toEqual(['Renamed', 'Launch posts']);
    expect(st().past).toHaveLength(0);
    st().moveToCollection(other.id, '');
    expect(st().designs.find((x) => x.id === other.id)!.collection).toBeNull();
  });

  it('rejects files whose contents are not an accepted image', async () => {
    const gif = await st().setImage(new File(['GIF89a'], 'x.gif', { type: 'image/gif' }));
    expect(gif).toMatch(/not a PNG, JPEG, or WebP image/);
    const misnamed = await st().setImage(new File(['plain text'], 'photo.png', { type: 'image/png' }));
    expect(misnamed).toMatch(/not a PNG, JPEG, or WebP image/);
    const unsafe = await st().setLogo(
      new File(['<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1" onload="x()"></svg>'], 'l.svg', { type: 'image/svg+xml' }),
    );
    expect(unsafe).toMatch(/event handler/);
  });

  it('brand kits: add from current, set default for new designs, apply as one undo step', async () => {
    st().set('themeId', 'mint');
    const id = (await st().addKit('Studio', true))!;
    await st().updateKit(id, { author: 'Kit Author', accent: '#3B82F6' });
    expect(st().kits.defaultId).toBe(id);
    await flushSaves();
    expect(await p.getSetting('brandKits')).toMatchObject({ defaultId: id, kits: [{ name: 'Studio', themeId: 'mint' }] });

    await st().newDesign();
    expect(st().current).toMatchObject({ themeId: 'mint', accent: '#3B82F6' });
    expect(st().current!.content.author).toBe('Kit Author');

    await st().setDefaultKit(null);
    await st().newDesign();
    expect(st().current!.themeId).toBe('ink');

    const before = structuredClone(st().current!);
    st().applyKit(id);
    expect(st().current!.themeId).toBe('mint');
    expect(st().current!.content.title).toBe(before.content.title);
    st().undo();
    expect(st().current!.themeId).toBe(before.themeId);
    await st().deleteKit(id);
    expect(st().kits.kits).toHaveLength(0);
  });

  it('migrates the v1.1 single brand kit on load', async () => {
    const q = memoryPersistence();
    await q.setSetting('brandKit', { author: 'Legacy', themeId: 'paper', fontPairId: 'editorial', accent: null, customFont: null, logo: null, applyToNew: true });
    await st().init(q, true);
    expect(st().kits.kits[0]).toMatchObject({ name: 'Default', author: 'Legacy', themeId: 'paper' });
    expect(st().kits.defaultId).toBe(st().kits.kits[0]!.id);
  });

  it('presets: new from preset creates a design; apply keeps the current text', async () => {
    const title = st().current!.content.title;
    st().applyPreset('technical-launch');
    expect(st().current).toMatchObject({ themeId: 'carbon', decor: 'grid' });
    expect(st().current!.content.title).toBe(title);
    st().undo();
    expect(st().current!.decor).toBe('none');
    const n = st().designs.length;
    await st().newFromPreset('data-stats');
    expect(st().designs).toHaveLength(n + 1);
    expect(st().current).toMatchObject({ name: 'Release in numbers', layoutId: 'stats', layoutRevision: 2 });
  });

  it('per-size overrides can be set, cleared field by field, and reset', () => {
    st().setOverride('portrait', { density: 'compact', align: 'center' });
    expect(st().current!.overrides.portrait).toEqual({ density: 'compact', align: 'center' });
    st().setOverride('portrait', { density: null });
    expect(st().current!.overrides.portrait).toEqual({ align: 'center' });
    st().resetOverrides('portrait');
    expect(st().current!.overrides.portrait).toBeUndefined();
    st().undo();
    expect(st().current!.overrides.portrait).toEqual({ align: 'center' });
  });

  it('reports a failed save instead of claiming success', async () => {
    const failing = memoryPersistence();
    await st().init(failing, true);
    failing.saveDesign = async () => {
      throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
    };
    st().setField('title', 'Will not save');
    expect(st().saveState.status).toBe('saving');
    await flushSaves();
    expect(st().saveState).toMatchObject({ status: 'error', message: expect.stringMatching(/storage is full/) });
  });

  it('loads designs saved by v1 (missing the new fields)', async () => {
    const q = memoryPersistence();
    const v1 = { ...structuredClone(st().current!), id: 'old-one', updatedAt: 9e12 } as Partial<Design>;
    delete v1.logo;
    delete v1.customFont;
    v1.content = { title: 'From v1' } as Design['content'];
    await q.saveDesign(v1 as Design);
    await st().init(q, true);
    expect(st().current!.id).toBe('old-one');
    expect(st().current!.logo).toBeNull();
    expect(st().current!.content.items).toBe('');
    expect(st().current!.content.title).toBe('From v1');
  });
});

