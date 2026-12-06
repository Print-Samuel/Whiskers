// Builds the R script, the R Markdown and the methods paragraph for the current analysis.
const q = s => JSON.stringify(String(s));
const arr = a => 'c(' + a.map(q).join(', ') + ')';

export function loadCode(st) {
  const { file, sheet, info, layout, ds } = st;
  const read = file && /\.xlsx$/i.test(file)
    ? `datos <- readxl::read_excel(${q(file)}, sheet = ${q(sheet)}, skip = ${info.headerRow})`
    : `datos <- read.csv(${q(file || 'datos.csv')})  # adjust sep/dec if needed`;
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
  const two = !!ds.factor2;
  if (two) return `res <- anova_two_way(long, "value", "group", "factor2", alpha = ${opts.alpha})\nres$table   # ANOVA table\nres$cells$letters\nplot_groups(res$data, "y", "g", res$cells, file = "whiskers.svg", ylab = ${q(ylab)})`;
  return `res <- compare_groups(long, "value", "group", alpha = ${opts.alpha}, test = ${q(opts.test)})\nres$describe\nres$assumptions\nres$omnibus\nres$pairs\nres$letters\nplot_groups(long, "value", "group", res, file = "whiskers.svg", ylab = ${q(ylab)})`;
}
export function script(st) { return `source("whiskers.R")\n\n${loadCode(st)}\n\n${analysisCode(st)}\n`; }
export function rmd(st, title = 'Whiskers analysis') {
  const two = !!st.ds.factor2;
  return `---\ntitle: ${q(title)}\noutput: html_document\n---\n\n\`\`\`{r setup, include=FALSE}\nknitr::opts_chunk$set(echo = TRUE, fig.width = 6, fig.height = 4.4)\nsource("whiskers.R")   # download it from the Whiskers page\n\`\`\`\n\n## Data\n\n\`\`\`{r data}\n${loadCode(st)}\n\`\`\`\n\n## Analysis\n\n\`\`\`{r analysis}\n${two ? `res <- anova_two_way(long, "value", "group", "factor2", alpha = ${st.opts.alpha})\nres$table\nres$cells$letters` : `res <- compare_groups(long, "value", "group", alpha = ${st.opts.alpha}, test = ${q(st.opts.test)})\nres$describe\nres$assumptions\nres$omnibus\nres$pairs\nres$letters`}\n\`\`\`\n\n## Figure\n\n\`\`\`{r figure}\n${two ? `draw_groups(res$data, "y", "g", res$cells, ylab = ${q(st.ylab)})` : `draw_groups(long, "value", "group", res, ylab = ${q(st.ylab)})`}\n\`\`\`\n\n## Methods\n\n${st.methods || ''}\n`;
}

const fp = (p, en) => p == null ? 'NA' : p < 0.001 ? 'p < 0.001' : 'p = ' + p.toFixed(3);
const fx = x => x == null ? 'NA' : (Math.abs(x) >= 100 ? x.toFixed(0) : Number(x.toPrecision(3)).toString());
export function methods(j, lang, alpha) {
  const en = lang === 'en';
  const rv = (j.r_version || 'R').replace(/ \(.*\)/, '');
  const asm = (j.kind === 'one' ? j.res : j.cells).assumptions;
  const r = j.kind === 'one' ? j.res : j.cells;
  const a = `${en ? 'Normality of residuals (Shapiro–Wilk' : 'La normalidad de los residuos (Shapiro–Wilk'}, ${fp(asm.shapiro_p)}) ${en ? 'and homogeneity of variances (Brown–Forsythe' : 'y la homogeneidad de varianzas (Brown–Forsythe'}, ${fp(asm.levene_p)}) ${en ? 'were checked.' : 'se comprobaron.'}`;
  let b;
  if (j.kind === 'two') {
    const rows = j.anova.filter(t => t.term !== 'Residuals').map(t => `${t.term}: F = ${fx(t.F)}, ${fp(t.p)}`).join('; ');
    b = en ? `A two-way ANOVA was fitted (${rows}). Combined factor levels were compared with Tukey's HSD (α = ${alpha}).` : `Se ajustó un ANOVA de dos factores (${rows}). Las combinaciones de niveles se compararon con la HSD de Tukey (α = ${alpha}).`;
  } else {
    const o = r.omnibus, ph = r.posthoc_method;
    b = en ? `Groups were compared with ${o.name} (statistic = ${fx(o.stat)}, ${fp(o.p)})${ph ? `, followed by ${ph} (α = ${alpha})` : ''}.` : `Los grupos se compararon con ${o.name} (estadístico = ${fx(o.stat)}, ${fp(o.p)})${ph ? `, seguido de ${ph} (α = ${alpha})` : ''}.`;
  }
  const c = en ? `Groups sharing a letter do not differ significantly. Analyses were run with Whiskers (${rv}, base R, via WebR).` : `Los grupos que comparten letra no difieren significativamente. Los análisis se hicieron con Whiskers (${rv}, R base, vía WebR).`;
  return `${a} ${b} ${c}`;
}
export { fp, fx };
