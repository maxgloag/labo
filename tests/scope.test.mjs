import test from 'node:test';
import assert from 'node:assert/strict';
import { decide, OWNED_MESSAGE } from '../scripts/scope.mjs';

const change = (status, path, mode = '100644') => ({ status, path, mode });
const entry = slug => ({ slug, name: slug, description: slug });
const apps = (before, after) => ({ before: before.map(entry), after: after.map(entry) });

test('one app: its files, its test and its apps.json entry', () => {
  const result = decide(
    [change('A', 'public/clock/index.html'), change('A', 'public/clock/sw.js'), change('A', 'tests/apps/clock.spec.js'), change('M', 'public/apps.json')],
    apps(['dice'], ['dice', 'clock']),
  );
  assert.equal(result.code, 0);
  assert.match(result.message, /clock/);
});

test('one app, editing an existing file', () => {
  assert.equal(decide([change('M', 'public/clock/index.html')]).code, 0);
});

test('two apps', () => {
  const result = decide([change('M', 'public/clock/index.html'), change('M', 'public/dice/index.html')]);
  assert.equal(result.code, 1);
  assert.match(result.message, /more than one app/);
});

test('two apps, one through its test only', () => {
  assert.equal(decide([change('M', 'public/clock/index.html'), change('M', 'tests/apps/dice.spec.js')]).code, 1);
});

test('apps.json that edits the entry of another app', () => {
  const result = decide([change('M', 'public/clock/index.html'), change('M', 'public/apps.json')], {
    before: [entry('clock'), entry('dice')],
    after: [entry('clock'), { ...entry('dice'), name: 'changed' }],
  });
  assert.equal(result.code, 1);
});

test('app deleted', () => {
  const result = decide([change('D', 'public/clock/index.html'), change('D', 'public/clock/sw.js')]);
  assert.equal(result.code, 1);
  assert.match(result.message, /app deleted/);
});

test('a file removed inside an app is fine', () => {
  assert.equal(decide([change('D', 'public/clock/old.png')]).code, 0);
});

test('the test of an app deleted', () => {
  assert.match(decide([change('D', 'tests/apps/clock.spec.js')]).message, /app test deleted/);
});

test('a symbolic link or an executable is refused', () => {
  for (const mode of ['120000', '100755', '160000']) assert.equal(decide([change('A', 'public/clock/x', mode)]).code, 1, mode);
});

test('apps.json that loses an entry', () => {
  const result = decide([change('M', 'public/apps.json')], apps(['clock', 'dice'], ['clock']));
  assert.equal(result.code, 1);
  assert.match(result.message, /lost the entry: dice/);
});

test('apps.json deleted', () => {
  assert.equal(decide([change('D', 'public/apps.json')], apps(['clock'], [])).code, 1);
});

test('apps.json alone, adding an entry', () => {
  assert.equal(decide([change('M', 'public/apps.json')], apps([], ['clock'])).code, 0);
});

test('a file under .github waits for the code owner', () => {
  const result = decide([change('A', '.github/workflows/evil.yml'), change('M', 'public/clock/index.html')]);
  assert.deepEqual(result, { code: 0, message: OWNED_MESSAGE });
});

test('public/_headers waits for the code owner', () => {
  assert.equal(decide([change('M', 'public/_headers')]).message, OWNED_MESSAGE);
});

test('public/index.html waits for the code owner', () => {
  assert.equal(decide([change('M', 'public/index.html')]).message, OWNED_MESSAGE);
});

test('other owned places: scripts, tests, modele, package files', () => {
  for (const path of ['scripts/scope.mjs', 'tests/base.spec.js', 'tests/server.mjs', 'modele/sw.js', 'package.json', '.github/CODEOWNERS', 'wrangler.jsonc']) {
    assert.equal(decide([change('M', path)]).message, OWNED_MESSAGE, path);
  }
});

test('an invalid slug is refused, not waved through', () => {
  for (const path of ['public/.well-known/x', 'public/Clock/index.html', 'public/1app/index.html', 'public/a_b/index.html', 'public/apps.json/x']) {
    assert.equal(decide([change('A', path)]).code, 1, path);
  }
});

test('tests/apps accepts only <slug>.spec.js', () => {
  for (const path of ['tests/apps/helper.js', 'tests/apps/sub/clock.spec.js', 'tests/apps/Clock.spec.js', 'tests/apps/.spec.js', 'tests/apps/clock.spec.js.bak']) {
    assert.equal(decide([change('A', path)]).code, 1, path);
  }
});

test('a quoted path (odd file name) is refused, not guessed', () => {
  assert.equal(decide([change('A', '"public/clock/a\\"b.txt"')]).code, 1);
});

test('a refused file with an owned file: the owner decides', () => {
  assert.equal(decide([change('A', 'public/.well-known/x'), change('M', 'CLAUDE.md')]).message, OWNED_MESSAGE);
});
