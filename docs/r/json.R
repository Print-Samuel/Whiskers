# Minimal JSON writer in base R (the page reads results with JSON.parse). Not part of the downloadable whiskers.R.
wh_json <- function(x) {
  esc <- function(s) {
    s <- enc2utf8(as.character(s)); s <- gsub("\\", "\\\\", s, fixed = TRUE); s <- gsub("\"", "\\\"", s, fixed = TRUE)
    s <- gsub("\n", "\\n", s, fixed = TRUE); s <- gsub("\r", "\\r", s, fixed = TRUE); s <- gsub("\t", "\\t", s, fixed = TRUE)
    s <- gsub("[\001-\037]", "", s); paste0("\"", s, "\"")
  }
  atom <- function(v) {
    if (is.factor(v)) v <- as.character(v)
    if (is.character(v)) { r <- rep("null", length(v)); ok <- !is.na(v); r[ok] <- esc(v[ok]); return(r) }
    if (is.logical(v)) return(ifelse(is.na(v), "null", ifelse(v, "true", "false")))
    v <- as.numeric(v); ifelse(is.na(v) | !is.finite(v), "null", sprintf("%.15g", v))
  }
  if (is.null(x)) return("null")
  if (is.data.frame(x)) {   # column-wise and vectorised: row-by-row is far too slow for thousands of pairwise rows
    if (nrow(x) == 0) return("[]")
    keys <- vapply(names(x), esc, ""); cols <- lapply(x, atom)
    rows <- do.call(paste, c(unname(Map(function(k, v) paste0(k, ":", v), keys, cols)), sep = ","))
    return(paste0("[", paste0("{", rows, "}", collapse = ","), "]"))
  }
  if (is.list(x)) {
    nm <- names(x)
    if (!is.null(nm) && all(nzchar(nm))) return(paste0("{", paste0(vapply(nm, esc, ""), ":", vapply(x, wh_json, ""), collapse = ","), "}"))
    return(paste0("[", paste(vapply(x, wh_json, ""), collapse = ","), "]"))
  }
  v <- atom(x)
  if (!is.null(names(x))) return(paste0("{", paste0(vapply(names(x), esc, ""), ":", v, collapse = ","), "}"))
  if (length(v) == 1) return(unname(v))
  paste0("[", paste(v, collapse = ","), "]")
}
