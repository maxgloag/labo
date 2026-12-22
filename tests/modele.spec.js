// Runs the test of the model (modele/app.spec.js) against the model served as "modele-essai".
// The test is instantiated into .tmp/ (ignored by git) with its slug replaced, then loaded here.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const source = readFileSync(new URL('../modele/app.spec.js', import.meta.url), 'utf8').replaceAll('__SLUG__', 'modele-essai');
mkdirSync(new URL('../.tmp/', import.meta.url), { recursive: true });
const file = new URL('../.tmp/modele-essai.spec.js', import.meta.url);
// Write then rename: several workers load this file at the same time.
const temp = new URL(`../.tmp/modele-essai.${process.pid}.js`, import.meta.url);
writeFileSync(temp, source);
renameSync(temp, file);

await import(pathToFileURL(file.pathname).href);
