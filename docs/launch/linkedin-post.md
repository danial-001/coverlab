# LinkedIn post: CoverLab (01/50), draft for approval

**Attach:** `coverlab-demo.mp4` (about 96 s, 1080p) with `coverlab-video-cover.png` (1920×1080) as the video thumbnail.
**Status:** draft. Not posted.

---

01/50 — CoverLab

I'm building 50 products, one at a time, and shipping each one in public. This is the first.

The problem: you design a cover image for a post, then you need it again as a link preview, a square post, a portrait carousel slide and a 16:9 thumbnail. Resizing usually means the headline gets cut off or shrunk until nobody can read it.

CoverLab takes one design and lays it out separately for all four sizes:
• Edit text right on the canvas
• See all four sizes side by side, each with a fit check
• If text won't fit or is hard to read, it names the block and offers a fix that keeps your words
• Export a PNG, every size as a ZIP, or a carousel PDF

The engineering decision: one layout engine and one SVG renderer produce the preview, every export and the server image API, so the file you download matches what you saw.

Tech: React, TypeScript, Vite, Zustand, IndexedDB and opentype.js for measuring text, hosted on Vercel. Tested with Vitest and Playwright in Chromium, WebKit and Firefox.

It's free, runs in your browser and needs no account. The cover of this video was made with CoverLab.

Try it: https://coverlab-danialwajahat.vercel.app
Code: https://github.com/danial-001/coverlab

#BuildInPublic #TypeScript #React

---

## Optional lines

- **User guide link** (only after the guide is shared publicly from its Share menu): `Step-by-step guide: <public guide link>`
- **Next project teaser:** `Next up: LoanShelf.` (the next build in the roadmap order)
- **Links in the first comment** instead of the post body, if you prefer that style.

## Fact check

Every claim matches the live app or the repository: four sizes, editing on the canvas, the All sizes view with fit checks, suggested fixes that never change the text, PNG/ZIP/PDF export, the single render path (ADR and `CLAUDE.md`), the tech stack in `package.json`, and tests passing in CI on all three browsers. No user counts, metrics or performance claims.
