# Browser tests for the extra tools: python3 tests/e2e_tools.py   (serves docs/ itself on :8768)
# Numbers shown by the page are compared with independent implementations (statsmodels, scipy, lifelines, numpy) fed with the same table.
import subprocess, time, sys, os, json, math, random
import numpy as np, pandas as pd, scipy.stats as st, scipy.optimize as so
import statsmodels.api as sm, statsmodels.formula.api as smf
from statsmodels.stats.anova import anova_lm
from lifelines import KaplanMeierFitter
from lifelines.statistics import logrank_test
from playwright.sync_api import sync_playwright
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8768', '-d', os.path.join(root, 'docs')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); ok = fail = 0
def check(name, cond, extra=''):
    global ok, fail
    if cond: ok += 1; print('PASS', name)
    else: fail += 1; print('FAIL', name, extra)
def close(a, b, tol=1e-6): return abs(a - b) <= tol * max(1, abs(b))
rnd = random.Random(11)
# ---- tables --------------------------------------------------------------------------------------------------
reg = pd.DataFrame([(x, round(2 + 0.9 * x + (1.5 + 0.4 * x if g == 'B' else 0) + rnd.gauss(0, .8), 3), g) for g in 'AB' for x in range(1, 13)], columns=['time', 'weight', 'line'])
dose = pd.DataFrame([(d, round(5 + 95 / (1 + (d / 2.5) ** 1.3) + rnd.gauss(0, 2.5), 2)) for d in [0, .1, .3, 1, 3, 10, 30, 100, 300] for _ in range(3)], columns=['dose', 'resp'])
rows = []
for g, sh in [('Ctrl', 0), ('Treat', -1.4)]:
    for s in range(1, 6):
        for gene, base, eff in [('ACT', 20, 0), ('GAPDH', 19, 0), ('PR1', 27, sh)]:
            for rep in range(2): rows.append((f'{g}{s}', g, gene, round(base + eff + rnd.gauss(0, .3), 2)))
qp = pd.DataFrame(rows, columns=['sample', 'group', 'gene', 'Ct'])
sv = pd.DataFrame([(round(rnd.expovariate(1 / (12 if g == 'drug' else 6)), 1) + 0.1, 1 if rnd.random() < .75 else 0, g) for g in ['ctrl', 'drug'] for _ in range(25)], columns=['time', 'status', 'arm'])
tsv = lambda df: df.to_csv(sep='\t', index=False)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(accept_downloads=True, locale='en-US', viewport={'width': 1280, 'height': 900}); pg = ctx.new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.goto('http://localhost:8768/'); pg.wait_for_selector('#rstatus.ok', timeout=120000)
        def paste(txt):
            pg.evaluate("document.querySelector('#drop details').open = true"); pg.fill('#paste', txt); pg.click('#usepaste'); pg.wait_for_selector('#config:not([hidden])')
        def goal(g):
            tab = {'reg': 'rel', 'dose': 'rel', 'qpcr': 'spec', 'surv': 'spec', 'one': 'cmp', 'two': 'cmp'}[g]
            pg.click(f'.gtab[data-gt={tab}]'); pg.click(f'label.goal:has(input[value={g}])'); pg.wait_for_timeout(250)
        def run():
            n0 = pg.evaluate('window.__whiskers.S.runs || 0'); pg.click('#run'); pg.wait_for_function(f'(window.__whiskers.S.runs || 0) > {n0}', timeout=120000); pg.wait_for_timeout(300)
        def J(): return pg.evaluate('window.__whiskers.tools.last().j')
        def adv(): pg.evaluate("document.querySelector('#form .adv').open = true")
        # ---- tabs keep the screen tidy
        paste(tsv(reg)); 
        check('three tabs, six cards in the first', pg.locator('.gtab').count() == 3 and pg.locator('label.goal').count() == 6)
        goal('reg'); check('relationships tab shows two cards', pg.locator('label.goal').count() == 2)
        # ---- regression: one line
        pg.select_option('#tf_g', ''); run(); j = J(); d = reg
        m = smf.ols('weight ~ time', d).fit(); sl = j['coef'][1]
        check('regression slope = statsmodels', close(sl['estimate'], m.params['time'], 1e-8)); check('slope p', close(sl['p'], m.pvalues['time'], 1e-6)); check('R2', close(j['r2'], m.rsquared, 1e-9))
        check('slope CI', close(sl['lo'], m.conf_int().loc['time', 0], 1e-8) and close(sl['hi'], m.conf_int().loc['time', 1], 1e-8))
        r_, pr_ = st.pearsonr(d.time, d.weight); check('Pearson r and p', close(j['pearson']['r'], r_, 1e-9) and close(j['pearson']['p'], pr_, 1e-6))
        check('one circle per point', pg.locator('#tplot svg circle[data-tip]').count() == len(d), str(pg.locator('#tplot svg circle[data-tip]').count()))
        # ---- ANCOVA
        pg.select_option('#tf_g', str(2)); run(); j = J(); full = smf.ols('weight ~ time * C(line)', d).fit(); add = smf.ols('weight ~ time + C(line)', d).fit()
        a = anova_lm(add, full); check('ANCOVA interaction p = statsmodels', close(j['interaction']['p'], a['Pr(>F)'].iloc[1], 1e-6), f"{j['interaction']['p']} {a['Pr(>F)'].iloc[1]}")
        a2 = anova_lm(smf.ols('weight ~ time', d).fit(), add); check('ANCOVA group effect p', close(j['groupeffect']['p'], a2['Pr(>F)'].iloc[1], 1e-6))
        check('legend lists both groups', 'A' in pg.inner_text('#tplot') and 'B' in pg.inner_text('#tplot'))
        # ---- dose-response
        paste(tsv(dose)); goal('dose'); run(); j = J(); g0 = j['groups'] if isinstance(j['groups'], dict) else j['groups']
        g0 = g0[0] if isinstance(g0, list) else g0
        f4 = lambda x, a1, a2, le, lh: a2 + (a1 - a2) / (1 + (x / np.exp(le)) ** np.exp(lh))
        po, _ = so.curve_fit(f4, dose.dose.values, dose.resp.values, p0=[100, 5, np.log(2), 0.2], maxfev=20000)
        check('EC50 = scipy curve_fit', close(g0['ec50'], math.exp(po[2]), 1e-5), f"{g0['ec50']} {math.exp(po[2])}"); check('EC50 interval brackets the estimate', g0['ec50_lo'] < g0['ec50'] < g0['ec50_hi'])
        check('zero dose is drawn on the log axis', '>0<' in pg.evaluate("document.querySelector('#tplot svg').innerHTML.replace(/text-anchor=\"middle\"[^>]*>/g,'>')"))
        # ---- qPCR against a hand calculation
        paste(tsv(qp)); goal('qpcr'); run(); j = J()
        piv = qp.groupby(['sample', 'group', 'gene']).Ct.mean().unstack('gene').reset_index(); piv['dct'] = piv.PR1 - piv[['ACT', 'GAPDH']].mean(axis=1)
        c_, t_ = piv[piv.group == 'Ctrl'].dct.values, piv[piv.group == 'Treat'].dct.values; fold = 2 ** -(t_.mean() - c_.mean()); pw = st.ttest_ind(t_, c_, equal_var=False).pvalue
        r = j['table'] if isinstance(j['table'], dict) else j['table']; r = r[0] if isinstance(r, list) else r
        check('qPCR fold change = hand ΔΔCt', close(r['fold'], fold, 1e-9), f"{r['fold']} {fold}"); check('qPCR p = Welch t-test on ΔCt', close(r['p'], pw, 1e-6)); check('qPCR n = biological samples (not wells)', r['n'] == 5)
        # ---- survival against lifelines
        paste(tsv(sv)); goal('surv'); run(); j = J()
        lr = logrank_test(sv[sv.arm == 'ctrl'].time, sv[sv.arm == 'drug'].time, sv[sv.arm == 'ctrl'].status, sv[sv.arm == 'drug'].status)
        check('log-rank p = lifelines', close(j['logrank']['p'], lr.p_value, 1e-6), f"{j['logrank']['p']} {lr.p_value}")
        for gr in j['groups']:
            s_ = sv[sv.arm == gr['group']]; k = KaplanMeierFitter().fit(s_.time, s_.status)
            check(f"median survival {gr['group']} = lifelines", close(gr['median'], k.median_survival_time_, 1e-9)); lo, hi = gr['median_lo'], gr['median_hi']
            check(f"median CI ordered {gr['group']}", lo is None or hi is None or lo <= gr['median'] <= hi, f'{lo} {gr["median"]} {hi}')
        # ---- power
        r = pg.evaluate("""async () => { document.querySelector('#pw_effect').value = '0.5'; document.querySelector('#pw_power').value = '0.8'; document.querySelector('#pw_run').click(); await new Promise(r => setTimeout(r, 6000)); return document.querySelector('#pw_out .headline').textContent }""")
        check('power: d = 0.5, 80 % -> 64 per group', 'You need 64 per group' in r, r)
        # ---- editor: colour per group, undo / redo, panels
        two = pd.DataFrame([(a, b_, round(5 + (2 if a == 'WT' else 0) + (1.5 if b_ == 'high' else 0) + rnd.gauss(0, .5), 2), f'p{a}{b_}{i // 3}') for a in ['WT', 'mut'] for b_ in ['low', 'high'] for i in range(6)], columns=['geno', 'treat', 'height', 'pot'])
        paste(tsv(two)); goal('two'); pg.evaluate("document.querySelector('#f_group').value = '0'"); run()
        check('panels chart is offered for two factors', pg.locator('.tab[data-chart=facet]').count() == 1)
        pg.click('.tab[data-chart=facet]'); pg.wait_for_timeout(300); check('panels: one panel per level', pg.inner_text('#plot').count('treat:') == 2, pg.inner_text('#plot')[:200])
        pg.click('#editbtn'); pg.wait_for_timeout(300); pg.fill('#e_title', 'My title'); pg.wait_for_timeout(700)
        check('title typed appears', 'My title' in pg.inner_text('#plot')); check('undo enabled after an edit', pg.locator('#edundo').is_enabled())
        pg.click('#edundo'); pg.wait_for_timeout(400); check('undo removes the title', 'My title' not in pg.inner_text('#plot'))
        pg.click('#edredo'); pg.wait_for_timeout(400); check('redo brings it back', 'My title' in pg.inner_text('#plot'))
        pg.evaluate("(() => { const i = document.querySelector('.gcol'); i.value = '#00aa00'; i.dispatchEvent(new Event('input', {bubbles: true})); })()"); pg.wait_for_timeout(500)
        check('custom colour reaches the chart', '#00aa00' in pg.evaluate("document.querySelector('#plot svg').outerHTML"))
        pg.click('#e_gcreset'); pg.wait_for_timeout(300); check('colours reset', '#00aa00' not in pg.evaluate("document.querySelector('#plot svg').outerHTML"))
        pg.click('#edclose')
        # ---- experimental unit: pseudoreplication shown
        goal('one'); pg.evaluate("document.querySelector('#f_group').value = '0'; document.querySelector('#f_group').dispatchEvent(new Event('change'))"); 
        un = pd.DataFrame([(g_, round(10 + (1.0 if g_ == 'B' else 0) + pot_eff + rnd.gauss(0, .3), 2), f'{g_}{k}') for g_ in 'AB' for k in range(4) for pot_eff in [rnd.gauss(0, 1.5)] for _ in range(6)], columns=['grp', 'val', 'pot'])
        paste(tsv(un)); goal('one'); adv(); pg.select_option('#f_unit', '2'); pg.wait_for_timeout(300)
        check('unit check says 48 measurements -> 8 units', '48 measurements are averaged into 8' in pg.inner_text('#checks'), pg.inner_text('#checks'))
        run(); check('pseudoreplication note with both p-values', 'pseudoreplication' in pg.inner_text('#notes'), pg.inner_text('#notes')[:300])
        check('R code collapses units', 'collapse_units(' in pg.inner_text('#rcode'))
        mean_ = un.groupby(['grp', 'pot']).val.mean().reset_index(); pcor = st.ttest_ind(mean_[mean_.grp == 'A'].val, mean_[mean_.grp == 'B'].val, equal_var=False).pvalue
        pw_ = pg.evaluate('window.__whiskers.S.last.j.res.omnibus.p'); check('p on unit means = Welch on the means', close(pw_, pcor, 1e-6) or close(pw_, st.ttest_ind(mean_[mean_.grp == 'A'].val, mean_[mean_.grp == 'B'].val).pvalue, 1e-6), f'{pw_} {pcor}')
        # ---- session round trip of a tool
        paste(tsv(sv)); goal('surv'); run(); snap = pg.evaluate('(async () => { const m = await import("./js/session.js"); return m.stringify ? true : false })()')
        tok = pg.evaluate('window.__whiskers.S.goal'); 
        with pg.expect_download() as dl: pg.click('#tdl [data-dl=sess]'); pg.wait_for_selector('#dlmodal:not([hidden])'); pg.click('#dlok')
        path = dl.value.path(); pg.evaluate('window.__whiskers.S.sheets = []')
        pg.set_input_files('#sessfile', path); pg.wait_for_function('!document.querySelector("#toolres").hidden', timeout=120000); pg.wait_for_timeout(500)
        check('session restores a survival analysis', 'Log-rank' in pg.inner_text('#tcards') or 'LOG-RANK' in pg.inner_text('#tcards').upper())
        # ---- downloads and CSV safety
        with pg.expect_download() as dl: pg.click('#tdl [data-dl=csv]'); pg.wait_for_selector('#dlmodal:not([hidden])'); pg.click('#dlok')
        txt = open(dl.value.path(), encoding='utf-8-sig').read(); check('CSV has the tables', 'median' in txt and 'logrank' not in txt.lower() or 'median' in txt)
        with pg.expect_download() as dl: pg.click('#tdl [data-dl=svg]'); pg.wait_for_selector('#dlmodal:not([hidden])'); pg.click('#dlok')
        svg = open(dl.value.path()).read(); check('SVG download is a standalone svg', svg.startswith('<svg') and 'viewBox' in svg and 'script' not in svg.lower())
        with pg.expect_download() as dl: pg.click('#tdl [data-dl=r]'); pg.wait_for_selector('#dlmodal:not([hidden])'); pg.click('#dlok')
        check('R script calls the survival function', 'wh_survival_core' in open(dl.value.path()).read())
        # ---- hostile names: no markup runs, formulas are neutralised in the CSV
        evil = 'x\ty\tg\n' + '\n'.join(f'{i}\t{i * 2 + (i % 3)}\t{"=HYPERLINK(1)" if i % 2 else "<img src=x onerror=window.__xss=1>"}' for i in range(1, 13))
        paste(evil); goal('reg'); pg.select_option('#tf_g', '2'); run(); pg.wait_for_timeout(500)
        check('markup in group names does not execute', pg.evaluate('window.__xss === undefined')); check('markup is shown as text', '<img' in pg.inner_text('#tplot') or '<img' in pg.inner_text('#ttables'))
        with pg.expect_download() as dl: pg.click('#tdl [data-dl=csv]'); pg.wait_for_selector('#dlmodal:not([hidden])'); pg.click('#dlok')
        txt = open(dl.value.path(), encoding='utf-8-sig').read(); cells = [c for line in txt.splitlines() for c in line.split(',')]
        check('CSV cells starting with = are quoted with an apostrophe', not any(c.startswith('=') for c in cells) and "'=HYPERLINK(1)" in txt, txt[:300])
        # ---- a hostile session file: injected numbers and colours are discarded, nothing runs
        import tempfile
        base_sess = json.loads(open(path).read()) if False else None
        paste(tsv(sv)); goal('surv'); run()
        snap = pg.evaluate('(async () => { const m = await import("./js/session.js"); return m.stringify(window.__whiskers.S.sheets ? {} : {}) })()')
        evil_s = {'app': 'whiskers', 'v': 1, 'sheets': [{'name': 'x', 'data': [['time', 'status', 'arm']] + [[float(i), i % 2, 'a' if i % 3 else 'b'] for i in range(1, 25)]}], 'si': 0, 'header': 0, 'goal': 'surv',
                  'layout': {'mode': 'tool', 'kind': 'surv', 'time': 0, 'event': 1, 'evVal': '1', 'group': 2, 'ref': None}, 'alpha': '0.05); system("echo pwned"); (1',
                  'style': {'ptColor': '"><img src=x onerror=window.__xss2=1>', 'tl': {'band': 'conf', 'colors': {'a': '" onmouseover="window.__xss3=1', 'b': '#112233'}}, '__proto__': {'polluted': 1}}, 'ran': True}
        f = os.path.join(tempfile.mkdtemp(), 'evil.json'); open(f, 'w').write(json.dumps(evil_s))
        pg.set_input_files('#sessfile', f); pg.wait_for_function('!document.querySelector("#toolres").hidden', timeout=120000); pg.wait_for_timeout(600)
        check('hostile alpha replaced by a plain value', pg.evaluate('window.__whiskers.S.alpha') == 0.05 and 'system(' not in pg.inner_text('#trcode'))
        check('hostile colours never reach the SVG', pg.evaluate('(() => { const h = document.querySelector("#tplot").innerHTML; return !h.includes("onmouseover") && !h.includes("onerror") && window.__xss2 === undefined && window.__xss3 === undefined })()'))
        check('no prototype pollution', pg.evaluate('({}).polluted === undefined'))
        with open(f, 'w') as fh: fh.write(json.dumps({**evil_s, 'goal': 'nonsense'}))
        pg.set_input_files('#sessfile', f); pg.wait_for_timeout(500); check('unknown goal in a session is refused with a message', pg.locator('#err:not([hidden])').count() == 1)
        # ---- Valencian, no English leaking in tool output
        paste(tsv(sv)); goal('surv'); run(); pg.click('#lang'); pg.click('#lang'); pg.wait_for_timeout(500)
        body = pg.inner_text('#toolres'); leak = [w for w in ['Median', 'Censored', 'Events', 'No evidence', 'Group A', 'Subjects'] if w in body]
        check('Valencian tool results have no English', not leak, str(leak)); pg.click('#lang'); pg.wait_for_timeout(300)
        # ---- phone width: nothing overflows
        pg.set_viewport_size({'width': 375, 'height': 800}); pg.wait_for_timeout(400)
        for sel in ['#toolres', '#power', '#config']:
            ov = pg.evaluate(f"(() => {{ const e = document.querySelector('{sel}'); return e.scrollWidth - document.documentElement.clientWidth }})()"); check(f'no horizontal overflow at 375 px: {sel}', ov <= 2, str(ov))
        check('page does not scroll sideways', pg.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth + 2'))
        check('no console or page errors', not errs, str(errs[:3]))
        b.close()
finally:
    srv.terminate()
print(f'\n{ok} passed, {fail} failed'); sys.exit(1 if fail else 0)
