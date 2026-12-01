# CLAUDE.md — CoverLab

Project #50 of the 50 Projects Challenge (build order 1). Shared rules: `../00-hub/conventions.md`.

## What this is

A cover-image studio: constrained layouts, a text-fit solver, and one SVG render path for the preview, every export format, and the server image API. Scope is fixed by `docs/01-product.md` (v1 table plus the approved v1.1 table); do not add features outside it without asking.

## Commands

```bash
npm install          # also copies the font files into public/fonts
npm run dev          # Vite dev server on http://localhost:5173 (no /api locally)
npm test             # Vitest (engine, render, store, server)
npm run test:e2e     # Playwright (Chromium + WebKit); BASE_URL=<url> to test a deployment
npm run lint
npm run typecheck
npm run build
npm run fonts:manifest  # regenerate src/data/fontSubsets.ts after changing scripts/font-faces.mjs
```

## Structure

- `src/engine/`: pure TypeScript layout engine, plus input validation (`schema.ts`) and share payloads (`share.ts`). No DOM, no React. Unit-tested with the real fonts.
- `src/render/`: scene → SVG, font loading/embedding, raster/ZIP/PDF export, downloads.
- `src/store/`: Zustand editor store, undo history, brand kit, custom fonts, IndexedDB persistence, backup/restore.
- `src/ui/`: React components.
- `src/data/`: themes, font pairings, generated character-set manifest, samples.
- `server/` + `api/og.ts`: the image API (Vercel function).
- `public/fonts/`: the .woff files used by the page, the measurer, exports and the API (copied at install, not committed).
- `e2e/`: Playwright tests.

## Rules

- The invariant: **text is never silently clipped**. Any change to layouts or the solver must keep `src/engine/__tests__/invariants.test.ts` green.
- Every output goes through `buildScene` + `sceneToSvg`. Never add a second render path (the API uses `outlineWith`, not a different layout).
- User text goes into SVG only through the escaping serializer. Anything from outside the editor (IndexedDB, backups, links, API queries) goes through `normalizeDesign`.
- Relative imports in `src/engine`, `src/data`, `src/render/svg.ts`, `server` and `api` must end in `.js`: Vercel runs the function as unbundled Node ESM.
- Store binary data in IndexedDB as bytes, not Blobs (WebKit).
- Every new design field needs a default in `normalizeDesign` that reproduces the previous output; `compat.test.ts` (80 v1.1 fixtures) must stay green.
- Overrides per size are presentation only (spacing, alignment, crop); content is never per-size.
- UI: use the tokens in `src/index.css` and the primitives in `src/ui/primitives.tsx` (Radix-based). Every scroll region must be `position: relative` (see docs/defects/001). Dialog close buttons have no tooltip.
- Local e2e runs use 2 workers; Firefox runs in CI only (crashes on the dev PC).
- Record significant technical choices as ADRs in `docs/adr/`.
- Follow `docs/03-design.md` for colours, fonts, and states.
