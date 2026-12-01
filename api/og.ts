// Vercel function: GET /api/og → PNG. See server/og.ts and ADR 007.
import { handleOg } from '../server/og.js';

export function GET(request: Request): Response {
  try {
    const r = handleOg(new URL(request.url));
    if (!r.ok) {
      return Response.json({ error: r.error }, { status: r.status, headers: { 'Cache-Control': 'no-store' } });
    }
    return new Response(r.png as BodyInit, {
      headers: {
        'Content-Type': 'image/png',
        // Output depends only on the URL, so the CDN can keep it for a long time.
        'Cache-Control': 'public, max-age=86400, s-maxage=31536000, immutable',
        'X-CoverLab-Warnings': String(r.warnings),
      },
    });
  } catch (e) {
    console.error('og render failed', e);
    return Response.json({ error: 'Rendering failed.' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
