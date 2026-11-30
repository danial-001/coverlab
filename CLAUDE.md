# CLAUDE.md — CoverLab

Project #50 of the 50 Projects Challenge (build order 1). Shared rules: `../00-hub/conventions.md`.

## What this is

A client-only cover-image studio: constrained layouts, a text-fit solver, and one SVG render path for preview, SVG export, and PNG export. Scope is fixed by `docs/01-product.md`; do not add features outside v1 without asking.

## Commands

```bash
npm install
npm run dev          # Vite dev server on http://localhost:5173
npm test             # Vitest (engine + render + store)
npm run test:e2e     # Playwright (Chromium + WebKit)
npm run lint
npm run typecheck
npm run build
```

## Structure

- `src/engine/` — pure TypeScript layout engine. No DOM, no React. Everything here is unit-tested with the real fonts.
- `src/render/` — scene → SVG string, font embedding, PNG export, downloads.
- `src/store/` — Zustand editor store, undo history, IndexedDB persistence.
- `src/ui/` — React components.
- `src/data/` — themes, font pairings, sample designs.
- `public/fonts/` — the .woff files used by both the page and the measurer.
- `e2e/` — Playwright tests.

## Rules

- The invariant: **text is never silently clipped**. Any change to layouts or the solver must keep `src/engine/__tests__/invariants.test.ts` green.
- Preview and export must both go through `buildScene` + `sceneToSvg`. Never add a second render path.
- User text goes into SVG only through the escaping serializer.
- Record significant technical choices as ADRs in `docs/adr/`.
- Follow `docs/03-design.md` for colours, fonts, and states.
