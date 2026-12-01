import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SAMPLES } from '../../data/samples';
import { flushSaves, useEditor } from '../editor';
import { memoryPersistence, type Persistence } from '../persistence';
import type { Design } from '../../engine/design';

let p: Persistence;
const st = () => useEditor.getState();

beforeEach(async () => {
  vi.useRealTimers();
  p = memoryPersistence();
  useEditor.setState({ ready: false, designs: [], current: null, past: [], future: [], imageUrls: {}, customFonts: [] });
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

  it('removing the current design opens another; removing the last creates a blank one', async () => {
    const first = st().current!.id;
    await st().remove(first);
    expect(st().designs.some((d) => d.id === first)).toBe(false);
    expect(st().current).not.toBeNull();
    for (const d of [...st().designs]) await st().remove(d.id);
    expect(st().designs).toHaveLength(1);
    expect(st().current!.name).toBe('Untitled cover');
  });

  it('rejects unsupported image types', async () => {
    const err = await st().setImage(new File(['x'], 'x.gif', { type: 'image/gif' }));
    expect(err).toMatch(/PNG, JPEG, or WebP/);
  });

  it('applies the brand kit to new designs when enabled, and not when disabled', async () => {
    await st().setBrandKit({ author: 'Kit Author', themeId: 'mint', accent: '#3B82F6', applyToNew: true });
    await st().newDesign();
    expect(st().current).toMatchObject({ themeId: 'mint', accent: '#3B82F6' });
    expect(st().current!.content.author).toBe('Kit Author');
    expect(await p.getSetting('brandKit')).toMatchObject({ author: 'Kit Author' });
    await st().setBrandKit({ applyToNew: false });
    await st().newDesign();
    expect(st().current!.themeId).toBe('ink');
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

