# LinkedIn post — #50 CoverLab (Project 1 of 50)

Status: **Draft (v1.1)** — awaiting Danial's approval. Not posted.

## Post

I'm starting a challenge: 50 software products across 10 engineering areas, built and shipped one at a time. Each one is small, but each one has to show one engineering decision you can check in under a minute.

Project 1 of 50: CoverLab 🎨

You write a post, make a nice cover image at 1200×630, then need a square version for the feed and a portrait one for mobile. Resize it and the title overflows, gets cropped, or shrinks until nobody can read it. Usually you only notice after you've posted.

CoverLab treats layouts as rules instead of fixed positions. A small text-fit engine measures the real font files (advances, kerning, ligatures), breaks lines itself, and shrinks text until it fits. If it can't fit at a readable size, it tells you exactly why: "Title needs 4 lines; this layout allows 3. Shorten it by about 29 characters."

The decision I'm happiest with: one layout engine and one SVG serializer produce everything. That covers the preview, the PNG/JPEG/WebP/SVG exports, a ZIP of all four sizes, a carousel PDF, and an image API that renders the same card on the server. The tests check that they agree:
→ exported PNG vs on-screen preview: ≤ 0.001% of pixels differ
→ server-rendered PNG vs browser export: 0.016%

That second test earned its place on day one. It first showed text drifting right along each line. The cause: the font library I use silently reported zero kerning for three of my fonts. I wrote a small reader for the font's kerning table, and the drift went from 0.45% of pixels to 0.016%.

What's in it:
→ 10 layouts, 4 sizes, 8 themes in light/dark pairs
→ Warnings for overflow, readability, contrast, and characters a font can't draw
→ Brand kit, your own fonts, share links that never touch a server
→ 130 unit tests + 38 end-to-end runs in Chrome's and Safari's engines

It also made the cover image for this post.

🔗 Live demo: https://coverlab-danialwajahat.vercel.app
💻 Code: https://github.com/danial-001/coverlab

Next up: LoanShelf, equipment lending for labs and small production teams.

#BuildInPublic #TypeScript #React #FrontendDevelopment #SoftwareEngineering

## Media

- [x] Demo video (24s, v1.1): `assets/demo.mp4` (upload this as the post video)
- [x] Cover image, Project card layout 4:5: `assets/project-card.png` (use instead of the video if you prefer an image post)
- [x] Link-preview cover 1200×630: `assets/cover.png`
- [x] Editor screenshot: `assets/screenshot.png`

## Checklist

- [x] No invented metrics or claims (every number is from docs/04-qa.md)
- [x] Simulated parts: none
- [x] Links work when logged out (repo public; live site and image API checked without login)
- [ ] Danial approved the final text
