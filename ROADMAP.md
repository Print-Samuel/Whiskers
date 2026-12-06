# Whiskers — ideas for V1.0 and beyond

Effort: S = hours, M = a day or two, L = several days. Impact is for a plant-biology lab.

## Statistics
| Idea | Effort | Impact |
|---|---|---|
| Dunnett test: every genotype/treatment against one control (Col-0, WT, mock) | S | high |
| Paired and repeated measures: paired t, Wilcoxon signed-rank, Friedman | M | high |
| Categorical data: Fisher / chi-square for germination, phenotype counts, proportions | M | high |
| Dose-response and regression: linear, correlation, 4-parameter logistic (EC50) | L | high |
| qPCR module: ΔΔCt, reference genes, fold change with statistics | L | high at IBMCP |
| Batch mode: analyse every numeric column at once, with multiple-testing correction | M | high |
| Transformations (log, sqrt, rank) with the assumptions re-checked automatically | S | medium |
| Outlier flags (never silent): show, include or exclude with a record in the methods text | S | medium |
| Mixed models for nested designs (plants within pots, batches) | L | medium |
| Power and sample-size calculator | M | medium |

## Figures
| Idea | Effort | Impact |
|---|---|---|
| Significance brackets with stars or exact p-values (alternative to letters) | M | high |
| Journal presets: size in mm, DPI, fonts, colour-blind palettes; vector PDF export | M | high |
| Custom colour per group, grouped/faceted plots for two factors | M | medium |
| Scatter + regression line, growth curves over time | M | medium |
| Kaplan–Meier curves (germination time, survival) | M | low–medium |

## Workflow
| Idea | Effort | Impact |
|---|---|---|
| Save / reopen a session (.json) and shareable link | M | high |
| Full report export (HTML / Word / PDF): figure, tables, methods, interpretation | M | high |
| Works offline after the first visit (PWA, WebR cached) | S | medium |
| Example gallery with real plant datasets | S | medium |
| Undo / redo in the chart editor, keyboard shortcuts | S | low |
| Catalan / Valencian (and other languages) | S | medium |

## Quality and release
| Idea | Effort | Impact |
|---|---|---|
| GitHub Actions running all test suites on every push | S | high |
| Safari and iOS tested on real devices | S | high |
| "Methods and references" page: each test, its formula, citations | S | high for trust |
| CITATION.cff and a Zenodo DOI so it can be cited in papers | S | medium |
| Tag v1.0.0 with release notes | S | — |
