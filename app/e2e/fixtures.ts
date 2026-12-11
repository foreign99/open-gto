import { expect, test as base } from '@playwright/test';

/**
 * Every test fails on console errors and uncaught page errors. The production preview sends
 * the CSP from public/_headers (see vite.config.ts), and the browser logs a CSP violation as a
 * console error, so tests on the preview also fail on anything the live CSP would block. The
 * dev server sends no CSP.
 */
/** The phone notice's storage key (src/shell/PhoneNote.tsx). */
const PHONE_NOTE_KEY = 'gto-libre.phoneNoteDismissed.v1';

export const test = base.extend<{ problems: void; phoneNote: boolean; dismissPhoneNote: void }>({
  /** Set true with test.use({ phoneNote: true }) in a test that is about the phone notice. */
  phoneNote: [false, { option: true }],
  // Layout tests measure the page without the notice, so every test starts with it dismissed.
  dismissPhoneNote: [
    async ({ page, phoneNote }, use) => {
      if (!phoneNote) {
        await page.addInitScript((key) => {
          try {
            window.localStorage.setItem(key, '1');
          } catch {
            // No storage in this context.
          }
        }, PHONE_NOTE_KEY);
      }
      await use();
    },
    { auto: true },
  ],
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
