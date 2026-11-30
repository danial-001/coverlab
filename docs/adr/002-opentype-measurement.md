# ADR 002: Measure text with opentype.js

Date: 2026-12-01 · Status: Accepted (revised the same day, see "Implementation note")

## Context

The text-fit solver needs the width of every word at every candidate size. Measurements must match what is rendered, and the solver must be testable with known answers.

## Options considered

1. **Canvas `measureText`** — built in and fast, but only available in a browser; unit tests would need a fake measurer, so tests would not prove anything about real fonts. Results can vary slightly between browsers.
2. **opentype.js reading the bundled font files** — the same glyph advances and kerning in Node and in every browser; tests run against the real fonts. Costs ~170 KB of JavaScript and a font parse at startup.

## Decision

Option 2. The engine takes a `Measurer` interface; the production measurer is backed by opentype.js and loads the exact `.woff` files the app ships. Unit tests load the same files from disk.

## Implementation note

opentype.js 2.0's shaping pipeline always runs a glyph-composition step that throws on lookups some of our fonts contain. Since every font is a Latin-only subset, the measurer skips shaping and sums glyph advances plus pair kerning (`charToGlyph` + `getKerningValue`). Ligatures such as "fi" are not applied; their width difference is far smaller than the solver's 2% safety margin.

## Consequences

- Known-answer tests ("this title at 69px in Space Grotesk breaks into these 2 lines") are possible and deterministic.
- Browser text rendering can still differ by a fraction of a pixel per line; the solver keeps a 2% horizontal safety margin, and the Playwright pixel comparison guards against drift (measured difference: ≤ 0.001% of pixels in Chromium and WebKit).
- Startup waits for the fonts to parse; the preview shows a short loading state.
