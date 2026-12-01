import { beforeEach, describe, expect, it } from 'vitest';
import { SAMPLES } from '../../data/samples';
import { applyBackup, createBackup, parseBackup, type ParsedBackup } from '../backup';
import { trashedDesigns, useEditor, visibleDesigns } from '../editor';
import { memoryPersistence } from '../persistence';

const st = () => useEditor.getState();
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const noFonts = async () => {};

async function fresh() {
  useEditor.setState({ ready: false, designs: [], current: null, past: [], future: [], imageUrls: {}, customFonts: [], kits: { kits: [], defaultId: null } });
  await st().init(memoryPersistence(), true);
}

async function asFile(blob: Blob, name = 'backup.json') {
  return new File([await blob.text()], name, { type: 'application/json' });
}

beforeEach(fresh);

/** A design as v1.1 stored it: none of the v1.2 fields. */
function v11Record() {
  const { schemaVersion, layoutRevision, composition, overrides, decor, collection, deletedAt, ...rest } = SAMPLES[0]!;
  void [schemaVersion, layoutRevision, composition, overrides, decor, collection, deletedAt];
  return { ...rest, id: 'a', createdAt: 1, updatedAt: 1 };
}

describe('backup and restore', () => {
  it('round-trips designs, pictures, and brand kits into another browser (merge)', async () => {
    const blobId = await st().storePicture(new Blob([PNG], { type: 'image/png' }));
    st().update((d) => ({ ...d, name: 'With logo', logo: { blobId, width: 10, height: 10 } }));
    await st().addKit('Studio', true);
    const file = await asFile(await createBackup());

    await fresh();
    const parsed = (await parseBackup(file)) as ParsedBackup;
    expect(parsed).toMatchObject({ kind: 'backup', version: 2, skipped: 0, rejectedAssets: 0 });
    expect(parsed.designs).toHaveLength(SAMPLES.length);
    const before = visibleDesigns(st().designs).length;
    const r = await applyBackup(parsed, 'merge', noFonts);
    expect(r).toMatchObject({ designs: SAMPLES.length, kits: 1, trashed: 0 });
    expect(visibleDesigns(st().designs)).toHaveLength(before + SAMPLES.length);
    const restored = st().designs.find((d) => d.name === 'With logo')!;
    expect(restored.logo).not.toBeNull();
    expect(restored.logo!.blobId).not.toBe(blobId);
    expect(await (await st().getBlob(restored.logo!.blobId))!.arrayBuffer()).toEqual(PNG.buffer);
    expect(st().kits.kits.map((k) => k.name)).toEqual(['Studio']);
  });

  it('replace moves existing designs to the trash instead of erasing them', async () => {
    st().update((d) => ({ ...d, name: 'Keep me recoverable' }));
    const file = await asFile(await createBackup([st().current!.id]));
    const parsed = (await parseBackup(file)) as ParsedBackup;
    expect(parsed.kind).toBe('bundle');
    const existing = visibleDesigns(st().designs).length;
    const r = await applyBackup(parsed, 'replace', noFonts);
    expect(r).toMatchObject({ designs: 1, trashed: existing });
    expect(visibleDesigns(st().designs)).toHaveLength(1);
    expect(trashedDesigns(st().designs).some((d) => d.name === 'Keep me recoverable')).toBe(true);
  });

  it('a failed import changes nothing', async () => {
    const before = structuredClone(st().designs);
    expect(await parseBackup(new File(['{not json'], 'x.json'))).toMatch(/not valid JSON/);
    expect(await parseBackup(new File([JSON.stringify({ app: 'other' })], 'x.json'))).toMatch(/not a CoverLab backup/);
    expect(await parseBackup(new File([JSON.stringify({ app: 'coverlab', version: 99 })], 'x.json'))).toMatch(/newer version/);
    expect(st().designs).toEqual(before);
  });

  it('reads v1.1 backups (single brand kit) and skips invalid designs and unsafe assets', async () => {
    const legacy = {
      app: 'coverlab',
      version: 1,
      exportedAt: '2026-12-01T00:00:00Z',
      designs: [{ ...v11Record(), logo: { blobId: 'bad', width: 1, height: 1 } }, 'not a design'],
      images: { bad: 'data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg"><script>x</script></svg>') },
      fonts: [{ id: 'f', name: 'Broken', format: 'woff', data: btoa('nope') }],
      brandKit: { author: 'Old', themeId: 'paper', fontPairId: 'grotesk', accent: null, customFont: null, logo: null, applyToNew: true },
    };
    const parsed = (await parseBackup(new File([JSON.stringify(legacy)], 'old.json'))) as ParsedBackup;
    expect(parsed).toMatchObject({ version: 1, skipped: 1, rejectedAssets: 2 });
    expect(parsed.designs[0]!.layoutRevision).toBe(1);
    const r = await applyBackup(parsed, 'merge', noFonts);
    expect(r.designs).toBe(1);
    expect(st().designs.find((d) => d.name === SAMPLES[0]!.name && d.layoutRevision === 1)!.logo).toBeNull();
    expect(st().kits.kits[0]).toMatchObject({ name: 'Default', author: 'Old' });
  });
});
