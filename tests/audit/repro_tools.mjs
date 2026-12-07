// The exported R script of each tool example must give the same numbers as the app (run: python3 tests/audit/dump_tools.py first).
import { WebR } from 'webr';
import fs from 'fs';
const R = JSON.parse(fs.readFileSync('/tmp/tools-dump.json', 'utf8'));
const webR = new WebR({ interactive: false }); await webR.init();
await webR.FS.writeFile('/tmp/whiskers.R', new TextEncoder().encode(fs.readFileSync(new URL('../../docs/r/whiskers.R', import.meta.url), 'utf8')));
const leaves = (o, p = '', out = {}) => { if (typeof o === 'number') out[p] = o; else if (Array.isArray(o)) o.forEach((v, i) => leaves(v, p + '[' + i + ']', out)); else if (o && typeof o === 'object') for (const k of Object.keys(o)) leaves(o[k], p + '.' + k, out); return out; };
await webR.FS.writeFile('/tmp/json.R', new TextEncoder().encode(fs.readFileSync(new URL('../../R/json.R', import.meta.url), 'utf8')));   // the serialiser is not part of the downloadable script
let ok = 0, bad = 0;
for (const e of R) {
  await webR.FS.writeFile('/tmp/datos.csv', new TextEncoder().encode(e.tsv.split('\n').map(l => l.split('\t').join(',')).join('\n')));
  const code = e.script.replace('source("whiskers.R")', "source('/tmp/whiskers.R')").replace('read.csv("datos.csv")', 'read.csv("/tmp/datos.csv", check.names = FALSE)').replace(/file = "[^"]*\.(svg|pdf|png)"/g, 'file = "/tmp/o.svg"');
  try {
    const txt = await webR.evalRString(`${code}\nsource('/tmp/json.R'); wh_json(res)`);
    const mine = leaves(JSON.parse(txt)), app = leaves(e.j); let n = 0, worst = 0, miss = 0;
    for (const k of Object.keys(mine)) { if (!(k in app)) continue; n++; const d = Math.abs(mine[k] - app[k]) / Math.max(1, Math.abs(app[k])); if (d > 1e-6) { worst = Math.max(worst, d); console.log('  differs', e.name, k, mine[k], app[k]); } }
    if (n < 5 || worst > 0) { bad++; console.log('MISMATCH', e.name, 'compared', n, 'worst', worst); } else { ok++; console.log('same numbers', e.name, '(' + n + ' values)'); }
  } catch (err) { bad++; console.log('R ERROR', e.name, String(err).slice(0, 500)); }
}
console.log('tools repro ok', ok, 'bad', bad); process.exit(0);
