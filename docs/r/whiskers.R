# Whiskers core: base R only, no packages needed.
# Usage: source("whiskers.R"); res <- compare_groups(data, "value", "group"); plot_groups(...)

# ---- cld.R ----
# Compact letter display (all-pairwise letters), insert-absorb idea of Piepho (2004).
# p: symmetric matrix of (adjusted) p-values with dimnames = group names, ordered as the letters should run (a = first).
# Two groups share a letter when they are NOT significantly different (p >= alpha).
cld_letters <- function(p, alpha = 0.05) {
  nm <- rownames(p); k <- length(nm)
  if (k == 1) return(setNames("a", nm))
  cols <- list(rep(TRUE, k))
  for (i in 1:(k - 1)) for (j in (i + 1):k) {
    if (is.na(p[i, j]) || p[i, j] >= alpha) next
    new <- list()
    for (cl in cols) {
      if (cl[i] && cl[j]) {
        a <- cl; a[i] <- FALSE; b <- cl; b[j] <- FALSE
        new <- c(new, list(a, b))
      } else new <- c(new, list(cl))
    }
    # absorb: drop empty columns, duplicates and columns contained in another one
    new <- new[vapply(new, any, logical(1))]
    keep <- rep(TRUE, length(new))
    for (x in seq_along(new)) for (y in seq_along(new)) {
      if (x != y && keep[x] && keep[y] && all(new[[x]] <= new[[y]]) && (any(new[[x]] != new[[y]]) || x > y)) keep[x] <- FALSE
    }
    cols <- new[keep]
  }
  first <- vapply(cols, function(cl) which(cl)[1], numeric(1))
  cols <- cols[order(first)]
  lett <- c(letters, toupper(letters))
  setNames(vapply(seq_len(k), function(g) paste(lett[which(vapply(cols, function(cl) cl[g], logical(1)))], collapse = ""), character(1)), nm)
}

# ---- stats.R ----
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

# ---- more.R ----
# Extra analyses: comparison against a control (Dunnett), paired / repeated measures, categorical data,
# outlier rule and transformations. Base R only.

stars_for <- function(p, alpha = 0.05) ifelse(is.na(p), "", ifelse(p < 0.001, "***", ifelse(p < 0.01, "**", ifelse(p < alpha, "*", "ns"))))

# ---- Dunnett's test (two-sided), exact multivariate-t probability by numerical integration -------------------------
# The statistics T_i = (mean_i - mean_control) / (s * sqrt(1/n_i + 1/n_0)) are equicorrelated through the control mean:
# corr(T_i, T_j) = l_i * l_j with l_i = sqrt(n_i / (n_i + n_0)). Conditioning on the control noise z and on s gives
# P(max|T_i| < c) = E_s [ integral phi(z) prod_i { Phi((c s + l_i z) / a_i) - Phi((-c s + l_i z) / a_i) } dz ], a_i = sqrt(1 - l_i^2).
dunnett_max_cdf <- function(cval, lam, df, nz = 161, nu = 240) {
  z <- seq(-7.5, 7.5, length.out = nz); w <- dnorm(z) * (z[2] - z[1])
  s <- sqrt(qchisq((seq_len(nu) - 0.5) / nu, df) / df); a <- sqrt(1 - lam^2)
  Z <- outer(z, lam)                                   # nz x m
  tot <- 0
  for (si in s) {
    lp <- log(pmax(pnorm((cval * si + Z) / rep(a, each = nz)) - pnorm((-cval * si + Z) / rep(a, each = nz)), 1e-300))
    tot <- tot + sum(w * exp(rowSums(lp)))
  }
  min(1, tot / nu)
}

dunnett_test <- function(y, g, control) {
  g <- factor(g); lv <- levels(g)
  if (!control %in% lv) stop("The control group was not found among the groups.")
  others <- setdiff(lv, control); n <- tapply(y, g, length); m <- tapply(y, g, mean)
  fit <- aov(y ~ g); df <- fit$df.residual; s2 <- sum(residuals(fit)^2) / df
  n0 <- n[[control]]; lam <- sqrt(n[others] / (n[others] + n0))
  tstat <- (m[others] - m[[control]]) / sqrt(s2 * (1 / n[others] + 1 / n0))
  p <- vapply(abs(tstat), function(tv) 1 - dunnett_max_cdf(tv, lam, df), 0)
  data.frame(a = others, b = control, diff = unname(m[others] - m[[control]]), p_adj = pmin(1, pmax(0, unname(p))), stringsAsFactors = FALSE)
}

# Pairs against the control for the chosen overall test (all adjusted only among the comparisons with the control).
control_pairs <- function(y, g, control, test) {
  g <- factor(g); lv <- levels(g)
  if (test == "anova") return(list(pairs = dunnett_test(y, g, control), method = "Dunnett (each group vs control)"))
  others <- setdiff(lv, control)
  if (test == "welch") {
    p <- vapply(others, function(o) t.test(y[g == o], y[g == control])$p.value, 0)
    pr <- data.frame(a = others, b = control, diff = vapply(others, function(o) mean(y[g == o]) - mean(y[g == control]), 0), p_adj = p.adjust(p, "holm"), stringsAsFactors = FALSE)
    return(list(pairs = pr, method = "Welch t-tests vs control, Holm-adjusted"))
  }
  dn <- dunn_test(y, g, method = "none")
  pick <- (dn$a == control | dn$b == control)
  dn <- dn[pick, , drop = FALSE]; flip <- dn$b == control
  pr <- data.frame(a = ifelse(flip, dn$a, dn$b), b = control, diff = ifelse(flip, dn$diff, -dn$diff), p_adj = p.adjust(dn$p_adj, "holm"), stringsAsFactors = FALSE)
  list(pairs = pr, method = "Dunn tests vs control, Holm-adjusted")
}

# ---- Outlier rule (the one box plots use): beyond 1.5 x IQR from the hinges, within each group ---------------------
outlier_flags <- function(y, g) {
  g <- factor(g); out <- rep(FALSE, length(y))
  for (l in levels(g)) { i <- which(g == l); f <- fivenum(y[i]); lim <- c(f[2] - 1.5 * (f[4] - f[2]), f[4] + 1.5 * (f[4] - f[2])); out[i] <- y[i] < lim[1] | y[i] > lim[2] }
  out
}
drop_outliers <- function(data, y = "value", group = "group", group2 = NULL) {
  g <- if (is.null(group2)) data[[group]] else interaction(data[[group]], data[[group2]], drop = TRUE)
  data[!outlier_flags(as.numeric(data[[y]]), g), , drop = FALSE]
}

# ---- Transformations (same formulas as the page) --------------------------------------------------------------------
wh_transform <- function(x, kind = "none") {
  switch(kind, none = x, log10 = log10(x), ln = log(x), log10p1 = log10(x + 1), sqrt = sqrt(x), asin = asin(sqrt(x)), stop("Unknown transformation: ", kind))
}

# ---- Paired designs and repeated measures --------------------------------------------------------------------------
# data: long table with one row per subject x condition. test = "auto" | "parametric" | "rank"
compare_paired <- function(data, y = "value", group = "group", id = "id", alpha = 0.05, test = "auto") {
  d <- data.frame(y = suppressWarnings(as.numeric(data[[y]])), g = factor(data[[group]]), id = factor(data[[id]]))
  d <- d[!is.na(d$y) & !is.na(d$g) & !is.na(d$id), ]; d$g <- droplevels(d$g)
  lv <- levels(d$g); k <- length(lv); notes <- character(0)
  if (k < 2) stop("At least two conditions are needed.")
  if (any(table(d$id, d$g) > 1)) stop("A subject appears more than once in the same condition: each subject needs exactly one value per condition.")
  W <- tapply(d$y, list(d$id, d$g), function(v) v[1]); W <- W[stats::complete.cases(W), , drop = FALSE]
  dropped <- length(unique(d$id)) - nrow(W)
  if (dropped > 0) notes <- c(notes, sprintf("%d subject(s) with a missing value in at least one condition were left out (a paired analysis needs every condition).", dropped))
  n <- nrow(W); if (n < 3) stop("At least 3 complete subjects are needed for a paired analysis.")
  if (n < 6) notes <- c(notes, "Fewer than 6 complete subjects: assumption checks have little power, read them with care.")
  long <- data.frame(y = as.vector(W), g = factor(rep(lv, each = n), levels = lv), id = factor(rep(rownames(W), times = k)))
  desc <- describe_groups(long$y, long$g)
  sh <- function(r) if (length(r) >= 3 && length(r) <= 5000 && diff(range(r)) > 1e-12) shapiro.test(r)$p.value else NA_real_
  pw <- function(a, b, kind) {
    x <- W[, a]; z <- W[, b]; dd <- x - z
    if (kind == "t") list(p = if (sd(dd) == 0) NA_real_ else t.test(x, z, paired = TRUE)$p.value, diff = mean(dd))
    else list(p = suppressWarnings(wilcox.test(x, z, paired = TRUE, exact = !(any(dd == 0) || anyDuplicated(abs(dd[dd != 0])) > 0))$p.value), diff = median(dd))
  }
  eps <- NA_real_
  if (k == 2) {
    dd <- W[, 1] - W[, 2]; shp <- sh(dd); normal <- is.na(shp) || shp >= 0.05
    use_t <- switch(test, parametric = TRUE, rank = FALSE, normal)
    if (use_t) {
      if (sd(dd) == 0) stop("All differences are identical, so there is no variation to test.")
      tt <- t.test(W[, 1], W[, 2], paired = TRUE)
      omni <- list(name = "Paired t-test", stat = unname(tt$statistic), p = tt$p.value, df = unname(tt$parameter))
      post <- "none (two conditions)"; pr <- data.frame(a = lv[1], b = lv[2], diff = mean(dd), p_adj = tt$p.value)
    } else {
      ex <- !(any(dd == 0) || anyDuplicated(abs(dd[dd != 0])) > 0)
      wt <- suppressWarnings(wilcox.test(W[, 1], W[, 2], paired = TRUE, exact = ex))
      omni <- list(name = "Wilcoxon signed-rank test", stat = unname(wt$statistic), p = wt$p.value, df = NA_real_)
      post <- "none (two conditions)"; pr <- data.frame(a = lv[1], b = lv[2], diff = median(dd), p_adj = wt$p.value)
    }
    sdd <- sd(dd); ci <- mean(dd) + c(-1, 1) * qt(0.975, n - 1) * sdd / sqrt(n)
    effect <- list(kind = "dz", value = if (sdd > 0) mean(dd) / sdd else NA_real_, mean_diff = mean(dd), sd_diff = sdd, ci_low = ci[1], ci_high = ci[2])
    asm <- list(shapiro_p = shp, levene_p = NA_real_, normal = normal, equal_var = TRUE)
  } else {
    fit <- lm(y ~ id + g, data = long); shp <- sh(residuals(fit)); normal <- is.na(shp) || shp >= 0.05
    use_rm <- switch(test, parametric = TRUE, rank = FALSE, normal)
    if (use_rm) {
      gm <- mean(W); rm_ <- rowMeans(W); cm <- colMeans(W)
      ssc <- n * sum((cm - gm)^2); sss <- k * sum((rm_ - gm)^2); sst <- sum((W - gm)^2); sse <- sst - ssc - sss
      df1 <- k - 1; df2 <- (k - 1) * (n - 1); Fv <- (ssc / df1) / (sse / df2)
      S <- cov(W); Cm <- diag(k) - 1 / k; Sc <- Cm %*% S %*% Cm
      eps <- min(1, max(1 / (k - 1), sum(diag(Sc))^2 / ((k - 1) * sum(Sc * Sc))))
      p <- pf(Fv, eps * df1, eps * df2, lower.tail = FALSE)
      omni <- list(name = "Repeated-measures ANOVA (Greenhouse-Geisser)", stat = Fv, p = p, df = df1, df2 = df2, eps = eps)
      pairs <- NULL; for (i in 1:(k - 1)) for (j in (i + 1):k) { r <- pw(lv[i], lv[j], "t"); pairs <- rbind(pairs, data.frame(a = lv[i], b = lv[j], diff = r$diff, p = r$p)) }
      pairs$p_adj <- p.adjust(pairs$p, "holm"); pairs$p <- NULL; post <- "Paired t-tests, Holm-adjusted"
      effect <- list(kind = "pes", value = ssc / (ssc + sse), eps = eps)
    } else {
      ft <- friedman.test(W)
      omni <- list(name = "Friedman rank-sum test", stat = unname(ft$statistic), p = ft$p.value, df = unname(ft$parameter))
      pairs <- NULL; for (i in 1:(k - 1)) for (j in (i + 1):k) { r <- pw(lv[i], lv[j], "w"); pairs <- rbind(pairs, data.frame(a = lv[i], b = lv[j], diff = r$diff, p = r$p)) }
      pairs$p_adj <- p.adjust(pairs$p, "holm"); pairs$p <- NULL; post <- "Wilcoxon signed-rank tests, Holm-adjusted"
      effect <- list(kind = "kendall", value = unname(ft$statistic) / (n * (k - 1)))
    }
    pr <- pairs; asm <- list(shapiro_p = shp, levene_p = NA_real_, normal = normal, equal_var = TRUE)
    if (use_rm && !is.na(eps) && eps < 0.75) notes <- c(notes, "Sphericity is clearly violated (Greenhouse-Geisser epsilon below 0.75); the corrected p-value is reported.")
  }
  pm_ <- pairs_to_matrix(pr, lv)
  ord <- lv[order(-if (omni$name %in% c("Wilcoxon signed-rank test", "Friedman rank-sum test")) tapply(rank(long$y), long$g, mean) else colMeans(W))]
  lett <- cld_letters(pm_[ord, ord, drop = FALSE], alpha)
  list(describe = desc[match(ord, desc$group), ], assumptions = asm, omnibus = omni, posthoc_method = post, pairs = pr,
       letters = lett, order = ord, alpha = alpha, notes = notes, paired = TRUE, n_subjects = n, effect = effect,
       long = data.frame(id = as.character(long$id), g = as.character(long$g), y = long$y, stringsAsFactors = FALSE))
}

# ---- Categorical outcomes (counts per category in each group) ------------------------------------------------------
wilson <- function(x, n, conf = 0.95) { z <- qnorm(1 - (1 - conf) / 2); p <- x / n; d <- 1 + z^2 / n
  c(lo = (p + z^2 / (2 * n) - z * sqrt(p * (1 - p) / n + z^2 / (4 * n^2))) / d, hi = (p + z^2 / (2 * n) + z * sqrt(p * (1 - p) / n + z^2 / (4 * n^2))) / d) }

compare_categorical <- function(group, outcome, weight = NULL, alpha = 0.05) {
  w <- if (is.null(weight)) rep(1, length(group)) else suppressWarnings(as.numeric(weight))
  d <- data.frame(g = group, o = outcome, w = w, stringsAsFactors = FALSE); d <- d[!is.na(d$g) & !is.na(d$o) & nzchar(as.character(d$g)) & nzchar(as.character(d$o)) & !is.na(d$w) & d$w > 0, ]
  d$g <- factor(d$g); d$o <- factor(d$o)
  tab <- xtabs(w ~ g + o, data = d); tab <- tab[rowSums(tab) > 0, colSums(tab) > 0, drop = FALSE]
  r <- nrow(tab); cc <- ncol(tab); notes <- character(0)
  if (r < 2) stop("At least two groups are needed."); if (cc < 2) stop("The outcome needs at least two different categories.")
  if (any(abs(tab - round(tab)) > 1e-9)) stop("Counts must be whole numbers.")
  tab <- round(tab); N <- sum(tab)
  ex <- suppressWarnings(chisq.test(tab, correct = FALSE)$expected); small <- mean(ex < 5)
  chi <- suppressWarnings(chisq.test(tab, correct = FALSE))
  use_chi <- all(ex >= 5) || (small <= 0.2 && all(ex >= 1))
  if (use_chi) { omni <- list(name = "Pearson chi-square test", stat = unname(chi$statistic), df = unname(chi$parameter), p = chi$p.value) }
  else {
    ft <- tryCatch(fisher.test(tab, workspace = 2e7), error = function(e) fisher.test(tab, simulate.p.value = TRUE, B = 1e5))
    omni <- list(name = "Fisher's exact test", stat = NA_real_, df = NA_real_, p = ft$p.value)
    notes <- c(notes, "Some expected counts are below 5, so Fisher's exact test was used instead of the chi-square test.")
  }
  v <- sqrt(unname(chi$statistic) / (N * min(r - 1, cc - 1)))
  lv <- rownames(tab); pairs <- NULL
  for (i in 1:(r - 1)) for (j in (i + 1):r) pairs <- rbind(pairs, data.frame(a = lv[i], b = lv[j], diff = NA_real_, p = fisher.test(tab[c(i, j), , drop = FALSE], workspace = 2e7)$p.value))
  pairs$p_adj <- p.adjust(pairs$p, "holm"); pairs$p <- NULL
  lett <- if (omni$p < alpha || any(pairs$p_adj < alpha)) cld_letters(pairs_to_matrix(pairs, lv), alpha) else setNames(rep("a", r), lv)
  cells <- NULL
  for (i in seq_len(r)) for (j in seq_len(cc)) { ci <- wilson(tab[i, j], sum(tab[i, ])); cells <- rbind(cells, data.frame(group = lv[i], outcome = colnames(tab)[j], count = tab[i, j], total = sum(tab[i, ]), prop = tab[i, j] / sum(tab[i, ]), lo = unname(ci["lo"]), hi = unname(ci["hi"]), stringsAsFactors = FALSE)) }
  if (N < 20) notes <- c(notes, "Very few observations in total: read the p-values with care.")
  if (any(rowSums(tab) < 5)) notes <- c(notes, "Some groups have fewer than 5 observations.")
  list(table = cells, groups = lv, outcomes = colnames(tab), omnibus = omni, effect = list(kind = "V", value = v), pairs = pairs,
       letters = lett, order = lv, alpha = alpha, notes = notes, posthoc_method = "Fisher's exact tests, Holm-adjusted", categorical = TRUE, n = N,
       counts = as.data.frame.matrix(tab))
}

# ---- Many measurements at once: the same comparison for every numeric column, with Benjamini-Hochberg q-values ------
batch_compare <- function(data, group, cols, alpha = 0.05, test = "auto") {
  out <- lapply(cols, function(cc) {
    d <- data.frame(g = as.character(data[[group]]), v = suppressWarnings(as.numeric(data[[cc]])), stringsAsFactors = FALSE)
    d <- d[!is.na(d$v) & !is.na(d$g) & nzchar(d$g), , drop = FALSE]
    r <- tryCatch(compare_groups(d, "v", "g", alpha, test), error = function(e) conditionMessage(e))
    if (is.character(r)) return(data.frame(column = cc, n = nrow(d), test = NA_character_, stat = NA_real_, p = NA_real_, note = r, stringsAsFactors = FALSE))
    top <- r$describe$group[which.max(r$describe$mean)]; low <- r$describe$group[which.min(r$describe$mean)]
    data.frame(column = cc, n = nrow(d), test = r$omnibus$name, stat = if (is.null(r$omnibus$stat)) NA_real_ else r$omnibus$stat, p = r$omnibus$p, highest = top, lowest = low, note = "", stringsAsFactors = FALSE)
  })
  cols_all <- unique(unlist(lapply(out, names)))
  out <- lapply(out, function(d) { for (m in setdiff(cols_all, names(d))) d[[m]] <- NA_character_; d[cols_all] })
  res <- do.call(rbind, out)
  res$q <- p.adjust(res$p, "BH"); res$significant <- !is.na(res$q) & res$q < alpha
  res[order(res$p, na.last = TRUE), , drop = FALSE]
}

# ---- tools.R ----
# Relationships, curves, qPCR, survival, power and nested units. Base R only. Each wh_* function returns one JSON string.
# Conventions as in the rest of Whiskers: stop with a message in plain words for anything the user can fix.

# ---- helpers ----------------------------------------------------------------------------------------------------
tl_num <- function(x) suppressWarnings(as.numeric(x))
tl_holm <- function(p) p.adjust(p, "holm")
tl_shapiro <- function(r) if (length(r) >= 3 && length(r) <= 5000 && sd(r) > 0) shapiro.test(r)$p.value else NA_real_

# ---- 1. Linear and polynomial regression, correlation, and slopes across groups (ANCOVA) --------------------------
wh_regress_core <- function(x, y, g = NULL, alpha = 0.05, deg = 1) {
  d <- data.frame(x = tl_num(x), y = tl_num(y), stringsAsFactors = FALSE)
  has_g <- !is.null(g) && length(g) == length(x)
  if (has_g) d$g <- as.character(g)
  lost <- sum(is.na(d$x) | is.na(d$y)); d <- d[!is.na(d$x) & !is.na(d$y), , drop = FALSE]
  if (has_g) { d <- d[!is.na(d$g) & nzchar(d$g), , drop = FALSE]; d$g <- factor(d$g) }
  notes <- character(0)
  if (lost > 0) notes <- c(notes, sprintf("%d row(s) with a missing or non-numeric x or y were left out.", lost))
  if (nrow(d) < 4) stop("At least 4 complete pairs of numbers are needed.")
  if (length(unique(d$x)) < 3 && deg > 1) stop("A curved fit needs at least 3 different x values.")
  if (length(unique(d$x)) < 2) stop("x has no variation, so no line can be fitted.")
  if (has_g && nlevels(d$g) < 2) has_g <- FALSE
  if (has_g) {
    deg <- 1
    cnt <- table(d$g)
    if (any(cnt < 3)) stop(sprintf("Every group needs at least 3 points (too few in: %s).", paste(names(cnt)[cnt < 3], collapse = ", ")))
  }
  fx <- function(dd) lm(y ~ poly(x, deg, raw = TRUE), data = dd)
  fit_info <- function(dd) {
    f <- fx(dd); s <- summary(f); ci <- confint(f, level = 1 - alpha)
    nm <- c("Intercept", if (deg == 1) "Slope" else c("x", "x^2")[seq_len(deg)])
    cf <- data.frame(term = nm, estimate = unname(s$coefficients[, 1]), se = unname(s$coefficients[, 2]), t = unname(s$coefficients[, 3]),
                     p = unname(s$coefficients[, 4]), lo = unname(ci[, 1]), hi = unname(ci[, 2]), stringsAsFactors = FALSE)
    xs <- seq(min(dd$x), max(dd$x), length.out = 80); nd <- data.frame(x = xs)
    pc <- predict(f, nd, interval = "confidence", level = 1 - alpha); pp <- predict(f, nd, interval = "prediction", level = 1 - alpha)
    e <- residuals(f); n <- nrow(dd)
    aux <- if (sd(e^2) > 0) summary(lm(e^2 ~ poly(x, deg, raw = TRUE), data = dd))$r.squared else 0
    cook <- cooks.distance(f)
    list(fit = f, n = n, coef = cf, r2 = s$r.squared, adj_r2 = s$adj.r.squared, sigma = s$sigma, df = s$df[2],
         F = unname(s$fstatistic[1]), p = unname(pf(s$fstatistic[1], s$fstatistic[2], s$fstatistic[3], lower.tail = FALSE)),
         shapiro_p = tl_shapiro(e), bp_p = pchisq(n * aux, deg, lower.tail = FALSE),
         curve = data.frame(x = xs, fit = unname(pc[, 1]), lo = unname(pc[, 2]), hi = unname(pc[, 3]), plo = unname(pp[, 2]), phi = unname(pp[, 3])),
         influential = data.frame(x = dd$x[cook > 4 / n], y = dd$y[cook > 4 / n]))
  }
  cor_info <- function(dd) {
    pe <- cor.test(dd$x, dd$y, conf.level = 1 - alpha)
    sp <- suppressWarnings(cor.test(dd$x, dd$y, method = "spearman", exact = FALSE))
    list(pearson = list(r = unname(pe$estimate), lo = pe$conf.int[1], hi = pe$conf.int[2], p = pe$p.value),
         spearman = list(rho = unname(sp$estimate), p = sp$p.value))
  }
  if (!has_g) {
    fi <- fit_info(d); fit <- fi$fit; fi$fit <- NULL
    out <- c(list(kind = "regress", n = nrow(d), deg = deg, alpha = alpha), fi, if (deg == 1) cor_info(d) else NULL)
    out$points <- data.frame(x = d$x, y = d$y)
    if (!is.na(fi$shapiro_p) && fi$shapiro_p < alpha) notes <- c(notes, "The residuals are not normal: the p-values and intervals of the line are approximate. Spearman's rho does not need normality.")
    if (fi$bp_p < alpha) notes <- c(notes, "The spread of the residuals changes with x (Breusch-Pagan): the line is still unbiased, but its p-values and intervals are too optimistic.")
    if (nrow(fi$influential) > 0) notes <- c(notes, sprintf("%d point(s) have a large influence on the fit (Cook's distance > 4/n): check that they are real.", nrow(fi$influential)))
    if (nrow(d) < 10) notes <- c(notes, "With fewer than 10 points the fit is imprecise: read the intervals, not just the p-value.")
    out$notes <- notes; return(out)
  }
  lv <- levels(d$g); per <- list(); rows <- list(); curves <- list()
  for (l in lv) {
    dd <- d[d$g == l, ]; fi <- fit_info(dd); ci <- cor_info(dd)
    rows[[l]] <- data.frame(group = l, n = fi$n, intercept = fi$coef$estimate[1], slope = fi$coef$estimate[2], slope_se = fi$coef$se[2], slope_lo = fi$coef$lo[2],
                            slope_hi = fi$coef$hi[2], slope_p = fi$coef$p[2], r2 = fi$r2, r = ci$pearson$r, stringsAsFactors = FALSE)
    curves[[l]] <- fi$curve
  }
  m_full <- lm(y ~ x * g, data = d); m_add <- lm(y ~ x + g, data = d); m_x <- lm(y ~ x, data = d)
  a1 <- anova(m_add, m_full); a2 <- anova(m_x, m_add)
  sl <- lm(y ~ g + g:x, data = d); b <- coef(sl); V <- vcov(sl); idx <- paste0("g", lv, ":x"); idx[1] <- paste0("g", lv[1], ":x")
  idx <- idx[idx %in% names(b)]
  pr <- NULL
  if (length(idx) == length(lv)) {
    comb <- t(combn(length(lv), 2)); dfr <- sl$df.residual
    df <- vapply(seq_len(nrow(comb)), function(k) { i <- comb[k, 1]; j <- comb[k, 2]; dif <- b[idx[i]] - b[idx[j]]; se <- sqrt(V[idx[i], idx[i]] + V[idx[j], idx[j]] - 2 * V[idx[i], idx[j]])
                                                    c(unname(dif), unname(se), 2 * pt(abs(dif / se), dfr, lower.tail = FALSE)) }, numeric(3))
    pr <- data.frame(a = lv[comb[, 1]], b = lv[comb[, 2]], diff = df[1, ], se = df[2, ], p_adj = tl_holm(df[3, ]), stringsAsFactors = FALSE)
  }
  tab <- do.call(rbind, rows); rownames(tab) <- NULL
  if (any(unlist(lapply(curves, function(c) c$fit)) == Inf)) stop("The fit failed.")
  if (a1$`Pr(>F)`[2] < alpha) notes <- c(notes, "The slopes differ between groups: do not interpret a single common line or the group offset, read each slope.")
  if (min(table(d$g)) < 6) notes <- c(notes, "Some groups have fewer than 6 points: the slope of those groups is imprecise.")
  list(kind = "regress_groups", n = nrow(d), alpha = alpha, groups = tab, curves = curves, points = data.frame(x = d$x, y = d$y, g = as.character(d$g)),
       interaction = list(F = a1$F[2], df1 = a1$Df[2], df2 = a1$Res.Df[2], p = a1$`Pr(>F)`[2]),
       groupeffect = list(F = a2$F[2], df1 = a2$Df[2], df2 = a2$Res.Df[2], p = a2$`Pr(>F)`[2]),
       slope_pairs = pr, notes = notes)
}

# ---- 2. Dose-response: four-parameter log-logistic curve, EC50 with interval, comparison of EC50 between groups -------
# response = bottom + (top - bottom) / (1 + (dose / EC50)^hill);  top = response at dose 0, bottom = response at infinite dose.
dr_formula <- function(k, shared, fixTop, fixBot) {
  a1 <- if (is.na(fixTop)) (if (k > 1) "a1[gi]" else "a1") else sprintf("(%.15g)", fixTop)
  a2 <- if (is.na(fixBot)) (if (k > 1) "a2[gi]" else "a2") else sprintf("(%.15g)", fixBot)
  lh <- if (k > 1) "lh[gi]" else "lh"; le <- if (k > 1 && !shared) "le[gi]" else "le"
  as.formula(sprintf("y ~ %s + (%s - %s) / (1 + (x / exp(%s))^exp(%s))", a2, a1, a2, le, lh), env = environment())
}
dr_starts <- function(d, k, fixTop, fixBot, shared, h0) {
  lv <- levels(d$g); a1 <- a2 <- le <- numeric(k)
  for (i in seq_len(k)) {
    dd <- d[d$g == lv[i], ]; m <- tapply(dd$y, dd$x, mean); xs <- as.numeric(names(m)); o <- order(xs); xs <- xs[o]; m <- as.numeric(m)[o]
    a1[i] <- if (is.na(fixTop)) m[1] else fixTop; a2[i] <- if (is.na(fixBot)) m[length(m)] else fixBot
    if (abs(a1[i] - a2[i]) < 1e-12) a2[i] <- a1[i] - 1
    half <- (a1[i] + a2[i]) / 2; pos <- which(xs > 0); xp <- xs[pos]; mp <- m[pos]
    j <- which.min(abs(mp - half)); le[i] <- log(xp[j])
  }
  st <- list(lh = rep(log(h0), k))
  if (is.na(fixTop)) st$a1 <- a1; if (is.na(fixBot)) st$a2 <- a2
  st$le <- if (shared) mean(le) else le
  st$le <- st$le + 1e-3  # a start of exactly 0 makes nls' numeric derivative vanish (singular gradient)
  if (k == 1) st <- lapply(st, function(v) v[1])
  st
}
dr_fit <- function(d, k, shared = FALSE, fixTop = NA, fixBot = NA) {
  d$gi <- as.integer(d$g); fo <- dr_formula(k, shared, fixTop, fixBot); best <- NULL
  for (h0 in c(1, 2, 0.5, 4)) {
    st <- dr_starts(d, k, fixTop, fixBot, shared, h0)
    f <- try(suppressWarnings(nls(fo, data = d, start = st, control = nls.control(maxiter = 300, minFactor = 1e-9))), silent = TRUE)
    if (inherits(f, "try-error")) {
      lo <- lapply(st, function(v) rep(-Inf, length(v))); up <- lapply(st, function(v) rep(Inf, length(v)))
      lo$lh <- rep(-5, length(st$lh)); up$lh <- rep(5, length(st$lh))
      f <- try(suppressWarnings(nls(fo, data = d, start = st, algorithm = "port", lower = unlist(lo), upper = unlist(up), control = nls.control(maxiter = 500))), silent = TRUE)
    }
    if (!inherits(f, "try-error") && (is.null(best) || deviance(f) < deviance(best) - 1e-12)) best <- f
  }
  if (is.null(best)) stop("The curve could not be fitted. The data may not follow a sigmoid shape (try more doses, or fix the top or bottom of the curve).")
  best
}
wh_dose_core <- function(x, y, g = NULL, alpha = 0.05, fixTop = NA, fixBot = NA, ref = NULL) {
  d <- data.frame(x = tl_num(x), y = tl_num(y), g = if (!is.null(g) && length(g) == length(x)) as.character(g) else "all", stringsAsFactors = FALSE)
  lost <- sum(is.na(d$x) | is.na(d$y) | is.na(d$g)); d <- d[!is.na(d$x) & !is.na(d$y) & !is.na(d$g) & nzchar(d$g), ]
  if (any(d$x < 0)) stop("Doses cannot be negative.")
  fixTop <- tl_num(fixTop); fixBot <- tl_num(fixBot)
  d$g <- factor(d$g); k <- nlevels(d$g); lv <- levels(d$g); notes <- character(0)
  if (lost > 0) notes <- c(notes, sprintf("%d row(s) with a missing dose or response were left out.", lost))
  npar <- 4 - !is.na(fixTop) - !is.na(fixBot)
  for (l in lv) { dd <- d[d$g == l, ]
    if (length(unique(dd$x[dd$x > 0])) < npar) stop(sprintf("'%s' needs more than %d different positive doses to fit the curve.", l, npar - 1))
    if (nrow(dd) <= npar) stop(sprintf("'%s' has too few measurements (%d) for a curve with %d parameters.", l, nrow(dd), npar)) }
  full <- dr_fit(d, k, FALSE, fixTop, fixBot)
  cf <- coef(full); s <- summary(full)$coefficients; dfr <- df.residual(full); tq <- qt(1 - alpha / 2, dfr)
  ci <- suppressMessages(try(suppressWarnings(confint(full, level = 1 - alpha)), silent = TRUE)); prof <- !inherits(ci, "try-error") && !is.null(ci)
  pick <- function(nm, i) if (k == 1) nm else paste0(nm, i)
  get <- function(nm, i) { key <- if (k == 1) nm else paste0(nm, i); if (key %in% names(cf)) unname(cf[key]) else NA_real_ }
  getse <- function(nm, i) { key <- if (k == 1) nm else paste0(nm, i); if (key %in% rownames(s)) s[key, 2] else NA_real_ }
  getci <- function(nm, i) { key <- if (k == 1) nm else paste0(nm, i); e <- get(nm, i); se <- getse(nm, i)
    if (prof && key %in% rownames(ci) && all(is.finite(ci[key, ]))) c(ci[key, 1], ci[key, 2]) else c(e - tq * se, e + tq * se) }
  rows <- list(); curves <- list()
  for (i in seq_len(k)) {
    dd <- d[d$g == lv[i], ]; le <- get("le", i); lh <- get("lh", i)
    a1 <- if (is.na(fixTop)) get("a1", i) else fixTop; a2 <- if (is.na(fixBot)) get("a2", i) else fixBot
    ec <- getci("le", i); fit_i <- a2 + (a1 - a2) / (1 + (dd$x / exp(le))^exp(lh)); rss <- sum((dd$y - fit_i)^2); tss <- sum((dd$y - mean(dd$y))^2)
    rows[[i]] <- data.frame(group = lv[i], n = nrow(dd), top = a1, bottom = a2, hill = exp(lh), ec50 = exp(le), ec50_lo = exp(ec[1]), ec50_hi = exp(ec[2]),
                            log_ec50 = le, se_log_ec50 = getse("le", i), r2 = if (tss > 0) 1 - rss / tss else NA_real_, rss = rss, stringsAsFactors = FALSE)
    pos <- dd$x[dd$x > 0]; xs <- exp(seq(log(min(pos)), log(max(pos)), length.out = 120)); if (any(dd$x == 0)) xs <- c(min(pos) / 10, xs)
    curves[[lv[i]]] <- data.frame(x = xs, y = a2 + (a1 - a2) / (1 + (xs / exp(le))^exp(lh)))
    if (exp(le) < min(pos) || exp(le) > max(pos)) notes <- c(notes, sprintf("The EC50 of '%s' lies outside the doses tested: it is an extrapolation and not reliable.", lv[i]))
  }
  tab <- do.call(rbind, rows); rownames(tab) <- NULL
  out <- list(kind = "dose", alpha = alpha, groups = tab, curves = curves, points = data.frame(x = d$x, y = d$y, g = as.character(d$g)), df = dfr,
              sigma = summary(full)$sigma, ci_method = if (prof) "profile likelihood" else "Wald (profile failed)", params = npar, fixed_top = if (is.na(fixTop)) NULL else fixTop, fixed_bottom = if (is.na(fixBot)) NULL else fixBot)
  if (!prof) notes <- c(notes, "The profile-likelihood interval could not be computed, so Wald intervals are shown (less accurate with few points).")
  if (k >= 2) {
    red <- try(dr_fit(d, k, TRUE, fixTop, fixBot), silent = TRUE)
    if (!inherits(red, "try-error")) {
      r1 <- deviance(red); r0 <- deviance(full); d1 <- df.residual(red) - dfr; Fv <- ((r1 - r0) / d1) / (r0 / dfr)
      out$same_ec50 <- list(F = Fv, df1 = d1, df2 = dfr, p = pf(Fv, d1, dfr, lower.tail = FALSE))
    }
    V <- vcov(full); refl <- if (!is.null(ref) && length(ref) && ref %in% lv) ref else lv[1]; ri <- match(refl, lv); key <- function(i) paste0("le", i)
    pr <- lapply(setdiff(seq_len(k), ri), function(i) { dif <- cf[key(i)] - cf[key(ri)]; se <- sqrt(V[key(i), key(i)] + V[key(ri), key(ri)] - 2 * V[key(i), key(ri)])
      data.frame(group = lv[i], ref = refl, ratio = unname(exp(dif)), lo = unname(exp(dif - tq * se)), hi = unname(exp(dif + tq * se)), p = 2 * pt(abs(dif / se), dfr, lower.tail = FALSE), stringsAsFactors = FALSE) })
    pr <- do.call(rbind, pr); pr$p_adj <- tl_holm(pr$p); out$ratios <- pr
  }
  out$notes <- notes; out
}

# ---- 3. qPCR: relative expression by the delta-delta-Ct method (efficiency-corrected), tests on the log2 scale ---------
# Per sample and gene the technical replicates are averaged. Expression on the log2 scale = -(log2(E_gene) * Ct_gene - mean over references of log2(E_ref) * Ct_ref).
wh_qpcr_core <- function(sample, group, gene, ct, refs, control, eff = NULL, alpha = 0.05, cutoff = NA, test = "auto") {
  d <- data.frame(sample = as.character(sample), group = as.character(group), gene = as.character(gene), raw = as.character(ct), stringsAsFactors = FALSE)
  d$ct <- tl_num(d$raw); notes <- character(0)
  und <- is.na(d$ct); cutoff <- tl_num(cutoff); if (!is.na(cutoff) && cutoff <= 0) cutoff <- NA  # a cutoff of 0 or less means "none"
  hi <- if (is.na(cutoff)) rep(FALSE, nrow(d)) else (!und & d$ct > cutoff)
  if (any(und)) notes <- c(notes, sprintf("%d well(s) without a numeric Ct (undetermined or empty) were treated as missing.", sum(und)))
  if (any(hi)) notes <- c(notes, sprintf("%d well(s) with Ct above %s were treated as missing.", sum(hi), format(cutoff)))
  d$ct[hi] <- NA; d <- d[!is.na(d$ct) & nzchar(d$sample) & nzchar(d$group) & nzchar(d$gene), ]
  refs <- unique(refs[nzchar(refs)]); if (!length(refs)) stop("Choose at least one reference gene.")
  genes <- sort(unique(d$gene)); miss <- setdiff(refs, genes); if (length(miss)) stop(sprintf("Reference gene not found in the data: %s.", paste(miss, collapse = ", ")))
  targets <- setdiff(genes, refs); if (!length(targets)) stop("There are no target genes besides the reference gene(s).")
  if (!(control %in% d$group)) stop("The control group was not found among the groups.")
  E <- setNames(rep(2, length(genes)), genes)
  if (length(eff)) { for (nm in names(eff)) if (nm %in% genes) { e <- tl_num(eff[[nm]]); if (is.na(e) || e < 1.2 || e > 2.5) stop(sprintf("The efficiency of %s must be between 1.2 and 2.5 (2 = 100%%).", nm)); E[nm] <- e } }
  dm <- aggregate(ct ~ sample + group + gene, data = d, FUN = mean); dm$lq <- -log2(E[dm$gene]) * dm$ct
  smp <- unique(dm[, c("sample", "group")]); if (anyDuplicated(smp$sample)) stop("A sample appears in more than one group: sample names must be unique within the whole table.")
  refm <- dm[dm$gene %in% refs, ]; cntr <- tapply(refm$gene, refm$sample, function(v) length(unique(v)))
  ok <- names(cntr)[cntr == length(refs)]; dropped <- setdiff(smp$sample, ok)
  if (length(dropped)) notes <- c(notes, sprintf("%d sample(s) lack a valid Ct for every reference gene and were left out: %s.", length(dropped), paste(head(dropped, 6), collapse = ", ")))
  refnorm <- tapply(refm$lq[refm$sample %in% ok], refm$sample[refm$sample %in% ok], mean)
  # reference-gene check: do the references differ between groups?
  refcheck <- lapply(refs, function(r) { z <- dm[dm$gene == r, ]; p <- if (nlevels(factor(z$group)) > 1 && nrow(z) > 3) tryCatch(oneway.test(ct ~ factor(group), data = z)$p.value, error = function(e) NA_real_) else NA_real_
    data.frame(gene = r, n = nrow(z), mean_ct = mean(z$ct), sd_ct = sd(z$ct), p_groups = p, stringsAsFactors = FALSE) })
  refcheck <- do.call(rbind, refcheck)
  if (any(!is.na(refcheck$p_groups) & refcheck$p_groups < alpha)) notes <- c(notes, "A reference gene differs between groups (see the table): it is not stable under your treatment, so the fold changes may be biased. Choose a different reference gene or use several.")
  res <- list(); allp <- c(); plots <- list(); tab <- list()
  for (tg in targets) {
    z <- dm[dm$gene == tg & dm$sample %in% ok, ]; z$y <- z$lq - unname(refnorm[z$sample]); z$dct <- -z$y
    cnt <- table(z$group); if (!(control %in% names(cnt))) { notes <- c(notes, sprintf("%s: no usable control samples, skipped.", tg)); next }
    if (any(cnt < 2)) { notes <- c(notes, sprintf("%s: every group needs at least 2 samples (too few in %s), skipped.", tg, paste(names(cnt)[cnt < 2], collapse = ", "))); next }
    cg <- tryCatch(compare_groups(data.frame(y = z$y, g = z$group, stringsAsFactors = FALSE), "y", "g", alpha, test, control = if (nlevels(factor(z$group)) > 2) control else NULL), error = function(e) NULL)
    if (is.null(cg)) { notes <- c(notes, sprintf("%s: the test could not be computed (no variation?), skipped.", tg)); next }
    m0 <- mean(z$y[z$group == control]); v0 <- var(z$y[z$group == control]); n0 <- sum(z$group == control)
    for (gp in setdiff(sort(unique(z$group)), control)) {
      yy <- z$y[z$group == gp]; n1 <- length(yy); dif <- mean(yy) - m0; se <- sqrt(var(yy) / n1 + v0 / n0)
      df <- if (se > 0) se^4 / ((var(yy) / n1)^2 / (n1 - 1) + (v0 / n0)^2 / (n0 - 1)) else NA_real_; tq <- qt(1 - alpha / 2, df)
      pr <- cg$pairs; p <- if (nlevels(factor(z$group)) == 2) pr$p_adj[1] else pr$p_adj[pr$a == gp & pr$b == control]
      tab[[length(tab) + 1]] <- data.frame(gene = tg, group = gp, n = n1, n_control = n0, mean_dct = -mean(yy), sem_dct = sd(yy) / sqrt(n1), ddct = -dif, log2fc = dif, fold = 2^dif, fold_lo = 2^(dif - tq * se), fold_hi = 2^(dif + tq * se), p = p, stringsAsFactors = FALSE)
    }
    res[[tg]] <- list(test = cg$omnibus$name, p = cg$omnibus$p, posthoc = cg$posthoc_method, normal = cg$assumptions$normal)
    zz <- z; zz$fc <- 2^(z$y - m0); plots[[tg]] <- data.frame(group = zz$group, fold = zz$fc, stringsAsFactors = FALSE)
  }
  if (!length(tab)) stop("Nothing could be analysed. Check the sample, group, gene and Ct columns.")
  tab <- do.call(rbind, tab); tab$q <- p.adjust(tab$p, "BH"); rownames(tab) <- NULL
  gtab <- data.frame(gene = names(res), test = vapply(res, function(r) r$test, ""), p = vapply(res, function(r) r$p, 0), posthoc = vapply(res, function(r) r$posthoc, ""), stringsAsFactors = FALSE)
  rownames(gtab) <- NULL
  list(kind = "qpcr", alpha = alpha, control = control, refs = refs, targets = names(res), table = tab, tests = gtab, refcheck = refcheck, plot = plots,
       efficiency = as.list(E[genes]), notes = notes, n_samples = length(ok))
}

# ---- 4. Survival / time-to-event: Kaplan-Meier, log-rank, medians -------------------------------------------------------
km_fit <- function(time, event, alpha = 0.05) {
  o <- order(time); time <- time[o]; event <- event[o]; ut <- sort(unique(time[event == 1])); n <- length(time)
  z <- qnorm(1 - alpha / 2); S <- 1; vg <- 0; rows <- list(data.frame(time = 0, n_risk = n, n_event = 0, surv = 1, lo = 1, hi = 1))
  for (t in ut) {
    nr <- sum(time >= t); d <- sum(time == t & event == 1); S <- S * (1 - d / nr); vg <- vg + if (nr > d) d / (nr * (nr - d)) else Inf
    if (S > 0 && S < 1 && is.finite(vg)) { se <- sqrt(vg) / abs(log(S)); lo <- S^exp(z * se); hi <- S^exp(-z * se) } else { lo <- S; hi <- S }
    rows[[length(rows) + 1]] <- data.frame(time = t, n_risk = nr, n_event = d, surv = S, lo = lo, hi = hi)
  }
  do.call(rbind, rows)
}
km_median <- function(k) {
  # smallest time with S <= 0.5; when S equals 0.5 exactly over an interval the median is the midpoint of that interval (the survfit convention)
  w <- function(v, mid = FALSE) {
    i <- which(v <= 0.5 + 1e-9); if (!length(i)) return(NA_real_); i <- min(i)
    if (mid && abs(v[i] - 0.5) < 1e-9) { j <- which(v < 0.5 - 1e-9 & k$time > k$time[i]); if (length(j)) return((k$time[i] + k$time[min(j)]) / 2) }
    k$time[i]
  }
  c(med = w(k$surv, TRUE), lo = w(k$lo), hi = w(k$hi))   # the lower band reaches 0.5 first: it gives the lower limit of the median
}
logrank <- function(time, event, g) {
  g <- factor(g); lv <- levels(g); K <- length(lv); ut <- sort(unique(time[event == 1])); O <- E <- numeric(K); V <- matrix(0, K, K)
  for (t in ut) {
    atr <- time >= t; N <- sum(atr); D <- sum(time == t & event == 1); nk <- vapply(lv, function(l) sum(atr & g == l), 0); dk <- vapply(lv, function(l) sum(time == t & event == 1 & g == l), 0)
    O <- O + dk; E <- E + D * nk / N
    if (N > 1) V <- V + D * (N - D) / (N - 1) * (diag(nk / N, K) - outer(nk, nk) / N^2)
  }
  idx <- seq_len(K - 1); dif <- (O - E)[idx]; Vs <- V[idx, idx, drop = FALSE]
  chi <- as.numeric(t(dif) %*% solve(Vs, dif)); list(chi2 = chi, df = K - 1, p = pchisq(chi, K - 1, lower.tail = FALSE), O = O, E = E)
}
wh_survival_core <- function(time, event, g = NULL, alpha = 0.05, ref = NULL) {
  d <- data.frame(t = tl_num(time), e = tl_num(event), g = if (!is.null(g) && length(g) == length(time)) as.character(g) else "all", stringsAsFactors = FALSE)
  lost <- sum(is.na(d$t) | is.na(d$e) | is.na(d$g)); d <- d[!is.na(d$t) & !is.na(d$e) & !is.na(d$g) & nzchar(d$g), ]; notes <- character(0)
  if (lost > 0) notes <- c(notes, sprintf("%d row(s) with a missing time or event were left out.", lost))
  if (any(d$t < 0)) stop("Times cannot be negative.")
  if (!all(d$e %in% c(0, 1))) stop("The event column must be 1 (event happened) or 0 (censored).")
  d$g <- factor(d$g); lv <- levels(d$g); K <- length(lv)
  if (sum(d$e) < 1) stop("There are no events (all observations are censored), so there is nothing to estimate.")
  cnt <- table(d$g); if (any(cnt < 2)) notes <- c(notes, sprintf("Some groups have fewer than 2 subjects (%s).", paste(names(cnt)[cnt < 2], collapse = ", ")))
  curves <- list(); rows <- list(); tmax <- max(d$t)
  for (l in lv) { dd <- d[d$g == l, ]; k <- km_fit(dd$t, dd$e, alpha); m <- km_median(k)
    last <- max(dd$t); if (max(k$time) < last) k <- rbind(k, data.frame(time = last, n_risk = sum(dd$t >= last), n_event = 0, surv = tail(k$surv, 1), lo = tail(k$lo, 1), hi = tail(k$hi, 1)))
    curves[[l]] <- k; cens <- dd[dd$e == 0, ]
    rows[[l]] <- data.frame(group = l, n = nrow(dd), events = sum(dd$e), censored = sum(dd$e == 0), median = m[["med"]], median_lo = m[["lo"]], median_hi = m[["hi"]], stringsAsFactors = FALSE)
    curves[[l]] <- list(steps = k, censored = data.frame(time = cens$t, surv = vapply(cens$t, function(tt) { kk <- k[k$time <= tt, ]; tail(kk$surv, 1) }, 0))) }
  tab <- do.call(rbind, rows); rownames(tab) <- NULL
  out <- list(kind = "survival", alpha = alpha, groups = tab, curves = curves, tmax = tmax)
  tt <- seq(0, tmax, length.out = 6); out$risk <- list(times = tt, groups = setNames(lapply(lv, function(l) vapply(tt, function(x) sum(d$t[d$g == l] >= x), 0)), lv))
  if (K >= 2) {
    lr <- logrank(d$t, d$e, d$g); out$logrank <- list(chi2 = lr$chi2, df = lr$df, p = lr$p, observed = lr$O, expected = lr$E)
    if (K > 2) {
      cb <- t(combn(K, 2)); pw <- vapply(seq_len(nrow(cb)), function(i) { s <- d[d$g %in% lv[cb[i, ]], ]; logrank(s$t, s$e, droplevels(s$g))$p }, 0)
      pairs <- data.frame(a = lv[cb[, 1]], b = lv[cb[, 2]], p = pw, p_adj = tl_holm(pw), stringsAsFactors = FALSE); out$pairs <- pairs
      out$letters <- as.list(cld_letters(pairs_to_matrix(pairs, lv), alpha))
    }
    if (lr$p < alpha) notes <- c(notes, "The log-rank test compares whole curves, not medians: it is most powerful when the curves do not cross.")
  }
  if (any(is.na(tab$median))) notes <- c(notes, "Some groups never reach 50% events, so their median survival cannot be estimated.")
  out$notes <- notes; out
}

# ---- 5. Power and sample size ------------------------------------------------------------------------------------------
# kind: t2 (two independent groups), t1 (paired / one sample), anova (k groups, effect size f), prop (two proportions), corr (correlation r).
# Give two of n (per group), power, effect; the missing one is solved. effect = Cohen's d, f, or r; for prop give p1 and p2 instead.
pw_fun <- function(kind, n, effect, alpha, k, sides, p1, p2) {
  if (kind == "t2" || kind == "t1") return(power.t.test(n = n, delta = effect, sd = 1, sig.level = alpha, strict = TRUE, type = if (kind == "t2") "two.sample" else "one.sample", alternative = if (sides == 1) "one.sided" else "two.sided")$power)
  if (kind == "anova") return(power.anova.test(groups = k, n = n, between.var = effect^2 * k / (k - 1), within.var = 1, sig.level = alpha)$power)
  if (kind == "prop") return(power.prop.test(n = n, p1 = p1, p2 = p2, sig.level = alpha, strict = TRUE, alternative = if (sides == 1) "one.sided" else "two.sided")$power)
  if (kind == "corr") { za <- qnorm(1 - alpha / sides); dl <- atanh(effect) * sqrt(n - 3); return(pnorm(dl - za) + (if (sides == 2) pnorm(-dl - za) else 0)) }
  stop("Unknown calculation.")
}
wh_power_core <- function(kind, n = NA, power = NA, effect = NA, alpha = 0.05, k = 2, sides = 2, p1 = NA, p2 = NA) {
  n <- tl_num(n); power <- tl_num(power); effect <- tl_num(effect); p1 <- tl_num(p1); p2 <- tl_num(p2); k <- as.integer(k); notes <- character(0)
  if (!is.finite(alpha) || alpha <= 0 || alpha >= 0.5) stop("The significance level must be between 0 and 0.5.")
  if (kind == "prop") { if (is.na(p1) || is.na(p2) || p1 <= 0 || p1 >= 1 || p2 <= 0 || p2 >= 1) stop("Both proportions must be strictly between 0 and 1."); if (p1 == p2) stop("The two proportions are identical: there is no effect to detect."); effect <- abs(p1 - p2) }
  if (kind == "anova" && (is.na(k) || k < 2)) stop("An ANOVA needs at least 2 groups.")
  if (kind != "prop" && !is.na(effect) && effect <= 0) stop("The effect size must be larger than 0.")
  if (kind == "corr" && !is.na(effect) && effect >= 1) stop("A correlation must be below 1.")
  if (!is.na(power) && (power <= alpha || power >= 1)) stop("The power must be between the significance level and 1.")
  miss <- c(n = is.na(n), power = is.na(power), effect = is.na(effect)); if (kind == "prop") miss["effect"] <- FALSE
  if (sum(miss) != 1) stop("Leave exactly one of sample size, power and effect size empty: that is the one that will be calculated.")
  solve_what <- names(miss)[miss]
  nmin <- if (kind == "corr") 4 else 2
  f_pow <- function(nn, ee = effect) pw_fun(kind, nn, ee, alpha, k, sides, p1, p2)
  if (solve_what == "power") { if (n < nmin) stop(sprintf("The sample size must be at least %d.", nmin)); power <- f_pow(n) }
  if (solve_what == "n") {
    g <- function(nn) f_pow(nn) - power; lo <- nmin + 1e-6; hi <- 1e6
    if (g(lo) >= 0) n <- nmin else n <- uniroot(g, c(lo, hi), tol = 1e-10, extendInt = "no")$root
  }
  if (solve_what == "effect") {
    if (n < nmin) stop(sprintf("The sample size must be at least %d.", nmin))
    g <- function(ee) f_pow(n, ee) - power; hi <- if (kind == "corr") 0.999999 else 50
    effect <- if (g(1e-6) >= 0) 0 else if (g(hi) < 0) stop("This power cannot be reached with this sample size.") else uniroot(g, c(1e-6, hi), tol = 1e-12)$root
  }
  n_up <- ceiling(n - 1e-9); pw_n <- f_pow(n_up)
  nmax <- max(20, ceiling(n_up * 2)); ns <- unique(round(seq(nmin, nmax, length.out = 60))); ns <- ns[ns >= nmin]
  curve <- data.frame(n = ns, power = vapply(ns, f_pow, 0))
  refs <- NULL
  if (kind == "t2" || kind == "t1") ef <- c(small = 0.2, medium = 0.5, large = 0.8) else if (kind == "anova") ef <- c(small = 0.1, medium = 0.25, large = 0.4) else if (kind == "corr") ef <- c(small = 0.1, medium = 0.3, large = 0.5) else ef <- NULL
  if (!is.null(ef) && !is.na(power)) refs <- data.frame(label = names(ef), effect = unname(ef), n = vapply(ef, function(e) { g <- function(nn) pw_fun(kind, nn, e, alpha, k, sides, p1, p2) - power; if (g(nmin + 1e-6) >= 0) nmin else ceiling(uniroot(g, c(nmin + 1e-6, 1e6), tol = 1e-10)$root - 1e-9) }, 0), stringsAsFactors = FALSE)
  if (kind == "anova") notes <- c(notes, "n is per group. Cohen's f: 0.1 small, 0.25 medium, 0.4 large.")
  if (kind == "t2") notes <- c(notes, "n is per group. d = difference of means / standard deviation.")
  if (kind == "t1") notes <- c(notes, "n is the number of pairs (paired test) or of observations (one sample). d = mean difference / standard deviation of the differences.")
  if (kind == "corr") notes <- c(notes, "n is the number of pairs. Fisher z approximation (G*Power gives the same within one unit).")
  if (kind == "prop") notes <- c(notes, "n is per group, normal approximation (as R's power.prop.test).")
  notes <- c(notes, "Plan for dropouts: if you expect to lose a fraction f of subjects, divide n by (1 - f).")
  list(kind = "power", test = kind, solved = solve_what, n = n, n_up = n_up, power = if (solve_what == "n") pw_n else power, power_exact = pw_n, effect = effect, alpha = alpha, k = k, sides = sides, p1 = p1, p2 = p2,
       curve = curve, refs = refs, notes = notes)
}

# ---- 6. Experimental units: average repeated measurements (leaves, wells, plants in a pot) before comparing groups -------
collapse_units <- function(d, y = "y", group = "g", unit = "u", group2 = NULL) {
  keys <- c(group, group2); u <- as.character(d[[unit]]); bad <- is.na(u) | !nzchar(u)
  if (any(bad)) stop(sprintf("%d row(s) have no value in the experimental-unit column.", sum(bad)))
  lab <- do.call(paste, c(lapply(keys, function(k) as.character(d[[k]])), sep = " | "))
  chk <- tapply(lab, u, function(v) length(unique(v)))
  if (any(chk > 1)) stop(sprintf("Each experimental unit must belong to a single group, but '%s' appears in more than one. Give units unique names (for example pot 1-A, pot 1-B).", names(chk)[chk > 1][1]))
  a <- aggregate(d[[y]], by = c(setNames(list(u), "unit"), setNames(lapply(keys, function(k) d[[k]]), keys)), FUN = function(v) mean(v, na.rm = TRUE))
  names(a)[names(a) == "x"] <- y
  a[is.finite(a[[y]]), , drop = FALSE]
}

# ---- plots.R ----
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
