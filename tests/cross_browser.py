# Smoke test in Firefox and WebKit via Selenium: python3 tests/cross_browser.py firefox|webkit
import sys, os, time, subprocess
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait as W
from selenium.webdriver.support import expected_conditions as EC
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
which = sys.argv[1]
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8768', '-d', os.path.join(root, 'docs')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
if which == 'firefox':
    from selenium.webdriver.firefox.options import Options
    from selenium.webdriver.firefox.service import Service
    o = Options(); o.add_argument('-headless'); o.binary_location = os.environ.get('FF_BIN', '/tmp/mm/envs/ff/bin/firefox')
    d = webdriver.Firefox(options=o, service=Service(os.environ.get('GECKO', '/tmp/mm/envs/ff/bin/geckodriver')))
else:
    from selenium.webdriver import WebKitGTK
    from selenium.webdriver.webkitgtk.options import Options
    from selenium.webdriver.webkitgtk.service import Service
    o = Options(); o.binary_location = '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser'; o.add_argument('--automation')
    d = webdriver.WebKitGTK(options=o, service=Service('/usr/bin/WebKitWebDriver'))
ok = True
def check(n, c, x=''):
    global ok; ok &= bool(c); print('PASS' if c else 'FAIL', which, n, x if not c else '')
try:
    d.get('http://localhost:8768/'); print(which, d.capabilities.get('browserName'), d.capabilities.get('browserVersion'))
    W(d, 120).until(EC.presence_of_element_located((By.CSS_SELECTOR, '#rstatus.ok')))
    check('R starts', True)
    d.find_element(By.ID, 'file').send_keys(os.path.join(root, 'tests/fixtures/wide.xlsx'))
    W(d, 30).until(EC.visibility_of_element_located((By.ID, 'run')))
    d.execute_script('document.getElementById("run").click()')
    W(d, 120).until(lambda x: not x.find_element(By.ID, 'results').get_attribute('hidden'))
    time.sleep(1.5)
    check('xlsx analysis runs', '3 groups' in d.find_element(By.ID, 'side').text, d.find_element(By.ID, 'side').text)
    check('plot drawn', len(d.find_elements(By.CSS_SELECTOR, '#plot svg')) == 1)
    d.execute_script('document.getElementById("lang").click()'); time.sleep(1.5)
    check('ES switch', 'normalidad' in d.find_element(By.ID, 'fourchecks').text.lower(), d.find_element(By.ID, 'fourchecks').text)
    png = d.execute_script('''return new Promise(r=>{const s=document.querySelector("#plot svg").outerHTML;const i=new Image();i.onload=()=>{const c=document.createElement("canvas");c.width=i.width;c.height=i.height;c.getContext("2d").drawImage(i,0,0);try{r(c.toDataURL("image/png").slice(0,22))}catch(e){r("ERR "+e)}};i.onerror=()=>r("ERR load");i.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(s)})''')
    check('PNG export path works', png.startswith('data:image/png'), png)
    # V1.0: Valencian, gallery (paired + categorical + batch), PDF, session token
    d.execute_script('document.getElementById("lang").click()'); time.sleep(1.5)
    check('VAL switch', 'normalitat' in d.find_element(By.ID, 'fourchecks').text.lower(), d.find_element(By.ID, 'fourchecks').text)
    d.execute_script('document.getElementById("lang").click()')
    for ex_id, word in [('sleep', 'wilcoxon'), ('germ', 'chi'), ('genes', 'q'), ('growth', 'slopes differ'), ('dose', 'profile likelihood'), ('qpcr', 'reference: act2'), ('surv', 'log-rank')]:
        n0 = d.execute_script('return window.__whiskers.S.runs || 0')
        d.execute_script('document.getElementById("opengal").click()')
        d.execute_script(f'document.querySelector("#galgrid [data-ex={ex_id}]").click()')
        W(d, 120).until(lambda x: x.execute_script('return (window.__whiskers.S.runs || 0)') > n0)
        time.sleep(1.5)
        txt = d.execute_script('return document.body.innerText').lower()
        check(f'gallery {ex_id} runs', word in txt)
    pdf = d.execute_script('''return new Promise(async r=>{try{const m=await import("./js/session.js");const t=await m.pack({app:"whiskers",a:1,b:"x".repeat(2000),d:new Date(0)});const u=await m.unpack(t);r(u.a===1&&u.b.length===2000&&u.d instanceof Date?"ok":"bad")}catch(e){r("err "+e)}})''')
    check('session token round trip (deflate-raw)', pdf == 'ok', pdf)
finally:
    d.quit(); srv.terminate()
sys.exit(0 if ok else 1)
