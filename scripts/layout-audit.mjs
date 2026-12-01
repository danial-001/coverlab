// Measures document overflow across viewport widths and lists offending elements.
// Usage: node scripts/layout-audit.mjs [baseUrl] [outDir]
// Writes audit.json and a screenshot per width into outDir.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:4173';
const out = process.argv[3] ?? 'audit';
mkdirSync(out, { recursive: true });

const WIDTHS = [320, 360, 375, 390, 414, 640, 767, 768, 820, 1023, 1024, 1279, 1280, 1348, 1366, 1440, 1920];
const heightFor = (w) => (w < 640 ? 740 : w < 1024 ? 1024 : w === 1348 ? 936 : w === 1366 ? 768 : 900);

const browser = await chromium.launch();
const results = [];

async function measure(page, label) {
  return page.evaluate((label) => {
    const d = document.documentElement;
    const vw = d.clientWidth;
    const vh = window.innerHeight;
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      const right = r.right + window.scrollX;
      const bottom = r.bottom + window.scrollY;
      if (right > vw + 1 || bottom > vh + 1) {
        // Only report the outermost offenders.
        const parent = el.parentElement?.getBoundingClientRect();
        const parentOver = parent && (parent.right + window.scrollX > vw + 1 || parent.bottom + window.scrollY > vh + 1);
        if (!parentOver) {
          offenders.push({
            tag: el.tagName.toLowerCase(),
            cls: (el.getAttribute('class') ?? '').slice(0, 90),
            testid: el.getAttribute('data-testid'),
            right: Math.round(right),
            bottom: Math.round(bottom),
          });
        }
      }
    }
    return {
      label,
      clientWidth: vw,
      scrollWidth: d.scrollWidth,
      innerHeight: vh,
      scrollHeight: d.scrollHeight,
      bodyScrollHeight: document.body.scrollHeight,
      offenders: offenders.slice(0, 12),
    };
  }, label);
}

for (const width of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width, height: heightFor(width) } });
  const page = await ctx.newPage();
  await page.goto(base);
  await page.getByTestId('fit-status').waitFor({ timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(300);
  const r = await measure(page, `${width} default`);
  // Try to scroll the page in both directions the way a trackpad would.
  await page.mouse.move(width / 2, heightFor(width) / 2);
  await page.mouse.wheel(400, 600);
  await page.waitForTimeout(200);
  r.afterWheel = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
  await page.screenshot({ path: join(out, `w${width}.png`) });
  results.push(r);
  console.log(
    `${width}x${heightFor(width)}: scrollW ${r.scrollWidth}/${r.clientWidth}, scrollH ${r.scrollHeight}/${r.innerHeight}, wheel->(${r.afterWheel.x},${r.afterWheel.y}) offenders ${r.offenders.length}`,
  );
  await ctx.close();
}
writeFileSync(join(out, 'audit.json'), JSON.stringify(results, null, 2));
await browser.close();
