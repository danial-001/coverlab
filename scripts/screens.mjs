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
const tryClick = async (loc) => {
  try {
    await loc.first().click({ timeout: 3000 });
    return true;
  } catch {
    return false;
  }
};
const close = async (page) => {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
};

{
  const { ctx, page } = await open({ width: 1440, height: 900 });
  await shot(page, 'desktop-1440');
  await page.keyboard.press('3');
  await page.waitForTimeout(300);
  await shot(page, 'portrait-1440');
  await page.keyboard.press('1');
  // Canvas selection and inline editing.
  await page.locator('[data-block="title"]').click();
  await page.waitForTimeout(250);
  await shot(page, 'selected-title');
  await page.locator('[data-block="title"]').dblclick();
  await page.waitForTimeout(250);
  await shot(page, 'inline-edit');
  await close(page);
  await page.getByRole('tab', { name: 'Appearance' }).click();
  await page.waitForTimeout(200);
  await shot(page, 'inspector-appearance');
  await page.getByRole('tab', { name: 'Assets' }).click();
  await shot(page, 'inspector-assets');
  await page.getByRole('tab', { name: 'Templates' }).click();
  await page.waitForTimeout(300);
  await shot(page, 'templates');
  if (await tryClick(page.getByRole('button', { name: 'New', exact: true }))) {
    await page.waitForTimeout(250);
    await shot(page, 'new-menu');
    await close(page);
  }
  await page.keyboard.press('a');
  await page.waitForTimeout(400);
  await shot(page, 'all-sizes');
  await page.keyboard.press('a');
  for (const [name, label] of [
    ['brand', 'Brand kits'],
    ['share', 'Share'],
    ['export', 'Export'],
    ['help', 'Help and shortcuts'],
    ['context', 'Preview in context'],
  ]) {
    if (await tryClick(page.getByRole('button', { name: label, exact: true }))) {
      await page.waitForTimeout(350);
      await shot(page, name);
      if (name === 'export') {
        await tryClick(page.getByRole('radio', { name: 'Carousel PDF' }));
        await tryClick(page.getByRole('button', { name: '+ Stat grid' }));
        await tryClick(page.getByRole('button', { name: '+ Launch checklist' }));
        await page.waitForTimeout(300);
        await shot(page, 'export-carousel');
      }
      await close(page);
    }
  }
  await ctx.close();
}
for (const [w, h, name] of [
  [1280, 720, 'laptop-1280x720'],
  [1024, 768, 'small-1024'],
  [820, 1180, 'tablet-820'],
  [390, 844, 'phone-390'],
  [320, 640, 'phone-320'],
]) {
  const { ctx, page } = await open({ width: w, height: h });
  await shot(page, name);
  if (w >= 768 && w < 1024) {
    if (await tryClick(page.getByRole('button', { name: 'Show inspector' }))) {
      await page.waitForTimeout(250);
      await shot(page, `${name}-drawer`);
    }
  }
  if (w < 768) {
    if (await tryClick(page.getByRole('button', { name: 'Content', exact: true }))) {
      await page.waitForTimeout(300);
      await shot(page, `${name}-sheet`);
    }
  }
  await ctx.close();
}
await browser.close();
console.log('screens saved to', out);
