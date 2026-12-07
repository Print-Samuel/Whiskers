# Runs every gallery example in the browser, captures the generated R script and the web p-value, writes /tmp/whiskers-gallery-repro.json
# then:  node tests/audit/repro_gallery.mjs
import json, os, re, subprocess, sys, time
from playwright.sync_api import sync_playwright
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8803', '-d', os.path.join(root, 'docs')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
out = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(locale='en-US'); pg.goto('http://localhost:8803/'); pg.wait_for_function('window.__whiskers', timeout=60000)
        ids = pg.evaluate("import('./js/examples.js').then(m=>m.EXAMPLES.map(e=>({id:e.id,rows:e.rows})))")
        for ex in ids:
            n0 = pg.evaluate('window.__whiskers.S.runs || 0'); pg.click('#opengal'); pg.click(f'#galgrid [data-ex={ex["id"]}]')
            pg.wait_for_function(f'(window.__whiskers.S.runs || 0) > {n0}', timeout=120000); pg.wait_for_timeout(1500)
            code = pg.evaluate("document.querySelector('#" + ('brcode' if ex['id'] == 'genes' else 'rcode') + "').textContent")
            last = pg.evaluate("(()=>{const l=window.__whiskers.S.last; const j=l&&l.j; const r=j&&(j.res||j.cells); return {kind:j&&j.kind, p:r&&r.omnibus&&r.omnibus.p}})()") if ex['id'] != 'genes' else {'kind': 'batch', 'p': None}
            tsv = '\n'.join('\t'.join(str(c) for c in row) for row in ex['rows'])
            out.append(dict(name=ex['id'], code=code, tsv=tsv, web=last))
        b.close()
finally:
    srv.kill()
json.dump(out, open('/tmp/whiskers-gallery-repro.json', 'w'))
print('captured', len(out), [(o['name'], o['web']) for o in out])
