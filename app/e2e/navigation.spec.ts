import { expect, test } from './fixtures';
import { aboutLink, expectOnRoute, modeLink, openRoute } from './helpers';

test('each mode is reachable from the navigation visible at this size', async ({ page, isMobile }) => {
  await openRoute(page, 'landing');
  const targets = [
    ['Learn', 'learn', /#\/learn$/],
    ['Practise', 'practise', /#\/practise$/],
    ['Explore', 'explore', /#\/explore$/],
  ] as const;
  for (const [name, route, hash] of targets) {
    await modeLink(page, name, isMobile).click();
    await expect(page).toHaveURL(hash);
    await expectOnRoute(page, route);
    await expect(modeLink(page, name, isMobile)).toHaveAttribute('aria-current', 'page');
  }
  await aboutLink(page).click();
  await expect(page).toHaveURL(/#\/about$/);
  await expectOnRoute(page, 'about');
  await expect(aboutLink(page)).toHaveAttribute('aria-current', 'page');
  await expect(modeLink(page, 'Explore', isMobile)).not.toHaveAttribute('aria-current', 'page');
});

test('the navigation that is not for this size is hidden', async ({ page, isMobile }) => {
  await openRoute(page, 'learn');
  if (isMobile) {
    await expect(page.getByRole('navigation', { name: 'Modes' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Learn' })).toBeHidden();
  } else {
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Learn' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Modes' })).toBeHidden();
  }
});

test('browser back and forward move between modes', async ({ page, isMobile }) => {
  await openRoute(page, 'learn');
  await modeLink(page, 'Explore', isMobile).click();
  await expectOnRoute(page, 'explore');
  await modeLink(page, 'Practise', isMobile).click();
  await expectOnRoute(page, 'practise');

  await page.goBack();
  await expectOnRoute(page, 'explore');
  await expect(modeLink(page, 'Explore', isMobile)).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expectOnRoute(page, 'learn');
  await page.goForward();
  await expectOnRoute(page, 'explore');
});

test('Hands is in the navigation at every size, and the phone dock still fits', async ({ page, isMobile }) => {
  await openRoute(page, 'learn');
  const nav = page.getByRole('navigation', { name: isMobile ? 'Modes' : 'Main' });
  const link = nav.getByRole('link', { name: 'Hands', exact: true });
  await expect(link).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Spots', exact: true })).toHaveCount(0);
  if (isMobile) {
    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: 800 });
      const dock = await page.getByRole('navigation', { name: 'Modes' }).evaluate((element) => ({ scroll: element.scrollWidth, client: element.clientWidth, right: element.getBoundingClientRect().right, left: element.getBoundingClientRect().left }));
      expect(dock.scroll, `dock at ${width}`).toBeLessThanOrEqual(dock.client);
      expect(dock.left, `dock left edge at ${width}`).toBeGreaterThanOrEqual(0);
      expect(dock.right, `dock right edge at ${width}`).toBeLessThanOrEqual(width);
      const page$ = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
      expect(page$.scrollWidth).toBeLessThanOrEqual(page$.innerWidth);
    }
  }
  await link.click();
  await expect(page).toHaveURL(/#\/hands$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Your hands' })).toBeVisible();
  await expect(link).toHaveAttribute('aria-current', 'page');
});
