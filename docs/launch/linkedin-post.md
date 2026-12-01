# LinkedIn post: CoverLab (01/50)

**Posted:** 2026-12-01, https://www.linkedin.com/feed/update/urn:li:activity:7533513244506976257/
**Attached:** `coverlab-demo.mp4` with `coverlab-video-cover.png` as the video thumbnail. Audience: Anyone.

---

🚀 Project 01/50: CoverLab

I've started a build series: 50 products, each designed, built and shipped in public. CoverLab is the first.

The problem
Every post needs the same cover image in several shapes: a 1.91:1 link preview, a 1:1 square, a 4:5 portrait and a 16:9 slide. Resizing one design by hand usually breaks it, with headlines cropped or shrunk until they're unreadable.

What CoverLab does
• Lays out one design separately for all four sizes
• Lets you edit text directly on the canvas
• Checks every size for text that won't fit, falls below a readable size or lacks contrast, and suggests fixes that never change your wording
• Exports PNG, JPEG, WebP or SVG, all sizes as a ZIP, or a carousel PDF

Key engineering decision
The preview, every export and the server-side image API share a single layout engine and SVG renderer, with text measured from the real font files. What you download is exactly what you saw on screen.

Built with React, TypeScript, Vite, Zustand, IndexedDB and opentype.js, deployed on Vercel. Covered by 274 unit tests plus end-to-end tests in Chromium, WebKit and Firefox.

Free to use, no sign-up required.

🔗 Live demo: https://coverlab-danialwajahat.vercel.app
💻 Source code: https://github.com/danial-001/coverlab

#BuildInPublic #SoftwareEngineering #React #TypeScript #WebDevelopment
