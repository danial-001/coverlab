# Demo storyboard: CoverLab v1.2 (45–60 s)

A plan for a screen recording of the real app. This is **not** a claim that a video exists yet. Every step uses features that passed QA (docs/04-qa.md). Record at 1440×900, dark interface, with a fresh browser profile so only sample content appears.

| # | Time | On screen | Action | Caption overlay |
|---|---|---|---|---|
| 1 | 0–4 s | Editor, Project 1 of 50 sample | Hold on the canvas | "One design, four sizes" |
| 2 | 4–10 s | Canvas | Click the title (field focuses), double-click, type a new title, press Enter | "Edit right on the canvas" |
| 3 | 10–16 s | Toolbar | Press 2, 3, 4, 1: the title reflows at each size | "Text reflows instead of clipping" |
| 4 | 16–22 s | All sizes view | Press A; hover the four cards with their "fits" badges | "Compare every size at once" |
| 5 | 22–30 s | Content tab | Paste a much longer title; the status shows "1 check"; open the checks bar | "It tells you what does not fit" |
| 6 | 30–35 s | Checks | Click a suggested fix (for example "Switch to 4:5"); the status returns to "All text fits" | "Fixes are tested before they are offered" |
| 7 | 35–40 s | Appearance → Composition | Choose "Only 4:5" → Centre; show the "4:5 only" badge; switch to 1.91:1 to show it unchanged | "Adjust one size without touching the others" |
| 8 | 40–47 s | Brand kits dialog | Choose a saved kit; show the preview; Apply to this design | "Apply your brand in one step" |
| 9 | 47–56 s | Export dialog | All sizes (ZIP) → then Carousel PDF with three slides → Download | "PNG, JPEG, WebP, SVG, ZIP, or a carousel PDF" |
| 10 | 56–60 s | End card made in CoverLab (Project card preset, 4:5) | Hold | "coverlab-danialwajahat.vercel.app" |

## Excluded

- **Image API (`/api/og`):** not shown, because the v1.2 server renderer has not been deployed and verified live.
- **Firefox:** not shown, because it was verified in CI only.
- **Drag-to-reorder in the carousel:** checked manually only; use the arrow buttons on screen instead.

## Capture notes

- `node scripts/launch-shots.mjs` produces the three stills.
- A script similar to `scripts/capture.mjs` can record this storyboard with Playwright's `recordVideo`.
