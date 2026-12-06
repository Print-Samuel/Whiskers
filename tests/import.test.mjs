import assert from 'assert';
import fs from 'fs';
import readXlsxFile from 'read-excel-file/node';
import { looksLikeId, parseDelimited, toNumber, guessHeaderRow, analyzeTable, suggestLayout, buildDataset } from '../docs/js/import.js';
let pass = 0; const t = (name, fn) => { try { fn(); pass++; console.log('PASS', name); } catch (e) { console.log('FAIL', name, '->', e.message); process.exitCode = 1; } };
const ta = async (name, fn) => { try { await fn(); pass++; console.log('PASS', name); } catch (e) { console.log('FAIL', name, '->', e.message); process.exitCode = 1; } };

t('toNumber: decimal point, comma, thousands, scientific, spaces', () => {
  assert.strictEqual(toNumber('1.5'), 1.5); assert.strictEqual(toNumber('1,5'), 1.5); assert.strictEqual(toNumber(' 2,50 '), 2.5);
  assert.strictEqual(toNumber('1.234,5'), 1234.5); assert.strictEqual(toNumber('1e3'), 1000); assert.strictEqual(toNumber('-0,25'), -0.25); assert.strictEqual(toNumber(7), 7);
});
t('toNumber: empty -> null; text, NaN, Infinity, booleans -> NaN', () => {
  assert.strictEqual(toNumber(''), null); assert.strictEqual(toNumber(null), null); assert.strictEqual(toNumber('   '), null);
  for (const v of ['n/d', 'abc', '12%', '1,2,3', '--', NaN, Infinity, true]) assert.ok(Number.isNaN(toNumber(v)), String(v));
});
t('parseDelimited: ; with decimal commas and quotes', () => {
  const r = parseDelimited(fs.readFileSync('tests/fixtures/es.csv', 'utf8'));
  assert.deepStrictEqual(r[0], ['Grupo', 'Valor']); assert.deepStrictEqual(r[1], ['Control', '1,5']); assert.strictEqual(r.length, 7);
});
t('parseDelimited: tab (pasted from Excel), trailing empty cell kept', () => {
  const r = parseDelimited(fs.readFileSync('tests/fixtures/paste.tsv', 'utf8'));
  assert.deepStrictEqual(r[0], ['A', 'B', 'C']); assert.deepStrictEqual(r[3], ['1.1', '2.1', '']);
});
t('parseDelimited: comma-separated, quoted comma, escaped quote, CRLF, BOM', () => {
  const r = parseDelimited('﻿a,b\r\n"x, y",2\r\n"say ""hi""",3\r\n');
  assert.deepStrictEqual(r, [['a', 'b'], ['x, y', '2'], ['say "hi"', '3']]);
});
t('csv with decimal commas builds a long data set', () => {
  const info = analyzeTable(parseDelimited(fs.readFileSync('tests/fixtures/es.csv', 'utf8'))); const lay = suggestLayout(info);
  assert.strictEqual(lay.mode, 'long'); const d = buildDataset(info, lay);
  assert.strictEqual(d.n, 6); assert.deepStrictEqual(d.value, [1.5, 1.7, 1.6, 2.4, 2.6, 2.5]); assert.deepStrictEqual(d.groups, ['Control', 'Trat']);
});
t('pasted tsv (wide) -> three groups, blank cell skipped', () => {
  const info = analyzeTable(parseDelimited(fs.readFileSync('tests/fixtures/paste.tsv', 'utf8'))); const lay = suggestLayout(info);
  assert.strictEqual(lay.mode, 'wide'); const d = buildDataset(info, lay);
  assert.strictEqual(d.n, 8); assert.strictEqual(d.droppedTotal, 0); assert.deepStrictEqual(d.groups, ['A', 'B', 'C']);
});
await ta('xlsx wide: title rows skipped, header found, "n/d" reported with its cell, blanks ignored, sheets listed', async () => {
  const sheets = await readXlsxFile('tests/fixtures/wide.xlsx'); assert.deepStrictEqual(sheets.map(s => s.sheet), ['Datos', 'Notas']);
  const rows = sheets[0].data; assert.strictEqual(guessHeaderRow(rows), 2);
  const info = analyzeTable(rows); assert.deepStrictEqual(info.names, ['WT', 'mutA', 'mutB']);
  const lay = suggestLayout(info); assert.strictEqual(lay.mode, 'wide'); const d = buildDataset(info, lay);
  assert.strictEqual(d.n, 8 + 7 + 7); assert.strictEqual(d.droppedTotal, 1);
  assert.deepStrictEqual(d.dropped[0], { row: 6, col: 'mutA', text: 'n/d', why: 'not-a-number' });
});
await ta('xlsx long: group + value, second factor, numbers stored as text with comma are read', async () => {
  const info = analyzeTable((await readXlsxFile('tests/fixtures/long.xlsx'))[0].data);
  assert.deepStrictEqual(info.names, ['Genotipo', 'Tratamiento', 'Altura (cm)', 'Peso']);
  assert.deepStrictEqual(info.cols.map(c => c.kind), ['text', 'text', 'number', 'number']);
  const d = buildDataset(info, { mode: 'long', group: 0, value: 3, factor2: 1 });
  assert.strictEqual(d.n, 20); assert.strictEqual(d.factor2.length, 20); assert.ok(d.value.every(Number.isFinite)); assert.deepStrictEqual(d.groups, ['Col-0', 'mut1']);
});
t('errors: same column, no layout, one wide column', () => {
  const info = analyzeTable(parseDelimited('a;b\n1;2\n3;4\n'));
  assert.throws(() => buildDataset(info, { mode: 'long', group: 0, value: 0 }), /SAME_COLUMN/);
  assert.throws(() => buildDataset(info, { mode: 'none' }), /NO_LAYOUT/);
  assert.throws(() => buildDataset(info, { mode: 'wide', cols: [0] }), /NEED_TWO_COLUMNS/);
});
t('odd tables do not crash: empty, one cell, ragged rows, duplicate headers, all text', () => {
  assert.doesNotThrow(() => analyzeTable([])); assert.doesNotThrow(() => analyzeTable([['x']]));
  const info = analyzeTable([['a', 'a', ''], [1, 2], [3, 4, 5, 6]]); assert.deepStrictEqual(info.names, ['a', 'a (2)', 'Column 3', 'Column 4']);
  assert.strictEqual(suggestLayout(analyzeTable([['x', 'y'], ['p', 'q']])).mode, 'none');
});
t('numeric group labels (doses) become text labels', () => {
  const info = analyzeTable([['dose', 'len'], [0.5, 4.2], [0.5, 4.8], [1, 6.1], [1, 6.4]]);
  const d = buildDataset(info, { mode: 'long', group: 0, value: 1 }); assert.deepStrictEqual(d.groups, ['0.5', '1']);
});

// --- ID-like columns are never the default value column
t('replicate-number columns are detected and skipped by suggestLayout', () => {
  const rows = [['Genotipo', 'Plant', 'Flores', 'Hojas']];
  for (const g of ['Col', 'mut']) for (let i = 1; i <= 8; i++) rows.push([g, i, 40 + i * (g === 'Col' ? 1 : 3), 9 + (i % 3)]);
  const info = analyzeTable(rows, 0);
  assert.equal(info.cols[1].id, true); assert.equal(info.cols[2].id, false); assert.equal(info.cols[3].id, false);
  const L = suggestLayout(info); assert.equal(L.mode, 'long'); assert.equal(L.group, 0); assert.equal(L.value, 2);
  assert.equal(looksLikeId('Altura', [1, 2, 3, 4, 5, 6], 'number'), true, 'sequence 1..n');
  assert.equal(looksLikeId('Caulinar_leaves', [4, 3, 4, 4, 3, 3], 'number'), false);
  assert.equal(looksLikeId('Plant', [4, 3, 4], 'number'), true, 'name');
  assert.equal(looksLikeId('Genotipo', ['a'], 'text'), false);
});
console.log(`\n${pass} passed`);
