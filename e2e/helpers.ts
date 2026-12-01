import { expect, type Download, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

export async function openFresh(page: Page, path = '/') {
  await page.goto(path);
  await expect(page.getByTestId('card-preview').locator('svg')).toBeVisible();
  await expect(page.getByTestId('fit-status')).toBeVisible();
}

export async function inspectorTab(page: Page, name: 'Content' | 'Appearance' | 'Assets') {
  await page.getByRole('tab', { name, exact: true }).click();
}

/** Expands the checks panel (if collapsed) and returns the list of checks. */
export async function openChecks(page: Page): Promise<Locator> {
  const bar = page.locator('#checks > button');
  if ((await bar.getAttribute('aria-expanded')) !== 'true') await bar.click();
  return page.getByTestId('checks');
}

export async function openExport(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  return page.getByRole('dialog', { name: 'Export' });
}

export async function downloadFrom(page: Page, click: () => Promise<void>): Promise<{ bytes: Buffer; name: string }> {
  const [download] = await Promise.all([page.waitForEvent('download'), click()]);
  const d = download as Download;
  return { bytes: readFileSync(await d.path()), name: d.suggestedFilename() };
}

/** Clicks the main action of the export dialog, whichever wording it currently has. */
export async function clickDownload(dialog: Locator, label: RegExp | string) {
  await dialog.getByRole('button', { name: label }).click();
}

export async function docMetrics(page: Page) {
  return page.evaluate(() => {
    const d = document.documentElement;
    return { sw: d.scrollWidth, cw: d.clientWidth, sh: d.scrollHeight, ch: d.clientHeight, x: window.scrollX, y: window.scrollY };
  });
}

export async function expectNoDocumentOverflow(page: Page, what: string) {
  const m = await docMetrics(page);
  expect(m.sw, `${what}: horizontal overflow`).toBeLessThanOrEqual(m.cw + 1);
  expect(m.sh, `${what}: vertical overflow`).toBeLessThanOrEqual(m.ch + 1);
}
