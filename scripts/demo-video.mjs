// Full feature tour of the real app, recorded smoothly for the launch post.
// Frames come from Chrome's screencast (one frame per visual change, with
// timestamps), so ffmpeg can rebuild exact timing at 60 fps. The cursor is
// drawn by an overlay and moved with easing; captions are a plain overlay.
//
// Usage: node scripts/demo-video.mjs [baseUrl] [out.mp4]
import { chromium } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { unzipSync } from 'fflate';

const base = process.argv[2] ?? 'http://localhost:4173';
const outFile = resolve(process.argv[3] ?? 'docs/launch/coverlab-demo.mp4');
const ffmpeg = process.env.FFMPEG ?? 'ffmpeg';
const W = 1920;
const H = 1080;
const framesDir = join(tmpdir(), 'coverlab-demo-frames');
rmSync(framesDir, { recursive: true, force: true });
mkdirSync(framesDir, { recursive: true });

// Cursor, click ripple, and caption overlay. Installed in every document.
const overlay = () => {
  const install = () => {
    if (document.getElementById('demo-cursor')) return;
    const css = document.createElement('style');
    css.textContent = `
      #demo-cursor{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;will-change:transform;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}
      .demo-ripple{position:fixed;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:2px solid #ff6b4a;z-index:2147483646;pointer-events:none;animation:demo-ripple .5s ease-out forwards}
      @keyframes demo-ripple{from{transform:scale(.3);opacity:.9}to{transform:scale(1.4);opacity:0}}
      #demo-caption{position:fixed;left:50%;bottom:76px;z-index:2147483645;pointer-events:none;transform:translate(-50%,10px);opacity:0;
        transition:opacity .35s ease,transform .35s ease;background:rgba(14,15,19,.9);color:#fff;font:600 24px/1.2 "Segoe UI",system-ui,sans-serif;
        padding:14px 26px;border-radius:999px;box-shadow:0 10px 30px rgba(0,0,0,.35);white-space:nowrap;letter-spacing:.1px}
      #demo-caption.on{opacity:1;transform:translate(-50%,0)}
      #demo-caption b{color:#ff7a59;font-weight:700;margin-right:12px}`;
    document.head.appendChild(css);
    const cursor = document.createElement('div');
    cursor.id = 'demo-cursor';
    cursor.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2.5v17.2l4.6-4.4 3 6.6 3.1-1.4-3-6.5 6.4-.3z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    cursor.style.transform = `translate(${window.__cx ?? 1400}px, ${window.__cy ?? 700}px)`;
    document.body.appendChild(cursor);
    const caption = document.createElement('div');
    caption.id = 'demo-caption';
    document.body.appendChild(caption);
    window.addEventListener('mousemove', (e) => {
      window.__cx = e.clientX;
      window.__cy = e.clientY;
      cursor.style.transform = `translate(${e.clientX - 3}px, ${e.clientY - 2}px)`;
    }, true);
    window.addEventListener('mousedown', (e) => {
      const r = document.createElement('div');
      r.className = 'demo-ripple';
      r.style.left = `${e.clientX}px`;
      r.style.top = `${e.clientY}px`;
      document.body.appendChild(r);
      setTimeout(() => r.remove(), 600);
    }, true);
    window.__caption = (step, text) => {
      const el = document.getElementById('demo-caption');
      if (!text) return el.classList.remove('on');
      const show = () => {
        el.innerHTML = step ? `<b>${step}</b>${text}` : text;
        el.classList.add('on');
      };
      if (el.classList.contains('on')) {
        el.classList.remove('on');
        setTimeout(show, 260);
      } else show();
    };
  };
  if (document.body) install();
  else document.addEventListener('DOMContentLoaded', install);
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, acceptDownloads: true });
await ctx.addInitScript(() => {
  localStorage.setItem('coverlab.hintDismissed', '1');
});
await ctx.addInitScript(overlay);
const page = await ctx.newPage();
await page.goto(base);
await page.getByTestId('fit-status').waitFor();
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(800);

// ---- helpers -------------------------------------------------------------
let cur = { x: W * 0.72, y: H * 0.62 };
await page.mouse.move(cur.x, cur.y);
const wait = (ms) => page.waitForTimeout(ms);
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
async function glide(x, y, ms = 700) {
  const from = { ...cur };
  const dist = Math.hypot(x - from.x, y - from.y);
  const dur = Math.max(260, Math.min(ms, 300 + dist * 0.5));
  const t0 = Date.now();
  for (;;) {
    const k = Math.min(1, (Date.now() - t0) / dur);
    const e = ease(k);
    await page.mouse.move(from.x + (x - from.x) * e, from.y + (y - from.y) * e);
    if (k >= 1) break;
    await wait(8);
  }
  cur = { x, y };
}
/** Smoothly scrolls an element into its scroll container if it is not fully visible. */
async function reveal(loc) {
  const moved = await loc.evaluate((el) => {
    let p = el.parentElement;
    while (p && !(p.scrollHeight > p.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
    if (!p) return false;
    const a = el.getBoundingClientRect();
    const b = p.getBoundingClientRect();
    if (a.top >= b.top + 8 && a.bottom <= b.bottom - 8) return false;
    p.scrollTo({ top: p.scrollTop + (a.top - b.top) - (b.height - a.height) / 2, behavior: 'smooth' });
    return true;
  });
  if (moved) await wait(650);
}
async function point(loc, ms) {
  await loc.waitFor({ state: 'visible' });
  await reveal(loc);
  const b = await loc.boundingBox();
  await glide(b.x + b.width / 2, b.y + b.height / 2, ms);
}
async function click(loc, { after = 450, ms } = {}) {
  await point(loc, ms);
  await wait(110);
  await page.mouse.down();
  await wait(60);
  await page.mouse.up();
  await wait(after);
}
async function park(x = W - 120, y = H - 160) {
  await glide(x, y, 600);
}
const caption = (step, text) => page.evaluate(([s, t]) => window.__caption?.(s, t), [step, text]);
const type = async (text, delay = 48) => {
  for (const ch of text) {
    await page.keyboard.type(ch);
    await wait(delay + (delay > 20 ? Math.random() * 30 : 0));
  }
};
const radio = (name) => page.getByRole('radio', { name, exact: true });
const tab = (name) => page.getByRole('tab', { name, exact: true });

// ---- screencast ------------------------------------------------------------
const cdp = await ctx.newCDPSession(page);
// Frames stay in memory while recording (disk writes, and virus scanners
// watching them, slow the capture down) and are written out afterwards.
const stamps = [];
const frames = [];
cdp.on('Page.screencastFrame', (f) => {
  cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  stamps.push(f.metadata.timestamp);
  frames.push(f.data);
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: W, maxHeight: H, everyNthFrame: 1 });

// ---- the tour ----------------------------------------------------------------
await caption('', 'CoverLab: one cover design, every social size');
await wait(2600);

// 1. Template
await caption('1', 'Start from a template');
await click(tab('Templates'), { after: 700 });
await click(page.getByRole('button', { name: 'Use Project card' }), { after: 900 });
await click(tab('My designs'), { after: 500 });

// 2. Edit on the canvas
await caption('2', 'Edit text right on the canvas');
await point(page.locator('[data-block="title"]'));
await wait(150);
await page.mouse.dblclick(cur.x, cur.y);
const inline = page.getByRole('textbox', { name: 'Edit Project name' });
await inline.waitFor();
await page.keyboard.press('ControlOrMeta+a');
await type('CoverLab: one design, every size');
await wait(350);
await page.keyboard.press('ControlOrMeta+Enter');
await park();
await wait(900);

// 3. Checks and verified fixes
await caption('3', 'Too much text? Checks flag it and suggest a fix');
const subtitle = page.locator('#field-subtitle');
await click(subtitle, { after: 200 });
await page.keyboard.press('ControlOrMeta+a');
await type('Write the text once and CoverLab lays it out for link previews, square posts, portrait feeds and widescreen slides. Every block is measured with the real fonts, so nothing is silently clipped. When a block cannot fit at a readable size, a check names the block and suggests a fix.', 4);
await page.getByTestId('fit-status').filter({ hasText: 'check' }).waitFor({ timeout: 5000 });
await wait(500);
const bar = page.locator('#checks > button');
if ((await bar.getAttribute('aria-expanded')) !== 'true') await click(bar, { after: 700 });
const checks = page.getByTestId('checks');
const compact = checks.getByRole('button', { name: /Use compact/ });
const fix = (await compact.count()) ? compact.first() : checks.getByRole('button', { name: /Switch to|Use compact|Try the/ }).first();
await click(fix, { after: 400 });
await page.getByTestId('fit-status').filter({ hasText: 'All text fits' }).waitFor();
await caption('3', 'Fixed without changing a word');
await park();
await wait(1700);
// Back to the short one-liner for the rest of the tour.
await click(subtitle, { after: 150 });
await page.keyboard.press('ControlOrMeta+a');
await page.keyboard.type('Cover images that survive every aspect ratio.');
await wait(300);
if ((await bar.getAttribute('aria-expanded')) === 'true') await click(bar, { after: 300 });
// Deselect the text block so no selection outline stays on the artwork.
await page.evaluate(() => document.activeElement?.blur?.());
await page.keyboard.press('Escape');

// 4. Look: themes, fonts, decoration
await caption('4', 'Themes, font pairings and decoration');
await click(tab('Appearance'), { after: 500 });
await click(page.getByRole('radio', { name: /^Signal theme/ }), { after: 650 });
await click(page.getByRole('radio', { name: /^Sunrise theme/ }), { after: 650 });
await click(page.getByRole('radio', { name: /^Ink theme/ }), { after: 500 });
await click(radio('Editorial fonts'), { after: 700 });
await click(radio('Grotesk fonts'), { after: 450 });
await click(radio('Shapes'), { after: 800 });

// 5. Light artwork
await caption('5', 'Every theme has a light version');
await click(page.getByRole('button', { name: /^Light version:/ }), { after: 1300 });

// 6. Sizes
await caption('6', 'Four sizes, each laid out on its own');
for (const r of [/^1:1/, /^4:5/, /^16:9/, /^1\.91:1/]) await click(page.getByRole('radio', { name: r }).first(), { after: 900, ms: 450 });
await click(page.getByRole('button', { name: 'All sizes' }), { after: 400 });
await park(W / 2 + 200, H - 120);
await wait(2000);

// 7. Per-size override
await caption('7', 'Adjust one size without touching the others');
await click(page.getByRole('button', { name: 'Edit this size (4:5)' }), { after: 600 });
await click(radio('Only 4:5'), { after: 400 });
await click(radio('Centre'), { after: 900 });
await click(page.getByRole('button', { name: 'All sizes' }), { after: 300 });
await park(W / 2 + 200, H - 120);
await wait(2200);
await click(page.getByRole('button', { name: 'Edit this size (1.91:1)' }), { after: 500 });

// 8. Interface theme
await caption('8', 'Light or dark interface');
await click(page.getByRole('button', { name: 'Light interface' }), { after: 300 });
await park();
await wait(1400);

// 9. Preview in context
await caption('9', 'Preview it in a feed before you post');
await click(page.getByRole('button', { name: 'Preview in context' }).first(), { after: 2600 });
await page.keyboard.press('Escape');
await wait(400);

// 10. Brand kit
await caption('10', 'Save the look as a brand kit');
await click(page.getByRole('button', { name: 'Brand kits', exact: true }), { after: 600 });
await click(page.getByRole('button', { name: 'New from this design' }), { after: 1700 });
await page.keyboard.press('Escape');
await wait(400);

// 11. Share
await caption('11', 'Share an editable link');
await click(page.getByRole('button', { name: 'Share', exact: true }), { after: 2400 });
await page.keyboard.press('Escape');
await wait(400);

// 12. Export
await caption('12', 'Export a PNG, a carousel PDF, or every size as a ZIP');
await click(page.getByRole('button', { name: 'Export', exact: true }), { after: 600 });
const dialog = page.getByRole('dialog', { name: 'Export' });
await click(dialog.getByRole('radio', { name: 'Carousel PDF' }), { after: 1200 });
await click(dialog.getByRole('radio', { name: 'All 4 sizes (ZIP)' }), { after: 700 });
const [download] = await Promise.all([page.waitForEvent('download'), click(dialog.getByRole('button', { name: /Download ZIP/ }), { after: 300 })]);
const zip = unzipSync(readFileSync(await download.path()));
await wait(900);

// 13. The real exported files
const files = Object.entries(zip).filter(([n]) => n.endsWith('.png'));
const order = ['1200x630', '1080x1080', '1080x1350', '1600x900'];
files.sort(([a], [b]) => order.findIndex((o) => a.includes(o)) - order.findIndex((o) => b.includes(o)));
// Fade the app out to the end card's background so the cut is soft.
await page.evaluate(() => {
  const v = document.createElement('div');
  v.style.cssText = 'position:fixed;inset:0;background:#f4f4f6;opacity:0;transition:opacity .5s ease;z-index:2147483647';
  document.body.appendChild(v);
  requestAnimationFrame(() => requestAnimationFrame(() => (v.style.opacity = '1')));
});
await wait(650);
const tiles = files
  .map(([name, bytes]) => `<figure><img src="data:image/png;base64,${Buffer.from(bytes).toString('base64')}"><figcaption>${name}</figcaption></figure>`)
  .join('');
await page.setContent(`<!doctype html><html><head><style>
  body{margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:34px;background:#f4f4f6;font-family:"Segoe UI",system-ui,sans-serif;color:#1c1d22}
  h1{margin:0;font-size:30px;font-weight:600}
  .row{display:flex;align-items:flex-end;gap:28px}
  figure{margin:0;text-align:center}
  img{height:330px;border-radius:6px;box-shadow:0 14px 36px rgba(0,0,0,.18)}
  figure:first-child img,figure:last-child img{height:auto;width:440px}
  figcaption{margin-top:12px;font:13px Consolas,monospace;color:#5d606b}
  .url{font-size:22px;font-weight:600;color:#c2431f}
</style></head><body><h1>The exported ZIP: one design, four sizes</h1><div class="row">${tiles}</div><div class="url">coverlab-danialwajahat.vercel.app</div></body></html>`);
await page.evaluate(overlay);
await page.mouse.move(W + 50, H + 50);
await page.evaluate(() => document.getElementById('demo-cursor')?.remove());
await wait(5500);

const stoppedAt = Date.now() / 1000;
await cdp.send('Page.stopScreencast');
await browser.close();

// ---- encode ---------------------------------------------------------------
frames.forEach((data, i) => writeFileSync(join(framesDir, `f${String(i).padStart(5, '0')}.jpg`), Buffer.from(data, 'base64')));
const lines = [];
for (let i = 0; i < stamps.length; i++) {
  // The last frame lasts until recording stopped (the screen did not change after it).
  const d = i + 1 < stamps.length ? stamps[i + 1] - stamps[i] : Math.min(5, Math.max(0.5, stoppedAt - stamps[i]));
  lines.push(`file '${join(framesDir, `f${String(i).padStart(5, '0')}.jpg`).replaceAll('\\', '/')}'`, `duration ${d.toFixed(4)}`);
}
lines.push(`file '${join(framesDir, `f${String(stamps.length - 1).padStart(5, '0')}.jpg`).replaceAll('\\', '/')}'`);
writeFileSync(join(framesDir, 'list.txt'), lines.join('\n'));
const total = stamps.at(-1) - stamps[0];
// The concat demuxer pads the repeated last entry; cut the output to the real length.
const length = lines.filter((l) => l.startsWith('duration')).reduce((s, l) => s + Number(l.slice(9)), 0);
console.log(`${stamps.length} frames over ${total.toFixed(1)} s (avg ${(stamps.length / total).toFixed(1)} fps)`);
const r = spawnSync(ffmpeg, ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(framesDir, 'list.txt'),
  '-t', length.toFixed(2), '-vf', `fps=60,scale=${W}:${H}:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-movflags', '+faststart', outFile], { stdio: 'inherit' });
if (r.status !== 0) process.exit(r.status ?? 1);
console.log('wrote', outFile);
