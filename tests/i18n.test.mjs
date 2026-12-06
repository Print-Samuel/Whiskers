import assert from 'node:assert/strict';
import fs from 'node:fs';
import { T, trR } from '../docs/js/i18n.js';
const en = Object.keys(T.en).sort(), es = Object.keys(T.es).sort();
assert.deepEqual(en, es, 'same keys in both languages: ' + en.filter(k => !es.includes(k)).concat(es.filter(k => !en.includes(k))));
for (const k of en) assert.ok(T.es[k] && T.en[k], 'empty ' + k);
// every data-i key used in the HTML and every t('key') used in the JS exists
const used = new Set([...fs.readFileSync('docs/index.html', 'utf8').matchAll(/data-i="(\w+)"/g)].map(m => m[1]));
for (const f of ['app.js']) for (const m of fs.readFileSync('docs/js/' + f, 'utf8').matchAll(/\bt\('(\w+)'\)/g)) used.add(m[1]);
for (const k of used) assert.ok(k in T.en, 'missing key ' + k);
// every English string the R core can emit has a Spanish translation
const R = fs.readFileSync('R/stats.R', 'utf8');
const strings = [...(R + fs.readFileSync('R/more.R','utf8')).matchAll(/(?:name = |post <- |notes, |stop\()"([^"]+)"/g)].map(m => m[1]);
assert.ok(strings.length >= 12, 'found ' + strings.length);
for (const s of strings.filter(x => !x.endsWith('too few in: ') && x !== 'Games-Howell')) assert.notEqual(trR(s, 'es'), s, 'untranslated R string: ' + s);
assert.equal(trR("3 value(s) in 'v' are not numbers and were left out.", 'es'), '3 valor(es) no son números y se dejaron fuera.');
assert.equal(trR('Every group needs at least 2 observations (too few in: a, b).', 'es').startsWith('Cada grupo'), true);
assert.equal(trR('x', 'en'), 'x');
console.log('PASS i18n: keys match, ' + used.size + ' keys used, ' + strings.length + ' R strings translated');
