# CoverLab — Product Definition

Status: **Approved** (2026-12-01) · Project #50 · Build order 1 of 50

## One-line pitch

A browser-based cover-image studio that turns a title and a few words into a polished social card, and keeps the composition intact when you switch between LinkedIn, Open Graph, square, and portrait sizes.

## Target user

A developer or technical writer who publishes regularly (blog posts, project launches, LinkedIn updates) and needs a consistent, good-looking cover image for each one, without opening Figma or fighting a general-purpose design tool.

The first real user is this challenge itself: CoverLab will produce the cover images for the other 49 LinkedIn posts.

## Problem

- General design tools are slow for a repeated, narrow job: same structure, different words.
- Resizing a design for another platform breaks it. Text overflows, gets cropped, or becomes unreadably small, and you only notice after posting.
- Quick template sites export blurry images, add watermarks, or require an account.

## Primary workflow

1. Open CoverLab, start from a layout (or a saved design).
2. Type the eyebrow, title, subtitle, and author line; optionally add a local image or logo.
3. Pick a theme (colours + font pairing) and adjust the type scale.
4. Switch aspect ratios. Each ratio re-fits the text; anything that no longer fits, or becomes too small or low-contrast, is flagged with a specific warning.
5. Export PNG (1× or 2×) or SVG. The file matches the preview exactly.
6. The design is saved locally and can be reopened, duplicated, or deleted.

## The engineering decision this project proves

**One layout engine, one render path.** Layouts are defined as constraints (regions, minimum readable sizes, alignment rules), not fixed pixel positions. A deterministic text-fit solver measures the real font, breaks lines, and picks the largest size that fits each region. Its output is rendered once, as SVG, and that same SVG drives the on-screen preview, the SVG export, and the PNG export.

Consequences a reviewer can check in under a minute:

- Switch 1.91:1 → 4:5 and the title reflows instead of clipping.
- Paste a very long title and you get a precise warning ("Title needs 4 lines; layout allows 3 — shorten by ~18 characters") rather than silent overflow.
- The exported PNG is exactly 1200×630 (or 2400×1260 at 2×) and visually matches the preview.

## v1 scope

| Feature | Why it is in v1 |
|---|---|
| 6 curated layouts: Headline, Centered Statement, Split Image, Code Snippet, Big Number, Quote | Enough variety for real posts; each tests the engine differently |
| 4 sizes: 1200×630 (Open Graph / LinkedIn link), 1080×1080 (square), 1080×1350 (4:5 portrait), 1600×900 (16:9) | The core "switch ratio, keep composition" behaviour |
| Text fields: eyebrow, title, subtitle, author/brand line, optional code or number | Covers every layout |
| Text-fit solver with warnings: overflow, below minimum size, too many lines, low contrast (WCAG ratio) | The standout feature |
| Type scale controls: base size and ratio (1.2 / 1.25 / 1.333 / 1.5) | Requested in the roadmap; drives the solver |
| 5 themes, 3 bundled open-licence font pairings | Distinct looks without a full colour picker |
| Accent colour: theme default + 5 swatches _(added during build, see QA report)_ | Makes the contrast check meaningful; all built-in themes pass on their own |
| Local image/logo upload with focal point, so cropping stays sensible across ratios | Images must survive ratio changes too |
| Alignment guides overlay: safe margins, grid, and platform crop zone | Makes the constraints visible |
| PNG export (1×, 2×) and SVG export with embedded fonts | The output that matters |
| Saved designs in IndexedDB: list, open, duplicate, rename, delete | Real reuse without an account |
| Undo / redo and keyboard shortcuts | Expected in any editor |
| Fully keyboard-operable editor; responsive down to tablet; read-only preview on phone | Accessibility is part of "done" |

## v1.1 scope (approved 2026-12-01)

After v1 shipped, Danial approved ten enhancements. Some of them move items out of "Not in v1"; the reasons are noted.

| # | Feature | Notes |
|---|---|---|
| 1 | **Batch export**: all 4 sizes as one ZIP | PNG, JPEG, WebP, or SVG |
| 2 | **Brand kit**: author, theme, accent, fonts, and logo saved once; applied to new designs or to the current one | The logo is a new scene element in the footer of every layout |
| 3 | **Project card** layout: series, progress (e.g. `01/50` drawn as a bar), name, one-liner, tag chips | Built for this challenge's posts |
| 4 | **Carousel PDF**: pick saved designs in order and export them as one PDF at a single size | LinkedIn shows PDFs as swipeable carousels. Each slide is an ordinary design with its own checks (ADR 006) |
| 5 | **Share as link**: the design is compressed into the URL fragment and opens as a copy | The fragment never reaches a server. Images, logos and custom fonts are not included (ADR 008) |
| 6 | **JPEG and WebP export** with an optional file-size target | Moves JPEG/WebP out of "Not in v1" |
| 7 | **Custom font upload** (TTF, OTF, WOFF) for headings or all text | Moves custom fonts out of "Not in v1". The user confirms they are licensed to embed the font |
| 8 | **More layouts and themes**: Before/after, Checklist, Stat grid; three new themes so every theme has a light/dark partner | 10 layouts, 8 themes |
| 9 | **Image API**: `/api/og` renders a design to PNG on the server with the same engine | The only server code. Text is drawn as glyph outlines (ADR 007) |
| 10 | **Polish**: JSON backup/restore, ligature-aware measurement, Latin Extended / Cyrillic / Greek / Vietnamese character sets loaded on demand | ADR 005 |

Still out: free-form dragging, accounts and cloud sync, image editing, AI features, collaboration.

## v1.2 scope (Enhancement and Release QA brief, 2026-12-01)

Brief: Danial's "CoverLab — Complete Enhancement and Release QA Master Prompt". The rules were: local-first, no accounts, no new cloud database, no paid services. This work does not deploy or post.

| Area | Delivered |
|---|---|
| Release blocker | Blank-scroll defect reproduced, root-caused, fixed, regression-tested (docs/defects/001) |
| Interface | Dark (default) and light interface themes; toolbar; library with Templates / My designs; inspector with Content / Appearance / Assets; checks bar; collapsible panels; drawers and phone sheets |
| Canvas | Click to select a text block, double-click or Enter to edit in place (IME-safe), zoom (Fit, 100%, ±), full-screen preview |
| Multi-size | All sizes view; composition (spacing, vertical position, alignment, line height, heading letter spacing) per design or per size, with Reset; image fit/fill, zoom and focal point per size; improved portrait composition for new designs |
| Checks | Each warning can offer fixes verified with the engine (switch size, compact spacing, another layout, theme accent, base size). Text is never edited |
| Templates | 12 presets in 6 directions (Editorial, Technical, Product, Geometric, Gradient, Data); decorations: grid, colour blocks, glow (position-aware contrast check), browser frame; "Use" creates a new design, "Apply look" keeps the text |
| Brand | Multiple named brand kits with palette, colour picker (HEX, recent colours), logo, default for new designs, preview before apply. The v1.1 kit migrates to "Default" |
| Designs | Search, collections, trash with undo and restore, design files (single-design bundles), save status that reflects real writes and quota errors |
| Export | Warning before export with Review issues / "… anyway"; progress and cancel for ZIP and PDF; carousel filmstrip with drag and button reordering and per-slide checks |
| Share | Share links version 2 (overrides included, version 1 links still open); privacy copy distinguishes the fragment link from the server image URL; missing assets named, with a design-file alternative |
| Safety | Uploads checked by content, not extension; SVG logos with scripts, handlers, foreignObject or external references refused; backups validated before anything is written |
| Context | Illustrative feed-post and link-card previews (unbranded, labelled as approximations) |

Still out: accounts, cloud sync, collaboration, free-form vector editing, per-size text.

## Not in v1

- **Free-form dragging of elements:** layouts are deliberately constrained; that is the point.
- **Accounts or cloud sync:** everything stays on the device (IndexedDB).
- **Custom font upload:** licensing and measurement edge cases; bundled fonts only.
- **JPEG/WebP export:** PNG and SVG cover the use case.
- **Image editing beyond focal point:** no filters, crops, or background removal.
- **AI-generated text or images:** out of scope for this product.
- **Sharing links or collaboration.**

## Demo data

Four sample designs created by us, no third-party content:

1. "Project 1 of 50: CoverLab" (Headline, Open Graph)
2. A blog-post cover with a code snippet (Code Snippet)
3. A metric card ("50 products · 10 domains") (Big Number)
4. A short quote card (Quote)

Backgrounds use generated gradients and SVG patterns. Fonts are SIL Open Font Licence, self-hosted, with attribution in the README.

## Success criteria

- [ ] Exported PNG dimensions are exact for every size and scale.
- [ ] Exported PNG matches the preview (automated pixel comparison within a small tolerance).
- [ ] Switching ratio never clips text silently: it either fits or shows a warning naming the field.
- [ ] The text-fit solver is covered by unit tests with known-answer cases.
- [ ] The full journey (pick layout → edit → switch ratio → export) passes in Playwright.
- [ ] The editor works with keyboard only; contrast warnings use the WCAG formula.
- [ ] Works offline after first load; nothing leaves the device.
- [ ] Deployed on Vercel with a public demo URL.

## Risks and open questions

- **Measurement vs rendering mismatch:** canvas `measureText` and SVG text can differ slightly. → Measure with the same font files, wait for `document.fonts.ready`, add a small safety margin, and test the gap per font.
- **Fonts in exported SVG/PNG:** external fonts don't load inside an SVG drawn to canvas. → Embed subsetted fonts as base64 `@font-face`, render pure SVG text (no `foreignObject`).
- **Browser differences (Safari):** → Playwright runs on Chromium and WebKit.
- **Scope creep toward a general design tool:** → anything not in the v1 table goes to a "later" list in the README.
