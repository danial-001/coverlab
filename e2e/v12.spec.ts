// v1.2: canvas selection and inline editing, zoom, All sizes, per-size
// overrides, presets, trash and collections, export warnings, the 20-slide
// carousel, asset validation, responsive shell, keyboard workflow, and axe.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { PNG } from 'pngjs';
import { SAMPLES } from '../src/data/samples';
import { downloadFrom, expectNoDocumentOverflow, inspectorTab, openChecks, openExport, openFresh } from './helpers';

const titleNode = (page: Page) => page.getByTestId('card-preview').locator('text[data-field="title"]');

test.describe('canvas editing', () => {
  test('clicking a text block selects it and focuses its field', async ({ page }) => {
    await openFresh(page);
    await page.locator('[data-block="subtitle"]').click();
    await expect(page.locator('#field-subtitle')).toBeFocused();
    await expect(page.locator('[data-block="subtitle"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('toolbar', { name: 'Subtitle actions' })).toBeVisible();
  });

  test('inline edit: Escape cancels, Enter commits, and undo reverts the commit in one step', async ({ page }) => {
    await openFresh(page);
    const before = await page.locator('#field-eyebrow').inputValue();
    await page.locator('[data-block="eyebrow"]').dblclick();
    const editor = page.getByRole('textbox', { name: 'Edit Eyebrow' });
    await expect(editor).toBeFocused();
    await editor.fill('Cancelled text');
    await editor.press('Escape');
    await expect(editor).toBeHidden();
    await expect(page.locator('#field-eyebrow')).toHaveValue(before);

    await page.locator('[data-block="eyebrow"]').focus();
    await page.keyboard.press('Enter');
    await expect(editor).toBeFocused();
    await editor.fill('Edited on the canvas');
    await editor.press('Enter');
    await expect(page.locator('#field-eyebrow')).toHaveValue('Edited on the canvas');
    await expect(page.getByTestId('card-preview').locator('text[data-field="eyebrow"]')).toContainText('EDITED ON THE CANVAS');

    await page.locator('main').click({ position: { x: 4, y: 4 } });
    await page.keyboard.press('ControlOrMeta+z');
    await expect(page.locator('#field-eyebrow')).toHaveValue(before);
  });

  test('multiline fields keep Enter for new lines; Ctrl+Enter commits', async ({ page }) => {
    await openFresh(page);
    await page.locator('[data-block="title"]').dblclick();
    const editor = page.getByRole('textbox', { name: 'Edit Title' });
    await editor.fill('Line one');
    await editor.press('Enter');
    await editor.pressSequentially('Line two');
    await editor.press('ControlOrMeta+Enter');
    await expect(page.locator('#field-title')).toHaveValue('Line one\nLine two');
    await expect(titleNode(page).locator('tspan')).toHaveCount(2);
  });

  test('zoom changes only the preview: export size is unchanged and the page never scrolls', async ({ page }) => {
    await openFresh(page);
    await page.getByRole('button', { name: '100%' }).click();
    await expect(page.getByTestId('zoom-level')).toHaveText('100%');
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await expect(page.getByTestId('zoom-level')).toHaveText('150%');
    await expectNoDocumentOverflow(page, 'zoomed');
    const scroller = page.locator('.stage').first();
    expect(await scroller.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    const dialog = await openExport(page);
    await dialog.getByRole('radio', { name: '1×' }).click();
    const { bytes } = await downloadFrom(page, () => dialog.getByRole('button', { name: 'Download PNG' }).click());
    const png = PNG.sync.read(bytes);
    expect([png.width, png.height]).toEqual([1200, 630]);
    await page.getByRole('button', { name: 'Fit' }).click();
  });

  test('full-screen preview opens with F and closes with Escape', async ({ page }) => {
    await openFresh(page);
    await page.locator('main').click({ position: { x: 4, y: 4 } });
    await page.keyboard.press('f');
    await expect(page.getByRole('dialog', { name: 'Full-screen preview' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Full-screen preview' })).toBeHidden();
  });
});

test.describe('sizes and overrides', () => {
  test('All sizes shows four sizes with status, and opens a size for editing', async ({ page }) => {
    await openFresh(page);
    await page.getByRole('button', { name: 'All sizes' }).click();
    const view = page.getByTestId('all-sizes');
    await expect(view.getByRole('listitem')).toHaveCount(4);
    await expect(view).toContainText('1080×1350');
    await view.getByRole('button', { name: 'Edit this size (4:5)' }).click();
    await expect(page.getByTestId('dimensions')).toContainText('1080 × 1350');
  });

  test('a per-size override changes only that size and can be reset', async ({ page }) => {
    await openFresh(page);
    await page.keyboard.press('3');
    await inspectorTab(page, 'Appearance');
    await page.getByRole('radio', { name: 'Only 4:5' }).click();
    await page.getByRole('radio', { name: 'Centre' }).click();
    await expect(titleNode(page)).toHaveAttribute('text-anchor', 'middle');
    await expect(page.getByText('4:5 only').first()).toBeVisible();
    await page.keyboard.press('1');
    await expect(titleNode(page)).not.toHaveAttribute('text-anchor', 'middle');
    await page.keyboard.press('3');
    await page.getByRole('button', { name: 'Reset 4:5 overrides' }).click();
    await expect(titleNode(page)).not.toHaveAttribute('text-anchor', 'middle');
  });

  test('a suggested fix resolves a check without changing the text', async ({ page }) => {
    await openFresh(page);
    const long = 'A long title that keeps going and going '.repeat(6);
    await page.locator('#field-title').fill(long);
    await expect(page.getByTestId('fit-status')).toContainText('check');
    const checks = await openChecks(page);
    await checks.getByRole('button', { name: /Switch to|Use compact|Try the/ }).first().click();
    await expect(page.getByTestId('fit-status')).toHaveText('All text fits');
    await expect(page.locator('#field-title')).toHaveValue(long);
  });
});

test.describe('library', () => {
  test('templates: Use creates a new design; Apply look keeps the current text', async ({ page }) => {
    await openFresh(page);
    const title = await page.locator('#field-title').inputValue();
    await page.getByRole('tab', { name: 'Templates' }).click();
    await page.getByRole('button', { name: 'More options for Technical launch' }).click();
    await page.getByRole('menuitem', { name: 'Apply look to current design' }).click();
    await expect(page.locator('#field-title')).toHaveValue(title);
    await inspectorTab(page, 'Appearance');
    await expect(page.getByRole('radio', { name: /Carbon theme/ })).toHaveAttribute('aria-checked', 'true');

    await page.getByRole('button', { name: 'Use Release in numbers' }).click();
    await expect(page.getByLabel('Design name')).toHaveValue('Release in numbers');
    await expect(page.getByTestId('fit-status')).toHaveText('All text fits');
  });

  test('trash with undo, restore from trash, and collections', async ({ page }) => {
    await openFresh(page);
    const list = page.getByRole('list', { name: 'Designs' });
    await page.getByRole('button', { name: 'Actions for Blog cover with code' }).click();
    await page.getByRole('menuitem', { name: 'Move to trash' }).click();
    await expect(list.getByText('Blog cover with code')).toHaveCount(0);
    await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
    await expect(list.getByText('Blog cover with code')).toBeVisible();

    await page.getByRole('button', { name: 'Actions for Stat grid' }).click();
    await page.getByRole('menuitem', { name: 'Add to collection…' }).click();
    await page.getByLabel('Collection name (empty to remove)').fill('Launch posts');
    await page.getByRole('button', { name: 'Save' }).click();
    await page.getByLabel('Show collection').selectOption('Launch posts');
    await expect(list.getByRole('listitem')).toHaveCount(1);
    await page.getByLabel('Show collection').selectOption('all');

    await page.getByRole('button', { name: 'Actions for Stat grid' }).click();
    await page.getByRole('menuitem', { name: 'Move to trash' }).click();
    await page.getByLabel('Show collection').selectOption({ label: 'Trash (1)' });
    const trash = page.getByRole('list', { name: 'Trash' });
    await expect(trash.getByText('Stat grid', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Actions for Stat grid' }).click();
    await page.getByRole('menuitem', { name: 'Restore' }).click();
    await expect(trash.getByRole('listitem')).toHaveText(['The trash is empty.']);
  });

  test('save status reflects the stored state', async ({ page }) => {
    await openFresh(page);
    await page.getByLabel('Design name').fill('Status check');
    await expect(page.getByTestId('save-status')).toHaveText('Saved');
    await page.reload();
    await expect(page.getByLabel('Design name')).toHaveValue('Status check');
  });
});

test.describe('export', () => {
  test('open checks are shown before export, with Review issues and an explicit "anyway"', async ({ page }) => {
    await openFresh(page);
    await page.locator('#field-title').fill('A very long title that keeps going '.repeat(9));
    const dialog = await openExport(page);
    await expect(dialog).toContainText('still open');
    await expect(dialog.getByRole('button', { name: 'Download PNG anyway' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Review issues' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByTestId('checks')).toBeVisible();
  });

  test('carousel: twenty slides in order make a twenty-page PDF; the twenty-first is refused', async ({ page }) => {
    // Seed 22 designs through the restore flow (as a user with a backup would).
    const designs = Array.from({ length: 22 }, (_, i) => ({ ...SAMPLES[i % SAMPLES.length]!, id: `seed-${i}`, name: `Slide ${String(i + 1).padStart(2, '0')}`, createdAt: i, updatedAt: i }));
    const backup = { app: 'coverlab', version: 2, kind: 'backup', exportedAt: new Date().toISOString(), designs, images: {}, fonts: [] };
    await openFresh(page);
    await page.getByRole('button', { name: 'Restore…' }).click();
    const restore = page.getByRole('dialog', { name: 'Restore or import' });
    await restore.getByTestId('restore-input').setInputFiles({ name: 'seed.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
    await restore.getByRole('radio', { name: /Replace/ }).click();
    await restore.getByRole('button', { name: 'Replace my designs' }).click();
    await expect(restore.getByText('Restored 22 designs')).toBeVisible();
    await restore.getByRole('button', { name: 'Done' }).click();

    const dialog = await openExport(page);
    await dialog.getByRole('radio', { name: 'Carousel PDF' }).click();
    const slides = dialog.getByRole('list', { name: 'Carousel slides' });
    await expect(slides.getByRole('listitem')).toHaveCount(1);
    for (let i = 0; i < 19; i++) await dialog.getByRole('button', { name: /^\+ Slide/ }).first().click();
    await expect(slides.getByRole('listitem')).toHaveCount(20);
    await expect(dialog.getByRole('button', { name: /^\+ Slide/ }).first()).toBeDisabled();
    await expect(dialog).toContainText('up to 20 slides');
    const firstNames = await slides.getByRole('listitem').locator('p').allTextContents();
    const { bytes } = await downloadFrom(page, () => dialog.getByRole('button', { name: /Download PDF/ }).click());
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(20);
    expect(pdf.getPage(19).getSize()).toEqual({ width: 810, height: 1012.5 });
    expect(firstNames).toHaveLength(20);
  });
});

test.describe('asset validation', () => {
  test('rejects a misleading image and an SVG logo with a script', async ({ page }) => {
    await openFresh(page);
    await inspectorTab(page, 'Appearance');
    await page.getByRole('radio', { name: 'Split image' }).click();
    await inspectorTab(page, 'Assets');
    await page.getByTestId('image-input').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('this is not a picture') });
    await expect(page.getByRole('alert')).toContainText('not a PNG, JPEG, or WebP image');
    await page.getByTestId('logo-input').setInputFiles({
      name: 'logo.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>'),
    });
    await expect(page.getByRole('alert').last()).toContainText('contains a script');
  });

  test('a real image fills the split layout and the crop controls work by keyboard', async ({ page }) => {
    const png = new PNG({ width: 64, height: 32 });
    for (let i = 0; i < png.data.length; i += 4) png.data.set([200, 80, 40, 255], i);
    await openFresh(page);
    await inspectorTab(page, 'Appearance');
    await page.getByRole('radio', { name: 'Split image' }).click();
    await inspectorTab(page, 'Assets');
    await page.getByTestId('image-input').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: PNG.sync.write(png) });
    await expect(page.getByTestId('card-preview').locator('image')).toHaveCount(1);
    const focal = page.getByRole('slider', { name: 'Focal point' });
    await focal.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(focal).toHaveAttribute('aria-valuenow', '45');
    await page.getByRole('radio', { name: 'Fit (show the whole image)' }).click();
    await expect(page.getByRole('slider', { name: 'Zoom' })).toHaveCount(0);
  });
});

test.describe('shell, preferences, and help', () => {
  test('the interface theme is independent of the artwork and persists', async ({ page }) => {
    await openFresh(page);
    await page.getByRole('button', { name: 'Light interface' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-ui-theme', 'light');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-ui-theme', 'light');
    await inspectorTab(page, 'Appearance');
    await expect(page.getByRole('radio', { name: /Ink theme/ })).toHaveAttribute('aria-checked', 'true');
  });

  test('help lists shortcuts and brings the getting-started tips back', async ({ page }) => {
    await openFresh(page);
    await page.getByRole('button', { name: 'Got it' }).click();
    await expect(page.getByRole('button', { name: 'Got it' })).toBeHidden();
    await page.getByRole('button', { name: 'Help and shortcuts' }).click();
    const help = page.getByRole('dialog', { name: 'Help and shortcuts' });
    await expect(help.getByRole('table')).toContainText('All sizes view');
    await help.getByRole('button', { name: 'Show the getting-started tips again' }).click();
    await expect(page.getByRole('button', { name: 'Got it' })).toBeVisible();
  });

  test('menus and dialogs never widen the page', async ({ page }) => {
    await openFresh(page);
    await page.getByRole('button', { name: 'New', exact: true }).click();
    await expectNoDocumentOverflow(page, 'New menu');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Actions for Stat grid' }).click();
    await expectNoDocumentOverflow(page, 'design menu');
    await page.keyboard.press('Escape');
    for (const name of ['Brand kits', 'Share', 'Export']) {
      await page.getByRole('button', { name, exact: true }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectNoDocumentOverflow(page, name);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();
    }
  });

  test('collapsed panels and narrow drawers keep the page within the viewport', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 900 });
    await openFresh(page);
    await page.getByRole('button', { name: 'Show inspector' }).click();
    await expect(page.locator('#inspector')).toBeVisible();
    await expectNoDocumentOverflow(page, 'drawer');
    await page.getByRole('button', { name: 'Close panel' }).click();
    await expect(page.locator('#inspector')).toBeHidden();
  });

  test('phone: bottom navigation opens editing sheets and Export stays reachable', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 760 });
    await openFresh(page);
    await page.getByRole('navigation', { name: 'Editor sections' }).getByRole('button', { name: 'Content' }).click();
    const sheet = page.getByRole('dialog', { name: 'Content' });
    await sheet.locator('#field-title').fill('Edited on a phone');
    await page.keyboard.press('Escape');
    await expect(titleNode(page)).toContainText('Edited on a phone');
    await expectNoDocumentOverflow(page, 'phone');
    await expect(page.getByRole('button', { name: 'Export', exact: true })).toBeVisible();
  });
});

test('keyboard-only workflow: edit, switch size, resolve a check, export', async ({ page }) => {
  await openFresh(page);
  // Reach the title field from the canvas with the keyboard.
  await page.locator('[data-block="title"]').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('A very long title for checking the keyboard path through the editor '.repeat(3));
  await page.keyboard.press('Enter');
  await page.locator('main').focus().catch(() => {});
  await page.getByRole('radio', { name: /^1:1/ }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('dimensions')).toContainText('1080 × 1350');
  const bar = page.locator('#checks > button');
  if ((await page.getByTestId('fit-status').textContent())?.includes('check')) {
    await bar.focus();
    await page.keyboard.press('Enter');
    const fix = page.getByTestId('checks').getByRole('button', { name: /Switch to|Use compact|Try the/ }).first();
    await fix.focus();
    await page.keyboard.press('Enter');
  }
  await expect(page.getByTestId('fit-status')).toHaveText('All text fits');
  await page.locator('main').click({ position: { x: 4, y: 4 } });
  await page.keyboard.press('ControlOrMeta+e');
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await expect(dialog).toBeVisible();
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: /^Download PNG$/ }).focus();
  await page.keyboard.press('Enter');
  expect((await download).suggestedFilename()).toMatch(/\.png$/);
});

test.describe('accessibility (axe, WCAG 2.1 A/AA rules)', () => {
  const scan = async (page: Page, label: string) => {
    // Let theme transitions and dialog entry animations (≤ 180 ms) settle before measuring colours.
    await page.waitForTimeout(400);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const serious = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    test.info().annotations.push({ type: `axe ${label}`, description: `${r.violations.length} violations (${serious.length} serious/critical): ${r.violations.map((v) => v.id).join(', ') || 'none'}` });
    expect(serious.map((v) => `${v.id}: ${v.nodes.length} nodes — ${v.help}`), label).toEqual([]);
  };

  test('editor, dialogs, All sizes, and phone sheet have no serious or critical violations', async ({ page }) => {
    await openFresh(page);
    await scan(page, 'editor (dark)');
    await page.getByRole('button', { name: 'Light interface' }).click();
    await scan(page, 'editor (light)');
    await inspectorTab(page, 'Appearance');
    await scan(page, 'appearance tab');
    await openExport(page);
    await scan(page, 'export dialog');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Brand kits', exact: true }).click();
    await scan(page, 'brand dialog');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'All sizes' }).click();
    await scan(page, 'all sizes');
    await page.setViewportSize({ width: 375, height: 760 });
    await page.getByRole('navigation', { name: 'Editor sections' }).getByRole('button', { name: 'Style' }).click();
    await scan(page, 'phone style sheet');
  });
});
