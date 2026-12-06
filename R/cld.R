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
