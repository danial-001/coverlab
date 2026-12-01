// Checks for files users upload. Types are decided by the bytes, not the file
// name or the browser-reported MIME type, and SVG logos are rejected when they
// contain anything active or anything that would fetch from the network.

const BOM = new RegExp('^' + String.fromCharCode(0xfeff));

export type SniffedType = 'image/png' | 'image/jpeg' | 'image/webp' | 'image/svg+xml' | null;

/** Identifies an image from its first bytes (and, for SVG, its text). */
export function sniffImage(bytes: Uint8Array): SniffedType {
  const b = bytes;
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (
    b.length >= 12 &&
    String.fromCharCode(b[0]!, b[1]!, b[2]!, b[3]!) === 'RIFF' &&
    String.fromCharCode(b[8]!, b[9]!, b[10]!, b[11]!) === 'WEBP'
  ) {
    return 'image/webp';
  }
  const head = new TextDecoder('utf-8', { fatal: false }).decode(b.subarray(0, 1024)).replace(BOM, '').trimStart();
  if ((head.startsWith('<?xml') || head.startsWith('<svg') || head.startsWith('<!--')) && /<svg[\s>]/i.test(head)) return 'image/svg+xml';
  return null;
}

/** Things an SVG logo may not contain: scripts, embedded HTML, event handlers, external references. */
const ACTIVE_PATTERNS: [RegExp, string][] = [
  [/<script[\s>]/i, 'a script'],
  [/<foreignObject[\s>]/i, 'embedded HTML (foreignObject)'],
  [/<(iframe|embed|object|audio|video|canvas)[\s>]/i, 'embedded content'],
  [/\son[a-z]+\s*=/i, 'an event handler attribute'],
  [/javascript:/i, 'a javascript: link'],
  [/@import/i, 'a stylesheet import'],
  [/<!ENTITY/i, 'an XML entity declaration'],
];

/**
 * Returns null when the SVG text is safe to store and embed, or a reason when
 * it is not. Links may only point inside the file (#id) or to inline images.
 */
export function svgProblem(text: string): string | null {
  for (const [re, what] of ACTIVE_PATTERNS) if (re.test(text)) return `This SVG contains ${what}, so it cannot be used as a logo.`;
  for (const m of text.matchAll(/(?:xlink:)?href\s*=\s*["']([^"']*)["']/gi)) {
    const ref = m[1]!.trim();
    if (!ref.startsWith('#') && !/^data:image\/(png|jpeg|webp|gif);base64,/i.test(ref)) {
      return 'This SVG links to an external file, so it cannot be used as a logo. Embed images or use a PNG.';
    }
  }
  for (const m of text.matchAll(/url\(\s*["']?([^"')]*)/gi)) {
    const ref = m[1]!.trim();
    if (!ref.startsWith('#') && !/^data:/i.test(ref)) return 'This SVG loads an external resource, so it cannot be used as a logo.';
  }
  return null;
}

export const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

/**
 * Checks an uploaded picture: allowed type by content, matching the claimed
 * type, and (for SVG) free of active content. Returns the real type or a message.
 */
export async function checkPicture(file: Blob, allowSvg: boolean): Promise<{ type: Exclude<SniffedType, null> } | { error: string }> {
  const bytes = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  const type = sniffImage(bytes);
  const allowed = allowSvg ? 'PNG, JPEG, WebP, or SVG' : 'PNG, JPEG, or WebP';
  if (!type || (type === 'image/svg+xml' && !allowSvg)) return { error: `That file is not a ${allowed} image.` };
  if (file.type && file.type !== type && !(file.type === 'image/jpg' && type === 'image/jpeg')) {
    return { error: `That file's contents (${type.split('/')[1]!.replace('+xml', '').toUpperCase()}) do not match its type (${file.type}).` };
  }
  if (type === 'image/svg+xml') {
    const problem = svgProblem(await file.text());
    if (problem) return { error: problem };
  }
  return { type };
}
