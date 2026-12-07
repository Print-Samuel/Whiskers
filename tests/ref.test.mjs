// Reference values computed independently with scipy / pingouin / statsmodels (see tests/fixtures/ref_*.json).
import { WebR } from 'webr'; import fs from 'fs';
const webR = new WebR({ interactive: false }); await webR.init();
for (const f of ['cld.R', 'stats.R', 'more.R', 'tools.R', 'plots.R', 'json.R', 'api.R']) { await webR.FS.writeFile('/tmp/' + f, new TextEncoder().encode(fs.readFileSync('R/' + f, 'utf8'))); await webR.evalRVoid(`source('/tmp/${f}')`); }
const load = n => JSON.parse(fs.readFileSync(`tests/fixtures/ref_${n}.json`, 'utf8'));
let n = 0, bad = 0;
const chk = (nm, a, b, tol) => { n++; if (!(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)))) { bad++; console.log('FAIL', nm, 'got', a, 'expected', b); } };
const J = async code => JSON.parse(await webR.evalRString(code));
const vec = (x, q) => `c(${x.map(v => q ? `'${v}'` : v).join(',')})`;
for (const [i, c] of load('dunnett').entries()) {   // scipy.stats.dunnett, two-sided (its own tolerance is about 1e-4)
  const r = await J(`r <- dunnett_test(${vec(c.y)}, ${vec(c.g, 1)}, 'G0'); wh_json(list(p = r$p_adj))`);
  [].concat(r.p).forEach((p, j) => chk(`dunnett ${i}/${j}`, p, c.p[j], 6e-4));
}
for (const [ci, c] of load('paired').entries()) {   // scipy.stats + pingouin.rm_anova (Greenhouse-Geisser) + statsmodels
  const base = `d <- data.frame(id = ${vec(c.id, 1)}, g = ${vec(c.g, 1)}, y = ${vec(c.y)})`;
  const run = test => J(`${base}; r <- compare_paired(d, 'y', 'g', 'id', test = '${test}'); wh_json(list(p = r$omnibus$p, stat = r$omnibus$stat, eps = if (is.null(r$omnibus$eps)) 0 else r$omnibus$eps, shapiro = r$assumptions$shapiro_p, pairs = r$pairs$p_adj, pes = r$effect$value))`);
  const tag = `paired ${ci} k=${c.k}`;
  if (c.k === 2) { const t = await run('parametric'), w = await run('rank'); chk(tag + ' t p', t.p, c.t_p, 1e-9); chk(tag + ' t', t.stat, c.t_stat, 1e-9); chk(tag + ' wilcoxon p', w.p, c.w_p, 1e-6); chk(tag + ' shapiro', t.shapiro, c.shapiro, 1e-6); }
  else {
    const a = await run('parametric'), f = await run('rank');
    chk(tag + ' RM F', a.stat, c.rm_F, 1e-6); chk(tag + ' RM p GG', a.p, c.rm_p_gg, 1e-5); chk(tag + ' eps', a.eps, c.rm_eps, 1e-6); chk(tag + ' partial eta2', a.pes, c.rm_pes, 1e-6);
    chk(tag + ' friedman p', f.p, c.fr_p, 1e-8); chk(tag + ' friedman chi2', f.stat, c.fr_stat, 1e-8); chk(tag + ' shapiro', a.shapiro, c.shapiro, 1e-6);
    [].concat(a.pairs).forEach((p, j) => chk(tag + ' paired t Holm ' + j, p, c.pw_t_holm[j], 1e-8));
    if (ci !== 4) [].concat(f.pairs).forEach((p, j) => chk(tag + ' wilcoxon Holm ' + j, p, c.pw_w_holm[j], 1e-6));   // case 4 has ties: R applies the continuity correction, scipy's default does not
  }
}
for (const [ci, c] of load('categorical').entries()) {   // scipy.stats.chi2_contingency / fisher_exact / association
  const r = await J(`r <- compare_categorical(${vec(c.g, 1)}, ${vec(c.o, 1)}); wh_json(list(name = r$omnibus$name, p = r$omnibus$p, stat = r$omnibus$stat, V = r$effect$value, pairs = r$pairs$p_adj))`);
  const tag = `categorical ${ci} ${c.r}x${c.c}`; chk(tag + ' Cramer V', r.V, c.V, 1e-6);
  if (c.use_chi) { chk(tag + ' picked chi-square', /chi/i.test(r.name) ? 0 : 1, 0, 0); chk(tag + ' chi p', r.p, c.chi_p, 1e-6); chk(tag + ' chi stat', r.stat, c.chi_stat, 1e-6); }
  else { chk(tag + ' picked Fisher', /Fisher/.test(r.name) ? 0 : 1, 0, 0); if (c.fisher_p !== undefined) chk(tag + ' fisher p', r.p, c.fisher_p, 1e-6); }
  if (c.pw) [].concat(r.pairs).forEach((p, j) => chk(tag + ' pair Fisher Holm ' + j, p, c.pw[j], 1e-6));
}
console.log(`${n - bad} of ${n} reference checks agree${bad ? ' — ' + bad + ' FAILED' : ''}`);
process.exit(bad ? 1 : 0);
