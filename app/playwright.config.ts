// Playwright smoke suite for GTO Libre.
//
// Local (no browser download; uses the Microsoft Edge that is already installed):
//   PW_CHANNEL=msedge npm run test:e2e        (PowerShell: $env:PW_CHANNEL='msedge'; npm run test:e2e)
// CI (downloads Chromium first):
//   npx playwright install --with-deps chromium && npm run test:e2e
//
// Two servers: the Vite dev server (port 4341) runs the drill, which a production build
// refuses to do on placeholder charts, and a production preview (port 4342) checks that
// refusal. The "are the charts placeholders" assumption lives in e2e/chart-status.ts.
import { defineConfig, devices } from '@playwright/test';
import { CHARTS_ARE_PLACEHOLDERS } from './e2e/chart-status';

const DEV_URL = 'http://localhost:4341';
const PREVIEW_URL = 'http://localhost:4342';
// With real charts a production build runs drills, so the app projects can use the preview.
const APP_URL = CHARTS_ARE_PLACEHOLDERS ? DEV_URL : PREVIEW_URL;
const channel = process.env.PW_CHANNEL || undefined;

const desktop = { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, channel };
const phone = {
  ...devices['Desktop Chrome'],
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
  channel,
};

export default defineConfig({
  testDir: './e2e',
  testMatch: '*.spec.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 4,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  projects: [
    { name: 'desktop', testIgnore: /placeholder-guard/, use: { ...desktop, baseURL: APP_URL } },
    { name: 'phone', testIgnore: /placeholder-guard/, use: { ...phone, baseURL: APP_URL } },
    { name: 'preview', testMatch: /placeholder-guard/, use: { ...desktop, baseURL: PREVIEW_URL } },
  ],
  webServer: [
    {
      command: 'npx vite --port 4341 --strictPort',
      url: DEV_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: 'npm run build && npx vite preview --port 4342 --strictPort',
      url: PREVIEW_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 240_000,
    },
  ],
});
