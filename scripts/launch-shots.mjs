// Launch-pack screenshots from real presets (no user data): editor, All sizes, carousel export.
// Usage: node scripts/launch-shots.mjs [baseUrl]
import { chromium } from '@playwright/test';
const base = process.argv[2] ?? 'http://localhost:4173';
const out = 'linkedin/v1.2';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await ctx.addInitScript(() => localStorage.setItem('coverlab.hintDismissed', '1'));
const p = await ctx.newPage();
await p.goto(base);
await p.getByTestId('fit-status').waitFor();
await p.getByRole('tab', { name: 'Templates' }).click();
await p.getByRole('button', { name: 'Use Technical launch' }).click();
await p.waitForTimeout(500);
await p.locator('[data-block="title"]').click();
await p.getByRole('tab', { name: 'Appearance' }).click();
await p.waitForTimeout(400);
await p.screenshot({ path: `${out}/01-editor.png` });
await p.getByRole('button', { name: 'Use Project card' }).click();
await p.waitForTimeout(300);
await p.keyboard.press('Escape');
await p.locator('main').click({ position: { x: 4, y: 4 } });
await p.keyboard.press('a');
await p.waitForTimeout(600);
await p.screenshot({ path: `${out}/02-all-sizes.png` });
await p.keyboard.press('a');
await p.getByRole('button', { name: 'Export', exact: true }).click();
const d = p.getByRole('dialog', { name: 'Export' });
await d.getByRole('radio', { name: 'Carousel PDF' }).click();
for (const n of ['Technical launch', 'Launch checklist', 'Stat grid']) {
  await p.getByRole('dialog').getByRole('button', { name: `+ ${n}` }).click().catch(() => {});
}
await p.waitForTimeout(500);
await p.screenshot({ path: `${out}/03-carousel-export.png` });
await b.close();
console.log('saved');
