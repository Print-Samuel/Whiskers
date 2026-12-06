# Box plot with every data point, mean marker and (optional) compact letters.
# draw_groups() draws on the current device (use it inside R Markdown); plot_groups() writes an SVG file and returns its path.
draw_groups <- function(data, y, group, res = NULL, ylab = y, xlab = group, order = NULL, seed = 1) {
  d <- data.frame(y = suppressWarnings(as.numeric(data[[y]])), g = factor(data[[group]]))
  d <- d[!is.na(d$y) & !is.na(d$g), ]
  lv <- if (!is.null(order)) order else if (!is.null(res)) res$order else levels(d$g)
  d$g <- factor(d$g, levels = lv)
  op <- par(mar = c(4.2, 4.4, 1, 1), las = 1, bty = "l", family = "sans"); on.exit(par(op))
  top <- max(d$y); rng <- diff(range(d$y)); if (rng == 0) rng <- max(abs(top), 1) * 0.1
  ylim <- c(min(d$y) - 0.04 * rng, top + (if (!is.null(res)) 0.14 else 0.04) * rng)
  boxplot(y ~ g, data = d, outline = FALSE, col = "#f2f2f2", border = "#222222", ylim = ylim, xlab = xlab, ylab = ylab,
          whisklty = 1, staplelty = 0, boxwex = 0.55, las = if (length(lv) > 6) 2 else 1)
  set.seed(seed)
  j <- as.integer(d$g) + runif(nrow(d), -0.16, 0.16)
  points(j, d$y, pch = 21, bg = "#e8112d", col = "white", cex = 1.1, lwd = 0.6)
  points(seq_along(lv), tapply(d$y, d$g, mean)[lv], pch = 23, bg = "white", col = "#222222", cex = 1.2, lwd = 1.2)
  if (!is.null(res)) text(seq_along(lv), tapply(d$y, d$g, max)[lv] + 0.05 * rng, res$letters[lv], font = 2, cex = 1.1)
  invisible(lv)
}

plot_groups <- function(data, y, group, res = NULL, file = tempfile(fileext = ".svg"), ylab = y, xlab = group,
                        width = 5, height = 4.2, order = NULL, seed = 1) {
  svg(file, width = width, height = height); on.exit(dev.off())
  draw_groups(data, y, group, res, ylab, xlab, order, seed)
  file
}
