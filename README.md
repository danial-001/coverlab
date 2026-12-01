# CoverLab

Cover images that survive every aspect ratio. Write your text once, pick a layout, and CoverLab lays it out for LinkedIn/Open Graph (1.91:1), square, portrait (4:5), and 16:9. Text reflows instead of clipping, and anything that cannot fit is flagged with a specific fix.

**Live demo:** https://coverlab-danialwajahat.vercel.app (v1.1 until the v1.2 branch is deployed) · **Part of:** the 50 Projects Challenge (#50, build 1 of 50)

![CoverLab editor](linkedin/v1.2/01-editor.png)

## What it does

- **One content record, four sizes.** See them all in the **All sizes** view; adjust spacing, vertical position, alignment, or image crop for one size without touching the others.
- **Edit on the canvas.** Click a text block to select it and jump to its field; double-click (or press Enter) to edit in place.
- **Checks that say why.** Overflow, words too long, text below its readable size, WCAG contrast (including over decorations), and characters a font cannot draw. Where possible, one-click fixes are offered; each is tested with the engine first and never edits your words.
- **Templates.** 12 presets in six directions: Editorial, Technical, Product, Geometric, Gradient, Data. "Use" creates a new design; "Apply look" keeps your text.
- **Brand kits.** Several named kits with author line, theme, fonts, palette, and logo; one can be the default for new designs.
- **Export.** PNG, JPEG, or WebP at 1× or 2× (optional file-size limit), SVG with embedded fonts, all four sizes as a ZIP, or several designs as a carousel PDF.
- **Share.** An editable link (the design lives in the URL fragment, never sent to a server) or a server-rendered image URL for `og:image`.
- **Your data stays local.** Designs, images, fonts, and kits live in this browser (IndexedDB). Back up and restore with a JSON file; designs go to a recoverable trash.

![All sizes view](linkedin/v1.2/02-all-sizes.png)

## The interesting part: one engine, one render path

1. **Layouts are rules, not positions.** Each layout declares regions, alignment, line limits, and a readable minimum per text role, per aspect class ([ADR 004](docs/adr/004-constrained-layouts.md)). Composition settings and per-size overrides adjust those rules ([ADR 009](docs/adr/009-per-size-overrides-and-layout-revision.md)).
2. **A deterministic text-fit solver** measures the real font files (advances, GPOS kerning, ligatures), breaks lines itself, and shrinks text step by step, never below the readable minimum ([ADR 002](docs/adr/002-opentype-measurement.md), [ADR 005](docs/adr/005-character-sets-and-ligatures.md)).
3. **One SVG serializer** produces the preview, thumbnails, every export, and the server image API ([ADR 003](docs/adr/003-single-svg-render-path.md), [ADR 007](docs/adr/007-server-image-api.md)).

**Compatibility is tested, not assumed:** designs saved by v1.1 render byte-for-byte the same after the v1.2 migration (80 fixtures). The exported PNG matches the preview to within 0.001% of pixels.

## Tech stack

| Layer | Choice |
|---|---|
| UI | React 19, TypeScript, Vite 8, Tailwind CSS 4, Radix UI (Dialog, DropdownMenu, Popover, Tabs, Tooltip, Slider), lucide-react |
| State | Zustand |
| Text measurement | opentype.js, plus our own GPOS pair-kerning reader |
| Storage | IndexedDB via `idb` (designs, picture bytes, fonts, settings) |
| Compression | fflate (share links, ZIP) |
| Server rendering | @resvg/resvg-js in a Vercel function |
| Tests | Vitest; Playwright (Chromium, WebKit, and Firefox in CI); pixelmatch; pdf-lib; axe-core |
| Hosting | Vercel (static site + one function) |

## Run locally

```bash
npm install          # also copies the font files into public/fonts
npm run dev          # http://localhost:5173 (the /api image route runs only on Vercel or with `vercel dev`)
npm run build && npm run preview   # production build on http://localhost:4173
```

No environment variables are needed.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` / `build` / `preview` | Vite dev server, production build, preview of the build |
| `npm test` | 274 unit and integration tests (engine, render, store, server) |
| `npm run test:e2e` | Playwright: 57 tests per engine (Chromium + WebKit locally; + Firefox in CI). `BASE_URL=<url>` tests a deployment |
| `npm run lint` / `typecheck` | ESLint, `tsc -b` |
| `npm run fonts` / `fonts:manifest` | Copy font files / regenerate the character-set manifest |
| `node scripts/layout-audit.mjs` | Measures document overflow at 17 widths |
| `node scripts/screens.mjs` / `launch-shots.mjs` | QA and launch screenshots |

## Storage model

| IndexedDB store | Holds |
|---|---|
| `designs` | Design records (schema version 2; older records are migrated on load) |
| `images` | Uploaded pictures and logos as bytes |
| `fonts` | Uploaded fonts as bytes |
| `settings` | Brand kits, recent colours |

UI preferences (interface theme, panel state, onboarding) are in `localStorage`. Clearing site data removes everything, so use **Back up all**.

## Export and share limitations

- Share links and the image API do not carry pictures, logos, or custom fonts. The Share dialog names what is left out and offers a design file instead.
- The image API receives the design's text in its query string (it is a server request); editable links do not.
- Carousel PDF pages are images (text not selectable); up to 20 slides.
- WebP export depends on the browser's encoder; some Safari versions cannot encode it.

## Deploy

The project is a Vite static site plus `api/og.ts` (a Vercel Node function). `vercel.json` sets the build, security headers, and function settings (bundling `public/fonts/**`).

```bash
npx vercel deploy --prod
```

Relative imports in code the function reaches must end in `.js`, because Vercel runs it as unbundled Node ESM.

## Docs

- [Product definition](docs/01-product.md) (v1, v1.1, v1.2 scope)
- [Architecture](docs/02-architecture.md) · [Design direction](docs/03-design.md)
- [QA report](docs/04-qa.md) · [Defect 001: blank scroll area](docs/defects/001-blank-scroll-area.md) · [Before / after](docs/qa/before-after.md)
- [Decision records](docs/adr/)

## Credits

Fonts (SIL Open Font License 1.1, via Fontsource): Space Grotesk, Inter, Fraunces, Source Sans 3, IBM Plex Sans, IBM Plex Mono, JetBrains Mono.

## License

MIT
