# CoverLab

Cover images that survive every aspect ratio. Type a title, pick a layout, and switch between LinkedIn, Open Graph, square, portrait and 16:9. The text reflows instead of clipping, and anything that no longer fits is flagged with a specific fix.

**Live demo:** https://coverlab-danialwajahat.vercel.app · **Part of:** The 50 Projects Challenge (#50, build 1 of 50)

![CoverLab editor](linkedin/assets/screenshot.png)

## What it does

CoverLab is a small design tool for people who publish often and want consistent cover images without opening a general-purpose design app. The editor runs entirely in your browser: designs, images, fonts and exports stay on your device unless you choose to share a link.

![Demo](linkedin/assets/demo.gif)

## The interesting part: one layout engine, one render path

Most quick design tools draw the preview with HTML/CSS and export with something else, so line breaks and spacing drift between what you see and what you download. CoverLab works differently:

1. **Layouts are rules, not pixel positions.** Each layout declares regions, alignment, maximum lines, and a minimum readable size per text role, adjusted for landscape, square and portrait ([ADR 004](docs/adr/004-constrained-layouts.md)).
2. **A deterministic text-fit solver** measures the real font files (advances, kerning and ligatures), breaks lines itself, and shrinks text step by step until each block fits. If it cannot fit at the readable minimum, it says so: _“Title needs 4 lines at the smallest readable size; this layout allows 3. Shorten it by about 29 characters.”_ ([ADR 002](docs/adr/002-opentype-measurement.md), [ADR 005](docs/adr/005-character-sets-and-ligatures.md))
3. **The solver's output is serialized once, as plain SVG.** The same markup is the on-screen preview, every export (SVG, PNG, JPEG, WebP, ZIP, carousel PDF) and the server image API ([ADR 003](docs/adr/003-single-svg-render-path.md), [ADR 007](docs/adr/007-server-image-api.md)).

The tests hold it to that. The exported PNG matches the on-screen preview to within 0.001% of pixels, and the server-rendered PNG matches the browser's to within 0.02%.

Try it: open the demo, press `4` to switch to 4:5, then paste a very long title.

| 1.91:1 | 1:1 | 4:5 | 16:9 |
|---|---|---|---|
| ![](linkedin/assets/sizes-og.png) | ![](linkedin/assets/sizes-square.png) | ![](linkedin/assets/sizes-portrait.png) | ![](linkedin/assets/sizes-wide.png) |

## Features

- **10 layouts:** Headline, Statement, Split image, Code snippet, Big number, Quote, Project card (progress bar + tag chips), Before / after, Checklist, Stat grid
- **4 sizes:** 1200×630, 1080×1080, 1080×1350, 1600×900
- **Checks:** overflow, words too long, code lines too wide, text below its readable size, WCAG contrast, and characters the font cannot draw
- **Type scale:** base size and ratio (1.2, 1.25, 1.333, 1.5)
- **Look:** 8 themes in light/dark pairs, accent colours, 3 open-licence font pairings, or your own font (TTF/OTF/WOFF)
- **Characters:** Latin, Latin Extended, Vietnamese, Cyrillic and Greek; extra character sets load only when your text needs them
- **Brand kit:** author, theme, fonts, accent and logo saved once and applied to new designs
- **Export:** PNG, JPEG or WebP at 1× or 2× with an optional file-size limit, SVG, **all four sizes as one ZIP**, or several designs as a **carousel PDF** for LinkedIn
- **Share:** an editable link with the design packed into the URL fragment (nothing uploaded), plus an **image URL** for `og:image`
- **Backup / restore:** every design, picture, font and the brand kit in one JSON file
- Local image with a focal point that stays in view at every crop; guides overlay; undo/redo; fully keyboard-operable

## Image API

```
GET /api/og?d=<share payload>
GET /api/og?title=Hello&subtitle=World&layout=quote&theme=paper&fonts=editorial&size=square
```

The API returns a PNG rendered by the same engine, with text drawn as glyph outlines. Fields: `eyebrow`, `title`, `subtitle`, `author`, `code`, `number`, `numberLabel`, `tags`, `items`, `stats`, … Options: `layout`, `theme`, `fonts`, `size`, `accent`, `base`, `ratio`. Invalid values fall back to defaults. The `X-CoverLab-Warnings` header counts open checks. See [ADR 007](docs/adr/007-server-image-api.md).

## Architecture

```
React UI ──▶ Zustand store (+ undo) ──▶ buildScene(design, measurer) ──▶ sceneToSvg()
                    │                         layout rules + fit solver        │
                    ▼                                                          ├─▶ preview
               IndexedDB                                                       ├─▶ SVG / PNG / JPEG / WebP / ZIP / PDF
                                                                               └─▶ /api/og (Node + resvg, outlined text)
```

`src/engine/` is pure TypeScript with no DOM, so the same code runs in the browser, in Node tests, and in the Vercel function, against the same font files. Details in [docs/02-architecture.md](docs/02-architecture.md).

## Tech stack

| Layer | Choice |
|---|---|
| UI | React 19, TypeScript, Vite, Tailwind CSS 4, Radix UI |
| State | Zustand |
| Text measurement | opentype.js |
| Storage | IndexedDB via `idb` |
| Compression | fflate (share links, ZIP) |
| Server rendering | @resvg/resvg-js on a Vercel function |
| Tests | Vitest, Playwright (Chromium + WebKit), pixelmatch, pdf-lib |
| Hosting | Vercel |

## Run locally

```bash
npm install          # also copies the font files into public/fonts
npm run dev          # http://localhost:5173  (the /api route runs on Vercel, or via `vercel dev`)
```

No environment variables are needed.

## Tests

```bash
npm test                              # 130 unit tests (engine, serializer, exports, store, image API)
npx playwright install chromium webkit
npm run test:e2e                      # 19 journeys × 2 browser engines
BASE_URL=https://coverlab-danialwajahat.vercel.app npm run test:e2e   # against a deployment
```

The key suite is [`invariants.test.ts`](src/engine/__tests__/invariants.test.ts). Every layout × size × font pairing × content set, including deliberately oversized and non-Latin text, must either fit or produce a warning naming the field. See [docs/04-qa.md](docs/04-qa.md).

## Limitations

- Designs are stored in this browser profile; use **Back up all** to move them.
- Share links and the image API do not include pictures, logos or custom fonts.
- Carousel PDF pages are images (text is not selectable).
- Layouts are intentionally fixed; you cannot drag elements.
- Contextual alternates are not measured; a 2% width margin absorbs the difference.
- Editing needs a tablet-sized screen or larger; phones get preview and export.

## Docs

- [Product definition](docs/01-product.md) (v1 and v1.1 scope)
- [Architecture](docs/02-architecture.md)
- [Design direction](docs/03-design.md)
- [QA report](docs/04-qa.md)
- [Decision records](docs/adr/)

## Credits

Fonts (SIL Open Font License 1.1, via Fontsource): Space Grotesk, Inter, Fraunces, Source Sans 3, IBM Plex Sans, IBM Plex Mono, JetBrains Mono.

## License

MIT
