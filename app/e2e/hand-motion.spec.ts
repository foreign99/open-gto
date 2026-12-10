import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { SEAT, Taps } from './hands';

async function toBtnOpen(page: Page, isMobile: boolean): Promise<Taps> {
  await page.goto('/#/hands/new');
  const taps = new Taps(page, isMobile);
  await taps.seat(SEAT.BTN);
  await taps.cards('Ah', 'Kd');
  await expect(page.locator('[data-act="main"]')).toBeVisible();
  // Let the deal settle before the first action.
  await page.waitForTimeout(900);
  return taps;
}

/** What is animating on the page right now: how many, and the longest of them in milliseconds. */
const motionNow = (page: Page): Promise<{ count: number; longest: number }> =>
  page.evaluate(() => {
    // The global reduced-motion rule leaves 0.01 ms transitions behind; those are not movement.
    const running = document.getAnimations().filter((animation) => Number(animation.effect?.getComputedTiming().endTime ?? 0) > 1);
    const longest = running.reduce((most, animation) => {
      const timing = animation.effect?.getComputedTiming();
      return Math.max(most, Number(timing?.endTime ?? 0));
    }, 0);
    return { count: running.length, longest };
  });

test.describe('motion', () => {
  test('an action moves the table in place and nothing lasts longer than 400 ms', async ({ page, isMobile }) => {
    const taps = await toBtnOpen(page, isMobile);
    await page.evaluate(() => {
      for (const selector of ['.t2-seat[data-seat="6"]', '.t2-pot', '.t2-felt']) {
        const element = document.querySelector(selector) as (HTMLElement & { __kept?: boolean }) | null;
        if (element) element.__kept = true;
      }
    });
    await taps.skipTo(SEAT.BTN);
    await taps.preset('p2.5');
    const motion = await motionNow(page);
    expect(motion.count, 'something moves when an action is recorded').toBeGreaterThan(0);
    expect(motion.longest, 'longest animation in ms').toBeLessThanOrEqual(400);
    await taps.fold();
    await page.waitForTimeout(500);
    const kept = await page.evaluate(() =>
      ['.t2-seat[data-seat="6"]', '.t2-pot', '.t2-felt'].map((selector) => Boolean((document.querySelector(selector) as (HTMLElement & { __kept?: boolean }) | null)?.__kept)),
    );
    expect(kept, 'seat, pot and felt are the same nodes after three actions').toEqual([true, true, true]);
  });

  test('the next action is accepted while the last one is still animating', async ({ page, isMobile }) => {
    await toBtnOpen(page, isMobile);
    await page.locator('[data-skipto="6"]').click();
    await page.waitForTimeout(500);
    const result = await page.evaluate(async () => {
      const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      (document.querySelector('[data-preset="p2.5"]') as HTMLElement).click();
      await frame();
      await frame();
      const during = document.getAnimations().filter((animation) => animation.playState === 'running').length;
      (document.querySelector('[data-act="fold"]') as HTMLElement).click();
      return during;
    });
    expect(result, 'animations were running when the second action arrived').toBeGreaterThan(0);
    await expect(page.locator('.hb-log')).toContainText('BTN raises to 2.5');
    await expect(page.locator('.hb-log')).toContainText('SB folds');
  });

  test('with reduced motion nothing animates', async ({ page, isMobile }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const taps = await toBtnOpen(page, isMobile);
    await taps.skipTo(SEAT.BTN);
    await taps.preset('p2.5');
    expect((await motionNow(page)).count, 'animations after a raise').toBe(0);
    await taps.fold();
    expect((await motionNow(page)).count, 'animations after a fold').toBe(0);
    await expect(page.locator('.hb-log')).toContainText('SB folds');
  });
});
