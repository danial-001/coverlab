import { X } from 'lucide-react';
import { useUi } from './state';

/** Short-lived status message with an optional action (e.g. Undo). */
export function Toast() {
  const toast = useUi((s) => s.toast);
  if (!toast) return null;
  return (
    <div
      role="status"
      className="anim-pop fixed bottom-16 left-1/2 z-[65] flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-3 rounded-xl border border-line bg-raised px-4 py-2.5 text-[13px] text-fg shadow-[var(--shadow-pop)] md:bottom-14"
    >
      <span className="min-w-0">{toast.text}</span>
      {toast.action && (
        <button
          type="button"
          className="shrink-0 font-semibold text-accent-fg hover:underline"
          onClick={() => {
            toast.action!.run();
            useUi.getState().showToast(null);
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button type="button" aria-label="Dismiss" onClick={() => useUi.getState().showToast(null)} className="shrink-0 rounded p-0.5 text-fg-2 hover:text-fg">
        <X size={14} />
      </button>
    </div>
  );
}
