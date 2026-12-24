// Usage: npm run icons -- <slug>   (use "modele" for the model itself)
// Renders icon.svg to the PNG icons listed in the manifest, with the Chromium of Playwright.
// One drawing serves every size: full-bleed background, glyph inside the central 60% so the maskable crop keeps it.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { SLUG } from './new-app.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const SIZES = { 'icon-192.png': 192, 'icon-512.png': 512, 'icon-maskable-512.png': 512, 'apple-touch-icon.png': 180 };

const slug = process.argv[2];
if (slug !== 'modele' && !SLUG.test(slug ?? '')) {
  console.error('usage: npm run icons -- <slug>');
  process.exit(1);
}
const dir = slug === 'modele' ? join(root, 'modele') : join(root, 'public', slug);
const svgFile = join(dir, 'icon.svg');
if (!existsSync(svgFile)) {
  console.error(`${svgFile} not found`);
  process.exit(1);
}

const svg = readFileSync(svgFile).toString('base64');
const browser = await chromium.launch();
try {
  for (const [file, size] of Object.entries(SIZES)) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<body style="margin:0"><img src="data:image/svg+xml;base64,${svg}" width="${size}" height="${size}" style="display:block">`);
    writeFileSync(join(dir, file), await page.screenshot());
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(`Icons written in ${dir}`);
