import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * Phase 6 done-when: a keyboard-only pass of every flow. No clicks anywhere in this file —
 * only Tab, arrows, Enter, Space, Escape and typing. Locators are used only to assert focus.
 */
const CAPTURE_TIME = new Date('2026-12-10T09:00:00.000Z');
const REVIEW_TIME = new Date('2026-12-11T12:00:00.000Z');

/** Presses Tab until `target` has focus, as a keyboard user would. */
async function tabTo(page: Page, target: Locator, max = 60): Promise<void> {
  for (let i = 0; i < max; i += 1) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}

test('every flow works from the keyboard alone', async ({ page }) => {
  await page.clock.setFixedTime(CAPTURE_TIME);
  await page.goto('/#/');

  // The skip link is the first stop and lands on the main content.
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Skip to content' })).toBeFocused();

  // Capture.
  await tabTo(page, page.getByRole('link', { name: 'Capture', exact: true }));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Capture' })).toBeFocused();
  await tabTo(page, page.getByRole('radio', { name: 'Book' }));
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Video' })).toBeChecked();
  await tabTo(page, page.getByLabel('Title'));
  await page.keyboard.type('Why we forget');
  await tabTo(page, page.getByLabel('Cue'));
  await page.keyboard.type('What did Ebbinghaus find?');
  await tabTo(page, page.getByLabel('Recall'));
  await page.keyboard.type('Most of it fades within a day unless you come back to it.');
  await tabTo(page, page.getByRole('button', { name: 'Save to library' }));
  await page.keyboard.press('Enter');

  // Library: open a recall.
  const source = page.getByRole('region', { name: 'Why we forget' });
  await expect(source).toBeVisible();
  await tabTo(page, source.getByText('Show recall'));
  await page.keyboard.press('Enter');
  await expect(source.getByText('Most of it fades within a day')).toBeVisible();

  // Next day: review from Today.
  await page.clock.setFixedTime(REVIEW_TIME);
  await page.goto('/#/');
  await page.reload();
  await tabTo(page, page.getByRole('link', { name: 'Begin review' }));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'What did Ebbinghaus find?' })).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.getByRole('region', { name: 'Answer' })).toBeVisible();
  await page.keyboard.press('2');
  await expect(page.getByText('Queue clear.')).toBeVisible();

  // Curve: read values with the arrow keys, then open the table.
  await tabTo(page, page.getByRole('link', { name: 'Curve' }));
  await page.keyboard.press('Enter');
  const chart = page.getByRole('group', { name: /Estimated retention/ });
  await tabTo(page, chart);
  // The readout (the live region) gives the value at the start: just captured, so 100%.
  const readout = chart.locator('[aria-live]');
  await page.keyboard.press('Home');
  await expect(readout).toContainText('100%');
  await page.keyboard.press('End');
  await expect(readout).toContainText('projected');
  await tabTo(page, page.getByText('Show the numbers'));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('table')).toBeVisible();

  // Escape leaves a review.
  await page.goto('/#/review');
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/#\/$/);
});
