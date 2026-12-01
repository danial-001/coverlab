import { Plus, Star, Trash2, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { FONT_PAIR_IDS, FONT_PAIRS, type FontPairId } from '../data/fonts';
import { THEME_IDS, THEMES, type ThemeId } from '../data/themes';
import { ACCENT_OPTIONS, type BrandKit } from '../engine/design';
import { applyBrandKit, MAX_KITS, MAX_PALETTE } from '../engine/schema';
import { useEditor } from '../store/editor';
import { ColorPicker } from './ColorPicker';
import { AppDialog, Badge, Button, cx, FieldLabel, inputClass } from './primitives';
import { useUi } from './state';
import { Thumb } from './Thumb';

export function BrandDialog() {
  const open = useUi((s) => s.dialog === 'brand');
  const kits = useEditor((s) => s.kits);
  const current = useEditor((s) => s.current);
  const [selected, setSelected] = useState<string | null>(null);
  const ed = useEditor.getState();
  const kit = kits.kits.find((k) => k.id === selected) ?? kits.kits.find((k) => k.id === kits.defaultId) ?? kits.kits[0] ?? null;

  async function create(fromCurrent: boolean) {
    const id = await ed.addKit(fromCurrent ? `${current?.name ?? 'My'} kit` : `Kit ${kits.kits.length + 1}`, fromCurrent);
    if (id) setSelected(id);
  }

  return (
    <AppDialog
      open={open}
      onOpenChange={(o) => useUi.getState().setDialog(o ? 'brand' : null)}
      title="Brand kits"
      description="Saved looks: author line, theme, fonts, colours, and logo. Stored in this browser."
      width="md:max-w-3xl"
      footer={
        kit &&
        current && (
          <>
            <span className="mr-auto text-xs text-fg-2">Applying changes the look and author line only; your text stays. You can undo it.</span>
            <Button
              variant="primary"
              onClick={() => {
                ed.applyKit(kit.id);
                useUi.getState().setDialog(null);
                useUi.getState().showToast({ text: `Applied “${kit.name}” to this design.`, action: { label: 'Undo', run: () => useEditor.getState().undo() } });
              }}
            >
              Apply to this design
            </Button>
          </>
        )
      }
    >
      <div className="grid gap-4 md:grid-cols-[13rem_minmax(0,1fr)]">
        <div className="space-y-2">
          <ul className="space-y-1" aria-label="Brand kits">
            {kits.kits.map((k) => (
              <li key={k.id}>
                <button
                  type="button"
                  aria-current={kit?.id === k.id ? 'true' : undefined}
                  onClick={() => setSelected(k.id)}
                  className={cx('flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px]', kit?.id === k.id ? 'bg-raised ring-1 ring-line-strong' : 'hover:bg-raised')}
                >
                  <span className="h-4 w-4 shrink-0 rounded-full border border-black/20" style={{ background: k.accent ?? THEMES[k.themeId].accent }} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{k.name}</span>
                  {kits.defaultId === k.id && <Star size={13} className="shrink-0 text-accent-fg" aria-label="Default for new designs" />}
                </button>
              </li>
            ))}
          </ul>
          {kits.kits.length === 0 && <p className="text-xs text-fg-2">No kits yet. Create one from this design to capture its look.</p>}
          <div className="flex flex-col gap-1.5">
            <Button size="sm" variant="secondary" disabled={kits.kits.length >= MAX_KITS || !current} onClick={() => void create(true)} icon={<Plus size={14} aria-hidden="true" />}>
              New from this design
            </Button>
            <Button size="sm" variant="ghost" disabled={kits.kits.length >= MAX_KITS} onClick={() => void create(false)}>
              New blank kit
            </Button>
          </div>
        </div>
        {kit ? <KitEditor kit={kit} isDefault={kits.defaultId === kit.id} /> : <div />}
      </div>
    </AppDialog>
  );
}

function KitEditor({ kit, isDefault }: { kit: BrandKit; isDefault: boolean }) {
  const ed = useEditor.getState();
  const current = useEditor((s) => s.current);
  const fonts = useEditor((s) => s.customFonts);
  const urls = useEditor((s) => s.imageUrls);
  const [error, setError] = useState<string | null>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const update = (patch: Partial<Omit<BrandKit, 'id'>>) => void ed.updateKit(kit.id, patch);
  const logoHref = kit.logo ? urls[kit.logo.blobId] : null;
  const fontMissing = kit.customFont && !fonts.some((f) => f.id === kit.customFont!.id);
  const swatches = [...new Set<string>([...ACCENT_OPTIONS, ...kit.palette])];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="kit-name">Kit name</FieldLabel>
          <input id="kit-name" value={kit.name} onChange={(e) => update({ name: e.target.value.slice(0, 40) })} className={inputClass} />
        </div>
        <div>
          <FieldLabel htmlFor="kit-author">Author / brand line</FieldLabel>
          <input id="kit-author" value={kit.author} onChange={(e) => update({ author: e.target.value })} className={inputClass} />
        </div>
        <div>
          <FieldLabel htmlFor="kit-theme">Theme</FieldLabel>
          <select id="kit-theme" value={kit.themeId} onChange={(e) => update({ themeId: e.target.value as ThemeId })} className={inputClass}>
            {THEME_IDS.map((id) => (
              <option key={id} value={id}>
                {THEMES[id].name} ({THEMES[id].mode})
              </option>
            ))}
          </select>
        </div>
        <div>
          <FieldLabel htmlFor="kit-fonts">Fonts</FieldLabel>
          <select id="kit-fonts" value={kit.fontPairId} onChange={(e) => update({ fontPairId: e.target.value as FontPairId })} className={inputClass}>
            {FONT_PAIR_IDS.map((id) => (
              <option key={id} value={id}>
                {FONT_PAIRS[id].name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <FieldLabel
          aside={
            kit.palette.length < MAX_PALETTE && (
              <ColorPicker value={kit.accent ?? THEMES[kit.themeId].accent} label="Add a brand colour" onPick={(c) => update({ palette: [...new Set([...kit.palette, c])].slice(0, MAX_PALETTE), accent: c })} />
            )
          }
        >
          Accent and palette
        </FieldLabel>
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Kit accent colour">
          {[null, ...swatches].map((c) => (
            <span key={c ?? 'theme'} className="relative">
              <button
                type="button"
                role="radio"
                aria-checked={kit.accent === c}
                aria-label={c ? `Accent ${c}` : 'Theme default accent'}
                onClick={() => update({ accent: c })}
                className={cx('h-7 w-7 rounded-full ring-offset-2 ring-offset-panel', kit.accent === c ? 'ring-2 ring-accent' : 'ring-1 ring-line')}
                style={{ background: c ?? THEMES[kit.themeId].accent, border: c ? undefined : '1px dashed currentColor' }}
              />
              {c && kit.palette.includes(c) && (
                <button
                  type="button"
                  aria-label={`Remove ${c} from palette`}
                  onClick={() => update({ palette: kit.palette.filter((x) => x !== c), accent: kit.accent === c ? null : kit.accent })}
                  className="absolute -top-1.5 -right-1.5 rounded-full bg-raised p-0.5 text-fg-2 ring-1 ring-line hover:text-err"
                >
                  <X size={9} />
                </button>
              )}
            </span>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <FieldLabel htmlFor="kit-custom-font">Custom font</FieldLabel>
          <select
            id="kit-custom-font"
            value={kit.customFont?.id ?? ''}
            onChange={(e) => {
              const f = fonts.find((x) => x.id === e.target.value);
              update({ customFont: f ? { id: f.id, name: f.name, use: kit.customFont?.use ?? 'display' } : null });
            }}
            className={inputClass}
          >
            <option value="">None</option>
            {fonts.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
            {fontMissing && <option value={kit.customFont!.id}>{kit.customFont!.name} (missing)</option>}
          </select>
          {fontMissing && <p className="mt-1 text-xs text-warn-fg">This font is not in this browser; designs will use the pairing until it is uploaded again.</p>}
        </div>
        <div>
          <FieldLabel>Logo</FieldLabel>
          <input
            ref={logoInput}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="sr-only"
            aria-label="Upload brand logo"
            data-testid="kit-logo-input"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) setError(await ed.setKitLogo(kit.id, file));
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            {logoHref ? (
              <img src={logoHref} alt="Brand logo" className="h-9 max-w-[120px] rounded border border-line bg-sunken object-contain p-1" />
            ) : (
              <span className="text-xs text-fg-2">No logo</span>
            )}
            <Button size="sm" onClick={() => logoInput.current?.click()}>
              {kit.logo ? 'Replace' : 'Upload'}
            </Button>
            {kit.logo && (
              <Button size="sm" variant="ghost" onClick={() => update({ logo: null })}>
                Remove
              </Button>
            )}
          </div>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-xs text-err">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={isDefault} onChange={(e) => void ed.setDefaultKit(e.target.checked ? kit.id : null)} />
          Use for new designs
        </label>
        {isDefault && <Badge tone="accent">default</Badge>}
        <Button size="sm" variant="danger" className="ml-auto" icon={<Trash2 size={14} aria-hidden="true" />} onClick={() => void ed.deleteKit(kit.id)}>
          Delete kit
        </Button>
      </div>

      {current && (
        <div>
          <p className="mb-1.5 text-[13px] font-medium">Preview on “{current.name}”</p>
          <div className="max-w-sm">
            <Thumb design={applyBrandKit(current, kit)} />
          </div>
        </div>
      )}
    </div>
  );
}
