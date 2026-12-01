import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  // Local Windows runs use 2 workers: under heavier parallel load the local static server
  // intermittently stalls connections for 10-30 s (see docs/04-qa.md). CI (Linux) does not.
  workers: 2,
  fullyParallel: true,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:4173',
    viewport: { width: 1600, height: 1000 },
    acceptDownloads: true,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1600, height: 1000 } } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 } },
    // Firefox runs in CI (Linux). On the development Windows PC, Playwright's Firefox crashes
    // before loading any page (even data: URLs), so it is opt-in locally with PW_FIREFOX=1.
    ...(process.env.CI || process.env.PW_FIREFOX ? [{ name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1600, height: 1000 } } }] : []),
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: 'npm run build && npm run preview -- --port 4173 --strictPort',
        url: 'http://localhost:4173',
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
