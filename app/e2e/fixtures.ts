import { expect, test as base } from '@playwright/test';

/**
 * Every test fails on console errors and uncaught page errors. The app sends no
 * Content-Security-Policy under Vite (its CSP lives in public/_headers), so there is no
 * CSP violation to catch here.
 */
export const test = base.extend<{ problems: void }>({
  problems: [
    async ({ page }, use) => {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error') {
          consoleErrors.push(`${message.text()} (${message.location().url})`);
        }
      });
      page.on('pageerror', (error) => pageErrors.push(error.message));
      await use();
      expect(consoleErrors, 'console errors').toEqual([]);
      expect(pageErrors, 'page errors').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
