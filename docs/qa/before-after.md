# CoverLab v1.1 → v1.2: before and after

All images are real application screenshots from the production build, captured by `scripts/screens.mjs`. They contain only sample content.

| View | Before (v1.1) | After (v1.2) |
|---|---|---|
| Desktop editor, 1440 px | ![](before/desktop-1440.png) | ![](after/desktop-1440.png) |
| Portrait artwork | ![](before/portrait-1440.png) | ![](after/portrait-1440.png) |
| Small laptop, 1280×720 | ![](before/laptop-1280x720.png) | ![](after/laptop-1280x720.png) |
| Tablet, 820 px | ![](before/tablet-820.png) | ![](after/tablet-820.png) |
| Phone, 390 px | ![](before/phone-390.png) | ![](after/phone-390.png) |
| Share | ![](before/share.png) | ![](after/share.png) |

New in v1.2 (no v1.1 equivalent):

| | |
|---|---|
| Canvas selection | ![](after/selected-title.png) |
| Inline editing | ![](after/inline-edit.png) |
| All sizes | ![](after/all-sizes.png) |
| Templates | ![](after/templates.png) |
| Export / carousel | ![](after/export.png) ![](after/export-carousel.png) |
| Brand kits | ![](after/brand.png) |
| Context preview (illustrative) | ![](after/context.png) |
| Tablet drawer | ![](after/tablet-820-drawer.png) |
| Phone sheet | ![](after/phone-390-sheet.png) |
| Light interface | ![](after-light/desktop-1440.png) |

What changed visually:

- **Chrome:** the warm beige v1.1 chrome is now a graphite interface with a coral accent, plus a light interface option.
- **Inspector:** one long vertical list became Content / Appearance / Assets tabs with a checks bar at the top.
- **Image controls:** they appear only where a layout uses an image, with buttons to switch to one that does.
- **Portrait:** new portrait designs centre their text instead of leaving a void above the title.
- **Phones:** preview-only before; now full editing through bottom sheets.
- **Scroll defect:** the page no longer scrolls into a blank area (defect 001).
