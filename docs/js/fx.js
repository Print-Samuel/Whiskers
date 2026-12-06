// Motion and polish. Everything here is cosmetic and switches off with prefers-reduced-motion.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = s => document.querySelector(s);

export function initFx() {
  // scroll progress + nav shadow
  const bar = $('#progress'), nav = $('.nav');
  const onScroll = () => {
    const h = document.documentElement, p = h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight);
    if (bar) bar.style.transform = `scaleX(${p})`; nav.classList.toggle('shadow', h.scrollTop > 8);
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  // reveal on scroll
  const items = document.querySelectorAll('[data-reveal]');
  if (reduce || !('IntersectionObserver' in window)) items.forEach(e => e.classList.add('in'));
  else { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 }); items.forEach(e => io.observe(e)); }
  // blobs follow the pointer a little
  const hero = $('.hero');
  if (hero && !reduce) hero.addEventListener('pointermove', e => {
    const r = hero.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    hero.style.setProperty('--mx', (x * 40).toFixed(1) + 'px'); hero.style.setProperty('--my', (y * 30).toFixed(1) + 'px');
  });
  heroChart($('#heroviz'));
}

// small living box plot for the hero
function heroChart(el) {
  if (!el) return;
  let x = 7; const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647;
  const groups = [{ m: 190, s: 18, c: 'a' }, { m: 135, s: 22, c: 'b' }, { m: 95, s: 16, c: 'c' }, { m: 150, s: 20, c: 'b' }];
  let svg = `<svg viewBox="0 0 420 300" role="img" aria-hidden="true"><line class="axis" x1="30" y1="260" x2="400" y2="260"/><line class="axis" x1="30" y1="20" x2="30" y2="260"/>`;
  groups.forEach((g, i) => {
    const cx = 80 + i * 92, pts = Array.from({ length: 9 }, () => ({ y: g.m + (rnd() + rnd() + rnd() - 1.5) * g.s * 3.4, dx: (rnd() - 0.5) * 34 })).sort((a, b) => a.y - b.y);
    const q1 = pts[2].y, q3 = pts[6].y, med = pts[4].y, lo = pts[0].y, hi = pts[8].y, Y = v => 270 - v;
    svg += `<g class="bx" style="--d:${i * 0.18}s"><line class="wk" x1="${cx}" x2="${cx}" y1="${Y(lo)}" y2="${Y(hi)}"/><rect class="box" x="${cx - 22}" y="${Y(q3)}" width="44" height="${q3 - q1}" rx="4"/><line class="med" x1="${cx - 22}" x2="${cx + 22}" y1="${Y(med)}" y2="${Y(med)}"/>`;
    pts.forEach((p, k) => { svg += `<circle class="pt" style="--d:${(i * 0.18 + 0.5 + k * 0.05).toFixed(2)}s;--b:${(2.4 + (k % 4) * 0.5).toFixed(1)}s" cx="${cx + p.dx}" cy="${Y(p.y)}" r="4.2"/>`; });
    svg += `<text class="ltr" style="--d:${(1.2 + i * 0.15).toFixed(2)}s" x="${cx}" y="${Y(hi) - 10}" text-anchor="middle">${g.c}</text></g>`;
  });
  el.innerHTML = svg + '</svg>';
}

// count a number up when it appears (keeps the original text format)
export function countUp(el) {
  const txt = el.textContent, m = txt.match(/[\d.,]+/);
  if (reduce || !m) return;
  const dec = (m[0].split(/[.,]/)[1] || '').length, sepComma = m[0].includes(',') && !m[0].includes('.');
  const target = parseFloat(m[0].replace(',', '.')); if (!isFinite(target)) return;
  const t0 = performance.now(), dur = 900;
  const step = now => {
    const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3), v = (target * e).toFixed(dec);
    el.textContent = txt.replace(m[0], sepComma ? v.replace('.', ',') : v);
    if (k < 1) requestAnimationFrame(step); else el.textContent = txt;
  };
  requestAnimationFrame(step);
}

// stagger the cards, points and counters of a fresh result
export function popResults() {
  const root = $('#results'); if (!root || reduce) return;
  root.querySelectorAll('.cards.four .c, .xcard').forEach((e, i) => { e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; e.style.animationDelay = (i * 0.07) + 's'; e.classList.add('pop'); });
  const svg = $('#plot svg');
  if (svg) {
    svg.classList.add('draw');
    let i = 0;
    svg.querySelectorAll('path').forEach(p => { const st = (p.getAttribute('style') || '') + (p.getAttribute('fill') || ''); if (/90\.9|e8112d/i.test(st)) { p.classList.add('dotpop'); p.style.animationDelay = (0.25 + (i++ % 40) * 0.025) + 's'; } });
  }
  root.querySelectorAll('.side .big, .headline b').forEach(countUp);
}
