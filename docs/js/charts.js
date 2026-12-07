// Interactive charts, drawn as plain SVG. Every mark carries data-tip (what you are looking at) and data-g (its group).
// Presentation attributes are inline so a downloaded SVG looks the same without the page's CSS.
export const PALS = {
  whiskers: ['#e8112d', '#0a0a0a', '#f59e0b', '#2563eb', '#16a34a', '#7c3aed', '#0891b2', '#db2777', '#65a30d', '#ea580c'],
  okabe: ['#E69F00', '#56B4E9', '#009E73', '#D55E00', '#0072B2', '#CC79A7', '#F0E442', '#000000'],
  soft: ['#f28b82', '#fbbc04', '#81c995', '#78d9ec', '#aecbfa', '#d7aefb', '#fdcfe8', '#c4c7c5'],
  mono: ['#0a0a0a', '#4b4b50', '#7a7a82', '#a3a3ab', '#c9c9cf', '#e4e4e7']
};
export const DEFAULT_STYLE = { title: '', ptColor: '#e8112d', fill: '#f2f2f2', palette: 'whiskers', psize: 4.2, popacity: 1, font: 12, height: 420, ymin: null, ymax: null, grid: true, letters: true, mean: true, marks: 'letters', preset: 'screen', width: 640, mm: null };
const FONT = 'Inter, Helvetica, Arial, sans-serif';
let W = 640; const ML = 66, MR = 24;
const TX = {
  en: { subject: 'subject', prop: 'Proportion', cnt: 'count', of: 'of', row: 'row', n: 'n', mean: 'mean', median: 'median', q1: 'Q1', q3: 'Q3', whisk: 'whiskers', sd: 'SD', sem: 'SEM', ci: '95% CI', padj: 'adjusted p', diff: 'difference', resid: 'Residual', theo: 'Theoretical quantile', cum: 'Cumulative proportion', dens: 'Density', cumTip: 'values ≤', share: 'share', same: 'share letter', letter: 'Letter', shared: 'Shares the letter with', none: 'no other group', thisGroup: 'This group', sig: 'significant', ns: 'not significant', theoX: 'Theoretical quantiles', resX: 'Residuals', cell: 'combination', maxd: 'peak at', hint: 'Hover to see the data' },
  es: { subject: 'sujeto', prop: 'Proporción', cnt: 'recuento', of: 'de', row: 'fila', n: 'n', mean: 'media', median: 'mediana', q1: 'Q1', q3: 'Q3', whisk: 'bigotes', sd: 'DE', sem: 'EEM', ci: 'IC 95%', padj: 'p ajustado', diff: 'diferencia', resid: 'Residuo', theo: 'Cuantil teórico', cum: 'Proporción acumulada', dens: 'Densidad', cumTip: 'valores ≤', share: 'proporción', same: 'comparten letra', letter: 'Letra', shared: 'Comparte la letra con', none: 'ningún otro grupo', thisGroup: 'Este grupo', sig: 'significativo', ns: 'no significativo', theoX: 'Cuantiles teóricos', resX: 'Residuos', cell: 'combinación', maxd: 'pico en', hint: 'Pasa el ratón para ver el dato' },
  ca: { subject: 'subjecte', prop: 'Proporció', cnt: 'recompte', of: 'de', row: 'fila', n: 'n', mean: 'mitjana', median: 'mediana', q1: 'Q1', q3: 'Q3', whisk: 'bigotis', sd: 'DE', sem: 'EEM', ci: 'IC 95%', padj: 'p ajustat', diff: 'diferència', resid: 'Residu', theo: 'Quantil teòric', cum: 'Proporció acumulada', dens: 'Densitat', cumTip: 'valors ≤', share: 'proporció', same: 'comparteixen lletra', letter: 'Lletra', shared: 'Comparteix la lletra amb', none: 'cap altre grup', thisGroup: 'Aquest grup', sig: 'significatiu', ns: 'no significatiu', theoX: 'Quantils teòrics', resX: 'Residus', cell: 'combinació', maxd: 'pic en', hint: 'Passa el ratolí per a veure la dada' }
};
export const CHARTS = ['box', 'violin', 'bar', 'interval', 'density', 'ecdf', 'qq', 'heatmap', 'interaction', 'facet', 'stack', 'props', 'r'];

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const sdev = a => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); };
function fivenum(a) { const x = [...a].sort((p, q) => p - q), n = x.length, n4 = Math.floor((n + 3) / 2) / 2, d = [1, n4, (n + 1) / 2, n + 1 - n4, n]; return d.map(i => 0.5 * (x[Math.floor(i) - 1] + x[Math.ceil(i) - 1])); }
function niceTicks(lo, hi, count = 6) {
  if (lo === hi) { lo -= 1; hi += 1; }
  const raw = (hi - lo) / count, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag, step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
  const t = []; for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi + step * 1e-9; i++) { const v = i * step; t.push(Math.abs(v) < step * 1e-6 ? 0 : +v.toPrecision(12)); }
  return { ticks: t, step };
}
function kde(vals, from, to, m = 80) {
  const n = vals.length, sd = sdev(vals), q = fivenum(vals), iqr = q[3] - q[1];
  let bw = 0.9 * Math.min(sd, iqr / 1.34 || sd) * n ** -0.2; if (!(bw > 0)) bw = (sd || 1) * 0.3;
  const xs = [], ys = [];
  for (let i = 0; i < m; i++) { const x = from + (to - from) * i / (m - 1); let s = 0; for (const v of vals) s += Math.exp(-0.5 * ((x - v) / bw) ** 2); xs.push(x); ys.push(s / (n * bw * Math.sqrt(2 * Math.PI))); }
  return { xs, ys, bw };
}
function qnorm(p) { // Acklam's rational approximation
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  let q, r;
  if (p < 0.02425) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - 0.02425) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  q = p - 0.5; r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

export function drawChart(type, M, o) {
  const tx = TX[o.lang] || TX.en, dec = x => (o.lang === 'es' || o.lang === 'ca') ? String(x).replace('.', ',') : String(x);
  const fmt = v => v == null || !isFinite(v) ? '—' : dec(v !== 0 && (Math.abs(v) < 1e-3 || Math.abs(v) >= 1e6) ? v.toExponential(3).replace(/\.?0+e/, 'e').replace('e+', 'e') : Math.abs(v) >= 1000 ? v.toFixed(0) : +v.toPrecision(4));
  const ST = { ...DEFAULT_STYLE, ...(o.style || {}) }; W = ST.width || 640; const FS = ST.font, BSTEP = FS + 12;
  const brk = ST.marks === 'brackets' ? (() => {
    const GG = M.groups, idx = key => GG.findIndex(g => g.key === key), alpha = o.alpha ?? 0.05;
    const ps = (M.pairs || []).filter(p => p.p_adj != null && p.p_adj < alpha && idx(p.a) >= 0 && idx(p.b) >= 0).map(p => ({ i: Math.min(idx(p.a), idx(p.b)), j: Math.max(idx(p.a), idx(p.b)), p: p.p_adj, a: p.a, b: p.b })).sort((x, y) => (x.j - x.i) - (y.j - y.i) || x.i - y.i).slice(0, 15), lv = [];
    ps.forEach(q => { let l = 0; while (lv[l] && lv[l].some(w => !(q.j < w.i || q.i > w.j))) l++; (lv[l] = lv[l] || []).push(q); q.l = l; });
    return { ps, levels: lv.length };
  })() : null;
  const BZ = brk && brk.ps.length ? brk.levels * BSTEP + 10 : 0, H = ST.height + BZ, MT = 28 + BZ + (ST.title ? 26 : 0), PAL0 = PALS[ST.palette] || PALS.whiskers, CK = M.cat ? M.cat.outcomes : M.groups.map(g => g.key), PAL = Array.from({ length: Math.max(PAL0.length, CK.length) }, (_, i) => (ST.colors && CK[i] != null && ST.colors[CK[i]]) || PAL0[i % PAL0.length]), PK = ST.psize / 4.2, gcol = g => (ST.colors && g && ST.colors[g.key]) || null;
  let clipped = false;
  const G = M.groups, k = G.length, longest = Math.min(22, Math.max(...G.map(g => g.name.length))), ROT = k > 5 || longest > 9, MB = ROT ? Math.round(24 + longest * ST.font * 0.6 * 0.58 + ST.font) : 70, pw = W - ML - MR, ph = H - MT - MB;
  const all = G.flatMap(g => g.vals), vmin = Math.min(...all), vmax = Math.max(...all);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${ST.mm ? ST.mm + 'mm' : W}" height="${ST.mm ? (ST.mm * H / W).toFixed(1) + 'mm' : H}" class="chart" font-family="${FONT}"><rect width="${W}" height="${H}" fill="#fff"/>` + (ST.title ? `<text x="${W / 2}" y="22" text-anchor="middle" font-size="${FS + 4}" font-weight="700" fill="#0a0a0a">${esc(ST.title)}</text>` : '');
  const clipOpen = () => { s += `<defs><clipPath id="pa"><rect x="${ML}" y="${MT - 4 - BZ}" width="${pw}" height="${ph + 4 + BZ}"/></clipPath></defs><g clip-path="url(#pa)">`; clipped = true; };
  const short = (str, n) => { str = String(str); return str.length > n ? str.slice(0, Math.max(1, n - 1)) + '…' : str; };
  const lab = (str, n) => short(str, n) === str ? esc(str) : `${esc(short(str, n))}<title>${esc(str)}</title>`;
  const text = (x, y, str, extra = '') => `<text x="${x}" y="${y}" font-size="${FS}" ${/fill=/.test(extra) ? '' : 'fill="#444" '}${extra}>${esc(str)}</text>`;
  const tip = (lines, g) => `data-tip="${esc(lines.join('\n'))}"${g != null ? ` data-g="${esc(g)}"` : ''}`;
  const yAxis = (lo, hi, label, ticksOnly) => {
    let a = ST.ymin, b = ST.ymax; if (a != null && b != null) { if (a > b) [a, b] = [b, a]; else if (a === b) a = b = null; } lo = a ?? lo; hi = b ?? hi; if (!(hi > lo)) hi = lo + 1;
    const { ticks } = niceTicks(lo, hi), d0 = Math.min(lo, ticks[0]), d1 = Math.max(hi, ticks[ticks.length - 1]), sy = v => MT + ph * (1 - (v - d0) / (d1 - d0));
    ticks.forEach(t => { s += `<line x1="${ML}" x2="${W - MR}" y1="${sy(t)}" y2="${sy(t)}" stroke="#ececec"/>` + text(ML - 8, sy(t) + 4, fmt(t), 'text-anchor="end"'); });
    s += `<line x1="${ML}" x2="${ML}" y1="${MT}" y2="${MT + ph}" stroke="#222"/><line x1="${ML}" x2="${W - MR}" y1="${MT + ph}" y2="${MT + ph}" stroke="#222"/>`;
    s += `<text transform="translate(16 ${MT + ph / 2}) rotate(-90)" text-anchor="middle" font-size="${FS + 1}" fill="#222">${esc(label)}</text>`;
    return sy;
  };
  const bandX = i => ML + pw * (i + 0.5) / k, bw = pw / k;
  const catAxis = () => G.forEach((g, i) => {
    const x = bandX(i), rot = ROT;
    const maxc = rot ? Math.max(6, Math.min(22, Math.floor((x - 6) / (FS * 0.49)))) : Math.max(4, Math.floor(bw / (FS * 0.58)));
    s += `<text ${rot ? `transform="translate(${x} ${MT + ph + 14}) rotate(-35)" text-anchor="end"` : `x="${x}" y="${MT + ph + 18}" text-anchor="middle"`} font-size="${FS}" fill="#222">${lab(g.name, maxc)}</text>`;
  }) || (s += `<text x="${ML + pw / 2}" y="${H - 8}" text-anchor="middle" font-size="${FS + 1}" fill="#222">${esc(M.xlab)}</text>`);
  const letterTip = g => g.letter ? [`${tx.letter} ${g.letter}`, `${tx.shared}: ${G.filter(h => h !== g && h.letter && [...g.letter].some(c => h.letter.includes(c))).map(h => h.name).join(', ') || tx.none}`] : [];
  const letterMark = (g, i, ytop) => g.letter && ST.letters && ST.marks === 'letters' ? `<text x="${bandX(i)}" y="${ytop - 8}" text-anchor="middle" font-size="${FS + 5}" font-weight="800" fill="#0a0a0a" ${tip([g.name, ...letterTip(g)], g.name)}>${esc(g.letter)}</text>` : '';
  const jitterPts = (g, i, sy, r = 4.2) => {
    if (!o.points) return ''; const rnd = seeded(7 + i * 131); let out = '';
    g.vals.forEach((v, j) => { const x = bandX(i) + (M.paired ? 0 : (rnd() - 0.5) * bw * 0.42); out += `<circle class="pt" cx="${x.toFixed(1)}" cy="${sy(v).toFixed(1)}" r="${(r * PK).toFixed(1)}" fill="${gcol(g) || ST.ptColor}" fill-opacity="${ST.popacity}" stroke="#fff" stroke-width="1" style="animation-delay:${(0.2 + (j % 30) * 0.02).toFixed(2)}s" ${tip([g.name, `${M.ylab}: ${fmt(v)}`, `${tx.row} ${g.rows[j]}`], g.name)}/>`; });
    return out;
  };
  const pairLines = sy => { if (!M.paired) return ''; const ids = [...new Set(G.flatMap(g => g.ids || []))]; let out = '<g class="pairs" fill="none" stroke="#9a9a9a" stroke-width="1.2" stroke-opacity=".75">';
    ids.forEach(id => { const pts = []; G.forEach((g, i) => { const j = (g.ids || []).indexOf(id); if (j >= 0) pts.push([bandX(i), sy(g.vals[j]), g.vals[j], g.name]); });
      if (pts.length > 1) out += `<polyline points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" ${tip([`${tx.subject}: ${id}`, ...pts.map(p => `${p[3]}: ${fmt(p[2])}`)])}/>`; });
    return out + '</g>'; };
  const meanDiamond = (g, i, sy) => !ST.mean ? '' : `<path d="M${bandX(i)} ${sy(g.mean) - 6} l6 6 l-6 6 l-6 -6z" fill="#fff" stroke="#222" stroke-width="1.4" ${tip([g.name, `${tx.mean}: ${fmt(g.mean)}`, `${tx.sd}: ${fmt(g.sd)} · ${tx.sem}: ${fmt(g.sem)}`, `n = ${g.n}`], g.name)}/>`;
  const starsFor = p => p < 0.001 ? '***' : p < 0.01 ? '**' : '*';
  const brackets = (sy, top) => { if (!brk || !brk.ps.length) return ''; let out = `<g class="brackets" fill="none" stroke="#222" stroke-width="1.4">`;
    brk.ps.forEach(q => { const y = sy(top) - 8 - q.l * BSTEP, x1 = bandX(q.i), x2 = bandX(q.j), tp = [`${G[q.i].name} – ${G[q.j].name}`, `${tx.padj}: ${fmt(q.p)}`];
      out += `<path d="M${x1} ${y + 5} V${y} H${x2} V${y + 5}" ${tip(tp)}/><text x="${(x1 + x2) / 2}" y="${y - 3}" text-anchor="middle" font-size="${FS + 4}" font-weight="700" fill="#0a0a0a" stroke="none" ${tip(tp)}>${starsFor(q.p)}</text>`; });
    return out + '</g>'; };
  const rangePad = (lo, hi, top) => { const r = (hi - lo) || Math.abs(hi) || 1; return [lo - 0.05 * r, hi + (top ? 0.12 : 0.05) * r]; };

  if (type === 'box') {
    const st = G.map(g => { const f = fivenum(g.vals), iqr = f[3] - f[1], lo = Math.min(...g.vals.filter(v => v >= f[1] - 1.5 * iqr)), hi = Math.max(...g.vals.filter(v => v <= f[3] + 1.5 * iqr)); return { f, lo, hi }; });
    const [a, b] = rangePad(vmin, vmax, true), sy = yAxis(a, b, M.ylab); catAxis(); clipOpen();
    s += pairLines(sy);
    G.forEach((g, i) => { const { f, lo, hi } = st[i], x = bandX(i), bwid = Math.min(46, bw * 0.55);
      s += `<g data-g="${esc(g.name)}"><line x1="${x}" x2="${x}" y1="${sy(lo)}" y2="${sy(hi)}" stroke="#222" stroke-width="1.5"/>` +
        `<rect x="${x - bwid / 2}" y="${sy(f[3])}" width="${bwid}" height="${Math.max(1, sy(f[1]) - sy(f[3]))}" rx="3" fill="${gcol(g) || ST.fill}" fill-opacity="${gcol(g) ? 0.4 : 1}" stroke="#222" stroke-width="1.5" ${tip([g.name, `n = ${g.n}`, `${tx.median}: ${fmt(f[2])}`, `${tx.q1}–${tx.q3}: ${fmt(f[1])} – ${fmt(f[3])}`, `${tx.whisk}: ${fmt(lo)} – ${fmt(hi)}`, `${tx.mean}: ${fmt(g.mean)}`], g.name)}/>` +
        `<line x1="${x - bwid / 2}" x2="${x + bwid / 2}" y1="${sy(f[2])}" y2="${sy(f[2])}" stroke="#222" stroke-width="3" stroke-linecap="round"/></g>`;
      s += jitterPts(g, i, sy) + meanDiamond(g, i, sy) + letterMark(g, i, sy(Math.max(hi, ...(o.points ? g.vals : [hi])))); });
    s += brackets(sy, vmax);
  } else if (type === 'violin') {
    const rng = vmax - vmin || 1, ds = G.map(g => g.vals.length > 1 && new Set(g.vals).size > 1 ? kde(g.vals, Math.min(...g.vals) - 0.12 * rng, Math.max(...g.vals) + 0.12 * rng) : null);
    const mx = Math.max(...ds.map(d => d ? Math.max(...d.ys) : 0)) || 1, [a, b] = rangePad(vmin - 0.1 * rng, vmax + 0.1 * rng, true), sy = yAxis(a, b, M.ylab); catAxis(); clipOpen();
    s += pairLines(sy);
    G.forEach((g, i) => { const d = ds[i], x = bandX(i), f = fivenum(g.vals);
      if (d) { const w = bw * 0.45; const L = d.xs.map((v, j) => `${(x - w * d.ys[j] / mx).toFixed(1)},${sy(v).toFixed(1)}`), R = d.xs.map((v, j) => `${(x + w * d.ys[j] / mx).toFixed(1)},${sy(v).toFixed(1)}`).reverse();
        s += `<polygon class="vio" points="${L.concat(R).join(' ')}" fill="${gcol(g) || ST.fill}" fill-opacity="${gcol(g) ? 0.4 : 1}" stroke="#222" stroke-width="1.4" ${tip([g.name, `n = ${g.n}`, `${tx.median}: ${fmt(f[2])}`, `${tx.q1}–${tx.q3}: ${fmt(f[1])} – ${fmt(f[3])}`, `${tx.mean}: ${fmt(g.mean)}`], g.name)}/>`; }
      s += `<line x1="${x}" x2="${x}" y1="${sy(f[1])}" y2="${sy(f[3])}" stroke="#222" stroke-width="4" stroke-linecap="round" opacity=".55"/>` + jitterPts(g, i, sy, 3.6) + meanDiamond(g, i, sy) + letterMark(g, i, sy(Math.max(...g.vals) + 0.1 * rng)); });
    s += brackets(sy, vmax + 0.1 * rng);
  } else if (type === 'bar' || type === 'interval') {
    const err = g => o.error === 'sd' ? [g.sd, g.sd, tx.sd] : o.error === 'ci' ? [g.mean - g.ciLo, g.ciHi - g.mean, tx.ci] : [g.sem, g.sem, tx.sem];
    const lo0 = Math.min(...G.map(g => g.mean - err(g)[0]), ...(o.points ? [vmin] : [])), hi0 = Math.max(...G.map(g => g.mean + err(g)[1]), ...(o.points ? [vmax] : []));
    const [a, b] = rangePad(type === 'bar' ? Math.min(0, lo0) : lo0, hi0, true), sy = yAxis(type === 'bar' ? Math.min(0, a) : a, b, M.ylab); catAxis(); clipOpen();
    s += pairLines(sy);
    G.forEach((g, i) => { const x = bandX(i), [el, eh, en] = err(g), bwid = Math.min(56, bw * 0.6), tp = [g.name, `${tx.mean}: ${fmt(g.mean)}`, `${en}: ± ${fmt(el === eh ? el : (eh + el) / 2)}${en === tx.ci ? ` (${fmt(g.ciLo)} – ${fmt(g.ciHi)})` : ''}`, `${tx.sd}: ${fmt(g.sd)} · n = ${g.n}`];
      if (type === 'bar') s += `<rect class="bar" x="${x - bwid / 2}" y="${Math.min(sy(g.mean), sy(0))}" width="${bwid}" height="${Math.abs(sy(0) - sy(g.mean))}" rx="3" fill="${gcol(g) || ST.fill}" fill-opacity="${gcol(g) ? 0.4 : 1}" stroke="#222" stroke-width="1.5" ${tip(tp, g.name)}/>`;
      s += jitterPts(g, i, sy, 3.8) + `<g stroke="#222" stroke-width="1.8"><line x1="${x}" x2="${x}" y1="${sy(g.mean - el)}" y2="${sy(g.mean + eh)}"/><line x1="${x - 8}" x2="${x + 8}" y1="${sy(g.mean - el)}" y2="${sy(g.mean - el)}"/><line x1="${x - 8}" x2="${x + 8}" y1="${sy(g.mean + eh)}" y2="${sy(g.mean + eh)}"/></g>`;
      s += `<circle cx="${x}" cy="${sy(g.mean)}" r="6" fill="${type === 'interval' ? '#fff' : '#222'}" stroke="#222" stroke-width="1.6" ${tip(tp, g.name)}/>` + letterMark(g, i, sy(Math.max(g.mean + eh, ...(o.points ? g.vals : [g.mean + eh])))); });
    s += brackets(sy, hi0);
  } else if (type === 'stack' || type === 'props') {
    const O = M.cat.outcomes, cell = M.cat.cell, sy = yAxis(0, 100, M.ylab); catAxis(); clipOpen();
    const pc = x => dec(+(100 * x).toFixed(1)) + '%', tp = (g, oc, c) => [`${g.name} · ${oc}`, `${tx.prop}: ${pc(c.prop)}`, `${tx.cnt}: ${c.count} ${tx.of} ${c.total}`, `${tx.ci}: ${pc(c.lo)} – ${pc(c.hi)}`];
    G.forEach((g, i) => { const x = bandX(i);
      if (type === 'stack') { const bwid = Math.min(70, bw * 0.62); let acc = 0;
        O.forEach((oc, j) => { const c = cell(g.key, oc), y1 = sy(100 * acc), y2 = sy(100 * (acc + c.prop)); acc += c.prop;
          if (c.prop > 0) s += `<rect class="bar" x="${x - bwid / 2}" y="${Math.min(y1, y2)}" width="${bwid}" height="${Math.abs(y1 - y2)}" fill="${PAL[j % PAL.length]}" stroke="#fff" stroke-width="1.5" ${tip(tp(g, oc, c), oc)}/>` + (Math.abs(y1 - y2) > FS + 6 ? `<text x="${x}" y="${(y1 + y2) / 2 + FS * 0.35}" text-anchor="middle" font-size="${FS}" font-weight="600" fill="${['#0a0a0a', '#4b4b50', '#7a7a82'].includes(PAL[j % PAL.length]) || PAL[j % PAL.length] === '#0a0a0a' ? '#fff' : '#111'}" pointer-events="none">${pc(c.prop)}</text>` : ''); }); }
      else { const m = O.length, bwid = Math.min(34, bw * 0.8 / m), x0 = x - bwid * m / 2;
        O.forEach((oc, j) => { const c = cell(g.key, oc), bx = x0 + j * bwid;
          s += `<rect class="bar" x="${bx + 1}" y="${sy(100 * c.prop)}" width="${bwid - 2}" height="${Math.max(0, sy(0) - sy(100 * c.prop))}" fill="${PAL[j % PAL.length]}" ${tip(tp(g, oc, c), oc)}/><g stroke="#222" stroke-width="1.5"><line x1="${bx + bwid / 2}" x2="${bx + bwid / 2}" y1="${sy(100 * c.lo)}" y2="${sy(100 * c.hi)}"/><line x1="${bx + bwid / 2 - 4}" x2="${bx + bwid / 2 + 4}" y1="${sy(100 * c.hi)}" y2="${sy(100 * c.hi)}"/><line x1="${bx + bwid / 2 - 4}" x2="${bx + bwid / 2 + 4}" y1="${sy(100 * c.lo)}" y2="${sy(100 * c.lo)}"/></g>`; }); }
      s += letterMark(g, i, sy(type === 'stack' ? 100 : Math.max(...O.map(oc => cell(g.key, oc).hi * 100)))); });
    s += brackets(sy, type === 'stack' ? 100 : Math.max(...G.flatMap(g => O.map(oc => cell(g.key, oc).hi * 100))));
    s += `<g font-size="${FS}">${O.map((oc, j) => `<g data-g="${esc(oc)}" transform="translate(${W - MR - 6 - 8 - FS * 0.62 * Math.min(18, Math.max(...O.map(x => String(x).length)))} ${MT + 8 + j * 18})"><rect x="-4" y="-12" width="${12 + FS * 0.62 * Math.min(18, Math.max(...O.map(x => String(x).length)))}" height="18" fill="#fff" fill-opacity=".8"/><rect x="0" y="-8" width="10" height="10" rx="2" fill="${PAL[j % PAL.length]}"/><text x="16" y="1" fill="#222">${lab(oc, 18)}</text></g>`).join('')}</g>`;
  } else if (type === 'density') {
    const rng = vmax - vmin || 1, ds = G.map(g => g.vals.length > 1 && new Set(g.vals).size > 1 ? kde(g.vals, vmin - 0.15 * rng, vmax + 0.15 * rng, 100) : null), ym = Math.max(...ds.map(d => d ? Math.max(...d.ys) : 0)) * 1.08 || 1;
    const x0 = vmin - 0.15 * rng, x1 = vmax + 0.15 * rng, sx = v => ML + pw * (v - x0) / (x1 - x0), sy = v => MT + ph * (1 - v / ym);
    niceTicks(x0, x1).ticks.forEach(t => { s += `<line x1="${sx(t)}" x2="${sx(t)}" y1="${MT}" y2="${MT + ph}" stroke="#f1f1f1"/>` + text(sx(t), MT + ph + 18, fmt(t), 'text-anchor="middle"'); });
    niceTicks(0, ym, 4).ticks.forEach(t => { s += `<line x1="${ML}" x2="${W - MR}" y1="${sy(t)}" y2="${sy(t)}" stroke="#ececec"/>` + text(ML - 8, sy(t) + 4, fmt(t), 'text-anchor="end"'); });
    s += `<line x1="${ML}" x2="${ML}" y1="${MT}" y2="${MT + ph}" stroke="#222"/><line x1="${ML}" x2="${W - MR}" y1="${MT + ph}" y2="${MT + ph}" stroke="#222"/>`;
    s += `<text transform="translate(16 ${MT + ph / 2}) rotate(-90)" text-anchor="middle" font-size="${FS + 1}" fill="#222">${tx.dens}</text><text x="${ML + pw / 2}" y="${H - 8}" text-anchor="middle" font-size="${FS + 1}" fill="#222">${esc(M.ylab)}</text>`;
    G.forEach((g, i) => { const d = ds[i]; if (!d) return; const c = PAL[i % PAL.length], pk = d.xs[d.ys.indexOf(Math.max(...d.ys))];
      s += `<polygon class="area" points="${d.xs.map((v, j) => `${sx(v).toFixed(1)},${sy(d.ys[j]).toFixed(1)}`).join(' ')} ${sx(d.xs[d.xs.length - 1])},${sy(0)} ${sx(d.xs[0])},${sy(0)}" fill="${c}" fill-opacity=".16" stroke="${c}" stroke-width="2" ${tip([g.name, `n = ${g.n}`, `${tx.mean}: ${fmt(g.mean)} · ${tx.sd}: ${fmt(g.sd)}`, `${tx.maxd} ${fmt(pk)}`], g.name)}/>`; });
    s += legend(G, tx);
  } else if (type === 'ecdf') {
    const rng = vmax - vmin || 1, x0 = vmin - 0.05 * rng, x1 = vmax + 0.05 * rng, sx = v => ML + pw * (v - x0) / (x1 - x0), sy = v => MT + ph * (1 - v);
    niceTicks(x0, x1).ticks.forEach(t => { s += `<line x1="${sx(t)}" x2="${sx(t)}" y1="${MT}" y2="${MT + ph}" stroke="#f1f1f1"/>` + text(sx(t), MT + ph + 18, fmt(t), 'text-anchor="middle"'); });
    [0, 0.25, 0.5, 0.75, 1].forEach(t => { s += `<line x1="${ML}" x2="${W - MR}" y1="${sy(t)}" y2="${sy(t)}" stroke="#ececec"/>` + text(ML - 8, sy(t) + 4, dec(t), 'text-anchor="end"'); });
    s += `<line x1="${ML}" x2="${ML}" y1="${MT}" y2="${MT + ph}" stroke="#222"/><line x1="${ML}" x2="${W - MR}" y1="${MT + ph}" y2="${MT + ph}" stroke="#222"/>`;
    s += `<text transform="translate(16 ${MT + ph / 2}) rotate(-90)" text-anchor="middle" font-size="${FS + 1}" fill="#222">${tx.cum}</text><text x="${ML + pw / 2}" y="${H - 8}" text-anchor="middle" font-size="${FS + 1}" fill="#222">${esc(M.ylab)}</text>`;
    G.forEach((g, i) => { const c = PAL[i % PAL.length], v = [...g.vals].sort((p, q) => p - q), n = v.length; let d = `M${sx(x0)} ${sy(0)}`; v.forEach((x, j) => { d += ` L${sx(x).toFixed(1)} ${sy(j / n).toFixed(1)} L${sx(x).toFixed(1)} ${sy((j + 1) / n).toFixed(1)}`; }); d += ` L${sx(x1)} ${sy(1)}`;
      s += `<path d="${d}" fill="none" stroke="${c}" stroke-width="2.2" data-g="${esc(g.name)}"/>`;
      v.forEach((x, j) => { s += `<circle cx="${sx(x).toFixed(1)}" cy="${sy((j + 1) / n).toFixed(1)}" r="4" fill="${c}" fill-opacity=".001" stroke="none" ${tip([g.name, `${tx.cumTip} ${fmt(x)}: ${dec(Math.round((j + 1) / n * 100))}%`], g.name)}/>`; }); });
    s += legend(G, tx, true);
  } else if (type === 'qq') {
    const pts = []; G.forEach((g, gi) => { const m = g.mean; g.vals.forEach((v, j) => pts.push({ r: v - m, g, gi, row: g.rows[j] })); });
    pts.sort((p, q) => p.r - q.r); const n = pts.length, a = n <= 10 ? 3 / 8 : 0.5; pts.forEach((p, i) => { p.t = qnorm((i + 1 - a) / (n + 1 - 2 * a)); });
    const tmin = pts[0].t, tmax = pts[n - 1].t, rmin = pts[0].r, rmax = pts[n - 1].r, rp = (rmax - rmin) * 0.06 || 1, sx = v => ML + pw * (v - tmin + 0.3) / (tmax - tmin + 0.6), r0 = rmin - rp, r1 = rmax + rp, sy = v => MT + ph * (1 - (v - r0) / (r1 - r0));
    niceTicks(tmin - 0.3, tmax + 0.3).ticks.forEach(t => { s += `<line x1="${sx(t)}" x2="${sx(t)}" y1="${MT}" y2="${MT + ph}" stroke="#f1f1f1"/>` + text(sx(t), MT + ph + 18, fmt(t), 'text-anchor="middle"'); });
    niceTicks(r0, r1).ticks.forEach(t => { s += `<line x1="${ML}" x2="${W - MR}" y1="${sy(t)}" y2="${sy(t)}" stroke="#ececec"/>` + text(ML - 8, sy(t) + 4, fmt(t), 'text-anchor="end"'); });
    s += `<line x1="${ML}" x2="${ML}" y1="${MT}" y2="${MT + ph}" stroke="#222"/><line x1="${ML}" x2="${W - MR}" y1="${MT + ph}" y2="${MT + ph}" stroke="#222"/>`;
    const rs = pts.map(p => p.r), q = fivenum(rs), z1 = qnorm(0.25), z3 = qnorm(0.75), slope = (q[3] - q[1]) / (z3 - z1), icpt = q[1] - slope * z1;
    s += `<line x1="${sx(tmin - 0.3)}" y1="${sy(icpt + slope * (tmin - 0.3))}" x2="${sx(tmax + 0.3)}" y2="${sy(icpt + slope * (tmax + 0.3))}" stroke="#222" stroke-width="1.4" stroke-dasharray="5 4"/>`;
    s += `<text transform="translate(16 ${MT + ph / 2}) rotate(-90)" text-anchor="middle" font-size="${FS + 1}" fill="#222">${tx.resX}</text><text x="${ML + pw / 2}" y="${H - 8}" text-anchor="middle" font-size="${FS + 1}" fill="#222">${tx.theoX}</text>`;
    pts.forEach((p, i) => { s += `<circle class="pt" cx="${sx(p.t).toFixed(1)}" cy="${sy(p.r).toFixed(1)}" r="${(4.6 * PK).toFixed(1)}" fill-opacity="${ST.popacity}" fill="${PAL[p.gi % PAL.length]}" stroke="#fff" stroke-width="1" style="animation-delay:${(0.1 + (i % 40) * 0.02).toFixed(2)}s" ${tip([p.g.name, `${tx.resid}: ${fmt(p.r)}`, `${tx.theo}: ${fmt(p.t)}`, `${tx.row} ${p.row}`], p.g.name)}/>`; });
    s += legend(G, tx, false, true);
  } else if (type === 'heatmap') {
    const P = {}; (M.pairs || []).forEach(x => { P[x.a + '\u0001' + x.b] = x; P[x.b + '\u0001' + x.a] = { ...x, diff: x.diff == null ? null : -x.diff }; });
    const cs = Math.min(70, Math.min(pw, ph - 10) / k), x0 = ML + (pw - cs * k) / 2, y0 = MT + 8, hl = Math.max(4, Math.min(16, Math.floor((x0 - 10) / (FS * 0.58))));
    const col = p => p == null ? '#f4f4f5' : p < 0.001 ? '#e8112d' : p < 0.01 ? '#f0586b' : p < o.alpha ? '#f9a6b0' : '#f4f4f5';
    G.forEach((gi, i) => G.forEach((gj, j) => { const x = x0 + j * cs, y = y0 + i * cs;
      if (i === j) { s += `<rect x="${x}" y="${y}" width="${cs}" height="${cs}" fill="#fff" stroke="#e4e4e7"/>`; return; }
      const p = P[(gi.key ?? gi.name) + '\u0001' + (gj.key ?? gj.name)]; if (!p) return; const pv = p.p_adj;
      const stars = pv < 0.001 ? '***' : pv < 0.01 ? '**' : pv < o.alpha ? '*' : 'ns';
      s += `<g data-g="${esc(gi.name)}"><rect x="${x}" y="${y}" width="${cs}" height="${cs}" fill="${col(pv)}" stroke="#fff" stroke-width="2" rx="4" ${tip([`${gi.name} vs ${gj.name}`, `${tx.padj}: ${pv < 0.001 ? '< ' + dec('0.001') : fmt(pv)} (${pv < o.alpha ? tx.sig : tx.ns})`, p.diff == null ? '' : `${tx.diff}: ${fmt(p.diff)}`].filter(Boolean), gi.name)}/>` +
        `<text x="${x + cs / 2}" y="${y + cs / 2 + 5}" text-anchor="middle" font-size="${stars === 'ns' ? FS : FS + 4}" font-weight="700" fill="${pv < 0.01 ? '#fff' : '#222'}" pointer-events="none">${stars}</text></g>`; }));
    G.forEach((g, i) => { s += text(x0 - 8, y0 + i * cs + cs / 2 + 4, short(g.name, hl), 'text-anchor="end" fill="#222"') + `<text transform="translate(${x0 + i * cs + cs / 2} ${y0 + k * cs + 14}) rotate(-35)" text-anchor="end" font-size="${FS}" fill="#222">${lab(g.name, Math.min(16, Math.max(6, Math.floor((x0 + i * cs + cs / 2 - 6) / (FS * 0.49)))))}</text>`; });
  } else if (type === 'interaction') {
    const A = M.levelsA, B = M.levelsB, cell = (a, b) => { const g = G.find(x => (x.key ?? x.name) === a + ' | ' + b); return g; };
    const means = []; B.forEach(b => A.forEach(a => { const g = cell(a, b); if (g) means.push(g.mean - g.sem, g.mean + g.sem); }));
    const [lo, hi] = rangePad(Math.min(...means), Math.max(...means), false), sy = yAxis(lo, hi, M.ylab), sx = i => ML + pw * (i + 0.5) / A.length;
    A.forEach((a, i) => { s += text(sx(i), MT + ph + 18, short(a, Math.max(4, Math.floor(pw / A.length / (FS * 0.58)))), 'text-anchor="middle" fill="#222"'); }); clipOpen();
    s += `<text x="${ML + pw / 2}" y="${H - 8}" text-anchor="middle" font-size="${FS + 1}" fill="#222">${esc(M.nameA)}</text>`;
    B.forEach((b, bi) => { const c = PAL[bi % PAL.length], pts = A.map((a, i) => ({ g: cell(a, b), i })).filter(p => p.g);
      s += `<polyline points="${pts.map(p => `${sx(p.i)},${sy(p.g.mean)}`).join(' ')}" fill="none" stroke="${c}" stroke-width="2.4" data-g="${esc(b)}"/>`;
      pts.forEach(p => { const g = p.g; s += `<g stroke="${c}" stroke-width="1.8"><line x1="${sx(p.i)}" x2="${sx(p.i)}" y1="${sy(g.mean - g.sem)}" y2="${sy(g.mean + g.sem)}"/></g><circle cx="${sx(p.i)}" cy="${sy(g.mean)}" r="6" fill="${c}" stroke="#fff" stroke-width="1.5" ${tip([`${M.nameA}: ${A[p.i]} · ${M.nameB}: ${b}`, `${tx.mean}: ${fmt(g.mean)} ± ${fmt(g.sem)} (${tx.sem})`, `n = ${g.n}`], b)}/>`; }); });
    s += `<g font-size="${FS}">${B.map((b, bi) => `<g data-g="${esc(b)}" transform="translate(${W - MR - 6} ${MT + 6 + bi * 18})"><rect x="-${6 + 7 * Math.max(...B.map(x => String(x).length))}" y="-12" width="${14 + 7 * Math.max(...B.map(x => String(x).length)) + 8}" height="18" fill="#fff" fill-opacity=".001"/><circle cx="-${6 + 7 * Math.max(...B.map(x => String(x).length))}" cy="-3" r="5" fill="${PAL[bi % PAL.length]}"/><text x="-${7 * Math.max(...B.map(x => String(x).length))}" y="1" fill="#222">${esc(b)}</text></g>`).join('')}</g>`;
  }
  if (!ST.grid) s = s.replace(/<line [^>]*stroke="#(ececec|f1f1f1)"\/>/g, '');
  return s + (clipped ? '</g>' : '') + '</svg>';

  function legend(Gs, tx2, bottomRight, left) {
    const wmax = 8 + FS * 0.62 * Math.min(20, Math.max(...Gs.map(g => g.name.length))), x = left ? ML + 14 : W - MR - wmax - 10, y0 = bottomRight ? MT + ph - 18 * Gs.length - 6 : MT + 8;
    return `<g font-size="${FS}">${Gs.map((g, i) => `<g data-g="${esc(g.name)}" transform="translate(${x} ${y0 + i * 18})"><rect x="-4" y="-12" width="${wmax + 14}" height="18" fill="#fff" fill-opacity=".001" ${tip([g.name, `n = ${g.n}`, `${tx.mean}: ${fmt(g.mean)}`], g.name)}/><circle cx="4" cy="-3" r="5" fill="${PAL[i % PAL.length]}"/><text x="14" y="1" fill="#222">${lab(g.name, 20)}</text></g>`).join('')}</g>`;
  }
}
