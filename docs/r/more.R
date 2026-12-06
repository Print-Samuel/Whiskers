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
