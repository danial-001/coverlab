# ADR 005: Character sets loaded on demand, ligatures read from the font

Date: 2026-12-01 · Status: Accepted · Extends ADR 002

## Context

v1 shipped only the Latin file of each font. Any character outside it, such as "ł", "Привет" or "Tiếng Việt", was drawn as a missing-glyph box, with no warning. The measurer also skipped ligatures, while browsers apply them. That left a small width error, which the 2% safety margin absorbed.

## Options considered

1. **One full font file per face.** Simple, but 4–10× more bytes on first load for text most users never type.
2. **Fontsource's character-set files (latin, latin-ext, vietnamese, cyrillic, cyrillic-ext, greek), loaded when the text needs them.**
3. **Let the browser fall back to a system font.** The measurer would be measuring a different font from the one drawn, which breaks ADR 002.

## Decision

Option 2.

- `scripts/build-font-manifest.mjs` reads each file's `unicode-range` from Fontsource's CSS into `src/data/fontSubsets.ts` (committed).
- At start-up the page loads only the Latin file of each face. When the design's text contains a character from another set, that file is fetched, registered as a `FontFace` with the same family and its `unicode-range`, and added to the measurer.
- The measurer resolves each character the way browsers resolve `@font-face` rules: the last-defined file whose range covers it and that has the glyph.
- Exports embed only the files whose ranges the drawn text touches.
- A character that no file of the face can draw produces a `missing-glyph` warning naming the characters. Space Grotesk and Fraunces have no Cyrillic or Greek; the Technical and Grotesk body fonts do.

**Kerning:** pair kerning is read from the GPOS `kern` feature by `src/engine/gposKern.ts`, including extension (type 9) lookups. opentype.js does not follow those, so it reported zero kerning for Inter, Source Sans 3 and IBM Plex Sans. Fonts without a GPOS kern feature fall back to opentype.js's legacy `kern` table support. A unit test checks that our values equal opentype.js's on the fonts it reads correctly.

**Ligatures:** the measurer applies the font's standard ligature table (`liga`, lookup type 4) itself. opentype.js's full shaping pipeline still throws on contextual lookups in Inter and Source Sans 3, so we do not call it. Browsers turn off optional ligatures when letter-spacing is set, so tracked labels are measured without them.

## Consequences

- The invariant test now includes Latin Extended, Cyrillic, Greek and Vietnamese content.
- Unit tests check that the "fi" ligature is applied (2 contours instead of 3), that it changes width where the font says it should (Source Sans 3 "ft"), and that tracking turns it off.
- The 2% width margin stays, for contextual alternates (`calt`) that we still do not apply.
- `public/fonts` grows from 13 to 53 files (884 KB on disk). A Latin-only visitor downloads the same 10 files as before.
