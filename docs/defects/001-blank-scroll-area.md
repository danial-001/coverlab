# Defect 001: Blank scroll area below (and beside) the editor

Status: **Fixed** in v1.2 · Severity: release blocker · Found: user report, 2026-12-01

## Report

Scrolling the editor could move the whole page and reveal a blank strip, with the toolbar leaving the screen. The reviewer measured a document height of 1251 px in a 936 px-high window at 1348 px wide.

## Reproduction

`node scripts/layout-audit.mjs` (Playwright, Chromium, production build), before the fix:

| Viewport | Document height | Wheel over editor moves page to |
|---|---|---|
| 320–767 wide (phone/tablet layouts) | = viewport | (0, 0) |
| 768–1023 wide × 1024 | 1285 | (0, 261) |
| 1024–1279 × 900 | 1285 | (0, 385) |
| 1280–1920 × 900 | 1251 | (0, 351) |
| 1348 × 936 (reviewer's) | **1251** | (0, 315) |

Horizontal overflow (scroll width > client width) was **not** reproduced at any of the 17 widths in Chromium. The "white strip" was the page scrolling vertically into the area below the editor. Full measurements: `docs/qa/baseline/audit.json` and screenshots in `docs/qa/baseline/`.

## Root cause

The file inputs for **Upload logo**, **Upload font**, **Upload image** and **Restore** are visually hidden with Tailwind's `sr-only` (`position: absolute; width: 1px; …`).

None of their ancestors was positioned, so their containing block was the page itself. Each one sat where it falls in the long, internally scrolling inspector and design list, up to y = 1251 for **Upload logo**. That stretched the document. The panels themselves (`overflow-y: auto`) were sized correctly, but an absolutely positioned descendant escapes an overflow container unless the container (or something between them) is positioned.

## Fix

- The scrolling panels are now the containing block (`position: relative`), so hidden inputs are clipped by and scroll with their panel. v1.2 rebuilt the shell as a fixed-height grid (`100dvh` with a `100vh` fallback, `min-width: 0` / `min-height: 0` tracks), with every scroll region positioned. No `overflow: hidden` on `body` was used to hide the symptom.
- Regression test: `e2e/layout.spec.ts` checks 16 widths. At each one, document scroll width ≤ client width + 1 and scroll height ≤ client height + 1, and wheel gestures over the middle, right edge and bottom-left leave the page at (0, 0). It fails on the old code (9 of 16 widths) and passes with the fix.

## Not reproduced

- Horizontal overflow in Chromium at any tested width. The v1.2 matrix also checks WebKit and Firefox (see the QA report).
