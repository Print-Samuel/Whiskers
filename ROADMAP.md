# Whiskers — roadmap

✅ = shipped in v1.0.0. Safari/iOS on real devices and a Zenodo DOI still need doing by hand.

Effort: S = hours, M = a day or two, L = several days. Impact is for a plant-biology lab.

## Statistics
| Idea | Effort | Impact |
|---|---|---|
| Dunnett test: every genotype/treatment against one control (Col-0, WT, mock) ✅ done in v1.0 | S | high |
| Paired and repeated measures: paired t, Wilcoxon signed-rank, Friedman ✅ done in v1.0 | M | high |
| Categorical data: Fisher / chi-square for germination, phenotype counts, proportions ✅ done in v1.0 | M | high |
| Dose-response and regression: linear, correlation, 4-parameter logistic (EC50) | L | high | ✅ done |
| qPCR module: ΔΔCt, reference genes, fold change with statistics | L | high at IBMCP | ✅ done |
| Batch mode: analyse every numeric column at once, with multiple-testing correction ✅ done in v1.0 | M | high |
| Transformations (log, sqrt, rank) with the assumptions re-checked automatically ✅ done in v1.0 | S | medium |
| Outlier flags (never silent): show, include or exclude with a record in the methods text ✅ done in v1.0 | S | medium |
| Mixed models for nested designs (plants within pots, batches) | L | medium |
| Power and sample-size calculator | M | medium | ✅ done |

## Figures
| Idea | Effort | Impact |
|---|---|---|
| Significance brackets with stars or exact p-values (alternative to letters) ✅ done in v1.0 | M | high |
| Journal presets: size in mm, DPI, fonts, colour-blind palettes; vector PDF export ✅ done in v1.0 | M | high |
| Custom colour per group, grouped/faceted plots for two factors | M | medium | ✅ done |
| Scatter + regression line, growth curves over time | M | medium | ✅ done |
| Kaplan–Meier curves (germination time, survival) | M | low–medium | ✅ done |

## Workflow
| Idea | Effort | Impact |
|---|---|---|
| Save / reopen a session (.json) and shareable link ✅ done in v1.0 | M | high |
| Full report export (HTML / Word / PDF): figure, tables, methods, interpretation ✅ done in v1.0 | M | high |
| Works offline after the first visit (PWA, WebR cached) ✅ shell only: running R offline is not guaranteed | S | medium |
| Example gallery with real plant datasets ✅ done in v1.0 | S | medium |
| Undo / redo in the chart editor, keyboard shortcuts | S | low | ✅ done |
| Catalan / Valencian (and other languages) ✅ done in v1.0 | S | medium |

## Quality and release
| Idea | Effort | Impact |
|---|---|---|
| GitHub Actions running all test suites on every push ✅ done in v1.0 | S | high |
| Safari and iOS tested on real devices | S | high |
| "Methods and references" page: each test, its formula, citations ✅ done in v1.0 | S | high for trust |
| CITATION.cff and a Zenodo DOI so it can be cited in papers ✅ done in v1.0 | S | medium |
| Tag v1.0.0 with release notes ✅ done in v1.0 | S | — |
