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


## Run it

```
npm install
npm run build        # copies R/*.R into docs/r and builds whiskers.R
python3 -m http.server 8000 -d docs   # then open http://localhost:8000
```

Publish with GitHub Pages: Settings → Pages → branch `main`, folder `/docs`.

## Tests

- `npm test` — import module, i18n completeness + 26 R tests in WebR (statistics checked against base R, published examples and FWER simulations).
- `npm run test:e2e` — 85 browser tests in Chromium (needs `pip install playwright`): xlsx with title rows and two sheets, decimal-comma CSV, pasted cells, two-way ANOVA, every chart type, tooltips, column-choice warnings, hero layout at nine widths, downloads, EN/ES switch, errors.

## Licence

[PolyForm Noncommercial 1.0.0](LICENSE): free to use, copy and modify for any non-commercial purpose (research, teaching, study, personal projects; non-profit and public research institutions included). Commercial use needs the author's permission: open an issue or contact Samuel Ubiedo Cerqueira through his GitHub profile.

## Browsers

Tested in Chromium, Firefox 161 and WebKit (the engine of Safari; WebKitGTK 2.52). `python3 tests/cross_browser.py firefox|webkit` repeats the smoke test (needs `pip install selenium`, geckodriver / WebKitWebDriver).
