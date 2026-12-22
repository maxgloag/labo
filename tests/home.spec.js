import { readdirSync, readFileSync, statSync } from 'node:fs';
import { test, expect } from '@playwright/test';

const apps = JSON.parse(readFileSync(new URL('../public/apps.json', import.meta.url), 'utf8'));
const folders = readdirSync(new URL('../public/', import.meta.url), { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name);

test('apps.json and the folders of public/ match exactly', () => {
  for (const app of apps) {
    expect(app.slug).toMatch(/^[a-z][a-z0-9-]*$/);
    expect(typeof app.name === 'string' && app.name.trim() !== '', `${app.slug}: name`).toBe(true);
    expect(typeof app.description === 'string' && app.description.trim() !== '', `${app.slug}: description`).toBe(true);
  }
  expect(apps.map(app => app.slug).sort()).toEqual(folders.sort());
});

test('no file is over the 25 MiB limit of Cloudflare', () => {
  const dir = new URL('../public/', import.meta.url);
  const tooBig = readdirSync(dir, { recursive: true }).filter(file => statSync(new URL(file, dir)).size > 25 * 1024 * 1024);
  expect(tooBig).toEqual([]);
});

test('the home page lists every app', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  if (apps.length === 0) await expect(page.locator('#empty')).toBeVisible();
  for (const app of apps) {
    const link = page.locator(`a[href="/${app.slug}/"]`);
    await expect(link).toContainText(app.name);
    await expect(link).toContainText(app.description);
  }
  await expect(page.locator('#error')).toBeHidden();
});

test('an unknown URL gives the 404 page', async ({ page }) => {
  const response = await page.goto('/inconnu/');
  expect(response.status()).toBe(404);
  await expect(page.locator('h1')).toHaveText('Page introuvable');
});

test('a folder URL without a trailing slash redirects to the slash', async ({ request }) => {
  const response = await request.get('/modele-essai', { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers().location).toBe('/modele-essai/');
});

test('the home page has no horizontal overflow at 390x844', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const { scroll, client } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(scroll).toBeLessThanOrEqual(client);
});
