import { expect, test as base } from '@playwright/test';

/**
 * Every test fails on console errors and uncaught page errors. The production preview sends
 * the CSP from public/_headers (see vite.config.ts), and the browser logs a CSP violation as a
 * console error, so tests on the preview also fail on anything the live CSP would block. The
 * dev server sends no CSP.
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
