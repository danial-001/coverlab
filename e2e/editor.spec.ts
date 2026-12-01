import { expect, test, type Download, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

import { inspectorTab, openChecks, openFresh } from './helpers';

async function exportPng(page: Page, scale: '1×' | '2×'): Promise<PNG> {
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await dialog.getByRole('radio', { name: 'PNG' }).click();
  await dialog.getByRole('radio', { name: scale }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Download PNG' }).click(),
  ]);
  return PNG.sync.read(readFileSync(await (download as Download).path()));
}

test('first visit opens the launch sample with all text fitting', async ({ page }) => {
  await openFresh(page);
  await expect(page.getByTestId('dimensions')).toHaveText('1200 × 630 · 1.91:1');
  await expect(page.getByTestId('fit-status')).toHaveText('All text fits');
  await expect(page.getByLabel('Design name')).toHaveValue('Project 1 of 50: CoverLab');
});

test('main journey: layout → edit → switch ratio → export PNG at exact size', async ({ page }) => {
  await openFresh(page);
  await inspectorTab(page, 'Appearance');
  await page.getByRole('radio', { name: 'Quote' }).click();
  await inspectorTab(page, 'Content');
  await page.locator('#field-title').fill('Ship one bounded product at a time, and make the hard part visible.');
  await page.getByRole('radio', { name: /^4:5/ }).click();
  await expect(page.getByTestId('dimensions')).toHaveText('1080 × 1350 · 4:5');
  await expect(page.getByTestId('fit-status')).toHaveText('All text fits');

  const png = await exportPng(page, '2×');
  expect([png.width, png.height]).toEqual([2160, 2700]);
});

test('an over-long title produces a named warning instead of silent clipping', async ({ page }) => {
  await openFresh(page);
  await page.locator('#field-title').fill('A very long title that keeps going '.repeat(8));
  await expect(page.getByTestId('fit-status')).toHaveText('1 check');
  const checks = await openChecks(page);
  await expect(checks).toContainText('Title needs');
  await expect(checks).toContainText('Shorten it by about');
  await checks.getByRole('button', { name: /Title needs/ }).click();
  await expect(page.locator('#field-title')).toBeFocused();
});

test('undo restores the previous size (Ctrl+Z) and the redo shortcut reapplies it', async ({ page }) => {
  await openFresh(page);
  await page.getByRole('radio', { name: /^1:1/ }).click();
  await expect(page.getByTestId('dimensions')).toContainText('1080 × 1080');
  await page.locator('main').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.getByTestId('dimensions')).toContainText('1200 × 630');
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect(page.getByTestId('dimensions')).toContainText('1080 × 1080');
});

test('designs persist across reloads', async ({ page }) => {
  await openFresh(page);
  await page.getByLabel('Design name').fill('Persistence check');
  await page.waitForTimeout(700); // autosave debounce
  await page.reload();
  await expect(page.getByLabel('Design name')).toHaveValue('Persistence check');
});

test('size switcher and themes are keyboard operable', async ({ page }) => {
  await openFresh(page);
  await page.getByRole('radio', { name: /^1\.91:1/ }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('dimensions')).toContainText('1080 × 1080');
  await expect(page.getByRole('radio', { name: /^1:1/ })).toBeFocused();
  await inspectorTab(page, 'Appearance');
  await page.getByRole('radio', { name: 'Ink theme' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Paper theme' })).toHaveAttribute('aria-checked', 'true');
});

for (const sizeName of ['1.91:1', '4:5'] as const) {
  test(`exported PNG matches the on-screen preview (${sizeName})`, async ({ page }) => {
    await openFresh(page);
    await page.getByRole('radio', { name: new RegExp(`^${sizeName.replace('.', '\\.')}`) }).click();

    // Render the preview at exactly 1× so both images are rasterized at the same size.
    const frame = page.getByTestId('card-preview');
    const { width, height } = await frame.locator('svg').evaluate((svg) => ({
      width: Number(svg.getAttribute('width')),
      height: Number(svg.getAttribute('height')),
    }));
    await page.setViewportSize({ width: width + 900, height: height + 400 });
    // Test-only: pin the preview at the page origin at 100% so pixels align exactly.
    // A stylesheet with !important survives React re-rendering the inline width.
    await page.addStyleTag({
      content: `.card-frame{position:fixed!important;left:0!important;top:0!important;width:${width}px!important;z-index:1000;transition:none!important;box-shadow:none!important}`,
    });
    await expect.poll(async () => (await frame.boundingBox())?.width).toBeCloseTo(width, 0);
    await expect.poll(async () => (await frame.boundingBox())?.x).toBeCloseTo(0, 0);

    const shot = PNG.sync.read(
      await page.screenshot({ clip: { x: 0, y: 0, width, height }, animations: 'disabled' }),
    );
    const exported = await exportPng(page, '1×');
    expect([exported.width, exported.height]).toEqual([width, height]);
    expect([shot.width, shot.height]).toEqual([width, height]);

    const diffPng = new PNG({ width, height });
    const diff = pixelmatch(shot.data, exported.data, diffPng.data, width, height, { threshold: 0.2 });
    if (diff / (width * height) >= 0.005) {
      writeFileSync(test.info().outputPath("preview.png"), PNG.sync.write(shot));
      writeFileSync(test.info().outputPath("export.png"), PNG.sync.write(exported));
      writeFileSync(test.info().outputPath("diff.png"), PNG.sync.write(diffPng));
    }
    const ratio = diff / (width * height);
    test.info().annotations.push({ type: "pixel-diff", description: `${(ratio * 100).toFixed(3)}%` });
    expect(ratio, `${(ratio * 100).toFixed(3)}% of pixels differ`).toBeLessThan(0.005);
  });
}
