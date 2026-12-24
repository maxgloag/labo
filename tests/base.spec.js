// Rules every app must follow, checked on each folder of public/ and on the model (served as "modele-essai").
// Tests tagged @webkit also run in WebKit; the others in Chromium only.
import { readdirSync, readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';

const apps = [
  ...readdirSync(new URL('../public/', import.meta.url), { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name),
  'modele-essai',
];

// Opens the app and records everything that should never happen.
async function open(page, baseURL, slug) {
  const problems = [];
  const origin = new URL(baseURL).origin;
  page.on('console', message => message.type() === 'error' && problems.push(`console: ${message.text()}`));
  page.on('pageerror', error => problems.push(`pageerror: ${error.message}`));
  page.on('requestfailed', request => problems.push(`request failed: ${request.url()}`));
  page.on('response', response => response.status() >= 400 && problems.push(`status ${response.status()}: ${response.url()}`));
  page.on('request', request => {
    const url = new URL(request.url());
    if (!['data:', 'blob:'].includes(url.protocol) && url.origin !== origin) problems.push(`other origin: ${request.url()}`);
  });
  const response = await page.goto(`/${slug}/`);
  return { response, problems };
}

const swReady = page => page.evaluate(() => navigator.serviceWorker.ready.then(() => true));

for (const slug of apps) {
  test.describe(slug, () => {
    test('loads cleanly in French, with a title @webkit', async ({ page, baseURL }) => {
      const { response, problems } = await open(page, baseURL, slug);
      expect(response.status()).toBe(200);
      await page.waitForLoadState('networkidle');
      await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
      expect((await page.title()).trim()).not.toBe('');
      expect(problems).toEqual([]);
    });

    for (const [width, height] of [[390, 844], [844, 390]]) {
      test(`no horizontal overflow at ${width}x${height} @webkit`, async ({ page, baseURL }) => {
        await page.setViewportSize({ width, height });
        await open(page, baseURL, slug);
        await page.waitForLoadState('networkidle');
        const sizes = await page.evaluate(() => ({
          page: document.documentElement.scrollWidth,
          body: document.body.scrollWidth,
          window: document.documentElement.clientWidth,
        }));
        expect(Math.max(sizes.page, sizes.body)).toBeLessThanOrEqual(sizes.window);
      });
    }

    test('manifest: id, start_url and scope are /<slug>/, icons are served', async ({ page, baseURL }) => {
      await open(page, baseURL, slug);
      const href = await page.locator('link[rel="manifest"]').getAttribute('href');
      expect(href).toMatch(new RegExp(`^/${slug}/`));
      const manifest = await (await page.request.get(href)).json();
      expect(manifest.id).toBe(`/${slug}/`);
      expect(manifest.start_url).toBe(`/${slug}/`);
      expect(manifest.scope).toBe(`/${slug}/`);

      const has = (size, purpose) => manifest.icons.some(icon => icon.sizes === size && (icon.purpose ?? 'any') === purpose);
      expect(has('192x192', 'any'), 'icon 192').toBe(true);
      expect(has('512x512', 'any'), 'icon 512').toBe(true);
      expect(has('512x512', 'maskable'), 'maskable icon').toBe(true);
      for (const icon of manifest.icons) {
        expect(icon.src).toMatch(new RegExp(`^/${slug}/`));
        const response = await page.request.get(icon.src);
        expect(response.status(), icon.src).toBe(200);
        expect(response.headers()['content-type'], icon.src).toContain('image/png');
      }

      // Absolute URLs of the page stay under /<slug>/ (the link back to the home page is a plain <a>, not checked here).
      const urls = await page.$$eval('link[href], script[src], img[src]', nodes => nodes.map(node => node.getAttribute('href') ?? node.getAttribute('src')));
      for (const url of urls.filter(url => url.startsWith('/'))) expect(url).toMatch(new RegExp(`^/${slug}/`));
    });

    test('a single service worker, with scope /<slug>/', async ({ page, baseURL }) => {
      await open(page, baseURL, slug);
      await swReady(page);
      const scopes = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map(registration => registration.scope));
      expect(scopes).toEqual([new URL(`/${slug}/`, page.url()).href]);
    });

    test('storage names are prefixed with the slug', async ({ page, baseURL }) => {
      await open(page, baseURL, slug);
      await swReady(page);
      const names = await page.evaluate(async () => ({
        localStorage: Object.keys(localStorage),
        sessionStorage: Object.keys(sessionStorage),
        caches: await caches.keys(),
        indexedDB: (await indexedDB.databases()).map(database => database.name),
      }));
      for (const key of [...names.localStorage, ...names.sessionStorage]) expect(key, 'storage key').toMatch(new RegExp(`^${slug}:`));
      for (const name of names.caches) expect(name, 'cache name').toMatch(new RegExp(`^${slug}:`));
      for (const name of names.indexedDB) expect(name, 'IndexedDB name').toMatch(new RegExp(`^${slug}:`));
      expect(names.caches.length, 'the service worker caches the app shell').toBeGreaterThan(0);
    });

    // clear() wipes the data of every app: they all share one origin.
    test('never clears the whole storage', () => {
      const dir = new URL(slug === 'modele-essai' ? '../modele/' : `../public/${slug}/`, import.meta.url);
      for (const file of readdirSync(dir, { recursive: true }).filter(file => /\.(html|m?js)$/.test(file))) {
        expect(readFileSync(new URL(file, dir), 'utf8'), file).not.toMatch(/(local|session)Storage\s*\.\s*clear\s*\(/);
      }
    });

    test('the service worker leaves the caches and keys of other apps alone', async ({ page, baseURL }) => {
      // Seed from a page of the same origin that has no service worker.
      await page.goto('/apps.json');
      // The second one belongs to an app whose slug starts with this one.
      const foreign = ['foreign:files', `${slug}-2:files`];
      await page.evaluate(async names => {
        localStorage.setItem('foreign:key', 'kept');
        for (const name of names) await (await caches.open(name)).put('/foreign/', new Response('kept'));
      }, foreign);
      await open(page, baseURL, slug);
      await swReady(page);
      await page.reload();
      const state = await page.evaluate(async names => ({
        key: localStorage.getItem('foreign:key'),
        bodies: await Promise.all(names.map(async name => (await (await caches.open(name)).match('/foreign/'))?.text())),
      }), foreign);
      expect(state.key).toBe('kept');
      expect(state.bodies).toEqual(['kept', 'kept']);
    });

    test('reloads offline', async ({ page, baseURL, context }) => {
      await open(page, baseURL, slug);
      await swReady(page);
      await page.waitForFunction(() => navigator.serviceWorker.controller);
      await context.setOffline(true);
      const response = await page.reload();
      expect(response.fromServiceWorker()).toBe(true);
      await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
      expect((await page.locator('body').innerText()).trim()).not.toBe('');
    });
  });
}
