import { expect, test } from './fixtures';
import { expectNoSidewaysScroll, replayToEnd, Taps } from './hands';

/** Nine seats: 1 is the small blind, 2 the big blind, 3 under the gun, 8 the cutoff and 9 the button. */
const NINE = { UTG: 3, CO: 8, BTN: 9 } as const;

test('a nine-player hand can be entered, saved, listed and replayed to the end', async ({ page, isMobile }) => {
  await page.goto('/#/hands/new');
  await page.getByRole('button', { name: 'Hand settings' }).click();
  await page.getByRole('button', { name: '9 players' }).click();
  await page.getByRole('button', { name: 'Use these' }).click();
  await expect(page.locator('.t2-seat')).toHaveCount(9);
  await expectNoSidewaysScroll(page, 'nine seats, setup');

  const taps = new Taps(page, isMobile);
  await taps.seat(NINE.BTN);
  await taps.cards('As', 'Qs');
  await expect(page.getByTestId('who')).toContainText('Under the gun');
  await taps.skipTo(NINE.CO);
  await taps.preset('p2.5');
  await taps.preset('x3');
  await taps.fold();
  await taps.fold();
  await taps.main();
  await taps.cards('Kh', '8c', '3d');
  await taps.main();
  await taps.preset('b33');
  await taps.fold();
  await expect(page.getByRole('status').filter({ hasText: 'You won 9 BB.' })).toBeVisible();
  await expectNoSidewaysScroll(page, 'nine seats, done');
  await taps.save();
  await expect(page.getByRole('heading', { name: 'Hand saved' })).toBeVisible();

  await page.goto('/#/hands');
  const row = page.getByTestId('hand-row');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Won 9 BB');
  await row.getByRole('link', { name: /^Open/ }).click();
  await expect(page.locator('.t2-seat')).toHaveCount(9);
  await expect(page.getByTestId('says')).toHaveText('Start. The blinds are posted.');
  await replayToEnd(page);
  await expect(page.getByTestId('final-pot')).toHaveText('Final pot 16.5 BB');
  await expect(page.getByTestId('result')).toHaveText('You won 9 BB');
  await expectNoSidewaysScroll(page, 'nine seats, replay');
});
