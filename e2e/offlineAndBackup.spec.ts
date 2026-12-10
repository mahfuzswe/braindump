import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/** Production build: the service worker is registered, and IndexedDB is real. */

async function captureOne(page: Page, title: string) {
  await page.goto('/#/capture');
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Cue').fill('What is the spacing effect?');
  await page.getByLabel('Recall').fill('Returning at widening gaps flattens the forgetting curve.');
  await page.getByRole('button', { name: 'Save to library' }).click();
  await expect(page.getByRole('region', { name: title })).toBeVisible();
}

test('works with no network after the first load', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  // Fonts come from the cache too: nothing is missing offline.
  await captureOne(page, 'Captured on a plane');
  await page.reload();
  await page.goto('/#/library');
  await expect(page.getByRole('region', { name: 'Captured on a plane' })).toBeVisible();
});

test('a downloaded backup restores into an empty browser, and twice is harmless', async ({
  page,
  browser,
}) => {
  await captureOne(page, 'Make It Stick');
  await page.goto('/#/library');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download a backup' }).click();
  const file = await (await download).path();
  expect(file).toBeTruthy();
  const backup = JSON.parse(readFileSync(file, 'utf8')) as { app: string; cards: unknown[] };
  expect(backup.app).toBe('ebb');
  expect(backup.cards).toHaveLength(1);

  // A fresh context is a different browser profile: empty IndexedDB.
  const other = await browser.newContext();
  const fresh = await other.newPage();
  await fresh.goto('/#/library');
  await expect(fresh.getByText('Nothing captured yet.')).toBeVisible();
  await fresh.getByLabel('Restore from a backup').setInputFiles(file);
  await expect(fresh.getByText('Added 1 card from 1 source.')).toBeVisible();
  await expect(fresh.getByRole('region', { name: 'Make It Stick' })).toBeVisible();

  await fresh.getByLabel('Restore from a backup').setInputFiles(file);
  await expect(
    fresh.getByText('Nothing new to add. 1 card was already here and was left untouched.'),
  ).toBeVisible();
  await other.close();
});

test('a file that is not a backup is refused, and nothing changes', async ({ page }) => {
  await page.goto('/#/library');
  await page.getByLabel('Restore from a backup').setInputFiles({
    name: 'notes.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ app: 'anki', cards: [] })),
  });
  await expect(page.getByRole('alert')).toHaveText(
    'Nothing was imported. This is not an BrainDump backup.',
  );
  await expect(page.getByText('Nothing captured yet.')).toBeVisible();
});
