# Generates docs/methods.html (EN/ES/CA) — run: python3 scripts/methods_gen.py
import html
L = ['en', 'es', 'ca']
T = {
'title': ['Methods and references — Whiskers', 'Métodos y referencias — Whiskers', 'Mètodes i referències — Whiskers'],
'h1': ['Methods and references', 'Métodos y referencias', 'Mètodes i referències'],
'lead': ['Exactly what Whiskers does with your data, in the order it does it, and where each method comes from. Everything runs in base R inside your browser; nothing is uploaded.',
         'Qué hace exactamente Whiskers con tus datos, en el orden en que lo hace, y de dónde sale cada método. Todo se ejecuta en R base dentro de tu navegador; nada se sube a ningún sitio.',
         'Què fa exactament Whiskers amb les teues dades, en l\'ordre en què ho fa, i d\'on ix cada mètode. Tot s\'executa en R base dins del navegador; res no es puja enlloc.'],
'back': ['← Back to the tool', '← Volver a la herramienta', '← Tornar a l\'eina'],
}
SECTIONS = [
('flow', ['How a test is chosen', 'Cómo se elige el test', 'Com es tria el test'],
 ['<ol><li><b>Normality</b>: Shapiro–Wilk on the residuals of the model (one-way: group means removed; two-way: the full model; paired: the differences). Not rejected at α (default 0.05) means "normal enough".</li><li><b>Equal variances</b>: Brown–Forsythe (Levene centred on the median), more robust than Bartlett.</li><li><b>Choice</b>: normal and equal variances → classic ANOVA + Tukey. Normal but unequal variances → Welch ANOVA + Games–Howell. Not normal → Kruskal–Wallis + Dunn (Holm). Two groups: Student t, Welch t or Mann–Whitney by the same logic.</li><li><b>Post-hoc letters</b>: pairs that differ get different letters (compact letter display, Piepho 2004). Groups sharing a letter are not distinguishable at α.</li></ol><p>You can override the test in <i>Advanced options</i>. Whiskers always says which test it used and why.</p>',
  '<ol><li><b>Normalidad</b>: Shapiro–Wilk sobre los residuos del modelo (una vía: se restan las medias de grupo; dos factores: el modelo completo; pareado: las diferencias). Si no se rechaza a α (por defecto 0,05) se considera "suficientemente normal".</li><li><b>Varianzas iguales</b>: Brown–Forsythe (Levene centrado en la mediana), más robusto que Bartlett.</li><li><b>Elección</b>: normal y varianzas iguales → ANOVA clásico + Tukey. Normal pero varianzas distintas → ANOVA de Welch + Games–Howell. No normal → Kruskal–Wallis + Dunn (Holm). Con dos grupos: t de Student, t de Welch o Mann–Whitney con la misma lógica.</li><li><b>Letras post-hoc</b>: los pares que difieren llevan letras distintas (compact letter display, Piepho 2004). Los grupos que comparten letra no se distinguen a α.</li></ol><p>Puedes forzar el test en <i>Opciones avanzadas</i>. Whiskers siempre indica qué test usó y por qué.</p>',
  '<ol><li><b>Normalitat</b>: Shapiro–Wilk sobre els residus del model (una via: es resten les mitjanes de grup; dos factors: el model complet; aparellat: les diferències). Si no es rebutja a α (per defecte 0,05) es considera «prou normal».</li><li><b>Variàncies iguals</b>: Brown–Forsythe (Levene centrat en la mediana), més robust que Bartlett.</li><li><b>Elecció</b>: normal i variàncies iguals → ANOVA clàssic + Tukey. Normal però variàncies diferents → ANOVA de Welch + Games–Howell. No normal → Kruskal–Wallis + Dunn (Holm). Amb dos grups: t de Student, t de Welch o Mann–Whitney amb la mateixa lògica.</li><li><b>Lletres post-hoc</b>: els parells que difereixen duen lletres distintes (compact letter display, Piepho 2004). Els grups que comparteixen lletra no es distingeixen a α.</li></ol><p>Pots forçar el test a <i>Opcions avançades</i>. Whiskers sempre indica quin test ha usat i per què.</p>']),
('control', ['Comparing against a control', 'Comparar con un control', 'Comparar amb un control'],
 ['<p>Choosing a control group replaces all-pairs letters by one comparison per group against the control, shown as stars. Normal data with equal variances: <b>Dunnett</b> (exact multivariate-t p-values by numerical integration, validated against SciPy). Unequal variances: Welch t with Holm. Not normal: Dunn with Holm.</p>',
  '<p>Elegir un grupo control sustituye las letras de todos los pares por una comparación de cada grupo con el control, mostrada con estrellas. Datos normales con varianzas iguales: <b>Dunnett</b> (p exactos de la t multivariante por integración numérica, validados contra SciPy). Varianzas distintas: t de Welch con Holm. No normal: Dunn con Holm.</p>',
  '<p>Triar un grup control substitueix les lletres de tots els parells per una comparació de cada grup amb el control, mostrada amb estreles. Dades normals amb variàncies iguals: <b>Dunnett</b> (p exactes de la t multivariant per integració numèrica, validats contra SciPy). Variàncies diferents: t de Welch amb Holm. No normal: Dunn amb Holm.</p>']),
('paired', ['Paired and repeated measures', 'Medidas pareadas y repetidas', 'Mesures aparellades i repetides'],
 ['<p>Same subject measured under several conditions. Two conditions: paired t-test or Wilcoxon signed-rank (chosen by normality of the differences), effect size Cohen\'s d<sub>z</sub>. Three or more: repeated-measures ANOVA with the Greenhouse–Geisser correction and Holm-adjusted paired t-tests, or Friedman with Holm-adjusted Wilcoxon tests when normality fails. Incomplete subjects are dropped and reported.</p>',
  '<p>El mismo sujeto medido en varias condiciones. Dos condiciones: t pareada o Wilcoxon de rangos con signo (según la normalidad de las diferencias), tamaño del efecto d<sub>z</sub> de Cohen. Tres o más: ANOVA de medidas repetidas con corrección de Greenhouse–Geisser y t pareadas con Holm, o Friedman con Wilcoxon y Holm si falla la normalidad. Los sujetos incompletos se descartan y se indican.</p>',
  '<p>El mateix subjecte mesurat en diverses condicions. Dues condicions: t aparellada o Wilcoxon de rangs amb signe (segons la normalitat de les diferències), grandària de l\'efecte d<sub>z</sub> de Cohen. Tres o més: ANOVA de mesures repetides amb correcció de Greenhouse–Geisser i t aparellades amb Holm, o Friedman amb Wilcoxon i Holm si falla la normalitat. Els subjectes incomplets es descarten i s\'indiquen.</p>']),
('cat', ['Categorical outcomes', 'Resultados categóricos', 'Resultats categòrics'],
 ['<p>Counts of outcomes per group (germinated / not, alive / dead). Pearson\'s chi-square when all expected counts are at least 5, otherwise Fisher\'s exact test. Effect size Cramér\'s V; proportions with Wilson 95% intervals; pairwise Fisher tests with Holm correction give the letters.</p>',
  '<p>Recuentos de resultados por grupo (germina / no, vivo / muerto). Chi-cuadrado de Pearson si todos los esperados son al menos 5; si no, test exacto de Fisher. Tamaño del efecto V de Cramér; proporciones con intervalos de Wilson al 95 %; los Fisher por pares con Holm dan las letras.</p>',
  '<p>Recomptes de resultats per grup (germina / no, viu / mort). Khi-quadrat de Pearson si tots els esperats són almenys 5; si no, test exacte de Fisher. Grandària de l\'efecte V de Cramér; proporcions amb intervals de Wilson al 95 %; els Fisher per parelles amb Holm donen les lletres.</p>']),
('batch', ['Many measurements at once', 'Muchas medidas a la vez', 'Moltes mesures a la vegada'],
 ['<p>Batch mode runs the full decision flow for every column (for example, each gene) and reports Benjamini–Hochberg q-values across columns to control the false discovery rate. Open any column to see its complete analysis.</p>',
  '<p>El modo lote ejecuta todo el flujo de decisión para cada columna (por ejemplo, cada gen) y da q-valores de Benjamini–Hochberg entre columnas para controlar la tasa de falsos descubrimientos. Abre cualquier columna para ver su análisis completo.</p>',
  '<p>El mode lot executa tot el flux de decisió per a cada columna (per exemple, cada gen) i dóna q-valors de Benjamini–Hochberg entre columnes per a controlar la taxa de falsos descobriments. Obri qualsevol columna per a vore\'n l\'anàlisi completa.</p>']),
('prep', ['Transformations and outliers', 'Transformaciones y valores atípicos', 'Transformacions i valors atípics'],
 ['<p>Optional log, square-root, reciprocal, arcsine-square-root and rank transformations are applied before testing; figures can show the original scale. Outliers are flagged with Tukey\'s rule (1.5 × IQR beyond the quartiles) and are only excluded if you switch that on. Excluded points are listed in the report.</p>',
  '<p>Las transformaciones opcionales (log, raíz cuadrada, inversa, arcoseno de la raíz y rangos) se aplican antes del test; las figuras pueden mostrar la escala original. Los atípicos se marcan con la regla de Tukey (1,5 × IQR más allá de los cuartiles) y solo se excluyen si lo activas. Los puntos excluidos aparecen en el informe.</p>',
  '<p>Les transformacions opcionals (log, arrel quadrada, inversa, arcsinus de l\'arrel i rangs) s\'apliquen abans del test; les figures poden mostrar l\'escala original. Els atípics es marquen amb la regla de Tukey (1,5 × IQR més enllà dels quartils) i només s\'exclouen si ho actives. Els punts exclosos apareixen a l\'informe.</p>']),
('two', ['Two-way ANOVA', 'ANOVA de dos factores', 'ANOVA de dos factors'],
 ['<p>Type III sums of squares with sum-to-zero contrasts, so results do not depend on the order of the factors with unbalanced data. Interaction is tested first; letters are shown for each factor combination.</p>',
  '<p>Sumas de cuadrados tipo III con contrastes suma-cero, de modo que los resultados no dependen del orden de los factores con datos desbalanceados. Primero se contrasta la interacción; las letras se muestran para cada combinación de factores.</p>',
  '<p>Sumes de quadrats tipus III amb contrastos suma-zero, de manera que els resultats no depenen de l\'ordre dels factors amb dades desbalancejades. Primer es contrasta la interacció; les lletres es mostren per a cada combinació de factors.</p>']),
('verify', ['How it was verified', 'Cómo se ha verificado', 'Com s\'ha verificat'],
 ['<p>Every statistic is compared against independent implementations (SciPy, statsmodels, pingouin) on stored fixtures: 211 reference checks run on every build, plus 34 end-to-end R tests and browser tests in Chromium, Firefox and WebKit. The Dunnett p-values agree with SciPy to within 2·10<sup>−4</sup> (numerical integration tolerance). The fixtures and scripts are in the repository under <code>tests/</code>.</p>',
  '<p>Cada estadístico se compara con implementaciones independientes (SciPy, statsmodels, pingouin) sobre datos guardados: 211 comprobaciones de referencia en cada compilación, más 34 tests de R de extremo a extremo y tests de navegador en Chromium, Firefox y WebKit. Los p de Dunnett coinciden con SciPy hasta 2·10<sup>−4</sup> (tolerancia de la integración numérica). Los datos y los scripts están en el repositorio, en <code>tests/</code>.</p>',
  '<p>Cada estadístic es compara amb implementacions independents (SciPy, statsmodels, pingouin) sobre dades guardades: 211 comprovacions de referència en cada compilació, a més de 34 tests de R d\'extrem a extrem i tests de navegador en Chromium, Firefox i WebKit. Els p de Dunnett coincideixen amb SciPy fins a 2·10<sup>−4</sup> (tolerància de la integració numèrica). Les dades i els scripts són al repositori, a <code>tests/</code>.</p>']),
('limits', ['Limits', 'Límites', 'Límits'],
 ['<ul><li>Independent observations are assumed (except in the paired and repeated-measures modes). Pseudo-replication (several measures per plant treated as independent) is not detected.</li><li>Small samples (n &lt; 5 per group) make Shapiro–Wilk and the variance test weak; Whiskers warns you.</li><li>No mixed models, regression or survival analysis (yet).</li><li>Safari on real iPhone and iPad devices has not been tested; WebKit in an emulator has.</li></ul>',
  '<ul><li>Se asumen observaciones independientes (salvo en los modos pareado y de medidas repetidas). La pseudorreplicación (varias medidas por planta tratadas como independientes) no se detecta.</li><li>Con muestras pequeñas (n &lt; 5 por grupo) Shapiro–Wilk y el test de varianzas tienen poca potencia; Whiskers lo avisa.</li><li>No hay modelos mixtos, regresión ni análisis de supervivencia (todavía).</li><li>Safari en iPhone y iPad reales no se ha probado; WebKit en emulador sí.</li></ul>',
  '<ul><li>S\'assumeixen observacions independents (excepte en els modes aparellat i de mesures repetides). La pseudoreplicació (diverses mesures per planta tractades com a independents) no es detecta.</li><li>Amb mostres xicotetes (n &lt; 5 per grup) Shapiro–Wilk i el test de variàncies tenen poca potència; Whiskers ho avisa.</li><li>No hi ha models mixtos, regressió ni anàlisi de supervivència (encara).</li><li>Safari en iPhone i iPad reals no s\'ha provat; WebKit en emulador sí.</li></ul>']),
]
REFS = ['Welch, B. L. (1951). On the comparison of several mean values: an alternative approach. <i>Biometrika</i> 38, 330–336.',
'Games, P. A. &amp; Howell, J. F. (1976). Pairwise multiple comparison procedures with unequal n\'s and/or variances. <i>J. Educ. Stat.</i> 1, 113–125.',
'Tukey, J. W. (1949). Comparing individual means in the analysis of variance. <i>Biometrics</i> 5, 99–114; Kramer, C. Y. (1956). <i>Biometrics</i> 12, 307–310.',
'Dunn, O. J. (1964). Multiple comparisons using rank sums. <i>Technometrics</i> 6, 241–252.',
'Dunnett, C. W. (1955). A multiple comparison procedure for comparing several treatments with a control. <i>J. Am. Stat. Assoc.</i> 50, 1096–1121.',
'Holm, S. (1979). A simple sequentially rejective multiple test procedure. <i>Scand. J. Stat.</i> 6, 65–70.',
'Benjamini, Y. &amp; Hochberg, Y. (1995). Controlling the false discovery rate. <i>J. R. Stat. Soc. B</i> 57, 289–300.',
'Shapiro, S. S. &amp; Wilk, M. B. (1965). An analysis of variance test for normality. <i>Biometrika</i> 52, 591–611.',
'Brown, M. B. &amp; Forsythe, A. B. (1974). Robust tests for the equality of variances. <i>J. Am. Stat. Assoc.</i> 69, 364–367.',
'Kruskal, W. H. &amp; Wallis, W. A. (1952). Use of ranks in one-criterion variance analysis. <i>J. Am. Stat. Assoc.</i> 47, 583–621.',
'Mann, H. B. &amp; Whitney, D. R. (1947). On a test of whether one of two random variables is stochastically larger than the other. <i>Ann. Math. Stat.</i> 18, 50–60.',
'Wilcoxon, F. (1945). Individual comparisons by ranking methods. <i>Biometrics Bulletin</i> 1, 80–83.',
'Friedman, M. (1937). The use of ranks to avoid the assumption of normality implicit in the analysis of variance. <i>J. Am. Stat. Assoc.</i> 32, 675–701.',
'Greenhouse, S. W. &amp; Geisser, S. (1959). On methods in the analysis of profile data. <i>Psychometrika</i> 24, 95–112.',
'Fisher, R. A. (1922). On the interpretation of χ² from contingency tables, and the calculation of P. <i>J. R. Stat. Soc.</i> 85, 87–94.',
'Pearson, K. (1900). On the criterion that a given system of deviations from the probable in the case of a correlated system of variables is such that it can be reasonably supposed to have arisen from random sampling. <i>Phil. Mag.</i> 50, 157–175.',
'Cramér, H. (1946). <i>Mathematical Methods of Statistics</i>. Princeton University Press.',
'Wilson, E. B. (1927). Probable inference, the law of succession, and statistical inference. <i>J. Am. Stat. Assoc.</i> 22, 209–212.',
'Piepho, H.-P. (2004). An algorithm for a letter-based representation of all-pairwise comparisons. <i>J. Comput. Graph. Stat.</i> 13, 456–466.',
'Cohen, J. (1988). <i>Statistical Power Analysis for the Behavioral Sciences</i> (2nd ed.). Lawrence Erlbaum.',
'Tukey, J. W. (1977). <i>Exploratory Data Analysis</i>. Addison-Wesley.',
'R Core Team. <i>R: A Language and Environment for Statistical Computing</i>. R Foundation for Statistical Computing; Stagg, G. et al. WebR (R in the browser via WebAssembly), https://docs.r-wasm.org/webr/.']
REFH = ['References', 'Referencias', 'Referències']
FOOT = ['Whiskers is licensed under PolyForm Noncommercial 1.0.0.', 'Whiskers se publica bajo PolyForm Noncommercial 1.0.0.', 'Whiskers es publica sota PolyForm Noncommercial 1.0.0.']
out = ['<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>Methods and references — Whiskers</title>\n<link rel="icon" href="logo.svg">\n<link rel="manifest" href="manifest.webmanifest">\n<meta name="theme-color" content="#0a0a0a">\n<link rel="stylesheet" href="css/style.css">\n<style>.doc{max-width:760px;margin:0 auto;padding:48px 5vw 20px}.doc h1{font-size:clamp(30px,5vw,46px);margin:0 0 12px}.doc h2{margin:38px 0 8px;font-size:22px}.doc p,.doc li{font-size:16.5px;line-height:1.6}.doc ol,.doc ul{padding-left:22px}.doc .lead{color:var(--mute);font-size:18px}.refs li{font-size:14.5px;margin-bottom:6px}.doc code{background:var(--grey);padding:1px 6px;border-radius:6px}</style>\n</head>\n<body>\n<header class="nav"><a class="brand" href="./"><img src="logo.svg" alt="" width="28" height="28"><span>Whiskers</span></a><nav><button id="lang" class="pill small" type="button"></button></nav></header>\n<main class="doc">']
for i, l in enumerate(L):
    b = [f'<div data-l="{l}"' + ('' if i == 0 else ' hidden') + '>', f'<p><a href="./">{T["back"][i]}</a></p><h1>{T["h1"][i]}</h1><p class="lead">{T["lead"][i]}</p>']
    for sid, ttl, body in SECTIONS: b.append(f'<h2 id="{sid}-{l}">{ttl[i]}</h2>{body[i]}')
    b.append(f'<h2>{REFH[i]}</h2><ol class="refs">' + ''.join(f'<li>{r}</li>' for r in REFS) + '</ol>')
    b.append('</div>'); out.append('\n'.join(b))
out.append('</main>\n<footer>' + ''.join(f'<span data-l="{l}"' + ('' if i == 0 else ' hidden') + f'>{FOOT[i]}</span>' for i, l in enumerate(L)) + ' · <a href="./">Whiskers</a></footer>')
titles = json = __import__('json').dumps({l: T['title'][i] for i, l in enumerate(L)}, ensure_ascii=False)
out.append('''<script>
var titles=%s,order=['en','es','ca'],names={en:'English',es:'Español',ca:'Valencià'},lang='en';
try{lang=localStorage.getItem('wh_lang')||((navigator.language||'en').slice(0,2))}catch(e){}
if(order.indexOf(lang)<0)lang='en';
function apply(){document.documentElement.lang=lang;document.title=titles[lang];
document.querySelectorAll('[data-l]').forEach(function(e){e.hidden=e.getAttribute('data-l')!==lang});
document.getElementById('lang').textContent=names[order[(order.indexOf(lang)+1)%%3]]}
document.getElementById('lang').onclick=function(){lang=order[(order.indexOf(lang)+1)%%3];try{localStorage.setItem('wh_lang',lang)}catch(e){}apply()};
apply();
</script>
</body>
</html>
''' % titles)
open('docs/methods.html', 'w').write('\n'.join(out))
print('methods.html written')
