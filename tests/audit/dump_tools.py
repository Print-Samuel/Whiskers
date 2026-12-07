import subprocess,time,json
from playwright.sync_api import sync_playwright
subprocess.Popen(['python3','-m','http.server','8130','-d','docs'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
out=[]
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(); pg.goto('http://localhost:8130/'); pg.wait_for_function('window.__whiskers',timeout=60000)
    for ex in ['growth','dose','qpcr','surv']:
        n0=pg.evaluate('window.__whiskers.S.runs||0'); pg.click('#opengal'); pg.click(f'#galgrid [data-ex={ex}]')
        pg.wait_for_function(f'(window.__whiskers.S.runs||0)>{n0}',timeout=120000); pg.wait_for_timeout(500)
        d=pg.evaluate("(()=>{const w=window.__whiskers,T=w.tools,l=T.last; return {keys:Object.keys(l()||{}), j:l().j, tsv:window.__whiskers.S.sheets[0].data.map(r=>r.join('\\t')).join('\\n'), script:T.script(l())}})()")
        print(ex,d['keys'], (d['script'] or '')[:100].replace('\n',' | '))
        out.append({'name':ex,**d})
    json.dump(out,open('/tmp/tools-dump.json','w')); b.close()
