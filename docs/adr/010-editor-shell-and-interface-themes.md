# ADR 010: Fixed-height editor shell, drawers below 1024 px, interface themes

Date: 2026-12-01 · Status: Accepted

## Context

- **Defect 001:** the v1.1 page could grow taller than the viewport and scroll into a blank area. The cause was hidden file inputs positioned relative to `<body>`.
- **Narrow screens:** at 768–1023 px, the two side panels left the canvas too small to use, and phones had no editing at all.
- **Interface theme:** the brief asks for a dark editor by default, plus a light option independent of the artwork theme.

## Decision

- **Shell.** A CSS grid fixed to `100dvh` (with a `100vh` fallback) and `overflow: hidden`, with rows toolbar / notices / body / phone nav. Every track uses `minmax(0, …)`, and every scrolling region is `position: relative` with `overscroll-behavior: contain`. Zooming the artwork scrolls inside the stage, never the page. `body` is never set to `overflow: hidden` to hide a symptom.
- **Breakpoints, chosen from content fit:**
  - **≥ 1280 px:** docked library (16.5 rem), stage, and inspector (21.5 rem).
  - **1024–1279 px:** docked but narrower (14 rem / 19 rem); the library starts closed.
  - **768–1023 px:** both panels are drawers over the stage, with a scrim. Opening one closes the other.
  - **< 768 px:** a compact toolbar plus bottom navigation (Designs, Content, Style, Assets) that opens the same panels as bottom sheets. Export stays in the toolbar.
- **Overlays.**
  - Radix Dialog for Export, Share, Brand kits, Restore, Help and Context preview: focus trap, Escape, focus return, centred modal from 768 px, bottom sheet below.
  - Radix DropdownMenu for New, per-design actions and overflow.
  - Radix Popover for the colour picker; Radix Tabs for the library and inspector.
  - Menus use collision padding and scroll internally.
  - Dialog close buttons have no tooltip: one would open on the initial focus and swallow the first Escape (found in QA).
- **Interface themes.** Semantic tokens (`shell`, `panel`, `raised`, `line`, `fg`, `fg-2`, `accent`, …) defined for `data-ui-theme="dark|light"` on `<html>`. Every text pair was checked for WCAG AA (lowest: 4.91:1, white on the light accent). The choice is stored in `localStorage`. The artwork theme is part of the design and is not affected.

## Consequences

- `e2e/layout.spec.ts` checks 16 widths. Document scroll width and height stay within the viewport, and wheel gestures leave the page at (0, 0). Other tests open every menu and dialog and the drawers, and check document width again.
- Panels are not resizable by dragging; collapsing them is the supported way to get more canvas.
- Only one drawer at a time between 768 and 1023 px.
