# Entry point used by the page. g, v (and f for a second factor) arrive as plain vectors. Returns one JSON string.
wh_run <- function(g, v, f = NULL, alpha = 0.05, test = "auto", ylab = "Value", xlab = "Group", keep_order = FALSE, group_order = NULL) {
  two <- !is.null(f) && length(f) > 0
  d <- data.frame(g = g, v = v, stringsAsFactors = FALSE)
  if (two) d$f <- f
  k <- length(unique(g)); w <- min(14, max(5, 0.9 * k + 1.8))
  file <- tempfile(fileext = ".svg")
  if (two) {
    r <- anova_two_way(d, "v", "g", "f", alpha)
    svg(file, width = max(w, 0.9 * length(r$cells$order) + 1.8), height = 4.6); on.exit(try(dev.off(), silent = TRUE))
    draw_groups(r$data, "y", "g", r$cells, ylab = ylab, xlab = xlab, order = if (keep_order) NULL else NULL)
    out <- list(kind = "two", anova = r$table, balanced = r$balanced, cells = r$cells, notes = r$notes)
  } else {
    r <- compare_groups(d, "v", "g", alpha, test)
    svg(file, width = w, height = 4.4); on.exit(try(dev.off(), silent = TRUE))
    draw_groups(d, "v", "g", r, ylab = ylab, xlab = xlab, order = if (keep_order && length(group_order)) intersect(group_order, r$order) else NULL)
    out <- list(kind = "one", res = r, notes = r$notes)
  }
  dev.off(); on.exit()
  out$svg <- paste(readLines(file, warn = FALSE), collapse = "\n")
  out$r_version <- R.version.string
  wh_json(out)
}
