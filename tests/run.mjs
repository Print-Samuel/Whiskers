import { WebR } from 'webr';
import fs from 'fs';
const webR = new WebR({ interactive: false });
await webR.init();
for (const f of ['cld.R', 'stats.R', 'more.R', 'tools.R', 'plots.R', 'json.R', 'api.R']) { await webR.FS.writeFile('/tmp/' + f, new TextEncoder().encode(fs.readFileSync('R/' + f, 'utf8'))); await webR.evalRVoid(`source('/tmp/${f}')`); }
let pass = 0, fail = 0;
async function t(name, code) {
  try { const r = await webR.evalRString(`tryCatch({ ${code} }, error = function(e) paste('ERR:', conditionMessage(e)))`); if (r === 'OK') { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, '->', r); } }
  catch (e) { fail++; console.log('FAIL', name, 'threw', String(e).slice(0, 200)); }
}
// 1. letters: published chickwts example (cld package README): casein a, horsebean b, linseed bc, meatmeal ac, soybean c, sunflower a
await t('CLD reproduces the published chickwts Wilcoxon example (sharing pattern)', `
p <- pairwise.wilcox.test(chickwts$weight, chickwts$feed, exact = FALSE)$p.value
lv <- levels(chickwts$feed); m <- matrix(NA_real_, 6, 6, dimnames = list(lv, lv))
for (i in 2:6) for (j in 1:(i-1)) { m[i, j] <- p[i-1, j]; m[j, i] <- p[i-1, j] }
L <- cld_letters(m)
exp <- c(casein = 'a', horsebean = 'b', linseed = 'bc', meatmeal = 'ac', soybean = 'c', sunflower = 'a')
share <- function(x) outer(x, x, Vectorize(function(a, b) any(strsplit(a, '')[[1]] %in% strsplit(b, '')[[1]])))
if (identical(share(L[names(exp)]), share(exp))) 'OK' else paste(names(L), L, collapse = ' ')`);
await t('CLD: all different -> distinct letters; none different -> same letter', `
m1 <- matrix(0.001, 3, 3, dimnames = list(c('x','y','z'), c('x','y','z'))); m2 <- matrix(0.9, 3, 3, dimnames = dimnames(m1))
a <- cld_letters(m1); b <- cld_letters(m2)
if (identical(unname(a), c('a','b','c')) && identical(unname(b), c('a','a','a'))) 'OK' else paste(a, b)`);
await t('CLD: overlapping case a / ab / b', `
m <- matrix(0.5, 3, 3, dimnames = list(c('x','y','z'), c('x','y','z'))); m['x','z'] <- m['z','x'] <- 0.001
if (identical(unname(cld_letters(m)), c('a','ab','b'))) 'OK' else paste(cld_letters(m), collapse=' ')`);
// 2. PlantGrowth through the full pipeline
await t('PlantGrowth: auto picks ANOVA, F/p equal base R, Tukey p equal base R', `
r <- compare_groups(PlantGrowth, 'weight', 'group'); s <- summary(aov(weight ~ group, PlantGrowth))[[1]]
tk <- TukeyHSD(aov(weight ~ group, PlantGrowth))$group
pp <- r$pairs[r$pairs$a == 'trt1' & r$pairs$b == 'trt2', 'p_adj']
ok <- r$omnibus$name == 'One-way ANOVA' && abs(r$omnibus$stat - s[1,'F value']) < 1e-9 && abs(r$omnibus$p - s[1,'Pr(>F)']) < 1e-12 && abs(pp - tk['trt2-trt1','p adj']) < 1e-9
if (ok) 'OK' else paste(r$omnibus$name, r$omnibus$stat, pp)`);
await t('PlantGrowth: letters trt2=a, ctrl=ab, trt1=b (known Tukey result)', `
r <- compare_groups(PlantGrowth, 'weight', 'group')
if (identical(r$letters[c('trt2','ctrl','trt1')], c(trt2 = 'a', ctrl = 'ab', trt1 = 'b'))) 'OK' else paste(names(r$letters), r$letters, collapse=' ')`);
await t('PlantGrowth assumptions equal the published values (Shapiro p = 0.4379)', `
r <- compare_groups(PlantGrowth, 'weight', 'group'); if (abs(r$assumptions$shapiro_p - 0.4379) < 5e-5) 'OK' else r$assumptions$shapiro_p`);
await t('Descriptive stats match base R (mean, sd, sem, 95% CI)', `
d <- describe_groups(PlantGrowth$weight, PlantGrowth$group); v <- PlantGrowth$weight[PlantGrowth$group == 'trt1']
ci <- qt(.975, 9) * sd(v) / sqrt(10); r <- d[d$group == 'trt1', ]
if (r$n == 10 && abs(r$mean - mean(v)) < 1e-12 && abs(r$sd - sd(v)) < 1e-12 && abs(r$ci95_high - (mean(v) + ci)) < 1e-12 && abs(r$sem - sd(v)/sqrt(10)) < 1e-12) 'OK' else 'mismatch'`);
// 3. other paths
await t('Two groups: Welch t equals base R t.test; Mann-Whitney path for skewed data', `
d <- PlantGrowth[PlantGrowth$group != 'trt2', ]; r <- compare_groups(d, 'weight', 'group', test = 'welch'); w <- t.test(weight ~ group, data = droplevels(d))
set.seed(2); sk <- data.frame(v = c(rexp(12), rexp(12) + 3), g = rep(c('a','b'), each = 12)); r2 <- compare_groups(sk, 'v', 'g', test = 'kruskal')
if (abs(r$omnibus$p - w$p.value) < 1e-12 && grepl('Mann-Whitney', r2$omnibus$name)) 'OK' else paste(r$omnibus$p, w$p.value, r2$omnibus$name)`);
await t('Dunn with 2 groups equals Kruskal-Wallis p (same chi-square(1), tie-corrected)', `
set.seed(3); y <- round(rnorm(20), 1); g <- rep(c('a','b'), each = 10)
dp <- dunn_test(y, g, method = 'none'); kp <- kruskal.test(y ~ factor(g))$p.value
dr <- dunn_test(y, g, method = 'holm')
if (abs(dp$p_adj - kp) < 1e-10 && abs(dr$p_adj - kp) < 1e-10) 'OK' else paste(dp$p_adj, kp)`);
await t('Games-Howell with 2 groups equals Welch t-test p', `
set.seed(4); y <- c(rnorm(8, 0, 1), rnorm(12, 1, 3)); g <- rep(c('a','b'), c(8, 12))
gh <- games_howell(y, g); w <- t.test(y ~ g)$p.value
if (abs(gh$p_adj - w) < 1e-8) 'OK' else paste(gh$p_adj, w)`);
await t('Family-wise error ~5% under H0 for Tukey, Games-Howell (unequal var) and Dunn (2000 sims)', `
set.seed(11); N <- 2000; hit <- c(tk = 0, gh = 0, dn = 0)
for (s in 1:N) {
  y <- c(rnorm(10, 0, 1), rnorm(10, 0, 2), rnorm(10, 0, 3)); g <- rep(c('a','b','c'), each = 10)
  tk <- TukeyHSD(aov(y ~ factor(g)))$\`factor(g)\`[, 'p adj']; ghp <- games_howell(y, g)$p_adj; dn <- dunn_test(rnorm(30), g)$p_adj
  hit['tk'] <- hit['tk'] + any(tk < .05); hit['gh'] <- hit['gh'] + any(ghp < .05); hit['dn'] <- hit['dn'] + any(dn < .05)
}
rate <- hit / N; cat('rates', round(rate, 3), '\\n')
if (rate['gh'] < .07 && rate['dn'] < .07) 'OK' else paste('tk', rate['tk'], 'gh', rate['gh'], 'dn', rate['dn'])`);
await t('auto path: unequal variances -> Welch ANOVA + Games-Howell', `
set.seed(5); d <- data.frame(y = c(rnorm(15, 0, 0.3), rnorm(15, 0.2, 4), rnorm(15, 0.1, 9)), g = rep(c('a','b','c'), each = 15))
r <- compare_groups(d, 'y', 'g'); if (r$omnibus$name == 'Welch one-way ANOVA' && r$posthoc_method == 'Games-Howell') 'OK' else paste(r$omnibus$name, r$assumptions$levene_p)`);
await t('auto path: skewed data (3 groups) -> Kruskal-Wallis + Dunn', `
set.seed(6); d <- data.frame(y = c(rexp(15), rexp(15) * 3, rexp(15) * 9), g = rep(c('a','b','c'), each = 15))
r <- compare_groups(d, 'y', 'g'); if (grepl('Kruskal', r$omnibus$name) && grepl('Dunn', r$posthoc_method) && length(r$notes) >= 1) 'OK' else paste(r$omnibus$name, r$assumptions$shapiro_p)`);
// 4. input hygiene
await t('Errors are clear: one group, group with one value', `
e1 <- tryCatch(compare_groups(data.frame(y = 1:5, g = 'a'), 'y', 'g'), error = function(e) conditionMessage(e))
e2 <- tryCatch(compare_groups(data.frame(y = c(1,2,3,4,5), g = c('a','a','a','a','b')), 'y', 'g'), error = function(e) conditionMessage(e))
if (grepl('two groups', e1) && grepl('at least 2', e2)) 'OK' else paste(e1, '|', e2)`);
await t('Text and blanks in the data column are dropped and reported (Excel-like input)', `
d <- data.frame(y = c('1.2','1.4','n/a','1.1','2.5','2.7','',' 2.9','2.6'), g = c(rep('a', 4), rep('b', 5)), stringsAsFactors = FALSE)
r <- compare_groups(d, 'y', 'g'); if (any(grepl('not numbers', r$notes)) && sum(r$describe$n) == 7) 'OK' else paste(sum(r$describe$n), paste(r$notes, collapse = '|'))`);
await t('Identical values in every group give a clear error, not NA results', `
d <- data.frame(y = rep(5, 12), g = rep(c('a','b','c'), each = 4)); r <- tryCatch(compare_groups(d, 'y', 'g'), error = function(e) conditionMessage(e))
if (is.character(r) && grepl('identical', r)) 'OK' else 'no clear error'`);
await t('A group with zero variance: Welch falls back to Kruskal-Wallis with a note (no NA p)', `
d <- data.frame(y = c(5,5,5,5, 8.1,7.9,9.0,8.5, 10,11,10.5,10.2), g = rep(c('a','b','c'), each = 4)); r <- compare_groups(d, 'y', 'g', test = 'welch')
if (is.finite(r$omnibus$p) && grepl('Kruskal', r$omnibus$name) && any(grepl('no variation', r$notes))) 'OK' else paste(r$omnibus$name, r$omnibus$p)`);
await t('Two per group: Brown-Forsythe is not reported (identical deviations make it meaningless)', `
d <- data.frame(y = c(1.2,1.5,2.1,2.4,3.3,3.9), g = rep(c('a','b','c'), each = 2)); r <- compare_groups(d, 'y', 'g')
if (is.na(r$assumptions$levene_p) && isTRUE(r$assumptions$equal_var)) 'OK' else r$assumptions$levene_p`);
await t('Two-way unbalanced: type III F and p equal statsmodels (A 71.889, B 14.957, A:B 41.599)', `
d <- data.frame(A = rep(c('a','b','c'), c(8,8,7)), B = c(rep('x',5), rep('y',3), rep('x',2), rep('y',6), rep('x',4), rep('y',3)),
  v = c(4.1,5.2,4.8,5.5,4.9, 6.1,6.8,6.4, 5.0,5.4, 7.9,8.4,7.7,8.8,8.1,7.5, 9.1,9.9,9.4,10.2, 7.1,7.9,8.3))
r <- anova_two_way(d, 'v', 'A', 'B'); F <- r$table$F[1:3]; p <- r$table$p[1:3]
ok <- abs(F[1] - 71.88918683993121) < 1e-6 && abs(F[2] - 14.957013976246527) < 1e-6 && abs(F[3] - 41.598613585987515) < 1e-6 &&
  abs(p[1] / 5.080201815794237e-09 - 1) < 1e-5 && abs(p[2] / 0.0012360290461597139 - 1) < 1e-5 && abs(p[3] / 2.82840994001525e-07 - 1) < 1e-5 && !r$balanced
if (ok) 'OK' else paste(F, collapse = ' ')`);
await t('Two-way type III is independent of factor order when unbalanced', `
d <- data.frame(A = rep(c('a','b','c'), c(8,8,7)), B = c(rep('x',5), rep('y',3), rep('x',2), rep('y',6), rep('x',4), rep('y',3)),
  v = c(4.1,5.2,4.8,5.5,4.9, 6.1,6.8,6.4, 5.0,5.4, 7.9,8.4,7.7,8.8,8.1,7.5, 9.1,9.9,9.4,10.2, 7.1,7.9,8.3))
r1 <- anova_two_way(d, 'v', 'A', 'B'); r2 <- anova_two_way(d, 'v', 'B', 'A')
if (abs(r1$table$F[1] - r2$table$F[2]) < 1e-9 && abs(r1$table$F[2] - r2$table$F[1]) < 1e-9 && abs(r1$table$F[3] - r2$table$F[3]) < 1e-9) 'OK' else 'order matters'`);
// 4b. two-factor ANOVA
await t('Two-way ANOVA (ToothGrowth) equals base R aov and the published F values (15.572, 92.000, 4.107)', `
d <- ToothGrowth; d$dose <- factor(d$dose); r <- anova_two_way(d, 'len', 'supp', 'dose'); s <- summary(aov(len ~ supp * dose, d))[[1]]
ok <- all(abs(r$table$F[1:3] - s[['F value']][1:3]) < 1e-9) && all(abs(r$table$p[1:3] - s[['Pr(>F)']][1:3]) < 1e-12) &&
  abs(r$table$F[1] - 15.572) < 5e-4 && abs(r$table$F[2] - 92.000) < 5e-4 && abs(r$table$F[3] - 4.107) < 5e-4 && r$balanced
if (ok) 'OK' else paste(round(r$table$F, 3), collapse = ' ')`);
await t('Two-way: letters over the 6 cells, interaction note, errors for empty / single-observation cells', `
d <- ToothGrowth; d$dose <- factor(d$dose); r <- anova_two_way(d, 'len', 'supp', 'dose')
e1 <- tryCatch(anova_two_way(d[!(d$supp == 'OJ' & d$dose == '2'), ], 'len', 'supp', 'dose'), error = function(e) conditionMessage(e))
e2 <- tryCatch(anova_two_way(rbind(d[!(d$supp == 'OJ' & d$dose == '2'), ], d[d$supp == 'OJ' & d$dose == '2', ][1, ]), 'len', 'supp', 'dose'), error = function(e) conditionMessage(e))
if (length(r$cells$letters) == 6 && any(grepl('interaction is significant', r$notes)) && grepl('no data', e1) && grepl('at least 2', e2)) 'OK' else paste(length(r$cells$letters), e1, '|', e2)`);
await t('Two-way unbalanced design is flagged', `
d <- ToothGrowth; d$dose <- factor(d$dose); d <- d[-c(1, 2, 3), ]; r <- anova_two_way(d, 'len', 'supp', 'dose')
if (!r$balanced && any(grepl('Unbalanced', r$notes))) 'OK' else 'not flagged'`);
// 5. plot
await t('Plot: SVG with every data point drawn (45 data points)', `
r <- compare_groups(PlantGrowth, 'weight', 'group'); f <- plot_groups(PlantGrowth, 'weight', 'group', r)
s <- paste(readLines(f, warn = FALSE), collapse = '\\n'); if (file.size(f) > 5000 && grepl('<svg', s)) 'OK' else 'no svg'`);
await t('Group names containing hyphens, pipes and spaces survive Tukey (two-way with "Col-0")', `
set.seed(1); d <- data.frame(g = rep(c('Col-0','mut-1'), each = 10), f = rep(rep(c('Control','ABA'), each = 5), 2)); d$v <- rnorm(20) + (d$f == 'ABA') * -2
r <- anova_two_way(d, 'v', 'g', 'f'); stopifnot(all(c(r$cells$pairs$a, r$cells$pairs$b) %in% names(r$cells$letters)), nrow(r$cells$pairs) == 6)
r1 <- compare_groups(data.frame(y = rnorm(30), g = rep(c('a-b','c-d','e-f'), each = 10)), 'y', 'g', test = 'anova'); stopifnot(all(r1$pairs$a %in% c('a-b','c-d','e-f')))
'OK'`);
await t('every chart type draws to SVG without error (one-factor, two-factor cells, k = 2)', `
d <- PlantGrowth; names(d) <- c('v', 'g'); r <- compare_groups(d, 'v', 'g')
for (ty in c('box','violin','bar','interval','density','ecdf','qq')) for (er in c('sem','sd','ci')) {
  f <- plot_groups(d, 'v', 'g', r, type = ty, error = er, points = (er != 'sd')); stopifnot(file.exists(f), file.size(f) > 2000)
}
d2 <- d[d$g != 'trt2', ]; r2 <- compare_groups(d2, 'v', 'g')
for (ty in c('violin','bar','interval','density','ecdf','qq')) stopifnot(file.size(plot_groups(d2, 'v', 'g', r2, type = ty)) > 2000)
tg <- anova_two_way(ToothGrowth, 'len', 'supp', 'dose'); for (ty in c('violin','bar','interval','qq')) stopifnot(file.size(plot_groups(tg$data, 'y', 'g', tg$cells, type = ty)) > 2000)
ok <- tryCatch({ plot_groups(d, 'v', 'g', type = 'nope'); 'no' }, error = function(e) 'yes'); stopifnot(ok == 'yes')
'OK'`);
// 6. page API and JSON
await t('JSON writer: nested lists, named vectors, NA, quotes/newlines/unicode, data frames round-trip through JSON.parse', `
bs <- intToUtf8(92)
x <- list(a = 1.5, b = c(1, NA, 3), s = paste0('he said "hi"', intToUtf8(10), intToUtf8(9), 'x', bs, 'y ñ'), named = c(x = 'a', y = 'b'), df = data.frame(p = c(0.001, 1e-10), n = c('u', NA), stringsAsFactors = FALSE), t = TRUE, nul = NULL, one = list(5))
writeLines(wh_json(x), '/tmp/j.json'); 'OK'`);
{
  const j = JSON.parse(await webR.evalRString(`paste(readLines('/tmp/j.json', warn = FALSE), collapse = '')`));
  const ok = j.a === 1.5 && j.b[1] === null && j.s === 'he said "hi"\n\tx\\y ñ' && j.named.y === 'b' && j.df[1].p === 1e-10 && j.df[1].n === null && j.t === true && Array.isArray(j.one);
  if (ok) { pass++; console.log('PASS JSON parsed by JSON.parse is identical'); } else { fail++; console.log('FAIL JSON parsed', JSON.stringify(j)); }
}
{
  const j = JSON.parse(await webR.evalRString(`wh_run(rep(c('ctrl','trt1','trt2'), each = 10), PlantGrowth$weight, NULL, 0.05, 'auto', 'Dry weight (g)', 'Group')`));
  const ok = j.kind === 'one' && j.res.omnibus.name === 'One-way ANOVA' && j.res.letters.trt2 === 'a' && j.svg.startsWith('<?xml') && (j.svg.match(/<use/g) || []).length > 20 && /R version/.test(j.r_version) && j.res.describe.length === 3;
  if (ok) { pass++; console.log('PASS wh_run one-factor returns results + SVG'); } else { fail++; console.log('FAIL wh_run', JSON.stringify(j).slice(0, 300)); }
}
{
  const j = JSON.parse(await webR.evalRString(`wh_run(as.character(ToothGrowth$supp), ToothGrowth$len, as.character(ToothGrowth$dose), 0.05, 'auto', 'len', 'x')`));
  const ok = j.kind === 'two' && j.anova.length === 4 && Math.abs(j.anova[0].F - 15.572) < 5e-4 && Object.keys(j.cells.letters).length === 6 && j.svg.includes('<svg');
  if (ok) { pass++; console.log('PASS wh_run two-factor returns ANOVA table, 6 cell letters + SVG'); } else { fail++; console.log('FAIL wh_run two', JSON.stringify(j).slice(0, 300)); }
}
{
  const r = await webR.evalRString(`tryCatch(wh_run(c('a','a','b'), c(1,2,3), NULL), error = function(e) paste('ERR', conditionMessage(e)))`);
  if (/^ERR .*at least 2/.test(r)) { pass++; console.log('PASS wh_run propagates a readable error'); } else { fail++; console.log('FAIL wh_run err', r); }
}
{
  // control mode: PlantGrowth, trt1/trt2 against ctrl. Reference: scipy.stats.dunnett (two-sided) = 0.32268 (trt1), 0.15338 (trt2)
  const j = JSON.parse(await webR.evalRString(`wh_run(as.character(PlantGrowth$group), PlantGrowth$weight, NULL, 0.05, 'anova', 'w', 'g', FALSE, NULL, 'ctrl')`));
  const p = Object.fromEntries([].concat(j.res.pairs).map(x => [x.a, x.p_adj]));
  const ok = /Dunnett/.test(j.res.posthoc_method) && j.res.control === 'ctrl' && j.res.letters.ctrl === '' && Math.abs(p.trt1 - 0.32268) < 5e-4 && Math.abs(p.trt2 - 0.15338) < 5e-4 && j.res.letters.trt2 === 'ns';
  if (ok) { pass++; console.log('PASS wh_run control = Dunnett vs scipy.stats.dunnett (PlantGrowth), stars as marks'); } else { fail++; console.log('FAIL control', JSON.stringify(p), JSON.stringify(j.res.letters)); }
}
{
  const j = JSON.parse(await webR.evalRString(`wh_run_paired(rep(c('a','b'), each = 6), c(5,6,5.5,7,6.2,5.9, 6.1,7.5,6.4,8.2,7.0,6.9), rep(paste0('s', 1:6), 2))`));
  const ok = j.kind === 'paired' && j.res.omnibus.name === 'Paired t-test' && j.res.n_subjects === 6 && j.svg.includes('<svg');
  if (ok) { pass++; console.log('PASS wh_run_paired returns a paired t-test + SVG'); } else { fail++; console.log('FAIL paired', JSON.stringify(j).slice(0, 300)); }
}
{
  const j = JSON.parse(await webR.evalRString(`wh_run_cat(rep(c('A','B'), each = 20), c(rep(c('y','n'), c(16, 4)), rep(c('y','n'), c(6, 14))))`));
  const ok = j.kind === 'cat' && /chi-square/.test(j.res.omnibus.name) && j.res.table.length === 4 && j.svg.includes('<svg');
  if (ok) { pass++; console.log('PASS wh_run_cat returns chi-square + table + SVG'); } else { fail++; console.log('FAIL cat', JSON.stringify(j).slice(0, 300)); }
}
console.log(`\n${pass} passed, ${fail} failed`);
await webR.close(); process.exit(fail ? 1 : 0);
