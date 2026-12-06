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
