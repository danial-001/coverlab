// Lightweight LinkedIn launch pack: two 1600×900 screenshots and a ~28 s demo
// recording of the real app, all built around the same Project card design.
// Usage: node scripts/launch-pack.mjs [baseUrl]   (then convert the .webm with ffmpeg)
import { chromium } from '@playwright/test';
import { mkdirSync, renameSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:4173';
const out = 'docs/launch';
mkdirSync(out, { recursive: true });
const viewport = { width: 1600, height: 900 };
const wide = { width: 2000, height: 1125 };
const browser = await chromium.launch();

async function start(ctxOpts = {}) {
  const ctx = await browser.newContext({ viewport, ...ctxOpts });
  await ctx.addInitScript(() => localStorage.setItem('coverlab.hintDismissed', '1'));
  const page = await ctx.newPage();
  await page.goto(base);
  await page.getByTestId('fit-status').waitFor();
  // Open the Project card template as a new design (sample content, no personal data beyond the author's own name).
  await page.getByRole('tab', { name: 'Templates' }).click();
  await page.getByRole('button', { name: 'Use Project card' }).click();
  await page.getByLabel('Design name').waitFor();
  await page.keyboard.press('1'); // 1.91:1 link-preview size
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(viewport.width - 2, viewport.height - 2); // keep the cursor out of the way
  await page.waitForTimeout(600);
  return { ctx, page };
}

// 1) Editor screenshot: completed design, Content tab with readable fields, no selection or popovers.
{
  const { ctx, page } = await start();
  await page.getByRole('tab', { name: 'My designs' }).click();
  await page.evaluate(() => document.activeElement?.blur?.()); // no focus ring on the clicked tab
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(out, 'coverlab-editor.png') });
  await ctx.close();
}

// 2) All sizes view of the same design. Laid out as a 2000×1125 window at 80% zoom
// (still a 1600×900 image) so both rows of sizes fit without scrolling.
{
  const { ctx, page } = await start({ viewport: wide, deviceScaleFactor: 0.8 });
  await page.getByRole('tab', { name: 'My designs' }).click();
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press('a');
  await page.getByTestId('all-sizes').waitFor();
  await page.mouse.move(wide.width - 2, wide.height - 2);
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(out, 'coverlab-responsive.png') });
  await ctx.close();
}

// 3) Demo recording (~28 s).
{
  // Same 80% layout as the All sizes screenshot, recorded at 1600×900.
  const { ctx, page } = await start({ viewport: wide, recordVideo: { dir: out, size: viewport } });
  await page.getByRole('tab', { name: 'My designs' }).click();
  await page.evaluate(() => document.activeElement?.blur?.());
  const pause = (ms) => page.waitForTimeout(ms);
  await pause(5000); // 0–5 s: the completed design

  // 5–12 s: edit the title on the canvas
  await page.locator('[data-block="title"]').dblclick();
  const editor = page.getByRole('textbox', { name: 'Edit Project name' });
  await editor.press('ControlOrMeta+a');
  await editor.pressSequentially('CoverLab: one design, every size', { delay: 70 });
  await editor.press('ControlOrMeta+Enter');
  await page.mouse.move(viewport.width - 2, viewport.height - 2);
  await pause(1300);

  // 12–20 s: switch aspect ratios, then compare all sizes
  for (const key of ['2', '3', '4']) {
    await page.keyboard.press(key);
    await pause(1400);
  }
  await page.keyboard.press('1');
  await page.keyboard.press('a');
  await pause(2600);
  await page.keyboard.press('a');

  // 20–30 s: export a PNG and show the actual exported file
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.getByRole('radio', { name: '1×' }).click();
  await pause(1200);
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download PNG' }).click()]);
  const png = readFileSync(await download.path()).toString('base64');
  await page.setContent(
    `<body style="margin:0;height:100vh;display:grid;place-items:center;background:#101114;font:15px system-ui;color:#a8adb8">
      <figure style="margin:0;text-align:center"><img src="data:image/png;base64,${png}" style="width:1200px;max-width:90vw;box-shadow:0 16px 40px #0008">
      <figcaption style="margin-top:14px">${download.suggestedFilename()} · exported PNG</figcaption></figure></body>`,
  );
  await pause(6000);
  const video = page.video();
  await ctx.close();
  renameSync(await video.path(), join(out, 'coverlab-demo.webm'));
}
await browser.close();
console.log('launch pack captured in', out);
