import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { expectOnRoute, openRoute } from './helpers';

const SEEN_KEY = 'gtoLibreLogoIntro';
const run = (page: Page) => page.getByTestId('logo-run');
const home = (page: Page) => page.getByRole('link', { name: 'GTO Libre home' });

/** Marks the page-open run as already played in this session, as it is after a visitor's first landing visit. */
async function markIntroSeen(page: Page): Promise<void> {
  await page.addInitScript((key) => sessionStorage.setItem(key, '1'), SEEN_KEY);
}

async function expectNoRunFor(page: Page, ms = 700): Promise<void> {
  // Checked over the whole window: a single count at the end would pass once a run ends by itself.
  const until = Date.now() + ms;
  do {
    expect(await run(page).count(), 'the logo run is on screen').toBe(0);
    await page.waitForTimeout(40);
  } while (Date.now() < until);
}

test.describe('logo', () => {
  test('is the diamond logo at the right size, with one accessible name', async ({ page, isMobile }) => {
    await markIntroSeen(page);
    await openRoute(page, 'learn');
    await expect(home(page)).toHaveCount(1);
    await expect(page.getByRole('link', { name: /GTO Libre/ })).toHaveCount(1);

    const img = page.getByTestId('logo-rest');
    await expect(img).toHaveAttribute('src', /svg\/gto-libre-logo-on-dark\.svg$/);
    await expect(img).toHaveAttribute('alt', '');
    const box = await img.boundingBox();
    expect(box?.height).toBe(isMobile ? 36 : 40);
    expect(Math.abs((box?.width ?? 0) - (box?.height ?? 0) * (140.2 / 32))).toBeLessThan(0.6);

    const bar = await page.locator('.shell-top-in').boundingBox();
    expect(bar?.height).toBe(isMobile ? 60 : 72);
    expect(await img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  });

  test('the run is hidden from assistive technology', async ({ page }) => {
    await page.goto('/#/');
    const svg = run(page);
    await expect(svg).toBeAttached();
    await expect(svg).toHaveAttribute('aria-hidden', 'true');
    await expect(home(page)).toHaveCount(1);
    await expect(svg).toHaveCount(0, { timeout: 4000 });
  });

  test('the page-open run plays once per session, on the landing page only', async ({ page }) => {
    // Another page first: nothing runs, and the session is not used up.
    await openRoute(page, 'learn');
    await expectNoRunFor(page);
    expect(await page.evaluate((key) => sessionStorage.getItem(key), SEEN_KEY)).toBeNull();

    // The landing page: the run plays and ends on its own.
    await home(page).click();
    await expectOnRoute(page, 'landing');
    await expect(run(page)).toBeAttached();
    await expect(run(page)).toHaveCount(0, { timeout: 4000 });

    // Back and forth, and a full reload in the same tab: no second run.
    await openRoute(page, 'practice');
    await home(page).click();
    await expectOnRoute(page, 'landing');
    await expectNoRunFor(page);
    await page.reload();
    await expectOnRoute(page, 'landing');
    await expectNoRunFor(page);
  });

  test('a new session plays it again', async ({ browser, baseURL }) => {
    for (let visit = 0; visit < 2; visit += 1) {
      const context = await browser.newContext({ baseURL });
      const page = await context.newPage();
      await page.goto('/#/');
      await expect(run(page)).toBeAttached();
      await context.close();
    }
  });

  test('the logo does not move or resize while a run plays', async ({ page }) => {
    await page.addInitScript(() => {
      const during = new Set<string>();
      const w = window as unknown as { __during: Set<string>; __boxes: () => string };
      w.__during = during;
      const rect = (el: Element | null) => (el ? JSON.stringify(el.getBoundingClientRect().toJSON()) : 'none');
      w.__boxes = () =>
        [
          rect(document.querySelector('a[aria-label="GTO Libre home"]')),
          rect(document.querySelector('[data-testid="logo-rest"]')),
          rect(document.querySelector('.shell-top')),
        ].join('|');
      const sample = () => {
        if (document.querySelector('[data-testid="logo-run"]')) during.add(w.__boxes());
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    await page.goto('/#/');
    await expect(run(page)).toBeAttached();
    await expect(run(page)).toHaveCount(0, { timeout: 4000 });
    const { during, after } = await page.evaluate(() => {
      const w = window as unknown as { __during: Set<string>; __boxes: () => string };
      return { during: [...w.__during], after: w.__boxes() };
    });
    expect(during, 'boxes of the logo link, the logo and the header, frame by frame during the run').toHaveLength(1);
    expect(during[0], 'the same boxes before and after the run').toBe(after);
  });
});

test.describe('logo hover replay', () => {
  test.skip(({ isMobile }) => isMobile, 'needs a mouse');

  test('replays after a rest on the logo, once per visit', async ({ page }) => {
    await markIntroSeen(page);
    await openRoute(page, 'learn');
    const box = (await home(page).boundingBox())!;
    const inside = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

    await page.mouse.move(inside.x, inside.y);
    await expect(run(page)).toBeAttached();
    await expect(run(page)).toHaveCount(0, { timeout: 4000 });

    // The pointer is still on the logo: no second run.
    await page.mouse.move(inside.x + 3, inside.y + 1);
    await expectNoRunFor(page, 900);

    // Leave and come back: it plays again.
    await page.mouse.move(inside.x, 400);
    await page.mouse.move(inside.x, inside.y);
    await expect(run(page)).toBeAttached();
  });

  test('a pointer that only crosses the logo does not start a run', async ({ page }) => {
    await markIntroSeen(page);
    await openRoute(page, 'learn');
    const box = (await home(page).boundingBox())!;
    const y = box.y + box.height / 2;
    // The page times how long the pointer stays on the logo. A busy machine can hold it there past the
    // 120 ms rest, which is a rest and not a crossing, so that try is thrown away and made again.
    await home(page).evaluate((el) => {
      const w = window as unknown as { __onLogoMs: number | null };
      let entered = 0;
      w.__onLogoMs = null;
      el.addEventListener('pointerenter', () => {
        entered = performance.now();
        w.__onLogoMs = null;
      });
      el.addEventListener('pointerleave', () => {
        w.__onLogoMs = performance.now() - entered;
      });
    });
    let crossed = false;
    for (let attempt = 0; attempt < 5 && !crossed; attempt++) {
      await page.mouse.move(box.x - 20, y);
      await expect(run(page)).toHaveCount(0, { timeout: 4000 });
      await page.mouse.move(box.x + box.width + 20, y, { steps: 2 });
      const onLogoMs = await page.evaluate(() => (window as unknown as { __onLogoMs: number | null }).__onLogoMs);
      crossed = onLogoMs !== null && onLogoMs < 100;
      if (crossed) await expectNoRunFor(page);
    }
    expect(crossed, 'the pointer crossed the logo in under the rest time').toBe(true);
  });

  test('keyboard focus does not start a run', async ({ page }) => {
    await markIntroSeen(page);
    await openRoute(page, 'learn');
    await page.getByRole('link', { name: 'Skip to main content' }).focus();
    await page.keyboard.press('Tab');
    await expect(home(page)).toBeFocused();
    await expectNoRunFor(page);
  });

  test('a click during the run still goes to the landing page', async ({ page }) => {
    await markIntroSeen(page);
    await openRoute(page, 'learn');
    const box = (await home(page).boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(run(page)).toBeAttached();
    await page.mouse.down();
    await page.mouse.up();
    await expectOnRoute(page, 'landing');
  });

  test.describe('with reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('shows no run on open and none on hover', async ({ page }) => {
      await page.goto('/#/');
      await expectOnRoute(page, 'landing');
      await expectNoRunFor(page);
      const box = (await home(page).boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await expectNoRunFor(page, 900);
      await expect(page.getByTestId('logo-rest')).toBeVisible();
    });
  });
});

test.describe('logo on a touch screen', () => {
  test.skip(({ isMobile }) => !isMobile, 'needs a touch screen');

  test('a tap goes to the landing page and starts no run', async ({ page }) => {
    await markIntroSeen(page);
    await openRoute(page, 'learn');
    await home(page).tap();
    await expectOnRoute(page, 'landing');
    await expectNoRunFor(page, 900);
  });

  test('reduced motion shows no run on open', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, reducedMotion: 'reduce', hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto('/#/');
    await expectOnRoute(page, 'landing');
    await expectNoRunFor(page);
    await context.close();
  });
});
