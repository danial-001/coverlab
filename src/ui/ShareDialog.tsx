import { Download, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { imageApiUrl, MAX_PAYLOAD_CHARS, shareUrl } from '../engine/share';
import { download, slugify } from '../render/export';
import { createBackup } from '../store/backup';
import { useEditor } from '../store/editor';
import { AppDialog, Button, inputClass } from './primitives';
import { useUi } from './state';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function ShareDialog() {
  const open = useUi((s) => s.dialog === 'share');
  const current = useEditor((s) => s.current);
  const [copied, setCopied] = useState<string | null>(null);
  if (!current) return null;

  const origin = window.location.origin;
  const link = shareUrl(origin, current);
  const image = imageApiUrl(origin, current);
  const tooLong = link.length - origin.length - 4 > MAX_PAYLOAD_CHARS;
  const left = [current.image && 'the image', current.logo && 'the logo', current.customFont && `the custom font “${current.customFont.name}”`].filter(
    (x): x is string => !!x,
  );
  const leftText = left.join(', ').replace(/, ([^,]*)$/, ' and $1');

  async function copy(what: string, text: string) {
    setCopied((await copyText(text)) ? what : `${what}-failed`);
  }

  return (
    <AppDialog
      open={open}
      onOpenChange={(o) => {
        setCopied(null);
        useUi.getState().setDialog(o ? 'share' : null);
      }}
      title="Share"
      description="Send an editable copy, or use a server-rendered image URL."
      width="md:max-w-xl"
    >
      <div className="space-y-5">
        <section>
          <label htmlFor="share-link" className="mb-1 block text-[13px] font-medium">
            Editable link
          </label>
          <div className="flex gap-2">
            <input id="share-link" readOnly value={link} onFocus={(e) => e.target.select()} className={`${inputClass} font-mono text-xs`} />
            <Button size="md" onClick={() => void copy('link', link)} disabled={tooLong}>
              {copied === 'link' ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-fg-2">
            The design’s settings and text are packed into the part of the link after <code>#</code>, which browsers never send to a server. Nothing is
            uploaded when you copy it; whoever opens it gets their own copy. {link.length.toLocaleString()} characters.
          </p>
          {tooLong && <p className="mt-1 text-xs text-err">This design is too large for a link. Download a design file instead.</p>}
        </section>

        <section>
          <label htmlFor="share-image" className="mb-1 block text-[13px] font-medium">
            Image URL (server rendered)
          </label>
          <div className="flex gap-2">
            <input id="share-image" readOnly value={image} onFocus={(e) => e.target.select()} className={`${inputClass} font-mono text-xs`} />
            <Button size="md" onClick={() => void copy('image', image)}>
              {copied === 'image' ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-fg-2">
            Different data flow: here the design is in the query string, so the text is <strong className="text-fg">sent to the CoverLab server</strong> each time
            the image is requested, and may appear in hosting logs. The server renders a PNG with the same layout engine and does not store designs. Use it as a
            page’s <code>og:image</code>.{' '}
            <a href={image} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-accent-fg underline">
              Open image <ExternalLink size={11} aria-hidden="true" />
            </a>
          </p>
          <p className="mt-1 text-xs text-fg-2">Works on the deployed site; the local development server has no image API.</p>
        </section>

        {left.length > 0 && (
          <div className="rounded-lg bg-warn-bg px-3 py-2.5 text-[13px] text-warn-fg">
            <p>
              Neither the link nor the image URL includes {leftText}: those stay on this device, and the recipient (or the server image) will not show them.
            </p>
            <Button
              size="sm"
              variant="secondary"
              className="mt-2"
              icon={<Download size={14} aria-hidden="true" />}
              onClick={async () => download(await createBackup([current.id]), `${slugify(current.name)}.coverlab.json`)}
            >
              Download design file (includes them)
            </Button>
            <p className="mt-1.5 text-xs">The recipient opens it with Restore… in My designs.</p>
          </div>
        )}
        {copied?.endsWith('-failed') && (
          <p role="alert" className="text-xs text-err">
            The browser blocked the clipboard. Select the text and copy it instead.
          </p>
        )}
      </div>
    </AppDialog>
  );
}
