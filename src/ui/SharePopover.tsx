import * as Popover from '@radix-ui/react-popover';
import { Share2 } from 'lucide-react';
import { useState } from 'react';
import { imageApiUrl, shareUrl } from '../engine/share';
import { useEditor } from '../store/editor';
import { copyText, inputClass, popoverClass, smallButton } from './controls';

export function SharePopover() {
  const current = useEditor((s) => s.current);
  const [copied, setCopied] = useState<string | null>(null);
  if (!current) return null;

  const origin = window.location.origin;
  const link = shareUrl(origin, current);
  const image = imageApiUrl(origin, current);
  const left = [current.image && 'the image', current.logo && 'the logo', current.customFont && 'the custom font'].filter(Boolean);

  async function copy(what: string, text: string) {
    setCopied((await copyText(text)) ? what : `${what}-failed`);
  }

  return (
    <Popover.Root onOpenChange={() => setCopied(null)}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label="Share"
          title="Share"
          className="hidden h-9 items-center gap-1.5 rounded-md px-2.5 text-sm text-ink hover:bg-paste md:inline-flex"
        >
          <Share2 size={16} aria-hidden="true" />
          <span className="hidden lg:inline">Share</span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} className={`${popoverClass} w-[24rem]`} aria-label="Share">
          <h2 className="mb-1 text-sm font-semibold">Share</h2>
          <p className="mb-3 text-xs text-muted">
            The design is packed into the link itself. Nothing is uploaded; the part after <code>#</code> never reaches a server.
          </p>
          <div className="space-y-4">
            <div>
              <label htmlFor="share-link" className="mb-1 block text-sm font-medium">
                Editable link
              </label>
              <div className="flex gap-2">
                <input id="share-link" readOnly value={link} onFocus={(e) => e.target.select()} className={`${inputClass} font-mono text-xs`} />
                <button type="button" className={smallButton} onClick={() => void copy('link', link)}>
                  {copied === 'link' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="mt-1 text-xs text-muted">Opens as a copy in anyone’s browser. {link.length.toLocaleString()} characters.</p>
            </div>
            <div>
              <label htmlFor="share-image" className="mb-1 block text-sm font-medium">
                Image URL
              </label>
              <div className="flex gap-2">
                <input id="share-image" readOnly value={image} onFocus={(e) => e.target.select()} className={`${inputClass} font-mono text-xs`} />
                <button type="button" className={smallButton} onClick={() => void copy('image', image)}>
                  {copied === 'image' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="mt-1 text-xs text-muted">
                A PNG rendered on the server by the same layout engine. Use it as a blog’s <code>og:image</code>.{' '}
                <a href={image} target="_blank" rel="noreferrer" className="underline">
                  Open image
                </a>
              </p>
            </div>
            {left.length > 0 && (
              <p className="rounded-md bg-warn-bg px-3 py-2 text-xs text-warn-fg">
                Links do not include {left.join(', ').replace(/, ([^,]*)$/, ' or $1')}; those stay on this device. Export a file to share
                them.
              </p>
            )}
            {copied?.endsWith('-failed') && (
              <p role="alert" className="text-xs text-err">
                The browser blocked the clipboard. Select the text and copy it instead.
              </p>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
