# LinkedIn caption: CoverLab v1.2 (draft, not posted)

Status: **Draft, ready for approval.** v1.2 is live at https://coverlab-danialwajahat.vercel.app (deployed 2026-12-01). Every claim below is from docs/04-qa.md.

## Caption (≈115 words)

Project 01/50 of my 50 Projects Challenge: CoverLab.

The problem: you design a cover at 1200×630, then need a square and a portrait version, and the title clips or shrinks until it's unreadable.

CoverLab keeps one content record and lays it out with rules for four sizes. You can see all of them at once, edit text right on the canvas, and adjust a single size without touching the others.

The engineering decision: every preview, export, thumbnail, and server image goes through one layout engine. Designs saved by the previous version render byte-for-byte the same, checked against 80 fixtures.

274 unit tests; 57 browser tests per engine.

🔗 https://coverlab-danialwajahat.vercel.app

#BuildInPublic #TypeScript #React #FrontendDevelopment

## Images (in this folder)

1. `01-editor.png`: editor with a selected text block (Technical launch preset)
2. `02-all-sizes.png`: All sizes view of the Project card preset
3. `03-carousel-export.png`: carousel export with four slides and per-slide checks

All three show real sample designs made in the app; no user data.

## Checklist before posting

- [x] v1.2 deployed and the live URL checked logged out (114/114 browser tests against production)
- [ ] Danial approved the final text
