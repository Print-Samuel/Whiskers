# Entry points used by the page. Each returns one JSON string.
wh_svg_open <- function(w, h) { f <- tempfile(fileext = ".svg"); svg(f, width = w, height = h); f }
wh_svg_read <- function(f) paste(readLines(f, warn = FALSE), collapse = "\n")

# Independent groups (one factor) or two factors. control = name of a control group for "each group vs control" comparisons.
wh_run <- function(g, v, f = NULL, alpha = 0.05, test = "auto", ylab = "Value", xlab = "Group", keep_order = FALSE, group_order = NULL, control = NULL) {
  two <- !is.null(f) && length(f) > 0
  d <- data.frame(g = g, v = v, stringsAsFactors = FALSE)
  if (two) d$f <- f
  k <- length(unique(g)); w <- min(14, max(5, 0.9 * k + 1.8))
  if (length(control) == 0 || is.na(control) || !nzchar(control) || two) control <- NULL
  if (two) {
    r <- anova_two_way(d, "v", "g", "f", alpha)
    file <- wh_svg_open(max(w, 0.9 * length(r$cells$order) + 1.8), 4.6); on.exit(try(dev.off(), silent = TRUE))
    draw_groups(r$data, "y", "g", r$cells, ylab = ylab, xlab = xlab)
    out <- list(kind = "two", anova = r$table, balanced = r$balanced, cells = r$cells, notes = r$notes)
  } else {
    r <- compare_groups(d, "v", "g", alpha, test, control = control)
    file <- wh_svg_open(w, 4.4); on.exit(try(dev.off(), silent = TRUE))
    draw_groups(d, "v", "g", r, ylab = ylab, xlab = xlab, order = if (keep_order && length(group_order)) intersect(group_order, r$order) else NULL)
    out <- list(kind = "one", res = r, notes = r$notes)
  }
  dev.off(); on.exit()
  out$svg <- wh_svg_read(file); out$r_version <- R.version.string
  wh_json(out)
}

# Same subjects measured under every condition. id identifies the subject.
wh_run_paired <- function(g, v, id, alpha = 0.05, test = "auto", ylab = "Value", xlab = "Condition") {
  d <- data.frame(g = g, y = v, id = id, stringsAsFactors = FALSE)
  r <- compare_paired(d, "y", "g", "id", alpha, test)
  file <- wh_svg_open(min(14, max(5, 0.9 * length(r$order) + 1.8)), 4.4); on.exit(try(dev.off(), silent = TRUE))
  draw_groups(r$long, "y", "g", r, ylab = ylab, xlab = xlab, order = r$order, id = "id")
  dev.off(); on.exit()
  out <- list(kind = "paired", res = r, notes = r$notes, svg = wh_svg_read(file), r_version = R.version.string)
  wh_json(out)
}

# Counts of outcome categories per group (weight = optional count column).
wh_run_cat <- function(g, o, w = NULL, alpha = 0.05, xlab = "Group") {
  r <- compare_categorical(g, o, if (length(w)) w else NULL, alpha)
  file <- wh_svg_open(min(14, max(5, 0.9 * length(r$groups) + 3)), 4.4); on.exit(try(dev.off(), silent = TRUE))
  draw_cat(r, xlab = xlab)
  dev.off(); on.exit()
  out <- list(kind = "cat", res = r, notes = r$notes, svg = wh_svg_read(file), r_version = R.version.string)
  wh_json(out)
}

# One test per numeric column (same groups). v = all columns' values concatenated, n = rows per column.
wh_run_batch <- function(g, v, n, cols, alpha = 0.05, test = "auto") {
  M <- matrix(v, nrow = n); d <- data.frame(g = g, stringsAsFactors = FALSE)
  for (i in seq_along(cols)) d[[cols[i]]] <- M[, i]
  res <- batch_compare(d, "g", cols, alpha, test)
  wh_json(list(kind = "batch", table = res, r_version = R.version.string))
}

# ---- Relationships, curves, qPCR, survival, power (cores live in tools.R) ----
wh_regress <- function(x, y, g = NULL, alpha = 0.05, deg = 1) { out <- wh_regress_core(x, y, g, alpha, deg); out$r_version <- R.version.string; wh_json(out) }
wh_dose <- function(x, y, g = NULL, alpha = 0.05, fixTop = NA, fixBot = NA, ref = NULL) { out <- wh_dose_core(x, y, g, alpha, fixTop, fixBot, ref); out$r_version <- R.version.string; wh_json(out) }
wh_qpcr <- function(sample, group, gene, ct, refs, control, eff = NULL, alpha = 0.05, cutoff = NA, test = "auto") {
  out <- wh_qpcr_core(sample, group, gene, ct, refs, control, eff, alpha, cutoff, test); out$r_version <- R.version.string; wh_json(out)
}
wh_survival <- function(time, event, g = NULL, alpha = 0.05, ref = NULL) { out <- wh_survival_core(time, event, g, alpha, ref); out$r_version <- R.version.string; wh_json(out) }
wh_power <- function(kind, n = NA, power = NA, effect = NA, alpha = 0.05, k = 2, sides = 2, p1 = NA, p2 = NA) { out <- wh_power_core(kind, n, power, effect, alpha, k, sides, p1, p2); out$r_version <- R.version.string; wh_json(out) }
