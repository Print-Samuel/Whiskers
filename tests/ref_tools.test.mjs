// Reference checks for R/tools.R against independent implementations (numpy / scipy / statsmodels / lifelines; tests/make_fixtures_tools.py).
import { WebR } from 'webr'; import fs from 'fs';
const webR = new WebR({ interactive: false }); await webR.init();
for (const f of ['cld.R', 'stats.R', 'more.R', 'tools.R', 'plots.R', 'json.R', 'api.R']) { await webR.FS.writeFile('/tmp/' + f, new TextEncoder().encode(fs.readFileSync('R/' + f, 'utf8'))); await webR.evalRVoid(`source('/tmp/${f}')`); }
const F = JSON.parse(fs.readFileSync('tests/fixtures/ref_tools.json', 'utf8'));
let n = 0, bad = 0;
const chk = (nm, a, b, tol) => { n++; if (!(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)))) { bad++; console.log('FAIL', nm, 'got', a, 'expected', b); } };
const J = async code => JSON.parse(await webR.evalRString(code));
const vec = (x, q) => `c(${x.map(v => q ? `'${v}'` : v).join(',')})`;
const arr = x => [].concat(x);
// ---- regression ----
for (const [i, c] of F.regress.entries()) {
  const r = await J(`wh_json(wh_regress_core(${vec(c.x)}, ${vec(c.y)}, NULL, 0.05, ${c.deg}))`), t = `regress ${i}`;
  arr(r.coef).forEach((k, j) => { chk(`${t} coef ${j}`, k.estimate, c.coef[j], 1e-8); chk(`${t} se ${j}`, k.se, c.se[j], 1e-8); chk(`${t} p ${j}`, k.p, c.p[j], 1e-7); chk(`${t} lo ${j}`, k.lo, c.lo[j], 1e-8); chk(`${t} hi ${j}`, k.hi, c.hi[j], 1e-8); });
  chk(t + ' r2', r.r2, c.r2, 1e-9); chk(t + ' adj r2', r.adj_r2, c.adj, 1e-9); chk(t + ' F', r.F, c.F, 1e-8); chk(t + ' F p', r.p, c.Fp, 1e-7); chk(t + ' sigma', r.sigma, c.sigma, 1e-9);
  chk(t + ' shapiro', r.shapiro_p, c.shapiro, 1e-6); chk(t + ' Breusch-Pagan', r.bp_p, c.bp_p, 1e-7);
  arr(r.curve).forEach((k, j) => { chk(`${t} fit ${j}`, k.fit, c.fit[j], 1e-8); chk(`${t} ci lo ${j}`, k.lo, c.clo[j], 1e-8); chk(`${t} ci hi ${j}`, k.hi, c.chi[j], 1e-8); chk(`${t} pred lo ${j}`, k.plo, c.plo[j], 1e-8); chk(`${t} pred hi ${j}`, k.phi, c.phi[j], 1e-8); });
  if (c.deg === 1) { chk(t + ' pearson r', r.pearson.r, c.r, 1e-9); chk(t + ' pearson p', r.pearson.p, c.r_p, 1e-7); chk(t + ' r CI lo', r.pearson.lo, c.r_lo, 1e-7); chk(t + ' r CI hi', r.pearson.hi, c.r_hi, 1e-7); chk(t + ' spearman', r.spearman.rho, c.rho, 1e-9); chk(t + ' spearman p', r.spearman.p, c.rho_p, 1e-6); }
}
for (const [i, c] of F.ancova.entries()) {
  const r = await J(`wh_json(wh_regress_core(${vec(c.x)}, ${vec(c.y)}, ${vec(c.g, 1)}, 0.05, 1))`), t = `ancova ${i}`;
  chk(t + ' interaction F', r.interaction.F, c.int_F, 1e-7); chk(t + ' interaction p', r.interaction.p, c.int_p, 1e-6); chk(t + ' group F', r.groupeffect.F, c.grp_F, 1e-7); chk(t + ' group p', r.groupeffect.p, c.grp_p, 1e-6);
  arr(r.groups).forEach((g, j) => chk(`${t} slope ${j}`, g.slope, c.slopes[j], 1e-9));
  arr(r.slope_pairs).forEach((p, j) => { chk(`${t} pair diff ${j}`, p.diff, c.pairs[j].diff, 1e-8); chk(`${t} pair se ${j}`, p.se, c.pairs[j].se, 1e-8); chk(`${t} pair p Holm ${j}`, p.p_adj, c.pairs[j].p_adj, 1e-6); });
}
// ---- dose-response (scipy curve_fit / least_squares; profile interval by brentq) ----
for (const [i, c] of F.dose.entries()) {
  const r = await J(`wh_json(wh_dose_core(${vec(c.x)}, ${vec(c.y)}, NULL, 0.05))`), g = arr(r.groups)[0], t = `dose ${i}`;
  chk(t + ' EC50', g.ec50, c.ec50, 1e-5); chk(t + ' hill', g.hill, c.hill, 1e-4); chk(t + ' top', g.top, c.a1, 1e-5); chk(t + ' bottom', g.bottom, c.a2, 1e-5); chk(t + ' RSS', g.rss, c.rss, 1e-7);
  chk(t + ' EC50 lo (profile)', g.ec50_lo, c.lo, 2e-3); chk(t + ' EC50 hi (profile)', g.ec50_hi, c.hi, 2e-3);
}
for (const [i, c] of F.dose_groups.entries()) {
  const r = await J(`wh_json(wh_dose_core(${vec(c.x)}, ${vec(c.y)}, ${vec(c.g, 1)}, 0.05, NA, NA, 'A'))`), t = `dose groups ${i}`;
  arr(r.groups).forEach((g, j) => chk(`${t} EC50 ${j}`, g.ec50, c.ec[j], 1e-4));
  chk(t + ' same-EC50 F', r.same_ec50.F, c.F, 1e-3); chk(t + ' same-EC50 p', r.same_ec50.p, c.p, 1e-3);
  const q = arr(r.ratios)[0]; chk(t + ' ratio', q.ratio, c.ratio, 1e-4); chk(t + ' ratio lo', q.lo, c.rlo, 2e-3); chk(t + ' ratio hi', q.hi, c.rhi, 2e-3); chk(t + ' ratio p', q.p, c.rp, 1e-3);
}
// ---- qPCR ----
for (const [i, c] of F.qpcr.entries()) {
  const eff = Object.keys(c.eff).length ? `c(${Object.entries(c.eff).map(([k, v]) => `${k} = ${v}`).join(',')})` : 'NULL';
  const r = await J(`wh_json(wh_qpcr_core(${vec(c.rows.map(x => x[0]), 1)}, ${vec(c.rows.map(x => x[1]), 1)}, ${vec(c.rows.map(x => x[2]), 1)}, ${vec(c.rows.map(x => x[3]))}, ${vec(c.refs, 1)}, '${c.control}', ${eff}))`), t = `qpcr ${i}`;
  const tab = arr(r.table);
  for (const e of c.res) {
    const row = tab.find(x => x.gene === e.gene && x.group === e.group); chk(`${t} ${e.gene}/${e.group} fold`, row.fold, e.fold, 1e-8); chk(`${t} ${e.gene}/${e.group} fold lo`, row.fold_lo, e.lo, 1e-7); chk(`${t} ${e.gene}/${e.group} fold hi`, row.fold_hi, e.hi, 1e-7);
    chk(`${t} ${e.gene}/${e.group} ddCt`, row.ddct, e.ddct, 1e-8); chk(`${t} ${e.gene}/${e.group} mean dCt`, row.mean_dct, e.mean_dct, 1e-8);
    if (e.welch_p != null && r.tests && arr(r.tests).find(x => x.gene === e.gene).test.startsWith('Welch')) chk(`${t} ${e.gene} Welch p`, row.p, e.welch_p, 1e-7);
  }
}
// ---- survival (lifelines) ----
for (const [i, c] of F.survival.entries()) {
  const r = await J(`wh_json(wh_survival_core(${vec(c.time)}, ${vec(c.event)}, ${vec(c.g, 1)}, 0.05))`), t = `survival ${i}`;
  for (const [l, ref] of Object.entries(c.groups)) {
    const steps = arr(r.curves[l].steps), tab = arr(r.groups).find(x => x.group === l);
    for (const s of steps) { if (s.n_event === 0) continue; const k = ref.times.findIndex(v => Math.abs(v - s.time) < 1e-9); chk(`${t} ${l} S(${s.time})`, s.surv, ref.surv[k], 1e-9); chk(`${t} ${l} lo(${s.time})`, s.lo, ref.lo[k], 1e-7); chk(`${t} ${l} hi(${s.time})`, s.hi, ref.hi[k], 1e-7); }
    [['median_lo', 0], ['median_hi', 1]].forEach(([key, ix]) => { const e = ref.med_ci[ix]; if (Number.isFinite(e)) chk(`${t} ${l} ${key} (lifelines median CI)`, tab[key], e, 1e-9); else { n++; if (tab[key] != null) { bad++; console.log('FAIL', t, l, key, 'should be not reached'); } } });
    const tie = ref.surv.findIndex(v => Math.abs(v - 0.5) < 1e-9);
    if (tie >= 0) { const nxt = ref.surv.findIndex((v, k) => k > tie && v < 0.5 - 1e-9); chk(`${t} ${l} median (S = 0.5 exactly: midpoint)`, tab.median, (ref.times[tie] + ref.times[nxt]) / 2, 1e-9); }
    else if (Number.isFinite(ref.median)) chk(`${t} ${l} median`, tab.median, ref.median, 1e-9); else { n++; if (tab.median !== null) { bad++; console.log('FAIL', t, l, 'median should be undefined'); } }
  }
  chk(t + ' log-rank chi2', r.logrank.chi2, c.chi2, 1e-7); chk(t + ' log-rank p', r.logrank.p, c.p, 1e-6);
}
// ---- power (statsmodels; the formulas of G*Power / R for proportions and correlations) ----
for (const [i, c] of F.power.entries()) {
  const t = `power ${i} ${c.kind}`;
  if (c.kind === 't2' || c.kind === 't1') { const r = await J(`wh_json(wh_power_core('${c.kind}', NA, ${c.power}, ${c.effect}))`); chk(t + ' n', r.n, c.n, 1e-4); }
  if (c.kind === 'anova') { const r = await J(`wh_json(wh_power_core('anova', NA, ${c.power}, ${c.effect}, 0.05, ${c.k}))`); chk(t + ' n per group', r.n, c.n, 1e-4); }
  if (c.kind === 't2_power') { const r = await J(`wh_json(wh_power_core('t2', ${c.n_given}, NA, ${c.effect}))`); chk(t + ' power', r.power, c.power, 1e-8); }
  if (c.kind === 'anova_power') { const r = await J(`wh_json(wh_power_core('anova', ${c.n_given}, NA, ${c.effect}, 0.05, ${c.k}))`); chk(t + ' power', r.power, c.power, 1e-6); }
  if (c.kind === 'prop') { const r = await J(`wh_json(wh_power_core('prop', NA, ${c.power}, NA, 0.05, 2, 2, ${c.p1}, ${c.p2}))`); chk(t + ' n', r.n, c.n, 5e-3); }   // R's power.prop.test uses the same normal formula
  if (c.kind === 'corr') { const r = await J(`wh_json(wh_power_core('corr', NA, ${c.power}, ${c.effect}))`); chk(t + ' n', r.n, c.n, 1e-4); }
}
console.log(`${n - bad} of ${n} reference checks agree${bad ? ' — ' + bad + ' FAILED' : ''}`);
process.exit(bad ? 1 : 0);
