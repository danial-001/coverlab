# CoverLab — Architecture

Version 1.1 · Updated 2026-12-01

## Overview

CoverLab is a single-page app that runs in the browser, plus **one** server endpoint. The editor, storage and every export stay in the browser. The image API (`/api/og`) is a Vercel function that runs the same engine in Node (ADR 007).

The core is a **pure layout engine** that turns a design into a *scene*: positioned shapes and pre-broken text lines. One SVG serializer turns that scene into markup, and every output uses it:

- the live preview
- SVG, PNG, JPEG and WebP export
- the ZIP of all sizes
- the carousel PDF
- the server image API

## Diagram

```mermaid
flowchart LR
  subgraph Browser
    subgraph UI[React UI]
      Inspector[Inspector, Brand kit,\nShare, Export panels] -->|actions| Store
      Store[(Zustand store\n+ undo history)] --> Preview
    end
    Store -->|design| Engine
    Fonts[Font loader\nLatin up front,\nother sets on demand] --> Measure
    subgraph Engine[Layout engine - pure TS]
      Layouts[10 layouts] --> Fit[Fit solver,\nchecklist and chip fitting]
      Measure[Measurer: advances,\nGPOS kerning, ligatures] --> Fit
      Fit --> Scene[Scene + warnings]
    end
    Scene --> SVG[sceneToSvg]
    SVG --> Preview
    SVG --> Exports[SVG / PNG / JPEG / WebP\nZIP of 4 sizes\nCarousel PDF]
    Store <-->|autosave| IDB[(IndexedDB: designs,\npicture bytes, fonts,\nbrand kit)]
    Store -->|#d= payload| Link[Share link]
  end

  subgraph Vercel[Vercel function /api/og]
    Q[?d= payload or\nquery fields] --> Norm[normalizeDesign]
    Norm --> Engine2[same engine]
    Engine2 --> SVG2[sceneToSvg\noutlined text]
    SVG2 --> Resvg[resvg → PNG]
  end
  Link -. same payload .-> Q
```

## Components

| Component | Responsibility | Technology |
|---|---|---|
| `src/engine/` | Sizes, type scale, measuring, line breaking, fitting, 10 layouts, contrast, warnings, input validation (`schema.ts`), share payloads (`share.ts`). No DOM, no React | TypeScript, opentype.js, fflate |
| `src/render/` | Scene → SVG, font loading and embedding, raster export with a file-size target, ZIP, PDF writer, downloads | TypeScript, Canvas API, fflate |
| `src/store/` | Editor state, undo/redo, brand kit, custom fonts, IndexedDB persistence, backup and restore | Zustand, idb |
| `src/ui/` | Editor shell, inspector, popovers (Export, Share, Brand kit), designs list, templates | React, Tailwind CSS, Radix UI |
| `src/data/` | Themes, font pairings, generated character-set manifest, samples | TypeScript |
| `server/`, `api/og.ts` | Image API: query → design → scene → outlined SVG → PNG | Node, @resvg/resvg-js |

## Data model

```ts
type Design = {
  id: string;
  name: string;
  layoutId: 'headline' | 'statement' | 'split' | 'code' | 'number' | 'quote'
          | 'project' | 'compare' | 'checklist' | 'stats';
  sizeId: 'og' | 'square' | 'portrait' | 'wide';
  themeId: 'ink' | 'paper' | 'signal' | 'sunrise' | 'forest' | 'mint' | 'carbon' | 'mono';
  fontPairId: 'grotesk' | 'editorial' | 'technical';
  accent: string | null;                       // #RRGGBB or theme default
  customFont: { id: string; name: string; use: 'display' | 'all' } | null;
  typeScale: { base: number; ratio: 1.2 | 1.25 | 1.333 | 1.5 };
  content: Record<Field, string>;              // 14 fields, kept across layouts
  image: { blobId; width; height; focalX; focalY } | null;
  logo: { blobId; width; height } | null;
  createdAt: number; updatedAt: number;
};
```

Records saved by v1 have fewer fields. On load, `normalizeDesign` fills them in and replaces any invalid value with a default. The same function checks backups, share links and image API requests.

IndexedDB (`coverlab`, version 2):

| Store | Key | Value |
|---|---|---|
| `designs` | `id` | `Design` |
| `images` | `blobId` | `{ type, bytes: ArrayBuffer }` (v1 records may be `Blob`) — design images and logos |
| `fonts` | `id` | `{ id, name, format, type, bytes }` — uploaded fonts |
| `settings` | `'brandKit'` | `BrandKit` |

Binary data is stored as bytes rather than Blobs because some WebKit builds cannot put a Blob into IndexedDB. The QA pass found that v1 image uploads failed in WebKit for this reason.

## Key flows

### Render a design (every edit)

1. The store updates the `Design`.
2. If the text contains characters outside the loaded character sets, the font loader fetches those files. It registers them with the page and the measurer, then asks for a re-render (ADR 005).
3. `buildScene(design, measurer)` picks the effective font pairing (the custom font if it is loaded, otherwise the pairing plus an info note). It then runs the layout:
   - regions are set per aspect class;
   - the fit solver shrinks each block until it fits, never below the role's readable minimum;
   - checklists and tag chips use the same rule with one shared size;
   - stat cells and before/after panels are fitted twice so siblings share a size.
4. Anything that cannot fit, is too small, fails contrast, or uses characters the font cannot draw becomes a warning naming the field.
5. The scene is serialized to SVG and shown in the preview.

### Export

| Output | Path |
|---|---|
| SVG | Scene → SVG with only the needed font files embedded (`unicode-range` per file) |
| PNG / JPEG / WebP | Same SVG → `<img>` → canvas at 1× or 2× → `toBlob`. For JPEG/WebP with a limit, a binary search over quality finds the highest quality under the limit. If the browser cannot encode the format (WebP in some Safari versions), the user gets a clear error |
| All sizes (ZIP) | The design at each of the 4 sizes, re-fitted per size, in one ZIP (fflate) |
| Carousel PDF | Chosen designs at one size → JPEG at 2× → one PDF page each (`render/pdf.ts`, ADR 006) |

### Share and image API

- **Share link:** the design is reduced to its settings and non-empty text, compressed into the fragment `#d=…`, and opened as a copy on arrival (ADR 008).
- **Image API:** `/api/og?d=…` (or `?title=…&layout=…`). The input is normalized, the scene built with a measurer loaded from `public/fonts`, and the text drawn as outlines from the measurer's own glyph walk. resvg turns it into a PNG.

### Brand kit, custom fonts, backup

- **Brand kit:** stored in `settings`. When "Use for new designs" is on, new designs get its theme, fonts, accent, custom font, logo and author. "Apply to this design" applies it as one undo step.
- **Custom fonts:** the file's first bytes are checked (TTF, OTF or WOFF; WOFF2 is rejected with a message), then it is parsed with opentype.js and must have Latin letters. It is stored as bytes and registered under the family `CL Custom <id>`. A design whose font is not in this browser falls back with an info note.
- **Backup:** one JSON file with designs, pictures (data URLs), fonts (base64) and the brand kit. Restore re-validates everything and adds designs as copies. The brand kit is restored only if this browser has none.

## Invariants

| Invariant | Enforced by |
|---|---|
| Text is never silently clipped: every block either fits or a warning names its field | Fit solver + invariant test: 10 layouts × 4 sizes × 3 pairings × 10 content sets (incl. stress and non-Latin) |
| Every output comes from the same scene and serializer | Single `buildScene` + `sceneToSvg`; preview-vs-export pixel test; server-vs-browser pixel test |
| Default themes pass WCAG 4.5:1 in every layout | Theme and layout contrast tests |
| Untrusted input never reaches the renderer unchecked | `normalizeDesign` whitelists every value; share/API tests with hostile input |
| Switching layout or size never deletes content | Content is layout-independent; store test |
| Nothing leaves the device unless the user shares it | No network calls besides font files; share data lives in the URL fragment |

## Security and privacy

- No accounts, cookies or analytics. The only server code is the stateless image API.
- User text is XML-escaped; no `foreignObject`. Colours must be `#RRGGBB`; ids must match `[\w-]{1,64}`.
- Share payloads are capped at 12,000 characters and 64 KB after decompression. Image API queries are capped at 14,000 characters.
- Uploaded images and logos are type- and size-checked (8 MB / 2 MB). SVG logos are drawn through `<image>`, where scripts do not run.
- The Content-Security-Policy in `vercel.json` stays strict: same-origin scripts, `data:`/`blob:` images and fonts only.

## Failure handling

| Situation | Behaviour |
|---|---|
| Fonts not loaded yet | Preview shows a loading state |
| A character set fails to load | The text keeps its current measurement; the missing-glyph check names the characters |
| IndexedDB unavailable | Editor still works; banner says designs won't be saved |
| Damaged share link | Banner with the specific reason; nothing is created |
| Browser cannot encode WebP | Error suggests PNG or JPEG |
| File-size limit unreachable | Export still downloads the smallest version and says how large it is |
| Image API given bad input | 400 with a JSON message; invalid values fall back to defaults |

## Deployment

| Piece | Host | Notes |
|---|---|---|
| Static build (`dist/`) | Vercel | No environment variables |
| `api/og.ts` | Vercel Node function | Bundles resvg's native binary and `public/fonts/**` (`includeFiles`); 1 GB memory, 15 s limit; responses cached by URL |

Relative imports in code that the function reaches use `.js` extensions. Vercel compiles each file to Node ESM without bundling, so extensionless imports fail at runtime; this happened on the first v1.1 deploy.

## Interface (v1.2)

- `src/ui/App.tsx`: fixed-height grid shell (toolbar, notices, body, phone nav). Panels are docked from 1024 px, drawers between 768 and 1023 px, and bottom sheets on phones (ADR 010).
- `Library` (Templates / My designs), `Inspector` (checks bar; Content / Appearance / Assets), `Stage` (canvas with selection and inline editing, zoom, All sizes, full screen).
- Dialogs: Export, Share, Brand kits, Restore, Help, Context preview. Primitives in `src/ui/primitives.tsx`; tokens for the dark and light interface in `src/index.css`.
- `src/engine/fixes.ts` suggests fixes for checks; each is applied to a copy and run through the engine before it is offered.

## Decisions

- [ADR 001: Client-only app with React, Vite, and Zustand](adr/001-client-only-react-vite.md)
- [ADR 002: Measure text with opentype.js](adr/002-opentype-measurement.md)
- [ADR 003: One scene, one SVG serializer for preview and export](adr/003-single-svg-render-path.md)
- [ADR 004: Constrained layouts instead of free-form positioning](adr/004-constrained-layouts.md)
- [ADR 005: Character sets on demand, ligatures from the font](adr/005-character-sets-and-ligatures.md)
- [ADR 006: Carousel from saved designs, own PDF writer](adr/006-carousel-from-designs.md)
- [ADR 007: Server image API with outlined text](adr/007-server-image-api.md)
- [ADR 008: Share links in the URL fragment](adr/008-share-links-in-fragment.md)
- [ADR 009: Per-size overrides and layout revision](adr/009-per-size-overrides-and-layout-revision.md)
- [ADR 010: Editor shell, drawers, interface themes](adr/010-editor-shell-and-interface-themes.md)
