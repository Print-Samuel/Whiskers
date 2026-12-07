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
