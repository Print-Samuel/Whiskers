import os
import json, subprocess, time, sys, itertools
import numpy as np, pandas as pd
from scipy import stats
import scikit_posthocs as sp
import statsmodels.api as sm, statsmodels.formula.api as smf
from statsmodels.stats.anova import anova_lm
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8796'],cwd=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','docs'),stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
rng=np.random.default_rng(42)
fails=[]; n=0
def chk(name, ok, extra=''):
    global n; n+=1
    if not ok: fails.append((name,extra)); print('FAIL',name,extra)
def close(a,b,tol=1e-6): 
    return a is not None and b is not None and abs(a-b)<=tol*max(1,abs(b))
def run(pg, df, test='auto', alpha=0.05):
    tsv='g\tv\n'+'\n'.join(f'{g}\t{v}' for g,v in zip(df.g,df.v))
    pg.evaluate("document.querySelector('#paste').closest('details').open=true")
    pg.fill('#paste',tsv); pg.click('#usepaste'); pg.wait_for_selector('#config:not([hidden])')
    pg.evaluate(f"(()=>{{window.__whiskers.S.test='{test}';window.__whiskers.S.alpha={alpha};}})()")
    pg.evaluate("window.__whiskers.S.last=null")
    pg.click('#run'); pg.wait_for_function("window.__whiskers.S.last!==null",timeout=90000)
    return pg.evaluate("(()=>{const j=window.__whiskers.S.last.j;return JSON.parse(JSON.stringify(j,(k,v)=>k==='svg'?undefined:v))})()")
def dunn_holm(groups, names):
    d=sp.posthoc_dunn(groups, p_adjust='holm'); return d
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
    pg.goto('http://localhost:8796/'); pg.wait_for_function("window.__whiskers",timeout=60000)
    # wait for R
    pg.wait_for_timeout(3000)
    for trial in range(12):
        k=int(rng.choice([2,3,4,5])); ns=[int(x) for x in rng.integers(3,15,size=k)]
        skew=trial%3==0; unequal=trial%2==0
        rows=[]
        for gi in range(k):
            sd=(1+gi*1.5) if unequal else 1.0
            v=rng.lognormal(0,0.8,ns[gi])+gi*0.8 if skew else rng.normal(gi*0.9,sd,ns[gi])
            rows+= [(f'G{gi+1}',round(float(x),4)) for x in v]
        df=pd.DataFrame(rows,columns=['g','v']); G=[df.v[df.g==f'G{i+1}'].values for i in range(k)]
        for test in ['anova','welch','kruskal','auto']:
            j=pg.evaluate("null") and None
            res=run(pg,df,test); r=res['res']; o=r['omnibus']; nm=o['name']; pv=o['p']
            tag=f'trial{trial} k={k} n={ns} {test}→{nm}'
            if k==2:
                if nm.startswith('Welch'): 
                    t=stats.ttest_ind(G[0],G[1],equal_var=False); chk(tag+' welch t p',close(pv,t.pvalue),(pv,t.pvalue))
                elif 'Student' in nm or nm=='One-way ANOVA':
                    f=stats.f_oneway(*G); chk(tag+' anova p',close(pv,f.pvalue),(pv,f.pvalue))
                elif 'Mann' in nm:
                    allv=np.concatenate(G); ties=len(set(allv))<len(allv)
                    mw=stats.mannwhitneyu(G[0],G[1],alternative='two-sided',method='asymptotic' if ties else 'exact')
                    chk(tag+' MWU p',close(pv,mw.pvalue,1e-4),(pv,mw.pvalue))
                else: chk(tag+' unknown name',False,nm)
            else:
                if nm=='One-way ANOVA':
                    f=stats.f_oneway(*G); chk(tag+' anova p',close(pv,f.pvalue),(pv,f.pvalue))
                    tk=stats.tukey_hsd(*G); 
                    for pr in r['pairs']:
                        i=int(pr['a'][1:])-1; jx=int(pr['b'][1:])-1
                        chk(tag+f" tukey {pr['a']}-{pr['b']}",close(pr['p_adj'],tk.pvalue[i,jx],1e-4),(pr['p_adj'],tk.pvalue[i,jx]))
                elif nm.startswith('Welch'):
                    # welch anova via statsmodels
                    from statsmodels.stats.oneway import anova_oneway
                    w=anova_oneway(G,use_var='unequal',welch_correction=True); chk(tag+' welch anova p',close(pv,w.pvalue,1e-5),(pv,w.pvalue))
                    # games-howell via pingouin-like manual
                    from scipy.stats import studentized_range
                    for pr in r['pairs']:
                        i=int(pr['a'][1:])-1; jx=int(pr['b'][1:])-1
                        mi,mj=G[i].mean(),G[jx].mean(); vi,vj=G[i].var(ddof=1)/len(G[i]),G[jx].var(ddof=1)/len(G[jx])
                        se=np.sqrt(vi+vj); df_=(vi+vj)**2/(vi**2/(len(G[i])-1)+vj**2/(len(G[jx])-1)); q=abs(mi-mj)*np.sqrt(2)/se
                        pg_=studentized_range.sf(q,k,df_); chk(tag+f" GH {pr['a']}-{pr['b']}",close(pr['p_adj'],pg_,1e-4),(pr['p_adj'],pg_))
                elif nm.startswith('Kruskal'):
                    kw=stats.kruskal(*G); chk(tag+' KW p',close(pv,kw.pvalue,1e-6),(pv,kw.pvalue))
                    d=sp.posthoc_dunn(G,p_adjust='holm')
                    for pr in r['pairs']:
                        i=int(pr['a'][1:])-1; jx=int(pr['b'][1:])-1
                        chk(tag+f" dunn {pr['a']}-{pr['b']}",close(pr['p_adj'],d.iloc[i,jx],1e-3),(pr['p_adj'],d.iloc[i,jx]))
                else: chk(tag+' unknown name',False,nm)
            # assumptions
            a=r['assumptions']
            # Brown-Forsythe
            lv=stats.levene(*G,center='median'); 
            if 'levene_p' in a or 'bf_p' in a: 
                bp=a.get('bf_p',a.get('levene_p')); chk(tag+' BF p',close(bp,lv.pvalue,1e-5),(bp,lv.pvalue))
            # shapiro on residuals
            resid=np.concatenate([g-g.mean() for g in G]); 
            if len(resid)>=3:
                rr=resid.copy()
                if a.get('levene_p') is not None and a['levene_p']<0.05:
                    rr=np.concatenate([(g-g.mean())/g.std(ddof=1) for g in G])
                sh=stats.shapiro(rr); sp_=a.get('shapiro_p'); chk(tag+' shapiro p',close(sp_,sh.pvalue,1e-5),(sp_,sh.pvalue))
            # descriptives
            for dsc in r['describe']:
                i=int(dsc['group'][1:])-1; g=G[i]; chk(tag+f" desc {dsc['group']}",close(dsc['mean'],g.mean()) and close(dsc['sd'],g.std(ddof=1)) and dsc['n']==len(g) and close(dsc['median'],np.median(g)),dsc)
    print('one-way checks',n,'fails',len(fails),'js errors',errs[:5])
    # two-way (balanced and unbalanced)
    for bal in [True,False]:
        rows=[]
        for a in ['A1','A2','A3']:
            for bb in ['B1','B2']:
                m=rng.integers(4,6) if bal else rng.integers(3,9)
                m=5 if bal else int(m)
                rows+=[(f'{a}|{bb}',round(float(rng.normal(('A1','A2','A3').index(a)*1.2+('B1','B2').index(bb)*0.8,1)),4)) for _ in range(m)]
        # use long form: need two factors -> build via UI csv with 3 columns
        df=pd.DataFrame(rows,columns=['cell','v']); df['A']=df.cell.str[:2]; df['B']=df.cell.str[3:]
        tsv='A\tB\tv\n'+'\n'.join(f'{x}\t{y}\t{v}' for x,y,v in zip(df.A,df.B,df.v))
        pg.evaluate("document.querySelector('#paste').closest('details').open=true"); pg.fill('#paste',tsv); pg.click('#usepaste'); pg.wait_for_selector('#config:not([hidden])')
        pg.click('label.goal:has(input[value=two])'); pg.wait_for_timeout(200)
        pg.evaluate("window.__whiskers.S.last=null"); pg.click('#run'); pg.wait_for_function("window.__whiskers.S.last!==null",timeout=90000)
        res=pg.evaluate("(()=>{const j=window.__whiskers.S.last.j;return JSON.parse(JSON.stringify(j,(k,v)=>k==='svg'?undefined:v))})()")
        tab=res['anova']
        mod3=smf.ols('v ~ C(A,Sum)*C(B,Sum)',df).fit(); at=anova_lm(mod3,typ=3)
        for term,key in [('A','C(A, Sum)'),('B','C(B, Sum)'),('A:B','C(A, Sum):C(B, Sum)')]:
            row=[t for t in tab if t['term'] in ((term,) if ':' not in term else ('A:B',))] if False else None
        exp=[at.loc['C(A, Sum)'],at.loc['C(B, Sum)'],at.loc['C(A, Sum):C(B, Sum)']]
        for k,e in enumerate(exp):
            chk(f'two-way {"bal" if bal else "unbal"} term{k} F',close(tab[k]['F'],e['F'],1e-6) and close(tab[k]['p'],e['PR(>F)'],1e-6),(tab[k],e.to_dict()))
        chk('two-way residual df',tab[3]['df']==mod3.df_resid,(tab[3]['df'],mod3.df_resid))
    b.close()
srv.kill()
print('TOTAL',n,'FAILS',len(fails))
