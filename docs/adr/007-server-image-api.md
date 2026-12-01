# ADR 007: Server image API with the same engine, text drawn as glyph outlines

Date: 2026-12-01 · Status: Accepted · Extends ADR 001 and ADR 003

## Context

Blogs and static sites want an `og:image` URL, not a file they upload by hand. CoverLab was client-only (ADR 001). We added one server endpoint, without a second layout implementation.

## Options considered

1. **Headless Chrome on the server** (Puppeteer). Pixel-identical to the editor, but a 50+ MB function and slow cold starts.
2. **Satori / @vercel/og.** Fast, but it lays out its own JSX with flexbox, so it would be a second layout engine (ADR 003 forbids that).
3. **Our engine in Node + resvg.** `buildScene` is pure TypeScript and already runs in Node tests; resvg rasterizes SVG natively. resvg does not read `@font-face` rules, so text must be outlines.

## Decision

Option 3.

- `GET /api/og?d=<share payload>` (the same payload as share links, ADR 008), or simple parameters (`title`, `subtitle`, `layout`, `theme`, `fonts`, `size`, `accent`, …). Every value is validated by `normalizeDesign`; unknown values fall back to defaults.
- `server/og.ts` builds the scene with a measurer loaded from `public/fonts` (every character set). `sceneToSvg(scene, { outlineWith })` emits each text line as a `<path>` built from the measurer's own glyph walk: same advances, kerning and ligatures as measurement. resvg renders the PNG.
- Responses are cached for a long time (`s-maxage=31536000, immutable`): the output depends only on the URL. Errors are JSON with status 400. The number of open checks is returned in `X-CoverLab-Warnings`.
- Pictures, logos and custom fonts are not available on the server, so they are dropped.

## Consequences

- One layout engine and one serializer still drive every output. The end-to-end suite compares the server PNG with the browser's PNG export of the same design: **0.016%** of pixels differ in Chromium and **0.001%** in WebKit. The test fails above 0.5% on Windows and macOS. On all platforms it also checks geometry: the same lines in the same places, and no line drawn wider than measured beyond the 2% margin. On Linux, Chromium draws hinted body text about 2.4% narrower than measured, which is safe.
- The comparison paid for itself on day one. It first showed about 0.5% difference (1.1% on Linux CI), with text drifting right along each line. That exposed a v1 measurement bug: opentype.js reported no kerning for fonts that store it in GPOS extension lookups. The fix is `gposKern.ts` (see ADR 005).
- The function bundles resvg's native binary and the font files (`includeFiles` in `vercel.json`).
- This is the project's only server code. Everything else stays in the browser.
