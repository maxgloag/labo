// Usage: npm run new -- <slug> "<Name>" "<Description>"
// Copies modele/ to public/<slug>/, the model test to tests/apps/<slug>.spec.js and adds the app to public/apps.json.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const modele = join(root, 'modele');
const TEXT_FILES = new Set(['.html', '.webmanifest', '.js', '.svg']);

export const SLUG = /^[a-z][a-z0-9-]*$/;

const escapeHtml = text => text.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const escapeJson = text => JSON.stringify(text).slice(1, -1);

// Replace the __SLUG__, __NAME__ and __DESCRIPTION__ tokens in one pass, escaped for the target format.
// Name and description are only meant for HTML, SVG and the manifest, never for JS.
export function render(text, ext, { slug, name, description }) {
  const escape = ext === '.webmanifest' ? escapeJson : escapeHtml;
  const values = { SLUG: slug, NAME: escape(name), DESCRIPTION: escape(description) };
  return text.replace(/__(SLUG|NAME|DESCRIPTION)__/g, (_, key) => values[key]);
}

// Copy the model into dir, without its test.
export function instantiate(values, dir) {
  mkdirSync(dir, { recursive: true });
  for (const file of readdirSync(modele)) {
    if (file === 'app.spec.js') continue;
    const ext = extname(file);
    if (TEXT_FILES.has(ext)) writeFileSync(join(dir, file), render(readFileSync(join(modele, file), 'utf8'), ext, values));
    else cpSync(join(modele, file), join(dir, file));
  }
}

function main([slug, name, description]) {
  if (!slug || !name || !description) throw new Error('usage: npm run new -- <slug> "<Name>" "<Description>"');
  if (!SLUG.test(slug)) throw new Error(`invalid slug "${slug}": use ${SLUG}`);
  const dir = join(root, 'public', slug);
  const spec = join(root, 'tests', 'apps', `${slug}.spec.js`);
  if (existsSync(dir) || existsSync(spec)) throw new Error(`app "${slug}" already exists`);
  const appsFile = join(root, 'public', 'apps.json');
  const apps = JSON.parse(readFileSync(appsFile, 'utf8'));
  if (apps.some(app => app.slug === slug)) throw new Error(`app "${slug}" is already in apps.json`);

  const values = { slug, name, description };
  instantiate(values, dir);
  mkdirSync(join(root, 'tests', 'apps'), { recursive: true });
  writeFileSync(spec, render(readFileSync(join(modele, 'app.spec.js'), 'utf8'), '.js', values));
  writeFileSync(appsFile, JSON.stringify([...apps, values], null, 2) + '\n');
  console.log(`Created public/${slug}/ and tests/apps/${slug}.spec.js. Next: npm run icons -- ${slug}, then edit public/${slug}/index.html.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
