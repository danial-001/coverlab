# ADR 006: A carousel is an ordered list of saved designs, written as a PDF by our own writer

Date: 2026-12-01 · Status: Accepted

## Context

LinkedIn shows an uploaded PDF as a swipeable carousel. We wanted multi-slide export without turning CoverLab into a slide editor.

## Options considered

1. **Add slides inside a design** (a design holds N contents). This changes the data model, undo history, the inspector and every layout.
2. **A carousel is a list of existing designs in order**, each rendered at one shared size. Every slide is already a design, with its own checks.
3. **A PDF library (pdf-lib, jsPDF).** 300–500 KB for what is, here, a few dozen lines of output.

## Decision

Options 2 and a small writer.

- The Export panel's Carousel tab picks designs, orders them (up/down), and chooses 4:5 or 1:1. It reports how many slides have open checks at that size before you export.
- Each slide goes through the normal path: `buildScene` → `sceneToSvg` → canvas at 2× → JPEG (quality 0.9).
- `src/render/pdf.ts` writes a PDF 1.4 file with one page per JPEG (DCTDecode image XObject drawn full-page). Page size is the card size at 0.75 pt per CSS pixel.
- Unit tests load the output with pdf-lib, a dev-only dependency, to check the page count, page size and title. End-to-end tests check a downloaded carousel the same way.

## Consequences

- No new data model; a slide is edited like any design, and "Duplicate" is how you add a slide in the same style.
- Pages are images, so text in the PDF is not selectable. Fine for a social carousel; noted in the README.
- Up to 20 slides per carousel, to keep the PDF small.
