import * as Slider from '@radix-ui/react-slider';
import * as Tabs from '@radix-ui/react-tabs';
import { AlertTriangle, CheckCircle2, ChevronDown, ImagePlus, Info, RotateCcw, Trash2, Upload, X } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { FACES, FONT_PAIR_IDS, FONT_PAIRS } from '../data/fonts';
import { THEME_IDS, THEMES } from '../data/themes';
import {
  ACCENT_OPTIONS,
  BASE_MAX,
  BASE_MIN,
  compositionFor,
  DECOR_NAMES,
  DECORS,
  IMAGE_LAYOUTS,
  LAYOUT_FIELDS,
  LAYOUT_IDS,
  LAYOUT_NAMES,
  SCALE_RATIOS,
  type AlignChoice,
  type Decor,
  type Density,
  type Design,
  type Leading,
  type ScaleRatio,
  type VAlignChoice,
} from '../engine/design';
import { suggestFixes } from '../engine/fixes';
import type { Warning } from '../engine/scene';
import { SIZES } from '../engine/sizes';
import { inspectFontFile } from '../render/fonts';
import { useEditor } from '../store/editor';
import { ColorPicker } from './ColorPicker';
import { Badge, Button, cx, FieldLabel, inputClass, Section, Segmented, tabList, tabTrigger } from './primitives';
import { RadioGroup } from './RadioGroup';
import { useScene, useUi, type InspectorTab } from './state';
import { Thumb } from './Thumb';

/** Right panel on desktop; tab contents are reused by the phone sheets. */
export function Inspector() {
  const current = useEditor((s) => s.current);
  const tab = useUi((s) => s.inspectorTab);
  if (!current) return <aside className="border-l border-line bg-panel" />;
  return (
    <aside id="inspector" aria-label="Editor controls" className="relative flex h-full min-h-0 min-w-0 flex-col border-l border-line bg-panel">
      <ChecksBar design={current} />
      <Tabs.Root value={tab} onValueChange={(v) => useUi.setState({ inspectorTab: v as InspectorTab })} className="flex min-h-0 flex-1 flex-col">
        <Tabs.List className={tabList} aria-label="Inspector sections">
          <Tabs.Trigger value="content" className={tabTrigger}>
            Content
          </Tabs.Trigger>
          <Tabs.Trigger value="appearance" className={tabTrigger}>
            Appearance
          </Tabs.Trigger>
          <Tabs.Trigger value="assets" className={tabTrigger}>
            Assets
          </Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="content" className="scroll-panel relative min-h-0 flex-1 overflow-y-auto focus:outline-none">
          <ContentPanel design={current} />
        </Tabs.Content>
        <Tabs.Content value="appearance" className="scroll-panel relative min-h-0 flex-1 overflow-y-auto focus:outline-none">
          <AppearancePanel design={current} />
        </Tabs.Content>
        <Tabs.Content value="assets" className="scroll-panel relative min-h-0 flex-1 overflow-y-auto focus:outline-none">
          <AssetsPanel design={current} />
        </Tabs.Content>
      </Tabs.Root>
    </aside>
  );
}

/* ----------------------------------------------------------------- Checks */

export function ChecksBar({ design }: { design: Design }) {
  const scene = useScene(design);
  const open = useUi((s) => s.checksOpen);
  const warnings = scene?.warnings ?? [];
  const count = warnings.filter((w) => w.severity === 'warning').length;
  return (
    <div className="border-b border-line" id="checks">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="checks-panel"
        onClick={() => useUi.setState({ checksOpen: !open })}
        className="ui-transition flex h-11 w-full items-center gap-2 px-4 text-left text-[13px] hover:bg-raised"
      >
        {count === 0 ? <CheckCircle2 size={16} className="text-ok-fg" aria-hidden="true" /> : <AlertTriangle size={16} className="text-warn-fg" aria-hidden="true" />}
        <span className="flex-1 font-medium">{scene ? (count === 0 ? 'All checks pass' : count === 1 ? '1 check needs attention' : `${count} checks need attention`) : 'Measuring…'}</span>
        {warnings.length > count && (
          <Badge tone="neutral">
            {warnings.length - count} note{warnings.length - count === 1 ? '' : 's'}
          </Badge>
        )}
        <ChevronDown size={16} className={cx('ui-transition text-fg-2', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && scene && (
        <div id="checks-panel" className="scroll-panel max-h-[45vh] overflow-y-auto px-3 pb-3">
          {warnings.length === 0 ? (
            <p className="px-1 text-[13px] text-ok-fg">Every text block fits, stays above its readable size, and passes the contrast check.</p>
          ) : (
            <ul className="space-y-2" data-testid="checks">
              {warnings.map((w) => (
                <WarningItem key={w.id} w={w} design={design} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function WarningItem({ w, design }: { w: Warning; design: Design }) {
  const fonts = useUi((s) => s.fonts);
  const fixes = fonts && w.severity === 'warning' ? suggestFixes(design, w, fonts.measurer) : [];
  const Icon = w.severity === 'info' ? Info : AlertTriangle;
  return (
    <li className={cx('rounded-lg px-3 py-2.5 text-[13px]', w.severity === 'info' ? 'bg-raised text-fg' : 'bg-warn-bg text-warn-fg')}>
      <div className="flex gap-2">
        <Icon size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          {w.field ? (
            <button type="button" className="text-left underline-offset-2 hover:underline" onClick={() => useUi.getState().selectField(w.field)}>
              {w.message}
            </button>
          ) : (
            <p>{w.message}</p>
          )}
          <p className="mt-0.5 text-xs opacity-85">{w.fix}</p>
          {fixes.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {fixes.map((f) => (
                <Button
                  key={f.id}
                  size="sm"
                  variant="secondary"
                  className="h-7 text-xs"
                  onClick={() => {
                    useEditor.getState().update(f.apply);
                    useUi.getState().announce(`Applied: ${f.label}.`);
                  }}
                >
                  {f.label}
                </Button>
              ))}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

/* ---------------------------------------------------------------- Content */

export function ContentPanel({ design }: { design: Design }) {
  const scene = useScene(design);
  const setField = useEditor((s) => s.setField);
  const selected = useUi((s) => s.selectedField);
  return (
    <Section title="Text">
      <div className="space-y-4">
        {LAYOUT_FIELDS[design.layoutId].map(({ field, label, multiline, hint }) => {
          const value = design.content[field];
          const fieldWarnings = scene?.warnings.filter((w) => w.field === field && w.severity === 'warning') ?? [];
          const report = scene?.blocks.find((b) => b.field === field);
          const id = `field-${field}`;
          const descId = `${id}-desc`;
          const hintId = `${id}-hint`;
          const warn = fieldWarnings.length > 0;
          const describedBy = [warn ? descId : '', hint ? hintId : ''].join(' ').trim() || undefined;
          const cls = cx(
            inputClass,
            warn && 'border-warn-fg/70',
            selected === field && 'ring-2 ring-select/50',
            (field === 'code' || field === 'stats') && 'font-mono text-[13px]',
          );
          return (
            <div key={field} data-field-row={field}>
              <FieldLabel
                htmlFor={id}
                aside={
                  <span className="font-mono text-[11px] text-fg-2">
                    {report ? `${Math.round(report.size)}px · ${report.lines} ln · ` : ''}
                    {value.length}
                  </span>
                }
              >
                {label}
              </FieldLabel>
              {multiline ? (
                <textarea
                  id={id}
                  value={value}
                  rows={field === 'code' || field === 'items' || field === 'stats' ? 5 : 2}
                  spellCheck={field !== 'code'}
                  onChange={(e) => setField(field, e.target.value)}
                  onFocus={() => useUi.setState({ selectedField: field })}
                  aria-invalid={warn || undefined}
                  aria-describedby={describedBy}
                  className={cx(cls, 'resize-y')}
                />
              ) : (
                <input
                  id={id}
                  value={value}
                  onChange={(e) => setField(field, e.target.value)}
                  onFocus={() => useUi.setState({ selectedField: field })}
                  aria-invalid={warn || undefined}
                  aria-describedby={describedBy}
                  className={cls}
                />
              )}
              {hint && (
                <p id={hintId} className="mt-1 text-xs text-fg-2">
                  {hint}
                </p>
              )}
              {warn && (
                <p id={descId} className="mt-1 text-xs text-warn-fg">
                  {fieldWarnings[0]!.message} {fieldWarnings[0]!.fix}
                </p>
              )}
            </div>
          );
        })}
        <p className="text-xs leading-relaxed text-fg-2">
          Press Enter in a text box for an intentional line break. Shortening estimates are approximate: width depends on the letters used.
        </p>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------- Appearance */

export function AppearancePanel({ design }: { design: Design }) {
  return (
    <>
      <LayoutSection design={design} />
      <ThemeSection design={design} />
      <TypeSection design={design} />
      <CompositionSection design={design} />
    </>
  );
}

function LayoutSection({ design }: { design: Design }) {
  const set = useEditor((s) => s.set);
  return (
    <Section title="Layout">
      <RadioGroup
        label="Layout"
        value={design.layoutId}
        onChange={(v) => set('layoutId', v)}
        className="grid grid-cols-2 gap-2"
        itemClassName={(sel) => cx('ui-transition group rounded-lg p-1 text-left', sel ? 'bg-raised ring-2 ring-accent' : 'hover:bg-raised')}
        options={LAYOUT_IDS.map((id) => ({
          value: id,
          label: LAYOUT_NAMES[id],
          content: (
            <>
              <Thumb design={{ ...design, layoutId: id }} />
              <span className="mt-1 block truncate px-0.5 text-xs text-fg-2 group-aria-checked:text-fg">{LAYOUT_NAMES[id]}</span>
            </>
          ),
        }))}
      />
    </Section>
  );
}

const swatch = (sel: boolean) =>
  cx('ui-transition h-7 w-7 rounded-full ring-offset-2 ring-offset-panel', sel ? 'ring-2 ring-accent' : 'ring-1 ring-line hover:ring-line-strong');

function ThemeSection({ design }: { design: Design }) {
  const { set, addRecentColor } = useEditor.getState();
  const recent = useEditor((s) => s.recentColors);
  const kits = useEditor((s) => s.kits);
  const theme = THEMES[design.themeId];
  const palette = [...new Set<string>([...ACCENT_OPTIONS, ...kits.kits.flatMap((k) => k.palette)])];
  const accentOptions = [...palette, ...recent.filter((c) => !palette.includes(c))];
  if (design.accent && !accentOptions.includes(design.accent)) accentOptions.push(design.accent);
  return (
    <Section title="Colour">
      <div className="space-y-4">
        <div>
          <FieldLabel
            aside={
              <button type="button" onClick={() => set('themeId', theme.partner)} className="rounded px-1.5 py-0.5 text-xs text-fg-2 hover:bg-raised hover:text-fg">
                {theme.mode === 'dark' ? 'Light' : 'Dark'} version: {THEMES[theme.partner].name}
              </button>
            }
          >
            Theme
          </FieldLabel>
          <RadioGroup
            label="Theme"
            value={design.themeId}
            onChange={(v) => set('themeId', v)}
            className="flex flex-wrap gap-2"
            itemClassName={swatch}
            options={THEME_IDS.map((id) => {
              const t = THEMES[id];
              const bg = typeof t.background === 'string' ? t.background : `linear-gradient(${t.background.angle}deg, ${t.background.stops.map((s) => s.color).join(', ')})`;
              return {
                value: id,
                label: `${t.name} theme (${t.mode})`,
                content: (
                  <span className="relative block h-full w-full overflow-hidden rounded-full border border-black/20" style={{ background: bg }} title={t.name}>
                    <span className="absolute right-1 bottom-1 h-2.5 w-2.5 rounded-full" style={{ background: t.accent }} />
                  </span>
                ),
              };
            })}
          />
        </div>
        <div>
          <FieldLabel
            aside={
              <ColorPicker
                value={design.accent ?? theme.accent}
                label="Custom accent colour"
                onPick={(c) => {
                  set('accent', c);
                  void addRecentColor(c);
                }}
              />
            }
          >
            Accent
          </FieldLabel>
          <RadioGroup
            label="Accent colour"
            value={design.accent ?? 'theme'}
            onChange={(v) => set('accent', v === 'theme' ? null : v)}
            className="flex flex-wrap items-center gap-2"
            itemClassName={swatch}
            options={[
              {
                value: 'theme',
                label: 'Theme default accent',
                content: <span className="block h-full w-full rounded-full border border-dashed border-fg-2" style={{ background: theme.accent }} title="Theme default" />,
              },
              ...accentOptions.map((c) => ({
                value: c,
                label: `Accent ${c}`,
                content: <span className="block h-full w-full rounded-full border border-black/20" style={{ background: c }} title={c} />,
              })),
            ]}
          />
        </div>
        <div>
          <FieldLabel>Decoration</FieldLabel>
          <Segmented<Decor>
            label="Decoration"
            value={design.decor}
            onChange={(v) => set('decor', v)}
            className="flex-wrap"
            options={DECORS.map((d) => ({ value: d, label: DECOR_NAMES[d], content: d === 'frame' ? 'Frame' : DECOR_NAMES[d] }))}
          />
          {design.decor === 'frame' && !IMAGE_LAYOUTS.includes(design.layoutId) && (
            <p className="mt-1.5 text-xs text-fg-2">The browser frame is drawn around images in the Split image and Project card layouts.</p>
          )}
        </div>
      </div>
    </Section>
  );
}

const RATIO_NAMES: Record<ScaleRatio, string> = { 1.2: 'Minor third', 1.25: 'Major third', 1.333: 'Perfect fourth', 1.5: 'Perfect fifth' };

function TypeSection({ design }: { design: Design }) {
  const set = useEditor((s) => s.set);
  const setComposition = useEditor((s) => s.setComposition);
  const fonts = useEditor((s) => s.customFonts);
  const baseLabel = useId();
  const trackLabel = useId();
  const chosen = design.customFont;
  return (
    <Section title="Type">
      <div className="space-y-4">
        <RadioGroup
          label="Font pairing"
          value={design.fontPairId}
          onChange={(v) => set('fontPairId', v)}
          className="grid grid-cols-3 gap-2"
          itemClassName={(sel) => cx('ui-transition rounded-lg border px-2 py-2 text-center', sel ? 'border-accent bg-raised' : 'border-line hover:border-line-strong')}
          options={FONT_PAIR_IDS.map((id) => ({
            value: id,
            label: `${FONT_PAIRS[id].name} fonts`,
            content: (
              <>
                <span className="block text-xl leading-none" style={{ fontFamily: `'${FACES[FONT_PAIRS[id].display as keyof typeof FACES].family}'` }}>
                  Aa
                </span>
                <span className="mt-1 block text-[11px] text-fg-2">{FONT_PAIRS[id].name}</span>
              </>
            ),
          }))}
        />
        <div>
          <FieldLabel htmlFor="custom-font">Custom font</FieldLabel>
          <select
            id="custom-font"
            value={chosen?.id ?? ''}
            onChange={(e) => {
              const f = fonts.find((x) => x.id === e.target.value);
              set('customFont', f ? { id: f.id, name: f.name, use: chosen?.use ?? 'display' } : null);
            }}
            className={inputClass}
          >
            <option value="">None (use the pairing)</option>
            {fonts.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
            {chosen && !fonts.some((f) => f.id === chosen.id) && <option value={chosen.id}>{chosen.name} (not in this browser)</option>}
          </select>
          {chosen && (
            <Segmented<'display' | 'all'>
              label="Use the custom font for"
              value={chosen.use}
              onChange={(use) => set('customFont', { ...chosen, use })}
              className="mt-2"
              options={[
                { value: 'display', label: 'Headings only' },
                { value: 'all', label: 'All text except code', content: 'All text' },
              ]}
            />
          )}
          <p className="mt-1.5 text-xs text-fg-2">Upload fonts under Assets.</p>
        </div>
        <div>
          <FieldLabel aside={<span className="font-mono text-xs text-fg-2">{design.typeScale.base}px</span>}>
            <span id={baseLabel}>Base size</span>
          </FieldLabel>
          <SliderControl
            labelledBy={baseLabel}
            min={BASE_MIN}
            max={BASE_MAX}
            step={1}
            value={design.typeScale.base}
            onChange={(v) => set('typeScale', { ...design.typeScale, base: v })}
          />
        </div>
        <div>
          <FieldLabel>Scale ratio</FieldLabel>
          <Segmented
            label="Type scale ratio"
            value={String(design.typeScale.ratio)}
            onChange={(v) => set('typeScale', { ...design.typeScale, ratio: Number(v) as ScaleRatio })}
            options={SCALE_RATIOS.map((r) => ({ value: String(r), label: `${RATIO_NAMES[r]}, ${r}`, content: <span className="font-mono text-xs">{r}</span> }))}
          />
        </div>
        <details className="group rounded-lg border border-line">
          <summary className="flex cursor-pointer list-none items-center gap-1 px-3 py-2 text-[13px] font-medium select-none">
            <ChevronDown size={14} className="ui-transition -rotate-90 group-open:rotate-0" aria-hidden="true" />
            Line height and letter spacing
          </summary>
          <div className="space-y-3 border-t border-line p-3">
            <div>
              <FieldLabel>Line height</FieldLabel>
              <Segmented<Leading>
                label="Line height"
                value={design.composition.leading}
                onChange={(v) => setComposition({ leading: v })}
                options={[
                  { value: 'tight', label: 'Tight' },
                  { value: 'normal', label: 'Normal' },
                  { value: 'loose', label: 'Loose' },
                ]}
              />
            </div>
            <div>
              <FieldLabel aside={<span className="font-mono text-xs text-fg-2">{Math.round(design.composition.tracking * 1000) / 10}%</span>}>
                <span id={trackLabel}>Heading letter spacing</span>
              </FieldLabel>
              <SliderControl
                labelledBy={trackLabel}
                min={-3}
                max={6}
                step={0.5}
                value={design.composition.tracking * 100}
                onChange={(v) => setComposition({ tracking: Math.round(v * 10) / 1000 }, 'tracking')}
              />
            </div>
          </div>
        </details>
      </div>
    </Section>
  );
}

function SliderControl(props: { labelledBy: string; min: number; max: number; step: number; value: number; onChange(v: number): void }) {
  return (
    <Slider.Root
      className="relative flex h-5 touch-none items-center select-none"
      min={props.min}
      max={props.max}
      step={props.step}
      value={[props.value]}
      onValueChange={([v]) => props.onChange(v!)}
      aria-labelledby={props.labelledBy}
    >
      <Slider.Track className="relative h-1 grow rounded-full bg-line">
        <Slider.Range className="absolute h-full rounded-full bg-accent" />
      </Slider.Track>
      <Slider.Thumb aria-labelledby={props.labelledBy} className="block h-4 w-4 rounded-full border-2 border-accent bg-panel shadow" />
    </Slider.Root>
  );
}

/** Composition: applies to every size, or only the current size as an override. */
function CompositionSection({ design }: { design: Design }) {
  const [scope, setScope] = useState<'all' | 'size'>('all');
  const { setComposition, setOverride, resetOverrides } = useEditor.getState();
  const size = SIZES[design.sizeId];
  const effective = compositionFor(design);
  const override = design.overrides[design.sizeId] ?? {};
  const overridden = Object.keys(override);
  const write = (patch: Partial<{ density: Density; vAlign: VAlignChoice; align: AlignChoice }>) =>
    scope === 'all' ? setComposition(patch) : setOverride(design.sizeId, patch);
  const mark = (key: 'density' | 'vAlign' | 'align') =>
    key in override ? <Badge tone="accent">{size.ratioLabel} only</Badge> : scope === 'size' ? <Badge tone="neutral">inherited</Badge> : null;
  return (
    <Section
      title="Composition"
      aside={
        overridden.length > 0 && (
          <button
            type="button"
            onClick={() => resetOverrides(design.sizeId)}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-fg-2 hover:bg-raised hover:text-fg"
          >
            <RotateCcw size={12} aria-hidden="true" /> Reset {size.ratioLabel} overrides
          </button>
        )
      }
    >
      <div className="space-y-3.5">
        <Segmented<'all' | 'size'>
          label="Apply composition changes to"
          value={scope}
          onChange={setScope}
          options={[
            { value: 'all', label: 'All sizes' },
            { value: 'size', label: `Only ${size.ratioLabel}` },
          ]}
        />
        <Row label="Spacing" badge={mark('density')}>
          <Segmented<Density>
            label="Spacing"
            value={effective.density}
            onChange={(v) => write({ density: v })}
            options={[
              { value: 'compact', label: 'Compact' },
              { value: 'balanced', label: 'Balanced' },
              { value: 'spacious', label: 'Spacious' },
            ]}
          />
        </Row>
        <Row label="Vertical position" badge={mark('vAlign')}>
          <Segmented<VAlignChoice>
            label="Vertical position"
            value={effective.vAlign}
            onChange={(v) => write({ vAlign: v })}
            options={[
              { value: 'auto', label: 'Auto (layout default)', content: 'Auto' },
              { value: 'start', label: 'Top' },
              { value: 'center', label: 'Middle' },
              { value: 'end', label: 'Bottom' },
            ]}
          />
        </Row>
        <Row label="Text alignment" badge={mark('align')}>
          <Segmented<AlignChoice>
            label="Text alignment"
            value={effective.align}
            onChange={(v) => write({ align: v })}
            options={[
              { value: 'auto', label: 'Auto (layout default)', content: 'Auto' },
              { value: 'start', label: 'Left' },
              { value: 'center', label: 'Centre' },
            ]}
          />
        </Row>
        {scope === 'size' && (
          <p className="text-xs text-fg-2">
            Changes here affect only {size.width}×{size.height}. Content is always shared across sizes.
          </p>
        )}
      </div>
    </Section>
  );
}

function Row({ label, badge, children }: { label: string; badge?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium">{label}</span>
        {badge}
      </div>
      {children}
    </div>
  );
}

/* ----------------------------------------------------------------- Assets */

export function AssetsPanel({ design }: { design: Design }) {
  return (
    <>
      <ImageSection design={design} />
      <LogoSection design={design} />
      <FontsSection />
    </>
  );
}

function ImageSection({ design }: { design: Design }) {
  const { setImage, clearImage, update, set, setOverride } = useEditor.getState();
  const imageUrls = useEditor((s) => s.imageUrls);
  const [error, setError] = useState<string | null>(null);
  const [perSize, setPerSize] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const zoomLabel = useId();
  const img = design.image;
  const href = img ? imageUrls[img.blobId] : null;
  const applies = IMAGE_LAYOUTS.includes(design.layoutId);
  const eff = compositionFor(design);
  const fx = eff.focalX ?? img?.focalX ?? 0.5;
  const fy = eff.focalY ?? img?.focalY ?? 0.5;

  function setFocal(x: number, y: number) {
    const v = { focalX: clamp(x), focalY: clamp(y) };
    if (perSize) setOverride(design.sizeId, v, 'focal');
    else update((d) => (d.image ? { ...d, image: { ...d.image, ...v } } : d), 'focal');
  }
  function onPointer(e: PointerEvent<HTMLDivElement>) {
    if (e.type === 'pointermove' && e.buttons !== 1) return;
    const r = e.currentTarget.getBoundingClientRect();
    setFocal((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  }
  function onKey(e: KeyboardEvent) {
    const step = e.shiftKey ? 0.1 : 0.05;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    setFocal(fx + d[0]!, fy + d[1]!);
  }

  return (
    <Section title="Image" aside={!applies ? <Badge tone="neutral">not used here</Badge> : undefined}>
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
      {!applies && (
        <div className="rounded-lg bg-raised p-3 text-[13px] text-fg-2">
          The {LAYOUT_NAMES[design.layoutId]} layout does not show an image. <span className="text-fg">Split image</span> uses it as the main picture;{' '}
          <span className="text-fg">Project card</span> shows it as an optional screenshot.
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button size="sm" onClick={() => set('layoutId', 'split')}>
              Use Split image
            </Button>
            <Button size="sm" onClick={() => set('layoutId', 'project')}>
              Use Project card
            </Button>
          </div>
        </div>
      )}
      {applies && img && href && (
        <div className="space-y-3">
          <div
            role="slider"
            tabIndex={0}
            aria-label={`Focal point${perSize ? ` for ${SIZES[design.sizeId].ratioLabel}` : ''}`}
            aria-valuetext={`${Math.round(fx * 100)}% from left, ${Math.round(fy * 100)}% from top`}
            aria-valuenow={Math.round(fx * 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            onKeyDown={onKey}
            onPointerDown={onPointer}
            onPointerMove={onPointer}
            className="relative cursor-crosshair overflow-hidden rounded-lg border border-line"
          >
            <img src={href} alt="" className="block w-full select-none" draggable={false} />
            <span
              className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_#000]"
              style={{ left: `${fx * 100}%`, top: `${fy * 100}%` }}
            />
          </div>
          <p className="text-xs text-fg-2">Click, drag, or use arrow keys (Shift for bigger steps) to set the focal point.</p>
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={perSize} onChange={(e) => setPerSize(e.target.checked)} />
            Crop {SIZES[design.sizeId].ratioLabel} separately
          </label>
          <Segmented<'fill' | 'fit'>
            label="Image sizing"
            value={img.fit}
            onChange={(v) => update((d) => (d.image ? { ...d, image: { ...d.image, fit: v } } : d))}
            options={[
              { value: 'fill', label: 'Fill (crop to the area)', content: 'Fill' },
              { value: 'fit', label: 'Fit (show the whole image)', content: 'Fit' },
            ]}
          />
          {img.fit === 'fill' && (
            <div>
              <FieldLabel aside={<span className="font-mono text-xs text-fg-2">{(eff.imageScale ?? img.scale).toFixed(2)}×</span>}>
                <span id={zoomLabel}>Zoom</span>
              </FieldLabel>
              <SliderControl
                labelledBy={zoomLabel}
                min={1}
                max={3}
                step={0.05}
                value={eff.imageScale ?? img.scale}
                onChange={(v) =>
                  perSize ? setOverride(design.sizeId, { imageScale: v }, 'zoom') : update((d) => (d.image ? { ...d, image: { ...d.image, scale: v } } : d), 'zoom')
                }
              />
            </div>
          )}
          <div className="flex gap-2">
            <Button size="sm" onClick={() => inputRef.current?.click()}>
              Replace
            </Button>
            <Button size="sm" variant="ghost" onClick={clearImage} icon={<X size={14} aria-hidden="true" />}>
              Remove
            </Button>
          </div>
        </div>
      )}
      {applies && !(img && href) && (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="ui-transition flex w-full flex-col items-center gap-1 rounded-lg border border-dashed border-line-strong bg-sunken px-3 py-5 text-sm hover:border-accent"
        >
          <ImagePlus size={20} aria-hidden="true" />
          {design.layoutId === 'project' ? 'Add a screenshot' : 'Add an image'}
          <span className="text-[11px] text-fg-2">PNG, JPEG, or WebP · up to 8 MB · stays on this device</span>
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
      <div className="flex flex-wrap items-center gap-2">
        {href ? (
          <img src={href} alt="Logo on this design" className="h-9 max-w-[140px] rounded border border-line bg-sunken object-contain p-1" />
        ) : (
          <span className="text-[13px] text-fg-2">No logo on this design</span>
        )}
        <Button size="sm" onClick={() => inputRef.current?.click()}>
          {design.logo ? 'Replace' : 'Add logo'}
        </Button>
        {design.logo && (
          <Button size="sm" variant="ghost" onClick={clearLogo} icon={<X size={14} aria-hidden="true" />}>
            Remove
          </Button>
        )}
      </div>
      <p className="mt-2 text-xs text-fg-2">Shown in the footer. PNG, JPEG, WebP, or SVG up to 2 MB. SVGs with scripts or external links are refused.</p>
      {error && (
        <p role="alert" className="mt-2 text-xs text-err">
          {error}
        </p>
      )}
    </Section>
  );
}

function FontsSection() {
  const fonts = useEditor((s) => s.customFonts);
  const current = useEditor((s) => s.current);
  const { set, addFont, removeFont } = useEditor.getState();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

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
      set('customFont', { id: info.id, name: info.name, use: current?.customFont?.use ?? 'display' });
    } catch (e) {
      setError(`That font could not be loaded: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title="Fonts">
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
      {fonts.length > 0 && (
        <ul className="mb-3 space-y-1">
          {fonts.map((f) => (
            <li key={f.id} className="flex items-center gap-2 rounded-md bg-sunken px-2.5 py-1.5 text-[13px]">
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <span className="font-mono text-[11px] text-fg-2 uppercase">{f.format === 'truetype' ? 'ttf' : f.format === 'opentype' ? 'otf' : 'woff'}</span>
              <button
                type="button"
                aria-label={`Delete ${f.name} from this browser`}
                onClick={() =>
                  void removeFont(f.id).then(() => {
                    if (useEditor.getState().current?.customFont?.id === f.id) set('customFont', null);
                  })
                }
                className="rounded p-1 text-fg-2 hover:bg-raised hover:text-err"
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button size="sm" disabled={busy} onClick={() => inputRef.current?.click()} icon={<Upload size={14} aria-hidden="true" />}>
        {busy ? 'Reading…' : 'Upload font'}
      </Button>
      <p className="mt-2 text-xs leading-relaxed text-fg-2">
        TTF, OTF, or WOFF up to 5 MB. Only upload fonts your licence lets you embed: exported SVGs contain the font file.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-xs text-err">
          {error}
        </p>
      )}
    </Section>
  );
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
