import { Images, LayoutTemplate, Palette, Type } from 'lucide-react';
import { useEditor } from '../store/editor';
import { AppearancePanel, AssetsPanel, ChecksBar, ContentPanel } from './Inspector';
import { Library } from './Library';
import { AppDialog, cx } from './primitives';
import { useUi, type PhoneSheet } from './state';

const ITEMS: { id: Exclude<PhoneSheet, null>; label: string; icon: typeof Type }[] = [
  { id: 'templates', label: 'Designs', icon: LayoutTemplate },
  { id: 'content', label: 'Content', icon: Type },
  { id: 'style', label: 'Style', icon: Palette },
  { id: 'assets', label: 'Assets', icon: Images },
];

const TITLES: Record<Exclude<PhoneSheet, null>, string> = { templates: 'Designs and templates', content: 'Content', style: 'Style', assets: 'Assets' };

/** Phone layout: bottom navigation that opens the panels as bottom sheets. */
export function PhoneNav() {
  const sheet = useUi((s) => s.phoneSheet);
  const current = useEditor((s) => s.current);
  return (
    <>
      <nav aria-label="Editor sections" className="grid grid-cols-4 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]">
        {ITEMS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={sheet === id}
            onClick={() => useUi.setState({ phoneSheet: id })}
            className={cx('flex h-14 flex-col items-center justify-center gap-0.5 text-[11px]', sheet === id ? 'text-accent-fg' : 'text-fg-2')}
          >
            <Icon size={20} aria-hidden="true" />
            {label}
          </button>
        ))}
      </nav>
      <AppDialog open={sheet !== null} onOpenChange={(o) => !o && useUi.setState({ phoneSheet: null })} title={sheet ? TITLES[sheet] : ''} width="">
        <div className="-mx-5 -my-4">
          {sheet === 'templates' && (
            <div className="flex h-[70dvh] min-h-0 flex-col">
              <Library inSheet />
            </div>
          )}
          {sheet === 'content' && current && (
            <>
              <ChecksBar design={current} />
              <ContentPanel design={current} />
            </>
          )}
          {sheet === 'style' && current && <AppearancePanel design={current} />}
          {sheet === 'assets' && current && <AssetsPanel design={current} />}
        </div>
      </AppDialog>
    </>
  );
}
