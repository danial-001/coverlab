import * as Slider from '@radix-ui/react-slider';
import { AlertTriangle, CheckCircle2, ImagePlus, Info, X } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { FACES, FONT_PAIR_IDS, FONT_PAIRS } from '../data/fonts';
import { THEME_IDS, THEMES } from '../data/themes';
import {
  ACCENT_OPTIONS,
  BASE_MAX,
  BASE_MIN,
  LAYOUT_FIELDS,
  SCALE_RATIOS,
  type Design,
  type ScaleRatio,
} from '../engine/design';
import type { Scene, Warning } from '../engine/scene';
import { useEditor } from '../store/editor';
import { RadioGroup } from './RadioGroup';
import { inspectFontFile } from '../render/fonts';
import { useScene, useUi } from './state';

export function Inspector() {
  const current = useEditor((s) => s.current);
  const scene = useScene(current);
  if (!current) return <aside className="hidden w-80 shrink-0 border-l border-hair bg-panel md:block" />;
  return (
    <aside
      id="inspector"
      aria-label="Editor controls"
      className="relative hidden w-80 shrink-0 overflow-y-auto border-l border-hair bg-panel md:block xl:w-[22rem]"
    >
      <ContentSection design={current} scene={scene} />
      <StyleSection design={current} />
      <FontSection design={current} />
      <ImageSection design={current} />
      <LogoSection design={current} />
      <ChecksSection scene={scene} />
    </aside>
  );
}

function Section({ title, id, children, aside }: { title: string; id?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section id={id} className="border-b border-hair p-4" aria-labelledby={id ? `${id}-h` : undefined}>
      <div className="mb-3 flex items-center justify-between">
        <h2 id={id ? `${id}-h` : undefined} className="text-xs font-semibold uppercase tracking-wider text-muted">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function ContentSection({ design, scene }: { design: Design; scene: Scene | null }) {
  const setField = useEditor((s) => s.setField);
  return (
    <Section title="Content">
      <div className="space-y-3">
        {LAYOUT_FIELDS[design.layoutId].map(({ field, label, multiline, hint }) => {
          const value = design.content[field];
          const fieldWarnings = scene?.warnings.filter((w) => w.field === field && w.severity === 'warning') ?? [];
          const report = scene?.blocks.find((b) => b.field === field);
          const id = `field-${field}`;
          const descId = `${id}-desc`;
          const hintId = `${id}-hint`;
          const warn = fieldWarnings.length > 0;
          const cls = `w-full rounded-md border bg-white px-2.5 py-1.5 text-sm ${
            warn ? 'border-amber-500 ring-1 ring-amber-400/60' : 'border-hair hover:border-muted'
          } ${field === 'code' || field === 'stats' ? 'font-mono text-[13px]' : ''}`;
          return (
            <div key={field}>
              <div className="mb-1 flex items-baseline justify-between">
                <label htmlFor={id} className="text-sm font-medium">
                  {label}
                </label>
                <span className="font-mono text-[11px] text-muted">
                  {report ? `${Math.round(report.size)}px · ${report.lines} ln · ` : ''}
                  {value.length}
                </span>
              </div>
              {multiline ? (
                <textarea
                  id={id}
                  value={value}
                  rows={field === 'code' || field === 'items' || field === 'stats' ? 5 : 2}
                  spellCheck={field !== 'code'}
                  onChange={(e) => setField(field, e.target.value)}
                  aria-invalid={warn || undefined}
                  aria-describedby={[warn ? descId : '', hint ? hintId : ''].join(' ').trim() || undefined}
                  className={`${cls} resize-y`}
                />
              ) : (
                <input
                  id={id}
                  value={value}
                  onChange={(e) => setField(field, e.target.value)}
                  aria-invalid={warn || undefined}
                  aria-describedby={[warn ? descId : '', hint ? hintId : ''].join(' ').trim() || undefined}
                  className={cls}
                />
              )}
              {hint && (
                <p id={hintId} className="mt-0.5 text-[11px] text-muted">
                  {hint}
                </p>
              )}
              {warn && (
                <p id={descId} className="mt-1 text-xs text-warn-fg">
                  {fieldWarnings[0]!.message}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

const RATIO_NAMES: Record<ScaleRatio, string> = {
  1.2: 'Minor third',
  1.25: 'Major third',
  1.333: 'Perfect fourth',
  1.5: 'Perfect fifth',
};

function StyleSection({ design }: { design: Design }) {
  const set = useEditor((s) => s.set);
  const baseLabel = useId();
  const swatch = (sel: boolean) =>
    `h-7 w-7 rounded-full ring-offset-2 ring-offset-panel ${sel ? 'ring-2 ring-signal' : 'ring-1 ring-hair hover:ring-muted'}`;
  return (
    <Section title="Style">
      <div className="space-y-4">
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-sm font-medium">Theme</p>
            <button
              type="button"
              onClick={() => set('themeId', THEMES[design.themeId].partner)}
              className="rounded px-1.5 py-0.5 text-xs text-muted hover:bg-paste hover:text-ink"
            >
              {THEMES[design.themeId].mode === 'dark' ? 'Light' : 'Dark'} version: {THEMES[THEMES[design.themeId].partner].name}
            </button>
          </div>
          <RadioGroup
            label="Theme"
            value={design.themeId}
            onChange={(v) => set('themeId', v)}
            className="flex flex-wrap gap-2"
            itemClassName={swatch}
            options={THEME_IDS.map((id) => {
              const t = THEMES[id];
              const bg =
                typeof t.background === 'string'
                  ? t.background
                  : `linear-gradient(${t.background.angle}deg, ${t.background.stops.map((s) => s.color).join(', ')})`;
              return {
                value: id,
                label: `${t.name} theme (${t.mode})`,
                content: (
                  <span className="relative block h-full w-full overflow-hidden rounded-full border border-black/10" style={{ background: bg }} title={t.name}>
                    <span className="absolute bottom-1 right-1 h-2.5 w-2.5 rounded-full" style={{ background: t.accent }} />
                  </span>
                ),
              };
            })}
          />
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium">Accent</p>
          <RadioGroup
            label="Accent colour"
            value={design.accent ?? 'theme'}
            onChange={(v) => set('accent', v === 'theme' ? null : v)}
            className="flex items-center gap-2.5"
            itemClassName={swatch}
            options={[
              {
                value: 'theme',
                label: 'Theme default accent',
                content: <span className="block h-full w-full rounded-full border border-dashed border-muted bg-white" title="Theme default" />,
              },
              ...ACCENT_OPTIONS.map((c) => ({
                value: c as string,
                label: `Accent ${c}`,
                content: <span className="block h-full w-full rounded-full border border-black/10" style={{ background: c }} title={c} />,
              })),
            ]}
          />
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium">Fonts</p>
          <RadioGroup
            label="Font pairing"
            value={design.fontPairId}
            onChange={(v) => set('fontPairId', v)}
            className="grid grid-cols-3 gap-2"
            itemClassName={(sel) =>
              `rounded-md border px-2 py-2 text-center ${sel ? 'border-ink bg-white ring-1 ring-signal' : 'border-hair hover:border-muted'}`
            }
            options={FONT_PAIR_IDS.map((id) => ({
              value: id,
              label: `${FONT_PAIRS[id].name} fonts`,
              content: (
                <>
                  <span className="block text-xl leading-none" style={{ fontFamily: `'${FACES[FONT_PAIRS[id].display].family}'` }}>
                    Aa
                  </span>
                  <span className="mt-1 block text-[11px] text-muted">{FONT_PAIRS[id].name}</span>
                </>
              ),
            }))}
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-baseline justify-between">
            <p id={baseLabel} className="text-sm font-medium">
              Base size
            </p>
            <span className="font-mono text-xs text-muted">{design.typeScale.base}px</span>
          </div>
          <Slider.Root
            className="relative flex h-5 touch-none items-center select-none"
            min={BASE_MIN}
            max={BASE_MAX}
            step={1}
            value={[design.typeScale.base]}
            onValueChange={([v]) => set('typeScale', { ...design.typeScale, base: v! })}
            aria-labelledby={baseLabel}
          >
            <Slider.Track className="relative h-1 grow rounded-full bg-hair">
              <Slider.Range className="absolute h-full rounded-full bg-ink" />
            </Slider.Track>
            <Slider.Thumb aria-labelledby={baseLabel} className="block h-4 w-4 rounded-full border-2 border-ink bg-white shadow" />
          </Slider.Root>
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium">Scale ratio</p>
          <RadioGroup
            label="Type scale ratio"
            value={String(design.typeScale.ratio)}
            onChange={(v) => set('typeScale', { ...design.typeScale, ratio: Number(v) as ScaleRatio })}
            className="grid grid-cols-4 gap-1"
            itemClassName={(sel) =>
              `rounded-md border py-1.5 font-mono text-xs ${sel ? 'border-ink bg-ink text-white' : 'border-hair bg-white hover:border-muted'}`
            }
            options={SCALE_RATIOS.map((r) => ({
              value: String(r),
              label: `${RATIO_NAMES[r]}, ${r}`,
              content: <span title={RATIO_NAMES[r]}>{r}</span>,
            }))}
          />
        </div>
      </div>
    </Section>
  );
}

function ImageSection({ design }: { design: Design }) {
  const { setImage, clearImage, update } = useEditor.getState();
  const imageUrls = useEditor((s) => s.imageUrls);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const img = design.image;
  const href = img ? imageUrls[img.blobId] : null;

  function setFocal(x: number, y: number) {
    update(
      (d) => (d.image ? { ...d, image: { ...d.image, focalX: clamp(x), focalY: clamp(y) } } : d),
      'focal',
    );
  }
  function onPointer(e: PointerEvent<HTMLDivElement>) {
    if (e.type === 'pointermove' && e.buttons !== 1) return;
    const r = e.currentTarget.getBoundingClientRect();
    setFocal((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  }
  function onKey(e: KeyboardEvent) {
    if (!img) return;
    const step = e.shiftKey ? 0.1 : 0.05;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    setFocal(img.focalX + d[0]!, img.focalY + d[1]!);
  }

  return (
    <Section
      title="Image"
      aside={design.layoutId !== 'split' ? <span className="text-[11px] text-muted">Used by Split image</span> : undefined}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        aria-label="Upload image"
        data-testid="image-input"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          setError(await setImage(file));
        }}
      />
      {img && href ? (
        <div className="space-y-2">
          <div
            role="slider"
            tabIndex={0}
            aria-label="Focal point"
            aria-valuetext={`${Math.round(img.focalX * 100)}% from left, ${Math.round(img.focalY * 100)}% from top`}
            aria-valuenow={Math.round(img.focalX * 100)}
            onKeyDown={onKey}
            onPointerDown={onPointer}
            onPointerMove={onPointer}
            className="relative cursor-crosshair overflow-hidden rounded-md border border-hair"
          >
            <img src={href} alt="" className="block w-full select-none" draggable={false} />
            <span
              className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_#17171C]"
              style={{ left: `${img.focalX * 100}%`, top: `${img.focalY * 100}%` }}
            />
          </div>
          <p className="text-xs text-muted">Click, drag, or use arrow keys to set the focal point. Crops keep it in view at every size.</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => inputRef.current?.click()} className="rounded-md border border-hair px-2.5 py-1 text-xs hover:border-muted">
              Replace
            </button>
            <button type="button" onClick={clearImage} className="inline-flex items-center gap-1 rounded-md border border-hair px-2.5 py-1 text-xs hover:border-muted">
              <X size={12} aria-hidden="true" /> Remove
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex w-full flex-col items-center gap-1 rounded-md border border-dashed border-muted/60 bg-white px-3 py-5 text-sm hover:border-ink"
        >
          <ImagePlus size={20} aria-hidden="true" />
          Add an image
          <span className="text-[11px] text-muted">PNG, JPEG, or WebP · up to 8 MB · stays on this device</span>
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs text-err">
          {error}
        </p>
      )}
    </Section>
  );
}

function ChecksSection({ scene }: { scene: Scene | null }) {
  const warnings = scene?.warnings ?? [];
  const open = warnings.filter((w) => w.severity === 'warning');
  return (
    <Section
      title="Checks"
      id="checks"
      aside={
        scene && (
          <span className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${open.length ? 'bg-warn-bg text-warn-fg' : 'bg-ok-bg text-ok-fg'}`}>
            {open.length ? `${open.length} open` : 'clear'}
          </span>
        )
      }
    >
      {warnings.length === 0 ? (
        <p className="flex items-start gap-2 text-sm text-ok-fg">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          Every text block fits, stays above its readable size, and passes the contrast check.
        </p>
      ) : (
        <ul className="space-y-2" data-testid="checks">
          {warnings.map((w) => (
            <WarningItem key={w.id} w={w} />
          ))}
        </ul>
      )}
    </Section>
  );
}

function WarningItem({ w }: { w: Warning }) {
  const Icon = w.severity === 'info' ? Info : AlertTriangle;
  const focus = () => {
    if (w.field) document.getElementById(`field-${w.field}`)?.focus();
  };
  const body = (
    <>
      <Icon size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>
        <span className="block">{w.message}</span>
        <span className="mt-0.5 block text-xs opacity-80">{w.fix}</span>
      </span>
    </>
  );
  const cls = `flex w-full gap-2 rounded-md px-2.5 py-2 text-left text-sm ${
    w.severity === 'info' ? 'bg-paste text-ink' : 'bg-warn-bg text-warn-fg'
  }`;
  return (
    <li>
      {w.field ? (
        <button type="button" onClick={focus} className={`${cls} hover:brightness-95`}>
          {body}
        </button>
      ) : (
        <div className={cls}>{body}</div>
      )}
    </li>
  );
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));

function FontSection({ design }: { design: Design }) {
  const fonts = useEditor((s) => s.customFonts);
  const { set, addFont, removeFont } = useEditor.getState();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const chosen = design.customFont;

  async function onFile(file: File) {
    setBusy(true);
    setError(null);
    try {
      const inspected = await inspectFontFile(file);
      if (typeof inspected === 'string') {
        setError(inspected);
        return;
      }
      const assets = useUi.getState().fonts;
      if (!assets) return;
      const info = await addFont(inspected);
      await assets.addCustom(info.id, inspected.buffer, inspected.format);
      useUi.getState().bumpFonts();
      set('customFont', { id: info.id, name: info.name, use: chosen?.use ?? 'display' });
    } catch (e) {
      setError(`That font could not be loaded: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Custom font">
      <input
        ref={inputRef}
        type="file"
        accept=".ttf,.otf,.woff,font/ttf,font/otf,font/woff"
        className="sr-only"
        aria-label="Upload font"
        data-testid="font-input"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void onFile(file);
        }}
      />
      <div className="space-y-2">
        <div className="flex gap-2">
          <label htmlFor="custom-font" className="sr-only">
            Custom font for this design
          </label>
          <select
            id="custom-font"
            value={chosen?.id ?? ''}
            onChange={(e) => {
              const f = fonts.find((x) => x.id === e.target.value);
              set('customFont', f ? { id: f.id, name: f.name, use: chosen?.use ?? 'display' } : null);
            }}
            className="min-w-0 flex-1 rounded-md border border-hair bg-white px-2 py-1.5 text-sm"
          >
            <option value="">None (use the pairing)</option>
            {fonts.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
            {chosen && !fonts.some((f) => f.id === chosen.id) && <option value={chosen.id}>{chosen.name} (not in this browser)</option>}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="rounded-md border border-hair px-2.5 py-1 text-xs hover:border-muted disabled:opacity-50"
          >
            {busy ? 'Reading…' : 'Upload'}
          </button>
        </div>
        {chosen && (
          <RadioGroup<'display' | 'all'>
            label="Use the custom font for"
            value={chosen.use}
            onChange={(use) => set('customFont', { ...chosen, use })}
            className="grid grid-cols-2 gap-1"
            itemClassName={(sel) =>
              `rounded-md border py-1 text-xs ${sel ? 'border-ink bg-ink text-white' : 'border-hair bg-white hover:border-muted'}`
            }
            options={[
              { value: 'display', label: 'Headings only', content: 'Headings only' },
              { value: 'all', label: 'All text except code', content: 'All text' },
            ]}
          />
        )}
        {chosen && fonts.some((f) => f.id === chosen.id) && (
          <button
            type="button"
            onClick={() => void removeFont(chosen.id).then(() => set('customFont', null))}
            className="text-xs text-muted underline-offset-2 hover:text-err hover:underline"
          >
            Delete “{chosen.name}” from this browser
          </button>
        )}
        <p className="text-[11px] leading-relaxed text-muted">
          TTF, OTF, or WOFF up to 5 MB. Only upload fonts your licence lets you embed: exported SVGs contain the font file.
        </p>
        {error && (
          <p role="alert" className="text-xs text-err">
            {error}
          </p>
        )}
      </div>
    </Section>
  );
}

function LogoSection({ design }: { design: Design }) {
  const { setLogo, clearLogo } = useEditor.getState();
  const urls = useEditor((s) => s.imageUrls);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const href = design.logo ? urls[design.logo.blobId] : null;
  return (
    <Section title="Logo">
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="sr-only"
        aria-label="Upload logo"
        data-testid="logo-input"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) setError(await setLogo(file));
        }}
      />
      <div className="flex items-center gap-2">
        {href ? (
          <img src={href} alt="Logo on this design" className="h-9 max-w-[140px] rounded border border-hair bg-paste object-contain p-1" />
        ) : (
          <span className="text-xs text-muted">No logo on this design</span>
        )}
        <button type="button" onClick={() => inputRef.current?.click()} className="rounded-md border border-hair px-2.5 py-1 text-xs hover:border-muted">
          {design.logo ? 'Replace' : 'Add logo'}
        </button>
        {design.logo && (
          <button type="button" onClick={clearLogo} className="inline-flex items-center gap-1 rounded-md border border-hair px-2.5 py-1 text-xs hover:border-muted">
            <X size={12} aria-hidden="true" /> Remove
          </button>
        )}
      </div>
      <p className="mt-2 text-[11px] text-muted">Sits in the footer. Save it once in the Brand kit to add it to new designs.</p>
      {error && (
        <p role="alert" className="mt-2 text-xs text-err">
          {error}
        </p>
      )}
    </Section>
  );
}
