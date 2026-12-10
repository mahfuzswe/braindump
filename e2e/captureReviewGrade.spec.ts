import { expect, test } from '@playwright/test';

/**
 * The one end-to-end run: capture → review → grade → schedule advanced.
 * Real browser, real IndexedDB, production build. Only the clock is controlled.
 */
const CAPTURE_TIME = new Date('2026-12-10T09:00:00.000Z'); // Thursday
const REVIEW_TIME = new Date('2026-12-11T12:00:00.000Z'); // Friday: the card is due

test('capture a card, review it the next day, grade it, and see its schedule advance', async ({
  page,
}) => {
  await page.clock.setFixedTime(CAPTURE_TIME);

  // Capture.
  await page.goto('/#/capture');
  // Click the visible pill, as a user would; the native radio behind it is visually hidden.
  await page.locator('label', { hasText: 'Video' }).click();
  await expect(page.getByRole('radio', { name: 'Video' })).toBeChecked();
  await page.getByLabel('Title').fill('Why we forget');
  await page.getByLabel('Cue').fill('What did Ebbinghaus find?');
  await page.getByLabel('Recall').fill('Most of it fades within a day unless you come back to it.');
  await page.getByRole('button', { name: 'Save to library' }).click();

  const source = page.getByRole('region', { name: 'Why we forget' });
  await expect(source).toBeVisible();
  await expect(source.getByText('Returns tomorrow')).toBeVisible();

  // Same day: nothing due yet.
  await page.goto('/#/');
  await expect(page.getByText('Nothing due today. Rest is part of it.')).toBeVisible();
  await expect(page.getByText('The next card returns tomorrow.')).toBeVisible();

  // Next day: it is waiting.
  await page.clock.setFixedTime(REVIEW_TIME);
  await page.reload();
  await expect(page.getByText('1 card to come back to.')).toBeVisible();
  await page.getByRole('link', { name: 'Begin review' }).click();

  // Review: cue alone, then reveal with Space.
  await expect(page.getByRole('heading', { name: 'What did Ebbinghaus find?' })).toBeVisible();
  await expect(page.locator('#answer')).toBeHidden();
  await page.keyboard.press('Space');
  const answer = page.getByRole('region', { name: 'Answer' });
  await expect(answer).toBeVisible();
  await expect(answer.getByText('Most of it fades within a day')).toBeVisible();

  // Grade with the keyboard.
  await expect(page.getByRole('button', { name: /Got it.*Returns Monday/ })).toBeVisible();
  await page.keyboard.press('3');
  await expect(page.getByText('Queue clear.')).toBeVisible();

  // Schedule advanced — and it survives a reload, so it is really stored.
  await page.reload();
  await page.goto('/#/library');
  await expect(
    page.getByRole('region', { name: 'Why we forget' }).getByText('Returns Monday'),
  ).toBeVisible();
  await page.goto('/#/');
  await expect(page.getByText('Nothing due today. Rest is part of it.')).toBeVisible();
});
