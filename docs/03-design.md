# CoverLab — Design Direction

## Audience and tone

Developers and technical writers who want a good-looking result quickly. The editor should feel like a precise instrument: calm, neutral chrome so the card is the most colourful thing on screen, with exact measurements visible the way a lab bench shows readings.

## Primary surface

A **canvas-first editor**. The card sits on a neutral pasteboard in the centre; tools sit on the sides and stay out of the way.

```
┌────────────────────────────────────────────────────────────────────────┐
│ ◧ CoverLab   Project 1 of 50 ▾   [1.91:1][1:1][4:5][16:9]  ↶ ↷  ⌗  Export │
├──────────────┬───────────────────────────────────────┬─────────────────┤
│ Layouts      │                                       │ Content         │
│ ▢ ▢ ▢        │        ┌───────────────────┐          │  Eyebrow        │
│ ▢ ▢ ▢        │        │                   │          │  Title      42  │
│              │        │      the card     │          │  Subtitle       │
│ Designs      │        │                   │          │ Style           │
│ • Project 1  │        └───────────────────┘          │  Theme ● ● ● ● ●│
│ • Code cover │        1200 × 630 · 1.91:1 · 2 checks │  Fonts / Scale  │
│ + New        │                                       │ Image           │
│              │                                       │ Checks          │
└──────────────┴───────────────────────────────────────┴─────────────────┘
```

## Visual system (editor chrome)

| Token | Value | Use |
|---|---|---|
| Font (UI) | IBM Plex Sans 400/500/600 | Labels, controls, body |
| Font (readings) | IBM Plex Mono 400/500 | Dimensions, ratios, character counts, sizes |
| Pasteboard | `#EDEBE6` with a faint 16px dot grid | Behind the card |
| Panel | `#FBFAF7` | Side panels, top bar |
| Hairline | `#DEDBD3` | Borders, dividers |
| Ink | `#17171C` | Primary text, primary button background |
| Muted | `#66656B` | Secondary text (≥ 4.5:1 on panel) |
| Accent (signal) | `#E8481C` | Selection, focus rings, active size, current layout |
| Warning | text `#92400E` on `#FEF3C7` | Fit and contrast warnings |
| Error | `#B42318` | Failed upload/export |
| OK | `#166534` on `#DCFCE7` | "All text fits" state |
| Radius | 6px controls, 10px panels | |
| Spacing | 4px base scale (4, 8, 12, 16, 24, 32) | |

The primary button is ink with white text. Orange is reserved for "where you are" (selection and focus), so it never competes with the card's own colours.

## Card themes

| Theme | Background | Text | Secondary | Accent |
|---|---|---|---|---|
| Ink | `#0F1222` | `#F5F3EE` | `#A9ADC1` | `#FF6A3D` |
| Paper | `#F3EEE3` | `#1C1A17` | `#5E574C` | `#B8441E` |
| Signal | gradient `#2B3BFF` → `#7A2BD6` | `#FFFFFF` | `#DCD9FF` | `#FFD24A` |
| Forest | `#0E2A22` | `#EAF4EE` | `#9FC2B3` | `#7BE3A9` |
| Mono | `#FFFFFF` | `#0A0A0A` | `#454545` | `#0A0A0A` |

## Font pairings (card)

| Pairing | Display (title, number, quote) | Body (subtitle) | Label (eyebrow, author) |
|---|---|---|---|
| Grotesk | Space Grotesk 700 | Inter 400 | Inter 600, uppercase, tracked |
| Editorial | Fraunces 600 | Source Sans 3 400 | Source Sans 3 600, uppercase, tracked |
| Technical | IBM Plex Sans 700 | IBM Plex Sans 400 | IBM Plex Mono 500 |

Code blocks always use JetBrains Mono 400. All fonts are SIL Open Font Licence, self-hosted via Fontsource.

## Key screens

1. **Editor** (above): the whole product. Layout thumbnails in the left rail render live with the user's own text, so choosing a layout shows the real result.
2. **Export popover:** format (PNG / SVG), scale (1× / 2×) with resulting pixel size shown in mono, filename preview, Download button. If there are open warnings, a one-line reminder appears above the button (export is never blocked).
3. **Phone view (< 768px):** card preview with size switcher and Export only; a note says editing needs a larger screen.

## States

| State | Treatment |
|---|---|
| First visit | Opens the "Project 1 of 50" sample with a dismissible 3-step hint strip |
| Fonts loading | Card area shows a skeleton with the card's aspect ratio |
| No warnings | Green "All text fits at 1200 × 630" line under the card |
| Warnings | Amber count under the card; each warning in Checks names the field, the problem, and a fix, and clicking it focuses the field. The offending block gets a dashed amber outline in the guides layer |
| No designs saved / storage unavailable | Friendly empty state; storage banner when IndexedDB is unavailable |
| Upload error | Inline message under the upload control |
| Export error | Toast with retry; SVG suggested as fallback |

## Motion

- Size switching animates the card frame's aspect ratio (200ms ease-out); text re-fits instantly.
- Panels and popovers fade/slide 120ms.
- Everything respects `prefers-reduced-motion` (no animated transitions).

## Accessibility

- **Keyboard path:** Tab through top bar → layouts → canvas region → inspector. Size switcher and theme swatches are radio groups (arrow keys). Shortcuts: `Ctrl+Z` / `Ctrl+Shift+Z` undo/redo, `Ctrl+E` export, `G` toggle guides (when not typing), `1–4` switch size (when not typing).
- **Contrast:** chrome text ≥ 4.5:1; card themes checked by the engine itself, and failures appear as warnings.
- **Announcements:** an `aria-live="polite"` region announces warning count changes and export completion.
- **Preview semantics:** the card SVG has `role="img"` and an `aria-label` built from its text.
- **Breakpoints:** ≥ 1200 full three-column; 768–1199 the left rail collapses to icons; < 768 preview-only.
