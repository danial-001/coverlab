// Real screenshots of every feature for the user guide (docs/guide/img).
// Highlights are drawn as an overlay on top of the real app before each shot.
// Usage: node scripts/guide-shots.mjs [baseUrl]
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:4173';
const out = 'docs/guide/img';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const VIEW = { width: 1600, height: 1000 };

async function open(viewport = VIEW, extra = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, ...extra });
  await ctx.addInitScript(() => localStorage.setItem('coverlab.hintDismissed', '1'));
  const page = await ctx.newPage();
  await page.goto(base);
  await page.getByTestId('fit-status').waitFor();
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page };
}

const { ctx, page } = await open();
const wait = (ms) => page.waitForTimeout(ms);
const tab = (name) => page.getByRole('tab', { name, exact: true });
const settle = async () => {
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.mouse.move(VIEW.width - 4, VIEW.height - 4);
  await wait(450);
};

/** Draws numbered highlight boxes around locators (an overlay, not part of the app). */
async function mark(items) {
  const boxes = [];
  for (const [i, it] of items.entries()) {
    const loc = it.loc ?? it;
    const b = await loc.boundingBox();
    if (b) boxes.push({ ...b, n: it.n ?? i + 1, pad: it.pad ?? 4 });
  }
  await page.evaluate((boxes) => {
    for (const b of boxes) {
      const d = document.createElement('div');
      d.className = 'guide-mark';
      d.style.cssText = `position:fixed;left:${b.x - b.pad}px;top:${b.y - b.pad}px;width:${b.width + b.pad * 2}px;height:${b.height + b.pad * 2}px;
        border:3px solid #ff5a36;border-radius:10px;box-shadow:0 0 0 4px rgba(255,90,54,.22);z-index:2147483646;pointer-events:none`;
      const n = document.createElement('div');
      n.textContent = String(b.n);
      n.style.cssText = `position:absolute;left:${b.x - b.pad < 16 ? 6 : -15}px;top:${b.y - b.pad < 16 ? 6 : -15}px;width:28px;height:28px;border-radius:50%;background:#ff5a36;color:#fff;
        font:700 15px/28px "Segoe UI",system-ui,sans-serif;text-align:center;box-shadow:0 2px 6px rgba(0,0,0,.35)`;
      d.appendChild(n);
      document.body.appendChild(d);
    }
  }, boxes);
}
const unmark = () => page.evaluate(() => document.querySelectorAll('.guide-mark').forEach((e) => e.remove()));

/** Full window, or a region around a locator (clip), as JPEG. */
async function shot(name, { clip, pad = 12, region } = {}) {
  let c = region;
  if (clip) {
    const b = await clip.boundingBox();
    c = { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad), width: Math.min(VIEW.width, b.width + pad * 2), height: Math.min(VIEW.height, b.height + pad * 2) };
  }
  await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 88, ...(c ? { clip: c } : {}) });
  await unmark();
  console.log('shot', name);
}
async function scrollInspectorTo(text) {
  await page.locator('#inspector').getByText(text, { exact: true }).first().evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await wait(250);
}

// ---------- Start: the Project card template ----------
await tab('Templates').click();
await page.getByRole('button', { name: 'Use Project card' }).click();
await page.getByLabel('Design name').waitFor();
await tab('My designs').click();
await settle();

const library = page.locator('aside').filter({ has: tab('My designs') }).first();
const header = page.locator('header').first();
const canvas = page.getByTestId('card-preview');
const inspector = page.locator('#inspector');
const statusBar = page.getByTestId('dimensions').locator('xpath=..');
await mark([library, header, canvas, inspector, statusBar].map((loc) => ({ loc, pad: 2 })));
await shot('01-overview');

// ---------- Library: new, templates, design menu ----------
await page.getByRole('button', { name: 'New', exact: true }).click();
await wait(350);
await shot('02-new-menu', { region: { x: 0, y: 0, width: 760, height: 640 } });
await page.keyboard.press('Escape');

await tab('Templates').click();
await wait(300);
await mark([{ loc: page.getByRole('button', { name: 'Use Project card' }) }, { loc: page.getByRole('button', { name: 'More options for Project card' }) }]);
await shot('03-templates', { region: { x: 0, y: 0, width: 760, height: VIEW.height } });
await page.getByRole('button', { name: 'More options for Technical launch' }).click();
await wait(350);
await shot('04-template-menu', { region: { x: 0, y: 0, width: 760, height: VIEW.height } });
await page.keyboard.press('Escape');
await tab('My designs').click();
await page.getByRole('button', { name: 'Actions for Project card' }).first().click();
await wait(350);
await shot('05-design-menu', { region: { x: 0, y: 0, width: 760, height: 640 } });
await page.keyboard.press('Escape');
await settle();

// ---------- Editing text ----------
await page.locator('[data-block="subtitle"]').click();
await wait(300);
await page.mouse.move(VIEW.width - 4, VIEW.height - 4);
await mark([{ loc: page.locator('[data-block="subtitle"]') }, { loc: page.getByRole('toolbar', { name: 'One-liner actions' }) }, { loc: page.locator('#field-subtitle') }]);
await shot('06-select-block');
await page.keyboard.press('Escape');
await page.locator('[data-block="title"]').dblclick();
const inline = page.getByRole('textbox', { name: 'Edit Project name' });
await inline.waitFor();
await page.keyboard.press('ControlOrMeta+a');
await page.keyboard.type('CoverLab: one design, every size');
await page.mouse.move(VIEW.width - 4, VIEW.height - 4);
await mark([{ loc: inline }]);
await shot('07-inline-edit', { clip: page.locator('main').first(), pad: 0 });
await page.keyboard.press('ControlOrMeta+Enter');
await settle();
await page.keyboard.press('Escape');
await mark([{ loc: inspector.getByText('Project name', { exact: true }).locator('xpath=..') }]);
await shot('08-content-fields', { clip: inspector, pad: 0 });

// ---------- Checks ----------
await page.locator('#field-subtitle').fill(
  'Write the text once and CoverLab lays it out for link previews, square posts, portrait feeds and widescreen slides. Every block is measured with the real fonts, so nothing is silently clipped. When a block cannot fit at a readable size, a check names the block and suggests a fix.',
);
await page.getByTestId('fit-status').filter({ hasText: 'check' }).waitFor();
const bar = page.locator('#checks > button');
if ((await bar.getAttribute('aria-expanded')) !== 'true') await bar.click();
await settle();
await mark([{ loc: page.getByTestId('fit-status') }, { loc: page.locator('#checks') }]);
await shot('09-checks');
await page.getByTestId('checks').getByRole('button', { name: /Use compact/ }).click();
await page.getByTestId('fit-status').filter({ hasText: 'All text fits' }).waitFor();
await page.locator('#field-subtitle').fill('Cover images that survive every aspect ratio.');
if ((await bar.getAttribute('aria-expanded')) === 'true') await bar.click();
await settle();

// ---------- Appearance ----------
await tab('Appearance').click();
await settle();
await scrollInspectorTo('Layout');
await shot('10-layout', { clip: inspector, pad: 0 });
await scrollInspectorTo('Colour');
await mark([{ loc: page.getByRole('button', { name: /^Light version:/ }) }, { loc: page.getByRole('radiogroup', { name: 'Theme' }) }, { loc: page.getByRole('radiogroup', { name: 'Decoration' }) }]);
await shot('11-colour', { clip: inspector, pad: 0 });
await scrollInspectorTo('Type');
await shot('12-type', { clip: inspector, pad: 0 });
await scrollInspectorTo('Composition');
await shot('13-composition', { clip: inspector, pad: 0 });

// ---------- Sizes ----------
await page.getByRole('radio', { name: /^4:5/ }).first().click();
await settle();
await mark([{ loc: page.getByRole('radio', { name: /^1\.91:1/ }).first().locator('xpath=..') }]);
await shot('14-sizes');
await page.getByRole('radio', { name: 'Only 4:5' }).click();
await page.getByRole('radio', { name: 'Centre' }).click();
await page.getByRole('button', { name: 'All sizes' }).click();
await page.getByTestId('all-sizes').waitFor();
await settle();
await mark([{ loc: page.getByTestId('all-sizes').getByRole('listitem').nth(2) }]);
await shot('15-all-sizes');
await page.getByRole('button', { name: 'Edit this size (4:5)' }).click();
await page.getByRole('button', { name: 'Reset 4:5 overrides' }).click();
await page.getByRole('radio', { name: /^1\.91:1/ }).first().click();

// ---------- Images and logo ----------
await scrollInspectorTo('Layout');
await page.getByRole('radio', { name: 'Split image' }).click();
await tab('Assets').click();
await page.getByTestId('image-input').setInputFiles({ name: 'coverlab-editor.png', mimeType: 'image/png', buffer: readFileSync('docs/launch/coverlab-editor.png') });
await page.getByTestId('card-preview').locator('image').first().waitFor();
await settle();
await mark([{ loc: page.getByRole('slider', { name: /^Focal point/ }) }, { loc: page.getByRole('radiogroup', { name: 'Image sizing' }) }]);
await shot('16-image');
await tab('Appearance').click();
await scrollInspectorTo('Layout');
await page.getByRole('radio', { name: 'Project card' }).click();
await settle();

// ---------- View tools ----------
await page.keyboard.press('g');
await settle();
await mark([{ loc: page.getByRole('button', { name: 'Zoom in' }).locator('xpath=..') }, { loc: page.getByRole('button', { name: 'Preview in context' }).first() }]);
await shot('17-view-tools');
await page.keyboard.press('g');
await page.getByRole('button', { name: 'Preview in context' }).first().click();
await settle();
await shot('18-context');
await page.keyboard.press('Escape');

// ---------- Brand kits, share, export, restore, help ----------
await page.getByRole('button', { name: 'Brand kits', exact: true }).click();
await page.getByRole('button', { name: 'New from this design' }).click();
await settle();
await shot('19-brand-kits');
await page.keyboard.press('Escape');

await page.getByRole('button', { name: 'Share', exact: true }).click();
await settle();
await shot('20-share');
await page.keyboard.press('Escape');

await page.getByRole('button', { name: 'Export', exact: true }).click();
const ex = page.getByRole('dialog', { name: 'Export' });
await settle();
await shot('21-export-png');
await ex.getByRole('radio', { name: 'All 4 sizes (ZIP)' }).click();
await settle();
await shot('22-export-zip');
await ex.getByRole('radio', { name: 'Carousel PDF' }).click();
await ex.getByRole('button', { name: '+ Stat grid' }).click();
await ex.getByRole('button', { name: '+ Launch checklist' }).click();
await settle();
await shot('23-export-carousel');
await page.keyboard.press('Escape');

await page.getByRole('button', { name: 'Restore…' }).click();
await settle();
await shot('24-restore');
await page.keyboard.press('Escape');

await page.getByRole('button', { name: 'Help and shortcuts' }).click();
await settle();
await shot('25-help');
await page.keyboard.press('Escape');

// ---------- Light interface ----------
await page.getByRole('button', { name: 'Light interface' }).click();
await settle();
await mark([{ loc: page.getByRole('button', { name: 'Dark interface' }) }]);
await shot('26-light');
await ctx.close();

// ---------- Phone ----------
{
  const { ctx: c2, page: p } = await open({ width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await p.waitForTimeout(500);
  await p.screenshot({ path: join(out, '27-phone.jpg'), type: 'jpeg', quality: 85 });
  await p.getByRole('navigation', { name: 'Editor sections' }).getByRole('button', { name: 'Content' }).click();
  await p.waitForTimeout(500);
  await p.screenshot({ path: join(out, '28-phone-sheet.jpg'), type: 'jpeg', quality: 85 });
  console.log('shot phone');
  await c2.close();
}
await browser.close();
