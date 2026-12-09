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

  button(name: string | RegExp, exact = true): Promise<void> {
    return this.on(this.page.getByRole('button', { name, exact: typeof name === 'string' ? exact : undefined }));
  }

  async cards(...names: string[]): Promise<void> {
    for (const name of names) await this.button(name);
  }

  skipTo(seat: string): Promise<void> {
    return this.button(`${seat}: skip the action to this seat`);
  }

  preset(name: RegExp): Promise<void> {
    return this.button(name);
  }
}

/** From the empty list to the first action: "Record a hand", the seat, two cards, "Start the action". */
export async function setupHand(page: Page, taps: Taps, seat: string, first: string, second: string): Promise<void> {
  await taps.on(page.getByRole('link', { name: 'Record a hand' }));
  await taps.on(page.getByRole('radio', { name: seat, exact: true }));
  await taps.cards(first, second);
  await taps.button('Start the action');
  await expect(page.getByTestId('strip')).toHaveText('Preflop. Pot 1.5 BB');
}

/** Hand A: a single raised pot that ends on the river. Hero on the button with A♥ K♦; 26 taps. */
export async function enterHandA(page: Page, taps: Taps): Promise<void> {
  await setupHand(page, taps, 'Button', 'Ace of hearts', 'King of diamonds');
  await taps.skipTo('Button');
  await taps.button('Raise');
  await taps.preset(/^Raise to 2\.5, /);
  await taps.button('Fold');
  await taps.button('Call 1.5');
  await taps.cards('Queen of spades', 'Seven of diamonds', 'Two of clubs');
  await taps.button('Check');
  await taps.button('Bet');
  await taps.preset(/^33% of the pot, 1\.8 big blinds/);
  await taps.button('Call 1.8');
  await taps.cards('Five of hearts');
  await taps.button('Check');
  await taps.button('Check');
  await taps.cards('Two of diamonds');
  await taps.button('Bet');
  await taps.preset(/^75% of the pot, 6\.8 big blinds/);
  await taps.button('Call 6.8');
  await taps.button('Big blind');
  await expect(page.getByRole('status').filter({ hasText: 'Hand complete. You lost 11.1 BB.' })).toBeVisible();
  await taps.button('Save hand');
  await expect(page.getByRole('heading', { name: 'Hand saved' })).toBeVisible();
}

/** Hand B: a three-bet pot that ends on the flop. Hero on the button with A♠ Q♠; 21 taps. */
export async function enterHandB(page: Page, taps: Taps): Promise<void> {
  await setupHand(page, taps, 'Button', 'Ace of spades', 'Queen of spades');
  await taps.skipTo('Cutoff');
  await taps.button('Raise');
  await taps.preset(/^Raise to 2\.5, /);
  await taps.button('Raise');
  await taps.preset(/^3 times the bet, 7\.5 big blinds/);
  await taps.button('Fold');
  await taps.button('Fold');
  await taps.button('Call 5');
  await taps.cards('King of hearts', 'Eight of clubs', 'Three of diamonds');
  await taps.button('Check');
  await taps.button('Bet');
  await taps.preset(/^33% of the pot, 5\.4 big blinds/);
  await taps.button('Fold');
  await expect(page.getByRole('status').filter({ hasText: 'Hand complete. You won 9 BB.' })).toBeVisible();
  await taps.button('Save hand');
  await expect(page.getByRole('heading', { name: 'Hand saved' })).toBeVisible();
}
