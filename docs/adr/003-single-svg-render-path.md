# ADR 003: One scene, one SVG serializer for preview and export

Date: 2026-12-01 · Status: Accepted

## Context

The product promise is "the file matches the preview". Tools that render the preview with HTML/CSS and the export with a different method (canvas drawing, a screenshot library, `foreignObject`) drift apart in line breaks, spacing, and font loading.

## Options considered

1. **HTML/CSS preview + html-to-image export** — easy to style, but export depends on `foreignObject` and the browser's line breaking, which we cannot test outside a browser.
2. **Canvas drawing for both** — exact, but the preview is a bitmap (blurry when zoomed, no SVG export).
3. **Engine produces a scene with pre-broken lines; one serializer emits SVG for all outputs.**

## Decision

Option 3. `buildScene()` returns rectangles, images, and text lines with exact x/y/size. `sceneToSvg()` writes plain SVG (`<rect>`, `<image>`, `<text>`, gradients) with no `foreignObject`.

- Preview: the SVG is mounted in the page and uses the page's `@font-face` (same files).
- SVG export: same SVG with the fonts embedded as base64 `@font-face`.
- PNG export: the embedded-font SVG is drawn on a canvas at 1× or 2×.

## Consequences

- Line breaking is ours, not the browser's, so it is identical everywhere and testable.
- Exported SVGs include font data (tens of KB per font); acceptable for this use.
- Rich text (bold words inside a title) is out of scope; each block has one style.
