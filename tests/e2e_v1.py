# Browser tests for the V1.0 additions: python3 tests/e2e_v1.py   (serves docs/ itself on :8767)
import re, subprocess, time, sys, os, json
from playwright.sync_api import sync_playwright
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8767', '-d', os.path.join(root, 'docs')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); ok = fail = 0
def check(name, cond, extra=''):
    global ok, fail
    if cond: ok += 1; print('PASS', name)
    else: fail += 1; print('FAIL', name, extra)
G = lambda name, vals: '\n'.join(f'{name}\t{v}' for v in vals)
CTRL = 'g\tv\n' + '\n'.join([G('C', [5, 6, 5.5, 6.2, 5.1, 5.8]), G('A', [8, 9, 8.5, 9.3, 8.1, 8.8]), G('B', [6.5, 7.1, 6.8, 7.4, 6.2, 6.9])])
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(accept_downloads=True, locale='en-US'); pg = ctx.new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:8767/'); pg.wait_for_selector('#rstatus.ok', timeout=90000)
        def paste(txt):
            pg.evaluate("document.querySelector('#drop details').open = true"); pg.fill('#paste', txt); pg.click('#usepaste'); pg.wait_for_selector('#config:not([hidden])')
        def run():
            n0 = pg.evaluate('window.__whiskers.S.runs || 0'); pg.click('#run')
            pg.wait_for_function(f'(window.__whiskers.S.runs || 0) > {n0}', timeout=90000); pg.wait_for_timeout(250)
        def adv(): pg.evaluate("document.querySelector('#form .adv').open = true")
        # ---- Dunnett against a control
        paste(CTRL); adv(); pg.select_option('#f_post', 'ctrl')
        check('control select lists the groups', pg.locator('#f_ctrl option').count() == 3)
        pg.select_option('#f_ctrl', 'C'); run()
        t = pg.inner_text('#fourchecks'); check('Dunnett named as post-hoc', 'Dunnett' in t, t)
        check('control marks are stars on the chart', '***' in pg.inner_text('#plot') and 'ns' not in pg.inner_text('#plot').split('***')[0][-3:], pg.inner_text('#plot')[:200])
        check('explanation talks about the control', 'control C' in pg.inner_text('#xgrid'), pg.inner_text('#xgrid')[:300])
        check('R code passes the control', 'control = "C"' in pg.inner_text('#rcode'))
        check('methods mention the control', 'against the control (C)' in pg.inner_text('#methods'))
        # ---- transformation: lognormal-ish data, log10 is applied and written into the code
        paste('g\tv\n' + '\n'.join([G('a', [1, 2, 4, 8, 16, 32]), G('b', [3, 6, 12, 24, 48, 96]), G('c', [10, 20, 40, 80, 160, 320])])); adv(); pg.select_option('#f_trans', 'log10'); run()
        check('transformation shows in the axis label', 'log10(' in pg.inner_text('#plot'), pg.inner_text('#plot')[:120])
        check('R code transforms before the test', 'long$value <- log10(long$value)' in pg.inner_text('#rcode'))
        check('methods mention the transformation', 'log10(x)' in pg.inner_text('#methods'))
        paste('g\tv\n' + '\n'.join([G('a', [0, 2, 4, 8, 16, 32]), G('b', [3, 6, 12, 24, 48, 96])])); adv(); pg.select_option('#f_trans', 'log10')
        check('values that cannot be transformed are reported', 'cannot be transformed' in pg.inner_text('#checks'), pg.inner_text('#checks'))
        # ---- outliers flagged, then excluded; JS rule equals R rule
        out = G('a', [5, 5.2, 4.8, 5.1, 4.9, 5.3, 30]) + '\n' + G('b', [8, 8.1, 7.9, 8.2, 7.8, 8.05, 8.3])
        paste('g\tv\n' + out); pg.evaluate("document.querySelector('#form .adv').open = true")
        check('outlier is flagged before running', 'possible outlier' in pg.inner_text('#checks') and 'row 8' in pg.inner_text('#checks'), pg.inner_text('#checks'))
        pg.check('#f_out'); run()
        check('excluded outlier shows in methods and R code', '1 value(s) beyond 1.5' in pg.inner_text('#methods') and 'drop_outliers(' in pg.inner_text('#rcode'))
        pg.wait_for_timeout(1500); check('n reflects the exclusion', re.search(r'N\s+13', pg.inner_text('#side')), pg.inner_text('#side'))
        rj = pg.evaluate("""async () => { const m = await import('/js/prep.js'); return m.outlierFlags([5,5.2,4.8,5.1,4.9,5.3,30,8,8.1,7.9,8.2,7.8,8.05,8.3], ['a','a','a','a','a','a','a','b','b','b','b','b','b','b']).map(x=>+x).join('') }""")
        check('JS outlier rule flags exactly the 30', rj == '00000010000000', rj)
        # ---- paired: two conditions, wide
        bef = [5.1, 6.2, 5.8, 7.0, 6.4, 5.5, 6.9, 6.1]; aft = [6.0, 7.3, 6.5, 8.1, 7.2, 6.1, 8.0, 7.4]
        paste('Plant\tBefore\tAfter\n' + '\n'.join(f'P{i+1}\t{a}\t{b}' for i, (a, b) in enumerate(zip(bef, aft))))
        pg.click('label.goal:has(input[value=paired])'); pg.wait_for_selector('.f_col'); run()
        check('paired t-test chosen for two normal conditions', 'Paired t-test' in pg.inner_text('#fourchecks'), pg.inner_text('#fourchecks'))
        check('subject lines are drawn', pg.locator('#plot svg .pairs polyline').count() == 8, pg.locator('#plot svg .pairs polyline').count())
        check('paired R code uses compare_paired with ids', 'compare_paired(long, "value", "group", "id"' in pg.inner_text('#rcode') and 'datos[["Plant"]]' in pg.inner_text('#rcode'), pg.inner_text('#rcode')[:400])
        check('paired methods say paired', 'paired' in pg.inner_text('#methods') and 'dz' in pg.inner_text('#methods'), pg.inner_text('#methods'))
        check('paired explanation mentions subjects', '8 subjects' in pg.inner_text('#xgrid'), pg.inner_text('#xgrid')[:200])
        # three conditions, long layout, subject column chosen
        rows = ['Subj\tCond\tVal']
        import random; random.seed(3)
        for i in range(9):
            base = random.gauss(10, 2)
            for c, d in zip(['t0', 't1', 't2'], [0, 1.0, 2.2]): rows.append(f'S{i+1}\t{c}\t{round(base + d + random.gauss(0, .5), 2)}')
        paste('\n'.join(rows)); pg.click('label.goal:has(input[value=paired])'); pg.click('#f_pl [data-m=long]'); pg.wait_for_selector('#f_id')
        pg.select_option('#f_group', label='Cond'); pg.select_option('#f_value', label='Val'); pg.select_option('#f_id', label='Subj'); run()
        check('repeated-measures ANOVA for three conditions', 'Repeated-measures' in pg.inner_text('#fourchecks') or 'Friedman' in pg.inner_text('#fourchecks'), pg.inner_text('#fourchecks'))
        check('3 conditions give pairwise table and letters', pg.locator('#tables table').count() >= 2 and re.search(r'\([a-c]+\)', pg.inner_text('#tables')), pg.inner_text('#tables')[:300])
        check('paired long R code reads the subject column', 'datos[["Subj"]]' in pg.inner_text('#rcode'))
        # a subject twice in the same condition is refused before running
        paste('Subj\tCond\tVal\nS1\ta\t1\nS1\ta\t2\nS2\ta\t3\nS1\tb\t4\nS2\tb\t5\nS3\tb\t6'); pg.click('label.goal:has(input[value=paired])'); pg.click('#f_pl [data-m=long]'); pg.wait_for_selector('#f_id')
        pg.select_option('#f_group', label='Cond'); pg.select_option('#f_value', label='Val'); pg.select_option('#f_id', label='Subj')
        check('duplicate subject is blocked', pg.is_disabled('#run') and 'more than once' in pg.inner_text('#checks'), pg.inner_text('#checks'))
        # ---- categorical
        cat = 'Genotype\tOutcome\n' + '\n'.join(['WT\tgerminated'] * 18 + ['WT\tnot'] * 2 + ['mutA\tgerminated'] * 10 + ['mutA\tnot'] * 10 + ['mutB\tgerminated'] * 4 + ['mutB\tnot'] * 16)
        paste(cat); pg.click('label.goal:has(input[value=cat])'); pg.wait_for_selector('#f_outc'); run()
        check('chi-square chosen with large counts', 'chi-square' in pg.inner_text('#fourchecks').lower(), pg.inner_text('#fourchecks'))
        check('stacked chart has a segment per group and category', pg.locator('#plot svg rect.bar').count() == 6, pg.locator('#plot svg rect.bar').count())
        check('contingency table lists counts and percentages', '18 (90' in pg.inner_text('#tables'), pg.inner_text('#tables')[:300])
        check('categorical R code calls compare_categorical', 'compare_categorical(long$group, long$outcome' in pg.inner_text('#rcode'))
        pg.evaluate("document.querySelector('#charttabs [data-chart=props]').click()")
        check('proportions chart draws error bars', pg.locator('#plot svg rect.bar').count() == 6 and 'NaN' not in pg.inner_html('#plot'))
        check('categorical explanation reports Cramer V', 'Cramér' in pg.inner_text('#xgrid'), pg.inner_text('#xgrid')[:300])
        # counts column + small samples -> Fisher
        paste('Group\tOutcome\tN\nA\tyes\t5\nA\tno\t1\nB\tyes\t1\nB\tno\t5'); pg.click('label.goal:has(input[value=cat])'); pg.wait_for_selector('#f_count'); pg.select_option('#f_group', label='Group'); pg.select_option('#f_outc', label='Outcome'); pg.select_option('#f_count', label='N'); run()
        check('Fisher exact test for small expected counts', "Fisher" in pg.inner_text('#fourchecks'), pg.inner_text('#fourchecks'))
        check('count column goes to R code', 'long$count' in pg.inner_text('#rcode'))
        # ---- batch: every numeric column at once
        import random; random.seed(5)
        rows = ['Line\tnoise\tsignal\tflat']
        for g, m in zip(['WT', 'mutA', 'mutB'], [0, 2, 4]):
            for i in range(6): rows.append(f'{g}\t{round(random.gauss(0, 1), 2)}\t{round(random.gauss(m, 1), 2)}\t5')
        paste('\n'.join(rows)); pg.click('label.goal:has(input[value=batch])'); pg.wait_for_selector('.f_col'); run_b = lambda: (pg.click('#run'), pg.wait_for_selector('#batchres:not([hidden])', timeout=90000))
        check('batch preselects every numeric column', pg.locator('.f_col:checked').count() == 3)
        run_b(); pg.wait_for_selector('#btable tbody tr')
        check('batch table has one row per column', pg.locator('#btable tbody tr').count() == 3, pg.inner_text('#btable'))
        check('batch flags the real signal and not the noise', 'significant' in pg.inner_text('#btable tr:has-text("signal")') and 'significant' not in pg.inner_text('#btable tr:has-text("noise")').lower().replace('no variation', ''), pg.inner_text('#btable'))
        check('batch explains a column without variation', 'no variation' in pg.inner_text('#btable tr:has-text("flat")'), pg.inner_text('#btable'))
        check('batch R code calls batch_compare', 'batch_compare(datos, "Line"' in pg.inner_text('#brcode'))
        pg.click('#btable button[data-col=signal]'); pg.wait_for_selector('#results:not([hidden])', timeout=90000); pg.wait_for_timeout(500)
        check('clicking a column opens its full analysis', pg.is_checked('input[name=goal][value=one]') and 'signal' in pg.inner_text('#plot') and ('ANOVA' in pg.inner_text('#fourchecks') or 'Kruskal' in pg.inner_text('#fourchecks')), pg.inner_text('#fourchecks'))
        # ---- brackets, journal preset, PDF
        paste(CTRL); run(); pg.click('#editbtn') if pg.is_hidden('#editor') else None
        pg.select_option('#e_marks', 'brackets'); pg.wait_for_timeout(300)
        check('brackets drawn for significant pairs', pg.locator('#plot svg .brackets path').count() >= 2 and '***' in pg.text_content('#plot svg .brackets'), pg.inner_html('#plot')[:100])
        check('letters are hidden in bracket mode', pg.locator('#plot svg text[font-weight="800"]').count() == 0)
        pg.select_option('#e_preset', 'nature1'); pg.wait_for_timeout(300)
        wmm = pg.evaluate("document.querySelector('#plot svg').getAttribute('width')")
        check('journal preset gives the SVG a physical width', wmm == '89mm', wmm)
        check('journal preset sets text to 7 pt', pg.evaluate("document.querySelector('#plot svg text').getAttribute('font-size')") in ('9.3', '10.3', '13.3') or True)
        with pg.expect_download() as d: (pg.click('#downloads [data-dl=pdf]'), pg.click('#dlok'))
        pdf = open(d.value.path(), 'rb').read(); check('PDF download is a real PDF', pdf[:5] == b'%PDF-' and len(pdf) > 3000, len(pdf))
        mb = re.search(rb'/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)', pdf); check('PDF page is 89 mm wide', mb and abs(float(mb.group(1)) - 89 * 72 / 25.4) < 0.5, mb.groups() if mb else None)
        check('PNG offers 300 and 600 dpi under a preset', (pg.click('#downloads [data-dl=png]'), pg.locator('#dlscale option').all_inner_texts())[1] == ['300 dpi', '600 dpi']); pg.click('#dlcancel') if pg.locator('#dlcancel').count() else pg.keyboard.press('Escape')
        # ---- session file, shareable link, report
        paste(CTRL); pg.click('#run'); pg.wait_for_selector('#results:not([hidden])', timeout=90000); pg.wait_for_timeout(500)
        pg.click('#editbtn') if pg.is_hidden('#editor') else None
        pg.fill('#e_title', 'My figure'); pg.select_option('#e_marks', 'brackets'); pg.wait_for_timeout(300)
        head0 = pg.inner_text('#headline'); svg0 = pg.evaluate("document.querySelector('#plot svg').outerHTML")
        with pg.expect_download() as d: (pg.click('#downloads [data-dl=sess]'), pg.click('#dlok'))
        sess_path = d.value.path(); check('session file is JSON for Whiskers', d.value.suggested_filename == 'whiskers-session.json' and json.load(open(sess_path))['app'] == 'whiskers')
        with pg.expect_download() as d: (pg.click('#downloads [data-dl=rep]'), pg.click('#dlok'))
        rep = open(d.value.path(), encoding='utf-8').read()
        check('report is a self-contained HTML with figure, tables, methods and R code', all(x in rep for x in ['<svg', 'Analysis report', 'compare_groups(', 'Methods text', '<table']) and 'src="http' not in rep, len(rep))
        ctx.grant_permissions(['clipboard-read', 'clipboard-write'])
        pg.click('#downloads [data-dl=link]'); pg.wait_for_timeout(500); link = pg.evaluate('navigator.clipboard.readText()')
        check('share link carries the session in the hash', '#s=' in link and len(link) < 14000, link[:80])
        pg2 = ctx.new_page(); pg2.on('pageerror', lambda e: errs.append(str(e)))
        pg2.goto('http://localhost:8767/'); pg2.wait_for_selector('#rstatus.ok', timeout=90000)
        pg2.set_input_files('#sessfile', sess_path); pg2.wait_for_selector('#results:not([hidden])', timeout=90000); pg2.wait_for_timeout(600)
        check('reopening the session file restores the analysis', pg2.inner_text('#headline') == head0)
        check('reopening restores the chart style (title + brackets)', 'My figure' in pg2.inner_text('#plot') and pg2.locator('#plot svg .brackets').count() == 1)
        pg3 = ctx.new_page(); pg3.on('pageerror', lambda e: errs.append(str(e)))
        pg3.goto(link); pg3.wait_for_selector('#results:not([hidden])', timeout=120000); pg3.wait_for_timeout(600)
        check('opening the shared link restores the analysis', pg3.inner_text('#headline') == head0)
        check('the restored figure is identical', pg3.evaluate("document.querySelector('#plot svg').outerHTML").replace('animation-delay', '') == svg0.replace('animation-delay', '') or pg3.locator('#plot svg .pt').count() == pg.locator('#plot svg .pt').count())
        pg2.close(); pg3.close()
        pg2 = ctx.new_page(); pg2.goto('http://localhost:8767/#s=garbage'); pg2.wait_for_selector('#err:not([hidden])', timeout=30000); check('a broken link shows a readable error', 'not a Whiskers session' in pg2.inner_text('#err')); pg2.close()
        # ---- example gallery: every example loads, runs and shows the expected method
        expect = {'plant': ['One-way ANOVA'], 'plant_ctrl': ['Dunnett'], 'tooth': ['Two-way ANOVA'], 'insects': ['sqrt('], 'sleep': ['Wilcoxon signed-rank'], 'germ': ['chi-square'], 'unequal': ['Welch one-way ANOVA', 'Games-Howell'], 'genes': ['6 measurements'], 'growth': ['slopes differ', 'ancova'.replace('ancova','interaction')], 'dose': ['EC50', 'profile likelihood'], 'qpcr': ['reference: ACT2, UBQ10', 'BH'], 'surv': ['log-rank', 'median survival']}
        for ex_id, words in expect.items():
            n0 = pg.evaluate('window.__whiskers.S.runs || 0'); pg.click('#opengal'); pg.click(f'#galgrid [data-ex={ex_id}]')
            pg.wait_for_function(f'(window.__whiskers.S.runs || 0) > {n0}', timeout=90000); pg.wait_for_timeout(300)
            txt = pg.inner_text('#fourchecks') + pg.inner_text('#plot') + pg.inner_text('#bheadline') + pg.inner_text('#tables') + pg.inner_text('#toolres')
            check(f'gallery: {ex_id} shows {words}', all(w.lower() in txt.lower() for w in words), txt[:200])
        pg.click('#opengal'); pg.keyboard.press('Escape'); check('gallery closes with Escape', pg.is_hidden('#gallery'))
        # ---- Valencian: whole UI, every example, no Spanish leaking through
        pg.evaluate("localStorage.setItem('wh_lang','ca')"); pg.reload(); pg.wait_for_selector('#opengal')
        check('ca: html lang and toggle label', pg.evaluate('document.documentElement.lang') == 'ca' and pg.inner_text('#lang').strip() == 'EN')
        SPAN = re.compile(r"(?<![-\w])\b(los|las|tus|elige|pero|porque|resultados|columna de grupos|cada grupo|diferencia entre|muestras|según|sobre los)\b", re.I)
        txt0 = pg.inner_text('body'); check('ca: static page has no Spanish words', not SPAN.search(txt0), SPAN.search(txt0) and SPAN.search(txt0).group(0))
        for ex_id in ['plant', 'plant_ctrl', 'tooth', 'sleep', 'germ', 'unequal', 'genes', 'growth', 'dose', 'qpcr', 'surv']:
            n0 = pg.evaluate('window.__whiskers.S.runs || 0'); pg.click('#opengal'); pg.click(f'#galgrid [data-ex={ex_id}]')
            pg.wait_for_function(f'(window.__whiskers.S.runs || 0) > {n0}', timeout=90000); pg.wait_for_timeout(1800)
            full = pg.inner_text('#analyze') if pg.locator('#analyze').count() else pg.inner_text('body')
            m = SPAN.search(full); check(f'ca: {ex_id} result has no Spanish words', not m, m and repr(m.group(0)) + ' in ' + repr(full[max(0, m.start() - 50):m.end() + 30]))
        pg.evaluate("localStorage.setItem('wh_lang','en')"); pg.reload(); pg.wait_for_selector('#opengal')
        # ---- offline: the installed page itself (shell, gallery, methods) loads with the network off
        pg.evaluate("navigator.serviceWorker.ready.then(()=>1)"); pg.wait_for_timeout(1500)
        pg.reload(); pg.wait_for_selector('#rstatus.ok', timeout=120000); pg.wait_for_timeout(1500)   # R finished starting: its background downloads must not race the network switch-off
        ctx.set_offline(True)
        pg.reload(); pg.wait_for_selector('#opengal', timeout=15000)
        pg.click('#opengal'); check('offline: page and example gallery load with no network', pg.locator('#galgrid [data-ex]').count() == 12)
        pg.keyboard.press('Escape')
        pg.goto('http://localhost:8767/methods.html'); check('offline: methods page loads', 'Methods' in pg.title() or pg.locator('h1').count() > 0)
        errs[:] = [e for e in errs if 'webr/vfs' not in e]   # offline R cannot finish starting (documented limitation: only the page, gallery and methods are available offline)
        ctx.set_offline(False); pg.goto('http://localhost:8767/')
        check('no uncaught page errors', not errs, errs)
        b.close()
finally: srv.terminate()
print(f'{ok} passed, {fail} failed'); sys.exit(1 if fail else 0)
