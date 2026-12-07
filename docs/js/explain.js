// Plain-language reading of the results, written from the user's own numbers (EN/ES).
import { fp, fx } from './rcode.js';
const arr = x => x == null ? [] : [].concat(x);
const pct = x => Math.round(x * 100);

function sizeWord(e, es, kind) {
  const [s, m, l] = kind === 'eta' ? [0.01, 0.06, 0.14] : [0.01, 0.08, 0.26];
  const w = e < s ? ['negligible', 'despreciable', 'insignificant'] : e < m ? ['small', 'pequeño', 'petit'] : e < l ? ['medium', 'mediano', 'mitjà'] : ['large', 'grande', 'gran'];
  return es === 'ca' ? w[2] : es ? w[1] : w[0];
}
function list(a, es) { const conj = es === true || es === 'es' ? ' y ' : es === 'ca' ? ' i ' : ' and '; return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + conj + a[a.length - 1]; }

// groups that share each letter, in order of the plot (highest first)
function tiers(letters, order) {
  const out = {};
  order.forEach(g => { String(letters[g] || '').split('').forEach(c => (out[c] = out[c] || []).push(g)); });
  return Object.keys(out).sort().map(c => ({ letter: c, groups: out[c] }));
}

const effWord = (e, kind, lang) => {
  const [s, m, l] = kind === 'dz' ? [0.2, 0.5, 0.8] : kind === 'pes' ? [0.01, 0.06, 0.14] : kind === 'kendall' ? [0.1, 0.3, 0.5] : [0.1, 0.3, 0.5];
  const i = e < s ? 0 : e < m ? 1 : e < l ? 2 : 3, w = [['negligible', 'despreciable', 'insignificant'], ['small', 'pequeño', 'petit'], ['medium', 'mediano', 'mitjà'], ['large', 'grande', 'gran']][i];
  return lang === 'es' ? w[1] : lang === 'ca' ? w[2] : w[0];
};
function explainPaired(j, ds, opts, lang, ctx) {
  const L = (a, b, c) => lang === 'es' ? b : lang === 'ca' ? (c ?? b) : a, items = [], r = j.res, asm = r.assumptions, alpha = opts.alpha, o = r.omnibus, e = r.effect || {};
  const desc = arr(r.describe), k = desc.length, n = r.n_subjects, name = ctx.tr(o.name), post = ctx.tr(r.posthoc_method), sig = o.p != null && o.p < alpha, rank = /Wilcoxon|Friedman/.test(o.name), vn = ctx.valueName;
  items.push({ tone: 'info', title: L('Your data', 'Tus datos', 'Les teues dades'), text: L(`${n} subjects measured under ${k} conditions (${desc.map(d => d.group).join(', ')}). Each subject is compared with itself, so differences between subjects do not hide the effect.`, `${n} sujetos medidos en ${k} condiciones (${desc.map(d => d.group).join(', ')}). Cada sujeto se compara consigo mismo, así que las diferencias entre sujetos no ocultan el efecto.`, `${n} subjectes mesurats en ${k} condicions (${desc.map(d => d.group).join(', ')}). Cada subjecte es compara amb si mateix, així que les diferències entre subjectes no amaguen l'efecte.`) });
  if (ctx.idLike) items.push({ tone: 'warn', title: L('Check the column', 'Revisa la columna', 'Revisa la columna'), text: L(`"${vn}" looks like a replicate number, not a measurement.`, `«${vn}» parece el número de réplica, no una medida.`, `«${vn}» pareix el número de rèplica, no una mesura.`) });
  items.push({ tone: asm.normal ? 'ok' : 'warn', title: L('Normality', 'Normalidad', 'Normalitat'), text: asm.normal
    ? L(`Shapiro–Wilk p = ${fx(asm.shapiro_p)} on the ${k === 2 ? 'paired differences' : 'model residuals'}: compatible with a normal distribution, so means are a fair summary.`, `Shapiro–Wilk p = ${fx(asm.shapiro_p)} sobre ${k === 2 ? 'las diferencias pareadas' : 'los residuos del modelo'}: compatible con una distribución normal, así que las medias resumen bien.`, `Shapiro–Wilk p = ${fx(asm.shapiro_p)} sobre ${k === 2 ? 'les diferències aparellades' : 'els residus del model'}: compatible amb una distribució normal, així que les mitjanes resumeixen bé.`)
    : L(`Shapiro–Wilk p = ${fx(asm.shapiro_p)}: the ${k === 2 ? 'differences' : 'residuals'} deviate from a normal curve${rank ? ', so a rank-based test was used.' : '.'}`, `Shapiro–Wilk p = ${fx(asm.shapiro_p)}: ${k === 2 ? 'las diferencias' : 'los residuos'} se apartan de la curva normal${rank ? ', así que se usó un test de rangos.' : '.'}`, `Shapiro–Wilk p = ${fx(asm.shapiro_p)}: ${k === 2 ? 'les diferències' : 'els residus'} s'aparten de la corba normal${rank ? ', així que s\'ha usat un test de rangs.' : '.'}`) });
  let line = L(`${name}: ${fp(o.p)}, ${sig ? 'below' : 'above'} α = ${fx(alpha)}.`, `${name}: ${fp(o.p)}, ${sig ? 'por debajo' : 'por encima'} de α = ${fx(alpha)}.`, `${name}: ${fp(o.p)}, ${sig ? 'per sota' : 'per damunt'} d'α = ${fx(alpha)}.`);
  if (e.kind === 'dz' && e.mean_diff != null && !rank) line += L(` Mean difference ${fx(e.mean_diff)} (95% CI ${fx(e.ci_low)} to ${fx(e.ci_high)}).`, ` Diferencia media ${fx(e.mean_diff)} (IC 95 % de ${fx(e.ci_low)} a ${fx(e.ci_high)}).`, ` Diferència mitjana ${fx(e.mean_diff)} (IC 95 % de ${fx(e.ci_low)} a ${fx(e.ci_high)}).`);
  if (o.eps != null) line += L(` Greenhouse–Geisser ε = ${fx(o.eps)} corrects for unequal variances of the differences (sphericity).`, ` ε de Greenhouse–Geisser = ${fx(o.eps)} corrige que las varianzas de las diferencias no sean iguales (esfericidad).`, ` ε de Greenhouse–Geisser = ${fx(o.eps)} corregeix que les variàncies de les diferències no siguen iguals (esfericitat).`);
  items.push({ tone: sig ? 'ok' : 'info', title: L('Overall test', 'Test global', 'Test global'), text: line });
  if (e.value != null) items.push({ tone: 'info', title: L('Size of the effect', 'Tamaño del efecto', "Mida de l'efecte"), text: L(`${e.kind === 'dz' ? "Cohen's dz" : e.kind === 'pes' ? 'Partial η²' : "Kendall's W"} = ${fx(e.value)}: a ${effWord(Math.abs(e.value), e.kind, 'en')} effect.`, `${e.kind === 'dz' ? 'dz de Cohen' : e.kind === 'pes' ? 'η² parcial' : 'W de Kendall'} = ${fx(e.value)}: efecto ${effWord(Math.abs(e.value), e.kind, 'es')}.`, `${e.kind === 'dz' ? 'dz de Cohen' : e.kind === 'pes' ? 'η² parcial' : 'W de Kendall'} = ${fx(e.value)}: efecte ${effWord(Math.abs(e.value), e.kind, 'ca')}.`) });
  const order = arr(r.order), letters = r.letters || {}, T = tiers(letters, order), pairs = arr(r.pairs), nSig = pairs.filter(x => x.p_adj < alpha).length;
  if (k > 2 && sig) items.push({ tone: 'ok', title: L('Which conditions differ', 'Qué condiciones difieren', 'Quines condicions difereixen'), text: T.length === 1
    ? L('The overall test is significant but no pair reaches significance after the multiple-comparison correction.', 'El test global es significativo pero ningún par lo es tras la corrección por comparaciones múltiples.', 'El test global és significatiu però cap parell no ho és després de la correcció per comparacions múltiples.')
    : L(`${nSig} of ${pairs.length} pairs differ (${post}). Conditions sharing a letter do not differ: `, `${nSig} de ${pairs.length} pares difieren (${post}). Las condiciones que comparten letra no difieren: `, `${nSig} de ${pairs.length} parells difereixen (${post}). Les condicions que comparteixen lletra no difereixen: `) + T.map(t => `${t.letter} = ${list(t.groups, lang)}`).join('; ') + '.' });
  if (k === 2) { const [a, b] = [...desc].sort((x, y) => rank ? y.median - x.median : y.mean - x.mean); items.push({ tone: 'info', title: L('Direction', 'Sentido', 'Sentit'), text: L(`${a.group} is higher (${rank ? 'median' : 'mean'} ${fx(rank ? a.median : a.mean)}) than ${b.group} (${fx(rank ? b.median : b.mean)}).`, `${a.group} es mayor (${rank ? 'mediana' : 'media'} ${fx(rank ? a.median : a.mean)}) que ${b.group} (${fx(rank ? b.median : b.mean)}).`, `${a.group} és major (${rank ? 'mediana' : 'mitjana'} ${fx(rank ? a.median : a.mean)}) que ${b.group} (${fx(rank ? b.median : b.mean)}).`) }); }
  items.push({ tone: 'info', title: L('Keep in mind', 'Ten en cuenta', 'Tin en compte'), text: L('The grey lines join each subject across conditions: if they mostly slope the same way the effect is consistent. Pairing is only valid when the same subject is measured every time.', 'Las líneas grises unen a cada sujeto entre condiciones: si casi todas se inclinan igual, el efecto es consistente. El pareado solo es válido si el mismo sujeto se mide siempre.', "Les línies grises uneixen cada subjecte entre condicions: si quasi totes s'inclinen igual, l'efecte és consistent. L'aparellament només és vàlid si el mateix subjecte es mesura sempre.") });
  const headline = sig ? (k === 2 ? L(`${vn} changes between the two conditions (${name}, ${fp(o.p)}).`, `${vn} cambia entre las dos condiciones (${name}, ${fp(o.p)}).`, `${vn} canvia entre les dues condicions (${name}, ${fp(o.p)}).`) : L(`${vn} is not the same in all ${k} conditions (${name}, ${fp(o.p)}).`, `${vn} no es igual en las ${k} condiciones (${name}, ${fp(o.p)}).`, `${vn} no és igual en les ${k} condicions (${name}, ${fp(o.p)}).`))
    : L(`No change detected across the ${k} conditions (${fp(o.p)}).`, `No se detecta cambio entre ${k === 2 ? 'las dos' : 'las ' + k} condiciones (${fp(o.p)}).`, `No es detecta canvi entre ${k === 2 ? 'les dues' : 'les ' + k} condicions (${fp(o.p)}).`);
  return { headline, items };
}
function explainCat(j, ds, opts, lang, ctx) {
  const L = (a, b, c) => lang === 'es' ? b : lang === 'ca' ? (c ?? b) : a, items = [], r = j.res, alpha = opts.alpha, o = r.omnibus, e = r.effect, sig = o.p != null && o.p < alpha, name = ctx.tr(o.name), post = ctx.tr(r.posthoc_method);
  const groups = arr(r.groups), outs = arr(r.outcomes), cells = arr(r.table), cell = (g, oc) => cells.find(c => c.group === g && c.outcome === oc), pc = x => fx(100 * x) + ' %';
  items.push({ tone: 'info', title: L('Your data', 'Tus datos', 'Les teues dades'), text: L(`${r.n} observations in ${groups.length} groups, each classified as ${list(outs, false)}. The test asks whether the mix of categories is the same in every group.`, `${r.n} observaciones en ${groups.length} grupos, cada una clasificada como ${list(outs, 'es')}. El test pregunta si la mezcla de categorías es la misma en todos los grupos.`, `${r.n} observacions en ${groups.length} grups, cadascuna classificada com ${list(outs, 'ca')}. El test pregunta si la mescla de categories és la mateixa en tots els grups.`) });
  items.push({ tone: sig ? 'ok' : 'info', title: L('Overall test', 'Test global', 'Test global'), text: (sig
    ? L(`${name}: ${fp(o.p)}, below α = ${fx(alpha)}. The proportions differ between at least two groups.`, `${name}: ${fp(o.p)}, por debajo de α = ${fx(alpha)}. Las proporciones difieren entre al menos dos grupos.`, `${name}: ${fp(o.p)}, per sota d'α = ${fx(alpha)}. Les proporcions difereixen entre almenys dos grups.`)
    : L(`${name}: ${fp(o.p)}, above α = ${fx(alpha)}. No evidence that the proportions differ. That is not proof that they are equal, especially with few observations.`, `${name}: ${fp(o.p)}, por encima de α = ${fx(alpha)}. No hay evidencia de que las proporciones difieran. Eso no prueba que sean iguales, sobre todo con pocas observaciones.`, `${name}: ${fp(o.p)}, per damunt d'α = ${fx(alpha)}. No hi ha evidència que les proporcions difereixen. Això no prova que siguen iguals, sobretot amb poques observacions.`)) + (/Fisher/.test(o.name) ? L(' Fisher’s exact test is used when some expected counts are small.', ' Se usa el test exacto de Fisher cuando algún recuento esperado es pequeño.', " S'usa el test exacte de Fisher quan algun recompte esperat és xicotet.") : '') });
  items.push({ tone: 'info', title: L('Size of the effect', 'Tamaño del efecto', "Mida de l'efecte"), text: L(`Cramér's V = ${fx(e.value)} (${effWord(e.value, 'V', 'en')} association; 0 = identical groups, 1 = completely different).`, `V de Cramér = ${fx(e.value)} (asociación ${effWord(e.value, 'V', 'es')}; 0 = grupos idénticos, 1 = completamente distintos).`, `V de Cramér = ${fx(e.value)} (associació ${effWord(e.value, 'V', 'ca')}; 0 = grups idèntics, 1 = completament diferents).`) });
  let best = null; outs.forEach(oc => { const ps = groups.map(g => cell(g, oc).prop), spread = Math.max(...ps) - Math.min(...ps); if (!best || spread > best.spread) best = { oc, spread, hi: groups[ps.indexOf(Math.max(...ps))], lo: groups[ps.indexOf(Math.min(...ps))] }; });
  if (best) { const a = cell(best.hi, best.oc), b = cell(best.lo, best.oc); items.push({ tone: 'info', title: L('Biggest contrast', 'Mayor contraste', 'Major contrast'), text: L(`“${best.oc}”: ${best.hi} ${pc(a.prop)} (${a.count} of ${a.total}) against ${best.lo} ${pc(b.prop)} (${b.count} of ${b.total}).`, `«${best.oc}»: ${best.hi} ${pc(a.prop)} (${a.count} de ${a.total}) frente a ${best.lo} ${pc(b.prop)} (${b.count} de ${b.total}).`, `«${best.oc}»: ${best.hi} ${pc(a.prop)} (${a.count} de ${a.total}) davant de ${best.lo} ${pc(b.prop)} (${b.count} de ${b.total}).`) }); }
  const T = tiers(r.letters || {}, arr(r.order)), pairs = arr(r.pairs), nSig = pairs.filter(x => x.p_adj < alpha).length;
  if (groups.length > 2 && sig) items.push({ tone: 'ok', title: L('Which groups differ', 'Qué grupos difieren', 'Quins grups difereixen'), text: T.length <= 1 ? L('No pair reaches significance after the multiple-comparison correction.', 'Ningún par alcanza la significación tras la corrección por comparaciones múltiples.', 'Cap parell no assoleix la significació després de la correcció per comparacions múltiples.') : L(`${nSig} of ${pairs.length} pairs differ (${post}). Groups sharing a letter do not differ: `, `${nSig} de ${pairs.length} pares difieren (${post}). Los grupos que comparten letra no difieren: `, `${nSig} de ${pairs.length} parells difereixen (${post}). Els grups que comparteixen lletra no difereixen: `) + T.map(t => `${t.letter} = ${list(t.groups, lang)}`).join('; ') + '.' });
  items.push({ tone: 'info', title: L('Keep in mind', 'Ten en cuenta', 'Tin en compte'), text: L('Each count must be an independent individual (not several measures of the same one). The error bars are 95% Wilson intervals; with few observations they are wide.', 'Cada recuento debe ser un individuo independiente (no varias medidas del mismo). Las barras de error son intervalos de Wilson del 95 %; con pocas observaciones son anchas.', 'Cada recompte ha de ser un individu independent (no diverses mesures del mateix). Les barres d\'error són intervals de Wilson del 95 %; amb poques observacions són amples.') });
  return { headline: sig ? L(`The mix of ${list(outs, false)} differs between groups (${name}, ${fp(o.p)}).`, `La mezcla de ${list(outs, 'es')} difiere entre grupos (${name}, ${fp(o.p)}).`, `La mescla de ${list(outs, 'ca')} difereix entre grups (${name}, ${fp(o.p)}).`) : L(`No difference in the mix of categories between groups (${fp(o.p)}).`, `No hay diferencia en la mezcla de categorías entre grupos (${fp(o.p)}).`, `No hi ha diferència en la mescla de categories entre grups (${fp(o.p)}).`), items };
}

export function explain(j, ds, opts, lang, ctx) {
  if (j.kind === 'paired') return explainPaired(j, ds, opts, lang, ctx);
  if (j.kind === 'cat') return explainCat(j, ds, opts, lang, ctx);
  const es = lang === 'es', L = (a, b, c) => lang === 'es' ? b : lang === 'ca' ? (c ?? b) : a, items = [];
  const two = j.kind === 'two', r = two ? j.cells : j.res, asm = r.assumptions, alpha = opts.alpha;
  const desc = arr(r.describe), k = desc.length, N = desc.reduce((s, d) => s + d.n, 0);
  const name = ctx.tr(r.omnibus.name), post = ctx.tr(r.posthoc_method);
  const isKW = /Kruskal|Mann/.test(r.omnibus.name), isWelch = /Welch/.test(r.omnibus.name);
  const vn = ctx.valueName;

  // ---- the data
  const ns = desc.map(d => d.n), nTxt = Math.min(...ns) === Math.max(...ns) ? `${ns[0]}` : `${Math.min(...ns)}–${Math.max(...ns)}`;
  let dataTxt = L(`${N} observations in ${k} ${two ? 'factor combinations' : 'groups'} (${nTxt} per group).`, `${N} observaciones en ${k} ${two ? 'combinaciones de factores' : 'grupos'} (${nTxt} por grupo).`, `${N} observacions en ${k} ${two ? 'combinacions de factors' : 'grups'} (${nTxt} per grup).`);
  const lost = (ds.droppedTotal || 0) + (ds.blank || 0);
  if (lost) dataTxt += L(` ${lost} empty or non-numeric cell(s) were left out.`, ` Se dejaron fuera ${lost} celda(s) vacías o no numéricas.`, ` S'han deixat fora ${lost} cel·la(es) buides o no numèriques.`);
  if (Math.min(...ns) < 5) dataTxt += L(' With fewer than 5 per group, every test has little power.', ' Con menos de 5 por grupo, cualquier test tiene poca potencia.', ' Amb menys de 5 per grup, qualsevol test té poca potència.');
  items.push({ tone: 'info', title: L('Your data', 'Tus datos', 'Les teues dades'), text: dataTxt });

  if (ctx.idLike) items.push({ tone: 'warn', title: L('Check the column', 'Revisa la columna', 'Revisa la columna'), text: L(`"${vn}" looks like a replicate number (1, 2, 3…), not a measurement. If so, these results mean nothing: choose the column you actually measured.`, `«${vn}» parece el número de réplica (1, 2, 3…), no una medida. Si es así, estos resultados no significan nada: elige la columna que mediste de verdad.`, `«${vn}» sembla el número de rèplica (1, 2, 3…), no una mesura. Si és així, aquests resultats no signifiquen res: tria la columna que vas mesurar de veritat.`) });

  // ---- assumptions
  items.push({ tone: asm.normal ? 'ok' : 'warn', title: L('Normality', 'Normalidad', 'Normalitat'),
    text: asm.normal
      ? L(`Shapiro–Wilk p = ${fx(asm.shapiro_p)}: the residuals look compatible with a normal distribution, so means are a fair summary.`, `Shapiro–Wilk p = ${fx(asm.shapiro_p)}: los residuos son compatibles con una distribución normal, así que la media resume bien.`, `Shapiro–Wilk p = ${fx(asm.shapiro_p)}: els residus són compatibles amb una distribució normal, així que la mitjana resumeix bé.`)
      : L(`Shapiro–Wilk p = ${fx(asm.shapiro_p)}: the residuals deviate from a normal curve${isKW ? ', so a rank-based test was used instead of comparing means.' : '.'}`, `Shapiro–Wilk p = ${fx(asm.shapiro_p)}: los residuos se apartan de la curva normal${isKW ? ', por eso se usó un test de rangos en vez de comparar medias.' : '.'}`, `Shapiro–Wilk p = ${fx(asm.shapiro_p)}: els residus s'aparten de la corba normal${isKW ? ', per això s\'ha usat un test de rangs en compte de comparar mitjanes.' : '.'}`) });
  items.push({ tone: asm.equal_var ? 'ok' : 'warn', title: L('Spread', 'Dispersión', 'Dispersió'),
    text: asm.equal_var
      ? L(`Brown–Forsythe p = ${fx(asm.levene_p)}: the groups are about equally variable${isWelch || isKW ? '.' : ', so the classic ANOVA is valid.'}`, `Brown–Forsythe p = ${fx(asm.levene_p)}: los grupos varían de forma parecida${isWelch || isKW ? '.' : ', así que el ANOVA clásico es válido.'}`, `Brown–Forsythe p = ${fx(asm.levene_p)}: els grups varien de manera semblant${isWelch || isKW ? '.' : ', així que l\'ANOVA clàssic és vàlid.'}`)
      : L(`Brown–Forsythe p = ${fx(asm.levene_p)}: the groups differ in spread${isWelch ? ', which is why the Welch version was used.' : '.'}`, `Brown–Forsythe p = ${fx(asm.levene_p)}: los grupos difieren en dispersión${isWelch ? ', por eso se usó la versión de Welch.' : '.'}`, `Brown–Forsythe p = ${fx(asm.levene_p)}: els grups difereixen en dispersió${isWelch ? ', per això s\'ha usat la versió de Welch.' : '.'}`) });

  // ---- omnibus
  let headline, sig;
  if (two) {
    const terms = j.anova.filter(t => t.term !== 'Residuals'), res = j.anova.find(t => t.term === 'Residuals');
    const inter = terms[2], A = ctx.termName(terms[0].term), B = ctx.termName(terms[1].term);
    sig = terms.some(t => t.p != null && t.p < alpha);
    const line = (t, nm) => { const e = t.ss / (t.ss + res.ss); return L(`${nm}: ${t.p < alpha ? 'significant' : 'not significant'} (${fp(t.p)}), explains ${pct(e)}% of the variation not explained by the rest.`, `${nm}: ${t.p < alpha ? 'significativo' : 'no significativo'} (${fp(t.p)}), explica el ${pct(e)}% de la variación no explicada por el resto.`, `${nm}: ${t.p < alpha ? 'significatiu' : 'no significatiu'} (${fp(t.p)}), explica el ${pct(e)}% de la variació no explicada per la resta.`); };
    items.push({ tone: sig ? 'ok' : 'info', title: L('Two-way ANOVA', 'ANOVA de dos factores', 'ANOVA de dos factors'), text: [line(terms[0], A), line(terms[1], B), line(inter, `${A} × ${B}`)].join(' ') });
    if (inter.p != null && inter.p < alpha) items.push({ tone: 'warn', title: L('Interaction', 'Interacción', 'Interacció'), text: L(`The effect of one factor depends on the level of the other, so do not interpret ${A} or ${B} on its own: read the letters across combinations.`, `El efecto de un factor depende del nivel del otro, así que no interpretes ${A} ni ${B} por separado: lee las letras entre combinaciones.`, `L'efecte d'un factor depén del nivell de l'altre, així que no interpretes ${A} ni ${B} per separat: llig les lletres entre combinacions.`) });
    headline = inter.p != null && inter.p < alpha ? L(`The effect of ${A} depends on ${B} (interaction ${fp(inter.p)}).`, `El efecto de ${A} depende de ${B} (interacción ${fp(inter.p)}).`, `L'efecte de ${A} depén de ${B} (interacció ${fp(inter.p)}).`)
      : sig ? L(`${terms.filter(t => t.p < alpha).map(t => ctx.termName(t.term)).join(' and ')} ${terms.filter(t => t.p < alpha).length > 1 ? 'have' : 'has'} a significant effect on ${vn}.`, `${terms.filter(t => t.p < alpha).map(t => ctx.termName(t.term)).join(' y ')} ${terms.filter(t => t.p < alpha).length > 1 ? 'tienen' : 'tiene'} un efecto significativo sobre ${vn}.`, `${terms.filter(t => t.p < alpha).map(t => ctx.termName(t.term)).join(' i ')} ${terms.filter(t => t.p < alpha).length > 1 ? 'tenen' : 'té'} un efecte significatiu sobre ${vn}.`)
      : L(`No significant effect of ${A}, ${B} or their interaction on ${vn}.`, `Ningún efecto significativo de ${A}, ${B} ni de su interacción sobre ${vn}.`, `Cap efecte significatiu de ${A}, ${B} ni de la seua interacció sobre ${vn}.`);
  } else {
    const p = r.omnibus.p; sig = p != null && p < alpha;
    items.push({ tone: sig ? 'ok' : 'info', title: L('Overall test', 'Test global', 'Test global'),
      text: sig
        ? L(`${name}: ${fp(p)}, below α = ${fx(alpha)}. At least one ${k === 2 ? 'group differs from the other' : 'group differs from the others'}.${k > 2 ? ' This alone does not say which ones.' : ''}`, `${name}: ${fp(p)}, por debajo de α = ${fx(alpha)}. Al menos un ${k === 2 ? 'grupo difiere del otro' : 'grupo difiere de los demás'}.${k > 2 ? ' Esto solo no dice cuáles.' : ''}`, `${name}: ${fp(p)}, per davall d'α = ${fx(alpha)}. Almenys un ${k === 2 ? 'grup difereix de l\'altre' : 'grup difereix dels altres'}.${k > 2 ? ' Això sol no diu quins.' : ''}`)
        : L(`${name}: ${fp(p)}, above α = ${fx(alpha)}. No evidence of a difference. That is not proof that the groups are equal, especially with few replicates.`, `${name}: ${fp(p)}, por encima de α = ${fx(alpha)}. No hay evidencia de diferencia. Eso no prueba que los grupos sean iguales, sobre todo con pocas réplicas.`, `${name}: ${fp(p)}, per damunt d'α = ${fx(alpha)}. No hi ha evidència de diferència. Això no prova que els grups siguen iguals, sobretot amb poques rèpliques.`) });

    // effect size
    if (!/Mann/.test(r.omnibus.name)) {
      let e, kind;
      if (isKW) { e = Math.min(1, Math.max(0, r.omnibus.stat / (N - 1))); kind = 'eps'; }   // rank epsilon-squared = H / (N - 1)
      else { const gm = desc.reduce((s, d) => s + d.n * d.mean, 0) / N, ssb = desc.reduce((s, d) => s + d.n * (d.mean - gm) ** 2, 0), ssw = desc.reduce((s, d) => s + (d.n - 1) * d.sd ** 2, 0); e = ssb / (ssb + ssw); kind = 'eta'; }
      items.push({ tone: 'info', title: L('Size of the effect', 'Tamaño del efecto', "Mida de l'efecte"), text: kind === 'eta'
        ? L(`${kind === 'eta' ? 'η²' : 'ε²'} = ${fx(e)}: the group explains about ${pct(e)}% of the variation in ${vn} (${sizeWord(e, false, kind)} effect).`, `η² = ${fx(e)}: el grupo explica alrededor del ${pct(e)}% de la variación de ${vn} (efecto ${sizeWord(e, true, kind)}).`, `${kind === 'eta' ? 'η²' : 'ε²'} = ${fx(e)}: el grup explica al voltant del ${pct(e)}% de la variació de ${vn} (efecte ${sizeWord(e, 'ca', kind)}).`)
        : L(`ε² = ${fx(e)} (${sizeWord(e, false, kind)} effect). It measures how much of the rank variation is due to the group.`, `ε² = ${fx(e)} (efecto ${sizeWord(e, true, kind)}). Mide cuánto de la variación de rangos se debe al grupo.`, `ε² = ${fx(e)} (efecte ${sizeWord(e, 'ca', kind)}). Mesura quanta de la variació de rangs es deu al grup.`) });
    }
    // two groups: direction
    if (k === 2) {
      const [a, b] = [...desc].sort((x, y) => (isKW ? y.median - x.median : y.mean - x.mean));
      const m = isKW ? 'median' : 'mean';
      items.push({ tone: 'info', title: L('Direction', 'Sentido', 'Sentit'), text: L(`${a.group} is higher (${m} ${fx(isKW ? a.median : a.mean)}) than ${b.group} (${fx(isKW ? b.median : b.mean)}).`, `${a.group} es mayor (${isKW ? 'mediana' : 'media'} ${fx(isKW ? a.median : a.mean)}) que ${b.group} (${fx(isKW ? b.median : b.mean)}).`, `${a.group} és major (${isKW ? 'mediana' : 'mitjana'} ${fx(isKW ? a.median : a.mean)}) que ${b.group} (${fx(isKW ? b.median : b.mean)}).`) });
    }
    headline = sig
      ? (k === 2 ? L(`The two groups differ in ${vn} (${name}, ${fp(p)}).`, `Los dos grupos difieren en ${vn} (${name}, ${fp(p)}).`, `Els dos grups difereixen en ${vn} (${name}, ${fp(p)}).`) : L(`The ${k} groups are not all equal in ${vn} (${name}, ${fp(p)}).`, `Los ${k} grupos no son todos iguales en ${vn} (${name}, ${fp(p)}).`, `Els ${k} grups no són tots iguals en ${vn} (${name}, ${fp(p)}).`))
      : L(`No difference detected among the ${k} groups in ${vn} (${fp(p)}).`, `No se detecta diferencia entre ${k === 2 ? 'los dos' : 'los ' + k} grupos en ${vn} (${fp(p)}).`, `No es detecta diferència entre ${k === 2 ? 'els dos' : 'els ' + k} grups en ${vn} (${fp(p)}).`);
  }

  // ---- which groups differ
  const letters = r.letters || {}, order = arr(r.order).length ? arr(r.order) : desc.map(d => d.group);
  if (!two && r.control && k > 2) {
    const pairs = arr(r.pairs), c = r.control, rows = pairs.map(x => ({ g: x.a === c ? x.b : x.a, d: x.a === c ? -x.diff : x.diff, p: x.p_adj })).filter(x => x.g !== c);
    const hit = rows.filter(x => x.p != null && x.p < alpha), pm = x => x.p != null && x.p < 0.001 ? '< 0.001' : fx(x.p);
    const mk = x => `${x.g} (${x.d > 0 ? L('higher', 'mayor', 'major') : L('lower', 'menor', 'menor')}, p ${pm(x)})`;
    items.push({ tone: hit.length ? 'ok' : 'info', title: L('Against the control', 'Frente al control', 'Davant del control'), text: hit.length
      ? L(`${hit.length} of ${rows.length} groups differ from the control ${c} (${post}): ${hit.map(mk).join('; ')}. Stars on the plot: * p < α, ** p < 0.01, *** p < 0.001.`, `${hit.length} de ${rows.length} grupos difieren del control ${c} (${post}): ${hit.map(mk).join('; ')}. Estrellas en la gráfica: * p < α, ** p < 0,01, *** p < 0,001.`, `${hit.length} de ${rows.length} grups difereixen del control ${c} (${post}): ${hit.map(mk).join('; ')}. Estreles en la gràfica: * p < α, ** p < 0,01, *** p < 0,001.`)
      : L(`No group differs from the control ${c} (${post}).`, `Ningún grupo difiere del control ${c} (${post}).`, `Cap grup no difereix del control ${c} (${post}).`) });
  } else if ((two || k > 2) && sig) {
    const T = tiers(letters, order), pairs = arr(r.pairs), nSig = pairs.filter(x => x.p_adj < alpha).length;
    const allSame = T.length === 1;
    const val = g => { const d = desc.find(x => x.group === g); return isKW ? d.median : d.mean; };
    const top = order[0], bottom = order[order.length - 1];
    let txt;
    if (allSame) txt = L('The overall test is significant but no pair reaches significance after the multiple-comparison correction: the difference is small or spread thinly across groups.', 'El test global es significativo pero ningún par lo es tras la corrección por comparaciones múltiples: la diferencia es pequeña o está repartida entre grupos.', 'El test global és significatiu però cap parell ho és després de la correcció per comparacions múltiples: la diferència és xicoteta o està repartida entre grups.');
    else {
      txt = L(`${nSig} of ${pairs.length} pairs differ (${post}). Groups sharing a letter do not differ: `, `${nSig} de ${pairs.length} pares difieren (${post}). Los grupos que comparten letra no difieren: `, `${nSig} de ${pairs.length} parells difereixen (${post}). Els grups que comparteixen lletra no difereixen: `) + T.map(t => `${t.letter} = ${list(t.groups, lang)}`).join(' · ') + '. ';
      txt += L(`Highest: ${top} (${isKW ? 'median' : 'mean'} ${fx(val(top))}); lowest: ${bottom} (${fx(val(bottom))}).`, `Más alto: ${top} (${isKW ? 'mediana' : 'media'} ${fx(val(top))}); más bajo: ${bottom} (${fx(val(bottom))}).`, `Més alt: ${top} (${isKW ? 'mediana' : 'mitjana'} ${fx(val(top))}); més baix: ${bottom} (${fx(val(bottom))}).`);
    }
    items.push({ tone: 'ok', title: L('Which groups differ', 'Qué grupos difieren', 'Quins grups difereixen'), text: txt });
  } else if (!two && k > 2 && !sig) {
    items.push({ tone: 'info', title: L('Which groups differ', 'Qué grupos difieren', 'Quins grups difereixen'), text: L('None: with a non-significant overall test, the pairwise comparisons are not interpreted (all groups share the letter a).', 'Ninguno: con un test global no significativo no se interpretan las comparaciones por pares (todos comparten la letra a).', 'Cap: amb un test global no significatiu no s\'interpreten les comparacions per parells (tots comparteixen la lletra a).') });
  }

  // ---- limits
  items.push({ tone: 'info', title: L('Keep in mind', 'Ten en cuenta', 'Tin en compte'), text: L('Significant does not mean important: look at the size of the difference. Each row should be an independent biological replicate; repeated measures on the same plant are not independent.', 'Significativo no significa importante: mira el tamaño de la diferencia. Cada fila debe ser una réplica biológica independiente; medidas repetidas de la misma planta no lo son.', 'Significatiu no vol dir important: mira la mida de la diferència. Cada fila ha de ser una rèplica biològica independent; mesures repetides de la mateixa planta no ho són.') });
  return { headline, items };
}
