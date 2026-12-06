export const T = {
en: {
 nav_analyze: 'Analyze', nav_guide: 'Guide', nav_about: 'About',
 hero_a: 'Data,', hero_b: 'compared.', hero_sub: 'Drop in your Excel sheet. Whiskers checks the assumptions, picks the right test, tells you which groups differ and draws the figure. R runs in your browser; your data never leaves it.',
 cta_start: 'Analyze my data', cta_example: 'Try an example',
 stat1: 'Server uploads', stat2: 'R inside', stat3: 'Figure + R code',
 checks_h: 'Four checks before it counts', checks_s: 'Every comparison goes through the same steps, and you see each one.',
 c1_h: 'Normality', c1_p: 'Shapiro–Wilk on the residuals.', c2_h: 'Equal variances', c2_p: 'Brown–Forsythe (Levene on the median).',
 c3_h: 'The right test', c3_p: 'ANOVA, Welch, Kruskal–Wallis or a two-group test, chosen from checks 1 and 2.', c4_h: 'Which groups differ', c4_p: 'Tukey, Games–Howell or Dunn, shown as letters on the plot.',
 s1: '1 · Load', s2: '2 · Choose columns', s3: '3 · Results',
 drop: 'Drop an .xlsx, .csv or .tsv here, or', browse: 'browse', or_paste: 'or paste cells copied from Excel', paste_ph: 'Paste here (with header row)…', use_paste: 'Use pasted data',
 loading_r: 'Starting R in your browser…', ready_r: 'R is ready', r_fail: 'R could not start in this browser: ',
 sheet: 'Sheet', header_row: 'Header row', layout: 'Layout', long: 'One column of groups + one of values', wide: 'One column per group',
 col_group: 'Group column', col_value: 'Value column', col_f2: 'Second factor (optional)', none: '— none —', cols_wide: 'Group columns', 
 alpha: 'Significance level', test: 'Test', t_auto: 'Automatic (recommended)', t_anova: 'ANOVA', t_welch: 'Welch', t_kruskal: 'Kruskal–Wallis',
 ylab: 'Y axis label', run: 'Run analysis', running: 'Running…', preview: 'Preview', rows: 'rows',
 dropped_h: 'Values ignored', dropped_t: 'These cells were not numbers or had no group and were left out:', row: 'row', 
 err_load: 'Could not read the file: ', err_cols: 'Pick the columns first.', err_same: 'The second factor must be a different column from the groups.', err_run: 'Analysis failed: ',
 n_groups: 'groups', n_obs: 'observations',
 pass: 'Passed', fail: 'Not met', na: 'n/a', p: 'p',
 chosen: 'Test used', posthoc: 'Post-hoc', letters_note: 'Groups sharing a letter do not differ significantly.',
 t_desc: 'Descriptive statistics', g: 'Group', n: 'n', mean: 'Mean', sd: 'SD', sem: 'SEM', ci: '95% CI', median: 'Median',
 t_pairs: 'Pairwise comparisons', a: 'A', b: 'B', diff: 'Difference', padj: 'Adjusted p', 
 t_anova2: 'Two-way ANOVA', term: 'Term', df: 'df', ss: 'Sum Sq', ms: 'Mean Sq', F: 'F',
 notes_h: 'Notes', dl_svg: 'SVG', dl_png: 'PNG', dl_r: 'whiskers.R', dl_rmd: 'R Markdown', dl_csv: 'Tables (CSV)', copy: 'Copy', copied: 'Copied',
 methods_h: 'Methods text', rcode_h: 'The same analysis in R', 
 guide_h: 'How to use it', guide_1: 'Load your sheet. Whiskers finds the header row and the numeric columns; check them.', guide_2: 'Choose whether groups are in one column (long) or one column each (wide).', guide_3: 'Read the four checks, then the letters on the plot.', guide_4: 'Download the figure, the methods paragraph, and the R code or R Markdown to reproduce everything.',
 about_h: 'About', about_p: 'Whiskers is built for day-to-day lab comparisons. R 4.6 runs in your browser through WebR, so nothing is uploaded. It uses base R only. Please verify important results independently.',
 foot: 'Whiskers · open source', lang: 'ES',
 example_name: 'Example data', example_note: 'Synthetic example: root length (mm) of three genotypes.', example_g: 'Genotype', example_y: 'Root length (mm)', x_two: 'Group × factor', title: 'Whiskers — compare your groups', desc: 'Box plots with every point, assumption checks, the right test and significance letters. R runs in your browser.', y_default: 'Value', explain_h: 'What your result means', warn_id: 'looks like a replicate number (1, 2, 3…), not a measurement. Choose the column you actually measured.', residuals: 'Residuals', csv_group: 'group', csv_letter: 'letter', xlsx_hint: 'xlsx, csv, tsv'
},
es: {
 nav_analyze: 'Analizar', nav_guide: 'Guía', nav_about: 'Acerca de',
 hero_a: 'Datos,', hero_b: 'comparados.', hero_sub: 'Suelta tu hoja de Excel. Whiskers comprueba los supuestos, elige el test adecuado, te dice qué grupos difieren y dibuja la figura. R corre en tu navegador; tus datos no salen de él.',
 cta_start: 'Analizar mis datos', cta_example: 'Probar un ejemplo',
 stat1: 'Subidas a servidores', stat2: 'R integrado', stat3: 'Figura + código R',
 checks_h: 'Cuatro comprobaciones antes de contar', checks_s: 'Toda comparación pasa por los mismos pasos y ves cada uno.',
 c1_h: 'Normalidad', c1_p: 'Shapiro–Wilk sobre los residuos.', c2_h: 'Varianzas iguales', c2_p: 'Brown–Forsythe (Levene sobre la mediana).',
 c3_h: 'El test correcto', c3_p: 'ANOVA, Welch, Kruskal–Wallis o test de dos grupos, según las comprobaciones 1 y 2.', c4_h: 'Qué grupos difieren', c4_p: 'Tukey, Games–Howell o Dunn, como letras sobre la gráfica.',
 s1: '1 · Cargar', s2: '2 · Elegir columnas', s3: '3 · Resultados',
 drop: 'Suelta aquí un .xlsx, .csv o .tsv, o', browse: 'elige archivo', or_paste: 'o pega celdas copiadas de Excel', paste_ph: 'Pega aquí (con la fila de cabecera)…', use_paste: 'Usar datos pegados',
 loading_r: 'Iniciando R en tu navegador…', ready_r: 'R listo', r_fail: 'R no pudo iniciarse en este navegador: ',
 sheet: 'Hoja', header_row: 'Fila de cabecera', layout: 'Disposición', long: 'Una columna de grupos + una de valores', wide: 'Una columna por grupo',
 col_group: 'Columna de grupos', col_value: 'Columna de valores', col_f2: 'Segundo factor (opcional)', none: '— ninguno —', cols_wide: 'Columnas de grupos',
 alpha: 'Nivel de significación', test: 'Test', t_auto: 'Automático (recomendado)', t_anova: 'ANOVA', t_welch: 'Welch', t_kruskal: 'Kruskal–Wallis',
 ylab: 'Etiqueta del eje Y', run: 'Ejecutar análisis', running: 'Ejecutando…', preview: 'Vista previa', rows: 'filas',
 dropped_h: 'Valores ignorados', dropped_t: 'Estas celdas no eran números o no tenían grupo y se han dejado fuera:', row: 'fila',
 err_load: 'No se pudo leer el archivo: ', err_cols: 'Elige primero las columnas.', err_same: 'El segundo factor debe ser una columna distinta de la de grupos.', err_run: 'El análisis falló: ',
 n_groups: 'grupos', n_obs: 'observaciones',
 pass: 'Cumple', fail: 'No se cumple', na: 'n/d', p: 'p',
 chosen: 'Test usado', posthoc: 'Post-hoc', letters_note: 'Los grupos que comparten letra no difieren significativamente.',
 t_desc: 'Estadística descriptiva', g: 'Grupo', n: 'n', mean: 'Media', sd: 'DE', sem: 'EEM', ci: 'IC 95%', median: 'Mediana',
 t_pairs: 'Comparaciones por pares', a: 'A', b: 'B', diff: 'Diferencia', padj: 'p ajustado',
 t_anova2: 'ANOVA de dos factores', term: 'Término', df: 'gl', ss: 'Suma cuad.', ms: 'Cuad. medio', F: 'F',
 notes_h: 'Notas', dl_svg: 'SVG', dl_png: 'PNG', dl_r: 'whiskers.R', dl_rmd: 'R Markdown', dl_csv: 'Tablas (CSV)', copy: 'Copiar', copied: 'Copiado',
 methods_h: 'Texto de métodos', rcode_h: 'El mismo análisis en R',
 guide_h: 'Cómo se usa', guide_1: 'Carga tu hoja. Whiskers detecta la fila de cabecera y las columnas numéricas; revísalas.', guide_2: 'Elige si los grupos están en una columna (largo) o una columna por grupo (ancho).', guide_3: 'Lee las cuatro comprobaciones y luego las letras de la gráfica.', guide_4: 'Descarga la figura, el párrafo de métodos y el código R o R Markdown para reproducirlo todo.',
 about_h: 'Acerca de', about_p: 'Whiskers está pensado para las comparaciones del día a día en el laboratorio. R 4.6 corre en tu navegador con WebR, así que no se sube nada. Usa solo R base. Verifica por tu cuenta los resultados importantes.',
 foot: 'Whiskers · código abierto', lang: 'EN',
 example_name: 'Datos de ejemplo', example_note: 'Ejemplo sintético: longitud de raíz (mm) de tres genotipos.', example_g: 'Genotipo', example_y: 'Longitud de raíz (mm)', x_two: 'Grupo × factor', title: 'Whiskers — compara tus grupos', desc: 'Diagramas de cajas con todos los puntos, comprobación de supuestos, el test adecuado y letras de significación. R corre en tu navegador.', y_default: 'Valor', explain_h: 'Qué significa tu resultado', warn_id: 'parece el número de réplica (1, 2, 3…), no una medida. Elige la columna que mediste de verdad.', residuals: 'Residuos', csv_group: 'grupo', csv_letter: 'letra', xlsx_hint: 'xlsx, csv, tsv'
}};

// Strings produced by the R core are English; the page translates them here.
const NAMES = {
  'Mann-Whitney U (Wilcoxon rank-sum)': 'U de Mann-Whitney (suma de rangos de Wilcoxon)',
  'Welch two-sample t-test': 't de Welch para dos muestras',
  'One-way ANOVA': 'ANOVA de un factor',
  'Welch one-way ANOVA': 'ANOVA de Welch de un factor',
  'Kruskal-Wallis rank-sum test': 'Kruskal-Wallis (suma de rangos)',
  'none (two groups)': 'ninguno (dos grupos)',
  'Tukey HSD (Tukey-Kramer if unbalanced)': 'HSD de Tukey (Tukey-Kramer si no está balanceado)',
  'Games-Howell': 'Games-Howell',
  'Dunn test, Holm-adjusted': 'Test de Dunn, ajuste de Holm',
  'Some groups have fewer than 5 observations: assumption checks have little power, read them with care.': 'Algunos grupos tienen menos de 5 observaciones: las comprobaciones de supuestos tienen poca potencia; interprétalas con cautela.',
  'Kruskal-Wallis compares rank distributions, not means; it assumes similar shapes across groups.': 'Kruskal-Wallis compara distribuciones de rangos, no medias; supone formas similares entre grupos.',
  'Unbalanced design: sums of squares are sequential (type I), so the order of the factors can change the result.': 'Diseño no balanceado: las sumas de cuadrados son secuenciales (tipo I), así que el orden de los factores puede cambiar el resultado.',
  'The interaction is significant: read the effect of each factor within the other, not on its own.': 'La interacción es significativa: interpreta el efecto de cada factor dentro del otro, no por separado.',
  'At least two groups are needed.': 'Se necesitan al menos dos grupos.',
  'Each factor needs at least two levels.': 'Cada factor necesita al menos dos niveles.',
  'Some combinations of the two factors have no data, so the interaction cannot be estimated.': 'Algunas combinaciones de los dos factores no tienen datos, así que no se puede estimar la interacción.',
  'Every combination of the two factors needs at least 2 observations.': 'Cada combinación de los dos factores necesita al menos 2 observaciones.',
  'Residuals': 'Residuos'
};
export function trR(str, lang) {
  if (lang !== 'es' || str == null) return str;
  const s = String(str);
  if (NAMES[s]) return NAMES[s];
  let m;
  if ((m = s.match(/^(\d+) value\(s\) in '.*' are not numbers and were left out\.$/))) return `${m[1]} valor(es) no son números y se dejaron fuera.`;
  if ((m = s.match(/^Every group needs at least 2 observations \(too few in: (.*)\)\.$/))) return `Cada grupo necesita al menos 2 observaciones (muy pocas en: ${m[1]}).`;
  return s;
}
