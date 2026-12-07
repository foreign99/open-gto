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
