// Builds the R script, the R Markdown and the methods paragraph for the current analysis.
const q = s => JSON.stringify(String(s));
const arr = a => 'c(' + a.map(q).join(', ') + ')';
const pick = (lang, en, es, ca) => lang === 'es' ? es : lang === 'ca' ? (ca ?? es) : en;
const RT = { log10: 'log10(%)', ln: 'log(%)', log10p1: 'log10(% + 1)', sqrt: 'sqrt(%)', asin: 'asin(sqrt(%))' };

// Reads the file and builds one tidy data frame called `long` (group, value, plus factor2 / id / count where they exist).
export function loadCode(st, lang = 'en') {
  const { file, sheet, info, layout, ds, opts } = st, kind = st.kind || (ds.factor2 ? 'two' : 'one');
  const read = file && /\.xlsx$/i.test(file)
    ? `datos <- readxl::read_excel(${q(file)}, sheet = ${q(sheet)}, skip = ${info.headerRow})`
    : `datos <- read.csv(${q(file || 'datos.csv')})  ${pick(lang, '# adjust sep/dec if needed', '# ajusta sep/dec si hace falta', '# ajusta sep/dec si cal')}`;
  let s;
  if (kind === 'cat') {
    s = `${read}\nlong <- data.frame(group = datos[[${q(info.names[layout.group])}]], outcome = datos[[${q(info.names[layout.outcome])}]]${layout.count != null ? `,\n  count = suppressWarnings(as.numeric(datos[[${q(info.names[layout.count])}]]))` : ''})\nlong <- long[!is.na(long$group) & !is.na(long$outcome) & nzchar(as.character(long$group)) & nzchar(as.character(long$outcome))${layout.count != null ? ' & !is.na(long$count)' : ''}, ]`;
    return s;
  }
  if (layout.mode === 'wide') {
    const cols = layout.cols.map(j => info.names[j]);
    s = `${read}\ncols <- ${arr(cols)}\nlong <- data.frame(\n  group = rep(cols, each = nrow(datos)),\n  value = suppressWarnings(as.numeric(unlist(datos[cols]))))`;
    if (kind === 'paired') s = s.replace('long <- data.frame(\n', `long <- data.frame(\n  id = rep(${layout.idCol != null ? `datos[[${q(info.names[layout.idCol])}]]` : 'seq_len(nrow(datos))'}, times = length(cols)),\n`);
    s += `\nlong <- long[!is.na(long$value), ]`;
  } else {
    s = `${read}\nlong <- data.frame(group = datos[[${q(info.names[layout.group])}]], value = suppressWarnings(as.numeric(datos[[${q(info.names[layout.value])}]])))`;
    if (layout.factor2 != null) s = s.replace('data.frame(', 'data.frame(factor2 = datos[[' + q(info.names[layout.factor2]) + ']], ');
    if (kind === 'paired') s = s.replace('data.frame(', 'data.frame(id = datos[[' + q(info.names[layout.id]) + ']], ');
    const unitOn = layout.unit != null && kind !== 'paired';
    if (unitOn) s = s.replace('data.frame(', 'data.frame(unit = datos[[' + q(info.names[layout.unit]) + ']], ');
    s += `\nlong <- long[!is.na(long$value) & !is.na(long$group), ]`;
    if (unitOn) s += `\nlong <- collapse_units(long, "value", "group", "unit"${layout.factor2 != null ? ', group2 = "factor2"' : ''})   ${pick(lang, '# mean per experimental unit: the units, not the measurements, are the replicates', '# media por unidad experimental: las réplicas son las unidades, no las medidas', '# mitjana per unitat experimental: les rèpliques són les unitats, no les mesures')}`;
  }
  if (opts && opts.trans && opts.trans !== 'none') s += `\nlong$value <- ${RT[opts.trans].replace('%', 'long$value')}   ${pick(lang, '# transformation', '# transformación', '# transformació')}\nlong <- long[is.finite(long$value), ]`;
  if (opts && opts.dropOut && kind !== 'paired') s += `\nlong <- drop_outliers(long, "value", "group"${kind === 'two' ? ', group2 = "factor2"' : ''})   ${pick(lang, '# removes values beyond 1.5 x IQR from the box (per group)', '# quita valores a más de 1,5 x RIC de la caja (por grupo)', '# lleva valors a més d\'1,5 x RIQ de la caixa (per grup)')}`;
  return s;
}
const rType2 = st => ['violin', 'bar', 'interval', 'density', 'ecdf', 'qq'].includes((st.chart || {}).type) ? st.chart.type : 'box';
export function analysisCode(st) {
  const { opts, ds, ylab } = st, kind = st.kind || (ds.factor2 ? 'two' : 'one');
  const ch = st.chart || { type: 'box', error: 'sem', points: true }, rType = rType2(st);
  const extra = (rType !== 'box' ? `, type = ${q(rType)}` : '') + (['bar', 'interval'].includes(rType) ? `, error = ${q(ch.error)}` : '') + (['bar', 'interval', 'violin'].includes(rType) && !ch.points ? ', points = FALSE' : '');
  const extra2 = (st.order && st.order.length ? `, order = ${arr(st.order)}` : '') + (st.xlab ? `, xlab = ${q(st.xlab)}` : '');
  const note = ['heatmap', 'interaction'].includes(ch.type) ? `# the ${ch.type === 'heatmap' ? 'p-value heatmap' : 'interaction plot'} is only in the web version; the box plot is drawn here\n` : '';
  if (kind === 'cat') return `res <- compare_categorical(long$group, long$outcome${st.layout.count != null ? ', long$count' : ''}, alpha = ${opts.alpha})\nres$table      # counts, proportions and 95% Wilson intervals\nres$omnibus\nres$effect      # Cramer's V\nres$pairs\nres$letters\nsvg("whiskers.svg", width = 6, height = 4.4); draw_cat(res, xlab = ${q(st.xlab || 'Group')}); dev.off()`;
  if (kind === 'paired') return `res <- compare_paired(long, "value", "group", "id", alpha = ${opts.alpha}, test = ${q(opts.test)})\nres$describe\nres$assumptions\nres$omnibus\nres$effect\nres$pairs\nres$letters\nsvg("whiskers.svg", width = 6, height = 4.4)\ndraw_groups(res$long, "y", "g", res, id = "id", ylab = ${q(ylab)}, order = res$order)   # grey lines join each subject\ndev.off()`;
  if (kind === 'two') return `res <- anova_two_way(long, "value", "group", "factor2", alpha = ${opts.alpha})\nres$table   # ANOVA table\nres$cells$letters\n${note}plot_groups(res$data, "y", "g", res$cells, file = "whiskers.svg", ylab = ${q(ylab)}${extra2}${extra})`;
  return `res <- compare_groups(long, "value", "group", alpha = ${opts.alpha}, test = ${q(opts.test)}${opts.control ? `, control = ${q(opts.control)}` : ''})\nres$describe\nres$assumptions\nres$omnibus\nres$pairs\nres$letters\n${note}plot_groups(long, "value", "group", res, file = "whiskers.svg", ylab = ${q(ylab)}${extra2}${extra})`;
}
export function batchScript(st, lang = 'en') {
  const { file, sheet, info, layout, opts } = st;
  const read = file && /\.xlsx$/i.test(file) ? `datos <- readxl::read_excel(${q(file)}, sheet = ${q(sheet)}, skip = ${info.headerRow})` : `datos <- read.csv(${q(file || 'datos.csv')})  ${pick(lang, '# adjust sep/dec if needed', '# ajusta sep/dec si hace falta', '# ajusta sep/dec si cal')}`;
  return `source("whiskers.R")\n\n${read}\ncols <- ${arr(layout.cols.map(j => info.names[j]))}\n\nres <- batch_compare(datos, ${q(info.names[layout.group])}, cols, alpha = ${opts.alpha}, test = ${q(opts.test)})\nres   # one row per column; q = Benjamini-Hochberg adjusted p-value\n`;
}
export function script(st, lang = 'en') { return `source("whiskers.R")\n\n${loadCode(st, lang)}\n\n${analysisCode(st)}\n`; }
export function rmd(st, lang = 'en') {
  const H = pick(lang, ['Data', 'Analysis', 'Figure', 'Methods'], ['Datos', 'Análisis', 'Figura', 'Métodos'], ['Dades', 'Anàlisi', 'Figura', 'Mètodes']), title = pick(lang, 'Whiskers analysis', 'Análisis con Whiskers', 'Anàlisi amb Whiskers');
  const kind = st.kind || (st.ds.factor2 ? 'two' : 'one'), body = analysisCode(st);
  const an = body.split('\n').slice(0, body.split('\n').findIndex(x => /^(plot_groups|svg\(|draw_)/.test(x))).join('\n');
  const figure = kind === 'two' ? `draw_chart(res$data, "y", "g", type = ${q(rType2(st))}, res = res$cells, ylab = ${q(st.ylab)})` : kind === 'one' ? `draw_chart(long, "value", "group", type = ${q(rType2(st))}, res = res, ylab = ${q(st.ylab)})` : kind === 'paired' ? `draw_groups(res$long, "y", "g", res, id = "id", ylab = ${q(st.ylab)}, order = res$order)` : `draw_cat(res, xlab = ${q(st.xlab || 'Group')})`;
  return `---\ntitle: ${q(title)}\noutput: html_document\n---\n\n\`\`\`{r setup, include=FALSE}\nknitr::opts_chunk$set(echo = TRUE, fig.width = 6, fig.height = 4.4)\nsource("whiskers.R")   ${pick(lang, '# download it from the Whiskers page', '# descárgalo desde la página de Whiskers', '# baixa\'l des de la pàgina de Whiskers')}\n\`\`\`\n\n## ${H[0]}\n\n\`\`\`{r data}\n${loadCode(st, lang)}\n\`\`\`\n\n## ${H[1]}\n\n\`\`\`{r analysis}\n${an}\n\`\`\`\n\n## ${H[2]}\n\n\`\`\`{r figure}\n${figure}\n\`\`\`\n\n## ${H[3]}\n\n${st.methods || ''}\n`;
}

export let DEC = '.';
export const setDec = d => { DEC = d; };
const dec = s => DEC === ',' ? s.replace('.', ',') : s;
const fp = p => p == null ? 'NA' : p < 0.001 ? 'p < ' + dec('0.001') : 'p = ' + dec(p.toFixed(3));
const fx = x => x == null ? 'NA' : dec(Math.abs(x) >= 100 ? x.toFixed(0) : Number(x.toPrecision(3)).toString());
export function methods(j, lang, alpha, tr = x => x, termName = x => x, ctx = {}) {
  const P = (en, es, ca) => pick(lang, en, es, ca), opts = ctx.opts || {};
  const rv = (j.r_version || 'R').replace(/ \(.*\)/, '').replace('R version', 'R');
  const r = j.kind === 'two' ? j.cells : j.res, asm = r.assumptions, o = r.omnibus, ph = r.posthoc_method;
  const pre = [];
  if (opts.trans && opts.trans !== 'none') pre.push(P(`Values were transformed with ${({ log10: 'log10(x)', ln: 'ln(x)', log10p1: 'log10(x + 1)', sqrt: 'the square root', asin: 'arcsine(square root)' })[opts.trans]} before analysis.`, `Los valores se transformaron con ${({ log10: 'log10(x)', ln: 'ln(x)', log10p1: 'log10(x + 1)', sqrt: 'la raíz cuadrada', asin: 'arcoseno(raíz cuadrada)' })[opts.trans]} antes del análisis.`, `Els valors es van transformar amb ${({ log10: 'log10(x)', ln: 'ln(x)', log10p1: 'log10(x + 1)', sqrt: "l'arrel quadrada", asin: 'arcsinus(arrel quadrada)' })[opts.trans]} abans de l'anàlisi.`));
  if (ctx.outliers) pre.push(P(`${ctx.outliers} value(s) beyond 1.5 × IQR from the quartiles (within each group) were excluded.`, `Se excluyeron ${ctx.outliers} valor(es) a más de 1,5 × RIC de los cuartiles (dentro de cada grupo).`, `Es van excloure ${ctx.outliers} valor(s) a més d'1,5 × RIQ dels quartils (dins de cada grup).`));
  const tail = P(`Analyses were run with Whiskers (${rv}, base R, via WebR).`, `Los análisis se hicieron con Whiskers (${rv}, R base, vía WebR).`, `Les anàlisis es van fer amb Whiskers (${rv}, R base, via WebR).`);
  let a, b, c = '';
  if (j.kind === 'cat') {
    const n = r.n, V = r.effect.value;
    a = P(`Counts of each outcome category were compared between groups (N = ${n}).`, `Se compararon entre grupos los recuentos de cada categoría de resultado (N = ${n}).`, `Es van comparar entre grups els recomptes de cada categoria de resultat (N = ${n}).`);
    b = P(`${tr(o.name)}${o.stat != null ? ` (χ² = ${fx(o.stat)}, df = ${o.df}, ${fp(o.p)})` : ` (${fp(o.p)})`}; effect size Cramér's V = ${fx(V)}. Pairwise comparisons used ${tr(ph)} (α = ${alpha}); 95% intervals are Wilson intervals.`, `${tr(o.name)}${o.stat != null ? ` (χ² = ${fx(o.stat)}, gl = ${o.df}, ${fp(o.p)})` : ` (${fp(o.p)})`}; tamaño del efecto V de Cramér = ${fx(V)}. Las comparaciones por pares usaron ${tr(ph)} (α = ${alpha}); los intervalos del 95 % son de Wilson.`, `${tr(o.name)}${o.stat != null ? ` (χ² = ${fx(o.stat)}, gl = ${o.df}, ${fp(o.p)})` : ` (${fp(o.p)})`}; mida de l'efecte V de Cramér = ${fx(V)}. Les comparacions per parells van usar ${tr(ph)} (α = ${alpha}); els intervals del 95 % són de Wilson.`);
    c = P('Groups sharing a letter do not differ significantly.', 'Los grupos que comparten letra no difieren significativamente.', 'Els grups que comparteixen lletra no difereixen significativament.');
    return [a, b, c, tail].join(' ');
  }
  const asmTxt = j.kind === 'paired'
    ? P(`Normality (Shapiro–Wilk on the paired differences or residuals, ${fp(asm.shapiro_p)}) was checked.`, `Se comprobó la normalidad (Shapiro–Wilk sobre las diferencias/residuos pareados, ${fp(asm.shapiro_p)}).`, `Es va comprovar la normalitat (Shapiro–Wilk sobre les diferències/residus aparellats, ${fp(asm.shapiro_p)}).`)
    : P(`Normality of residuals (Shapiro–Wilk, ${fp(asm.shapiro_p)}) and homogeneity of variances (Brown–Forsythe, ${fp(asm.levene_p)}) were checked.`, `La normalidad de los residuos (Shapiro–Wilk, ${fp(asm.shapiro_p)}) y la homogeneidad de varianzas (Brown–Forsythe, ${fp(asm.levene_p)}) se comprobaron.`, `La normalitat dels residus (Shapiro–Wilk, ${fp(asm.shapiro_p)}) i l'homogeneïtat de variàncies (Brown–Forsythe, ${fp(asm.levene_p)}) es van comprovar.`);
  if (j.kind === 'two') {
    const rows = j.anova.filter(t => t.term !== 'Residuals').map(t => `${termName(t.term)}: F = ${fx(t.F)}, ${fp(t.p)}`).join('; ');
    b = P(`A two-way ANOVA (type III sums of squares) was fitted (${rows}). Combined factor levels were compared with Tukey's HSD (α = ${alpha}).`, `Se ajustó un ANOVA de dos factores (sumas de cuadrados de tipo III) (${rows}). Las combinaciones de niveles se compararon con la HSD de Tukey (α = ${alpha}).`, `Es va ajustar un ANOVA de dos factors (sumes de quadrats de tipus III) (${rows}). Les combinacions de nivells es van comparar amb la HSD de Tukey (α = ${alpha}).`);
    c = P('Groups sharing a letter do not differ significantly.', 'Los grupos que comparten letra no difieren significativamente.', 'Els grups que comparteixen lletra no difereixen significativament.');
  } else if (j.kind === 'paired') {
    const e = r.effect, eTxt = e.kind === 'dz' ? `Cohen's dz = ${fx(e.value)}` : e.kind === 'pes' ? `partial η² = ${fx(e.value)}` : `Kendall's W = ${fx(e.value)}`;
    a = P(`Each subject was measured under every condition (n = ${r.n_subjects} subjects), so the comparisons are paired. `, `Cada sujeto se midió en todas las condiciones (n = ${r.n_subjects} sujetos), por lo que las comparaciones son pareadas. `, `Cada subjecte es va mesurar en totes les condicions (n = ${r.n_subjects} subjectes), de manera que les comparacions són aparellades. `) + asmTxt;
    b = P(`${tr(o.name)} (statistic = ${fx(o.stat)}, ${fp(o.p)}; ${eTxt})${ph ? `, followed by ${tr(ph)} (α = ${alpha})` : ''}.`, `${tr(o.name)} (estadístico = ${fx(o.stat)}, ${fp(o.p)}; ${eTxt})${ph ? `, seguido de ${tr(ph)} (α = ${alpha})` : ''}.`, `${tr(o.name)} (estadístic = ${fx(o.stat)}, ${fp(o.p)}; ${eTxt})${ph ? `, seguit de ${tr(ph)} (α = ${alpha})` : ''}.`);
    c = P('Conditions sharing a letter do not differ significantly.', 'Las condiciones que comparten letra no difieren significativamente.', 'Les condicions que comparteixen lletra no difereixen significativament.');
    return [...pre, a, b, c, tail].join(' ');
  } else {
    b = P(`Groups were compared with ${tr(o.name)} (statistic = ${fx(o.stat)}, ${fp(o.p)})${ph ? `, followed by ${tr(ph)} (α = ${alpha})` : ''}.`, `Los grupos se compararon con ${tr(o.name)} (estadístico = ${fx(o.stat)}, ${fp(o.p)})${ph ? `, seguido de ${tr(ph)} (α = ${alpha})` : ''}.`, `Els grups es van comparar amb ${tr(o.name)} (estadístic = ${fx(o.stat)}, ${fp(o.p)})${ph ? `, seguit de ${tr(ph)} (α = ${alpha})` : ''}.`);
    c = r.control ? P(`Marks show each group against the control (${r.control}): * p < ${alpha}, ** p < 0.01, *** p < 0.001, ns not significant.`, `Las marcas muestran cada grupo frente al control (${r.control}): * p < ${alpha}, ** p < 0,01, *** p < 0,001, ns no significativo.`, `Les marques mostren cada grup davant del control (${r.control}): * p < ${alpha}, ** p < 0,01, *** p < 0,001, ns no significatiu.`)
      : P('Groups sharing a letter do not differ significantly.', 'Los grupos que comparten letra no difieren significativamente.', 'Els grups que comparteixen lletra no difereixen significativament.');
  }
  return [...pre, asmTxt, b, c, tail].join(' ');
}
export { fp, fx };
