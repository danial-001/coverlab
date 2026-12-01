import { AppDialog, Button } from './primitives';
import { HINT_KEY } from './App';
import { useUi } from './state';

const SHORTCUTS: [string, string][] = [
  ['1 – 4', 'Switch size (1.91:1, 1:1, 4:5, 16:9)'],
  ['A', 'All sizes view'],
  ['G', 'Show or hide guides'],
  ['F', 'Full-screen preview (Esc to exit)'],
  ['+ / −', 'Zoom in / out'],
  ['0', 'Zoom to fit'],
  ['[ / ]', 'Hide or show the library / inspector'],
  ['Ctrl+Z / Ctrl+Shift+Z', 'Undo / redo'],
  ['Ctrl+E', 'Export'],
  ['Enter or double-click', 'Edit a selected text block on the canvas'],
  ['Esc', 'Cancel inline editing, close dialogs'],
  ['?', 'This help'],
];

export function HelpDialog() {
  const open = useUi((s) => s.dialog === 'help');
  return (
    <AppDialog open={open} onOpenChange={(o) => useUi.getState().setDialog(o ? 'help' : null)} title="Help and shortcuts">
      <div className="space-y-4 text-[13px]">
        <p className="text-fg-2">
          CoverLab lays your text out with rules, measures it with the real fonts, and warns when something does not fit. Edit content once; every size
          follows. Use <strong className="text-fg">All sizes</strong> to compare, and per-size composition to adjust one size without touching the others.
        </p>
        <table className="w-full text-left">
          <caption className="sr-only">Keyboard shortcuts</caption>
          <tbody>
            {SHORTCUTS.map(([k, v]) => (
              <tr key={k} className="border-b border-line last:border-0">
                <th scope="row" className="py-1.5 pr-4 font-mono text-xs font-normal whitespace-nowrap text-fg">
                  {k}
                </th>
                <td className="py-1.5 text-fg-2">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-xs text-fg-2">Shortcuts without Ctrl are ignored while you type in a text box.</p>
        <p className="text-xs text-fg-2">
          Your designs, images, fonts, and brand kits are stored only in this browser. Use Back up all in My designs to keep a copy.
        </p>
        <Button
          size="sm"
          onClick={() => {
            try {
              localStorage.removeItem(HINT_KEY);
            } catch {
              /* ignore */
            }
            window.dispatchEvent(new Event('coverlab:show-hint'));
            useUi.getState().setDialog(null);
          }}
        >
          Show the getting-started tips again
        </Button>
      </div>
    </AppDialog>
  );
}
