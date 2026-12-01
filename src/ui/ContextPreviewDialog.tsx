import { Globe, MessageCircle, Repeat2, ThumbsUp } from 'lucide-react';
import { useState } from 'react';
import type { SizeId } from '../engine/sizes';
import { useEditor } from '../store/editor';
import { AppDialog, Segmented } from './primitives';
import { useUi } from './state';
import { Thumb } from './Thumb';

/**
 * Illustrative mock-ups of where a cover appears: a generic social feed post
 * and a generic link card. Deliberately unbranded; not an exact rendering of
 * any platform.
 */
export function ContextPreviewDialog() {
  const open = useUi((s) => s.dialog === 'context');
  const current = useEditor((s) => s.current);
  const kits = useEditor((s) => s.kits);
  const [kind, setKind] = useState<'feed' | 'link'>('feed');
  if (!current) return null;
  const author = current.content.author || kits.kits.find((k) => k.id === kits.defaultId)?.author || 'Your name';
  const initials = author
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const feedSize: SizeId = current.sizeId === 'wide' ? 'og' : current.sizeId;
  return (
    <AppDialog
      open={open}
      onOpenChange={(o) => useUi.getState().setDialog(o ? 'context' : null)}
      title="Preview in context"
      description="Illustrative only: a generic feed post and link card, not an exact rendering of any platform."
      width="md:max-w-xl"
    >
      <div className="space-y-4">
        <Segmented<'feed' | 'link'>
          label="Context"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'feed', label: 'Feed post' },
            { value: 'link', label: 'Link card (1.91:1)' },
          ]}
        />
        {kind === 'feed' ? (
          <figure className="mx-auto max-w-[420px] overflow-hidden rounded-xl border border-[#d9d9d9] bg-white text-[#1d1d1f] shadow-sm" aria-label="Illustrative feed post">
            <div className="flex items-center gap-2.5 p-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#e8e8ea] text-sm font-semibold text-[#3a3a3c]" aria-hidden="true">
                {initials || '?'}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold">{author}</p>
                <p className="text-[11px] text-[#6e6e73]">Just now · Public</p>
              </div>
            </div>
            <div className="space-y-1.5 px-3 pb-3" aria-hidden="true">
              <div className="h-2.5 w-11/12 rounded bg-[#ececee]" />
              <div className="h-2.5 w-3/4 rounded bg-[#ececee]" />
            </div>
            <Thumb design={current} sizeId={feedSize} className="rounded-none ring-0" />
            <div className="flex justify-around border-t border-[#ececee] py-2 text-[12px] text-[#6e6e73]" aria-hidden="true">
              <span className="inline-flex items-center gap-1">
                <ThumbsUp size={14} /> Like
              </span>
              <span className="inline-flex items-center gap-1">
                <MessageCircle size={14} /> Comment
              </span>
              <span className="inline-flex items-center gap-1">
                <Repeat2 size={14} /> Share
              </span>
            </div>
            <figcaption className="sr-only">
              Illustrative feed post showing the {feedSize} size of {current.name}.
            </figcaption>
          </figure>
        ) : (
          <figure className="mx-auto max-w-[460px] overflow-hidden rounded-xl border border-[#d9d9d9] bg-white text-[#1d1d1f]" aria-label="Illustrative link card">
            <Thumb design={current} sizeId="og" className="rounded-none ring-0" />
            <div className="border-t border-[#ececee] bg-[#f6f6f8] px-3 py-2.5">
              <p className="inline-flex items-center gap-1 text-[11px] text-[#6e6e73] uppercase">
                <Globe size={11} aria-hidden="true" /> your-site.example
              </p>
              <p className="truncate text-[14px] font-semibold">{current.content.title || current.name}</p>
            </div>
            <figcaption className="sr-only">Illustrative link card using the 1.91:1 size.</figcaption>
          </figure>
        )}
        <p className="text-xs text-fg-2">Platforms crop, compress, and overlay UI differently, and change over time. Check the real post before publishing.</p>
      </div>
    </AppDialog>
  );
}
