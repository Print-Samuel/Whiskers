// Data preparation done before R sees the numbers: transformations and the 1.5 x IQR outlier rule.
// The formulas are the same ones R/more.R uses (wh_transform, outlier_flags), and a test checks that both agree.
export const TRANS = ['none', 'log10', 'ln', 'log10p1', 'sqrt', 'asin'];
export const TFUN = { none: x => x, log10: x => Math.log10(x), ln: x => Math.log(x), log10p1: x => Math.log10(x + 1), sqrt: x => Math.sqrt(x), asin: x => Math.asin(Math.sqrt(x)) };
export const TLABEL = { log10: 'log10(%)', ln: 'ln(%)', log10p1: 'log10(% + 1)', sqrt: 'sqrt(%)', asin: 'arcsin(sqrt(%))' };
export function tLabel(kind, name) { return TLABEL[kind] ? TLABEL[kind].replace('%', name) : name; }
export function fivenum(a) {
  const x = [...a].sort((p, q) => p - q), n = x.length, n4 = Math.floor((n + 3) / 2) / 2, d = [1, n4, (n + 1) / 2, n + 1 - n4, n];
  return d.map(i => 0.5 * (x[Math.floor(i) - 1] + x[Math.ceil(i) - 1]));
}
export function outlierFlags(values, groups) {
  const by = new Map(); values.forEach((v, i) => { if (!by.has(groups[i])) by.set(groups[i], []); by.get(groups[i]).push(i); });
  const out = new Array(values.length).fill(false);
  for (const idx of by.values()) {
    const f = fivenum(idx.map(i => values[i])), iqr = f[3] - f[1], lo = f[1] - 1.5 * iqr, hi = f[3] + 1.5 * iqr;
    idx.forEach(i => { out[i] = values[i] < lo || values[i] > hi; });
  }
  return out;
}
const sub = (ds, keep) => { const o = { ...ds }; for (const k of ['group', 'value', 'row', 'factor2', 'id', 'weight']) if (ds[k]) o[k] = ds[k].filter((_, i) => keep[i]); o.n = o.value.length; o.groups = [...new Set(o.group)]; return o; };
// -> { ds, bad: [{row, value}] values that could not be transformed, outliers: [{row, group, value}], excluded: bool }
export function prepare(ds, { trans = 'none', dropOut = false } = {}) {
  if (!ds || ds.error || !ds.value) return { ds, bad: [], outliers: [], excluded: false };
  let cur = ds, bad = [];
  if (trans !== 'none') {
    const f = TFUN[trans], v = ds.value.map(f), ok = v.map(Number.isFinite);
    bad = ds.value.map((x, i) => ok[i] ? null : { row: ds.row[i], value: x }).filter(Boolean);
    cur = { ...sub(ds, ok), value: v.filter((_, i) => ok[i]) };
    cur.n = cur.value.length;
  }
  const key = cur.factor2 ? cur.group.map((g, i) => g + ' | ' + cur.factor2[i]) : cur.group;
  const flags = outlierFlags(cur.value, key), outliers = cur.value.map((x, i) => flags[i] ? { row: cur.row[i], group: key[i], value: x } : null).filter(Boolean);
  if (dropOut && outliers.length) cur = sub(cur, flags.map(f => !f));
  cur.trans = trans;
  return { ds: cur, bad, outliers, excluded: !!(dropOut && outliers.length) };
}
