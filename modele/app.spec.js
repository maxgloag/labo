// Test specific to this app. The slug below is filled in when the app is created.
import { test, expect } from '@playwright/test';

const slug = '__SLUG__';

test('the counter counts and keeps its value after a reload', async ({ page }) => {
  await page.goto(`/${slug}/`);
  const count = page.locator('#count');
  await expect(count).toHaveText('0');

  await page.getByRole('button', { name: 'Ajouter un' }).click();
  await page.getByRole('button', { name: 'Ajouter un' }).click();
  await page.getByRole('button', { name: 'Retirer un' }).click();
  await expect(count).toHaveText('1');
  expect(await page.evaluate(key => localStorage.getItem(key), `${slug}:count`)).toBe('1');

  await page.reload();
  await expect(count).toHaveText('1');

  await page.getByRole('button', { name: 'Remettre à zéro' }).click();
  await expect(count).toHaveText('0');
});
