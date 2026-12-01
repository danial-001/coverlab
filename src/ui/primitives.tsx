// Shared interface building blocks. Every overlay uses Radix primitives for
// focus management, collision-aware positioning, and keyboard support.
import * as DialogPrimitive from '@radix-ui/react-dialog';
import * as Menu from '@radix-ui/react-dropdown-menu';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import { Check, ChevronDown, X } from 'lucide-react';
import { forwardRef, useId, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { RadioGroup } from './RadioGroup';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export { cx };

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent hover:brightness-110 active:brightness-95',
  secondary: 'bg-raised text-fg border border-line hover:border-line-strong active:bg-sunken',
  ghost: 'text-fg hover:bg-raised active:bg-sunken',
  danger: 'bg-err-bg text-err border border-transparent hover:border-err/50',
};

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md'; icon?: ReactNode }
>(function Button({ variant = 'secondary', size = 'md', icon, className, children, type = 'button', ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(
        'ui-transition inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[var(--radius-ctl)] font-medium whitespace-nowrap disabled:pointer-events-none disabled:opacity-45',
        size === 'sm' ? 'h-8 px-2.5 text-[13px]' : 'h-9 px-3.5 text-sm',
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
});

export function TooltipProvider({ children }: { children: ReactNode }) {
  return (
    <TooltipPrimitive.Provider delayDuration={350} skipDelayDuration={200}>
      {children}
    </TooltipPrimitive.Provider>
  );
}

export function Tip({ label, children, side = 'bottom' }: { label: ReactNode; children: ReactNode; side?: 'top' | 'bottom' | 'left' | 'right' }) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={6}
          collisionPadding={8}
          className="anim-pop z-[70] max-w-64 rounded-md border border-line bg-raised px-2 py-1 text-xs text-fg shadow-[var(--shadow-pop)]"
        >
          {label}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}

/** Icon-only button with an accessible name and a tooltip (the tooltip text adds the shortcut). */
export const IconButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { label: string; shortcut?: string; pressed?: boolean; tipSide?: 'top' | 'bottom' | 'left' | 'right' }
>(function IconButton({ label, shortcut, pressed, className, children, tipSide, type = 'button', ...rest }, ref) {
  return (
    <Tip side={tipSide} label={shortcut ? <span>{label} <kbd className="ml-1 font-mono text-fg-2">{shortcut}</kbd></span> : label}>
      <button
        ref={ref}
        type={type}
        aria-label={label}
        aria-pressed={pressed}
        className={cx(
          'ui-transition inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-ctl)] text-fg-2 hover:bg-raised hover:text-fg disabled:pointer-events-none disabled:opacity-35',
          pressed && 'bg-accent-soft text-accent-fg hover:bg-accent-soft hover:text-accent-fg',
          className,
        )}
        {...rest}
      >
        {children}
      </button>
    </Tip>
  );
});

export const segmentItem = (sel: boolean) =>
  cx(
    'ui-transition flex-1 rounded-[6px] px-2 py-1.5 text-[13px] font-medium whitespace-nowrap disabled:opacity-40',
    sel ? 'bg-panel text-fg shadow-sm ring-1 ring-line-strong' : 'text-fg-2 hover:text-fg',
  );

/** A segmented control (radio group) with a compact track. */
export function Segmented<T extends string>(props: {
  label: string;
  value: T;
  onChange(v: T): void;
  options: { value: T; label: string; content?: ReactNode; disabled?: boolean }[];
  className?: string;
}) {
  return (
    <RadioGroup<T>
      label={props.label}
      value={props.value}
      onChange={props.onChange}
      className={cx('flex gap-0.5 rounded-[var(--radius-ctl)] bg-sunken p-0.5', props.className)}
      itemClassName={segmentItem}
      options={props.options.map((o) => ({ ...o, content: o.content ?? o.label }))}
    />
  );
}

/** Panel section with an optional collapsible body. */
export function Section({
  title,
  children,
  aside,
  collapsible,
  defaultOpen = true,
  id,
}: {
  title: string;
  children: ReactNode;
  aside?: ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  id?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  return (
    <section id={id} className="border-b border-line px-4 py-3.5 last:border-b-0">
      <div className="mb-2.5 flex min-h-6 items-center justify-between gap-2">
        {collapsible ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={() => setOpen(!open)}
            className="-ml-1 inline-flex items-center gap-1 rounded px-1 text-xs font-semibold tracking-wide text-fg-2 uppercase hover:text-fg"
          >
            <ChevronDown size={14} className={cx('ui-transition', !open && '-rotate-90')} aria-hidden="true" />
            {title}
          </button>
        ) : (
          <h3 className="text-xs font-semibold tracking-wide text-fg-2 uppercase">{title}</h3>
        )}
        {aside}
      </div>
      <div id={bodyId} hidden={collapsible && !open}>
        {children}
      </div>
    </section>
  );
}

export function FieldLabel({ htmlFor, children, aside }: { htmlFor?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-2">
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-fg">
        {children}
      </label>
      {aside}
    </div>
  );
}

export const inputClass =
  'ui-transition w-full min-w-0 rounded-[var(--radius-ctl)] border border-line bg-sunken px-2.5 py-1.5 text-sm text-fg placeholder:text-fg-2/80 hover:border-line-strong focus:border-select focus:outline-none';

/**
 * Dialog that is a centred modal on wider screens and a bottom sheet on phones.
 * Focus is trapped while open and returns to the trigger on close.
 */
export function AppDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  width = 'max-w-lg',
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/55" />
        <DialogPrimitive.Content
          aria-describedby={description ? undefined : undefined}
          className={cx(
            'anim-sheet fixed z-50 flex max-h-[min(88dvh,100%)] flex-col overflow-hidden border border-line bg-panel text-fg shadow-[var(--shadow-pop)] focus:outline-none',
            'inset-x-0 bottom-0 rounded-t-2xl pb-[env(safe-area-inset-bottom)]',
            'md:inset-auto md:top-1/2 md:left-1/2 md:w-[calc(100vw-48px)] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl md:pb-0',
            width,
          )}
        >
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <DialogPrimitive.Title className="text-base font-semibold">{title}</DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="mt-0.5 text-[13px] text-fg-2">{description}</DialogPrimitive.Description>
              ) : (
                <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
              )}
            </div>
            {/* No tooltip here: it would open on initial focus and swallow the first Escape. */}
            <DialogPrimitive.Close
              aria-label="Close"
              className="ui-transition -mt-1 -mr-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-ctl)] text-fg-2 hover:bg-raised hover:text-fg"
            >
              <X size={18} aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>
          <div className="scroll-panel relative min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export const menuContent =
  'anim-pop z-[60] min-w-52 max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto rounded-xl border border-line bg-raised p-1 text-sm text-fg shadow-[var(--shadow-pop)]';
export const menuItem =
  'relative flex min-h-8 cursor-default items-center gap-2 rounded-md px-2.5 py-1.5 outline-none select-none data-[disabled]:opacity-45 data-[highlighted]:bg-panel';

export function MenuItem({ children, onSelect, danger, disabled, icon }: { children: ReactNode; onSelect(): void; danger?: boolean; disabled?: boolean; icon?: ReactNode }) {
  return (
    <Menu.Item onSelect={onSelect} disabled={disabled} className={cx(menuItem, danger && 'text-err')}>
      <span className="w-4 shrink-0 text-fg-2" aria-hidden="true">
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </Menu.Item>
  );
}

export function MenuCheckItem({ children, checked, onSelect }: { children: ReactNode; checked: boolean; onSelect(): void }) {
  return (
    <Menu.CheckboxItem checked={checked} onSelect={onSelect} className={menuItem}>
      <span className="w-4 shrink-0" aria-hidden="true">
        {checked && <Check size={14} />}
      </span>
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </Menu.CheckboxItem>
  );
}

export const menuLabel = 'px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-fg-2 uppercase';
export const menuSeparator = 'my-1 h-px bg-line';
export { Menu };

export const tabList = 'flex shrink-0 gap-1 border-b border-line px-3';
export const tabTrigger =
  'ui-transition relative -mb-px h-10 border-b-2 border-transparent px-2.5 text-[13px] font-medium text-fg-2 hover:text-fg data-[state=active]:border-accent data-[state=active]:text-fg';

export function Badge({ tone, children }: { tone: 'ok' | 'warn' | 'neutral' | 'accent'; children: ReactNode }) {
  const t = {
    ok: 'bg-ok-bg text-ok-fg',
    warn: 'bg-warn-bg text-warn-fg',
    neutral: 'bg-raised text-fg-2',
    accent: 'bg-accent-soft text-accent-fg',
  }[tone];
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] leading-4', t)}>{children}</span>;
}
