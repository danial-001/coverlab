import * as Popover from '@radix-ui/react-popover';
import { Pipette } from 'lucide-react';
import { useId, useState } from 'react';
import { normalizeAccent } from '../engine/schema';
import { useEditor } from '../store/editor';
import { Button, cx, inputClass } from './primitives';

/** A colour picker with a native colour well, validated HEX entry, and recent colours. */
export function ColorPicker({ value, onPick, label }: { value: string; onPick(hex: string): void; label: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(value);
  const recent = useEditor((s) => s.recentColors);
  const id = useId();
  const valid = normalizeAccent(text.startsWith('#') ? text : `#${text}`);
  function commit(hex: string | null) {
    if (!hex) return;
    onPick(hex);
    setOpen(false);
  }
  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setText(value);
      }}
    >
      <Popover.Trigger asChild>
        <button type="button" className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-fg-2 hover:bg-raised hover:text-fg" aria-label={label}>
          <Pipette size={12} aria-hidden="true" /> Custom
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          collisionPadding={8}
          className="anim-pop z-[60] w-64 rounded-xl border border-line bg-raised p-3 text-fg shadow-[var(--shadow-pop)]"
          aria-label={label}
        >
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={valid ?? value}
              onChange={(e) => setText(e.target.value.toUpperCase())}
              aria-label="Colour well"
              className="h-9 w-11 shrink-0 cursor-pointer rounded-md border border-line bg-transparent p-0.5"
            />
            <label htmlFor={id} className="sr-only">
              HEX colour
            </label>
            <input
              id={id}
              value={text}
              onChange={(e) => setText(e.target.value.trim())}
              onKeyDown={(e) => e.key === 'Enter' && commit(valid)}
              placeholder="#RRGGBB"
              aria-invalid={!valid || undefined}
              aria-describedby={`${id}-err`}
              className={cx(inputClass, 'font-mono uppercase', !valid && 'border-err')}
            />
          </div>
          <p id={`${id}-err`} className={cx('mt-1 text-xs', valid ? 'text-fg-2' : 'text-err')}>
            {valid ? 'Contrast is checked on the card after you apply it.' : 'Enter six hex digits, like #F47B5B.'}
          </p>
          {recent.length > 0 && (
            <div className="mt-2">
              <p className="mb-1 text-[11px] font-semibold tracking-wide text-fg-2 uppercase">Recent</p>
              <div className="flex flex-wrap gap-1.5">
                {recent.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Recent colour ${c}`}
                    title={c}
                    onClick={() => commit(c)}
                    className="h-6 w-6 rounded-full border border-black/20 ring-offset-1 ring-offset-raised hover:ring-2 hover:ring-line-strong"
                    style={{ background: c }}
                  />
                ))}
              </div>
            </div>
          )}
          <div className="mt-3 flex justify-end">
            <Button size="sm" variant="primary" disabled={!valid} onClick={() => commit(valid)}>
              Apply
            </Button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
