// Charts for the extra tools (relationship, dose-response, qPCR, survival, power), drawn as plain SVG with data-tip tooltips.
// Presentation attributes are inline so a downloaded SVG looks the same without the page's CSS.
import { PALS } from './charts.js';
const FONT = 'Inter, Helvetica, Arial, sans-serif';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const arr = x => x == null ? [] : [].concat(x);
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
export function niceTicks(lo, hi, count = 6) {
  if (!(hi > lo)) { lo -= 1; hi += 1; }
  const raw = (hi - lo) / count, mag = 10 ** Math.floor(Math.log10(raw)), f = raw / mag, step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag, t = [];
  for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi + step * 1e-9; i++) { const v = i * step; t.push(Math.abs(v) < step * 1e-6 ? 0 : +v.toPrecision(12)); }
  return t;
}
const num = (v, dec) => { if (v == null || !isFinite(v)) return '—'; const s = v !== 0 && (Math.abs(v) < 1e-3 || Math.abs(v) >= 1e6) ? v.toExponential(2).replace('e+', 'e') : String(+v.toPrecision(4)); return dec ? s.replace('.', ',') : s; };
export const fmtNum = num;
// Common frame: scales, grid, axes, labels. o = { w, h, ml, mr, mt, mb, x: {lo, hi, log, ticks:[{v, l}], label}, y: {...}, title, font, dec }
function frame(o) {
  const W = o.w || 680, H = o.h || 420, FS = o.font || 12, ML = o.ml || 66, MR = o.mr || 24, MT = (o.mt || 26) + (o.title ? 24 : 0), MB = o.mb || 58, pw = W - ML - MR, ph = H - MT - MB;
  const sc = (a, lo, hi, p0, p1) => { const f = a.log ? Math.log10 : (v => v); const L = f(lo), Hh = f(hi); return v => p0 + (p1 - p0) * (f(v) - L) / (Hh - L); };
  const sx = sc(o.x, o.x.lo, o.x.hi, ML, ML + pw), sy = sc(o.y, o.y.lo, o.y.hi, MT + ph, MT);
  const tx = (x, y, s, ex = '') => `<text x="${x}" y="${y}" font-size="${FS}" ${/fill=/.test(ex) ? '' : 'fill="#444" '}${ex}>${esc(s)}</text>`;
  let g = '';
  (o.y.ticks || []).forEach(t => { g += `<line x1="${ML}" x2="${W - MR}" y1="${sy(t.v)}" y2="${sy(t.v)}" stroke="#ececec"/>` + tx(ML - 8, sy(t.v) + 4, t.l, 'text-anchor="end"'); });
  (o.x.ticks || []).forEach(t => { g += `<line x1="${sx(t.v)}" x2="${sx(t.v)}" y1="${MT + ph}" y2="${MT + ph + 5}" stroke="#222"/>` + tx(sx(t.v), MT + ph + 20, t.l, 'text-anchor="middle"'); });
  const axes = `<line x1="${ML}" x2="${ML}" y1="${MT}" y2="${MT + ph}" stroke="#222"/><line x1="${ML}" x2="${W - MR}" y1="${MT + ph}" y2="${MT + ph}" stroke="#222"/>`
    + (o.x.label ? tx(ML + pw / 2, MT + ph + (o.xlabDy || 44), o.x.label, 'text-anchor="middle" fill="#111" font-weight="600"') : '')
    + (o.y.label ? tx(0, 0, o.y.label, `text-anchor="middle" fill="#111" font-weight="600" transform="translate(16 ${MT + ph / 2}) rotate(-90)"`) : '');
  const head = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="chart" font-family="${FONT}"><rect width="${W}" height="${H}" fill="#fff"/>` + (o.title ? tx(W / 2, 20, o.title, 'text-anchor="middle" fill="#111" font-weight="700" font-size="' + (FS + 3) + '"') : '')
    + `<defs><clipPath id="tp"><rect x="${ML}" y="${MT - 2}" width="${pw}" height="${ph + 4}"/></clipPath></defs>${g}`;
  return { W, H, FS, ML, MR, MT, MB, pw, ph, sx, sy, tx, head, axes };
}
const tip = (lines, g) => `data-tip="${esc(lines.join('\n'))}"${g != null ? ` data-g="${esc(g)}"` : ''}`;
const legend = (c, items, x0, y0) => items.map((it, i) => `<g ${tip(it.tip || [it.name], it.name)}><rect x="${x0}" y="${y0 + i * 18 - 9}" width="12" height="12" rx="3" fill="${it.color}"/>${c.tx(x0 + 18, y0 + i * 18 + 1, it.name, 'fill="#222"')}</g>`).join('');
const pal = st => PALS[(st && st.palette) || 'whiskers'] || PALS.whiskers;
const pcol = (st, i, name) => (st && st.colors && st.colors[name]) || pal(st)[i % pal(st).length];
const stars = (p, a = 0.05) => p == null ? '' : p < 0.001 ? '***' : p < 0.01 ? '**' : p < a ? '*' : 'ns';

// ---- relationship: points, fitted line or curve, confidence / prediction band --------------------------------------
export function drawReg(res, st = {}, lang = 'en', labels = {}) {
  const dec = lang !== 'en', P = arr(res.points), grouped = res.kind === 'regress_groups';
  const gs = grouped ? arr(res.groups).map(g => g.group) : ['all'], curves = grouped ? res.curves : { all: arr(res.curve) };
  const xs = P.map(p => p.x), ys = P.map(p => p.y); let ylo = Math.min(...ys), yhi = Math.max(...ys);
  const band = st.band || 'conf';
  for (const g of gs) for (const c of arr(curves[g])) { const bl = band === 'pred' ? c.plo : c.lo, bh = band === 'pred' ? c.phi : c.hi; if (band !== 'none') { ylo = Math.min(ylo, bl); yhi = Math.max(yhi, bh); } }
  const pad = (yhi - ylo) * 0.05 || 1, xlo = Math.min(...xs), xhi = Math.max(...xs), xp = (xhi - xlo) * 0.04 || 1;
  const yt = niceTicks(ylo - pad, yhi + pad), xt = niceTicks(xlo - xp, xhi + xp), f = v => num(v, dec);
  const y0 = Math.min(ylo - pad, yt[0]), y1 = Math.max(yhi + pad, yt[yt.length - 1]), x0 = Math.min(xlo - xp, xt[0]), x1 = Math.max(xhi + xp, xt[xt.length - 1]);
  const c = frame({ w: st.width || 680, h: st.height || 420, font: st.font || 12, title: st.title, mr: grouped ? 150 : 24, x: { lo: x0, hi: x1, ticks: xt.map(v => ({ v, l: f(v) })), label: labels.x }, y: { lo: y0, hi: y1, ticks: yt.map(v => ({ v, l: f(v) })), label: labels.y } });
  let s = c.head + '<g clip-path="url(#tp)">';
  gs.forEach((g, i) => {
    const col = pcol(st, i, g), cu = arr(curves[g]);
    if (band !== 'none' && cu.length) { const lo = band === 'pred' ? 'plo' : 'lo', hi = band === 'pred' ? 'phi' : 'hi'; s += `<polygon fill="${col}" fill-opacity="0.14" stroke="none" points="${cu.map(p => `${c.sx(p.x)},${c.sy(p[hi])}`).join(' ')} ${[...cu].reverse().map(p => `${c.sx(p.x)},${c.sy(p[lo])}`).join(' ')}"/>`; }
    if (cu.length) s += `<polyline fill="none" stroke="${col}" stroke-width="2.2" points="${cu.map(p => `${c.sx(p.x)},${c.sy(p.fit ?? p.y)}`).join(' ')}"/>`;
  });
  P.forEach(p => { const g = grouped ? p.g : 'all', i = Math.max(0, gs.indexOf(g)); s += `<circle cx="${c.sx(p.x)}" cy="${c.sy(p.y)}" r="${(st.psize || 4.2) * 0.95}" fill="${pcol(st, i, g)}" fill-opacity="0.85" stroke="#fff" stroke-width="0.8" ${tip([`${labels.x || 'x'}: ${f(p.x)}`, `${labels.y || 'y'}: ${f(p.y)}`, ...(grouped ? [g] : [])], grouped ? g : null)}/>`; });
  s += '</g>' + c.axes;
  if (grouped) s += legend(c, gs.map((g, i) => { const r = arr(res.groups).find(x => x.group === g); return { name: g, color: pcol(st, i, g), tip: [g, `n = ${r.n}`, `${labels.slope || 'slope'} = ${f(r.slope)}`, `R² = ${f(r.r2)}`] }; }), c.W - c.MR + 14, c.MT + 8);
  return s + '</svg>';
}

// ---- dose-response: points, fitted curves, EC50 markers on a log dose axis -----------------------------------------
export function drawDose(res, st = {}, lang = 'en', labels = {}) {
  const dec = lang !== 'en', P = arr(res.points), G = arr(res.groups), f = v => num(v, dec), gs = G.map(g => g.group);
  const pos = P.filter(p => p.x > 0).map(p => p.x), xmin = Math.min(...pos), xmax = Math.max(...pos), zero = P.some(p => p.x === 0), xz = xmin / 10;
  const lo = zero ? xz : xmin, hi = xmax, d0 = Math.floor(Math.log10(xmin) - 1e-9), d1 = Math.ceil(Math.log10(xmax) + 1e-9), xt = [];
  for (let d = d0; d <= d1; d++) xt.push({ v: 10 ** d, l: f(+(10 ** d).toPrecision(6)) }); if (zero) xt.unshift({ v: xz, l: '0' });
  const allY = P.map(p => p.y).concat(G.flatMap(g => [g.top, g.bottom])), ylo = Math.min(...allY), yhi = Math.max(...allY), pad = (yhi - ylo) * 0.06 || 1, yt = niceTicks(ylo - pad, yhi + pad);
  const c = frame({ w: st.width || 680, h: st.height || 420, font: st.font || 12, title: st.title, mr: gs.length > 1 ? 170 : 24, x: { lo: Math.min(10 ** d0, lo), hi: Math.max(10 ** d1, hi), log: true, ticks: xt, label: labels.x }, y: { lo: Math.min(ylo - pad, yt[0]), hi: Math.max(yhi + pad, yt[yt.length - 1]), ticks: yt.map(v => ({ v, l: f(v) })), label: labels.y } });
  const X = x => c.sx(x > 0 ? x : xz);
  let s = c.head + '<g clip-path="url(#tp)">';
  gs.forEach((g, i) => { const col = pcol(st, i, g), cu = arr(res.curves[g]), r = G[i];
    s += `<polyline fill="none" stroke="${col}" stroke-width="2.4" points="${cu.map(p => `${c.sx(p.x)},${c.sy(p.y)}`).join(' ')}"/>`;
    s += `<line x1="${c.sx(r.ec50)}" x2="${c.sx(r.ec50)}" y1="${c.MT}" y2="${c.MT + c.ph}" stroke="${col}" stroke-dasharray="4 4" stroke-opacity="0.7" ${tip([`${g}`, `EC50 = ${f(r.ec50)}`, `95% CI ${f(r.ec50_lo)} – ${f(r.ec50_hi)}`], g)}/>`; });
  P.forEach(p => { const g = p.g, i = Math.max(0, gs.indexOf(g)); s += `<circle cx="${X(p.x)}" cy="${c.sy(p.y)}" r="${(st.psize || 4.2) * 0.9}" fill="${pcol(st, i, g)}" fill-opacity="0.8" stroke="#fff" stroke-width="0.8" ${tip([`${labels.x || 'dose'}: ${f(p.x)}`, `${labels.y || 'response'}: ${f(p.y)}`, ...(gs.length > 1 ? [g] : [])], g)}/>`; });
  s += '</g>' + c.axes;
  if (gs.length > 1) s += legend(c, G.map((g, i) => ({ name: g.group, color: pcol(st, i, g.group), tip: [g.group, `EC50 = ${f(g.ec50)}`, `n = ${g.n}`] })), c.W - c.MR + 14, c.MT + 8);
  else s += c.tx(c.ML + 10, c.MT + 16, `EC50 = ${f(G[0].ec50)}  (${f(G[0].ec50_lo)} – ${f(G[0].ec50_hi)})`, 'fill="#222" font-weight="600"');
  return s + '</svg>';
}

// ---- qPCR: fold change against the control, log2 axis, one bar per treated group and gene ----------------------------
export function drawQpcr(res, st = {}, lang = 'en', labels = {}) {
  const dec = lang !== 'en', T = arr(res.table), genes = arr(res.targets), f = v => num(v, dec), a = res.alpha ?? 0.05, ctrl = res.control;
  const groups = [ctrl, ...new Set(T.map(r => r.group).filter(g => g !== ctrl))], lg2 = v => Math.log2(v), pts = {}; genes.forEach(g => { pts[g] = arr(res.plot[g]); });
  let lo = 0, hi = 0; T.forEach(r => { lo = Math.min(lo, lg2(r.fold_lo), lg2(r.fold)); hi = Math.max(hi, lg2(r.fold_hi), lg2(r.fold)); });
  genes.forEach(g => pts[g].forEach(p => { if (p.fold > 0) { lo = Math.min(lo, lg2(p.fold)); hi = Math.max(hi, lg2(p.fold)); } }));
  lo = Math.floor(lo - 0.3); hi = Math.ceil(hi + 0.3); if (hi - lo < 3) { hi += 1; lo -= 1; }
  const yt = []; for (let k = lo; k <= hi; k++) yt.push({ v: k, l: f(+(2 ** k).toPrecision(3)) });
  const ng = genes.length, nb = groups.length, slot = 0.8 / nb;
  const c = frame({ w: Math.max(st.width || 680, 160 + ng * nb * 46), h: st.height || 420, font: st.font || 12, title: st.title, mr: 150, mb: 70, x: { lo: 0, hi: ng, ticks: [], label: null }, y: { lo, hi, ticks: yt, label: labels.y } });
  let s = c.head + '<g clip-path="url(#tp)">' + `<line x1="${c.ML}" x2="${c.W - c.MR}" y1="${c.sy(0)}" y2="${c.sy(0)}" stroke="#111" stroke-dasharray="5 4"/>`;
  genes.forEach((g, gi) => groups.forEach((gp, bi) => {
    const col = pcol(st, bi, gp), xc = c.sx(gi + 0.5 + (bi - (nb - 1) / 2) * slot), w = slot * (c.pw / ng) * 0.82, r = T.find(x => x.gene === g && x.group === gp);
    if (r) {
      s += `<rect x="${xc - w / 2}" y="${Math.min(c.sy(0), c.sy(lg2(r.fold)))}" width="${w}" height="${Math.abs(c.sy(lg2(r.fold)) - c.sy(0))}" fill="${col}" fill-opacity="0.78" ${tip([`${g} · ${gp}`, `${labels.fold || 'fold change'} = ${f(r.fold)}`, `95% CI ${f(r.fold_lo)} – ${f(r.fold_hi)}`, `ΔΔCt = ${f(r.ddct)}`, `p = ${f(r.p)}`, `q = ${f(r.q)}`], gp)}/>`;
      s += `<line x1="${xc}" x2="${xc}" y1="${c.sy(lg2(r.fold_lo))}" y2="${c.sy(lg2(r.fold_hi))}" stroke="#111" stroke-width="1.4"/><line x1="${xc - 5}" x2="${xc + 5}" y1="${c.sy(lg2(r.fold_lo))}" y2="${c.sy(lg2(r.fold_lo))}" stroke="#111"/><line x1="${xc - 5}" x2="${xc + 5}" y1="${c.sy(lg2(r.fold_hi))}" y2="${c.sy(lg2(r.fold_hi))}" stroke="#111"/>`;
      s += c.tx(xc, r.fold >= 1 ? c.sy(lg2(r.fold_hi)) - 6 : c.sy(lg2(r.fold_lo)) + 15, stars(r.q, a), 'text-anchor="middle" fill="#111" font-weight="700"');
    } else s += `<line x1="${xc - w / 2}" x2="${xc + w / 2}" y1="${c.sy(0)}" y2="${c.sy(0)}" stroke="${col}" stroke-width="4" ${tip([`${g} · ${gp}`, `${labels.fold || 'fold change'} = 1`], gp)}/>`;
    pts[g].filter(p => p.group === gp && p.fold > 0).forEach((p, k) => { const jx = ((k * 0.6180339) % 1 - 0.5) * w * 0.6; s += `<circle cx="${xc + jx}" cy="${c.sy(lg2(p.fold))}" r="3.2" fill="#fff" stroke="#111" stroke-width="1" ${tip([`${g} · ${gp}`, `${labels.fold || 'fold change'} = ${f(p.fold)}`], gp)}/>`; });
  }));
  s += '</g>' + c.axes;
  genes.forEach((g, gi) => { s += c.tx(c.sx(gi + 0.5), c.MT + c.ph + 22, g, 'text-anchor="middle" fill="#111" font-weight="600"'); });
  return s + legend(c, groups.map((gp, i) => ({ name: gp, color: pcol(st, i, gp), tip: [gp] })), c.W - c.MR + 14, c.MT + 8) + '</svg>';
}

// ---- survival: Kaplan-Meier steps, optional band, censor marks, numbers at risk -------------------------------------
export function drawSurv(res, st = {}, lang = 'en', labels = {}) {
  const dec = lang !== 'en', G = arr(res.groups), f = v => num(v, dec), tmax = res.tmax, show = st.band !== 'none', K = G.length;
  const xt = niceTicks(0, tmax).filter(v => v <= tmax * 1.02), x1 = Math.max(tmax * 1.02, xt[xt.length - 1]), rows = res.risk ? K : 0;
  const c = frame({ w: st.width || 680, h: (st.height || 420) + rows * 18 + (rows ? 22 : 0), font: st.font || 12, title: st.title, mr: K > 1 ? 150 : 24, mb: 58 + rows * 18 + (rows ? 22 : 0), x: { lo: 0, hi: x1, ticks: xt.map(v => ({ v, l: f(v) })), label: labels.x }, y: { lo: 0, hi: 1, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1].map(v => ({ v, l: f(v) })), label: labels.y }, xlabDy: 40 });
  let s = c.head + '<g clip-path="url(#tp)">';
  const stepPts = (rows_, key) => { const p = []; let prev = null; rows_.forEach(r => { if (prev !== null) p.push([r.time, prev]); p.push([r.time, r[key]]); prev = r[key]; }); return p; };
  G.forEach((g, i) => {
    const col = pcol(st, i, g.group), cv = res.curves[g.group], steps = arr(cv.steps);
    if (show && steps.length > 1) { const up = stepPts(steps, 'hi'), dn = stepPts(steps, 'lo').reverse(); s += `<polygon fill="${col}" fill-opacity="0.13" stroke="none" points="${[...up, ...dn].map(p => `${c.sx(p[0])},${c.sy(p[1])}`).join(' ')}"/>`; }
    const line = stepPts(steps, 'surv'); { const last = steps[steps.length - 1]; if (last && last.time < tmax) line.push([tmax, last.surv]); } s += `<polyline fill="none" stroke="${col}" stroke-width="2.4" stroke-linejoin="round" points="${line.map(p => `${c.sx(p[0])},${c.sy(p[1])}`).join(' ')}"/>`;
    steps.forEach(r => { if (r.n_event > 0) s += `<circle cx="${c.sx(r.time)}" cy="${c.sy(r.surv)}" r="7" fill="transparent" ${tip([g.group, `${labels.time || 'time'} = ${f(r.time)}`, `S = ${f(r.surv)}  (${f(r.lo)} – ${f(r.hi)})`, `${labels.risk || 'at risk'}: ${r.n_risk}, ${labels.events || 'events'}: ${r.n_event}`], g.group)}/>`; });
    arr(cv.censored).forEach(m => { s += `<line x1="${c.sx(m.time)}" x2="${c.sx(m.time)}" y1="${c.sy(m.surv) - 5}" y2="${c.sy(m.surv) + 5}" stroke="${col}" stroke-width="1.6"/><line x1="${c.sx(m.time) - 4}" x2="${c.sx(m.time) + 4}" y1="${c.sy(m.surv)}" y2="${c.sy(m.surv)}" stroke="${col}" stroke-width="1.6"/>`; });
  });
  s += '</g>' + c.axes;
  if (G.length && res.risk) {
    const y0 = c.MT + c.ph + 58; s += c.tx(c.ML - 16, y0 - 12, labels.risk || 'At risk', 'text-anchor="end" fill="#111" font-weight="600"');
    G.forEach((g, i) => { const col = pcol(st, i, g.group), v = arr(res.risk.groups[g.group]); s += c.tx(c.ML - 16, y0 + 6 + i * 18, g.group.length > 12 ? g.group.slice(0, 11) + '…' : g.group, `text-anchor="end" fill="${col}" font-weight="600"`); arr(res.risk.times).forEach((tt, k) => { s += c.tx(c.sx(tt), y0 + 6 + i * 18, v[k], 'text-anchor="middle" fill="#222"'); }); });
  }
  if (K > 1) s += legend(c, G.map((g, i) => ({ name: g.group, color: pcol(st, i, g.group), tip: [g.group, `n = ${g.n}`, `${labels.events || 'events'} = ${g.events}`, `${labels.median || 'median'} = ${g.median == null ? '—' : f(g.median)}`] })), c.W - c.MR + 14, c.MT + 8);
  return s + '</svg>';
}

// ---- power: power against n ----------------------------------------------------------------------------------------
export function drawPower(res, st = {}, lang = 'en', labels = {}) {
  const dec = lang !== 'en', cu = arr(res.curve), f = v => num(v, dec), nmax = Math.max(...cu.map(p => p.n)), nmin = Math.min(...cu.map(p => p.n));
  const xt = niceTicks(nmin, nmax, 7).filter(v => v >= nmin - 1e-9), c = frame({ w: st.width || 640, h: st.height || 380, font: st.font || 12, title: st.title, x: { lo: nmin, hi: nmax, ticks: xt.map(v => ({ v, l: f(v) })), label: labels.x }, y: { lo: 0, hi: 1, ticks: [0, 0.2, 0.4, 0.6, 0.8, 1].map(v => ({ v, l: f(v) })), label: labels.y } });
  let s = c.head + '<g clip-path="url(#tp)">' + `<line x1="${c.ML}" x2="${c.W - c.MR}" y1="${c.sy(0.8)}" y2="${c.sy(0.8)}" stroke="#bbb" stroke-dasharray="4 4"/>`;
  s += `<polyline fill="none" stroke="#e8112d" stroke-width="2.6" points="${cu.map(p => `${c.sx(p.n)},${c.sy(p.power)}`).join(' ')}"/>`;
  cu.forEach(p => { s += `<circle cx="${c.sx(p.n)}" cy="${c.sy(p.power)}" r="6" fill="transparent" ${tip([`n = ${p.n}`, `${labels.power || 'power'} = ${f(p.power)}`])}/>`; });
  s += `<line x1="${c.sx(res.n_up)}" x2="${c.sx(res.n_up)}" y1="${c.MT}" y2="${c.MT + c.ph}" stroke="#111" stroke-dasharray="5 4"/><circle cx="${c.sx(res.n_up)}" cy="${c.sy(res.power_exact)}" r="6" fill="#111" ${tip([`n = ${res.n_up}`, `${labels.power || 'power'} = ${f(res.power_exact)}`])}/>`;
  return s + '</g>' + c.axes + '</svg>';
}
