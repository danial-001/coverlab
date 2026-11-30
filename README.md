# CoverLab

Cover images that survive every aspect ratio. Type a title, pick a layout, and switch between LinkedIn, Open Graph, square, portrait, and 16:9. The text reflows instead of clipping, and anything that no longer fits is flagged with a specific fix.

**Live demo:** _coming with the first deploy_ · **Part of:** The 50 Projects Challenge (#50, build 1 of 50)

![CoverLab editor](linkedin/assets/screenshot.png)

## What it does

CoverLab is a small design tool for people who publish often and want consistent cover images without opening a general-purpose design app. It runs entirely in your browser: designs, images, and exports never leave your device.

![Demo](linkedin/assets/demo.gif)

## The interesting part: one layout engine, one render path

Most quick design tools draw the preview with HTML/CSS and export with something else, so line breaks and spacing drift between what you see and what you download. CoverLab does it differently:

1. **Layouts are rules, not pixel positions.** Each layout declares regions, alignment, maximum lines, and a minimum readable size per text role, adjusted for landscape, square, and portrait ([ADR 004](docs/adr/004-constrained-layouts.md)).
2. **A deterministic text-fit solver** measures the real font files with opentype.js, breaks lines itself, and shrinks text step by step until each block fits. If it cannot fit at the readable minimum, it says so: _“Title needs 4 lines at the smallest readable size; this layout allows 3. Shorten it by about 29 characters.”_ ([ADR 002](docs/adr/002-opentype-measurement.md))
3. **The solver's output is serialized once, as plain SVG.** The same markup is the on-screen preview, the SVG export (fonts embedded), and the PNG export (drawn on a canvas at 1× or 2×) ([ADR 003](docs/adr/003-single-svg-render-path.md)).

Try it: open the demo, press `4` to switch to 4:5, then paste a very long title.

| 1.91:1 | 1:1 | 4:5 | 16:9 |
|---|---|---|---|
| ![](linkedin/assets/sizes-og.png) | ![](linkedin/assets/sizes-square.png) | ![](linkedin/assets/sizes-portrait.png) | ![](linkedin/assets/sizes-wide.png) |

## Features

- 6 layouts: Headline, Statement, Split image, Code snippet, Big number, Quote
- 4 sizes: 1200×630, 1080×1080, 1080×1350, 1600×900
- Checks: overflow, words too long, code lines too wide, text below its readable size, WCAG contrast
- Type scale: base size and ratio (1.2, 1.25, 1.333, 1.5)
- 5 themes, accent colours, 3 open-licence font pairings
- Local image with a focal point that stays in view at every crop
- Guides overlay: safe margin, 12-column grid, text blocks, link-preview crop band
- PNG (1×/2×) and SVG export
- Designs saved in IndexedDB; undo/redo; fully keyboard-operable

## Architecture

```
React UI ──▶ Zustand store (+ undo) ──▶ buildScene(design, measurer) ──▶ sceneToSvg()
                    │                         layout rules + fit solver        │
                    ▼                                                          ├─▶ preview
               IndexedDB                                                       ├─▶ SVG export
                                                                               └─▶ PNG export
```

`src/engine/` is pure TypeScript with no DOM, so it is tested in Node against the same font files the browser uses. Details in [docs/02-architecture.md](docs/02-architecture.md).

## Tech stack

| Layer | Choice |
|---|---|
| UI | React 19, TypeScript, Vite, Tailwind CSS 4, Radix UI |
| State | Zustand |
| Text measurement | opentype.js |
| Storage | IndexedDB via `idb` |
| Tests | Vitest, Playwright (Chromium + WebKit), pixelmatch |
| Hosting | Vercel (static) |

## Run locally

```bash
npm install          # also copies the font files into public/fonts
npm run dev          # http://localhost:5173
```

No environment variables are needed.

## Tests

```bash
npm test                              # 67 unit tests (engine, serializer, store)
npx playwright install chromium webkit
npm run test:e2e                      # 8 journeys × 2 browser engines
```

The key suite is [`invariants.test.ts`](src/engine/__tests__/invariants.test.ts): every layout × size × font pairing × content set, including deliberately oversized text, must either fit or produce a warning naming the field. The end-to-end suite also checks that the exported PNG matches the on-screen preview (measured difference: ≤ 0.001% of pixels). See [docs/04-qa.md](docs/04-qa.md).

## Limitations

- Designs are stored in this browser profile only; clearing site data deletes them.
- Latin-script text only (the bundled font subsets are Latin).
- Layouts are intentionally fixed; you cannot drag elements.
- Ligatures are ignored when measuring; a 2% width margin absorbs the difference.
- Editing needs a tablet-sized screen or larger; phones get preview and export.

## Docs

- [Product definition](docs/01-product.md)
- [Architecture](docs/02-architecture.md)
- [Design direction](docs/03-design.md)
- [QA report](docs/04-qa.md)
- [Decision records](docs/adr/)

## Credits

Fonts (SIL Open Font License 1.1, via Fontsource): Space Grotesk, Inter, Fraunces, Source Sans 3, IBM Plex Sans, IBM Plex Mono, JetBrains Mono.

## License

MIT
