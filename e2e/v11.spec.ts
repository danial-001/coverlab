// v1.1 features: batch ZIP, JPEG size target, carousel PDF, share links,
// brand kit + logo, custom fonts, backup/restore, non-Latin text, and parity
// between the server image API and the browser export.
import { expect, test } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { SAMPLES } from '../src/data/samples';
import { inkLines, lineProblems, shift } from './pixels';
import { toSharePayload } from '../src/engine/share';
import { renderDesignPng } from '../server/og';

const FONT_FILE = join(process.cwd(), 'public', 'fonts', 'fraunces-latin-600-normal.woff');

import { downloadFrom, inspectorTab, openChecks, openExport, openFresh } from './helpers';

test('exports all four sizes as one ZIP with exact pixel sizes', async ({ page }) => {
  await openFresh(page);
  const dialog = await openExport(page);
  await dialog.getByRole('radio', { name: 'All 4 sizes (ZIP)' }).click();
  await dialog.getByRole('radio', { name: '1×' }).click();
  const { bytes, name } = await downloadFrom(page, () => dialog.getByRole('button', { name: /Download ZIP/ }).click());
  expect(name).toBe('coverlab-project-1-of-50-coverlab-all-sizes.zip');
  const files = unzipSync(new Uint8Array(bytes));
  const sizes = Object.entries(files)
    .map(([n, data]) => {
      const png = PNG.sync.read(Buffer.from(data));
      return `${n.match(/(\d+x\d+)\.png$/)![1]}=${png.width}x${png.height}`;
    })
    .sort();
  expect(sizes).toEqual(['1080x1080=1080x1080', '1080x1350=1080x1350', '1200x630=1200x630', '1600x900=1600x900']);
});

test('JPEG export respects a file-size limit', async ({ page }) => {
  await openFresh(page);
  const dialog = await openExport(page);
  await dialog.getByRole('radio', { name: 'JPEG' }).click();
  await dialog.getByRole('radio', { name: '2×' }).click();
  await dialog.getByRole('radio', { name: '200 KB' }).click();
  const { bytes, name } = await downloadFrom(page, () => dialog.getByRole('button', { name: 'Download JPEG' }).click());
  expect(name).toMatch(/@2x\.jpg$/);
  expect(bytes.length).toBeLessThanOrEqual(200_000);
  expect(bytes.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
  await expect(dialog.getByTestId('export-note')).toContainText('limit 200 KB');
});

test('carousel export writes one PDF page per chosen design, in order', async ({ page }) => {
  await openFresh(page);
  const dialog = await openExport(page);
  await dialog.getByRole('radio', { name: 'Carousel PDF' }).click();
  await dialog.getByRole('button', { name: '+ Stat grid' }).click();
  await dialog.getByRole('button', { name: '+ Launch checklist' }).click();
  await dialog.getByRole('button', { name: 'Move Launch checklist up' }).click();
  await expect(dialog.getByRole('list', { name: 'Carousel slides' }).getByRole('listitem')).toHaveText([
    /Project 1 of 50/,
    /Launch checklist/,
    /Stat grid/,
  ]);
  const { bytes, name } = await downloadFrom(page, () => dialog.getByRole('button', { name: 'Download PDF' }).click());
  expect(name).toBe('coverlab-project-1-of-50-coverlab-carousel-1080x1350.pdf');
  const pdf = await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBe(3);
  expect(pdf.getPage(0).getSize()).toEqual({ width: 810, height: 1012.5 });
});

test('a share link opens the design as a copy in a fresh browser', async ({ page, browser }) => {
  await openFresh(page);
  await page.locator('#field-title').fill('Shared from one browser to another');
  await inspectorTab(page, 'Appearance');
  await page.getByRole('radio', { name: /Paper theme/ }).click();
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const link = await page.locator('#share-link').inputValue();
  expect(link).toMatch(/\/#d=[A-Za-z0-9_-]+$/);

  const other = await browser.newContext();
  const page2 = await other.newPage();
  await page2.goto(link);
  await expect(page2.getByTestId('share-notice')).toContainText('Opened a shared design');
  await expect(page2.locator('#field-title')).toHaveValue('Shared from one browser to another');
  await inspectorTab(page2, 'Appearance');
  await expect(page2.getByRole('radio', { name: /Paper theme/ })).toHaveAttribute('aria-checked', 'true');
  expect(page2.url()).not.toContain('#d=');
  await other.close();
});

test('a damaged share link shows a message instead of failing', async ({ page }) => {
  await page.goto('/#d=not-a-real-design');
  await expect(page.getByTestId('share-notice')).toContainText('damaged');
});

test('brand kit: saved author, theme, and logo are applied to new designs', async ({ page }) => {
  await openFresh(page);
  await page.getByRole('button', { name: 'Brand kits', exact: true }).click();
  const kit = page.getByRole('dialog', { name: 'Brand kits' });
  await kit.getByRole('button', { name: 'New blank kit' }).click();
  await kit.getByLabel('Author / brand line').fill('Brand Test Studio');
  await kit.locator('#kit-theme').selectOption('mint');
  await kit.getByTestId('kit-logo-input').setInputFiles({
    name: 'logo.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="50"><rect width="200" height="50" fill="#0B6B40"/></svg>'),
  });
  await expect(kit.getByRole('img', { name: 'Brand logo' })).toBeVisible();
  await expect(kit.getByLabel('Use for new designs')).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(kit).toBeHidden();

  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Blank design' }).click();
  await expect(page.locator('#field-author')).toHaveValue('Brand Test Studio');
  await inspectorTab(page, 'Appearance');
  await expect(page.getByRole('radio', { name: /Mint theme/ })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('card-preview').locator('svg image')).toHaveCount(1);
});

test('a custom font can be uploaded and is used for headings', async ({ page }) => {
  await openFresh(page);
  await inspectorTab(page, 'Assets');
  await page.getByTestId('font-input').setInputFiles({ name: 'MyFont.woff', mimeType: 'font/woff', buffer: readFileSync(FONT_FILE) });
  await inspectorTab(page, 'Appearance');
  await expect(page.locator('#custom-font')).not.toHaveValue('');
  const family = await page.getByTestId('card-preview').locator('text[data-field="title"]').getAttribute('font-family');
  expect(family).toMatch(/^'CL Custom /);
  await expect(page.getByTestId('fit-status')).toHaveText('All text fits');
});

test('rejects files that are not fonts', async ({ page }) => {
  await openFresh(page);
  await inspectorTab(page, 'Assets');
  await page.getByTestId('font-input').setInputFiles({ name: 'x.ttf', mimeType: 'font/ttf', buffer: Buffer.from('hello world') });
  await expect(page.getByRole('alert')).toContainText('not a TTF, OTF, or WOFF');
});

test('backup and restore moves designs to another browser', async ({ page, browser }) => {
  await openFresh(page);
  await page.getByLabel('Design name').fill('Backed up design');
  await page.waitForTimeout(600);
  const { bytes, name } = await downloadFrom(page, () => page.getByRole('button', { name: 'Back up all' }).click());
  expect(name).toMatch(/^coverlab-backup-\d{4}-\d{2}-\d{2}\.json$/);

  const other = await browser.newContext();
  const page2 = await other.newPage();
  await openFresh(page2);
  const list = page2.getByRole('list', { name: 'Designs' });
  const before = await list.getByRole('listitem').count();
  await page2.getByRole('button', { name: 'Restore…' }).click();
  const dialog = page2.getByRole('dialog', { name: 'Restore or import' });
  await dialog.getByTestId('restore-input').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: bytes });
  await expect(dialog.getByTestId('restore-summary')).toContainText(`${SAMPLES.length}`);
  await dialog.getByRole('button', { name: 'Add to my designs' }).click();
  await expect(dialog.getByText(`Restored ${SAMPLES.length} designs`)).toBeVisible();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(list.getByText('Backed up design', { exact: true })).toBeVisible();
  expect(await list.getByRole('listitem').count()).toBe(before + SAMPLES.length);
  await other.close();
});

test('non-Latin text: missing characters are named, and a pairing that has them fixes it', async ({ page }) => {
  await openFresh(page);
  await page.locator('#field-title').fill('Привет, мир');
  await expect(await openChecks(page)).toContainText('cannot draw');
  await inspectorTab(page, 'Appearance');
  await page.getByRole('radio', { name: 'Technical fonts' }).click();
  await expect(page.getByTestId('fit-status')).toHaveText('All text fits');
  // The Cyrillic file was loaded on demand and embedded in the export.
  const dialog = await openExport(page);
  await dialog.getByRole('radio', { name: 'SVG' }).click();
  const { bytes } = await downloadFrom(page, () => dialog.getByRole('button', { name: 'Download SVG' }).click());
  const svg = bytes.toString('utf8');
  expect(svg).toContain('Привет, мир');
  expect(svg).toMatch(/unicode-range:U\+0301,U\+0400-045F/);
});

test('the server image API draws the same card as the browser export', async ({ page }, info) => {
  await openFresh(page);
  const dialog = await openExport(page);
  await dialog.getByRole('radio', { name: 'PNG' }).click();
  await dialog.getByRole('radio', { name: '1×' }).click();
  const { bytes } = await downloadFrom(page, () => dialog.getByRole('button', { name: 'Download PNG' }).click());
  const browserPng = PNG.sync.read(bytes);

  const design = { ...SAMPLES[0]!, id: 's', createdAt: 0, updatedAt: 0 };
  // Against a deployment, fetch the live API; locally, call the same renderer directly.
  const live = process.env.BASE_URL;
  const serverBytes = live
    ? Buffer.from(await (await fetch(`${live}/api/og?d=${toSharePayload(design)}`)).arrayBuffer())
    : Buffer.from(renderDesignPng(design).png);
  const server = PNG.sync.read(serverBytes);
  expect([server.width, server.height]).toEqual([browserPng.width, browserPng.height]);
  const { width, height } = server;
  const diffPng = new PNG({ width, height });
  const raw = pixelmatch(browserPng.data, server.data, diffPng.data, width, height, { threshold: 0.2 }) / (width * height);

  // Geometry: the same text lines in the same places, and no line drawn wider
  // than measured beyond the solver's 2% margin (WIDTH_SAFETY). This is the
  // promise the engine makes on every platform. Chromium on Linux draws hinted
  // body text slightly narrower than measured, which is safe.
  const a = inkLines(browserPng);
  const b = inkLines(server);
  const widthDiffs = a.map((l, i) => (b[i] ? (l.x1 - l.x0) / Math.max(1, b[i].x1 - b[i].x0) - 1 : NaN));
  const fmt = (v: number) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(2)}%`;
  info.annotations.push({
    type: 'server-vs-browser',
    description: `${(raw * 100).toFixed(3)}% of pixels differ; ${a.length} lines; drawn vs measured width ${fmt(Math.min(...widthDiffs))} to ${fmt(Math.max(...widthDiffs))}`,
  });
  const problems = lineProblems(a, b);
  if (problems.length || (process.platform !== 'linux' && raw > 0.005)) {
    writeFileSync(info.outputPath('browser.png'), PNG.sync.write(browserPng));
    writeFileSync(info.outputPath('server.png'), PNG.sync.write(server));
    writeFileSync(info.outputPath('diff.png'), PNG.sync.write(diffPng));
  }
  expect(problems, 'text lines in the same places, never wider than measured + 2%').toEqual([]);
  // Where the browser positions glyphs fractionally (Windows, macOS), the images are near-identical.
  if (process.platform !== 'linux') expect(raw, `${(raw * 100).toFixed(3)}% of pixels differ`).toBeLessThan(0.005);
  // The geometry check is sensitive: the same image moved 6 px fails it.
  expect(lineProblems(a, inkLines(shift(browserPng, 6))).length).toBeGreaterThan(0);
});
