// Captures editor surfaces for QA and before/after comparisons.
// Usage: node scripts/screens.mjs [baseUrl] [outDir] [uiTheme]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:4173';
const out = process.argv[3] ?? 'shots';
const uiTheme = process.argv[4];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();

async function open(viewport) {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript((t) => {
    localStorage.setItem('coverlab.hintDismissed', '1');
    if (t) localStorage.setItem('coverlab.uiTheme', t);
  }, uiTheme);
  const page = await ctx.newPage();
  await page.goto(base);
  await page.getByTestId('fit-status').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(400);
  return { ctx, page };
}
const shot = (page, name) => page.screenshot({ path: join(out, `${name}.png`) });
const tryClick = async (loc) => { try { await loc.first().click({ timeout: 3000 }); return true; } catch { return false; } };

{
  const { ctx, page } = await open({ width: 1440, height: 900 });
  await shot(page, 'desktop-1440');
  await page.keyboard.press('3');
  await page.waitForTimeout(300);
  await shot(page, 'portrait-1440');
  await page.keyboard.press('1');
  for (const [name, label] of [['new-menu', 'New'], ['brand', 'Brand kit'], ['share', 'Share'], ['export', 'Export']]) {
    if (await tryClick(page.getByRole('button', { name: label, exact: true }))) {
      await page.waitForTimeout(300);
      await shot(page, name);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
    }
  }
  await ctx.close();
}
for (const [w, h, name] of [[1280, 720, 'laptop-1280x720'], [820, 1180, 'tablet-820'], [390, 844, 'phone-390']]) {
  const { ctx, page } = await open({ width: w, height: h });
  await shot(page, name);
  await ctx.close();
}
await browser.close();
console.log('screens saved to', out);
