import * as Popover from '@radix-ui/react-popover';
import { Stamp, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { FONT_PAIR_IDS, FONT_PAIRS, type FontPairId } from '../data/fonts';
import { THEME_IDS, THEMES, type ThemeId } from '../data/themes';
import { ACCENT_OPTIONS } from '../engine/design';
import { useEditor } from '../store/editor';
import { inputClass, popoverClass, primaryButton, smallButton } from './controls';
import { useUi } from './state';

export function BrandKitPopover() {
  const kit = useEditor((s) => s.brandKit);
  const current = useEditor((s) => s.current);
  const fonts = useEditor((s) => s.customFonts);
  const urls = useEditor((s) => s.imageUrls);
  const { setBrandKit, setBrandKitLogo, applyBrandKitToCurrent } = useEditor.getState();
  const [error, setError] = useState<string | null>(null);
  const logoInput = useRef<HTMLInputElement>(null);
  const logoHref = kit.logo ? urls[kit.logo.blobId] : null;

  function copyFromCurrent() {
    if (!current) return;
    void setBrandKit({
      themeId: current.themeId,
      fontPairId: current.fontPairId,
      accent: current.accent,
      customFont: current.customFont,
      logo: current.logo ?? kit.logo,
      author: current.content.author || kit.author,
    });
    useUi.getState().announce('Brand kit updated from this design.');
  }

  return (
    <Popover.Root onOpenChange={() => setError(null)}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label="Brand kit"
          title="Brand kit"
          className="hidden h-9 items-center gap-1.5 rounded-md px-2.5 text-sm text-ink hover:bg-paste md:inline-flex"
        >
          <Stamp size={16} aria-hidden="true" />
          <span className="hidden lg:inline">Brand kit</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} className={`${popoverClass} w-[22rem]`} aria-label="Brand kit">
          <h2 className="mb-1 text-sm font-semibold">Brand kit</h2>
          <p className="mb-3 text-xs text-muted">Your look, saved once. Stored in this browser only.</p>
          <div className="space-y-3">
            <div>
              <label htmlFor="kit-author" className="mb-1 block text-sm font-medium">
                Author / brand line
              </label>
              <input id="kit-author" value={kit.author} onChange={(e) => void setBrandKit({ author: e.target.value })} className={inputClass} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="kit-theme" className="mb-1 block text-sm font-medium">
                  Theme
                </label>
                <select id="kit-theme" value={kit.themeId} onChange={(e) => void setBrandKit({ themeId: e.target.value as ThemeId })} className={inputClass}>
                  {THEME_IDS.map((id) => (
                    <option key={id} value={id}>
                      {THEMES[id].name} ({THEMES[id].mode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="kit-fonts" className="mb-1 block text-sm font-medium">
                  Fonts
                </label>
                <select
                  id="kit-fonts"
                  value={kit.fontPairId}
                  onChange={(e) => void setBrandKit({ fontPairId: e.target.value as FontPairId })}
                  className={inputClass}
                >
                  {FONT_PAIR_IDS.map((id) => (
                    <option key={id} value={id}>
                      {FONT_PAIRS[id].name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <p className="mb-1 text-sm font-medium">Accent</p>
              <div className="flex gap-2" role="radiogroup" aria-label="Brand kit accent">
                {[null, ...ACCENT_OPTIONS].map((c) => (
                  <button
                    key={c ?? 'theme'}
                    type="button"
                    role="radio"
                    aria-checked={kit.accent === c}
                    aria-label={c ? `Accent ${c}` : 'Theme default accent'}
                    onClick={() => void setBrandKit({ accent: c })}
                    className={`h-7 w-7 rounded-full ring-offset-2 ring-offset-panel ${kit.accent === c ? 'ring-2 ring-signal' : 'ring-1 ring-hair'}`}
                    style={c ? { background: c } : { background: 'white', border: '1px dashed #888' }}
                  />
                ))}
              </div>
            </div>
            {fonts.length > 0 && (
              <div>
                <label htmlFor="kit-custom-font" className="mb-1 block text-sm font-medium">
                  Custom font
                </label>
                <select
                  id="kit-custom-font"
                  value={kit.customFont?.id ?? ''}
                  onChange={(e) => {
                    const f = fonts.find((x) => x.id === e.target.value);
                    void setBrandKit({ customFont: f ? { id: f.id, name: f.name, use: kit.customFont?.use ?? 'display' } : null });
                  }}
                  className={inputClass}
                >
                  <option value="">None</option>
                  {fonts.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <p className="mb-1 text-sm font-medium">Logo</p>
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
                  if (file) setError(await setBrandKitLogo(file));
                }}
              />
              <div className="flex items-center gap-2">
                {logoHref ? (
                  <img src={logoHref} alt="Brand logo" className="h-9 max-w-[140px] rounded border border-hair bg-paste object-contain p-1" />
                ) : (
                  <span className="text-xs text-muted">No logo</span>
                )}
                <button type="button" className={smallButton} onClick={() => logoInput.current?.click()}>
                  {kit.logo ? 'Replace' : 'Upload'}
                </button>
                {kit.logo && (
                  <button type="button" className={`${smallButton} inline-flex items-center gap-1`} onClick={() => void setBrandKit({ logo: null })}>
                    <X size={12} aria-hidden="true" /> Remove
                  </button>
                )}
              </div>
              <p className="mt-1 text-[11px] text-muted">PNG, JPEG, WebP, or SVG up to 2 MB. Shown in the footer of every layout.</p>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={kit.applyToNew} onChange={(e) => void setBrandKit({ applyToNew: e.target.checked })} />
              Use for new designs
            </label>
            {error && (
              <p role="alert" className="text-xs text-err">
                {error}
              </p>
            )}
            <div className="flex gap-2 border-t border-hair pt-3">
              <button type="button" className={`${smallButton} flex-1 py-2`} onClick={copyFromCurrent} disabled={!current}>
                Copy from this design
              </button>
              <button
                type="button"
                className={`${primaryButton} flex-1`}
                disabled={!current}
                onClick={() => {
                  applyBrandKitToCurrent();
                  useUi.getState().announce('Brand kit applied to this design.');
                }}
              >
                Apply to this design
              </button>
            </div>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
