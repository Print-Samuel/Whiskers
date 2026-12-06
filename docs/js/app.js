import { T, trR } from './i18n.js';
import { parseDelimited, analyzeTable, guessHeaderRow, suggestLayout, buildDataset } from './import.js';
import * as engine from './engine.js';
import * as rc from './rcode.js';
import { explain } from './explain.js';
import { initFx, popResults } from './fx.js';
import { drawChart, CHARTS } from './charts.js';
import { validate } from './checks.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let lang = (localStorage.getItem('wh_lang') || (navigator.language || 'en').slice(0, 2)) === 'es' ? 'es' : 'en';
try { lang = localStorage.getItem('wh_lang') || lang; } catch {}
const t = k => T[lang][k] ?? k;
const dec = x => lang === 'es' ? String(x).replace('.', ',') : String(x);
const S = { chart: 'box', points: true, error: 'sem', checks: [], sheets: [], si: 0, example: false, header: 0, layout: null, info: null, file: null, alpha: 0.05, test: 'auto', ylab: 'Value', last: null };
let rState = 'loading';

function applyLang() {
  document.documentElement.lang = lang; rc.setDec(lang === 'es' ? ',' : '.'); document.title = t('title'); $('metadesc').setAttribute('content', t('desc'));
  if (S.example) { S.sheets = [{ name: t('example_name'), data: exampleData() }]; S.ylab = t('example_y'); S.header = 0; S.info = analyzeTable(S.sheets[0].data, 0); S.layout = suggestLayout(S.info); }
  document.querySelectorAll('[data-i]').forEach(e => e.textContent = t(e.dataset.i));
  $('lang').textContent = t('lang'); $('paste').placeholder = t('paste_ph');
  $('copymethods').textContent = t('copy'); $('copyr').textContent = t('copy');
  setR(rState);
  if (S.info) { renderForm(); renderPreview(); }
  if (S.last && S.example) runAnalysis(); else if (S.last) renderResults();
}
function setR(state, msg) {
  rState = state; const el = $('rstatus');
  el.className = 'rstatus ' + (state === 'ready' ? 'ok' : state === 'error' ? 'bad' : '');
  $('rtext').textContent = state === 'ready' ? t('ready_r') : state === 'error' ? t('r_fail') + (msg || '') : t('loading_r');
}
function bootR() {
  let p = 5; const iv = setInterval(() => { p = Math.min(90, p + 3); $('rbar').style.width = p + '%'; }, 250);
  engine.start().then(() => { clearInterval(iv); setR('ready'); }).catch(e => { clearInterval(iv); setR('error', String(e && e.message || e)); });
}

// ---------- loading ----------
function showErr(msg) { const e = $('err'); e.hidden = !msg; e.textContent = msg || ''; }
function setSheets(sheets, file) {
  if (file !== undefined) S.example = false;
  S.sheets = sheets.filter(s => s.data && s.data.length); S.file = file; S.si = 0;
  if (!S.sheets.length) throw new Error('empty');
  chooseSheet(0);
}
function chooseSheet(i) {
  S.si = i; const rows = S.sheets[i].data;
  S.header = guessHeaderRow(rows); reanalyze(true);
}
function reanalyze(resetLayout) {
  S.info = analyzeTable(S.sheets[S.si].data, S.header);
  if (resetLayout || !S.layout) S.layout = suggestLayout(S.info);
  if (!S.example) S.ylab = (S.layout.mode === 'long' && S.info.names[S.layout.value]) || t('y_default');
  $('config').hidden = false; $('results').hidden = true; S.last = null;
  renderForm(); renderPreview();
}
async function loadFile(f) {
  showErr('');
  try {
    if (/\.xlsx$/i.test(f.name)) {
      const out = await window.readXlsxFile(f);
      setSheets(out.map(o => ({ name: o.sheet, data: o.data })), f.name);
    } else {
      const txt = await f.text();
      setSheets([{ name: f.name, data: parseDelimited(txt) }], f.name);
    }
    $('config').scrollIntoView({ behavior: 'smooth' });
  } catch (e) { showErr(t('err_load') + (e.message || e)); }
}
const exampleData = () => { const r = EXAMPLE_ROWS; return [[t('example_g'), t('example_y')], ...r]; };
const EXAMPLE_ROWS = (() => {
  const mk = (m, s, n, seed) => { let x = seed; const r = () => (x = (x * 16807) % 2147483647) / 2147483647; return Array.from({ length: n }, () => +(m + s * ((r() + r() + r() + r() - 2) * 1.73)).toFixed(1)); };
  const wt = mk(42, 4, 10, 11), a = mk(35, 4, 10, 23), b = mk(48, 5, 10, 37);
  return [...wt.map(v => ['WT', v]), ...a.map(v => ['mutA', v]), ...b.map(v => ['mutB', v])];
})();

// ---------- form ----------
function colOptions(sel, filter, withNone) {
  return (withNone ? `<option value="">${esc(t('none'))}</option>` : '') + S.info.cols.filter(filter || (() => true)).map(c => `<option value="${c.index}" ${sel === c.index ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
}
function renderForm() {
  const L = S.layout, info = S.info; let h = '';
  if (S.sheets.length > 1) h += `<label>${t('sheet')}<select id="f_sheet">${S.sheets.map((s, i) => `<option value="${i}" ${i === S.si ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>`;
  const nOpts = Math.min(30, S.sheets[S.si].data.length);
  h += `<label>${t('header_row')}<select id="f_header">${Array.from({ length: nOpts }, (_, i) => `<option value="${i}" ${i === S.header ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>`;
  h += `<label>${t('layout')}<select id="f_mode"><option value="long" ${L.mode === 'long' ? 'selected' : ''}>${t('long')}</option><option value="wide" ${L.mode === 'wide' ? 'selected' : ''}>${t('wide')}</option></select></label>`;
  if (L.mode === 'long') {
    h += `<label>${t('col_group')}<select id="f_group">${colOptions(L.group)}</select></label><label>${t('col_value')}<select id="f_value">${colOptions(L.value)}</select></label><label>${t('col_f2')}<select id="f_f2">${colOptions(L.factor2, c => true, true)}</select></label>`;
  } else {
    h += `<label class="wide">${t('cols_wide')}<span class="checklist">${info.cols.filter(c => c.kind === 'number' || c.kind === 'mixed').map(c => `<label><input type="checkbox" class="f_col" value="${c.index}" ${(L.cols || []).includes(c.index) ? 'checked' : ''}> ${esc(c.name)}</label>`).join('')}</span></label>`;
  }
  h += `<label>${t('alpha')}<select id="f_alpha">${[0.05, 0.01, 0.1].map(a => `<option ${a === S.alpha ? 'selected' : ''}>${a}</option>`).join('')}</select></label>`;
  h += `<label>${t('test')}<select id="f_test">${[['auto', 't_auto'], ['anova', 't_anova'], ['welch', 't_welch'], ['kruskal', 't_kruskal']].map(([v, k]) => `<option value="${v}" ${v === S.test ? 'selected' : ''}>${t(k)}</option>`).join('')}</select></label>`;
  h += `<label>${t('ylab')}<input type="text" id="f_ylab" value="${esc(S.ylab)}"></label>`;
  $('form').innerHTML = h; $('run').textContent = t('run');
  const on = (id, fn) => { const e = $(id); if (e) e.onchange = fn; };
  on('f_sheet', e => chooseSheet(+e.target.value));
  on('f_header', e => { S.header = +e.target.value; reanalyze(true); });
  on('f_mode', e => { S.layout = e.target.value === 'wide' ? { mode: 'wide', cols: info.cols.filter(c => c.kind === 'number').map(c => c.index) } : (({ mode, ...r }) => ({ mode: 'long', group: (info.cols.find(c => c.kind === 'text') || info.cols[0]).index, value: (info.cols.find(c => c.kind === 'number') || info.cols[1] || info.cols[0]).index, factor2: null }))(L); renderForm(); renderPreview(); });
  on('f_group', e => { L.group = +e.target.value; renderPreview(); });
  on('f_value', e => { L.value = +e.target.value; S.ylab = S.info.names[L.value]; $('f_ylab').value = S.ylab; renderPreview(); });
  on('f_f2', e => { L.factor2 = e.target.value === '' ? null : +e.target.value; renderPreview(); });
  document.querySelectorAll('.f_col').forEach(c => c.onchange = () => { L.cols = [...document.querySelectorAll('.f_col:checked')].map(x => +x.value); renderPreview(); });
  on('f_alpha', e => S.alpha = +e.target.value); on('f_test', e => S.test = e.target.value);
  $('f_ylab').oninput = e => S.ylab = e.target.value;
}
function dataset() { try { return buildDataset(S.info, S.layout); } catch (e) { return { error: e.message }; } }
function renderPreview() {
  const rows = S.sheets[S.si].data.slice(S.header, S.header + 7), nc = Math.min(8, Math.max(...rows.map(r => r.length)));
  $('preview').innerHTML = `<div class="tablewrap"><table><thead><tr>${S.info.names.slice(0, nc).map(n => `<th>${esc(n)}</th>`).join('')}</tr></thead><tbody>${S.info.body.slice(0, 6).map(r => `<tr>${Array.from({ length: nc }, (_, j) => `<td>${esc(r[j] instanceof Date ? r[j].toISOString().slice(0, 10) : r[j])}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="note">${S.info.nRows} ${t('rows')}</p>`;
  const ds = dataset(), d = $('dropped');
  if (ds.droppedTotal) {
    d.hidden = false;
    d.innerHTML = `<b>${t('dropped_h')} (${ds.droppedTotal})</b><br>${t('dropped_t')}<ul>${ds.dropped.slice(0, 8).map(x => `<li>${t('row')} ${x.row}, ${esc(x.col)}: “${esc(x.text)}”</li>`).join('')}</ul>`;
  } else d.hidden = true;
  renderChecks(ds);
}
function renderChecks(ds) {
  const list = validate(S.info, S.layout, ds, lang); S.checks = list;
  const el = $('checks'), bad = list.some(c => c.level === 'error');
  el.hidden = !list.length;
  el.innerHTML = list.map(c => `<div class="alert ${c.level === 'error' ? 'error' : c.level}" role="alert"><b>${c.level === 'error' ? '⛔' : c.level === 'warn' ? '⚠' : 'ℹ'}</b><span>${esc(c.text)}</span></div>`).join('');
  $('run').disabled = bad; $('run').title = bad ? t('run_blocked') : '';
}

// ---------- run ----------
function errText(e) { const m = String(e && e.message || e); return m.replace(/^Error in [^:]*:\s*/, ''); }
async function runAnalysis() {
  showErr(''); const ds = dataset();
  if (S.checks.some(c => c.level === 'error')) return;
  if (ds.error) return showErr(t('err_cols'));
  if (S.layout.mode === 'long' && S.layout.factor2 != null && S.layout.factor2 === S.layout.group) return showErr(t('err_same'));
  const btn = $('run'); btn.disabled = true; btn.textContent = t('running');
  try {
    const opts = { alpha: S.alpha, test: S.test, ylab: S.ylab, xlab: ds.factor2 ? t('x_two') : (S.layout.mode === 'long' ? S.info.names[S.layout.group] : t('g')) };
    const j = await engine.run(ds, opts);
    S.last = { j, ds, opts }; renderResults(); $('results').scrollIntoView({ behavior: 'smooth' });
  } catch (e) { showErr(t('err_run') + trR(errText(e), lang)); }
  btn.disabled = S.checks.some(c => c.level === 'error'); btn.textContent = t('run');
}
const arr = x => x == null ? [] : [].concat(x);
const X = x => rc.fx(x);
function pTxt(p) { return p == null ? '—' : p < 0.001 ? '< ' + dec('0.001') : dec(p.toFixed(3)); }
function tbl(cols, rows) { return `<div class="tablewrap"><table><thead><tr>${cols.map(c => `<th class="${c.n ? 'n' : ''}">${esc(c.h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(c => `<td class="${c.n ? 'n' : ''}">${esc(c.f(r))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; }
const arrOf = x => x == null ? [] : [].concat(x);
function availableCharts() { const { j } = S.last, two = j.kind === 'two', r = two ? j.cells : j.res; return CHARTS.filter(c => c === 'interaction' ? two : c === 'heatmap' ? arrOf(r.pairs).length > 0 && arrOf(r.describe).length > 2 : true); }
function chartModel() {
  const { j, ds, opts } = S.last, two = j.kind === 'two', r = two ? j.cells : j.res;
  const desc = Object.fromEntries(arrOf(r.describe).map(d => [d.group, d])), names = arrOf(r.order).length ? arrOf(r.order) : arrOf(r.describe).map(d => d.group);
  const key = i => two ? ds.group[i] + ' | ' + ds.factor2[i] : ds.group[i];
  const groups = names.map(nm => { const vals = [], rows = []; ds.value.forEach((v, i) => { if (key(i) === nm) { vals.push(v); rows.push(ds.row[i]); } }); const d = desc[nm] || {}; return { name: nm, vals, rows, letter: (r.letters || {})[nm], mean: d.mean, sd: d.sd, sem: d.sem, ciLo: d.ci95_low, ciHi: d.ci95_high, n: d.n }; });
  const M = { groups, ylab: opts.ylab, xlab: opts.xlab, pairs: arrOf(r.pairs) };
  if (two) { M.levelsA = [...new Set(ds.group)]; M.levelsB = [...new Set(ds.factor2)]; M.nameA = termName('g'); M.nameB = termName('f'); }
  return M;
}
function renderChartArea() {
  const { j, opts } = S.last, av = availableCharts(); if (!av.includes(S.chart)) S.chart = 'box';
  $('charttabs').innerHTML = av.map(c => `<button type="button" role="tab" class="tab ${c === S.chart ? 'on' : ''}" aria-selected="${c === S.chart}" data-chart="${c}">${t('ch_' + c)}</button>`).join('');
  const withPts = ['box', 'violin', 'bar', 'interval'].includes(S.chart), withErr = ['bar', 'interval'].includes(S.chart);
  $('chartopts').innerHTML = (withPts ? `<label><input type="checkbox" id="o_pts" ${S.points ? 'checked' : ''}> ${t('opt_points')}</label>` : '') + (withErr ? `<label>${t('opt_error')} <select id="o_err">${['sem', 'sd', 'ci'].map(e => `<option value="${e}" ${S.error === e ? 'selected' : ''}>${t('err_' + e)}</option>`).join('')}</select></label>` : '');
  if ($('o_pts')) $('o_pts').onchange = e => { S.points = e.target.checked; renderChartArea(); };
  if ($('o_err')) $('o_err').onchange = e => { S.error = e.target.value; renderChartArea(); };
  $('charthelp').textContent = t('help_' + S.chart) + ' ' + t('chart_hint');
  S.curSvg = S.chart === 'r' ? j.svg : drawChart(S.chart, chartModel(), { lang, points: S.points, error: S.error, alpha: opts.alpha });
  $('plot').innerHTML = S.curSvg.replace(/^<\?xml[^>]*\?>\s*/, '');
  const sv = $('plot').querySelector('svg'); if (sv) sv.classList.add('draw');
  const rs = $('rcode'); if (rs && S.last) rs.textContent = rc.script(rState0(), lang);
}
function termName(term) {
  const g = S.info.names[S.layout.group], f = S.layout.factor2 != null ? S.info.names[S.layout.factor2] : 'f';
  return term === 'Residuals' ? t('residuals') : term === 'g' ? g : term === 'f' ? f : term === 'g:f' ? g + ' × ' + f : term;
}
function renderResults() {
  const { j, ds, opts } = S.last; const two = j.kind === 'two', r = two ? j.cells : j.res, asm = r.assumptions;
  $('results').hidden = false;
  const chk = (ok, k, v, sub) => `<div class="c"><small>${k}</small><b>${v}</b><span class="badge ${ok ? '' : 'bad'}">${ok ? t('pass') : t('fail')}</span> <span class="note">${sub}</span></div>`;
  $('fourchecks').innerHTML =
    chk(asm.normal, t('c1_h'), 'p = ' + pTxt(asm.shapiro_p), 'Shapiro–Wilk') +
    chk(asm.equal_var, t('c2_h'), 'p = ' + pTxt(asm.levene_p), 'Brown–Forsythe') +
    `<div class="c"><small>${t('chosen')}</small><b style="font-size:20px">${esc(trR(r.omnibus.name, lang))}</b><span class="note">${t('p')} = ${pTxt(r.omnibus.p)}</span></div>` +
    `<div class="c"><small>${t('posthoc')}</small><b style="font-size:20px">${esc(trR(r.posthoc_method, lang) || '—')}</b><span class="note">α = ${dec(opts.alpha)}</span></div>`;
  renderChartArea();
  const mainP = two ? (j.anova.find(x => x.term !== 'Residuals' && x.p != null) || {}).p : r.omnibus.p;
  const sig = mainP != null && mainP < opts.alpha;
  $('side').innerHTML = `<div class="k">${two ? t('t_anova2') : esc(trR(r.omnibus.name, lang))}</div><div class="big">${mainP == null ? '—' : (mainP < 0.001 ? '<' + dec('0.001') : dec(mainP.toFixed(3)))}</div><div class="tl ${sig ? '' : 'warn'}">p ${sig ? '< α' : '≥ α'} (${dec(opts.alpha)})</div><div class="k">n</div><div class="big">${ds.n}</div><div class="tl">${ds.groups.length} ${t('n_groups')}</div><div class="k">${t('posthoc')}</div><div class="tl">${esc(trR(r.posthoc_method, lang) || '—')}</div>`;
  $('lettersnote').textContent = t('letters_note');
  $('downloads').innerHTML = ['svg', 'png', 'r', 'rmd', 'csv'].map(k => `<button class="pill" data-dl="${k}" type="button">⬇ ${t('dl_' + k)}</button>`).join('');
  document.querySelectorAll('[data-dl]').forEach(b => b.onclick = () => download(b.dataset.dl));
  let h = '';
  if (two) h += `<h3>${t('t_anova2')}</h3>` + tbl([{ h: t('term'), f: x => termName(x.term) }, { h: t('df'), n: 1, f: x => String(x.df) }, { h: t('ss'), n: 1, f: x => X(x.ss) }, { h: t('ms'), n: 1, f: x => X(x.ms) }, { h: t('F'), n: 1, f: x => X(x.F) }, { h: t('p'), n: 1, f: x => pTxt(x.p) }], j.anova);
  const letters = r.letters || {};
  h += `<h3>${t('t_desc')}</h3>` + tbl([{ h: t('g'), f: x => x.group + ' ' + (letters[x.group] ? '(' + letters[x.group] + ')' : '') }, { h: t('n'), n: 1, f: x => x.n }, { h: t('mean'), n: 1, f: x => X(x.mean) }, { h: t('sd'), n: 1, f: x => X(x.sd) }, { h: t('sem'), n: 1, f: x => X(x.sem) }, { h: t('ci'), n: 1, f: x => `${X(x.ci95_low)}–${X(x.ci95_high)}` }, { h: t('median'), n: 1, f: x => X(x.median) }], arr(r.describe));
  const pairs = arr(r.pairs); if (pairs.length) h += `<h3>${t('t_pairs')}</h3>` + tbl([{ h: t('a'), f: x => x.a }, { h: t('b'), f: x => x.b }, { h: t('diff'), n: 1, f: x => X(x.diff) }, { h: t('padj'), n: 1, f: x => pTxt(x.p_adj) }], pairs);
  $('tables').innerHTML = h;
  const notes = arr(j.notes); $('notes').innerHTML = notes.length ? `<div class="alert warn"><b>${t('notes_h')}</b><ul>${notes.map(n => `<li>${esc(trR(n, lang))}</li>`).join('')}</ul></div>` : '';
  const idLike = S.layout.mode === 'long' && !!(S.info.cols[S.layout.value] || {}).id;
  const ex = explain(j, ds, opts, lang, { valueName: S.layout.mode === 'long' ? S.info.names[S.layout.value] : t('y_default'), termName, tr: x => trR(x, lang), idLike });
  $('headline').textContent = ex.headline;
  $('xgrid').innerHTML = ex.items.map(i => `<div class="xcard ${i.tone}"><h4>${esc(i.title)}</h4><p>${esc(i.text)}</p></div>`).join('');
  const st = rState0();
  $('methods').textContent = st.methods; $('rcode').textContent = rc.script(st, lang);
  popResults();
}
function rState0() {
  const { j, ds, opts } = S.last;
  const st = { file: S.file, sheet: S.sheets[S.si].name, info: S.info, layout: S.layout, ds, opts, ylab: S.ylab, chart: { type: S.chart, error: S.error, points: S.points } };
  st.methods = rc.methods(j, lang, opts.alpha, x => trR(x, lang), termName); return st;
}

// ---------- downloads ----------
function save(name, data, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
async function download(kind) {
  const { j } = S.last, st = rState0();
  const svgText = S.curSvg || j.svg;
  if (kind === 'svg') save(`whiskers-${S.chart}.svg`, svgText, 'image/svg+xml');
  else if (kind === 'png') {
    const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' })), img = new Image();
    img.onload = () => { const k = 3, c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); c.toBlob(b => save(`whiskers-${S.chart}.png`, b, 'image/png')); URL.revokeObjectURL(url); };
    img.src = url;
  }
  else if (kind === 'r') save('whiskers.R', await (await fetch('r/whiskers.R')).text(), 'text/plain');
  else if (kind === 'rmd') save('whiskers-analysis.Rmd', rc.rmd(st, lang), 'text/plain');
  else if (kind === 'csv') {
    const r = j.kind === 'two' ? j.cells : j.res, L = r.letters || {};
    const rows = [[t('csv_group'), 'n', t('mean'), t('sd'), t('sem'), 'ci95_low', 'ci95_high', t('median'), t('csv_letter')], ...arr(r.describe).map(x => [x.group, x.n, x.mean, x.sd, x.sem, x.ci95_low, x.ci95_high, x.median, L[x.group] || ''])];
    rows.push([]); rows.push([t('a'), t('b'), t('diff'), t('padj')]); arr(r.pairs).forEach(p => rows.push([p.a, p.b, p.diff, p.p_adj]));
    save('whiskers-tables.csv', '﻿' + rows.map(r => r.map(v => /[",\n]/.test(String(v ?? '')) ? '"' + String(v).replace(/"/g, '""') + '"' : (v ?? '')).join(',')).join('\n'), 'text/csv');
  }
}
async function copy(id, btn) { try { await navigator.clipboard.writeText($(id).textContent); const o = btn.textContent; btn.textContent = t('copied'); setTimeout(() => btn.textContent = t('copy'), 1200); } catch {} }

// ---------- wiring ----------
$('lang').onclick = () => { lang = lang === 'en' ? 'es' : 'en'; try { localStorage.setItem('wh_lang', lang); } catch {} applyLang(); };
$('file').onchange = e => e.target.files[0] && loadFile(e.target.files[0]);
const drop = $('drop');
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) loadFile(f); });
$('usepaste').onclick = () => { showErr(''); try { setSheets([{ name: 'Pasted', data: parseDelimited($('paste').value) }], null); } catch (e) { showErr(t('err_load') + (e.message || e)); } };
$('example').onclick = () => { showErr(''); setSheets([{ name: t('example_name'), data: exampleData() }], null); S.example = true; S.ylab = t('example_y'); renderForm(); $('analyze').scrollIntoView({ behavior: 'smooth' }); };
$('run').onclick = runAnalysis;
$('copymethods').onclick = e => copy('methods', e.target); $('copyr').onclick = e => copy('rcode', e.target);
// tabs and tooltip
$('charttabs').addEventListener('click', e => { const b = e.target.closest('[data-chart]'); if (b && S.last) { S.chart = b.dataset.chart; renderChartArea(); } });
const tip = $('tip'); let hot = null;
function setHot(g) { hot = g; const sv = $('plot').querySelector('svg'); if (sv) sv.querySelectorAll('[data-g]').forEach(n => n.classList.toggle('dim', g != null && n.dataset.g !== g)); }
function hideTip() { tip.hidden = true; if (hot != null) setHot(null); }
function showTip(el, e) {
  const lines = el.dataset.tip.split('\n'); tip.innerHTML = `<b>${esc(lines[0])}</b>` + lines.slice(1).map(l => `<span>${esc(l)}</span>`).join(''); tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight; let x = e.clientX + 16, y = e.clientY + 16;
  if (x + w > innerWidth - 8) x = e.clientX - w - 16; if (y + h > innerHeight - 8) y = e.clientY - h - 16;
  tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, y) + 'px';
  const g = el.dataset.g ?? null; if (g !== hot) setHot(g);
}
const plotEl = $('plot');
['pointermove', 'pointerdown'].forEach(ev => plotEl.addEventListener(ev, e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) showTip(el, e); else hideTip(); }));
plotEl.addEventListener('pointerleave', hideTip);
window.__whiskers = { S, runAnalysis };
initFx();
applyLang(); bootR();
