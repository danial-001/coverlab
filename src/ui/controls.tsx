// Small shared building blocks for the popovers and inspector.

export const segment = (sel: boolean) =>
  `rounded-md border px-2.5 py-1 text-sm disabled:opacity-40 ${
    sel ? 'border-ink bg-ink text-white' : 'border-hair bg-white text-ink hover:border-muted'
  }`;

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="shrink-0 text-xs font-medium text-muted">{label}</span>
      {children}
    </div>
  );
}

export const popoverClass = 'z-50 max-h-[calc(100vh-80px)] overflow-y-auto rounded-xl border border-hair bg-panel p-4 shadow-xl';

export const inputClass = 'w-full rounded-md border border-hair bg-white px-2.5 py-1.5 text-sm hover:border-muted';

export const smallButton = 'rounded-md border border-hair bg-white px-2.5 py-1 text-xs hover:border-muted disabled:opacity-50';

export const primaryButton =
  'w-full rounded-md bg-ink py-2 text-sm font-medium text-white hover:bg-ink/90 disabled:opacity-60';

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
