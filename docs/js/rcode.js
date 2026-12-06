// Builds the R script, the R Markdown and the methods paragraph for the current analysis.
const q = s => JSON.stringify(String(s));
const arr = a => 'c(' + a.map(q).join(', ') + ')';

export function loadCode(st, lang = 'en') {
  const { file, sheet, info, layout, ds } = st;
  const read = file && /\.xlsx$/i.test(file)
    ? `datos <- readxl::read_excel(${q(file)}, sheet = ${q(sheet)}, skip = ${info.headerRow})`
    : `datos <- read.csv(${q(file || 'datos.csv')})  ${lang === 'es' ? '# ajusta sep/dec si hace falta' : '# adjust sep/dec if needed'}`;
  if (layout.mode === 'wide') {
    const cols = layout.cols.map(j => info.names[j]);
    return `${read}\ncols <- ${arr(cols)}\nlong <- data.frame(\n  group = rep(cols, each = nrow(datos)),\n  value = suppressWarnings(as.numeric(unlist(datos[cols]))))\nlong <- long[!is.na(long$value), ]`;
  }
  let s = `${read}\nlong <- data.frame(group = datos[[${q(info.names[layout.group])}]], value = suppressWarnings(as.numeric(datos[[${q(info.names[layout.value])}]])))`;
  if (layout.factor2 != null) s = s.replace('data.frame(', 'data.frame(factor2 = datos[[' + q(info.names[layout.factor2]) + ']], ');
  return s + `\nlong <- long[!is.na(long$value) & !is.na(long$group), ]`;
}
export function analysisCode(st) {
  const { opts, ds, ylab } = st;
  const ch = st.chart || { type: 'box', error: 'sem', points: true }, rType = ['violin', 'bar', 'interval', 'density', 'ecdf', 'qq'].includes(ch.type) ? ch.type : 'box';
  const extra = (rType !== 'box' ? `, type = ${q(rType)}` : '') + (['bar', 'interval'].includes(rType) ? `, error = ${q(ch.error)}` : '') + (['bar', 'interval', 'violin'].includes(rType) && !ch.points ? ', points = FALSE' : '');
  const extra2 = (st.order && st.order.length ? `, order = ${arr(st.order)}` : '') + (st.xlab ? `, xlab = ${q(st.xlab)}` : '');
  const note = ['heatmap', 'interaction'].includes(ch.type) ? `# the ${ch.type === 'heatmap' ? 'p-value heatmap' : 'interaction plot'} is only in the web version; the box plot is drawn here\n` : '';
  const two = !!ds.factor2;
  if (two) return `res <- anova_two_way(long, "value", "group", "factor2", alpha = ${opts.alpha})\nres$table   # ANOVA table\nres$cells$letters\n${note}plot_groups(res$data, "y", "g", res$cells, file = "whiskers.svg", ylab = ${q(ylab)}${extra2}${extra})`;
  return `res <- compare_groups(long, "value", "group", alpha = ${opts.alpha}, test = ${q(opts.test)})\nres$describe\nres$assumptions\nres$omnibus\nres$pairs\nres$letters\n${note}plot_groups(long, "value", "group", res, file = "whiskers.svg", ylab = ${q(ylab)}${extra2}${extra})`;
}
const rType2 = st => ['violin', 'bar', 'interval', 'density', 'ecdf', 'qq'].includes((st.chart || {}).type) ? st.chart.type : 'box';
export function script(st, lang = 'en') { return `source("whiskers.R")\n\n${loadCode(st, lang)}\n\n${analysisCode(st)}\n`; }
export function rmd(st, lang = 'en') {
  const es = lang === 'es', H = es ? ['Datos', 'Análisis', 'Figura', 'Métodos'] : ['Data', 'Analysis', 'Figure', 'Methods'], title = es ? 'Análisis con Whiskers' : 'Whiskers analysis';
  const two = !!st.ds.factor2;
  return `---\ntitle: ${q(title)}\noutput: html_document\n---\n\n\`\`\`{r setup, include=FALSE}\nknitr::opts_chunk$set(echo = TRUE, fig.width = 6, fig.height = 4.4)\nsource("whiskers.R")   ${es ? '# descárgalo desde la página de Whiskers' : '# download it from the Whiskers page'}\n\`\`\`\n\n## ${H[0]}\n\n\`\`\`{r data}\n${loadCode(st)}\n\`\`\`\n\n## Analysis\n\n\`\`\`{r analysis}\n${two ? `res <- anova_two_way(long, "value", "group", "factor2", alpha = ${st.opts.alpha})\nres$table\nres$cells$letters` : `res <- compare_groups(long, "value", "group", alpha = ${st.opts.alpha}, test = ${q(st.opts.test)})\nres$describe\nres$assumptions\nres$omnibus\nres$pairs\nres$letters`}\n\`\`\`\n\n## ${H[2]}\n\n\`\`\`{r figure}\n${two ? `draw_chart(res$data, "y", "g", type = ${q(rType2(st))}, res = res$cells, ylab = ${q(st.ylab)})` : `draw_chart(long, "value", "group", type = ${q(rType2(st))}, res = res, ylab = ${q(st.ylab)})`}\n\`\`\`\n\n## ${H[3]}\n\n${st.methods || ''}\n`;
}

export let DEC = '.';
export const setDec = d => { DEC = d; };
const dec = s => DEC === ',' ? s.replace('.', ',') : s;
const fp = p => p == null ? 'NA' : p < 0.001 ? 'p < ' + dec('0.001') : 'p = ' + dec(p.toFixed(3));
const fx = x => x == null ? 'NA' : dec(Math.abs(x) >= 100 ? x.toFixed(0) : Number(x.toPrecision(3)).toString());
export function methods(j, lang, alpha, tr = x => x, termName = x => x) {
  const en = lang === 'en';
  const rv = (j.r_version || 'R').replace(/ \(.*\)/, '').replace('R version', en ? 'R' : 'R');
  const asm = (j.kind === 'one' ? j.res : j.cells).assumptions;
  const r = j.kind === 'one' ? j.res : j.cells;
  const a = `${en ? 'Normality of residuals (Shapiro–Wilk' : 'La normalidad de los residuos (Shapiro–Wilk'}, ${fp(asm.shapiro_p)}) ${en ? 'and homogeneity of variances (Brown–Forsythe' : 'y la homogeneidad de varianzas (Brown–Forsythe'}, ${fp(asm.levene_p)}) ${en ? 'were checked.' : 'se comprobaron.'}`;
  let b;
  if (j.kind === 'two') {
    const rows = j.anova.filter(t => t.term !== 'Residuals').map(t => `${termName(t.term)}: F = ${fx(t.F)}, ${fp(t.p)}`).join('; ');
    b = en ? `A two-way ANOVA was fitted (${rows}). Combined factor levels were compared with Tukey's HSD (α = ${alpha}).` : `Se ajustó un ANOVA de dos factores (${rows}). Las combinaciones de niveles se compararon con la HSD de Tukey (α = ${alpha}).`;
  } else {
    const o = r.omnibus, ph = r.posthoc_method;
    b = en ? `Groups were compared with ${tr(o.name)} (statistic = ${fx(o.stat)}, ${fp(o.p)})${ph ? `, followed by ${tr(ph)} (α = ${alpha})` : ''}.` : `Los grupos se compararon con ${tr(o.name)} (estadístico = ${fx(o.stat)}, ${fp(o.p)})${ph ? `, seguido de ${tr(ph)} (α = ${alpha})` : ''}.`;
  }
  const c = en ? `Groups sharing a letter do not differ significantly. Analyses were run with Whiskers (${rv}, base R, via WebR).` : `Los grupos que comparten letra no difieren significativamente. Los análisis se hicieron con Whiskers (${rv}, R base, vía WebR).`;
  return `${a} ${b} ${c}`;
}
export { fp, fx };
