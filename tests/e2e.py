# Browser tests: python3 tests/e2e.py   (serves docs/ itself on :8766)
import subprocess, time, sys, os
from playwright.sync_api import sync_playwright
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8766', '-d', os.path.join(root, 'docs')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1); ok = fail = 0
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
        check('wide.xlsx: wide layout', pg.input_value('#f_mode') == 'wide')
        check('wide.xlsx: ignored value reported', 'n/d' in pg.inner_text('#dropped'))
        pg.click('#run'); pg.wait_for_selector('#results:not([hidden])', timeout=60000)
        check('wide.xlsx: 3 groups plotted', '3 groups' in pg.inner_text('#side'), pg.inner_text('#side'))
        check('svg present', pg.locator('#plot svg').count() == 1)
        with pg.expect_download() as d: pg.click('[data-dl=svg]')
        check('svg download', d.value.suggested_filename == 'whiskers.svg')
        with pg.expect_download() as d: pg.click('[data-dl=rmd]')
        rmd = open(d.value.path()).read(); check('Rmd has readxl + sheet', 'readxl::read_excel("wide.xlsx"' in rmd and 'skip = 2' in rmd)
        with pg.expect_download() as d: pg.click('[data-dl=r]')
        check('whiskers.R download has compare_groups', 'compare_groups <-' in open(d.value.path()).read())
        with pg.expect_download() as d: pg.click('[data-dl=png]')
        check('png download is a PNG', open(d.value.path(), 'rb').read(8) == b'\x89PNG\r\n\x1a\n')
        # language switch keeps results
        pg.click('#lang'); check('ES switch re-renders results', 'Cuatro' in pg.inner_text('body') and 'normalidad' in pg.inner_text('#fourchecks').lower())
        pg.click('#lang')
        # full Spanish pass: nothing English left on screen, decimal commas, localized downloads
        pg.click('#example'); pg.wait_for_selector('#config:not([hidden])'); pg.click('#run'); pg.wait_for_selector('#results:not([hidden])', timeout=60000)
        pg.click('#lang')
        pg.wait_for_function("document.querySelector('#tables') && document.querySelector('#tables').innerText.toLowerCase().includes('estadística descriptiva')", timeout=60000)
        body = pg.inner_text('body')
        english = ['Normality', 'Equal variances', 'Passed', 'One-way', 'Tukey HSD (Tukey', 'Descriptive', 'Pairwise', 'Download', 'Choose columns', 'Header row', 'Run analysis', 'Methods text', 'Root length', 'Genotype', 'Groups sharing', 'Try an example', 'observations)', 'R version', 'Your data', 'Overall test', 'Size of the effect', 'Keep in mind', 'Highest', 'What your result means']
        left = [w for w in english if w in body]
        check('ES: no English left on screen', not left, left)
        check('ES: decimal comma in tables', ',' in pg.inner_text('#tables'), pg.inner_text('#tables')[:200])
        check('ES: document title and html lang', pg.title().startswith('Whiskers — compara') and pg.get_attribute('html', 'lang') == 'es', pg.title())
        check('ES: example data relabelled', 'genotipo' in pg.inner_text('#preview').lower() and 'raíz' in pg.inner_text('#preview').lower())
        check('ES: R test names translated', 'ANOVA de un factor' in pg.inner_text('#fourchecks'), pg.inner_text('#fourchecks'))
        with pg.expect_download() as d: pg.click('[data-dl=rmd]')
        rmd = open(d.value.path()).read(); check('ES: Rmd headings in Spanish', '## Datos' in rmd and '## Métodos' in rmd and 'Análisis con Whiskers' in rmd)
        pg.click('#lang'); pg.wait_for_function("document.querySelector('#tables').innerText.toLowerCase().includes('descriptive statistics')", timeout=60000)
        check('EN: back to English incl. example data', 'genotype' in pg.inner_text('#preview').lower() and 'Passed' in pg.inner_text('#fourchecks'))
        # replicate-number column is never the default; explanation is written from the data
        pg.evaluate("document.querySelector('#drop details').open = true"); pg.fill('#paste', 'Genotype\tPlant\tFlowers\n' + '\n'.join(f'{g}\t{i}\t{40 + i * (1 if g == "Col" else 3) + (i * 7 % 5)}' for g in ['Col', 'mut'] for i in range(1, 9)))
        pg.click('#usepaste'); check('ID column Plant is not the default value column', pg.eval_on_selector('#f_value', 'e => e.selectedOptions[0].text') == 'Flowers')
        pg.select_option('#f_value', label='Plant'); check('warning shown when an ID-like column is chosen', pg.is_visible('#idwarn') and 'replicate' in pg.inner_text('#idwarn').lower())
        pg.select_option('#f_value', label='Flowers'); pg.click('#run'); pg.wait_for_selector('#results:not([hidden])', timeout=60000)
        check('explanation headline and cards present', len(pg.inner_text('#headline')) > 20 and pg.locator('.xcard').count() >= 6, pg.inner_text('#headline'))
        # long xlsx with second factor -> two-way
        pg.set_input_files('#file', fx + '/long.xlsx'); pg.wait_for_selector('#config:not([hidden])')
        pg.select_option('#f_f2', label='Tratamiento'); pg.select_option('#f_value', label='Altura (cm)')
        pg.click('#run'); pg.wait_for_selector('#results:not([hidden]) .tablewrap', timeout=60000)
        check('long.xlsx two-way ANOVA table', 'Two-way ANOVA' in pg.inner_text('#tables'), pg.inner_text('#tables')[:200])
        # csv with decimal commas
        pg.set_input_files('#file', fx + '/es.csv'); pg.wait_for_selector('#config:not([hidden])'); pg.click('#run')
        pg.wait_for_selector('#results:not([hidden])', timeout=60000)
        check('es.csv runs (2 groups)', '2 groups' in pg.inner_text('#side'), pg.inner_text('#side'))
        # paste
        pg.evaluate("document.querySelector('#drop details').open = true"); pg.fill('#paste', 'A\tB\tC\n1\t5\t9\n2\t6\t8\n3\t5\t10\n2\t7\t9'); pg.click('#usepaste'); pg.click('#run')
        pg.wait_for_selector('#results:not([hidden])', timeout=60000); check('paste runs', '3 groups' in pg.inner_text('#side'))
        # error: one group only
        pg.fill('#paste', 'g\tv\na\t1\na\t2\na\t3'); pg.click('#usepaste'); pg.click('#run'); pg.wait_for_selector('#err:not([hidden])', timeout=30000)
        check('single group gives readable error', 'least 2' in pg.inner_text('#err') or 'group' in pg.inner_text('#err').lower(), pg.inner_text('#err'))
        check('no uncaught page errors', not errs, errs)
        b.close()
finally: srv.terminate()
print(f'{ok} passed, {fail} failed'); sys.exit(1 if fail else 0)
