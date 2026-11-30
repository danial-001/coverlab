# CoverLab — Architecture

## Overview

CoverLab is a client-only single-page application. There is no server: the app is static files on Vercel, and all designs, images, and exports stay in the browser.

The core is a **pure layout engine** that turns a design document into a *scene* (positioned shapes and pre-broken text lines). One SVG serializer turns that scene into markup, and every output uses it: the live preview, the SVG export, and the PNG export.

## Diagram

```mermaid
flowchart LR
  subgraph UI[React UI]
    Inspector[Inspector panels] -->|actions| Store
    Store[(Zustand store\n+ undo history)] --> Preview
    Store --> Warnings[Warnings panel]
  end

  Store -->|design doc| Engine
  subgraph Engine[Layout engine - pure TS]
    Layouts[Layout definitions] --> Fit[Text-fit solver]
    Measure[opentype.js measurer] --> Fit
    Fit --> Scene[Scene + warnings]
  end

  Scene --> SVG[SVG serializer]
  SVG --> Preview[Preview\npage-loaded fonts]
  SVG --> SvgExport[SVG export\nembedded fonts]
  SVG --> PngExport[PNG export\nSVG → canvas]

  Store <-->|autosave| IDB[(IndexedDB\ndesigns + image blobs)]
```

## Components

| Component | Responsibility | Technology |
|---|---|---|
| `src/engine/` | Sizes, type scale, measuring, line breaking, fitting, layouts, contrast, warnings. No DOM, no React | TypeScript, opentype.js |
| `src/render/` | Scene → SVG string, font embedding, PNG rasterization, downloads | TypeScript, Canvas API |
| `src/store/` | Editor state, undo/redo history, IndexedDB persistence | Zustand, idb |
| `src/ui/` | Editor shell, inspector, size switcher, guides overlay, designs list | React, Tailwind CSS, Radix UI |
| `src/data/` | Themes, font pairings, sample designs | TypeScript |

## Data model

```ts
type Design = {
  id: string;            // uuid
  name: string;
  layoutId: LayoutId;    // 'headline' | 'statement' | 'split' | 'code' | 'number' | 'quote'
  sizeId: SizeId;        // 'og' | 'square' | 'portrait' | 'wide'
  themeId: ThemeId;
  fontPairId: FontPairId;
  typeScale: { base: number; ratio: 1.2 | 1.25 | 1.333 | 1.5 };
  content: {
    eyebrow: string; title: string; subtitle: string; author: string;
    code: string; number: string; numberLabel: string;
  };
  image: { blobId: string; focalX: number; focalY: number } | null; // focal 0..1
  createdAt: number; updatedAt: number;
};
```

Content is kept for every field even when the current layout does not show it, so switching layouts never loses text.

IndexedDB (`coverlab` database):

| Store | Key | Value |
|---|---|---|
| `designs` | `id` | `Design` |
| `images` | `blobId` | `Blob` (user-uploaded image, max 8 MB, PNG/JPEG/WebP) |

## Key flows

### Render a design (every edit)

1. The store updates the `Design`.
2. `buildScene(design, measurer)`:
   - resolves the size (e.g. 1200×630) and the layout definition;
   - computes the target size of each text role from the type scale (`base × ratio^n`, scaled to the canvas);
   - lays out the layout's regions, then runs the **fit solver** per text block: it breaks lines with real glyph advances and shrinks the size step by step until the block fits its line limit and the stack fits its region, never going below the role's minimum;
   - records a warning for anything that cannot fit at the minimum size, falls below the readable size, or fails the contrast check.
3. The scene is serialized to SVG and shown in the preview. The guides overlay is a separate SVG layer and is never exported.

### Export PNG

1. Build the scene (same function), serialize with `embedFonts: true` and the image inlined as a data URL.
2. Load the SVG blob into an `Image`, wait for `decode()`, draw it on a canvas at 1× or 2×, then `canvas.toBlob('image/png')`.
3. Download as `coverlab-<name>-<width>x<height>.png`.

### Autosave

Edits are debounced (400 ms) and written to IndexedDB. The history stack (max 100 entries) is in memory only.

## Invariants

| Invariant | Enforced by |
|---|---|
| Text is never silently clipped: every block either fits or produces a warning naming the field | Fit solver + unit tests across all layouts × sizes × sample content |
| Preview, SVG export, and PNG export come from the same scene | Single `buildScene` + `sceneToSvg`; Playwright pixel comparison |
| Exported PNG dimensions are exactly size × scale | Unit test on export dimensions; Playwright check of the downloaded file |
| Switching layout or size never deletes content | Content is layout-independent; store test |
| Nothing leaves the device | No network calls after load; fonts are self-hosted |

## Security and privacy

- No backend, accounts, cookies, or analytics.
- Uploaded images are type- and size-checked, stored as blobs in IndexedDB, and shown via object URLs.
- User text is XML-escaped in the SVG serializer (no raw HTML or `foreignObject`), so it cannot inject markup.

## Failure handling

| Situation | Behaviour |
|---|---|
| Fonts not loaded yet | Preview shows a loading state; the engine waits for its measurer, which loads the same font files |
| IndexedDB unavailable (private mode) | Editor still works; banner explains designs won't be saved |
| Image too large or wrong type | Inline error, nothing stored |
| PNG export fails (browser quirk) | Error toast; SVG export remains available |

## Deployment

| Piece | Host | Notes |
|---|---|---|
| Static build (`dist/`) | Vercel | No environment variables, no serverless functions |

## Decisions

- [ADR 001: Client-only app with React, Vite, and Zustand](adr/001-client-only-react-vite.md)
- [ADR 002: Measure text with opentype.js](adr/002-opentype-measurement.md)
- [ADR 003: One scene, one SVG serializer for preview and export](adr/003-single-svg-render-path.md)
- [ADR 004: Constrained layouts instead of free-form positioning](adr/004-constrained-layouts.md)
