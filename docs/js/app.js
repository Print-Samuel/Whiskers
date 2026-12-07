import { T, trR } from './i18n.js';
import { parseDelimited, analyzeTable, guessHeaderRow, suggestLayout, buildDataset, toNumber, cellText } from './import.js';
import * as engine from './engine.js';
import * as rc from './rcode.js';
import { explain } from './explain.js';
import { initFx, popResults } from './fx.js';
import { drawChart, CHARTS, PALS, DEFAULT_STYLE } from './charts.js';
import { validate } from './checks.js';
import { prepare, TRANS, tLabel } from './prep.js';
import * as ses from './session.js';
import { EXAMPLES } from './examples.js';
import * as tools from './tools.js';
import { drawFacet } from './facet.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let lang = (() => { let l = ''; try { l = localStorage.getItem('wh_lang') || ''; } catch {} if (!l) l = (navigator.language || 'en').slice(0, 2); return l === 'es' || l === 'ca' ? l : 'en'; })();
const t = k => T[lang][k] ?? k;
const dec = x => lang !== 'en' ? String(x).replace('.', ',') : String(x);
const S = { goal: 'one', style: { ...DEFAULT_STYLE, order: null, names: {}, hidden: [], xlab: null, ylab: null, pngScale: 3 }, chart: 'box', points: true, error: 'sem', checks: [], sheets: [], si: 0, example: false, header: 0, layout: null, info: null, file: null, alpha: 0.05, test: 'auto', ylab: 'Value', last: null, ptest: 'auto', control: null, trans: 'none', dropOut: false };
let rState = 'loading';

function applyLang() {
  document.documentElement.lang = lang; rc.setDec(lang !== 'en' ? ',' : '.'); document.title = t('title'); $('metadesc').setAttribute('content', t('desc'));
  if (S.example) { S.sheets = [{ name: t('example_name'), data: exampleData() }]; S.ylab = t('example_y'); S.header = 0; S.info = analyzeTable(S.sheets[0].data, 0); S.layout = suggestLayout(S.info); }
  document.querySelectorAll('[data-i]').forEach(e => e.textContent = t(e.dataset.i));
  document.querySelectorAll('.pill.star').forEach(a => { a.title = t('star'); a.setAttribute('aria-label', t('star')); });
  $('lang').textContent = t('lang'); $('paste').placeholder = t('paste_ph'); $('paste').setAttribute('aria-label', t('paste_ph'));
  $('copymethods').textContent = t('copy'); $('copyr').textContent = t('copy');
  setR(rState);
  if (S.info) { renderForm(); renderPreview(); }
  if (S.last && S.example) runAnalysis(); else if (S.last) renderResults(); else if (tools.active()) tools.render();
  if (S.batch) renderBatch();
  if (!$('gallery').hidden) renderGallery();
  tools.powerRerender();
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
  if (resetLayout || !S.layout) { S.control = null; S.trans = 'none'; S.dropOut = false; S.layout = suggestLayout(S.info); S.goal = S.layout.mode === 'wide' ? 'wide' : 'one'; }
  if (!S.example) S.ylab = (S.layout.mode === 'long' && S.info.names[S.layout.value]) || t('y_default');
  $('config').hidden = false; $('results').hidden = true; $('batchres').hidden = true; S.batch = null; S.last = null; tools.clear(); resetStyle(); setStep(2);
  renderForm(); renderPreview();
}
async function loadFile(f) {
  showErr('');
  if (f.size > 25e6) return showErr(lang === 'es' ? 'El archivo es demasiado grande (máximo 25 MB).' : lang === 'ca' ? 'El fitxer és massa gran (màxim 25 MB).' : 'The file is too large (25 MB at most).');
  try {
    if (/\.json$/i.test(f.name)) { await restore(ses.parse(await f.text())); return; }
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
const isNumCol = c => c.kind === 'number' || c.kind === 'mixed';
const kindLabel = c => c.id ? t('kind_id') : t('kind_' + c.kind);
function samples(c) { const seen = []; for (const r of S.info.body) { const v = r[c.index]; if (v === null || v === '') continue; const x = v instanceof Date ? v.toISOString().slice(0, 10) : String(v); if (!seen.includes(x)) seen.push(x); if (seen.length >= 4) break; } return seen; }
function colInfo(j) { const c = S.info.cols[j]; return c ? `<span class="kind ${c.id ? 'id' : c.kind}">${esc(kindLabel(c))}</span><span class="samp">${t('eg')} ${esc(samples(c).join(' · '))}</span>` : ''; }
function colSelect(id, sel, n) { return `<select id="${id}" aria-labelledby="sq${n}">${S.info.cols.map(c => `<option value="${c.index}" ${sel === c.index ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`; }
function stepCard(n, q, hint, body) { return `<div class="stepcard"><span class="num">${n}</span><div class="sbody"><h4 id="sq${n}">${esc(q)}</h4><p class="hint">${esc(hint)}</p>${body}</div></div>`; }
function defaultYlab() { return (S.layout.mode === 'long' && S.goal !== 'cat' && S.info.names[S.layout.value]) || t('y_default'); }
function setGoal(g) {
  if (tools.isTool(g)) { S.goal = g; S.layout = tools.defaultLayout(g, S.info); $('batchres').hidden = true; renderForm(); renderPreview(); return; }
  const info = S.info, num = info.cols.filter(c => isNumCol(c) && !c.id), txt = info.cols.filter(c => c.kind === 'text'); S.goal = g;
  if (g === 'wide') S.layout = { mode: 'wide', cols: num.map(c => c.index) };
  else if (g === 'paired') { const idc = subjectCol(); S.layout = { mode: 'wide', paired: true, cols: num.map(c => c.index), idCol: idc ? idc.index : null }; }
  else if (g === 'batch') { const group = (txt[0] || info.cols[0]).index; S.layout = { mode: 'batch', group, cols: num.filter(c => c.index !== group).map(c => c.index) }; }
  else if (g === 'cat') { const group = (txt[0] || info.cols[0]).index, oc = txt.find(c => c.index !== group) || info.cols.find(c => c.index !== group) || info.cols[0]; S.layout = { mode: 'cat', group, outcome: oc.index, count: null }; }
  else {
    const prev = S.layout, group = prev.mode === 'long' ? prev.group : (txt[0] || info.cols[0]).index, value = prev.mode === 'long' ? prev.value : (num[0] || info.cols[1] || info.cols[0]).index;
    let f2 = null; if (g === 'two') { const pick = info.cols.find(c => c.index !== group && c.index !== value && c.kind === 'text') || info.cols.find(c => c.index !== group && c.index !== value); f2 = pick ? pick.index : null; }
    S.layout = { mode: 'long', group, value, factor2: f2 };
  }
  if (!S.example) S.ylab = defaultYlab();
  $('batchres').hidden = true;
  renderForm(); renderPreview();
}
const GTABS = [['cmp', ['one', 'two', 'wide', 'paired', 'cat', 'batch']], ['rel', ['reg', 'dose']], ['spec', ['qpcr', 'surv']]];
function renderForm() {
  const L = S.layout, info = S.info, goal = S.goal, txt = info.cols.filter(c => c.kind === 'text');
  const tool = tools.isTool(goal), tab = GTABS.find(([, l]) => l.includes(goal))[0];
  let h = `<div class="goalbox"><h3 class="gh">${t('goal_h')}</h3><div class="gtabs" role="tablist">` + GTABS.map(([k]) => `<button type="button" role="tab" class="gtab ${tab === k ? 'on' : ''}" data-gt="${k}" aria-selected="${tab === k}">${t('gt_' + k)}</button>`).join('') + `</div><div class="goals" role="radiogroup">` + GTABS.find(([k]) => k === tab)[1].map(g => `<label class="goal ${goal === g ? 'on' : ''}"><input type="radio" name="goal" value="${g}" ${goal === g ? 'checked' : ''}><b>${t('goal_' + g)}</b><span>${t('goal_' + g + '_d')}</span></label>`).join('') + '</div>';
  if (goal === 'one' && txt.length >= 2) h += `<div class="suggest"><span>💡 ${esc(t('suggest_two').replace('{a}', txt[0].name).replace('{b}', txt[1].name))}</span><button type="button" class="pill small" id="sg_two">${t('suggest_two_yes')}</button></div>`;
  h += '</div><div class="stepcards">';
  const wideLike = goal === 'wide' || goal === 'batch' || (goal === 'paired' && L.mode === 'wide'), chips = () => '<div class="chips">' + info.cols.filter(isNumCol).map(c => `<label class="chip ${(L.cols || []).includes(c.index) ? 'on' : ''}"><input type="checkbox" class="f_col" value="${c.index}" ${(L.cols || []).includes(c.index) ? 'checked' : ''}><span>${esc(c.name)}</span>${c.id ? `<em>${esc(t('kind_id'))}</em>` : ''}</label>`).join('') + '</div>';
  const optSel = (id, sel, noneKey, n) => `<select id="${id}" aria-labelledby="sq${n}"><option value="">${esc(t(noneKey))}</option>${info.cols.map(c => `<option value="${c.index}" ${sel === c.index ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`;
  if (goal === 'paired') h += `<div class="seg pl" id="f_pl" role="group">${[['wide', 'pl_wide'], ['long', 'pl_long']].map(([m, k]) => `<button type="button" data-m="${m}" class="${L.mode === m ? 'on' : ''}">${t(k)}</button>`).join('')}</div>`;
  if (tool) h += tools.stepsHtml();
  else if (goal === 'batch') {
    h += stepCard(1, t('q_group'), t('hint_group'), `<div class="selwrap">${colSelect('f_group', L.group, 1)}</div><div class="colinfo" id="ci_group">${colInfo(L.group)}</div>`);
    h += stepCard(2, t('q_bcols'), t('hint_bcols'), chips());
  } else if (goal === 'cat') {
    h += stepCard(1, t('q_group'), t('hint_group_cat'), `<div class="selwrap">${colSelect('f_group', L.group, 1)}</div><div class="colinfo" id="ci_group">${colInfo(L.group)}</div>`);
    h += stepCard(2, t('q_outcome'), t('hint_outcome'), `<div class="selwrap">${colSelect('f_outc', L.outcome, 2)}</div><div class="colinfo" id="ci_outc">${colInfo(L.outcome)}</div>`);
    h += stepCard(3, t('q_count'), t('hint_count'), `<div class="selwrap">${optSel('f_count', L.count, 'count_none', 3)}</div>`);
  } else if (wideLike) {
    h += stepCard(1, goal === 'paired' ? t('q_cond') : t('q_cols'), goal === 'paired' ? t('hint_cond') : t('hint_cols'), chips());
    if (goal === 'paired') h += stepCard(2, t('q_subj'), t('hint_subj'), `<div class="selwrap">${optSel('f_idc', L.idCol, 'subj_row', 2)}</div>`);
  } else if (goal !== 'wide') {
    h += stepCard(1, goal === 'paired' ? t('q_cond') : t('q_group'), goal === 'paired' ? t('hint_cond_long') : t('hint_group'), `<div class="selwrap">${colSelect('f_group', L.group, 1)}</div><div class="colinfo" id="ci_group">${colInfo(L.group)}</div>`);
    h += stepCard(2, t('q_value'), t('hint_value'), `<div class="selwrap">${colSelect('f_value', L.value, 2)}</div><div class="colinfo" id="ci_value">${colInfo(L.value)}</div>`);
    if (goal === 'paired') h += stepCard(3, t('q_subj'), t('hint_subj_long'), `<div class="selwrap">${colSelect('f_id', L.id, 3)}</div><div class="colinfo" id="ci_id">${colInfo(L.id)}</div>`);
    if (goal === 'two') h += stepCard(3, t('q_f2'), t('hint_f2'), `<div class="selwrap">${colSelect('f_f2', L.factor2, 3)}</div><div class="colinfo" id="ci_f2">${colInfo(L.factor2)}</div>`);
  } else {
    h += stepCard(1, t('q_cols'), t('hint_cols'), '<div class="chips">' + info.cols.filter(isNumCol).map(c => `<label class="chip ${(L.cols || []).includes(c.index) ? 'on' : ''}"><input type="checkbox" class="f_col" value="${c.index}" ${(L.cols || []).includes(c.index) ? 'checked' : ''}><span>${esc(c.name)}</span>${c.id ? `<em>${esc(t('kind_id'))}</em>` : ''}</label>`).join('') + '</div>');
  }
  h += '</div>';
  const nOpts = Math.min(30, S.sheets[S.si].data.length);
  h += `<details class="adv" ${S.advOpen ? 'open' : ''}><summary>⚙ ${t('adv_h')}</summary><div class="advgrid">`;
  if (S.sheets.length > 1) h += `<label>${t('sheet')}<select id="f_sheet">${S.sheets.map((x, i) => `<option value="${i}" ${i === S.si ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`;
  h += `<label>${t('header_row')}<select id="f_header">${Array.from({ length: nOpts }, (_, i) => `<option value="${i}" ${i === S.header ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>`;
  h += `<label>${t('alpha')}<span class="seg" id="f_alpha">${[0.05, 0.01, 0.1].map(a => `<button type="button" data-a="${a}" class="${a === S.alpha ? 'on' : ''}">${dec(a)}</button>`).join('')}</span><small>${t('alpha_hint')}</small></label>`;
  if (goal === 'paired') h += `<label>${t('test')}<select id="f_test">${[['auto', 't_auto'], ['parametric', 't_pparam'], ['rank', 't_prank']].map(([v, k]) => `<option value="${v}" ${v === S.ptest ? 'selected' : ''}>${t(k)}</option>`).join('')}</select><small id="testdesc">${t('td_p_' + S.ptest)}</small></label>`;
  else if (goal !== 'cat' && !tool) h += `<label>${t('test')}<select id="f_test">${[['auto', 't_auto'], ['anova', 't_anova'], ['welch', 't_welch'], ['kruskal', 't_kruskal']].map(([v, k]) => `<option value="${v}" ${v === S.test ? 'selected' : ''}>${t(k)}</option>`).join('')}</select><small id="testdesc">${t('td_' + S.test)}</small></label>`;
  if (goal === 'one' || goal === 'wide') h += `<label>${t('post_h')}<select id="f_post"><option value="all" ${S.control == null ? 'selected' : ''}>${t('post_all')}</option><option value="ctrl" ${S.control != null ? 'selected' : ''}>${t('post_ctrl')}</option></select><small>${t('post_hint')}</small></label><label id="ctrlwrap" ${S.control == null ? 'hidden' : ''}>${t('ctrl_h')}<select id="f_ctrl"></select></label>`;
  if (goal !== 'cat' && goal !== 'batch' && !tool) h += `<label>${t('trans_h')}<select id="f_trans">${TRANS.map(k => `<option value="${k}" ${S.trans === k ? 'selected' : ''}>${t('tr_' + k)}</option>`).join('')}</select><small>${t('trans_hint')}</small></label>`;
  if (goal !== 'cat' && goal !== 'paired' && !tool) h += `<label class="chk"><span><input type="checkbox" id="f_out" ${S.dropOut ? 'checked' : ''}> ${t('out_h')}</span><small>${t('out_hint')}</small></label>`;
  if (goal !== 'cat' && goal !== 'batch' && !tool) h += `<label>${t('ylab')}<input type="text" id="f_ylab" value="${esc(S.ylab)}"></label>`;
  if (tool) h += tools.advExtra();
  else if (L.mode === 'long' && !L.paired && (goal === 'one' || goal === 'two')) h += `<label class="wide">${esc(lang === 'es' ? 'Unidad experimental (opcional)' : lang === 'ca' ? 'Unitat experimental (opcional)' : 'Experimental unit (optional)')}<select id="f_unit"><option value="">${esc(lang === 'es' ? '— cada fila es independiente —' : lang === 'ca' ? '— cada fila és independent —' : '— every row is independent —')}</option>${info.cols.map(c => `<option value="${c.index}" ${L.unit === c.index ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select><small>${esc(lang === 'es' ? 'Si varias filas son medidas repetidas de la misma maceta, animal o placa, elige la columna que las identifica: se promedian y se compara entre unidades (evita la pseudorreplicación).' : lang === 'ca' ? 'Si diverses files són mesures repetides del mateix test, animal o placa, tria la columna que les identifica: es fa la mitjana i es compara entre unitats (evita la pseudoreplicació).' : 'If several rows are repeated measurements of the same pot, animal or plate, choose the column that identifies it: they are averaged and the comparison is between units (avoids pseudoreplication).')}</small></label>`;
  h += '</div></details>';
  $('form').innerHTML = h; $('run').textContent = t('run');
  const on = (id, fn) => { const e = $(id); if (e) e.onchange = fn; };
  document.querySelectorAll('input[name=goal]').forEach(r => r.onchange = () => setGoal(r.value));
  document.querySelectorAll('.gtab').forEach(b => b.onclick = () => setGoal(GTABS.find(([k]) => k === b.dataset.gt)[1][0]));
  if (tool) tools.bind(() => { renderForm(); renderPreview(); }, renderPreview);
  if ($('sg_two')) $('sg_two').onclick = () => setGoal('two');
  on('f_sheet', e => chooseSheet(+e.target.value));
  on('f_header', e => { S.header = +e.target.value; reanalyze(true); });
  const upd = (key, id, fn) => on(id, e => { fn(e.target.value); const c = $('ci_' + key); if (c) c.innerHTML = colInfo(+e.target.value); renderPreview(); });
  upd('group', 'f_group', v => { L.group = +v; });
  upd('value', 'f_value', v => { L.value = +v; if (!S.example) { S.ylab = S.info.names[L.value]; $('f_ylab').value = S.ylab; } });
  upd('f2', 'f_f2', v => { L.factor2 = +v; });
  document.querySelectorAll('.f_col').forEach(c => c.onchange = () => { L.cols = [...document.querySelectorAll('.f_col:checked')].map(x => +x.value); c.closest('.chip').classList.toggle('on', c.checked); renderPreview(); });
  document.querySelectorAll('#f_alpha button').forEach(b => b.onclick = () => { S.alpha = +b.dataset.a; document.querySelectorAll('#f_alpha button').forEach(x => x.classList.toggle('on', x === b)); });
  on('f_test', e => { if (S.goal === 'paired') { S.ptest = e.target.value; $('testdesc').textContent = t('td_p_' + S.ptest); } else { S.test = e.target.value; $('testdesc').textContent = t('td_' + S.test); } });
  upd('outc', 'f_outc', v => { L.outcome = +v; });
  on('f_count', e => { L.count = e.target.value === '' ? null : +e.target.value; renderPreview(); });
  on('f_idc', e => { L.idCol = e.target.value === '' ? null : +e.target.value; renderPreview(); });
  upd('id', 'f_id', v => { L.id = +v; });
  document.querySelectorAll('#f_pl button').forEach(b => b.onclick = () => setPairedMode(b.dataset.m));
  fillCtrl();
  on('f_post', e => { if (e.target.value === 'ctrl') { const g = (dataset().groups || []); S.control = S.control != null && g.includes(S.control) ? S.control : (g[0] ?? null); } else S.control = null; $('ctrlwrap').hidden = S.control == null; fillCtrl(); });
  on('f_ctrl', e => { S.control = e.target.value; });
  on('f_unit', e => { L.unit = e.target.value === '' ? null : +e.target.value; fillCtrl(); renderPreview(); });
  on('f_trans', e => { S.trans = e.target.value; renderPreview(); });
  on('f_out', e => { S.dropOut = e.target.checked; renderPreview(); });
  if ($('f_ylab')) $('f_ylab').oninput = e => S.ylab = e.target.value;
  $('form').querySelector('.adv').ontoggle = e => { S.advOpen = e.target.open; };
}
function subjectCol() { const n = S.info.nRows; return S.info.cols.find(c => c.id) || S.info.cols.find(c => c.kind === 'text' && !c.date && c.uniq >= 0.9 * n); }
function setPairedMode(m) {
  const info = S.info, num = info.cols.filter(c => isNumCol(c) && !c.id), txt = info.cols.filter(c => c.kind === 'text' || c.id);
  if (m === 'wide') { const idc = subjectCol(); S.layout = { mode: 'wide', paired: true, cols: num.map(c => c.index), idCol: idc ? idc.index : null }; }
  else { const cond = (info.cols.find(c => c.kind === 'text' && c.uniq <= 8) || txt[0] || info.cols[0]).index, val = (num[0] || info.cols[1]).index, sid = (info.cols.find(c => c.index !== cond && c.index !== val && (c.id || c.kind === 'text')) || info.cols.find(c => c.index !== cond && c.index !== val) || info.cols[0]).index; S.layout = { mode: 'long', paired: true, group: cond, value: val, id: sid, factor2: null }; }
  if (!S.example) S.ylab = defaultYlab(); renderForm(); renderPreview();
}
function fillCtrl() {
  const el = $('f_ctrl'); if (!el) return; const g = dataset().groups || [];
  if (S.control != null && !g.includes(S.control)) S.control = g[0] ?? null;
  el.innerHTML = g.map(x => `<option value="${esc(x)}" ${x === S.control ? 'selected' : ''}>${esc(x)}</option>`).join('');
}
function unitCollapse(info, L) {   // experimental units: average the repeated measurements of each unit (pot, animal, plate) before comparing groups
  const m = new Map(), owner = new Map(); let nMeas = 0, conflict = null;
  info.body.forEach(r => {
    const x = toNumber(r[L.value]), g = cellText(r[L.group]), f = L.factor2 != null ? cellText(r[L.factor2]) : '', u = cellText(r[L.unit]);
    if (x === null || Number.isNaN(x) || g === '' || u === '') return; nMeas++;
    const key = g + '\u0001' + f; if (owner.has(u) && owner.get(u) !== key) conflict = conflict || u; owner.set(u, key);
    const k = key + '\u0001' + u; if (!m.has(k)) m.set(k, { row: r.slice(), sum: 0, n: 0 }); const e = m.get(k); e.sum += x; e.n++;
  });
  const body = [...m.values()].map(e => { const r = e.row; r[L.value] = e.sum / e.n; return r; });
  return { info: { ...info, body, nRows: body.length }, nMeas, nUnits: body.length, conflict };
}
function dataset() { try { if (S.layout.mode === 'tool') return tools.dataset(S.info, S.layout);
  if (S.layout.mode === 'long' && S.layout.unit != null && !S.layout.paired && ['one', 'two'].includes(S.goal)) { const u = unitCollapse(S.info, S.layout), ds = buildDataset(u.info, S.layout); ds.unitInfo = { nMeas: u.nMeas, nUnits: u.nUnits, conflict: u.conflict }; return ds; }
  return buildDataset(S.info, S.layout); } catch (e) { return { error: e.message }; } }
function roleOf(j) { const L = S.layout; if (L.mode === 'tool') return tools.roleOf(L, j); if (L.mode === 'batch') return j === L.group ? 'group' : (L.cols || []).includes(j) ? 'col' : ''; if (L.mode === 'cat') return j === L.group ? 'group' : j === L.outcome ? 'outcome' : j === L.count ? 'count' : ''; if (L.mode === 'wide') return (L.cols || []).includes(j) ? 'col' : j === L.idCol ? 'id' : ''; return j === L.group ? 'group' : j === L.value ? 'value' : j === L.factor2 ? 'f2' : j === L.id ? 'id' : ''; }
function renderPreview() {
  S.stale = true; renderNext();
  const nc = Math.min(12, S.info.names.length), roleTag = r => r ? `<em>${t('role_' + (r === 'col' ? 'group' : r))}</em>` : '';
  $('next').hidden = tools.isTool(S.goal);
  $('preview').innerHTML = `<div class="tablewrap"><table class="ptable"><thead><tr>${S.info.names.slice(0, nc).map((n, j) => `<th class="r-${roleOf(j)}">${esc(n)}${roleTag(roleOf(j))}</th>`).join('')}</tr></thead><tbody>${S.info.body.slice(0, 6).map(r => `<tr>${Array.from({ length: nc }, (_, j) => `<td class="r-${roleOf(j)}">${esc(r[j] instanceof Date ? r[j].toISOString().slice(0, 10) : r[j])}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="note">${S.info.nRows} ${t('rows')}${S.info.names.length > nc ? ' · ' + (S.info.names.length - nc) + ' +' : ''}</p>`;
  const ds = dataset(), d = $('dropped');
  if (ds.droppedTotal) {
    d.hidden = false;
    d.innerHTML = `<b>${t('dropped_h')} (${ds.droppedTotal})</b><br>${t('dropped_t')}<ul>${ds.dropped.slice(0, 8).map(x => `<li>${t('row')} ${x.row}, ${esc(x.col)}: “${esc(x.text)}”</li>`).join('')}</ul>`;
  } else d.hidden = true;
  fillCtrl(); renderChecks(ds);
}
function renderChecks(ds) {
  const isT = S.layout.mode === 'tool', list = isT ? tools.validate(S.info, S.layout, ds) : validate(S.info, S.layout, ds, lang); S.checks = list;
  if (!isT && ds && !ds.error && ds.n && !list.some(c => c.level === 'error')) {
    const pr = prepare(ds, { trans: S.goal === 'cat' ? 'none' : S.trans, dropOut: S.dropOut && ['one', 'two', 'wide'].includes(S.goal) });
    if (pr.bad.length) list.push({ level: pr.ds.n < 4 ? 'error' : 'warn', text: t('prep_bad').replace('{n}', pr.bad.length).replace('{f}', t('tr_' + S.trans)).replace('{rows}', pr.bad.slice(0, 6).map(b => b.row).join(', ')) });
    if (pr.outliers.length) list.push({ level: 'info', text: (pr.excluded ? t('prep_out_ex') : t('prep_out')).replace('{n}', pr.outliers.length).replace('{list}', pr.outliers.slice(0, 6).map(o => `${t('row')} ${o.row} (${o.group}: ${dec(+o.value.toPrecision(4))})`).join('; ') + (pr.outliers.length > 6 ? '…' : '')) });
    if (pr.excluded && pr.ds.n && Math.min(...Object.values(pr.ds.group.reduce((a, g) => (a[g] = (a[g] || 0) + 1, a), {}))) < 2) list.push({ level: 'error', text: t('prep_out_few') });
    S.prep = pr;
  } else S.prep = null;
  if (!isT && ds && ds.unitInfo) { const u = ds.unitInfo, T3 = (a, b, c) => lang === 'es' ? b : lang === 'ca' ? c : a;
    if (u.conflict) list.push({ level: 'error', text: T3(`Each experimental unit must belong to one group, but “${u.conflict}” appears in more than one. Give units unique names (for example pot 1-A, pot 1-B).`, `Cada unidad experimental debe pertenecer a un solo grupo, pero «${u.conflict}» aparece en más de uno. Da nombres únicos a las unidades (por ejemplo maceta 1-A, maceta 1-B).`, `Cada unitat experimental ha de pertànyer a un sol grup, però «${u.conflict}» apareix en més d'un. Dóna noms únics a les unitats (per exemple test 1-A, test 1-B).`) });
    else list.push({ level: u.nUnits === u.nMeas ? 'warn' : 'info', text: u.nUnits === u.nMeas ? T3('Every row is its own unit, so averaging changes nothing. Check that the unit column is the right one.', 'Cada fila es su propia unidad, así que promediar no cambia nada. Comprueba que la columna de unidad es la correcta.', 'Cada fila és la seva pròpia unitat, així que fer la mitjana no canvia res. Comprova que la columna d\'unitat és la correcta.') : T3(`${u.nMeas} measurements are averaged into ${u.nUnits} experimental units; the comparison uses the units, which are the true replicates.`, `${u.nMeas} medidas se promedian en ${u.nUnits} unidades experimentales; la comparación usa las unidades, que son las verdaderas réplicas.`, `${u.nMeas} mesures es fan la mitjana en ${u.nUnits} unitats experimentals; la comparació usa les unitats, que són les veritables rèpliques.`) }); }
  const el = $('checks'), bad = list.some(c => c.level === 'error');
  el.hidden = !list.length;
  el.innerHTML = list.map(c => `<div class="alert ${c.level === 'error' ? 'error' : c.level}" role="alert"><b>${c.level === 'error' ? '⛔' : c.level === 'warn' ? '⚠' : 'ℹ'}</b><span>${esc(c.text)}</span></div>`).join('');
  $('run').disabled = bad; $('run').title = bad ? t('run_blocked') : '';
  const rd = $('ready'); rd.hidden = bad || !ds || !ds.n; if (!rd.hidden) rd.textContent = '✓ ' + (isT ? { en: `${ds.n} rows ready`, es: `${ds.n} filas listas`, ca: `${ds.n} files llestes` }[lang] : t('ready').replace('{n}', ds.n).replace('{k}', ds.groups.length * (ds.factor2 ? new Set(ds.factor2).size : 1)));
}

// ---------- example gallery ----------
const pick3 = o => o[lang] || o.en;
function renderGallery() {
  $('galgrid').innerHTML = EXAMPLES.map(e => `<button type="button" class="galcard" data-ex="${e.id}"><span class="tag">${esc(pick3(e.tag))}</span><b>${esc(pick3(e.title))}</b><span>${esc(pick3(e.desc))}</span><em>${esc(e.src === 'simulated' ? t('gal_sim') : e.src)}</em></button>`).join('');
  document.querySelectorAll('#galgrid [data-ex]').forEach(b => b.onclick = () => { closeGallery(); loadExample(EXAMPLES.find(e => e.id === b.dataset.ex)); });
}
function openGallery() { renderGallery(); $('gallery').hidden = false; const f = $('galgrid').querySelector('button'); if (f) f.focus(); }
function closeGallery() { $('gallery').hidden = true; }
async function loadExample(ex) {
  showErr(''); setSheets([{ name: ex.id, data: ex.rows }], null); S.example = false; S.file = null;
  const nm = S.info.names, ix = n => nm.indexOf(n), a = ex.set; S.goal = ex.goal; S.control = null; S.trans = 'none'; S.dropOut = false;
  if (ex.goal === 'one') S.layout = { mode: 'long', group: ix(a.group), value: ix(a.value), factor2: null };
  else if (ex.goal === 'two') S.layout = { mode: 'long', group: ix(a.group), value: ix(a.value), factor2: ix(a.factor2) };
  else if (ex.goal === 'paired') S.layout = { mode: 'wide', paired: true, cols: a.cols.map(ix), idCol: ix(a.id) };
  else if (ex.goal === 'cat') S.layout = { mode: 'cat', group: ix(a.group), outcome: ix(a.outcome), count: a.count ? ix(a.count) : null };
  else if (ex.goal === 'batch') S.layout = { mode: 'batch', group: ix(a.group), cols: a.cols.map(ix) };
  else if (tools.isTool(ex.goal)) S.layout = tools.defaultLayout(ex.goal, S.info);
  if (a.control) S.control = a.control; if (a.trans) S.trans = a.trans; S.ylab = a.ylab || (a.value || 'Value');
  renderForm(); renderPreview(); await runAnalysis();
}

// ---------- save / reopen / share ----------
function snapshot() {
  const sh = S.sheets[S.si]; if (!sh) return null;
  return { app: 'whiskers', v: 1, lang, file: S.file, sheets: [{ name: sh.name, data: sh.data }], si: 0, header: S.header, goal: S.goal, layout: S.layout, alpha: S.alpha, test: S.test, ptest: S.ptest, control: S.control, trans: S.trans, dropOut: S.dropOut, ylab: S.ylab, chart: S.chart, points: S.points, error: S.error, style: S.style, ran: !!(S.last || S.batch || tools.active()), example: S.example };
}
function cleanStyle(o) {   // a session or share link is untrusted input: only known keys with plain values reach the chart code
  const s = { ...DEFAULT_STYLE, order: null, names: {}, hidden: [], xlab: null, ylab: null, pngScale: 3 }; if (!o || typeof o !== 'object') return s;
  const hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v), rng = (v, lo, hi) => Number.isFinite(+v) && v !== null && v !== '' && +v >= lo && +v <= hi, str = (v, n = 300) => typeof v === 'string' ? v.slice(0, n) : null;
  const strMap = m => { const r = {}; if (m && typeof m === 'object') for (const k of Object.keys(m).slice(0, 300)) if (k !== '__proto__' && typeof m[k] === 'string') r[k] = m[k].slice(0, 300); return r; };
  const hexMap = m => { const r = {}; if (m && typeof m === 'object') for (const k of Object.keys(m).slice(0, 300)) if (k !== '__proto__' && hex(m[k])) r[k] = m[k]; return r; };
  if (str(o.title) !== null) s.title = str(o.title); if (hex(o.ptColor)) s.ptColor = o.ptColor; if (hex(o.fill)) s.fill = o.fill; if (PALS[o.palette]) s.palette = o.palette;
  for (const [k, lo, hi] of [['psize', 1, 12], ['popacity', 0, 1], ['font', 6, 30], ['height', 150, 1400], ['width', 200, 2400], ['pngScale', 0.5, 8]]) if (rng(o[k], lo, hi)) s[k] = +o[k];
  for (const k of ['ymin', 'ymax']) s[k] = rng(o[k], -1e12, 1e12) ? +o[k] : null; s.mm = rng(o.mm, 10, 500) ? +o.mm : null;
  for (const k of ['grid', 'letters', 'mean']) if (typeof o[k] === 'boolean') s[k] = o[k];
  if (['letters', 'brackets', 'none'].includes(o.marks)) s.marks = o.marks; if (Object.keys(PRESETS).includes(o.preset)) s.preset = o.preset;
  s.order = Array.isArray(o.order) ? o.order.filter(x => typeof x === 'string').slice(0, 300) : null; s.hidden = Array.isArray(o.hidden) ? o.hidden.filter(x => typeof x === 'string').slice(0, 300) : [];
  s.names = strMap(o.names); s.xlab = str(o.xlab); s.ylab = str(o.ylab); if (o.colors) s.colors = hexMap(o.colors);
  if (o.tl && typeof o.tl === 'object') s.tl = { band: ['conf', 'pred', 'none'].includes(o.tl.band) ? o.tl.band : 'conf', colors: hexMap(o.tl.colors) };
  return s;
}
async function restore(o) {
  if (!o || o.app !== 'whiskers' || !o.sheets || !o.sheets.length) throw new Error(t('sess_bad'));
  const goals = GTABS.flatMap(([, l]) => l); if (!goals.includes(o.goal) || !o.layout || typeof o.layout !== 'object' || (o.layout.mode === 'tool') !== tools.isTool(o.goal)) throw new Error(t('sess_bad'));
  if (!Array.isArray(o.sheets) || o.sheets.length > 50 || !o.sheets.every(x => x && Array.isArray(x.data) && x.data.length <= 200000)) throw new Error(t('sess_bad'));
  o.alpha = [0.01, 0.05, 0.1].includes(+o.alpha) ? +o.alpha : 0.05;   // these numbers are written into the R script: only plain values are accepted
  if (o.layout.deg !== undefined) o.layout.deg = [1, 2, 3].includes(+o.layout.deg) ? +o.layout.deg : 1;
  S.sheets = o.sheets; S.si = 0; S.file = typeof o.file === 'string' ? o.file : null; S.header = Number.isInteger(o.header) && o.header >= 0 && o.header < 1000 ? o.header : 0; S.example = false;
  S.info = analyzeTable(S.sheets[0].data, S.header); S.layout = o.layout; S.goal = o.goal;
  Object.assign(S, { alpha: o.alpha, test: ['auto', 'anova', 'welch', 'kruskal'].includes(o.test) ? o.test : 'auto', ptest: ['auto', 'parametric', 'rank'].includes(o.ptest) ? o.ptest : 'auto', control: typeof o.control === 'string' ? o.control : null, trans: TRANS.includes(o.trans) ? o.trans : 'none', dropOut: !!o.dropOut, ylab: typeof o.ylab === 'string' ? o.ylab.slice(0, 300) : 'Value', chart: CHARTS.includes(o.chart) ? o.chart : 'box', points: o.points !== false, error: ['sem', 'sd', 'ci'].includes(o.error) ? o.error : 'sem' });
  const style = cleanStyle(o.style);
  S.style = style; S.last = null; S.batch = null; tools.clear(); $('config').hidden = false; $('results').hidden = true; $('batchres').hidden = true; setStep(2); renderForm(); renderPreview();
  if (o.ran) { await engine.start(); await runAnalysis(); if (S.last) { S.style = { ...style }; renderResults(); } }
  $('config').scrollIntoView({ behavior: 'smooth' });
}
async function shareLink() {
  const snap = snapshot(); if (!snap) return; const tok = await ses.pack(snap);
  if (tok.length > 14000) return showErr(t('link_big'));
  const url = location.origin + location.pathname + '#s=' + tok;
  try { await navigator.clipboard.writeText(url); } catch { window.prompt(t('dl_link'), url); }
  const b = document.querySelector('[data-dl=link]'); if (b) { const o = b.textContent; b.textContent = '✓ ' + t('link_copied'); setTimeout(() => b.textContent = o, 1800); }
}
function reportHtml() {
  const batch = !$('batchres').hidden, esc2 = esc, d = new Date().toISOString().slice(0, 10);
  const css = 'body{font:15px/1.55 Inter,Helvetica,Arial,sans-serif;max-width:860px;margin:32px auto;padding:0 20px;color:#111}h1{font-size:28px;margin:0 0 4px}h2{font-size:18px;margin:28px 0 8px;border-top:1px solid #ddd;padding-top:14px}.meta{color:#666;font-size:13px}.headline{font-size:19px;font-weight:600;margin:14px 0}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}.c,.xcard{border:1px solid #ddd;border-radius:10px;padding:10px 12px}.c small{display:block;color:#666;text-transform:uppercase;font-size:11px}.c b{display:block;font-size:17px}.badge{font-size:12px;font-weight:700}.badge.bad{color:#b00020}.note{color:#555;font-size:13px}.xgrid{display:grid;gap:10px}.xcard h4{margin:0 0 4px}.xcard p{margin:0}table{border-collapse:collapse;width:100%;font-size:13.5px;margin:6px 0 16px}th,td{border-bottom:1px solid #e5e5e5;padding:5px 8px;text-align:left}th.n,td.n{text-align:right;font-variant-numeric:tabular-nums}svg{max-width:100%;height:auto}pre{background:#f6f6f6;padding:12px;overflow:auto;font-size:12.5px;border-radius:8px;white-space:pre-wrap}.m{background:#f6f6f6;padding:12px;border-radius:8px}button,.linkbtn{all:unset}@media print{h2{break-after:avoid}.xcard,.c,svg,table{break-inside:avoid}}';
  const src = S.file ? `${S.file}${S.sheets[S.si] && S.sheets.length > 1 ? ' · ' + S.sheets[S.si].name : ''}` : '';
  let body = `<h1>${t('rep_title')}</h1><p class="meta">${esc2(d)}${src ? ' · ' + esc2(src) : ''} · Whiskers · ${esc2(tools.active() ? tools.rVersion() : ((S.last || S.batch || {}).j || {}).r_version || 'R')}</p>`;
  if (tools.active()) body += tools.reportBody();
  else if (batch) body += `<p class="headline">${esc2($('bheadline').textContent)}</p>${$('btable').innerHTML}<p class="note">${esc2($('bnote').textContent)}</p><h2>${t('rcode_h')}</h2><pre>${esc2($('brcode').textContent)}</pre>`;
  else body += `<p class="headline">${esc2($('headline').textContent)}</p><div style="text-align:center">${(S.curSvg || '').replace(/^<\?xml[^>]*\?>\s*/, '')}</div><p class="note">${esc2($('lettersnote').textContent)}</p><h2>${t('rep_checks')}</h2><div class="cards">${$('fourchecks').innerHTML}</div><h2>${t('explain_h')}</h2><div class="xgrid">${$('xgrid').innerHTML}</div><h2>${t('rep_tables')}</h2>${$('tables').innerHTML}${$('notes').innerHTML}<h2>${t('methods_h')}</h2><div class="m">${esc2($('methods').textContent)}</div><h2>${t('rcode_h')}</h2><pre>${esc2($('rcode').textContent)}</pre>`;
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${esc2(t('rep_title'))}</title><style>${css}</style></head><body>${body}<p class="note" style="margin-top:28px">${t('rep_made')}</p></body></html>`;
}
function printReport() {
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(f);
  f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } finally { setTimeout(() => f.remove(), 60000); } }; f.srcdoc = reportHtml();
}

// ---------- run ----------
function errText(e) { const m = String(e && e.message || e); return m.replace(/^Error in [^:]*:\s*/, ''); }
async function runAnalysis(after) {
  if (typeof after !== 'function') after = null;
  showErr(''); const ds = dataset();
  if (S.checks.some(c => c.level === 'error')) return;
  if (S.layout.mode === 'tool') return tools.run();
  if (ds.error) return showErr(t('err_cols'));
  if (S.layout.mode === 'long' && S.layout.factor2 != null && S.layout.factor2 === S.layout.group) return showErr(t('err_same'));
  const btn = $('run'); btn.disabled = true; btn.textContent = t('running');
  if (S.goal === 'batch') return runBatch(ds, btn);
  try {
    const pr = S.prep || prepare(ds, { trans: S.trans, dropOut: S.dropOut && ['one', 'two', 'wide'].includes(S.goal) }), ds0 = ds, cat = S.goal === 'cat';
    const ctrlOk = ['one', 'wide'].includes(S.goal) && S.control != null && pr.ds.groups.includes(S.control) && pr.ds.groups.length > 2;
    const opts = { alpha: S.alpha, test: S.goal === 'paired' ? S.ptest : S.test, control: ctrlOk ? S.control : null, trans: cat ? 'none' : S.trans, dropOut: S.dropOut && !cat && S.goal !== 'paired', hasCount: cat && S.layout.count != null, ylab: cat ? t('y_prop') : tLabel(S.trans, S.ylab), xlab: ds.factor2 ? t('x_two') : (S.layout.mode === 'long' || cat ? S.info.names[S.layout.group] : t('g')) };
    const j = await engine.run(pr.ds, opts); let unit = null;
    if (ds.unitInfo && !ds.unitInfo.conflict) {
      unit = { nMeas: ds.unitInfo.nMeas, nUnits: ds.unitInfo.nUnits };
      if (S.goal === 'one') try { const raw = buildDataset(S.info, S.layout), pr2 = prepare(raw, { trans: S.trans, dropOut: S.dropOut }), j2 = await engine.run(pr2.ds, opts); unit.p1 = j.res.omnibus.p; unit.p2 = j2.res.omnibus.p; } catch {}   // what pseudoreplication would have said
    }
    S.style.order = null; S.style.names = {}; S.style.hidden = [];
    S.runs = (S.runs || 0) + 1; S.last = { j, ds: pr.ds, ds0, prep: pr, opts, layout: JSON.parse(JSON.stringify(S.layout)), info: S.info }; S.last.unit = unit; histInit(); S.stale = false; renderResults(); if (after) after(); else $('results').scrollIntoView({ behavior: 'smooth' });
  } catch (e) { showErr(t('err_run') + trR(errText(e), lang)); }
  btn.disabled = S.checks.some(c => c.level === 'error'); btn.textContent = t('run');
}
async function runBatch(ds, btn) {
  try {
    const opts = { alpha: S.alpha, test: S.test, columns: ds.columns };
    const j = await engine.runBatch(ds, opts); S.batch = { j, ds, opts, layout: JSON.parse(JSON.stringify(S.layout)), info: S.info }; S.stale = false; S.runs = (S.runs || 0) + 1;
    renderBatch(); $('batchres').scrollIntoView({ behavior: 'smooth' });
  } catch (e) { showErr(t('err_run') + trR(errText(e), lang)); }
  btn.disabled = S.checks.some(c => c.level === 'error'); btn.textContent = t('run');
}
function renderBatch() {
  const { j, opts } = S.batch, rows = arr(j.table); $('batchres').hidden = false; $('results').hidden = true; tools.clear();
  const nSig = rows.filter(r => r.significant).length, fdr = t('fdr_note');
  $('bheadline').textContent = t('bhead').replace('{k}', rows.length).replace('{n}', nSig);
  $('btable').innerHTML = `<div class="tablewrap"><table class="btab"><thead><tr><th>${t('col')}</th><th>${t('chosen')}</th><th class="n">${t('p')}</th><th class="n">q (BH)</th><th>${t('high_low')}</th><th class="n">n</th><th></th></tr></thead><tbody>${rows.map(r => `<tr class="${r.significant ? 'sigrow' : ''}"><td><button type="button" class="linkbtn" data-col="${esc(r.column)}">${esc(r.column)}</button></td><td>${r.test ? esc(trR(r.test, lang)) : `<span class="note">${esc(trR(r.note, lang))}</span>`}</td><td class="n">${pTxt(r.p)}</td><td class="n">${pTxt(r.q)}</td><td>${r.highest ? esc(r.highest) + ' ▲ / ' + esc(r.lowest) + ' ▼' : '—'}</td><td class="n">${r.n}</td><td>${r.significant ? '<span class="badge">' + t('sig') + '</span>' : ''}</td></tr>`).join('')}</tbody></table></div>`;
  $('bnote').textContent = fdr;
  document.querySelectorAll('#btable [data-col]').forEach(b => b.onclick = () => openFromBatch(b.dataset.col));
  $('bdl').innerHTML = ['bcsv', 'r', 'rep', 'sess'].map(k => `<button class="pill" data-dl="${k}" type="button">⬇ ${t('dl_' + k)}</button>`).join('') + `<button class="pill" data-dl="repdf" type="button">🖨 ${t('dl_repdf')}</button><button class="pill" data-dl="link" type="button">🔗 ${t('dl_link')}</button>`;
  document.querySelectorAll('#bdl [data-dl]').forEach(b => b.onclick = () => b.dataset.dl === 'link' ? shareLink() : b.dataset.dl === 'repdf' ? printReport() : askDownload(b.dataset.dl));
  $('brcode').textContent = rc.batchScript({ file: S.file, sheet: S.sheets[S.si].name, info: S.batch.info, layout: S.batch.layout, opts }, lang); $('copyb').textContent = t('copy');
  popResults(); setStep(3);
}
function openFromBatch(name) {
  const idx = S.info.names.indexOf(name); if (idx < 0) return;
  S.goal = 'one'; S.layout = { mode: 'long', group: S.layout.group, value: idx, factor2: null }; if (!S.example) S.ylab = name;
  renderForm(); renderPreview(); runAnalysis();
}
const arr = x => x == null ? [] : [].concat(x);
const X = x => rc.fx(x);
function pTxt(p) { return p == null ? '—' : p < 0.001 ? '< ' + dec('0.001') : dec(p.toFixed(3)); }
function tbl(cols, rows) { return `<div class="tablewrap"><table><thead><tr>${cols.map(c => `<th class="${c.n ? 'n' : ''}">${esc(c.h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(c => `<td class="${c.n ? 'n' : ''}">${esc(c.f(r))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`; }
const arrOf = x => x == null ? [] : [].concat(x);
function availableCharts() { const { j } = S.last, two = j.kind === 'two', r = two ? j.cells : j.res; if (j.kind === 'cat') return ['stack', 'props', 'r']; return CHARTS.filter(c => c === 'stack' || c === 'props' ? false : c === 'interaction' || c === 'facet' ? two : c === 'heatmap' ? arrOf(r.pairs).length > 0 && arrOf(r.describe).length > 2 : true); }
function chartModel() {
  const { j, ds, opts } = S.last, two = j.kind === 'two', r = two ? j.cells : j.res;
  if (j.kind === 'cat') {
    const stl = S.style, names = arrOf(r.order), ord = stl.order && stl.order.length ? stl.order.filter(k => names.includes(k)).concat(names.filter(k => !stl.order.includes(k))) : names;
    const lut = {}; arrOf(r.table).forEach(c => { (lut[c.group] = lut[c.group] || {})[c.outcome] = c; });
    let groups = ord.map(nm => ({ key: nm, name: (stl.names[nm] || '').trim() || nm, vals: [], rows: [], letter: (r.letters || {})[nm], n: (Object.values(lut[nm] || {})[0] || {}).total }));
    const shown = groups.filter(g => !stl.hidden.includes(g.key)); if (shown.length) groups = shown;
    return { groups, ylab: stl.ylab ?? t('y_prop'), xlab: stl.xlab ?? opts.xlab, pairs: arrOf(r.pairs), cat: { outcomes: arrOf(r.outcomes), cell: (g, o) => (lut[g] || {})[o] || { count: 0, total: 0, prop: 0, lo: 0, hi: 0 } } };
  }
  const desc = Object.fromEntries(arrOf(r.describe).map(d => [d.group, d])), names = arrOf(r.order).length ? arrOf(r.order) : arrOf(r.describe).map(d => d.group);
  const key = i => two ? ds.group[i] + ' | ' + ds.factor2[i] : ds.group[i];
  const stl = S.style, ord = stl.order && stl.order.length ? stl.order.filter(k => names.includes(k)).concat(names.filter(k => !stl.order.includes(k))) : names;
  let groups = ord.map(nm => { const vals = [], rows = [], ids = []; ds.value.forEach((v, i) => { if (key(i) === nm) { vals.push(v); rows.push(ds.row[i]); if (ds.id) ids.push(ds.id[i]); } }); const d = desc[nm] || {}; return { key: nm, name: (stl.names[nm] || '').trim() || nm, vals, rows, ids, letter: (r.letters || {})[nm], mean: d.mean, sd: d.sd, sem: d.sem, ciLo: d.ci95_low, ciHi: d.ci95_high, n: d.n }; });
  const shown = groups.filter(g => !stl.hidden.includes(g.key)); if (shown.length) groups = shown;
  const M = { groups, ylab: stl.ylab ?? opts.ylab, xlab: stl.xlab ?? opts.xlab, pairs: arrOf(r.pairs), paired: j.kind === 'paired' };
  if (two) { M.levelsA = [...new Set(ds.group)]; M.levelsB = [...new Set(ds.factor2)]; M.nameA = termName('g'); M.nameB = termName('f'); }
  return M;
}
function renderChartArea() {
  const { j, opts } = S.last, av = availableCharts(); if (!av.includes(S.chart)) S.chart = av[0];
  $('charttabs').innerHTML = av.map(c => `<button type="button" role="tab" class="tab ${c === S.chart ? 'on' : ''}" aria-selected="${c === S.chart}" data-chart="${c}">${t('ch_' + c)}</button>`).join('');
  const withPts = ['box', 'violin', 'bar', 'interval'].includes(S.chart), withErr = ['bar', 'interval'].includes(S.chart);
  $('chartopts').innerHTML = (withPts ? `<label><input type="checkbox" id="o_pts" ${S.points ? 'checked' : ''}> ${t('opt_points')}</label>` : '') + (withErr ? `<label>${t('opt_error')} <select id="o_err">${['sem', 'sd', 'ci'].map(e => `<option value="${e}" ${S.error === e ? 'selected' : ''}>${t('err_' + e)}</option>`).join('')}</select></label>` : '');
  if ($('o_pts')) $('o_pts').onchange = e => { S.points = e.target.checked; renderChartArea(); };
  if ($('o_err')) $('o_err').onchange = e => { S.error = e.target.value; renderChartArea(); };
  $('charthelp').textContent = t('help_' + S.chart) + ' ' + t('chart_hint');
  S.curSvg = S.chart === 'r' ? j.svg : S.chart === 'facet' ? drawFacet(chartModel(), { lang, style: S.style }) : drawChart(S.chart, chartModel(), { lang, points: S.points, error: S.error, alpha: opts.alpha, style: S.style });
  if ($('resultcard').classList.contains('full')) updateAr();
  const en = $('ednote'); if (en) en.textContent = S.chart === 'r' ? t('ed_r') : t('ed_note');
  $('plot').innerHTML = S.curSvg.replace(/^<\?xml[^>]*\?>\s*/, '');
  const sv = $('plot').querySelector('svg'); if (sv) sv.classList.add('draw');
  const rs = $('rcode'); if (rs && S.last) rs.textContent = rc.script(rState0(), lang);
}
function termName(term) {
  const g = S.info.names[S.layout.group], f = S.layout.factor2 != null ? S.info.names[S.layout.factor2] : 'f';
  return term === 'Residuals' ? t('residuals') : term === 'g' ? g : term === 'f' ? f : term === 'g:f' ? g + ' × ' + f : term;
}
function renderUnitNote() {
  const u = S.last && S.last.unit; if (!u) return; const T3 = (a, b, c) => lang === 'es' ? b : lang === 'ca' ? c : a;
  const txt = u.p1 != null ? T3(`Experimental units: ${u.nMeas} measurements were averaged into ${u.nUnits} units. The omnibus p-value is ${pTxt(u.p1)}; treating every measurement as independent (pseudoreplication) would have given ${pTxt(u.p2)}, which overstates the evidence.`, `Unidades experimentales: ${u.nMeas} medidas se promediaron en ${u.nUnits} unidades. El valor p global es ${pTxt(u.p1)}; tratar cada medida como independiente (pseudorreplicación) habría dado ${pTxt(u.p2)}, que exagera la evidencia.`, `Unitats experimentals: ${u.nMeas} mesures es van fer la mitjana en ${u.nUnits} unitats. El valor p global és ${pTxt(u.p1)}; tractar cada mesura com a independent (pseudoreplicació) hauria donat ${pTxt(u.p2)}, que exagera l'evidència.`)
    : T3(`Experimental units: ${u.nMeas} measurements were averaged into ${u.nUnits} units.`, `Unidades experimentales: ${u.nMeas} medidas se promediaron en ${u.nUnits} unidades.`, `Unitats experimentals: ${u.nMeas} mesures es van fer la mitjana en ${u.nUnits} unitats.`);
  $('notes').insertAdjacentHTML('afterbegin', `<div class="alert info"><b>ℹ</b><span>${esc(txt)}</span></div>`);
}
function renderResults() { renderResults0(); renderUnitNote(); }
function renderResults0() {
  const { j, ds, opts } = S.last; const two = j.kind === 'two', cat = j.kind === 'cat', paired = j.kind === 'paired', r = two ? j.cells : j.res, asm = r.assumptions || {};
  $('results').hidden = false; tools.clear();
  const effTxt = e => e ? ({ dz: "Cohen's dz", pes: 'partial η²', kendall: "Kendall's W", V: "Cramér's V" }[e.kind] || '') + ' = ' + X(e.value) : '';
  const chk = (ok, k, v, sub) => `<div class="c"><small>${k}</small><b>${v}</b><span class="badge ${ok ? '' : 'bad'}">${ok ? t('pass') : t('fail')}</span> <span class="note">${sub}</span></div>`;
  const omniCell = `<div class="c"><small>${t('chosen')}</small><b style="font-size:20px">${esc(trR(r.omnibus.name, lang))}</b><span class="note">${t('p')} = ${pTxt(r.omnibus.p)}</span></div>`, postCell = `<div class="c"><small>${t('posthoc')}</small><b style="font-size:20px">${esc(trR(r.posthoc_method, lang) || '—')}</b><span class="note">α = ${dec(opts.alpha)}</span></div>`;
  const effCell = `<div class="c"><small>${t('c_eff')}</small><b style="font-size:20px">${esc(effTxt(r.effect))}</b><span class="note">${t('eff_' + (r.effect || {}).kind)}</span></div>`;
  $('fourchecks').innerHTML = cat ? omniCell + effCell + postCell + `<div class="c"><small>N</small><b>${ds.n}</b><span class="note">${ds.groups.length} ${t('n_groups')} × ${ds.outcomes.length} ${t('n_outcomes')}</span></div>`
    : paired ? chk(asm.normal, t('c1_h'), 'p = ' + pTxt(asm.shapiro_p), t('shap_paired')) + effCell + omniCell + postCell
    : chk(asm.normal, t('c1_h'), 'p = ' + pTxt(asm.shapiro_p), 'Shapiro–Wilk') + chk(asm.equal_var, t('c2_h'), 'p = ' + pTxt(asm.levene_p), 'Brown–Forsythe') + omniCell + postCell;
  renderChartArea();
  const mainP = two ? (j.anova.find(x => x.term !== 'Residuals' && x.p != null) || {}).p : r.omnibus.p;
  const sig = mainP != null && mainP < opts.alpha;
  $('side').innerHTML = `<div class="k">${two ? t('t_anova2') : esc(trR(r.omnibus.name, lang))}</div><div class="big">${mainP == null ? '—' : (mainP < 0.001 ? '<' + dec('0.001') : dec(mainP.toFixed(3)))}</div><div class="tl ${sig ? '' : 'warn'}">p ${sig ? '< α' : '≥ α'} (${dec(opts.alpha)})</div><div class="k">${paired ? t('n_subj') : 'n'}</div><div class="big">${paired ? r.n_subjects : ds.n}</div><div class="tl">${ds.groups.length} ${paired ? t('n_conds') : t('n_groups')}</div><div class="k">${t('posthoc')}</div><div class="tl">${esc(trR(r.posthoc_method, lang) || '—')}</div>`;
  $('lettersnote').textContent = r.control ? t('stars_note') : t('letters_note');
  $('downloads').innerHTML = ['svg', 'png', 'pdf', 'r', 'rmd', 'csv', 'rep', 'sess'].map(k => `<button class="pill" data-dl="${k}" type="button">⬇ ${t('dl_' + k)}</button>`).join('') + `<button class="pill" data-dl="repdf" type="button">🖨 ${t('dl_repdf')}</button><button class="pill" data-dl="link" type="button">🔗 ${t('dl_link')}</button>`;
  document.querySelectorAll('#downloads [data-dl]').forEach(b => b.onclick = () => b.dataset.dl === 'link' ? shareLink() : b.dataset.dl === 'repdf' ? printReport() : askDownload(b.dataset.dl));
  let h = '';
  if (two) h += `<h3>${t('t_anova2')}</h3>` + tbl([{ h: t('term'), f: x => termName(x.term) }, { h: t('df'), n: 1, f: x => String(x.df) }, { h: t('ss'), n: 1, f: x => X(x.ss) }, { h: t('ms'), n: 1, f: x => X(x.ms) }, { h: t('F'), n: 1, f: x => X(x.F) }, { h: t('p'), n: 1, f: x => pTxt(x.p) }], j.anova);
  const letters = r.letters || {};
  if (cat) {
    const cells = arr(r.table), lut = {}; cells.forEach(c => { (lut[c.group] = lut[c.group] || {})[c.outcome] = c; });
    const pc = x => dec((100 * x).toFixed(1)) + '%', outs = arr(r.outcomes);
    h += `<h3>${t('t_cont')}</h3>` + tbl([{ h: t('g'), f: x => x + (letters[x] ? ' (' + letters[x] + ')' : '') }, ...outs.map(o => ({ h: o, n: 1, f: x => `${lut[x][o].count} (${pc(lut[x][o].prop)})` })), { h: t('total'), n: 1, f: x => lut[x][outs[0]].total }], arr(r.groups));
    h += `<h3>${t('t_props')}</h3>` + tbl([{ h: t('g'), f: x => x.group }, { h: t('outcome'), f: x => x.outcome }, { h: t('count'), n: 1, f: x => x.count }, { h: t('prop'), n: 1, f: x => pc(x.prop) }, { h: t('ci_w'), n: 1, f: x => `${pc(x.lo)} – ${pc(x.hi)}` }], cells);
  } else h += `<h3>${t('t_desc')}</h3>` + tbl([{ h: t('g'), f: x => x.group + ' ' + (letters[x.group] ? '(' + letters[x.group] + ')' : '') }, { h: t('n'), n: 1, f: x => x.n }, { h: t('mean'), n: 1, f: x => X(x.mean) }, { h: t('sd'), n: 1, f: x => X(x.sd) }, { h: t('sem'), n: 1, f: x => X(x.sem) }, { h: t('ci'), n: 1, f: x => `${X(x.ci95_low)}–${X(x.ci95_high)}` }, { h: t('median'), n: 1, f: x => X(x.median) }], arr(r.describe));
  const pairs = arr(r.pairs), hasDiff = pairs.some(x => x.diff != null);
  if (pairs.length) h += `<h3>${t('t_pairs')}</h3>` + tbl([{ h: t('a'), f: x => x.a }, { h: t('b'), f: x => x.b }, ...(hasDiff ? [{ h: t('diff'), n: 1, f: x => X(x.diff) }] : []), { h: t('padj'), n: 1, f: x => pTxt(x.p_adj) }], pairs);
  $('tables').innerHTML = h;
  const notes = arr(j.notes); $('notes').innerHTML = notes.length ? `<div class="alert warn"><b>${t('notes_h')}</b><ul>${notes.map(n => `<li>${esc(trR(n, lang))}</li>`).join('')}</ul></div>` : '';
  renderEditor(); setStep(3);
  const idLike = !cat && S.last.layout.mode === 'long' && !!(S.info.cols[S.last.layout.value] || {}).id;
  const ex = explain(j, ds, opts, lang, { valueName: !cat && S.last.layout.mode === 'long' ? S.info.names[S.last.layout.value] : t('y_default'), groupName: S.info.names[S.last.layout.group] || '', outcomeName: S.info.names[S.last.layout.outcome] || '', termName, tr: x => trR(x, lang), idLike });
  $('headline').textContent = ex.headline;
  $('xgrid').innerHTML = ex.items.map(i => `<div class="xcard ${i.tone}"><h4>${esc(i.title)}</h4><p>${esc(i.text)}</p></div>`).join('');
  const st = rState0();
  $('methods').textContent = st.methods; $('rcode').textContent = rc.script(st, lang);
  popResults();
}
function rState0() {
  const { j, ds, opts } = S.last;
  const st = { file: S.file, sheet: S.sheets[S.si].name, info: S.last.info, layout: S.last.layout, ds, opts, ylab: S.style.ylab ?? opts.ylab, xlab: S.style.xlab, order: S.style.order, chart: { type: S.chart, error: S.error, points: S.points } };
  st.kind = j.kind === 'one' ? 'one' : j.kind; st.methods = rc.methods(j, lang, opts.alpha, x => trR(x, lang), termName, { opts, outliers: S.last.prep && S.last.prep.excluded ? S.last.prep.outliers.length : 0 }); return st;
}

// ---------- stepper ----------
function setStep(n) { document.querySelectorAll('#stepper li').forEach(li => { const k = +li.dataset.s; li.classList.toggle('on', k === n); li.classList.toggle('done', k < n); }); }
document.querySelectorAll('#stepper li').forEach(li => li.onclick = () => { const k = +li.dataset.s; const target = k === 1 ? $('drop') : k === 2 ? $('config') : $('results'); if (target && !target.hidden) target.scrollIntoView({ behavior: 'smooth' }); });

// ---------- guided "what do you want to do" (right after the table) ----------
function renderNext() {
  const items = S.goal === 'cat' ? [['stack', 'chart:stack'], ['props', 'chart:props']] : [['see', 'chart:box'], ['bars', 'chart:bar'], ['shape', 'chart:violin'], ['norm', 'chart:qq'], ['pairs', 'chart:heatmap']];
  if (S.goal === 'two') items.push(['inter', 'chart:interaction']);
  items.push(['edit', 'edit'], ['methods', 'go:methods'], ['r', 'go:rcode']);
  $('nextgrid').innerHTML = items.map(([k, act]) => `<button type="button" class="nx" data-act="${act}"><small>${t('n_if')}</small><b>${esc(t('n_' + k))}</b><span>→ ${esc(t('n_do_' + k))}</span></button>`).join('');
}
function goAct(act) {
  const [kind, v] = act.split(':');
  if (kind === 'chart') { S.chart = availableCharts().includes(v) ? v : 'box'; renderChartArea(); $('charttabs').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  else if (kind === 'edit') { openEditor(true); $('stage').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  else $(v).scrollIntoView({ behavior: 'smooth', block: 'center' });
}
$('nextgrid').addEventListener('click', e => {
  const b = e.target.closest('.nx'); if (!b) return;
  if (S.last && !S.stale) goAct(b.dataset.act); else runAnalysis(() => { S.stale = false; goAct(b.dataset.act); });
});

// ---------- chart editor (docked panel next to the chart) ----------
function resetStyle() { S.style = { ...DEFAULT_STYLE, order: null, names: {}, hidden: [], xlab: null, ylab: null, pngScale: 3 }; }
function groupKeys() { const { j } = S.last, r = j.kind === 'two' ? j.cells : j.res, names = arrOf(r.order).length ? arrOf(r.order) : arrOf(r.describe).map(d => d.group), o = S.style.order; return o && o.length ? o.filter(k => names.includes(k)).concat(names.filter(k => !o.includes(k))) : names; }
function openEditor(on) {
  const ed = $('editor'); if (on === undefined) on = ed.hidden;
  ed.hidden = !on; $('stage').classList.toggle('editing', on); $('editbtn').setAttribute('aria-expanded', on); $('editbtn').classList.toggle('on', on);
  if (on && S.last) { histInit(); renderEditor(); }
}
$('editbtn').onclick = () => openEditor(); $('edclose').onclick = () => openEditor(false);
const PRESETS = { screen: null, nature1: { mm: 89, pt: 7 }, nature2: { mm: 183, pt: 7 }, cell1: { mm: 85, pt: 7 }, cell2: { mm: 174, pt: 7 }, pnas1: { mm: 87, pt: 8 }, pnas2: { mm: 178, pt: 8 } };
function applyPreset(k) {
  const st = S.style, P = PRESETS[k]; st.preset = k;
  if (!P) { Object.assign(st, { width: 640, mm: null, font: 12, height: 420, psize: 4.2, pngScale: 3 }); return; }
  const w = Math.round(P.mm * 96 / 25.4); Object.assign(st, { width: w, mm: P.mm, font: Math.round(P.pt * 96 / 72 * 10) / 10, height: Math.round(w * 0.72), psize: P.mm > 120 ? 3 : 2.4, pngScale: 300 / 96 });
}
function renderEditor() {
  if (!S.last || $('editor').hidden) return; histBtns();
  const st = S.style, m = chartModel();
  const row = (id, label, input) => `<label class="er" for="${id}"><span>${label}</span>${input}</label>`;
  const sld = (id, label, min, max, step, v) => `<label class="er sl" for="${id}"><span>${label}<output>${v}</output></span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
  const sec = (k, body) => `<section class="es"><p class="esh">${t(k)}</p>${body}</section>`;
  $('editbody').innerHTML =
    sec('sec_text', row('e_title', t('ed_title'), `<input type="text" id="e_title" value="${esc(st.title)}">`) + row('e_y', t('ylab'), `<input type="text" id="e_y" value="${esc(st.ylab ?? m.ylab)}">`) + row('e_x', t('ed_x'), `<input type="text" id="e_x" value="${esc(st.xlab ?? m.xlab)}">`) + sld('e_fs', t('ed_font'), 9, 18, 1, st.font)) +
    sec('sec_color', `<div class="colors">${row('e_pt', t('ed_ptcolor'), `<input type="color" id="e_pt" value="${st.ptColor}">`)}${row('e_fill', t('ed_fill'), `<input type="color" id="e_fill" value="${st.fill}">`)}</div>` + row('e_pal', t('ed_palette'), `<select id="e_pal">${Object.keys(PALS).map(k => `<option value="${k}" ${st.palette === k ? 'selected' : ''}>${t('pal_' + k)}</option>`).join('')}</select>`) + sld('e_po', t('ed_popacity'), 0.2, 1, 0.05, st.popacity)) +
    colorSection() +
    sec('sec_points', sld('e_ps', t('ed_psize'), 2, 8, 0.2, st.psize) + sld('e_h', t('ed_height'), 280, 620, 10, st.height)) +
    sec('sec_axis', `<div class="two"><input type="number" step="any" id="e_ymin" aria-label="${t('ed_ymin')}" placeholder="${t('ed_ymin')} (${t('ed_auto')})" value="${st.ymin ?? ''}"><input type="number" step="any" id="e_ymax" aria-label="${t('ed_ymax')}" placeholder="${t('ed_ymax')} (${t('ed_auto')})" value="${st.ymax ?? ''}"></div>`) +
    sec('sec_marks', row('e_marks', t('ed_marks'), `<select id="e_marks">${['letters', 'brackets', 'none'].map(k => `<option value="${k}" ${st.marks === k ? 'selected' : ''}>${t('mk_' + k)}</option>`).join('')}</select>`)) +
    sec('sec_journal', row('e_preset', t('ed_preset'), `<select id="e_preset">${Object.keys(PRESETS).map(k => `<option value="${k}" ${st.preset === k ? 'selected' : ''}>${t('pr_' + k)}</option>`).join('')}</select>`) + `<p class="note">${t('pr_hint')}</p>`) +
    sec('sec_show', `<div class="toggles"><label><input type="checkbox" id="e_grid" ${st.grid ? 'checked' : ''}> ${t('ed_grid')}</label><label><input type="checkbox" id="e_mean" ${st.mean ? 'checked' : ''}> ${t('ed_mean')}</label></div>`) +
    sec('ed_groups', '<div class="glist" id="glist"></div>') +
    `<div class="erow"><button type="button" class="pill small" id="e_reset">${t('ed_reset')}</button></div><p class="note" id="ednote">${t(S.chart === 'r' ? 'ed_r' : 'ed_note')}</p>`;
  renderGroupList();
}
function colorKeysNow() { const { j } = S.last, m = chartModel(); return j.kind === 'cat' ? m.cat.outcomes : j.kind === 'two' ? m.levelsA : m.groups.map(g => g.key); }
function colorSection() {
  const { j } = S.last; if (S.chart === 'heatmap' || S.chart === 'r' || (j.kind === 'two' && S.chart !== 'facet')) return '';
  const pal = PALS[S.style.palette] || PALS.whiskers, keys = colorKeysNow(), st = S.style.colors || {};
  const cur = (k, i) => { const c = st[k] || (['box', 'violin', 'bar', 'interval'].includes(S.chart) && j.kind !== 'cat' ? S.style.ptColor : pal[i % pal.length]); return /^#[0-9a-f]{6}$/i.test(c) ? c : '#1d4ed8'; };
  return `<section class="es"><p class="esh">${t('ed_gcolors')}</p><div class="gcols">${keys.map((k, i) => `<label class="gc" title="${esc(k)}"><input type="color" class="gcol" data-k="${esc(k)}" value="${cur(k, i)}" aria-label="${esc(t('ed_gcolors') + ': ' + k)}"><span>${esc(k)}</span></label>`).join('')}</div><button type="button" class="pill small" id="e_gcreset">${t('ed_gcreset')}</button></section>`;
}
// undo / redo of the chart editor: snapshots of the whole style object
const HIST = { past: [], future: [], last: '', timer: 0 };
function histInit() { HIST.past = []; HIST.future = []; HIST.last = JSON.stringify(S.style); clearTimeout(HIST.timer); histBtns(); }
function histPush() { clearTimeout(HIST.timer); const cur = JSON.stringify(S.style); if (cur === HIST.last) return; HIST.past.push(HIST.last); if (HIST.past.length > 60) HIST.past.shift(); HIST.future = []; HIST.last = cur; histBtns(); }
const histSoon = () => { clearTimeout(HIST.timer); HIST.timer = setTimeout(histPush, 350); };
function histGo(dir) { histPush(); const from = dir < 0 ? HIST.past : HIST.future, to = dir < 0 ? HIST.future : HIST.past; if (!from.length) return; to.push(HIST.last); HIST.last = from.pop(); S.style = JSON.parse(HIST.last); if (S.last) { renderEditor(); renderChartArea(); } histBtns(); }
function histBtns() { const u = $('edundo'), r = $('edredo'); if (u) { u.disabled = !HIST.past.length; u.title = u.ariaLabel = t('ed_undo'); } if (r) { r.disabled = !HIST.future.length; r.title = r.ariaLabel = t('ed_redo'); } }
function renderGroupList() {
  const keys = groupKeys(), st = S.style;
  $('glist').innerHTML = keys.map((k, i) => `<div class="grow" data-k="${esc(k)}"><input type="checkbox" class="gshow" ${st.hidden.includes(k) ? '' : 'checked'} title="${t('ed_show')}" aria-label="${t('ed_show')}"><input type="text" class="gname" value="${esc(st.names[k] ?? k)}" aria-label="${esc(k)}"><button type="button" class="mv" data-d="-1" ${i === 0 ? 'disabled' : ''} title="${t('ed_up')}" aria-label="${t('ed_up')}">↑</button><button type="button" class="mv" data-d="1" ${i === keys.length - 1 ? 'disabled' : ''} title="${t('ed_down')}" aria-label="${t('ed_down')}">↓</button></div>`).join('');
}
let editRaf = 0; const redraw = () => { cancelAnimationFrame(editRaf); editRaf = requestAnimationFrame(() => { if (S.last) renderChartArea(); }); };
$('editbody').addEventListener('input', e => {
  const id = e.target.id, st = S.style, v = e.target.value, num = x => x === '' ? null : +x;
  if (e.target.type === 'range') { const o = e.target.closest('label').querySelector('output'); if (o) o.textContent = v; }
  if (id === 'e_title') st.title = v; else if (id === 'e_y') st.ylab = v; else if (id === 'e_x') st.xlab = v;
  else if (id === 'e_pt') st.ptColor = v; else if (id === 'e_fill') st.fill = v; else if (id === 'e_pal') st.palette = v;
  else if (id === 'e_ps') st.psize = +v; else if (id === 'e_po') st.popacity = +v; else if (id === 'e_fs') st.font = +v; else if (id === 'e_h') st.height = +v;
  else if (id === 'e_ymin') st.ymin = num(v); else if (id === 'e_ymax') st.ymax = num(v);
  else if (id === 'e_grid') st.grid = e.target.checked; else if (id === 'e_marks') st.marks = v; else if (id === 'e_preset') { applyPreset(v); renderEditor(); } else if (id === 'e_mean') st.mean = e.target.checked;
  else if (e.target.classList.contains('gname')) st.names[e.target.closest('.grow').dataset.k] = v;
  else if (e.target.classList.contains('gcol')) { (st.colors = st.colors || {})[e.target.dataset.k] = v; }
  else if (e.target.classList.contains('gshow')) { const k = e.target.closest('.grow').dataset.k, vis = groupKeys().filter(x => !st.hidden.includes(x)); if (!e.target.checked && vis.length <= 1) { e.target.checked = true; return; } st.hidden = e.target.checked ? st.hidden.filter(x => x !== k) : st.hidden.concat(k); }
  else return;
  redraw(); histSoon();
});
$('editbody').addEventListener('click', e => {
  if (e.target.id === 'e_gcreset') { histPush(); delete S.style.colors; renderEditor(); redraw(); histPush(); return; }
  if (e.target.id === 'e_reset') { histPush(); resetStyle(); renderEditor(); redraw(); histPush(); return; }
  const mv = e.target.closest('.mv'); if (!mv || mv.disabled) return;
  const keys = groupKeys(), k = mv.closest('.grow').dataset.k, i = keys.indexOf(k), d = +mv.dataset.d, j = i + d;
  if (j < 0 || j >= keys.length) return; [keys[i], keys[j]] = [keys[j], keys[i]]; S.style.order = keys; renderGroupList(); redraw(); histPush();
});

// ---------- full screen / zoom ----------
let zoom = 1;
function updateAr() { const sv = $('plot').querySelector('svg'); if (!sv) return; const vb = sv.viewBox && sv.viewBox.baseVal; const ar = vb && vb.height ? vb.width / vb.height : (sv.width.baseVal.value / sv.height.baseVal.value || 1.8); $('resultcard').style.setProperty('--ar', ar.toFixed(4)); }
function setZoom(z) { zoom = Math.min(4, Math.max(0.5, z)); $('resultcard').style.setProperty('--zoom', zoom); $('zlabel').textContent = Math.round(zoom * 100) + '%'; }
function fullscreen(on) {
  const rc_ = $('resultcard'); if (on === undefined) on = !rc_.classList.contains('full');
  rc_.classList.toggle('full', on); if (on) updateAr(); document.body.classList.toggle('noscroll', on); $('results').classList.toggle('nofx', on); setZoom(1); hideTip();
  if (on) $('fsclose').focus(); else $('fsbtn').focus();
}
$('fsbtn').onclick = () => fullscreen(true); $('fsclose').onclick = () => fullscreen(false);
$('zin').onclick = () => setZoom(zoom * 1.25); $('zout').onclick = () => setZoom(zoom / 1.25); $('zfit').onclick = () => setZoom(1);
$('plot').addEventListener('dblclick', () => fullscreen());
$('plot').addEventListener('wheel', e => { if ($('resultcard').classList.contains('full') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); } }, { passive: false });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('gallery').hidden) closeGallery(); else if (!$('dlmodal').hidden) closeDl(); else if ($('resultcard').classList.contains('full')) fullscreen(false); } });

// ---------- downloads ----------
function save(name, data, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
const DL = { svg: ['svg', () => `whiskers-${S.chart}`], png: ['png', () => `whiskers-${S.chart}`], r: ['R', () => 'whiskers'], rmd: ['Rmd', () => 'whiskers-analysis'], csv: ['csv', () => 'whiskers-tables'], pdf: ['pdf', () => `whiskers-${S.chart}`], sess: ['json', () => 'whiskers-session'], rep: ['html', () => 'whiskers-report'], bcsv: ['csv', () => 'whiskers-batch'] };
let dlKind = null; S.dlNames = {};
const defName = k => tools.active() ? ({ svg: tools.baseName(), png: tools.baseName(), pdf: tools.baseName(), csv: tools.baseName() + '-tables', r: tools.baseName() + '-script' }[k] || DL[k][1]()) : DL[k][1]();
function cleanName(v, kind) { let n = String(v || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim().replace(/^\.+/, ''); const ext = '.' + DL[kind][0].toLowerCase(); if (n.toLowerCase().endsWith(ext)) n = n.slice(0, -ext.length).trim(); return n || defName(kind); }
function askDownload(kind) {
  dlKind = kind; const [ext, def] = DL[kind];
  $('dlh').textContent = t('dl_title').replace('{what}', t('dl_' + kind));
  $('dlname').value = defName(kind); $('dlext').textContent = '.' + ext;
  const isPng = kind === 'png'; $('dlscalewrap').hidden = !isPng;
  if (isPng) $('dlscale').innerHTML = S.style.mm ? [300, 600].map(d => `<option value="${d / 96}" ${Math.abs(S.style.pngScale - d / 96) < 0.01 ? 'selected' : ''}>${d} dpi</option>`).join('') : [1, 2, 3, 4].map(k => `<option value="${k}" ${+S.style.pngScale === k ? 'selected' : ''}>${k}×</option>`).join('');
  $('dlmodal').hidden = false; $('dlname').focus(); $('dlname').select();
}
function closeDl() { $('dlmodal').hidden = true; dlKind = null; }
$('dlcancel').onclick = closeDl; $('opengal').onclick = openGallery; $('galclose').onclick = closeGallery; $('gallery').addEventListener('mousedown', e => { if (e.target.id === 'gallery') closeGallery(); });
$('dlmodal').addEventListener('mousedown', e => { if (e.target.id === 'dlmodal') closeDl(); });
$('dlname').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('dlok').click(); } });
$('dlok').onclick = () => { if (!dlKind) return; const k = dlKind, n = cleanName($('dlname').value, k); if (k === 'png') S.style.pngScale = +$('dlscale').value; closeDl(); download(k, n); };
const loadScript = src => new Promise((ok, no) => { if (document.querySelector(`script[data-v="${src}"]`)) return ok(); const e = document.createElement('script'); e.src = src; e.dataset.v = src; e.onload = ok; e.onerror = () => no(new Error('Could not load ' + src)); document.head.appendChild(e); });
async function savePdf(base, svgText) {   // vector PDF: the same SVG, page sized to the chart (journal presets keep their millimetres)
  await loadScript('vendor/jspdf.umd.min.js'); await loadScript('vendor/svg2pdf.umd.min.js');
  const doc0 = new DOMParser().parseFromString(svgText.replace(/^<\?xml[^>]*\?>\s*/, ''), 'image/svg+xml'), el = doc0.documentElement, vb = el.getAttribute('viewBox').split(/\s+/).map(Number);
  const wpt = S.style.mm ? S.style.mm * 72 / 25.4 : vb[2] * 0.75, hpt = wpt * vb[3] / vb[2];
  el.setAttribute('width', vb[2]); el.setAttribute('height', vb[3]);
  const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-9999px;top:0'; host.appendChild(document.importNode(el, true)); document.body.appendChild(host);
  try {
    const { jsPDF } = window.jspdf, pdf = new jsPDF({ unit: 'pt', format: [wpt, hpt], orientation: wpt >= hpt ? 'l' : 'p', compress: true });
    await pdf.svg(host.firstChild, { x: 0, y: 0, width: wpt, height: hpt }); pdf.save(`${base}.pdf`);
  } finally { host.remove(); }
}
async function download(kind, base) {
  base = base || defName(kind);
  if (tools.active() && ['svg', 'png', 'pdf', 'csv', 'r'].includes(kind)) return downloadTool(kind, base);
  if (kind === 'bcsv') { const rows = [[t('col'), 'n', t('chosen'), 'statistic', 'p', 'q_BH', 'highest', 'lowest', 'significant'], ...arr(S.batch.j.table).map(r => [r.column, r.n, r.test, r.stat, r.p, r.q, r.highest, r.lowest, r.significant])]; return save(`${base}.csv`, '﻿' + rows.map(r => r.map(tools.csvCell).join(',')).join('\n'), 'text/csv'); }
  if (kind === 'sess') return save(`${base}.json`, ses.stringify(snapshot()), 'application/json');
  if (kind === 'rep') return save(`${base}.html`, reportHtml(), 'text/html');
  if (kind === 'r') return save(`${base}.R`, await (await fetch('r/whiskers.R')).text(), 'text/plain');
  const { j } = S.last, st = rState0();
  const svgText = S.curSvg || j.svg;
  if (kind === 'svg') save(`${base}.svg`, svgText, 'image/svg+xml');
  else if (kind === 'pdf') await savePdf(base, svgText);
  else if (kind === 'png') {
    const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' })), img = new Image();
    img.onload = () => { const k = +S.style.pngScale || 3, c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); c.toBlob(b => save(`${base}.png`, b, 'image/png')); URL.revokeObjectURL(url); };
    img.src = url;
  }
  else if (kind === 'r') save(`${base}.R`, await (await fetch('r/whiskers.R')).text(), 'text/plain');
  else if (kind === 'rmd') save(`${base}.Rmd`, rc.rmd(st, lang), 'text/plain');
  else if (kind === 'csv') {
    const r = j.kind === 'two' ? j.cells : j.res, L = r.letters || {};
    const rows = j.kind === 'cat' ? [[t('csv_group'), t('outcome'), t('count'), t('total'), t('prop'), 'ci95_low', 'ci95_high', t('csv_letter')], ...arr(r.table).map(x => [x.group, x.outcome, x.count, x.total, x.prop, x.lo, x.hi, L[x.group] || ''])] : [[t('csv_group'), 'n', t('mean'), t('sd'), t('sem'), 'ci95_low', 'ci95_high', t('median'), t('csv_letter')], ...arr(r.describe).map(x => [x.group, x.n, x.mean, x.sd, x.sem, x.ci95_low, x.ci95_high, x.median, L[x.group] || ''])];
    rows.push([]); rows.push([t('a'), t('b'), t('diff'), t('padj')]); arr(r.pairs).forEach(p => rows.push([p.a, p.b, p.diff, p.p_adj]));
    save(`${base}.csv`, '﻿' + rows.map(r => r.map(tools.csvCell).join(',')).join('\n'), 'text/csv');
  }
}
async function downloadTool(kind, base) {
  if (kind === 'csv') return save(`${base}.csv`, tools.csvText(), 'text/csv');
  if (kind === 'r') return save(`${base}.R`, `# Whiskers · ${new Date().toISOString().slice(0, 10)}\n# Needs whiskers.R next to this script (download it from the app: R script of any analysis, or the r/ folder of the site).\n` + tools.script(), 'text/plain');
  const svgText = S.curSvg;
  if (kind === 'svg') save(`${base}.svg`, svgText, 'image/svg+xml');
  else if (kind === 'pdf') await savePdf(base, svgText);
  else {
    const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' })), img = new Image();
    img.onload = () => { const k = +S.style.pngScale || 3, c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); c.toBlob(b => save(`${base}.png`, b, 'image/png')); URL.revokeObjectURL(url); };
    img.src = url;
  }
}
async function copy(id, btn) { try { await navigator.clipboard.writeText($(id).textContent); const o = btn.textContent; btn.textContent = t('copied'); setTimeout(() => btn.textContent = t('copy'), 1200); } catch {} }

// ---------- wiring ----------
$('lang').onclick = () => { lang = lang === 'en' ? 'es' : lang === 'es' ? 'ca' : 'en'; try { localStorage.setItem('wh_lang', lang); } catch {} applyLang(); };
$('file').onchange = e => { const f = e.target.files[0]; if (f) loadFile(f); e.target.value = ''; };   // reset so choosing the same file again (after editing it) still fires
const drop = $('drop');
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) loadFile(f); });
$('usepaste').onclick = () => { showErr(''); try { setSheets([{ name: 'Pasted', data: parseDelimited($('paste').value) }], null); } catch (e) { showErr(t('err_load') + (e.message || e)); } };
$('example').onclick = () => { showErr(''); setSheets([{ name: t('example_name'), data: exampleData() }], null); S.example = true; S.ylab = t('example_y'); renderForm(); $('analyze').scrollIntoView({ behavior: 'smooth' }); };
$('run').onclick = () => runAnalysis();
$('tcopym').onclick = e => copy('tmethods', e.target); $('tcopyr').onclick = e => copy('trcode', e.target); $('copyb').onclick = e => copy('brcode', e.target); $('copymethods').onclick = e => copy('methods', e.target); $('copyr').onclick = e => copy('rcode', e.target);
// tabs and tooltip
$('charttabs').addEventListener('click', e => { const b = e.target.closest('[data-chart]'); if (b && S.last) { S.chart = b.dataset.chart; renderChartArea(); if (!$('editor').hidden) renderEditor(); } });
$('edundo').onclick = () => histGo(-1); $('edredo').onclick = () => histGo(1);
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || $('editor').hidden || !S.last) return; const k = e.key.toLowerCase(), tg = e.target;
  if ((k !== 'z' && k !== 'y') || (tg && (tg.tagName === 'TEXTAREA' || (tg.tagName === 'INPUT' && ['text', 'number'].includes(tg.type))))) return;
  e.preventDefault(); histGo(k === 'y' || e.shiftKey ? 1 : -1);
});
const tip = $('tip'); let hot = null, hotRoot = null;
function setHot(g) { hot = g; const sv = (hotRoot || $('plot')).querySelector('svg'); if (sv) sv.querySelectorAll('[data-g]').forEach(n => n.classList.toggle('dim', g != null && n.dataset.g !== g)); }
function hideTip() { tip.hidden = true; if (hot != null) setHot(null); }
function showTip(el, e) {
  const lines = el.dataset.tip.split('\n'); tip.innerHTML = `<b>${esc(lines[0])}</b>` + lines.slice(1).map(l => `<span>${esc(l)}</span>`).join(''); tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight; let x = e.clientX + 16, y = e.clientY + 16;
  if (x + w > innerWidth - 8) x = e.clientX - w - 16; if (y + h > innerHeight - 8) y = e.clientY - h - 16;
  tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, y) + 'px';
  const g = el.dataset.g ?? null; if (g !== hot) setHot(g);
}
for (const plotEl of [$('plot'), $('tplot'), $('powerbox')]) {
  ['pointermove', 'pointerdown'].forEach(ev => plotEl.addEventListener(ev, e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) { hotRoot = el.closest('.plot') || plotEl; showTip(el, e); } else hideTip(); }));
  plotEl.addEventListener('pointerleave', hideTip);
}
window.__whiskers = { S, runAnalysis, tools };
$('sessfile').onchange = async e => { const f = e.target.files[0]; if (f) { try { showErr(''); await restore(ses.parse(await f.text())); } catch (err) { showErr(t('sess_bad')); } } e.target.value = ''; };
tools.init({ S, lang: () => lang, t, showErr, errText, saveFile: (n, d, ty) => save(n, d, ty), dlClick: k => k === 'link' ? shareLink() : k === 'repdf' ? printReport() : askDownload(k) });
initFx();
applyLang(); bootR();
if (location.hash.startsWith('#s=')) ses.unpack(location.hash.slice(3)).then(o => restore(o)).catch(() => showErr(t('sess_bad')));

// offline support (needs https or localhost)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) navigator.serviceWorker.register('sw.js').catch(() => {});
