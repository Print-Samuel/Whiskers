import os
import json, subprocess, time, re, sys
import numpy as np
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8797'],cwd=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','docs'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
rng=np.random.default_rng(7)
def tsv(rows): return '\n'.join('\t'.join(str(c) for c in r) for r in rows)
def long(groups, f2=None, dec='.', name='v'):
    rows=[['g']+(['f2'] if f2 else [])+[name]]
    for gi,(gn,vals) in enumerate(groups):
        for i,v in enumerate(vals):
            r=[gn]+([f2[gi][i] if isinstance(f2[gi],list) else f2[gi]] if f2 else [])+[str(v).replace('.',dec)]
            rows.append(r)
    return tsv(rows)
nrm=lambda m,s,n:[round(float(x),3) for x in rng.normal(m,s,n)]
D={}
D['one3_bal']=('one',long([('Alpha',nrm(10,1,8)),('Beta',nrm(12,1,8)),('Gamma',nrm(15,1,8))]))
D['one2']=('one',long([('Alpha',nrm(10,1,9)),('Beta',nrm(12,1,9))]))
D['one5_skew_unbal']=('one',long([(f'G{i}',[round(float(x),3) for x in rng.lognormal(i*0.3,0.9,n)]) for i,n in enumerate([4,9,6,12,5])]))
D['counts_ties']=('one',long([('Alpha',[int(x) for x in rng.poisson(3,10)]),('Beta',[int(x) for x in rng.poisson(6,10)]),('Gamma',[int(x) for x in rng.poisson(9,10)])]))
D['const_group']=('one',long([('Alpha',[5,5,5,5]),('Beta',nrm(8,1,6)),('Gamma',nrm(10,1,6))]))
D['all_same']=('one',long([('Alpha',[3,3,3,3]),('Beta',[3,3,3,3])]))
D['tiny_n2']=('one',long([('Alpha',[1.2,1.5]),('Beta',[2.1,2.4]),('Gamma',[3.3,3.9])]))
D['one_obs_group']=('one',long([('Alpha',[1.2,1.5,1.4]),('Beta',[2.1])]))
D['many12']=('one',long([(f'Line{i:02d}',nrm(i*0.4,1,5)) for i in range(12)]))
D['weird_names']=('one',long([('Col-0 <b>&"x"',nrm(5,1,6)),("mut'1|a",nrm(7,1,6)),('日本語 ñ',nrm(9,1,6))]))
D['long_names']=('one',long([('A very long genotype name number one that goes on',nrm(5,1,6)),('Another very long genotype name number two here',nrm(7,1,6))]))
D['neg_big']=('one',long([('Alpha',[round(x*1e6,2) for x in nrm(-5,1,6)]),('Beta',[round(x*1e6,2) for x in nrm(5,1,6)]),('Gamma',[round(x*1e6,2) for x in nrm(0,1,6)])]))
D['tiny_vals']=('one',long([('Alpha',[round(x*1e-6,9) for x in nrm(5,1,6)]),('Beta',[round(x*1e-6,9) for x in nrm(7,1,6)])]))
D['dec_comma']=('one',long([('Alpha',nrm(10,1,6)),('Beta',nrm(12,1,6))],dec=','))
D['with_missing']=('one','g\tv\nAlpha\t1.2\nAlpha\t\nAlpha\tabc\nAlpha\t1.8\nAlpha\t1.5\nBeta\t3.1\nBeta\t3.4\nBeta\t2.9\nBeta\t3.3')
def two(bal):
    rows=[['A','B','v']]
    for a in ['WT','mut1','mut2']:
        for b_ in ['Ctrl','Treat']:
            n=6 if bal else int(rng.integers(3,9))
            for v in nrm(['WT','mut1','mut2'].index(a)*1.5+(['Ctrl','Treat'].index(b_))*1.0,1,n): rows.append([a,b_,v])
    return tsv(rows)
D['two_bal']=('two',two(True)); D['two_unbal']=('two',two(False))
D['wide3']=('wide',tsv([['WT','mutA','mutB']]+[[nrm(5,1,1)[0],nrm(7,1,1)[0],nrm(9,1,1)[0]] for _ in range(8)]))
D['wide_ragged']=('wide','WT\tmutA\tmutB\n5.1\t7.2\t9.1\n5.4\t7.5\t9.4\n5.0\t\t9.0\n4.9\t\t')

ENG=re.compile(r"\b(the|and|with|between|groups?|differ\w*|observations?|download|were|because|from|your|each|significant|assumption\w*|variance\w*|means|value)\b",re.I)
problems={}; REPRO=[]
def prob(key,msg):
    problems.setdefault(key,[]); 
    if msg not in problems[key]: problems[key].append(msg)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(accept_downloads=True,locale='en-US',viewport={'width':1280,'height':900}); pg=ctx.new_page()
    errs=[]
    pg.on('pageerror',lambda e:errs.append('pageerror: '+str(e)[:200])); pg.on('console',lambda m: errs.append('console: '+m.text[:200]) if m.type=='error' else None)
    pg.goto('http://localhost:8797/'); pg.wait_for_function("window.__whiskers",timeout=60000); pg.wait_for_timeout(2500)
    nstates=0
    def load(kind,text):
        pg.evaluate("document.querySelector('#paste').closest('details').open=true"); pg.fill('#paste',text); pg.click('#usepaste'); pg.wait_for_selector('#config:not([hidden])')
        if kind=='two': pg.click('label.goal:has(input[value=two])')
        elif kind=='wide': pg.click('label.goal:has(input[value=wide])')
        elif kind=='one': pg.click('label.goal:has(input[value=one])')
        pg.wait_for_timeout(120)
    def check_svg(key,where):
        r=pg.evaluate("""(()=>{const sv=document.querySelector('#plot svg');if(!sv)return {none:true};const s=new XMLSerializer().serializeToString(sv);
          const doc=new DOMParser().parseFromString(s,'image/svg+xml');const pe=doc.querySelector('parsererror');
          const bad=/NaN|undefined|Infinity|\\[object/.test(s);
          const tips=[...sv.querySelectorAll('[data-tip]')].map(e=>e.getAttribute('data-tip'));
          const badtip=tips.filter(t=>/NaN|undefined|Infinity|null/.test(t)).slice(0,2);
          const bb=sv.getBoundingClientRect();
          const sb=sv.getBoundingClientRect(); let out=0;
          sv.querySelectorAll('text,circle,rect').forEach(e=>{const b=e.getBoundingClientRect(); if(b.width===0&&b.height===0)return; if(b.left<sb.left-2||b.top<sb.top-2||b.right>sb.right+2||b.bottom>sb.bottom+2)out++});
          return {xml:pe?pe.textContent.slice(0,100):null,bad,badtip,w:bb.width,h:bb.height,ntips:tips.length,out}})()""")
        if r.get('none'): prob(key,f'{where}: no svg'); return
        if r['xml']: prob(key,f'{where}: invalid XML {r["xml"]}')
        if r['bad']: prob(key,f'{where}: NaN/undefined in SVG')
        if r['badtip']: prob(key,f'{where}: bad tooltip {r["badtip"]}')
        if r['out']>0: prob(key,f'{where}: {r["out"]} elements outside viewBox')
        if r['h']<50: prob(key,f'{where}: svg too small {r["w"]}x{r["h"]}')
    for lang in ['en','es','ca']:
        if lang!='en': pg.click('#lang'); pg.wait_for_timeout(300)
        for name,(kind,text) in D.items():
            for test in ['auto','anova','welch','kruskal']:
                key=f'{lang}/{name}/{test}'
                try:
                    load(kind,text)
                    pg.evaluate(f"window.__whiskers.S.test='{test}'"); pg.evaluate("window.__whiskers.S.last=null")
                    blocked=pg.is_disabled('#run')
                    if blocked:
                        # expected for invalid data: make sure a message is shown
                        msg=pg.inner_text('#checks'); 
                        if not msg.strip(): prob(key,'Run disabled but no message')
                        if test=='auto': print('  blocked',key,'→',msg.replace('\n',' | ')[:120])
                        if 'undefined' in msg or 'NaN' in msg: prob(key,'bad text in checks')
                        break
                    pg.click('#run')
                    try: pg.wait_for_function("window.__whiskers.S.last!==null || !document.querySelector('#err').hidden",timeout=60000)
                    except Exception: prob(key,'timeout running'); continue
                    if pg.evaluate("window.__whiskers.S.last===null"):
                        em=pg.inner_text('#err'); print('  error',key,'→',em[:150].replace('\n',' '))
                        if 'undefined' in em or 'NaN' in em or ('[' in em and 'object' in em): prob(key,'bad error text '+em[:80])
                        if lang!='en' and ENG.search(em): prob(key,'English in error: '+em[:120])
                        continue
                    nstates+=1
                    if lang=='en' and test in ('auto','kruskal'):
                        info=pg.evaluate("(()=>{const S=window.__whiskers.S,j=S.last.j,r=j.kind==='two'?j.cells:j.res;return {code:document.querySelector('#rcode').textContent,p:j.kind==='two'?null:j.res.omnibus.p,F:j.kind==='two'?j.anova.map(t=>t.F):null,kind:j.kind,letters:r.letters}})()")
                        REPRO.append(dict(name=name,test=test,tsv=text,**info))
                    # text checks
                    txt=pg.evaluate("(()=>{const c=document.querySelector('#results').cloneNode(true);c.querySelectorAll('#rcode,pre,code').forEach(e=>e.remove());return c.innerText})()")
                    if re.search(r'NaN|undefined|Infinity|\[object|\bnull\b',txt): prob(key,'NaN/undefined in results text: '+re.search(r'.{30}(NaN|undefined|Infinity|\[object|\bnull\b).{30}',txt.replace('\n',' ')).group(0) if re.search(r'.{30}(NaN|undefined|Infinity|\[object|\bnull\b).{30}',txt.replace('\n',' ')) else 'NaN-ish')
                    if lang!='en':
                        m=ENG.findall(txt)
                        if m: 
                            ctx_=[l for l in txt.split('\n') if ENG.search(l)][:3]
                            prob(key,'English in ES results: '+' || '.join(c[:110] for c in ctx_))
                    # overflow
                    ov=pg.evaluate("document.documentElement.scrollWidth>innerWidth+1")
                    if ov: prob(key,'horizontal page overflow')
                    # all charts
                    charts=pg.evaluate("[...document.querySelectorAll('#charttabs [data-chart]')].map(b=>b.dataset.chart)")
                    for ch in charts:
                        pg.evaluate(f"document.querySelector('#charttabs [data-chart={ch}]').click()"); pg.wait_for_timeout(60)
                        if ch=='r':
                            ok=pg.evaluate("!!document.querySelector('#plot svg')")
                            if not ok: prob(key,'R figure missing')
                            continue
                        check_svg(key,f'chart {ch}')
                        if ch in('bar','interval'):
                            for er in ['sd','sem','ci']:
                                try: pg.select_option('#o_err',er)
                                except Exception: break
                                check_svg(key,f'chart {ch} err={er}')
                        if ch in('box','violin','bar','interval'):
                            try:
                                pg.evaluate("document.querySelector('#o_pts') && document.querySelector('#o_pts').click()"); check_svg(key,f'chart {ch} points toggled'); pg.evaluate("document.querySelector('#o_pts') && document.querySelector('#o_pts').click()")
                            except Exception as e: pass
                    # explain section
                    ex=pg.evaluate("document.querySelector('#headline').innerText.length")
                    if ex<20: prob(key,'headline empty')
                    if errs: prob(key,'JS errors: '+' ; '.join(errs[:3])); errs.clear()
                except Exception as e:
                    prob(key,'EXC '+str(e)[:200])
    print('states analysed',nstates)
    b.close()
srv.kill()
json.dump(REPRO,open('/tmp/whiskers-audit-repro.json','w'),ensure_ascii=False)
json.dump(problems,open('/tmp/whiskers-audit-ui_problems.json','w'),indent=1,ensure_ascii=False)
print('keys with problems',len(problems))
for k,v in list(problems.items())[:60]: print(k,'\n   ','\n    '.join(v[:4]))
