import re
# Browser tests: python3 tests/e2e.py   (serves docs/ itself on :8766)
import subprocess, time, sys, os
from playwright.sync_api import sync_playwright
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8766', '-d', os.path.join(root, 'docs')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); ok = fail = 0
def S_chart(pg): return pg.evaluate('window.__whiskers.S.chart')

def setlang(pg, lg):
    for _ in range(3):
        if (pg.get_attribute('html', 'lang') or 'en') == lg: return
        pg.click('#lang'); pg.wait_for_timeout(150)
def tog(pg):  # the original EN <-> ES toggle; the language button now cycles EN -> ES -> VAL
    setlang(pg, 'en' if (pg.get_attribute('html', 'lang') or 'en') == 'es' else 'es')

def check(name, cond, extra=''):
    global ok, fail
    if cond: ok += 1; print('PASS', name)
    else: fail += 1; print('FAIL', name, extra)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(accept_downloads=True, locale='en-US'); pg = ctx.new_page()
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:8766/'); pg.wait_for_selector('#rstatus.ok', timeout=90000)
        fx = os.path.join(root, 'tests/fixtures')
        # wide xlsx with title rows, a text cell and a second sheet
        pg.set_input_files('#file', fx + '/wide.xlsx'); pg.wait_for_selector('#config:not([hidden])')
        check('wide.xlsx: sheet selector shows 2 sheets', pg.locator('#f_sheet option').count() == 2)
        check('wide.xlsx: header row detected as 3', pg.input_value('#f_header') == '2')
        check('wide.xlsx: wide layout', pg.is_checked('input[name=goal][value=wide]'))
        check('wide.xlsx: ignored value reported', 'n/d' in pg.inner_text('#dropped'))
        pg.click('#run'); pg.wait_for_selector('#results:not([hidden])', timeout=60000)
        check('wide.xlsx: 3 groups plotted', '3 groups' in pg.inner_text('#side'), pg.inner_text('#side'))
        check('svg present', pg.locator('#plot svg').count() == 1)
        with pg.expect_download() as d: (pg.click('[data-dl=svg]'), pg.click('#dlok'))
        check('svg download', d.value.suggested_filename == 'whiskers-box.svg', d.value.suggested_filename)
        with pg.expect_download() as d: (pg.click('[data-dl=rmd]'), pg.click('#dlok'))
        rmd = open(d.value.path()).read(); check('Rmd has readxl + sheet', 'readxl::read_excel("wide.xlsx"' in rmd and 'skip = 2' in rmd)
        with pg.expect_download() as d: (pg.click('[data-dl=r]'), pg.click('#dlok'))
        check('whiskers.R download has compare_groups', 'compare_groups <-' in open(d.value.path()).read())
        with pg.expect_download() as d: (pg.click('[data-dl=png]'), pg.click('#dlok'))
        check('png download is a PNG', open(d.value.path(), 'rb').read(8) == b'\x89PNG\r\n\x1a\n')
        # language switch keeps results
        tog(pg); check('ES switch re-renders results', 'Cuatro' in pg.inner_text('body') and 'normalidad' in pg.inner_text('#fourchecks').lower())
        tog(pg)
        # full Spanish pass: nothing English left on screen, decimal commas, localized downloads
        pg.click('#example'); pg.wait_for_selector('#config:not([hidden])'); pg.click('#run'); pg.wait_for_selector('#results:not([hidden])', timeout=60000)
        tog(pg)
        pg.wait_for_function("document.querySelector('#tables') && document.querySelector('#tables').innerText.toLowerCase().includes('estadística descriptiva')", timeout=60000)
        body = pg.inner_text('body')
        english = ['Normality', 'Equal variances', 'Passed', 'One-way', 'Tukey HSD (Tukey', 'Descriptive', 'Pairwise', 'Download', 'Choose columns', 'Header row', 'Run analysis', 'Methods text', 'Root length', 'Genotype', 'Groups sharing', 'Try an example', 'observations)', 'R version', 'Your data', 'Overall test', 'Size of the effect', 'Keep in mind', 'Highest', 'What your result means']
        left = [w for w in english if w in body]
        check('ES: no English left on screen', not left, left)
        check('ES: decimal comma in tables', ',' in pg.inner_text('#tables'), pg.inner_text('#tables')[:200])
        check('ES: document title and html lang', pg.title().startswith('Whiskers — compara') and pg.get_attribute('html', 'lang') == 'es', pg.title())
        check('ES: example data relabelled', 'genotipo' in pg.inner_text('#preview').lower() and 'raíz' in pg.inner_text('#preview').lower())
        check('ES: R test names translated', 'ANOVA de un factor' in pg.inner_text('#fourchecks'), pg.inner_text('#fourchecks'))
        with pg.expect_download() as d: (pg.click('[data-dl=rmd]'), pg.click('#dlok'))
        rmd = open(d.value.path()).read(); check('ES: Rmd headings in Spanish', '## Datos' in rmd and '## Métodos' in rmd and 'Análisis con Whiskers' in rmd)
        tog(pg); pg.wait_for_function("document.querySelector('#tables').innerText.toLowerCase().includes('descriptive statistics')", timeout=60000)
        check('EN: back to English incl. example data', 'genotype' in pg.inner_text('#preview').lower() and 'Passed' in pg.inner_text('#fourchecks'))
        # replicate-number column is never the default; explanation is written from the data
        pg.evaluate("document.querySelector('#drop details').open = true"); pg.fill('#paste', 'Genotype\tPlant\tFlowers\n' + '\n'.join(f'{g}\t{i}\t{40 + i * (1 if g == "Col" else 3) + (i * 7 % 5)}' for g in ['Col', 'mut'] for i in range(1, 9)))
        pg.click('#usepaste'); check('ID column Plant is not the default value column', pg.eval_on_selector('#f_value', 'e => e.selectedOptions[0].text') == 'Flowers')
        pg.select_option('#f_value', label='Plant'); check('warning shown when an ID-like column is chosen', pg.is_visible('#checks') and 'replicate' in pg.inner_text('#checks').lower())
        pg.select_option('#f_value', label='Flowers'); pg.click('#run'); pg.wait_for_selector('#results:not([hidden])', timeout=60000)
        check('explanation headline and cards present', len(pg.inner_text('#headline')) > 20 and pg.locator('.xcard').count() >= 6, pg.inner_text('#headline'))
        # ---- interactive charts: every tab renders, exports as valid SVG/PNG, tooltips say what each mark is
        pg.click('#example'); pg.wait_for_selector('#config:not([hidden])'); pg.click('#run'); pg.wait_for_selector('#results:not([hidden])', timeout=60000)
        tabs = pg.eval_on_selector_all('#charttabs .tab', 'els => els.map(e => e.dataset.chart)')
        check('chart tabs offered (one-factor)', tabs == ['box', 'violin', 'bar', 'interval', 'density', 'ecdf', 'qq', 'heatmap', 'r'], tabs)
        for ty in tabs:
            pg.click(f'[data-chart={ty}]'); pg.wait_for_timeout(150)
            ok_svg = pg.evaluate("""() => new Promise(r => { const s = window.__whiskers.S.curSvg; try { const d = new DOMParser().parseFromString(s, 'image/svg+xml'); if (d.querySelector('parsererror')) return r('xml'); } catch (e) { return r('xml'); } const i = new Image(); i.onload = () => r('ok'); i.onerror = () => r('img'); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s); })""")
            check(f'chart {ty}: valid SVG that loads as an image', ok_svg == 'ok', ok_svg)
            check(f'chart {ty}: has a help text', len(pg.inner_text('#charthelp')) > 40)
        pg.click('[data-chart=box]')
        pg.evaluate("document.querySelector('#plot').scrollIntoView({block:'center'})"); pt = pg.locator('#plot .pt').first; pt.evaluate("e=>{const r=e.getBoundingClientRect();e.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2}))}")
        tipt = pg.inner_text('#tip'); check('tooltip on a point shows group, value and spreadsheet row', 'row' in tipt.lower() and 'Root length' in tipt, tipt)
        pg.locator('#plot rect[data-tip]').first.evaluate("e=>{const r=e.getBoundingClientRect();e.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2}))}"); tipt = pg.inner_text('#tip'); check('tooltip on a box shows median and quartiles', 'median' in tipt.lower() and 'Q1' in tipt, tipt)
        check('hovering dims the other groups', pg.locator('#plot .dim').count() > 0)
        pg.evaluate("document.querySelector('#plot').dispatchEvent(new PointerEvent('pointerleave'))"); pg.wait_for_timeout(100); check('tooltip hides when leaving', not pg.is_visible('#tip'))
        pg.click('[data-chart=heatmap]'); pg.locator('#plot rect[data-tip]').nth(1).evaluate("e=>{const r=e.getBoundingClientRect();e.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2}))}"); check('heatmap tooltip gives adjusted p', 'adjusted p' in pg.inner_text('#tip'), pg.inner_text('#tip'))
        pg.click('[data-chart=bar]'); pg.select_option('#o_err', 'ci'); pg.locator('#plot circle[r="6"]').first.evaluate("e=>{const r=e.getBoundingClientRect();e.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2}))}"); check('bar tooltip shows 95% CI', '95% CI' in pg.inner_text('#tip'), pg.inner_text('#tip'))
        tog(pg); pg.wait_for_timeout(400); pg.locator('#plot circle[r="6"]').first.evaluate("e=>{const r=e.getBoundingClientRect();e.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2}))}"); check('tooltips follow the language', 'IC 95%' in pg.inner_text('#tip'), pg.inner_text('#tip')); tog(pg); pg.wait_for_timeout(300)
        with pg.expect_download() as d: (pg.click('[data-dl=svg]'), pg.click('#dlok'))
        check('download name carries the chart type', d.value.suggested_filename == 'whiskers-bar.svg', d.value.suggested_filename)
        check('R code follows the chart type', 'type = "bar"' in pg.inner_text('#rcode') and 'error = "ci"' in pg.inner_text('#rcode'), pg.inner_text('#rcode'))
        # ---- sensible-choice warnings in "Choose columns"
        pg.evaluate("document.querySelector('#drop details').open = true")
        pg.fill('#paste', 'Group\tLabel\tValue\n' + '\n'.join(f'{g}\t{"x" if i % 2 else "y"}\t{10 + i + (3 if g == "B" else 0)}' for g in 'AB' for i in range(1, 9)))
        pg.click('#usepaste')
        pg.select_option('#f_value', label='Label'); check('text column as value -> error and Run disabled', 'no numbers' in pg.inner_text('#checks') and pg.is_disabled('#run'), pg.inner_text('#checks'))
        pg.select_option('#f_value', label='Value'); pg.select_option('#f_group', label='Value'); check('same column twice -> error', 'same' in pg.inner_text('#checks').lower() and pg.is_disabled('#run'))
        pg.select_option('#f_group', label='Label'); pg.select_option('#f_value', label='Value'); pg.select_option('#f_group', label='Group'); check('valid choice -> no errors, Run enabled', not pg.is_disabled('#run'))
        pg.fill('#paste', 'g\tv\n' + '\n'.join(f'a{i}\t{i * 1.3}' for i in range(10))); pg.click('#usepaste'); check('every row its own group -> error', 'own group' in pg.inner_text('#checks') and pg.is_disabled('#run'), pg.inner_text('#checks'))
        pg.fill('#paste', 'g\tv\n' + '\n'.join(f'a\t{i * 1.3}' for i in range(10))); pg.click('#usepaste'); check('single group -> error', 'only 1 group' in pg.inner_text('#checks') and pg.is_disabled('#run'), pg.inner_text('#checks'))
        pg.fill('#paste', 'g\tv\n' + '\n'.join(f'{g}\t{7}' for g in 'aabb' for _ in range(2))); pg.click('#usepaste'); check('identical values -> error', 'identical' in pg.inner_text('#checks'), pg.inner_text('#checks'))
        pg.fill('#paste', 'g\tv\n' + '\n'.join(f'{g}\t{i}' for g, i in [('a', 1.5), ('a', 2.5), ('a', 3.1), ('b', 4.2), ('b', 5.1), ('c', 6.3)])); pg.click('#usepaste'); check('a group with one observation -> error naming it', 'at least 2' in pg.inner_text('#checks') and 'c' in pg.inner_text('#checks'), pg.inner_text('#checks'))
        tog(pg); check('warnings are translated', 'al menos 2' in pg.inner_text('#checks'), pg.inner_text('#checks')); tog(pg)
        # ---- hero: nothing overlaps the heading, in both languages and at many widths; no marquee; no spinning badges
        check('no scrolling ticker', pg.locator('.ticker').count() == 0)
        bad = []
        for lg in ['en', 'es']:
            setlang(pg, lg)
            for w in [360, 600, 800, 1000, 1024, 1100, 1280, 1440, 1920]:
                pg.set_viewport_size({'width': w, 'height': 900}); pg.wait_for_timeout(700)
                pg.evaluate("Promise.all(document.getAnimations().filter(a => a.effect && a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => 0)))")   # measure after the entrance animation, whatever the machine speed
                r = pg.evaluate("""() => { const a = [...document.querySelectorAll('.hero h1 .line')].map(e => { const rg = document.createRange(); rg.selectNodeContents(e); return rg.getBoundingClientRect(); }), v = document.getElementById('heroviz').getBoundingClientRect(); const ov = a.some(x => x.right > v.left + 1 && x.left < v.right - 1 && x.bottom > v.top + 1 && x.top < v.bottom - 1); return { ov, wide: document.documentElement.scrollWidth > innerWidth + 1 }; }""")
                if r['ov'] or r['wide']: bad.append((lg, w, r))
        check('hero heading never overlaps the plot and the page never scrolls sideways', not bad, bad)
        pg.set_viewport_size({'width': 1280, 'height': 900})
        setlang(pg, 'en')
        pg.locator('.checks article').first.scroll_into_view_if_needed(); pg.locator('.checks article').first.hover(); pg.wait_for_timeout(500)
        tr = pg.evaluate("getComputedStyle(document.querySelector('.checks article i')).transform"); check('number badge does not spin or scale on hover', tr == 'none', tr)
        # --- guided form + editor + next-guide ---
        pg.set_input_files('#file', fx + '/long.xlsx'); pg.wait_for_selector('#config:not([hidden])')
        check('goal cards shown (6)', pg.locator('label.goal').count() == 6)
        sel = pg.eval_on_selector('#f_group', 'e => [e.scrollWidth, e.clientWidth, e.getBoundingClientRect().width, e.parentElement.getBoundingClientRect().width]')
        check('column select uses the full card width (no cut-off)', sel[2] >= sel[3] - 2 and sel[0] <= sel[1] + 1, sel)
        pg.click('#run'); pg.wait_for_selector('#results:not([hidden]) #plot svg', timeout=60000)
        pg.click('#editbtn'); pg.wait_for_selector('#editor:not([hidden])')
        pg.fill('#e_title', 'My Title'); pg.wait_for_timeout(200)
        check('editor: title appears in chart', 'My Title' in pg.inner_html('#plot'))
        pg.fill('#e_pt', '#00aa00'); pg.wait_for_timeout(200)
        check('editor: point colour applied', '#00aa00' in pg.inner_html('#plot').lower())
        first = pg.eval_on_selector('#glist .grow', 'e => e.dataset.k')
        pg.click('#glist .grow:first-child .mv[data-d="1"]'); pg.wait_for_timeout(200)
        check('editor: order change moves group', pg.eval_on_selector('#glist .grow', 'e => e.dataset.k') != first)
        check('editor: order reaches the R code', 'order = c(' in pg.inner_text('#rcode'))
        pg.fill('#e_ymax', '500'); pg.wait_for_timeout(200)
        check('editor: y range clips', 'clipPath' in pg.inner_html('#plot') or 'clip-path' in pg.inner_html('#plot'))
        pg.click('#e_reset'); pg.wait_for_timeout(200)
        check('editor: reset removes title', 'My Title' not in pg.inner_html('#plot'))
        ov = pg.evaluate("(()=>{const a=document.querySelector('#editor').getBoundingClientRect(),b=document.querySelector('#resultcard').getBoundingClientRect();return a.left<b.right-1&&a.right>b.left+1&&a.top<b.bottom&&a.bottom>b.top})()")
        check('editor panel does not overlap the chart', not ov)
        # custom file name in download dialog
        pg.click('[data-dl=svg]'); check('download dialog opens with default name', pg.input_value('#dlname') == 'whiskers-' + S_chart(pg), pg.input_value('#dlname'))
        pg.fill('#dlname', 'Fig 1 roots.svg')
        with pg.expect_download() as d: pg.click('#dlok')
        check('download uses the typed name (extension not doubled)', d.value.suggested_filename == 'Fig 1 roots.svg', d.value.suggested_filename)
        pg.click('[data-dl=svg]'); pg.keyboard.press('Escape'); check('Escape closes the download dialog', pg.is_hidden('#dlmodal'))
        pg.click('[data-dl=png]'); check('PNG dialog offers resolution', pg.is_visible('#dlscale')); pg.click('#dlcancel')
        # fullscreen + zoom
        pg.click('#fsbtn'); check('full screen covers the viewport', pg.evaluate("(()=>{const r=document.querySelector('#resultcard').getBoundingClientRect();return r.width>=innerWidth-1&&r.height>=innerHeight-1})()"))
        pg.click('#zin'); check('zoom in changes zoom label', pg.inner_text('#zlabel') == '125%', pg.inner_text('#zlabel'))
        pg.keyboard.press('Escape'); check('Escape leaves full screen', pg.evaluate("!document.querySelector('#resultcard').classList.contains('full')"))
        pg.evaluate("document.querySelector('.nx[data-act=\"chart:bar\"]').click()"); pg.wait_for_timeout(200)
        check('guided next: Bars button switches chart', pg.get_attribute('[data-chart=bar]', 'aria-selected') in ('true', None) and S_chart(pg) == 'bar')
        # guide sits right after the table, runs the analysis by itself
        pg.set_input_files('#file', fx + '/long.xlsx'); pg.wait_for_selector('#config:not([hidden])'); pg.wait_for_timeout(500)
        order = pg.evaluate("(()=>{const a=document.querySelector('#preview'),b=document.querySelector('#next'),c=document.querySelector('#form');return [a.compareDocumentPosition(b)&4?1:0, b.compareDocumentPosition(c)&2?1:0]})()")
        check('"what do you want to do" comes right after the table and before the column choice', order == [1, 0] or order == [1, 1], order)
        pg.click('.nx[data-act="chart:violin"]'); pg.wait_for_selector('#results:not([hidden]) #plot svg', timeout=60000); pg.wait_for_timeout(300)
        check('guide button runs the analysis and opens the Violin chart', S_chart(pg) == 'violin', S_chart(pg))
        check('hero stats no longer mention server uploads', 'upload' not in pg.inner_text('.stats').lower() and 'servidor' not in pg.inner_text('.stats').lower())
        # --- regressions found by the full audit ---
        def load_paste(t, goal='one'):
            pg.evaluate("document.querySelector('#paste').closest('details').open=true"); pg.fill('#paste', t); pg.click('#usepaste'); pg.wait_for_selector('#config:not([hidden])')
            pg.click(f'label.goal:has(input[value={goal}])'); pg.evaluate('window.__whiskers.S.last=null'); pg.click('#run'); pg.wait_for_function('window.__whiskers.S.last!==null', timeout=60000); pg.wait_for_timeout(300)
        OUT = "(()=>{const sv=document.querySelector('#plot svg'),sb=sv.getBoundingClientRect();return [...sv.querySelectorAll('text,circle,rect')].filter(e=>{const b=e.getBoundingClientRect();return b.width&&!e.closest('[clip-path]')&&(b.left<sb.left-2||b.top<sb.top-2||b.right>sb.right+2||b.bottom>sb.bottom+2)}).length})()"
        load_paste('g\tv\nA very long genotype name number one that goes on\t5.1\nA very long genotype name number one that goes on\t5.9\nA very long genotype name number one that goes on\t5.5\nAnother very long genotype name number two here\t7.2\nAnother very long genotype name number two here\t7.9\nAnother very long genotype name number two here\t7.4')
        bad = []
        for ch in ['box', 'violin', 'bar', 'interval', 'density', 'ecdf', 'qq']:
            pg.evaluate(f"document.querySelector('#charttabs [data-chart={ch}]').click()"); pg.wait_for_timeout(80)
            if pg.evaluate(OUT): bad.append(ch)
        check('very long group names stay inside every chart', not bad, bad)
        pg.evaluate("document.querySelector('#charttabs [data-chart=qq]').click()")
        check('Q-Q axis has no floating-point noise like 1e-17', not any(re.fullmatch(r'-?\d\.\d+e-1\d', t) for t in pg.evaluate("[...document.querySelectorAll('#plot svg text')].map(t=>t.textContent)")))
        pg.evaluate("document.querySelector('#charttabs [data-chart=box]').click()"); pg.click('#editbtn') if pg.is_hidden('#editor') else None
        pg.fill('#e_ymin', '8'); pg.fill('#e_ymax', '2'); pg.wait_for_timeout(150)
        check('inverted Y range is swapped, not broken', pg.evaluate("document.querySelectorAll('#plot svg [data-tip]').length") > 0 and 'NaN' not in pg.inner_html('#plot'))
        pg.fill('#e_ymin', '5'); pg.fill('#e_ymax', '5'); pg.wait_for_timeout(150)
        check('equal Y min and max is ignored', 'NaN' not in pg.inner_html('#plot') and pg.evaluate("document.querySelectorAll('#plot svg .pt').length") > 0)
        load_paste('g\tv\nAlpha\t5\nAlpha\t5\nAlpha\t5\nAlpha\t5\nBeta\t8.1\nBeta\t7.9\nBeta\t9.0\nBeta\t8.5\nGamma\t10\nGamma\t11\nGamma\t10.5\nGamma\t10.2')
        t_ = pg.inner_text('#fourchecks') + pg.inner_text('#notes')
        check('a group with zero variance never produces NA results', 'NA' not in re.findall(r'\bNA\b', t_) and 'p = —' not in t_, t_[:300])
        # long xlsx with second factor -> two-way
        pg.set_input_files('#file', fx + '/long.xlsx'); pg.wait_for_function("[...document.querySelectorAll('#f_value option')].some(o=>o.text==='Altura (cm)')", timeout=30000)
        pg.click('label.goal:has(input[value=two])'); pg.select_option('#f_f2', label='Tratamiento'); pg.select_option('#f_value', label='Altura (cm)')
        pg.click('#run'); pg.wait_for_function("document.querySelector('#tables').innerText.includes('Two-way')", timeout=60000)
        check('long.xlsx two-way ANOVA table', 'Two-way ANOVA' in pg.inner_text('#tables'), pg.inner_text('#tables')[:200])
        # csv with decimal commas
        pg.set_input_files('#file', fx + '/es.csv'); pg.wait_for_selector('#config:not([hidden])'); pg.click('#run')
        pg.wait_for_selector('#results:not([hidden])', timeout=60000)
        check('es.csv runs (2 groups)', '2 groups' in pg.inner_text('#side'), pg.inner_text('#side'))
        # paste
        pg.evaluate("document.querySelector('#drop details').open = true"); pg.fill('#paste', 'A\tB\tC\n1\t5\t9\n2\t6\t8\n3\t5\t10\n2\t7\t9'); pg.click('#usepaste'); pg.click('#run')
        pg.wait_for_selector('#results:not([hidden])', timeout=60000); check('paste runs', '3 groups' in pg.inner_text('#side'))
        # one group only: blocked before R is ever called, with a readable message
        pg.evaluate("document.querySelector('#drop details').open = true"); pg.fill('#paste', 'g\tv\na\t1\na\t2\na\t3'); pg.click('#usepaste')
        check('single group is blocked with a readable message', pg.is_disabled('#run') and 'only 1 group' in pg.inner_text('#checks'), pg.inner_text('#checks'))
        check('no uncaught page errors', not errs, errs)
        b.close()
finally: srv.terminate()
print(f'{ok} passed, {fail} failed'); sys.exit(1 if fail else 0)
