// Whiskers - turning whatever the user loads (xlsx sheet, csv, text pasted from Excel) into a clean data set.
// Pure functions, no DOM: they run in the page and in Node tests.

export function parseDelimited(text) {
  text = String(text).replace(/^﻿/, '');
  const lines = text.split(/\r\n|\n|\r/).filter(l => l.trim() !== '').slice(0, 12);
  const count = (l, d) => { let n = 0, q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === d && !q) n++; } return n; };
  let delim = '\t', best = -1;
  for (const d of ['\t', ';', ',']) {
    const c = lines.map(l => count(l, d)); const ok = c.length > 0 && c.every(x => x === c[0]) && c[0] > 0;
    const score = ok ? c[0] + 1000 : Math.min(...c.length ? c : [0]);
    if (score > best) { best = score; delim = d; }
  }
  const rows = []; let row = [], cell = '', q = false;
  const push = () => { row.push(cell); cell = ''; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"' && cell === '') q = true;
    else if (ch === delim) push();
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; push(); rows.push(row); row = []; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { push(); rows.push(row); }
  return rows.filter(r => r.some(c => String(c).trim() !== ''));
}

// number | null (empty) | NaN (text that is not a number). Accepts decimal commas and 1.234,5 style.
export function toNumber(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (typeof v === 'boolean') return NaN;
  if (v instanceof Date) return NaN;
  let s = String(v).replace(/[  ]/g, ' ').trim();
  if (s === '') return null;
  if (/^[+-]?\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^[+-]?\d+,\d+([eE][+-]?\d+)?$/.test(s)) s = s.replace(',', '.');
  else if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s)) return NaN;
  const x = Number(s); return Number.isFinite(x) ? x : NaN;
}

export function cellText(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(12)));
  return String(v).trim();
}

export function guessHeaderRow(rows) {
  const filled = r => r.filter(c => cellText(c) !== '').length;
  for (let i = 0; i < Math.min(rows.length, 30); i++) if (filled(rows[i]) >= 2) return i;
  for (let i = 0; i < rows.length; i++) if (filled(rows[i]) >= 1) return i;
  return 0;
}

// A column that numbers the replicates (Plant, ID, Sample 1,2,3...) is not a measurement.
const ID_NAME = /^(id|plant|planta|plants|plantas|n|no|nº|n°|num|numero|número|number|rep|replicate|replica|réplica|sample|muestra|index|indice|índice|fila|row|ind|individual|pot|maceta|tray|bandeja)[\s_.\-]*(id|n|no|num|nº)?\d*$/i;
export function looksLikeId(name, values, kind) {
  if (kind !== 'number') return false;
  if (ID_NAME.test(String(name).trim())) return true;
  const v = values.filter(x => x !== null && !Number.isNaN(x)).slice(0, 6);
  return v.length >= 5 && v.every((x, i) => x === i + 1);
}
export function analyzeTable(rows, headerRow = guessHeaderRow(rows)) {
  const width = Math.max(0, ...rows.slice(headerRow).map(r => r.length));
  const head = rows[headerRow] || [], seen = {};
  const names = Array.from({ length: width }, (_, j) => {
    let n = cellText(head[j]) || `Column ${j + 1}`; if (seen[n]) n = `${n} (${++seen[n]})`; else seen[n] = 1; return n;
  });
  const body = rows.slice(headerRow + 1).map(r => Array.from({ length: width }, (_, j) => r[j] ?? null));
  const cols = names.map((name, j) => {
    let nNum = 0, nText = 0, nEmpty = 0; const bad = [];
    for (const r of body) {
      const v = r[j], x = toNumber(v);
      if (x === null) nEmpty++; else if (Number.isNaN(x)) { nText++; if (bad.length < 3) bad.push(cellText(v)); } else nNum++;
    }
    const filled = nNum + nText; let kind = 'empty';
    if (filled > 0) kind = nNum / filled >= 0.8 ? 'number' : (nNum === 0 ? 'text' : (nText / filled >= 0.8 ? 'text' : 'mixed'));
    const uniq = new Set(body.map(r => r[j]).filter(v => toNumber(v) !== null).map(v => v instanceof Date ? +v : cellText(v))).size, date = filled > 0 && body.filter(r => r[j] instanceof Date).length >= 0.8 * filled;
    return { index: j, name, kind, nNum, nText, nEmpty, bad, uniq, date, id: looksLikeId(name, body.map(r => toNumber(r[j])), kind) };
  });
  return { headerRow, names, cols, body, nRows: body.length };
}

export function suggestLayout(info) {
  const isNum = c => c.kind === 'number' || c.kind === 'mixed', n = info.nRows;
  const num = info.cols.filter(c => isNum(c) && !c.id).concat(info.cols.filter(c => isNum(c) && c.id));
  // a text column that repeats (WT, WT, WT, mutA...) makes the best group; dates and one-value-per-row columns do not
  const txtAll = info.cols.filter(c => c.kind === 'text' && !c.date), txt = txtAll.filter(c => c.uniq <= 0.7 * n).concat(txtAll.filter(c => c.uniq > 0.7 * n));
  if (txt.length >= 1 && num.length >= 1) return { mode: 'long', group: txt[0].index, value: num[0].index, factor2: null };
  // numbers used as group labels (dose 0, 10, 50): few repeated levels next to a column of continuous measurements
  const balanced = c => { const m = new Map(); info.body.forEach(r => { const v = toNumber(r[c.index]); if (v !== null && !Number.isNaN(v)) m.set(v, (m.get(v) || 0) + 1); }); return new Set(m.values()).size === 1; };
  const levels = info.cols.filter(c => isNum(c) && !c.id && c.uniq >= 2 && c.uniq <= 8 && c.uniq <= n / 2 && balanced(c)), meas = info.cols.filter(c => isNum(c) && !c.id && c.uniq >= 0.5 * n);
  if (levels.length >= 1 && meas.length >= 1 && levels[0].index !== meas[0].index) return { mode: 'long', group: levels[0].index, value: meas[0].index, factor2: null };
  if (num.length >= 2 && txtAll.length === 0) return { mode: 'wide', cols: info.cols.filter(c => isNum(c) && !c.id).map(c => c.index) };
  return { mode: 'none' };
}

// -> { group:[], value:[], factor2?:[], dropped:[{row, col, text, why}], n, groups:[names in order of appearance] }
export function buildDataset(info, layout) {
  const out = { group: [], value: [], row: [], dropped: [], n: 0, groups: [], blank: 0 };
  const first = info.headerRow + 2; // spreadsheet row number of the first body row (1-based)
  const note = (r, col, text, why) => { if (out.dropped.length < 50) out.dropped.push({ row: first + r, col: info.names[col], text, why }); out.droppedTotal = (out.droppedTotal || 0) + 1; };
  const addGroup = g => { if (!out.groups.includes(g)) out.groups.push(g); };
  if (layout.mode === 'batch') {
    if (layout.group == null || !layout.cols || layout.cols.length < 2) throw new Error('NEED_TWO_COLUMNS');
    if (layout.cols.includes(layout.group)) throw new Error('SAME_COLUMN');
    out.columns = layout.cols.map(j => info.names[j]); out.matrix = layout.cols.map(() => []);
    info.body.forEach((r, i) => {
      const g = cellText(r[layout.group]); if (g === '') { note(i, layout.group, '', 'no-group'); return; }
      out.group.push(g); out.row.push(first + i); addGroup(g);
      layout.cols.forEach((j, c) => { const x = toNumber(r[j]); out.matrix[c].push(x === null || Number.isNaN(x) ? NaN : x); if (x !== null && Number.isNaN(x)) note(i, j, cellText(r[j]), 'not-a-number'); });
    });
    out.n = out.group.length; out.droppedTotal = out.droppedTotal || 0; return out;
  }
  if (layout.mode === 'cat') {
    if (layout.group == null || layout.outcome == null) throw new Error('NEED_COLUMNS');
    if (layout.group === layout.outcome || layout.group === layout.count || layout.outcome === layout.count) throw new Error('SAME_COLUMN');
    out.outcome = []; out.weight = []; out.outcomes = [];
    info.body.forEach((r, i) => {
      const g = cellText(r[layout.group]), o = cellText(r[layout.outcome]); let w = 1;
      if (layout.count != null) { const x = toNumber(r[layout.count]); if (x === null) { out.blank++; return; } if (Number.isNaN(x)) { note(i, layout.count, cellText(r[layout.count]), 'not-a-number'); return; } w = x; }
      if (g === '' || o === '') { if (g === '' && o === '') out.blank++; else note(i, g === '' ? layout.group : layout.outcome, '', 'no-group'); return; }
      out.group.push(g); out.outcome.push(o); out.weight.push(w); out.row.push(first + i); addGroup(g); if (!out.outcomes.includes(o)) out.outcomes.push(o);
    });
    out.n = out.weight.reduce((a, b) => a + b, 0); out.droppedTotal = out.droppedTotal || 0; out.rows = out.group.length;
    return out;
  }
  if (layout.mode === 'wide') {
    if (!layout.cols || layout.cols.length < 2) throw new Error('NEED_TWO_COLUMNS');
    if (layout.paired) out.id = [];
    layout.cols.forEach(j => addGroup(info.names[j]));
    info.body.forEach((r, i) => layout.cols.forEach(j => {
      const x = toNumber(r[j]);
      if (x === null) { out.blank++; return; }
      if (Number.isNaN(x)) { note(i, j, cellText(r[j]), 'not-a-number'); return; }
      out.group.push(info.names[j]); out.value.push(x); out.row.push(first + i);
      if (layout.paired) out.id.push(layout.idCol != null ? cellText(r[layout.idCol]) : String(i + 1));
    }));
  } else if (layout.mode === 'long') {
    if (layout.group == null || layout.value == null) throw new Error('NEED_COLUMNS');
    if (layout.group === layout.value) throw new Error('SAME_COLUMN');
    if (layout.factor2 != null) out.factor2 = [];
    if (layout.paired) { if (layout.id == null) throw new Error('NEED_COLUMNS'); if ([layout.group, layout.value].includes(layout.id)) throw new Error('SAME_COLUMN'); out.id = []; }
    info.body.forEach((r, i) => {
      const x = toNumber(r[layout.value]), g = cellText(r[layout.group]), f = layout.factor2 != null ? cellText(r[layout.factor2]) : null;
      if (x === null) { out.blank++; return; }
      if (Number.isNaN(x)) { note(i, layout.value, cellText(r[layout.value]), 'not-a-number'); return; }
      if (g === '') { note(i, layout.group, '', 'no-group'); return; }
      if (f === '') { note(i, layout.factor2, '', 'no-group'); return; }
      if (layout.paired) { const sid = cellText(r[layout.id]); if (sid === '') { note(i, layout.id, '', 'no-group'); return; } out.id.push(sid); }
      out.group.push(g); out.value.push(x); out.row.push(first + i); if (f !== null) out.factor2.push(f); addGroup(g);
    });
  } else throw new Error('NO_LAYOUT');
  out.n = out.value.length; out.droppedTotal = out.droppedTotal || 0;
  return out;
}
