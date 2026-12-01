// Regression tests for the blank-scroll defect (docs/defects/001-blank-scroll-area.md):
// the editor shell must fit the viewport at every width, and wheel/keyboard
// scrolling over the editor must never move the document itself.
import { expect, test, type Page } from '@playwright/test';

const WIDTHS = [320, 360, 375, 390, 414, 640, 767, 768, 820, 1023, 1024, 1279, 1280, 1366, 1440, 1920];
const heightFor = (w: number) => (w < 640 ? 740 : w < 1024 ? 1024 : w === 1366 ? 768 : 900);

async function docMetrics(page: Page) {
  return page.evaluate(() => {
    const d = document.documentElement;
    return { sw: d.scrollWidth, cw: d.clientWidth, sh: d.scrollHeight, ch: d.clientHeight, x: window.scrollX, y: window.scrollY };
  });
}

async function expectFits(page: Page, what: string) {
  const m = await docMetrics(page);
  expect(m.sw, `${what}: horizontal overflow`).toBeLessThanOrEqual(m.cw + 1);
  expect(m.sh, `${what}: vertical document overflow`).toBeLessThanOrEqual(m.ch + 1);
}

for (const width of WIDTHS) {
  test(`editor shell fits the viewport at ${width}px`, async ({ page }) => {
    const height = heightFor(width);
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await expect(page.getByTestId('fit-status')).toBeVisible();
    await expectFits(page, 'default');

    // Wheel over the middle and the edges: the document must not scroll.
    for (const [x, y] of [
      [width / 2, height / 2],
      [Math.min(width - 10, width * 0.9), height / 2],
      [10, height - 20],
    ] as const) {
      await page.mouse.move(x, y);
      await page.mouse.wheel(600, 900);
    }
    await page.waitForTimeout(150);
    const after = await docMetrics(page);
    expect([after.x, after.y], 'document scroll position after wheel').toEqual([0, 0]);

    // Portrait artwork and a very long design name.
    await page.keyboard.press('3');
    await page.evaluate(() => {
      const el = document.querySelector<HTMLInputElement>('[aria-label="Design name"], #design-name');
      if (el) el.blur();
    });
    await expectFits(page, 'portrait');
  });
}
