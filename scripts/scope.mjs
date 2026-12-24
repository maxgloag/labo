// Runs on pull requests, on the merge commit made by GitHub (HEAD = merge, HEAD^1 = main).
// Exit 1: the change is not a plain change to a single app, so the pull request must not go through alone.
// Exit 0: either an app-only change, or a change to an owned file, where GitHub waits for the code owner.
//
// Keep this in line with .github/CODEOWNERS: every file CODEOWNERS leaves without an owner
// (public/<folder>/**, public/apps.json, tests/apps/**) is either recognised here as app file or refused.
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const SLUG = /^[a-z][a-z0-9-]*$/;
export const OWNED_MESSAGE = 'owned files changed: GitHub waits for the code owner';

// Which app a file belongs to: a slug, or null for an owned file, or false for an open place that is not an app file.
function appOf(path) {
  if (path.startsWith('"')) return false; // git quotes odd names: do not guess where they are
  if (path === 'public/apps.json') return 'apps.json';
  const inApp = path.match(/^public\/([^/]+)\/./);
  if (inApp) return SLUG.test(inApp[1]) ? inApp[1] : false;
  if (path.startsWith('tests/apps/')) {
    const spec = path.match(/^tests\/apps\/([^/]+)\.spec\.js$/);
    return spec && SLUG.test(spec[1]) ? spec[1] : false;
  }
  return null;
}

const bySlug = apps => new Map(apps.map(app => [app.slug, JSON.stringify(app)]));

// changes: [{ status, path, mode }], mode being the git mode after the change. apps: { before, after }, the entries of public/apps.json on each side (null when absent).
export function decide(changes, apps = { before: null, after: null }) {
  if (changes.some(({ path }) => appOf(path) === null)) return { code: 0, message: OWNED_MESSAGE };

  const slugs = new Set();
  const problems = [];
  for (const { status, path, mode } of changes) {
    const app = appOf(path);
    // A symbolic link would publish whatever it points to on the build machine.
    if (status !== 'D' && mode !== '100644') problems.push(`not a plain file (mode ${mode}): ${path}`);
    if (app === false) problems.push(`not an app file: ${path}`);
    else if (app === 'apps.json') {
      if (status === 'D') problems.push('public/apps.json deleted');
    } else {
      slugs.add(app);
      if (status === 'D' && path === `public/${app}/index.html`) problems.push(`app deleted: ${app}`);
      if (status === 'D' && path === `tests/apps/${app}.spec.js`) problems.push(`app test deleted: ${app}`);
    }
  }

  if (changes.some(({ path }) => path === 'public/apps.json')) {
    const before = bySlug(apps.before ?? []);
    const after = bySlug(apps.after ?? []);
    for (const slug of before.keys()) if (!after.has(slug)) problems.push(`apps.json lost the entry: ${slug}`);
    for (const [slug, entry] of after) if (before.get(slug) !== entry) slugs.add(slug);
  }

  if (slugs.size > 1) problems.push(`more than one app touched: ${[...slugs].sort().join(', ')}`);
  if (problems.length) return { code: 1, message: problems.join('\n') };
  return { code: 0, message: `scope ok: ${[...slugs].join(', ') || 'no app'}` };
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' });
}

function readApps(ref) {
  let text;
  try {
    text = git('show', `${ref}:public/apps.json`);
  } catch {
    return null;
  }
  const apps = JSON.parse(text);
  if (!Array.isArray(apps)) throw new Error('public/apps.json must be a list');
  return apps;
}

function main() {
  const changes = git('-c', 'core.quotePath=false', 'diff', '--raw', '--no-renames', 'HEAD^1', 'HEAD')
    .split('\n')
    .filter(Boolean)
    .map(line => {
      // ":<old mode> <new mode> <old sha> <new sha> <status>\t<path>"
      const [info, path] = line.split('\t');
      const [, mode, , , status] = info.split(' ');
      return { status: status[0], path, mode };
    });
  let apps;
  try {
    apps = { before: readApps('HEAD^1'), after: readApps('HEAD') };
  } catch (error) {
    console.error(`public/apps.json is not valid: ${error.message}`);
    return 1;
  }
  const { code, message } = decide(changes, apps);
  (code ? console.error : console.log)(message);
  return code;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) process.exitCode = main();
