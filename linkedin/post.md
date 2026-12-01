# LinkedIn post — #50 CoverLab (Project 1 of 50)

Status: **Draft** — awaiting Danial's approval

## Post

I'm starting a challenge: 50 software products across 10 engineering areas, built and shipped one at a time. Each one is small, but each one has to show one engineering decision you can check in under a minute.

Project 1 of 50: CoverLab 🎨

You write a post, make a nice cover image at 1200×630, then need a square version for the feed and a portrait one for mobile. Resize it and the title overflows, gets cropped, or shrinks until nobody can read it. Usually you only notice after you've posted.

CoverLab treats layouts as rules instead of fixed positions. A small text-fit engine measures the real font files, breaks lines itself, and shrinks text until it fits. If it can't fit at a readable size, it tells you exactly why: "Title needs 4 lines; this layout allows 3. Shorten it by about 29 characters."

The decision I'm happiest with: the preview, the SVG export and the PNG export all come from the same SVG. There's no second render path that can drift. The end-to-end tests compare the exported PNG with the on-screen preview pixel by pixel in Chrome's and Safari's engines, and they match.

What's in it:
→ 6 layouts, 4 sizes, live reflow when you switch
→ Warnings for overflow, readability and contrast
→ PNG and SVG export, no account, nothing leaves your browser
→ 67 unit tests + 16 end-to-end runs in CI

It also made the cover image for this post.

🔗 Live demo: https://coverlab-mu.vercel.app
💻 Code: https://github.com/danial-001/coverlab

Next up: LoanShelf, equipment lending for labs and small production teams.

#BuildInPublic #TypeScript #React #FrontendDevelopment #SoftwareEngineering

## Media

- [x] Demo video (25s): `assets/demo.mp4` (upload this as the post video)
- [x] Cover image: `assets/cover.png`
- [x] Editor screenshot: `assets/screenshot.png`

## Checklist

- [x] No invented metrics or claims (test counts and pixel comparison are from docs/04-qa.md)
- [x] Simulated parts: none
- [x] Links work when logged out (repo public 2026-12-01; demo, repo and README images return 200)
- [ ] Danial approved the final text
