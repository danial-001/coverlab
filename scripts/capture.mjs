// Captures README/LinkedIn media from a running build (npm run build && npm run preview).
// Usage: node scripts/capture.mjs [baseUrl]
// Outputs: linkedin/assets/screenshot.png, sizes-*.png, cover.png, project-card.png, demo.webm; public/og.png
import { chromium } from '@playwright/test';
import { copyFileSync, mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:4173';
const assets = join('linkedin', 'assets');
mkdirSync(assets, { recursive: true });

const browser = await chromium.launch();
const skipHint = () => localStorage.setItem('coverlab.hintDismissed', '1');

async function ready(page) {
  await page.goto(base);
  await page.getByTestId('card-preview').locator('svg').waitFor();
  await page.getByTestId('fit-status').waitFor();
}

// 1. Editor screenshot (retina).
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(skipHint);
  const page = await ctx.newPage();
  await ready(page);
  await page.screenshot({ path: join(assets, 'screenshot.png') });

  // Same design at each size, cropped to the card, for the README.
  for (const [name, label] of [['og', '1.91:1'], ['square', '1:1'], ['portrait', '4:5'], ['wide', '16:9']]) {
    await page.getByRole('radio', { name: new RegExp(`^${label.replace('.', '\\.')}`) }).click();
    await page.waitForTimeout(400);
    await page.getByTestId('card-preview').screenshot({ path: join(assets, `sizes-${name}.png`) });
  }

  // 2. Social image: the launch sample exported through the real export path.
  await page.getByRole('radio', { name: /^1\.91:1/ }).click();
  await page.getByRole('button', { name: 'Export' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.getByRole('radio', { name: 'PNG' }).click();
  await dialog.getByRole('radio', { name: '1×' }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download PNG' }).click()]);
  await dl.saveAs(join('public', 'og.png'));
  copyFileSync(join('public', 'og.png'), join(assets, 'cover.png'));
  await ctx.close();
}

// 3. Project card cover (the v1.1 post image), through the real export path.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(skipHint);
  const page = await ctx.newPage();
  await ready(page);
  await page.getByRole('button', { name: 'Project card: CoverLab Project card' }).click();
  await page.getByRole('button', { name: 'Export' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.getByRole('radio', { name: 'PNG' }).click();
  await dialog.getByRole('radio', { name: '1×' }).click();
  const [dl] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download PNG' }).click()]);
  await dl.saveAs(join(assets, 'project-card.png'));
  await ctx.close();
}

// 4. Demo recording (v1.1).
{
  const size = { width: 1280, height: 800 };
  const ctx = await browser.newContext({ viewport: size, recordVideo: { dir: assets, size } });
  await ctx.addInitScript(skipHint);
  const page = await ctx.newPage();
  await ready(page);
  const pause = (ms) => page.waitForTimeout(ms);
  await pause(1000);

  // Reflow across sizes.
  for (const label of ['1:1', '4:5', '16:9', '1.91:1']) {
    await page.getByRole('radio', { name: new RegExp(`^${label.replace('.', '\\.')}`) }).click();
    await pause(750);
  }
  // A title that cannot fit gets a named warning; undo restores it.
  const title = page.locator('#field-title');
  await title.click();
  await page.keyboard.press('End');
  await title.pressSequentially(', every platform, every late-night edit, and one more word', { delay: 24 });
  await pause(1400);
  await page.locator('body').click({ position: { x: 640, y: 120 } });
  await page.keyboard.press('Control+z');
  await pause(700);

  // New layouts.
  for (const layout of ['Project card', 'Before / after', 'Checklist', 'Stat grid', 'Project card']) {
    await page.getByRole('radio', { name: layout, exact: true }).click();
    await pause(750);
  }
  await page.getByRole('radio', { name: /^4:5/ }).click();
  await pause(900);
  await page.getByRole('button', { name: /^Light version/ }).click();
  await pause(900);
  await page.getByRole('button', { name: /^Dark version/ }).click();
  await pause(600);

  // Brand kit, share, export.
  await page.getByRole('button', { name: 'Brand kit' }).click();
  await pause(1300);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Share' }).click();
  await pause(1500);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Export' }).click();
  await pause(700);
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.getByRole('radio', { name: 'JPEG' }).click();
  await pause(600);
  await dialog.getByRole('radio', { name: 'All 4 sizes (ZIP)' }).click();
  await pause(900);
  await dialog.getByRole('radio', { name: 'Carousel PDF' }).click();
  await pause(500);
  await dialog.getByRole('button', { name: '+ Stat grid' }).click();
  await pause(400);
  await dialog.getByRole('button', { name: '+ Launch checklist' }).click();
  await pause(1600);

  const video = page.video();
  await ctx.close();
  renameSync(await video.path(), join(assets, 'demo.webm'));
}

await browser.close();
console.log('captured media in', assets);
