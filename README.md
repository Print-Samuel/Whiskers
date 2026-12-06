# Whiskers

<img src="brand/logo.svg" width="72" align="left" alt="Whiskers logo"> Statistics for plant research, powered by R in your browser.


Load your Excel data, pick the groups, and get the right test, the post-hoc letters and a box plot that shows **every data point**. R runs inside the page (WebR): your data never leaves your computer. Every analysis comes with the R code to reproduce it in R Markdown.

**Status: early prototype.** The statistics core (base R, no dependencies) is tested; the web page and Excel import are still to be built.

## What the core does today
- Descriptives per group: n, mean, SD, SEM, 95% CI, median.
- Assumption checks: Shapiro-Wilk on residuals, Levene (Brown-Forsythe).
- Test choice: Welch t / Mann-Whitney for two groups; one-way ANOVA + Tukey, Welch ANOVA + Games-Howell, or Kruskal-Wallis + Dunn (Holm) for three or more.
- Compact letters for all pairwise comparisons.
- Box plot with all points, mean marker and letters (SVG).

## Tests
`npm install` once, then `npm test` (`node tests/run.mjs`) runs 17 checks inside WebR (R 4.6): agreement with base R, a published letter example, simulations of the error rate under no real difference, and input-error handling.

## Not yet verified
Behaviour inside a real browser, loading of extra R packages (ggplot2, emmeans) in WebR, Dunnett vs control, two-factor ANOVA, paired designs.
