# Box plot with every data point, mean marker and (optional) compact letters.
# draw_groups() draws on the current device (use it inside R Markdown); plot_groups() writes an SVG file and returns its path.
draw_groups <- function(data, y, group, res = NULL, ylab = y, xlab = group, order = NULL, seed = 1, id = NULL) {
  d <- data.frame(y = suppressWarnings(as.numeric(data[[y]])), g = factor(data[[group]]))
  if (!is.null(id)) d$id <- as.character(data[[id]])
  d <- d[!is.na(d$y) & !is.na(d$g), ]
  lv <- if (!is.null(order)) order else if (!is.null(res)) res$order else levels(d$g)
  d$g <- factor(d$g, levels = lv)
  op <- par(mar = c(4.2, 4.4, 1, 1), las = 1, bty = "l", family = "sans"); on.exit(par(op))
  top <- max(d$y); rng <- diff(range(d$y)); if (rng == 0) rng <- max(abs(top), 1) * 0.1
  ylim <- c(min(d$y) - 0.04 * rng, top + (if (!is.null(res)) 0.14 else 0.04) * rng)
  boxplot(y ~ g, data = d, outline = FALSE, col = "#f2f2f2", border = "#222222", ylim = ylim, xlab = xlab, ylab = ylab,
          whisklty = 1, staplelty = 0, boxwex = 0.55, las = if (length(lv) > 6) 2 else 1)
  set.seed(seed)
  j <- as.integer(d$g) + (if (is.null(id)) runif(nrow(d), -0.16, 0.16) else 0)
  if (!is.null(id)) for (s in unique(d$id)) { i <- which(d$id == s); i <- i[order(as.integer(d$g[i]))]; if (length(i) > 1) lines(j[i], d$y[i], col = "#bbbbbb", lwd = 1) }
  points(j, d$y, pch = 21, bg = "#e8112d", col = "white", cex = 1.1, lwd = 0.6)
  points(seq_along(lv), tapply(d$y, d$g, mean)[lv], pch = 23, bg = "white", col = "#222222", cex = 1.2, lwd = 1.2)
  if (!is.null(res)) text(seq_along(lv), tapply(d$y, d$g, max)[lv] + 0.05 * rng, res$letters[lv], font = 2, cex = 1.1)
  invisible(lv)
}

# Other views of the same data. type = "box", "violin", "bar", "interval", "density", "ecdf" or "qq".
# error (bar/interval) = "sem", "sd" or "ci".
draw_chart <- function(data, y, group, type = "box", res = NULL, ylab = y, xlab = group, order = NULL, seed = 1,
                       error = "sem", points = TRUE) {
  if (type == "box") return(invisible(draw_groups(data, y, group, res, ylab, xlab, order, seed)))
  d <- data.frame(y = suppressWarnings(as.numeric(data[[y]])), g = factor(data[[group]]))
  d <- d[!is.na(d$y) & !is.na(d$g), ]
  lv <- if (!is.null(order)) order else if (!is.null(res)) res$order else levels(d$g)
  d$g <- factor(d$g, levels = lv); k <- length(lv)
  cols <- rep(c("#e8112d", "#0a0a0a", "#f59e0b", "#2563eb", "#16a34a", "#7c3aed", "#0891b2", "#db2777", "#65a30d", "#ea580c"), length.out = k)
  op <- par(mar = c(4.2, 4.4, 1, 1), las = 1, bty = "l", family = "sans"); on.exit(par(op))
  letters_at <- function(top, rng) if (!is.null(res)) text(seq_along(lv), top + 0.05 * rng, res$letters[lv], font = 2, cex = 1.1)
  set.seed(seed); jit <- function() as.integer(d$g) + runif(nrow(d), -0.16, 0.16)
  if (type %in% c("bar", "interval")) {
    m <- tapply(d$y, d$g, mean)[lv]; s <- tapply(d$y, d$g, sd)[lv]; n <- tapply(d$y, d$g, length)[lv]
    e <- switch(error, sd = s, ci = qt(0.975, n - 1) * s / sqrt(n), s / sqrt(n)); e[is.na(e)] <- 0
    hi <- max(m + e, if (points) d$y else -Inf); lo <- min(if (type == "bar") 0 else min(m - e), if (points) d$y else Inf)
    rng <- hi - lo; ylim <- c(lo, hi + (if (!is.null(res)) 0.14 else 0.04) * rng)
    plot(NA, xlim = c(0.4, k + 0.6), ylim = ylim, xaxt = "n", xlab = xlab, ylab = ylab)
    axis(1, at = seq_len(k), labels = lv, las = if (k > 6) 2 else 1)
    if (type == "bar") rect(seq_len(k) - 0.32, 0, seq_len(k) + 0.32, m, col = "#f2f2f2", border = "#222222")
    if (points) points(jit(), d$y, pch = 21, bg = "#e8112d", col = "white", cex = 1.1, lwd = 0.6)
    arrows(seq_len(k), m - e, seq_len(k), m + e, angle = 90, code = 3, length = 0.06, lwd = 1.6)
    if (type == "interval") points(seq_len(k), m, pch = 23, bg = "white", col = "#222222", cex = 1.4, lwd = 1.4)
    letters_at(max(m + e, if (points) d$y else -Inf), rng)
  } else if (type == "violin") {
    dens <- lapply(lv, function(l) { v <- d$y[d$g == l]; if (length(unique(v)) < 2) NULL else density(v, bw = "nrd0") })
    mx <- max(sapply(dens, function(z) if (is.null(z)) 0 else max(z$y))); rng <- diff(range(d$y)); if (rng == 0) rng <- 1
    plot(NA, xlim = c(0.4, k + 0.6), ylim = c(min(d$y) - 0.05 * rng, max(d$y) + (if (!is.null(res)) 0.14 else 0.05) * rng), xaxt = "n", xlab = xlab, ylab = ylab)
    axis(1, at = seq_len(k), labels = lv, las = if (k > 6) 2 else 1)
    for (i in seq_len(k)) { z <- dens[[i]]; if (is.null(z)) next; w <- 0.42 * z$y / mx; keep <- z$x >= min(d$y[d$g == lv[i]]) - 0.1 * rng & z$x <= max(d$y[d$g == lv[i]]) + 0.1 * rng
      polygon(c(i - w[keep], rev(i + w[keep])), c(z$x[keep], rev(z$x[keep])), col = "#f2f2f2", border = "#222222") }
    if (points) points(jit(), d$y, pch = 21, bg = "#e8112d", col = "white", cex = 1.1, lwd = 0.6)
    points(seq_len(k), tapply(d$y, d$g, median)[lv], pch = 23, bg = "white", col = "#222222", cex = 1.2, lwd = 1.2)
    letters_at(max(d$y), rng)
  } else if (type == "density") {
    dens <- lapply(lv, function(l) { v <- d$y[d$g == l]; if (length(unique(v)) < 2) NULL else density(v) })
    ok <- !sapply(dens, is.null); xs <- unlist(lapply(dens[ok], `[[`, "x")); ys <- unlist(lapply(dens[ok], `[[`, "y"))
    plot(NA, xlim = range(xs), ylim = c(0, max(ys) * 1.05), xlab = ylab, ylab = "Density")
    for (i in which(ok)) { polygon(c(dens[[i]]$x, rev(dens[[i]]$x)), c(dens[[i]]$y, rep(0, length(dens[[i]]$x))), col = adjustcolor(cols[i], 0.18), border = cols[i], lwd = 1.8) }
    legend("topright", legend = lv, col = cols, lwd = 2, bty = "n", cex = 0.85)
  } else if (type == "ecdf") {
    plot(NA, xlim = range(d$y), ylim = c(0, 1), xlab = ylab, ylab = "Cumulative proportion")
    for (i in seq_len(k)) lines(ecdf(d$y[d$g == lv[i]]), col = cols[i], lwd = 2, verticals = TRUE, do.points = FALSE)
    legend("bottomright", legend = lv, col = cols, lwd = 2, bty = "n", cex = 0.85)
  } else if (type == "qq") {
    r <- d$y - ave(d$y, d$g); q <- qqnorm(r, plot.it = FALSE)
    plot(q$x, q$y, pch = 21, bg = cols[as.integer(d$g)], col = "white", cex = 1.2, xlab = "Theoretical quantiles", ylab = "Residuals")
    qqline(r, col = "#222222", lwd = 1.4)
    legend("topleft", legend = lv, pt.bg = cols, pch = 21, bty = "n", cex = 0.85)
  } else stop("Unknown chart type: ", type)
  invisible(lv)
}

plot_groups <- function(data, y, group, res = NULL, file = tempfile(fileext = ".svg"), ylab = y, xlab = group,
                        width = 5, height = 4.2, order = NULL, seed = 1, type = "box", error = "sem", points = TRUE) {
  svg(file, width = width, height = height); on.exit(dev.off())
  draw_chart(data, y, group, type, res, ylab, xlab, order, seed, error, points)
  file
}

# Stacked proportions per group for a categorical outcome (compare_categorical result), with Wilson 95% intervals on the first category.
draw_cat <- function(res, xlab = "Group", ylab = "Proportion") {
  t <- res$table; lv <- res$groups; oc <- res$outcomes
  m <- sapply(lv, function(g) sapply(oc, function(o) t$prop[t$group == g & t$outcome == o]))
  m <- matrix(m, nrow = length(oc), dimnames = list(oc, lv))
  cols <- rep(c("#e8112d", "#0a0a0a", "#f59e0b", "#2563eb", "#16a34a", "#7c3aed", "#0891b2", "#db2777"), length.out = length(oc))
  op <- par(mar = c(4.2, 4.4, 1, 6.5), las = 1, bty = "l", family = "sans", xpd = NA); on.exit(par(op))
  bp <- barplot(m, col = cols, border = "white", ylim = c(0, 1.08), xlab = xlab, ylab = ylab, names.arg = lv)
  text(bp, 1.04, res$letters[lv], font = 2, cex = 1.1)
  legend("topright", inset = c(-0.2, 0), legend = oc, fill = cols, border = NA, bty = "n", cex = 0.85)
  invisible(bp)
}
