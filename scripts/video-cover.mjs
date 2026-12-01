// Makes the LinkedIn video cover with CoverLab itself: the Project card
// template at 16:9, exported at 2× from the live app.
// Usage: node scripts/video-cover.mjs [baseUrl]   (then scale to 1920×1080 with ffmpeg)
import { chromium } from '@playwright/test';
import { copyFileSync } from 'node:fs';

const base = process.argv[2] ?? 'https://coverlab-danialwajahat.vercel.app';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
await ctx.addInitScript(() => localStorage.setItem('coverlab.hintDismissed', '1'));
const page = await ctx.newPage();
await page.goto(base);
await page.getByTestId('fit-status').waitFor();
await page.getByRole('tab', { name: 'Templates', exact: true }).click();
await page.getByRole('button', { name: 'Use Project card' }).click();
await page.getByLabel('Design name').fill('LinkedIn video cover');
const fields = {
  eyebrow: '50 Projects Challenge',
  number: '01/50',
  title: 'CoverLab',
  subtitle: 'One cover design, every social size.',
  tags: 'React, TypeScript, SVG',
  author: 'Danial Wajahat',
};
for (const [k, v] of Object.entries(fields)) await page.locator(`#field-${k}`).fill(v);
await page.getByRole('tab', { name: 'Appearance', exact: true }).click();
await page.getByRole('button', { name: /^Light version:/ }).click(); // Paper theme
// A real screenshot of the app (All sizes view) in a browser frame.
await page.getByRole('radio', { name: 'Browser frame', exact: true }).click();
await page.getByRole('tab', { name: 'Assets', exact: true }).click();
await page.getByTestId('image-input').setInputFiles(process.argv[3] ?? 'docs/launch/coverlab-responsive.png');
await page.getByTestId('card-preview').locator('image').first().waitFor();
await page.locator('main').click({ position: { x: 4, y: 4 } });
await page.keyboard.press('4'); // 16:9
await page.getByTestId('fit-status').filter({ hasText: 'All text fits' }).waitFor();
await page.getByRole('button', { name: 'Export', exact: true }).click();
const dialog = page.getByRole('dialog', { name: 'Export' });
await dialog.getByRole('radio', { name: '2×' }).click();
const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Download PNG' }).click()]);
copyFileSync(await download.path(), 'docs/launch/coverlab-video-cover@2x.png');
console.log('exported', download.suggestedFilename(), '| status:', await page.getByTestId('fit-status').textContent());
await browser.close();
