// Small multiples for two-factor designs: one panel per level of factor B, bars (mean ± SEM) and points for each level of factor A, one shared y axis.
import { PALS, DEFAULT_STYLE } from './charts.js';
import { niceTicks } from './tplot.js';
const FONT = 'Inter, Helvetica, Arial, sans-serif';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function drawFacet(M, o) {
  const ST = { ...DEFAULT_STYLE, ...(o.style || {}) }, dec = o.lang !== 'en', f = v => { const s = String(+v.toPrecision(4)); return dec ? s.replace('.', ',') : s; }, FS = ST.font;
  const A = M.levelsA, B = M.levelsB, byKey = Object.fromEntries(M.groups.map(g => [g.key, g])), pal = PALS[ST.palette] || PALS.whiskers;
  const col = (a, i) => (ST.colors && ST.colors[a]) || pal[i % pal.length];
  const all = M.groups.flatMap(g => g.vals), mean = a => a.reduce((s, x) => s + x, 0) / a.length;
  const sem = a => a.length > 1 ? Math.sqrt(a.reduce((s, x) => s + (x - mean(a)) ** 2, 0) / (a.length - 1) / a.length) : 0;
  let lo = Math.min(...all, 0), hi = Math.max(...all); if (hi === lo) hi = lo + 1; const pad = (hi - lo) * 0.06, ticks = niceTicks(lo >= 0 ? 0 : lo - pad, hi + pad, 5), y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const W = ST.width || 640, cols = Math.min(B.length, W < 560 ? 2 : 3), rows = Math.ceil(B.length / cols), ML = Math.max(62, Math.round(FS * 1.1) + 3 + 40), MR = 16, MT = ST.title ? 44 : 22, gap = 14, ph = Math.round(ST.height * 0.52), pw = (W - ML - MR - gap * (cols - 1)) / cols, pm = 30;
  const lab = a => { const t = `${M.nameA}: ${a}`; return t.length > 30 ? t.slice(0, 29) + '…' : t; }, lrow = FS + 12, leg = []; let lx0 = ML, lr = 0;   // legend wraps onto more lines instead of running off the picture
  A.forEach((a, ai) => { const w = 18 + lab(a).length * FS * 0.6 + 14; if (lx0 + w > W - MR && lx0 > ML) { lx0 = ML; lr++; } leg.push({ a, ai, x: lx0, r: lr }); lx0 += w; });
  const legendH = (lr + 1) * lrow + 4;
  const H = MT + rows * (ph + pm + 24) + legendH + 12, sy = (v, top) => top + ph - Math.min(1, Math.max(0, (v - y0) / (y1 - y0))) * ph;   // a fixed y range never draws outside its panel
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="chart" font-family="${FONT}"><rect width="${W}" height="${H}" fill="#fff"/>`;
  if (ST.title) s += `<text x="${W / 2}" y="22" text-anchor="middle" font-size="${FS + 3}" font-weight="700" fill="#111">${esc(ST.title)}</text>`;
  s += `<text transform="translate(${Math.max(15, Math.round(FS * 1.1) + 3)} ${MT + (rows * (ph + pm + 24)) / 2}) rotate(-90)" text-anchor="middle" font-size="${FS}" font-weight="600" fill="#111">${esc(M.ylab)}</text>`;
  B.forEach((b, bi) => {
    const r = Math.floor(bi / cols), c = bi % cols, left = ML + c * (pw + gap), top = MT + r * (ph + pm + 24) + 18, step = pw / A.length, bw = Math.min(46, step * 0.6);
    s += `<text x="${left + pw / 2}" y="${top - 6}" text-anchor="middle" font-size="${FS + 1}" font-weight="700" fill="#111">${esc(M.nameB)}: ${esc(b)}</text>`;
    ticks.forEach(t => { s += `<line x1="${left}" x2="${left + pw}" y1="${sy(t, top)}" y2="${sy(t, top)}" stroke="#ececec"/>`; if (c === 0) s += `<text x="${left - 7}" y="${sy(t, top) + 4}" text-anchor="end" font-size="${FS - 1}" fill="#444">${f(t)}</text>`; });
    s += `<line x1="${left}" x2="${left}" y1="${top}" y2="${top + ph}" stroke="#222"/><line x1="${left}" x2="${left + pw}" y1="${top + ph}" y2="${top + ph}" stroke="#222"/>`;
    A.forEach((a, ai) => {
      const g = byKey[a + ' | ' + b], x = left + step * (ai + 0.5); s += `<text x="${x}" y="${top + ph + 16}" text-anchor="middle" font-size="${FS - 1}" fill="#222">${esc(a.length > 12 ? a.slice(0, 11) + '…' : a)}</text>`;
      if (!g || !g.vals.length) return; const m = mean(g.vals), e = sem(g.vals), k = col(a, ai), tp = [`${a} · ${b}`, `n = ${g.vals.length}`, `mean = ${f(m)}`, `SEM = ${f(e)}`];
      s += `<rect x="${x - bw / 2}" y="${Math.min(sy(m, top), sy(0 > y0 ? 0 : y0, top))}" width="${bw}" height="${Math.abs(sy(m, top) - sy(0 > y0 ? 0 : y0, top))}" rx="3" fill="${k}" fill-opacity="0.35" stroke="${k}" stroke-width="1.5" data-tip="${esc(tp.join('\n'))}" data-g="${esc(a)}"/>`;
      s += `<line x1="${x}" x2="${x}" y1="${sy(m - e, top)}" y2="${sy(m + e, top)}" stroke="#111" stroke-width="1.4"/><line x1="${x - 5}" x2="${x + 5}" y1="${sy(m - e, top)}" y2="${sy(m - e, top)}" stroke="#111"/><line x1="${x - 5}" x2="${x + 5}" y1="${sy(m + e, top)}" y2="${sy(m + e, top)}" stroke="#111"/>`;
      g.vals.forEach((v, j) => { if (v < y0 || v > y1) return; const jx = ((j * 0.6180339) % 1 - 0.5) * bw * 0.7; s += `<circle cx="${x + jx}" cy="${sy(v, top)}" r="${3.2 * ST.psize / 4.2}" fill="${k}" stroke="#fff" stroke-width="0.8" data-tip="${esc(`${a} · ${b}\n${f(v)}`)}" data-g="${esc(a)}"/>`; });
    });
  });
  leg.forEach(({ a, ai, x, r }) => { const ly = H - legendH + 10 + r * lrow; s += `<rect x="${x}" y="${ly - 9}" width="12" height="12" rx="3" fill="${col(a, ai)}"/><text x="${x + 18}" y="${ly + 1}" font-size="${FS}" fill="#222">${esc(lab(a))}</text>`; });
  return s + '</svg>';
}
