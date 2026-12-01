# CoverLab launch pack (v1.2)

Everything here is built around one design: the built-in **Project card** template ("50 Projects Challenge · 01/50 · CoverLab"), captured from the real app.

| File | What it shows |
| --- | --- |
| `linkedin-post.md` | The caption, 109 words including the link and hashtags. Not posted. |
| `coverlab-editor.png` | 1600×900. Editor at 1.91:1, Content tab, "All checks pass". |
| `coverlab-responsive.png` | 1600×900. All sizes view with all four layouts marked "fits". Captured at 80% browser zoom so both rows fit. |
| `coverlab-demo.mp4` | About 92 s, 1920×1080, 60 fps, H.264, silent. A captioned tour of 12 features, in the dark interface and then the light one (table below). |

## Demo video, scene by scene

| # | Caption | What happens |
| --- | --- | --- |
| – | CoverLab: one cover design, every social size | The editor at rest |
| 1 | Start from a template | Templates tab, then "Use Project card" |
| 2 | Edit text right on the canvas | Double-click the title and type "CoverLab: one design, every size" |
| 3 | Too much text? Checks flag it and suggest a fix | A long one-liner opens a check, and "Use compact spacing" clears it without changing the text |
| 4 | Themes, font pairings and decoration | Signal, Sunrise, then Ink; Editorial, then Grotesk; Shapes |
| 5 | Every theme has a light version | "Light version: Paper" |
| 6 | Four sizes, each laid out on its own | 1:1, 4:5, 16:9, 1.91:1, then All sizes |
| 7 | Adjust one size without touching the others | 4:5 only, centred, shown in All sizes |
| 8 | Light or dark interface | Interface switched to light |
| 9 | Preview it in a feed before you post | Preview in context |
| 10 | Save the look as a brand kit | Brand kits, then "New from this design" |
| 11 | Share an editable link | Share window |
| 12 | Export a PNG, a carousel PDF, or every size as a ZIP | Carousel PDF tab, then the ZIP download |
| – | The exported ZIP: one design, four sizes | The four PNGs from the downloaded ZIP |

## How it was made

`scripts/demo-video.mjs` drives the real app with Playwright and records Chrome's screencast. It gets one frame for each visual change, with timestamps, and ffmpeg rebuilds the exact timing at 60 fps. The cursor and the captions are overlays drawn by the script. The cursor moves with easing, and each click shows a ripple.

```bash
npm run build && npx vite preview --port 4173
node scripts/launch-pack.mjs                 # the two screenshots
FFMPEG=/path/to/ffmpeg node scripts/demo-video.mjs http://localhost:4173 docs/launch/coverlab-demo.mp4
```

Run the video script against the live site instead of `localhost` so the Share window shows the real address.

## Not claimed in the caption

The caption mentions only what the screenshots show: editing on the canvas and the All sizes fit check. The video also shows templates, checks and fixes, themes, per-size overrides, the interface theme, Preview in context, brand kits, sharing and export. It does not show backup and restore, the image API, uploaded pictures or custom fonts. All of these are covered in the user guide (`docs/guide/index.html`).
