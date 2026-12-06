describe_groups <- function(y, g) {
  g <- factor(g)
  do.call(rbind, lapply(levels(g), function(l) {
    v <- y[g == l & !is.na(y)]; n <- length(v)
    m <- mean(v); s <- if (n > 1) sd(v) else NA_real_; se <- s / sqrt(n)
    ci <- if (n > 1) qt(0.975, n - 1) * se else NA_real_
    data.frame(group = l, n = n, mean = m, sd = s, sem = se, ci95_low = m - ci, ci95_high = m + ci,
               median = median(v), min = min(v), max = max(v), stringsAsFactors = FALSE)
  }))
}

check_assumptions <- function(y, g) {
  g <- factor(g); r <- residuals(lm(y ~ g))
  dev <- abs(y - ave(y, g, FUN = median))                       # Brown-Forsythe = Levene centred on the median
  lev <- if (min(table(g)) < 3) NA_real_ else tryCatch(anova(lm(dev ~ g))[["Pr(>F)"]][1], error = function(e) NA_real_)   # with 2 per group the deviations are identical: the test says nothing
  equal <- is.na(lev) || lev >= 0.05
  # With unequal variances the pooled residuals look heavy-tailed even when every group is normal,
  # so in that case normality is judged on residuals scaled by each group's own SD.
  if (!equal) { s <- ave(r, g, FUN = sd); r <- ifelse(is.finite(s) & s > 0, r / s, r) }
  sh <- if (length(r) >= 3 && length(r) <= 5000 && diff(range(r)) > 0) shapiro.test(r)$p.value else NA_real_
  list(shapiro_p = sh, levene_p = lev, normal = is.na(sh) || sh >= 0.05, equal_var = equal)
}

games_howell <- function(y, g) {
  g <- factor(g); lv <- levels(g); k <- nlevels(g)
  n <- tapply(y, g, length); m <- tapply(y, g, mean); v <- tapply(y, g, var); out <- NULL
  for (i in 1:(k - 1)) for (j in (i + 1):k) {
    se2 <- v[i] / n[i] + v[j] / n[j]
    df <- se2^2 / ((v[i] / n[i])^2 / (n[i] - 1) + (v[j] / n[j])^2 / (n[j] - 1))
    t <- (m[i] - m[j]) / sqrt(se2)
    out <- rbind(out, data.frame(a = lv[i], b = lv[j], diff = unname(m[i] - m[j]),
                                 p_adj = unname(ptukey(abs(t) * sqrt(2), k, df, lower.tail = FALSE))))
  }
  out
}

dunn_test <- function(y, g, method = "holm") {
  g <- factor(g); lv <- levels(g); k <- nlevels(g); N <- length(y)
  rk <- rank(y); n <- tapply(y, g, length); rb <- tapply(rk, g, mean)
  ties <- table(y); tie <- sum(ties^3 - ties)
  s2 <- (N * (N + 1) / 12) - tie / (12 * (N - 1)); out <- NULL
  for (i in 1:(k - 1)) for (j in (i + 1):k) {
    z <- (rb[i] - rb[j]) / sqrt(s2 * (1 / n[i] + 1 / n[j]))
    out <- rbind(out, data.frame(a = lv[i], b = lv[j], diff = unname(rb[i] - rb[j]), p = unname(2 * pnorm(-abs(z)))))
  }
  out$p_adj <- p.adjust(out$p, method); out$p <- NULL; out
}

pairs_to_matrix <- function(pairs, lv) {
  m <- matrix(NA_real_, length(lv), length(lv), dimnames = list(lv, lv))
  for (r in seq_len(nrow(pairs))) { m[pairs$a[r], pairs$b[r]] <- pairs$p_adj[r]; m[pairs$b[r], pairs$a[r]] <- pairs$p_adj[r] }
  m
}

# One call: describe, check assumptions, pick the test, post-hoc, letters. test = "auto" | "anova" | "welch" | "kruskal"
compare_groups <- function(data, y, group, alpha = 0.05, test = "auto", control = NULL) {
  d <- data.frame(y = suppressWarnings(as.numeric(data[[y]])), g = factor(data[[group]]))
  bad <- sum(is.na(d$y) & !is.na(data[[y]]) & nzchar(as.character(data[[y]])))
  d <- d[!is.na(d$y) & !is.na(d$g), ]; d$g <- droplevels(d$g)
  notes <- character(0)
  if (bad > 0) notes <- c(notes, sprintf("%d value(s) in '%s' are not numbers and were left out.", bad, y))
  k <- nlevels(d$g)
  if (k < 2) stop("At least two groups are needed.")
  cnt <- table(d$g)
  if (any(cnt < 2)) stop("Every group needs at least 2 observations (too few in: ", paste(names(cnt)[cnt < 2], collapse = ", "), ").")
  if (min(cnt) < 5) notes <- c(notes, "Some groups have fewer than 5 observations: assumption checks have little power, read them with care.")
  desc <- describe_groups(d$y, d$g); asm <- check_assumptions(d$y, d$g)
  if (test == "auto") test <- if (k == 2) { if (asm$normal) "welch" else "kruskal" } else if (!asm$normal) "kruskal" else if (asm$equal_var) "anova" else "welch"
  sds <- tapply(d$y, d$g, sd)
  if (test %in% c("welch") && k > 2 && any(sds == 0)) {
    test <- "kruskal"; notes <- c(notes, "At least one group has no variation at all (all its values are identical), so the Welch test cannot be computed. Kruskal-Wallis was used instead.")
  }
  if (all(sds == 0)) stop("All values inside every group are identical, so there is no variation to test.")
  if (k == 2 && test %in% c("anova", "welch")) test <- "welch"
  if (k == 2 && test == "kruskal") {
    w <- suppressWarnings(wilcox.test(y ~ g, data = d, exact = length(unique(d$y)) == nrow(d)))
    omni <- list(name = "Mann-Whitney U (Wilcoxon rank-sum)", stat = unname(w$statistic), p = w$p.value)
    pairs <- data.frame(a = levels(d$g)[1], b = levels(d$g)[2], diff = NA_real_, p_adj = w$p.value); post <- "none (two groups)"
    ord <- levels(d$g)[order(-tapply(rank(d$y), d$g, mean))]
  } else if (k == 2) {
    w <- t.test(y ~ g, data = d)
    omni <- list(name = "Welch two-sample t-test", stat = unname(w$statistic), p = w$p.value)
    pairs <- data.frame(a = levels(d$g)[1], b = levels(d$g)[2], diff = unname(diff(rev(w$estimate))), p_adj = w$p.value); post <- "none (two groups)"
    ord <- levels(d$g)[order(-tapply(d$y, d$g, mean))]
  } else if (test == "anova") {
    fit <- aov(y ~ g, data = d); s <- summary(fit)[[1]]
    omni <- list(name = "One-way ANOVA", stat = s[1, "F value"], p = s[1, "Pr(>F)"])
    tk <- TukeyHSD(fit)$g; lv <- levels(d$g); ix <- which(lower.tri(diag(length(lv))), arr.ind = TRUE)  # TukeyHSD row order; avoids parsing names that contain "-"
    pairs <- data.frame(a = lv[ix[, 2]], b = lv[ix[, 1]], diff = -tk[, "diff"], p_adj = tk[, "p adj"]); post <- "Tukey HSD (Tukey-Kramer if unbalanced)"
    ord <- levels(d$g)[order(-tapply(d$y, d$g, mean))]
  } else if (test == "welch") {
    o <- oneway.test(y ~ g, data = d, var.equal = FALSE)
    omni <- list(name = "Welch one-way ANOVA", stat = unname(o$statistic), p = o$p.value)
    pairs <- games_howell(d$y, d$g); post <- "Games-Howell"
    ord <- levels(d$g)[order(-tapply(d$y, d$g, mean))]
  } else {
    o <- kruskal.test(y ~ g, data = d)
    omni <- list(name = "Kruskal-Wallis rank-sum test", stat = unname(o$statistic), p = o$p.value)
    pairs <- dunn_test(d$y, d$g); post <- "Dunn test, Holm-adjusted"
    ord <- levels(d$g)[order(-tapply(rank(d$y), d$g, mean))]
    notes <- c(notes, "Kruskal-Wallis compares rank distributions, not means; it assumes similar shapes across groups.")
  }
  if (!is.finite(omni$p)) stop("The test could not be computed with these data (a group probably has no variation).")
  vs_control <- !is.null(control) && nzchar(control) && k > 2
  if (vs_control) {
    cp <- control_pairs(d$y, d$g, control, if (test == "kruskal") "kruskal" else if (test == "welch") "welch" else "anova"); pairs <- cp$pairs; post <- cp$method
    lett <- setNames(rep("", k), levels(d$g)); lett[pairs$a] <- stars_for(pairs$p_adj, alpha)
    notes <- c(notes, "Marks show each group against the control only: * p < alpha, ** p < 0.01, *** p < 0.001, ns not significant.")
  } else {
    pm <- pairs_to_matrix(pairs, levels(d$g))[ord, ord, drop = FALSE]
    lett <- cld_letters(pm, alpha)
  }
  list(describe = desc[match(ord, desc$group), ], assumptions = asm, omnibus = omni, posthoc_method = post,
       pairs = pairs, letters = lett, order = ord, alpha = alpha, notes = notes, control = if (vs_control) control else NULL)
}

# Two-factor ANOVA (A * B) plus compact letters across every A x B combination (Tukey on the combined cell).
anova_two_way <- function(data, y, a, b, alpha = 0.05) {
  d <- data.frame(y = suppressWarnings(as.numeric(data[[y]])), A = factor(data[[a]]), B = factor(data[[b]]))
  d <- d[stats::complete.cases(d), ]; d$A <- droplevels(d$A); d$B <- droplevels(d$B)
  if (nlevels(d$A) < 2 || nlevels(d$B) < 2) stop("Each factor needs at least two levels.")
  tab <- table(d$A, d$B)
  if (any(tab == 0)) stop("Some combinations of the two factors have no data, so the interaction cannot be estimated.")
  if (any(tab < 2)) stop("Every combination of the two factors needs at least 2 observations.")
  balanced <- length(unique(as.vector(tab))) == 1
  # Type III sums of squares (sum-to-zero contrasts): same as the classic table when the design is balanced,
  # and independent of the order of the factors when it is not (what GraphPad Prism and SPSS report).
  mm <- model.matrix(~ A * B, data = d, contrasts.arg = list(A = "contr.sum", B = "contr.sum"))
  asg <- attr(mm, "assign"); rss <- function(X) { f <- lm.fit(X, d$y); sum(f$residuals^2) }
  rss_full <- rss(mm); df_res <- nrow(d) - ncol(mm)
  ss <- sapply(1:3, function(k) rss(mm[, asg != k, drop = FALSE]) - rss_full)
  dfs <- sapply(1:3, function(k) sum(asg == k))
  Fv <- (ss / dfs) / (rss_full / df_res); pv <- stats::pf(Fv, dfs, df_res, lower.tail = FALSE)
  out <- data.frame(term = c(a, b, paste(a, b, sep = ":"), "Residuals"), df = c(dfs, df_res), ss = c(ss, rss_full),
                    ms = c(ss / dfs, rss_full / df_res), F = c(Fv, NA_real_), p = c(pv, NA_real_), stringsAsFactors = FALSE)
  notes <- character(0)
  if (!balanced) notes <- c(notes, "Unbalanced design: Whiskers reports type III sums of squares (the usual choice in GraphPad Prism and SPSS).")
  if (!is.na(out$p[3]) && out$p[3] < alpha) notes <- c(notes, "The interaction is significant: read the effect of each factor within the other, not on its own.")
  cell <- data.frame(y = d$y, g = interaction(d$A, d$B, sep = " | ", drop = TRUE))
  cmp <- compare_groups(cell, "y", "g", alpha = alpha, test = "anova")
  list(table = out, balanced = balanced, cells = cmp, data = cell, notes = c(notes, cmp$notes), alpha = alpha)
}
