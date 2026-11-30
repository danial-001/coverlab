import { FACE_IDS, FACES, fontUrl, type FaceId } from '../data/fonts';
import { createOpentypeMeasurer, type Measurer } from '../engine/measure';

export type FontAssets = {
  measurer: Measurer;
  /** Base64 WOFF per face, for embedding in exports. */
  base64: Record<FaceId, string>;
};

export function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

let pending: Promise<FontAssets> | null = null;

/**
 * Loads every card font once. The same bytes are registered with the page
 * (FontFace), parsed for measurement, and kept as base64 for exports.
 */
export function loadFontAssets(): Promise<FontAssets> {
  pending ??= (async () => {
    const entries = await Promise.all(
      FACE_IDS.map(async (id) => {
        const res = await fetch(fontUrl(id));
        if (!res.ok) throw new Error(`Could not load font ${id}`);
        return [id, await res.arrayBuffer()] as const;
      }),
    );
    const buffers = {} as Record<FaceId, ArrayBuffer>;
    const base64 = {} as Record<FaceId, string>;
    for (const [id, buf] of entries) {
      buffers[id] = buf;
      base64[id] = arrayBufferToBase64(buf);
      const face = new FontFace(FACES[id].family, buf.slice(0));
      await face.load();
      document.fonts.add(face);
    }
    return { measurer: createOpentypeMeasurer(buffers), base64 };
  })();
  return pending;
}
