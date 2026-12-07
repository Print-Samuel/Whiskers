import os
import json, subprocess, time, re, os, struct
import numpy as np
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8802'],cwd=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','docs'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
rng=np.random.default_rng(3)
def long(gs): 
    return 'g\tv\n'+'\n'.join(f'{n}\t{round(float(x),3)}' for n,m in gs for x in rng.normal(m,1,7))
ONE=long([('WT',5),('mutA',7),('mutB',9)])
TWO='A\tB\tv\n'+'\n'.join(f'{a}\t{b}\t{round(float(rng.normal(i*1.5+j,1)),3)}' for i,a in enumerate(['WT','mut1','mut2']) for j,b in enumerate(['Ctrl','Treat']) for _ in range(5))
problems=[]
def P(m): 
    if m not in problems: problems.append(m)
CHK="""(()=>{const sv=document.querySelector('#plot svg');if(!sv)return {none:1};const s=new XMLSerializer().serializeToString(sv);const d=new DOMParser().parseFromString(s,'image/svg+xml');
const sb=sv.getBoundingClientRect();let out=0,who='';sv.querySelectorAll('text,circle,rect').forEach(e=>{const b=e.getBoundingClientRect();if(!b.width&&!b.height)return;if(e.closest('[clip-path]'))return;if(b.left<sb.left-2||b.top<sb.top-2||b.right>sb.right+2||b.bottom>sb.bottom+2){out++;who=who||(e.tagName+':'+(e.textContent||'').slice(0,40)+' '+Math.round(b.left-sb.left)+','+Math.round(b.right-sb.right))}});
return {who,xml:d.querySelector('parsererror')?1:0,bad:/NaN|undefined|Infinity/.test(s),n:sv.querySelectorAll('[data-tip]').length,out,len:s.length,txt:[...sv.querySelectorAll('text')].map(t=>t.textContent).join('|')}})()"""
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(accept_downloads=True,locale='en-US',viewport={'width':1280,'height':900}); pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)[:160])); pg.on('console',lambda m: errs.append(m.text[:160]) if m.type=='error' else None)
    pg.goto('http://localhost:8802/'); pg.wait_for_function("window.__whiskers",timeout=60000); pg.wait_for_timeout(2500)
    def load(t,goal='one'):
        pg.evaluate("document.querySelector('#paste').closest('details').open=true"); pg.fill('#paste',t); pg.click('#usepaste'); pg.wait_for_selector('#config:not([hidden])')
        pg.click(f'label.goal:has(input[value={goal}])'); pg.evaluate("window.__whiskers.S.last=null"); pg.click('#run'); pg.wait_for_function("window.__whiskers.S.last!==null",timeout=60000); pg.wait_for_timeout(200)
        if pg.is_hidden('#editor'): pg.click('#editbtn'); pg.wait_for_selector('#editor:not([hidden])')
    def chk(tag):
        r=pg.evaluate(CHK)
        if r.get('none'): P(tag+': no svg'); return r
        if r['xml']: P(tag+': invalid XML')
        if r['bad']: P(tag+': NaN/undefined')
        if r['out']: P(f"{tag}: {r['out']} elements outside svg ({r.get('who')})")
        if errs: P(tag+': JS errors '+';'.join(errs[:2])); errs.clear()
        return r
    def setv(sel,val):
        pg.fill(sel,str(val)); pg.wait_for_timeout(60)
    def setrange(sel,val):
        pg.evaluate(f"(()=>{{const e=document.querySelector('{sel}');e.value={val};e.dispatchEvent(new Event('input',{{bubbles:true}}))}})()"); pg.wait_for_timeout(60)
    for kind,data,goal in [('one',ONE,'one'),('two',TWO,'two')]:
        load(data,goal)
        charts=pg.evaluate("[...document.querySelectorAll('#charttabs [data-chart]')].map(b=>b.dataset.chart).filter(c=>c!=='r')")
        for ch in charts:
            pg.evaluate(f"document.querySelector('#charttabs [data-chart={ch}]').click()"); pg.wait_for_timeout(80)
            tag=f'{kind}/{ch}'
            setv('#e_title','Título <&> "x" \'y\' ñ 日本'); r=chk(tag+' title'); 
            if 'Título <&>' not in r.get('txt',''): P(tag+': title text missing/escaped wrongly')
            setv('#e_y','Y <label> & 5%'); chk(tag+' ylab'); setv('#e_x','X axis '+'long '*12); chk(tag+' xlab long')
            pg.evaluate("(()=>{const e=document.querySelector('#e_pt');e.value='#0000ff';e.dispatchEvent(new Event('input',{bubbles:true}))})()"); chk(tag+' ptcolor')
            pg.evaluate("(()=>{const e=document.querySelector('#e_fill');e.value='#ffcc00';e.dispatchEvent(new Event('input',{bubbles:true}))})()"); chk(tag+' fill')
            for pal in pg.evaluate("[...document.querySelectorAll('#e_pal option')].map(o=>o.value)"):
                pg.select_option('#e_pal',pal); pg.wait_for_timeout(50); chk(tag+' pal '+pal)
            for v in (2,8): setrange('#e_ps',v); chk(tag+f' psize {v}')
            for v in (0.2,1): setrange('#e_po',v); chk(tag+f' popacity {v}')
            for v in (9,18): setrange('#e_fs',v); chk(tag+f' font {v}')
            for v in (280,620): setrange('#e_h',v); chk(tag+f' height {v}')
            for lo,hi in [(0,'' ),('',12),(2,8),(8,2),(5,5),(-100,100),(1e6,2e6)]:
                setv('#e_ymin',lo); setv('#e_ymax',hi); chk(tag+f' yrange {lo}..{hi}')
            setv('#e_ymin',''); setv('#e_ymax','')
            for tid in ('e_grid','e_mean'):
                pg.click('#'+tid); pg.wait_for_timeout(50); chk(tag+' toggle '+tid); pg.click('#'+tid); pg.wait_for_timeout(50)
            # groups
            n=pg.locator('#glist .grow').count()
            pg.fill('#glist .grow:nth-child(1) .gname','Renamed <b> & long long long name here'); pg.wait_for_timeout(60); chk(tag+' rename')
            if n>1: pg.click('#glist .grow:nth-child(1) .mv[data-d="1"]'); pg.wait_for_timeout(80); chk(tag+' reorder')
            pg.click('#glist .grow:nth-child(2) .gshow'); pg.wait_for_timeout(80); chk(tag+' hide one')
            # hide all but one: last must stay
            for i in range(1,n+1):
                try: pg.evaluate(f"(()=>{{const c=document.querySelectorAll('#glist .gshow')[{i-1}];if(c&&c.checked){{c.click()}}}})()")
                except Exception: pass
            pg.wait_for_timeout(80); r=chk(tag+' hide many'); 
            if pg.locator('#glist .gshow:checked').count()<1: P(tag+': all groups hidden')
            pg.click('#e_reset'); pg.wait_for_timeout(100); r=chk(tag+' reset')
            if 'Título' in r.get('txt',''): P(tag+': reset did not clear title')
    # downloads with edited chart
    load(ONE,'one'); pg.evaluate("document.querySelector('#charttabs [data-chart=box]').click()"); setv('#e_title','Mi título'); setrange('#e_h',500)
    for kind in ['svg','png','csv','r','rmd']:
        pg.click(f'[data-dl={kind}]'); 
        if kind=='png': pg.select_option('#dlscale','2')
        with pg.expect_download() as d: pg.click('#dlok')
        path=d.value.path(); fn=d.value.suggested_filename; data=open(path,'rb').read()
        if kind=='svg':
            if b'Mi t' not in data: P('svg download lacks edited title')
            if not re.search(rb'viewBox="0 0 \d+ 500"',data): P('svg download lacks edited height')
        if kind=='png':
            w,h=struct.unpack('>II',data[16:24])
            if (w,h)!=(1280,1000): P(f'png size {w}x{h} (expected 1280x1000 at 2x of 640x500)')
        if kind=='csv' and not data.startswith(b'\xef\xbb\xbf'): P('csv missing BOM')
        print('download',kind,fn,len(data))
    # fullscreen + keyboard
    pg.click('#fsbtn'); pg.wait_for_timeout(300)
    for _ in range(3): pg.click('#zin')
    pg.click('#zfit'); pg.keyboard.press('Escape'); 
    if pg.evaluate("document.body.classList.contains('noscroll')"): P('body still locked after fullscreen')
    # hover test with real mouse
    pg.evaluate("document.querySelector('#plot').scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
    box=pg.locator('#plot .pt').first.bounding_box(); pg.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2); pg.wait_for_timeout(500)
    if pg.is_hidden('#tip'): P('real mouse hover does not show tooltip')
    else:
        tt=pg.inner_text('#tip'); r=pg.evaluate("(()=>{const t=document.querySelector('#tip').getBoundingClientRect();return t.right<=innerWidth&&t.left>=0&&t.bottom<=innerHeight&&t.top>=0})()")
        if not r: P('tooltip outside viewport')
    # mobile
    mp=b.new_context(viewport={'width':390,'height':800},has_touch=True,is_mobile=True,locale='es-ES',accept_downloads=True); m=mp.new_page()
    merrs=[]; m.on('pageerror',lambda e:merrs.append(str(e)[:160]))
    m.goto('http://localhost:8802/'); m.wait_for_function("window.__whiskers",timeout=60000); m.wait_for_timeout(2500)
    for kind,data,goal in [('one',ONE,'one'),('two',TWO,'two')]:
        m.evaluate("document.querySelector('#paste').closest('details').open=true"); m.fill('#paste',data); m.click('#usepaste'); m.wait_for_selector('#config:not([hidden])')
        m.click(f'label.goal:has(input[value={goal}])'); m.wait_for_timeout(150)
        ov=m.evaluate("document.documentElement.scrollWidth-innerWidth"); 
        if ov>1: P(f'mobile {kind}: config overflows by {ov}px')
        m.evaluate("window.__whiskers.S.last=null"); m.click('#run'); m.wait_for_function("window.__whiskers.S.last!==null",timeout=60000); m.wait_for_timeout(500)
        ov=m.evaluate("document.documentElement.scrollWidth-innerWidth")
        if ov>1: P(f'mobile {kind}: results overflow by {ov}px: '+m.evaluate("(()=>{let w=[];document.querySelectorAll('#results *').forEach(e=>{if(e.getBoundingClientRect().right>innerWidth+1)w.push(e.tagName+'.'+e.className+'#'+e.id)});return w.slice(0,6).join(',')})()"))
        for ch in m.evaluate("[...document.querySelectorAll('#charttabs [data-chart]')].map(b=>b.dataset.chart)"):
            m.evaluate(f"document.querySelector('#charttabs [data-chart={ch}]').click()"); m.wait_for_timeout(80)
            ov=m.evaluate("document.documentElement.scrollWidth-innerWidth")
            if ov>1: P(f'mobile {kind}/{ch}: overflow {ov}px')
            sw=m.evaluate("(()=>{const s=document.querySelector('#plot svg');return s?s.getBoundingClientRect().width:0})()")
            if sw<250: P(f'mobile {kind}/{ch}: svg only {sw}px wide')
        m.click('#editbtn'); m.wait_for_timeout(200)
        ov=m.evaluate("document.documentElement.scrollWidth-innerWidth")
        if ov>1: P(f'mobile {kind}: editor overflow {ov}px')
        m.click('#edclose')
        m.click('[data-dl=svg]'); m.wait_for_timeout(150)
        r=m.evaluate("(()=>{const b=document.querySelector('.mbox').getBoundingClientRect();return b.left>=0&&b.right<=innerWidth})()")
        if not r: P('mobile: download dialog off-screen')
        m.click('#dlcancel')
        m.click('#fsbtn'); m.wait_for_timeout(300)
        r=m.evaluate("(()=>{const b=document.querySelector('.fsbar').getBoundingClientRect();return b.left>=0&&b.right<=innerWidth})()")
        if not r: P('mobile: fullscreen toolbar off-screen')
        m.click('#fsclose')
    if merrs: P('mobile JS errors '+';'.join(merrs[:2]))
    b.close()
srv.kill()
print('PROBLEMS',len(problems)); print("\n".join(problems))
