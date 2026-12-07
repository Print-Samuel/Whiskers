# Independent reference values for the regression, dose-response, qPCR, survival and power tools.
# Uses numpy / scipy / statsmodels / lifelines only (never R). Output: tests/fixtures/ref_tools.json
import json, numpy as np, scipy.stats as st, scipy.optimize as so
import statsmodels.api as sm, statsmodels.formula.api as smf
from statsmodels.stats.diagnostic import het_breuschpagan
from statsmodels.stats.multitest import multipletests
from statsmodels.stats.power import TTestIndPower, TTestPower, FTestAnovaPower
from lifelines import KaplanMeierFitter
from lifelines.utils import median_survival_times
from lifelines.statistics import logrank_test, multivariate_logrank_test
rng = np.random.default_rng(20261207)
out = {}
# ---- regression -------------------------------------------------------------------------------------------------
out['regress'] = []
for n, deg, noise in [(12, 1, 1.0), (30, 1, 2.5), (25, 2, 1.5), (60, 1, 0.5), (9, 1, 3.0)]:
    x = np.sort(rng.uniform(0, 10, n)); y = 2 + 1.3 * x - (0.12 * x ** 2 if deg == 2 else 0) + rng.normal(0, noise, n)
    X = np.column_stack([x ** k for k in range(deg + 1)]); m = sm.OLS(y, X).fit(); ci = m.conf_int(0.05)
    xs = np.linspace(x.min(), x.max(), 80); Xs = np.column_stack([xs ** k for k in range(deg + 1)]); pr = m.get_prediction(Xs).summary_frame(alpha=0.05)
    e = m.resid; lm = het_breuschpagan(e, X)[0]; case = dict(x=x.tolist(), y=y.tolist(), deg=deg, coef=m.params.tolist(), se=m.bse.tolist(), p=m.pvalues.tolist(), lo=ci[:, 0].tolist(), hi=ci[:, 1].tolist(),
        r2=m.rsquared, adj=m.rsquared_adj, F=m.fvalue, Fp=m.f_pvalue, sigma=float(np.sqrt(m.scale)), shapiro=st.shapiro(e).pvalue, bp_p=float(st.chi2.sf(lm, deg)),
        fit=pr['mean'].tolist(), clo=pr['mean_ci_lower'].tolist(), chi=pr['mean_ci_upper'].tolist(), plo=pr['obs_ci_lower'].tolist(), phi=pr['obs_ci_upper'].tolist())
    if deg == 1:
        r, p = st.pearsonr(x, y); case.update(r=r, r_p=p, r_lo=st.pearsonr(x, y).confidence_interval(0.95).low, r_hi=st.pearsonr(x, y).confidence_interval(0.95).high, rho=st.spearmanr(x, y).statistic, rho_p=st.spearmanr(x, y).pvalue)
    out['regress'].append(case)
out['ancova'] = []
for ng, same in [(2, False), (3, True), (3, False)]:
    xs_, ys_, gs = [], [], []
    for gi in range(ng):
        n = rng.integers(8, 14); x = rng.uniform(0, 10, n); sl = 1.0 if same else 0.6 + 0.7 * gi
        xs_ += x.tolist(); ys_ += (3 + gi + sl * x + rng.normal(0, 1.2, n)).tolist(); gs += ['G%d' % gi] * n
    import pandas as pd
    df = pd.DataFrame(dict(x=xs_, y=ys_, g=gs)); full = smf.ols('y ~ x * C(g)', df).fit(); add = smf.ols('y ~ x + C(g)', df).fit(); only = smf.ols('y ~ x', df).fit()
    a1 = sm.stats.anova_lm(add, full); a2 = sm.stats.anova_lm(only, add)
    sl = smf.ols('y ~ C(g) + C(g):x - 1', df).fit(); lv = sorted(set(gs)); names = [n for n in sl.params.index if ':x' in n]
    pairs = []; ps = []
    for i in range(ng):
        for j in range(i + 1, ng):
            c = np.zeros(len(sl.params)); c[list(sl.params.index).index(names[i])] = 1; c[list(sl.params.index).index(names[j])] = -1
            t = sl.t_test(c); pairs.append(dict(diff=float(t.effect[0]), se=float(t.sd[0][0]), p=float(t.pvalue))); ps.append(float(t.pvalue))
    adj = multipletests(ps, method='holm')[1]
    for k, pr_ in enumerate(pairs): pr_['p_adj'] = float(adj[k])
    out['ancova'].append(dict(x=xs_, y=ys_, g=gs, int_F=float(a1['F'].iloc[1]), int_p=float(a1['Pr(>F)'].iloc[1]), grp_F=float(a2['F'].iloc[1]), grp_p=float(a2['Pr(>F)'].iloc[1]), pairs=pairs,
        slopes=[float(smf.ols('y ~ x', df[df.g == l]).fit().params['x']) for l in lv]))
# ---- dose-response ----------------------------------------------------------------------------------------------
def f4(x, a1, a2, lh, le): return a2 + (a1 - a2) / (1 + (x / np.exp(le)) ** np.exp(lh))
def fit_single(x, y):
    best = None
    for h0 in [1, 2, 0.5, 4]:
        try:
            p, _ = so.curve_fit(f4, x, y, p0=[y[x == x.min()].mean(), y[x == x.max()].mean(), np.log(h0), np.log(np.median(x[x > 0]))], maxfev=20000)
            r = np.sum((y - f4(x, *p)) ** 2)
            if best is None or r < best[1]: best = (p, r)
        except Exception: pass
    return best
def profile_ci(x, y, p, rss, alpha=0.05):
    n = len(y); s2 = rss / (n - 4); q = st.t.ppf(1 - alpha / 2, n - 4) ** 2
    def g(le):
        r = so.least_squares(lambda q3: f4(x, q3[0], q3[1], q3[2], le) - y, [p[0], p[1], p[2]]); return (np.sum(r.fun ** 2) - rss) / s2 - q
    lo = so.brentq(g, p[3] - 3, p[3]); hi = so.brentq(g, p[3], p[3] + 3); return lo, hi
out['dose'] = []
doses = np.array([0, 0.01, 0.03, 0.1, 0.3, 1, 3, 10, 30, 100.0])
for ec, h, top, bot, sd in [(1.0, 1.2, 100, 5, 4), (5.0, 2.0, 1.0, 0.0, 0.05), (0.2, 0.8, 80, 10, 5)]:
    x = np.repeat(doses, 3); y = f4(x, top, bot, np.log(h), np.log(ec)) + rng.normal(0, sd, len(x))
    p, rss = fit_single(x, y); lo, hi = profile_ci(x, y, p, rss)
    out['dose'].append(dict(x=x.tolist(), y=y.tolist(), a1=p[0], a2=p[1], hill=float(np.exp(p[2])), ec50=float(np.exp(p[3])), lo=float(np.exp(lo)), hi=float(np.exp(hi)), rss=rss))
out['dose_groups'] = []
for ec2 in [1.0, 3.0]:
    xa = np.repeat(doses, 3); ya = f4(xa, 100, 5, np.log(1.2), np.log(1.0)) + rng.normal(0, 4, len(xa)); yb = f4(xa, 100, 5, np.log(1.2), np.log(ec2)) + rng.normal(0, 4, len(xa))
    xx = np.concatenate([xa, xa]); yy = np.concatenate([ya, yb]); gi = np.r_[np.zeros(len(xa), int), np.ones(len(xa), int)]
    def full_res(q): return np.array([f4(xx[i], q[gi[i]], q[2 + gi[i]], q[4 + gi[i]], q[6 + gi[i]]) for i in range(len(xx))]) - yy
    q0 = []; 
    for k in range(2):
        pk, _ = fit_single(xa, (ya, yb)[k]); q0.append(pk)
    start = [q0[0][0], q0[1][0], q0[0][1], q0[1][1], q0[0][2], q0[1][2], q0[0][3], q0[1][3]]
    rf = so.least_squares(full_res, start, xtol=1e-14, ftol=1e-14, gtol=1e-14); rssf = np.sum(rf.fun ** 2); dff = len(xx) - 8
    def red_res(q): return np.array([f4(xx[i], q[gi[i]], q[2 + gi[i]], q[4 + gi[i]], q[6]) for i in range(len(xx))]) - yy
    rr = so.least_squares(red_res, start[:6] + [np.mean(start[6:])], xtol=1e-14, ftol=1e-14, gtol=1e-14); rssr = np.sum(rr.fun ** 2); dfr = len(xx) - 7
    F = (rssr - rssf) / (dfr - dff) / (rssf / dff); Jm = rf.jac; cov = rssf / dff * np.linalg.inv(Jm.T @ Jm)
    dif = rf.x[7] - rf.x[6]; se = np.sqrt(cov[7, 7] + cov[6, 6] - 2 * cov[6, 7]); tq = st.t.ppf(0.975, dff)
    out['dose_groups'].append(dict(x=xx.tolist(), y=yy.tolist(), g=['A' if i == 0 else 'B' for i in gi], F=float(F), p=float(st.f.sf(F, dfr - dff, dff)), ratio=float(np.exp(dif)), rlo=float(np.exp(dif - tq * se)), rhi=float(np.exp(dif + tq * se)),
        ec=[float(np.exp(rf.x[6])), float(np.exp(rf.x[7]))], rp=float(2 * st.t.sf(abs(dif / se), dff))))
# ---- qPCR -------------------------------------------------------------------------------------------------------
out['qpcr'] = []
for ng, eff, nrefs in [(2, {}, 1), (3, {'T1': 1.93, 'R1': 1.98}, 2), (2, {'T1': 2.0}, 2)]:
    rows = []; ctrl = 'ctrl'; groups = [ctrl] + ['tr%d' % i for i in range(1, ng)]
    for gi, gname in enumerate(groups):
        for s in range(5):
            name = '%s_%d' % (gname, s); base = rng.normal(0, 0.4)
            for gene, c0, shift in [('R1', 20, 0), ('R2', 22, 0), ('T1', 25, -1.5 * gi), ('T2', 27, 0.8 * gi)]:
                if gene == 'R2' and nrefs == 1: continue
                for rep in range(2): rows.append([name, gname, gene, c0 + base + shift + rng.normal(0, 0.15)])
    E = {'R1': 2.0, 'R2': 2.0, 'T1': 2.0, 'T2': 2.0}; E.update(eff); refs = ['R1'] + (['R2'] if nrefs == 2 else [])
    import pandas as pd
    d = pd.DataFrame(rows, columns=['sample', 'group', 'gene', 'ct']).groupby(['sample', 'group', 'gene'], as_index=False).ct.mean()
    d['lq'] = -np.log2(d.gene.map(E)) * d.ct
    refn = d[d.gene.isin(refs)].groupby('sample').lq.mean(); res = []; ps = []
    for tg in ['T1', 'T2']:
        z = d[d.gene == tg].copy(); z['y'] = z.lq.values - refn.loc[z['sample']].values
        c = z[z.group == ctrl].y.values; omni_groups = [z[z.group == g_].y.values for g_ in groups]
        for g_ in groups[1:]:
            v = z[z.group == g_].y.values; dif = v.mean() - c.mean(); se = np.sqrt(v.var(ddof=1) / len(v) + c.var(ddof=1) / len(c))
            df = se ** 4 / ((v.var(ddof=1) / len(v)) ** 2 / (len(v) - 1) + (c.var(ddof=1) / len(c)) ** 2 / (len(c) - 1)); tq = st.t.ppf(0.975, df)
            res.append(dict(gene=tg, group=g_, fold=float(2 ** dif), lo=float(2 ** (dif - tq * se)), hi=float(2 ** (dif + tq * se)), ddct=float(-dif), mean_dct=float(-v.mean()),
                            welch_p=float(st.ttest_ind(v, c, equal_var=False).pvalue) if ng == 2 else None))
    out['qpcr'].append(dict(rows=rows, refs=refs, control=ctrl, eff={k: v for k, v in eff.items()}, groups=groups, res=res))
# ---- survival ---------------------------------------------------------------------------------------------------
out['survival'] = []
for ng, cens in [(2, 0.2), (3, 0.3), (2, 0.0)]:
    T, Ev, G = [], [], []
    for gi in range(ng):
        n = 18; t = rng.exponential(10 / (1 + 0.6 * gi), n).round(1) + 0.1; c = rng.random(n) < cens; t = np.where(c, np.minimum(t, rng.uniform(2, 12, n).round(1)), t)
        T += t.tolist(); Ev += (~c).astype(int).tolist(); G += ['G%d' % gi] * n
    T = np.array(T); Ev = np.array(Ev); G = np.array(G); gl = sorted(set(G)); case = dict(time=T.tolist(), event=Ev.tolist(), g=G.tolist(), groups={})
    for l in gl:
        k = KaplanMeierFitter().fit(T[G == l], Ev[G == l], alpha=0.05); sf = k.survival_function_; cii = k.confidence_interval_
        case['groups'][l] = dict(times=sf.index.tolist(), surv=sf.iloc[:, 0].tolist(), lo=cii.iloc[:, 0].tolist(), hi=cii.iloc[:, 1].tolist(), median=float(k.median_survival_time_), med_ci=[float(v) for v in median_survival_times(k.confidence_interval_).iloc[0].tolist()])
    mv = multivariate_logrank_test(T, G, Ev); case['chi2'] = float(mv.test_statistic); case['p'] = float(mv.p_value)
    out['survival'].append(case)
# ---- power ------------------------------------------------------------------------------------------------------
pw = []
for d, p_ in [(0.5, 0.8), (0.8, 0.9), (0.3, 0.8)]:
    pw.append(dict(kind='t2', effect=d, power=p_, n=float(TTestIndPower().solve_power(effect_size=d, power=p_, alpha=0.05))))
    pw.append(dict(kind='t1', effect=d, power=p_, n=float(TTestPower().solve_power(effect_size=d, power=p_, alpha=0.05))))
for f, k, p_ in [(0.25, 3, 0.8), (0.4, 4, 0.9), (0.1, 2, 0.8)]:
    pw.append(dict(kind='anova', effect=f, k=k, power=p_, n=float(FTestAnovaPower().solve_power(effect_size=f, power=p_, alpha=0.05, k_groups=k)) / k))
for kind, n_, d in [('t2', 20, 0.6), ('anova', 12, 0.3)]:
    pass
pw.append(dict(kind='t2_power', effect=0.6, n_given=20, power=float(TTestIndPower().power(0.6, 20, 0.05))))
pw.append(dict(kind='anova_power', effect=0.3, n_given=12, k=3, power=float(FTestAnovaPower().power(0.3, 36, 0.05, 3))))
za = st.norm.ppf(0.975)
for p1, p2, p_ in [(0.3, 0.5, 0.8), (0.1, 0.25, 0.9)]:
    zb = st.norm.ppf(p_); pb = (p1 + p2) / 2; n = (za * np.sqrt(2 * pb * (1 - pb)) + zb * np.sqrt(p1 * (1 - p1) + p2 * (1 - p2))) ** 2 / (p1 - p2) ** 2
    pw.append(dict(kind='prop', p1=p1, p2=p2, power=p_, n=float(n)))
for r, p_ in [(0.3, 0.8), (0.5, 0.9)]:
    pw.append(dict(kind='corr', effect=r, power=p_, n=float(((st.norm.ppf(0.975) + st.norm.ppf(p_)) / np.arctanh(r)) ** 2 + 3)))
out['power'] = pw
json.dump(out, open('tests/fixtures/ref_tools.json', 'w'))
print('ok', {k: len(v) for k, v in out.items()})
