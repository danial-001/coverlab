import { useRef, type KeyboardEvent, type ReactNode } from 'react';

type Option<T extends string> = {
  value: T;
  label: string;
  content: ReactNode;
  disabled?: boolean;
};

type Props<T extends string> = {
  label: string;
  value: T;
  options: Option<T>[];
  onChange(value: T): void;
  className?: string;
  itemClassName?: (selected: boolean) => string;
};

/** Accessible radio group with roving tabindex and arrow-key navigation. */
export function RadioGroup<T extends string>({ label, value, options, onChange, className, itemClassName }: Props<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = options.filter((o) => !o.disabled);

  function onKeyDown(e: KeyboardEvent, index: number) {
    const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!delta) return;
    e.preventDefault();
    const current = enabled.findIndex((o) => o.value === options[index]!.value);
    const next = enabled[(current + delta + enabled.length) % enabled.length]!;
    onChange(next.value);
    refs.current[options.indexOf(next)]?.focus();
  }

  return (
    <div role="radiogroup" aria-label={label} className={className}>
      {options.map((o, i) => {
        const selected = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={o.label}
            disabled={o.disabled}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={itemClassName?.(selected)}
          >
            {o.content}
          </button>
        );
      })}
    </div>
  );
}
