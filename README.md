# Whiskers

<img src="brand/logo.svg" width="72" align="left" alt="Whiskers logo"> Statistics for plant research, powered by R in your browser.

Load your Excel or CSV data (or paste cells), say what you want to check, and get the assumption checks, the right test, post-hoc significance letters and interactive figures that show **every data point**. R 4.6 runs inside the page (WebR): your data never leaves your computer. Everything comes with the R code and an R Markdown file that reproduce the analysis. English and Spanish.

## What it does
- **Guided input:** Excel (several sheets, title rows), CSV/TSV (any separator, decimal comma, Excel-ES encodings) or pasted cells. Goal cards (compare groups, two factors, each group in its own column), live warnings when a column choice makes no sense (replicate numbers as values, text as values, same column twice…).
- **Four checks before any test:** normality (Shapiro–Wilk on residuals), equal variances (Brown–Forsythe), sample size, and the test that follows.
- **Tests:** Welch t or Mann–Whitney for two groups; one-way ANOVA + Tukey, Welch ANOVA + Games–Howell, or Kruskal–Wallis + Dunn (Holm) for three or more; two-way ANOVA (type III) with letters over the cells.
- **Plain-language explanation** of your result, with effect sizes (η², rank ε²).
- **Nine interactive charts** (box, violin, bars, intervals, density, ECDF, Q–Q, p-value heatmap, interaction) with tooltips, an editor (title, labels, colours, palette, sizes, Y range, group order/rename/hide), full screen with zoom, and named downloads (SVG, PNG at 1–4×, CSV, `whiskers.R`, R Markdown).

## Run it

```
npm install
npm run build        # copies R/*.R into docs/r and builds whiskers.R
python3 -m http.server 8000 -d docs   # then open http://localhost:8000
```

Publish with GitHub Pages: Settings → Pages → branch `main`, folder `/docs`.

## Tests

- `npm test` — import module, i18n completeness and 31 R tests in WebR (statistics against base R, published examples, statsmodels reference values for type III, FWER simulations).
- `npm run test:e2e` — 90 browser tests in Chromium (`pip install playwright`): imports, two-way ANOVA, every chart, tooltips, warnings, editor, full screen, download dialog, layout at nine widths, EN/ES.
- `python3 tests/audit/stats_audit.py` — cross-checks every test, post-hoc and assumption check against scipy / statsmodels / scikit-posthocs on random data (480 comparisons).
- `python3 tests/audit/ui_audit.py` — every dataset type × test × chart × language: valid SVG, no NaN/undefined, no English left in Spanish, no overflow; saves the generated R code, and `node tests/audit/repro.mjs` runs it in WebR to confirm it reproduces the web results.
- `python3 tests/audit/editor_audit.py` — every editor option on every chart, downloads, tooltips and mobile layout.
- `python3 tests/cross_browser.py firefox|webkit` — smoke tests in Firefox and WebKit.

## Known limits
Safari itself is untested (WebKitGTK only). ggplot2/emmeans are not loaded (base R only). Dunnett vs control and paired designs are not implemented yet.

## Licence

[PolyForm Noncommercial 1.0.0](LICENSE): free to use, copy and modify for any non-commercial purpose (research, teaching, study, personal projects; non-profit and public research institutions included). Commercial use needs the author's permission: open an issue or contact Samuel Ubiedo Cerqueira through his GitHub profile.

## Browsers

Tested in Chromium, Firefox 161 and WebKit (the engine of Safari; WebKitGTK 2.52). `python3 tests/cross_browser.py firefox|webkit` repeats the smoke test (needs `pip install selenium`, geckodriver / WebKitWebDriver).
