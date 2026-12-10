import type { Locator, Page } from '@playwright/test';
import { expect } from './fixtures';

/** Counts every press, so a test can hold the flow to the plan's tap budget. */
export class Taps {
  count = 0;
  constructor(
    private readonly page: Page,
    private readonly touch: boolean,
  ) {}

  async on(target: Locator): Promise<void> {
    this.count += 1;
    await (this.touch ? target.tap() : target.click());
  }

  record(): Promise<void> {
    return this.on(this.page.getByRole('link', { name: 'Record a hand' }));
  }

  seat(number: number): Promise<void> {
    return this.on(this.page.locator(`.t2-seat[data-seat="${number}"]`));
  }

  async cards(...codes: string[]): Promise<void> {
    for (const code of codes) await this.on(this.page.locator(`.hb-cell[data-card="${code}"]`));
  }

  skipTo(number: number): Promise<void> {
    return this.on(this.page.locator(`[data-skipto="${number}"]`));
  }

  preset(key: string): Promise<void> {
    return this.on(this.page.locator(`[data-preset="${key}"]`));
  }

  fold(): Promise<void> {
    return this.on(this.page.locator('[data-act="fold"]'));
  }

  /** Check, or call. */
  main(): Promise<void> {
    return this.on(this.page.locator('[data-act="main"]'));
  }

  winner(number: number): Promise<void> {
    return this.on(this.page.locator(`[data-win="${number}"]`));
  }

  save(): Promise<void> {
    return this.on(this.page.locator('[data-save]'));
  }
}

/** Seats of the six-player table. The button is the last seat. */
export const SEAT = { UTG: 3, HJ: 4, CO: 5, BTN: 6, SB: 1, BB: 2 } as const;

/** From the empty list to the first action: "Record a hand", the seat, two cards. 4 taps. */
export async function setupHand(page: Page, taps: Taps, first: string, second: string): Promise<void> {
  await taps.record();
  await taps.seat(SEAT.BTN);
  await taps.cards(first, second);
  await expect(page.getByTestId('who')).toContainText('to act');
}

/** Hand A: a single raised pot that ends on the river. Hero on the button with A♥ K♦; 22 taps. */
export async function enterHandA(page: Page, taps: Taps): Promise<void> {
  await setupHand(page, taps, 'Ah', 'Kd');
  await taps.skipTo(SEAT.BTN);
  await taps.preset('p2.5');
  await taps.fold();
  await taps.main();
  await taps.cards('Qs', '7d', '2c');
  await taps.main();
  await taps.preset('b33');
  await taps.main();
  await taps.cards('5h');
  await taps.main();
  await taps.main();
  await taps.cards('2d');
  await taps.preset('b75');
  await taps.main();
  await taps.winner(SEAT.BB);
  await expect(page.getByRole('status').filter({ hasText: 'You lost 11.1 BB.' })).toBeVisible();
  await taps.save();
  await expect(page.getByRole('heading', { name: 'Hand saved' })).toBeVisible();
}

/** Hand B: a three-bet pot that ends on the flop. Hero on the button with A♠ Q♠; 17 taps. */
export async function enterHandB(page: Page, taps: Taps): Promise<void> {
  await setupHand(page, taps, 'As', 'Qs');
  await taps.skipTo(SEAT.CO);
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
  await taps.save();
  await expect(page.getByRole('heading', { name: 'Hand saved' })).toBeVisible();
}

/** Hand B from the "Record another" state, where the list link is not on the page. */
export async function enterHandBAgain(page: Page, taps: Taps): Promise<void> {
  await taps.seat(SEAT.BTN);
  await taps.cards('As', 'Qs');
  await taps.skipTo(SEAT.CO);
  await taps.preset('p2.5');
  await taps.preset('x3');
  await taps.fold();
  await taps.fold();
  await taps.main();
  await taps.cards('Kh', '8c', '3d');
  await taps.main();
  await taps.preset('b33');
  await taps.fold();
  await taps.save();
  await expect(page.getByRole('heading', { name: 'Hand saved' })).toBeVisible();
}

/** Steps a replay to its last step: the slider takes its largest value. */
export async function replayToEnd(page: Page): Promise<void> {
  const slider = page.getByRole('slider', { name: 'Step' });
  const max = await slider.getAttribute('max');
  await slider.fill(String(max));
}

export const sizeOf = async (page: Page, selector: string): Promise<{ x: number; y: number; w: number; h: number } | null> =>
  page.evaluate((sel) => {
    const element = document.querySelector(sel);
    if (!element) return null;
    const box = element.getBoundingClientRect();
    return { x: box.left, y: box.top, w: box.width, h: box.height };
  }, selector);

export async function expectNoSidewaysScroll(page: Page, where: string): Promise<void> {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
  expect(scrollWidth, `${where}: page is ${scrollWidth}px wide in a ${innerWidth}px window`).toBeLessThanOrEqual(innerWidth);
}
