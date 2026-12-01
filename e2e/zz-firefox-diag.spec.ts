// TEMPORARY diagnostic for the Firefox page crash in CI (removed after diagnosis).
import { test } from '@playwright/test';
import { SAMPLES } from '../src/data/samples';
import { openFresh } from './helpers';

test('firefox carousel crash diagnosis', async ({ page, browserName }) => {
  test.skip(browserName !== 'firefox', 'firefox only');
  const log: string[] = [];
  page.on('console', (m) => log.push(`console.${m.type()}: ${m.text().slice(0, 200)}`));
  page.on('pageerror', (e) => log.push(`pageerror: ${e.message.slice(0, 200)}`));
  page.on('crash', () => log.push('CRASH event'));
  const designs = Array.from({ length: 22 }, (_, i) => ({ ...SAMPLES[i % SAMPLES.length]!, id: `seed-${i}`, name: `Slide ${String(i + 1).padStart(2, '0')}`, createdAt: i, updatedAt: i }));
  const backup = { app: 'coverlab', version: 2, kind: 'backup', exportedAt: new Date().toISOString(), designs, images: {}, fonts: [] };
  await openFresh(page);
  await page.getByRole('button', { name: 'Restore…' }).click();
  const restore = page.getByRole('dialog', { name: 'Restore or import' });
  await restore.getByTestId('restore-input').setInputFiles({ name: 'seed.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await restore.getByRole('radio', { name: /Replace/ }).click();
  await restore.getByRole('button', { name: 'Replace my designs' }).click();
  await restore.getByRole('button', { name: 'Done' }).click();
  log.push('restored');
  try {
    await page.getByRole('button', { name: 'Export', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Export' });
    await dialog.getByRole('radio', { name: 'Carousel PDF' }).click();
    for (let i = 0; i < 19; i++) {
      await dialog.getByRole('button', { name: /^\+ Slide/ }).first().click();
      const mem = await page.evaluate(() => ({ nodes: document.getElementsByTagName('*').length, svgs: document.querySelectorAll('svg').length }));
      log.push(`added ${i + 2}: ${JSON.stringify(mem)}`);
    }
    await page.waitForTimeout(1000);
    log.push('after wait ok');
    const t = await dialog.getByRole('list', { name: 'Carousel slides' }).getByRole('listitem').count();
    log.push(`listitems ${t}`);
    log.push('disabled ' + (await dialog.getByRole('button', { name: /^\+ Slide/ }).first().isDisabled()));
    log.push('text ok ' + (await dialog.textContent())!.includes('up to 20 slides'));
    const ps = dialog.getByRole('list', { name: 'Carousel slides' }).getByRole('listitem').locator('p');
    log.push('p count ' + (await ps.count()));
    log.push('p texts ' + (await ps.allTextContents()).length);
    log.push('done');
  } catch (e) {
    log.push(`ERROR ${(e as Error).message.split('\n')[0]}`);
  }
  console.log('DIAG\n' + log.join('\n'));
});
