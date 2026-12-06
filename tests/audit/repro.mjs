import { WebR } from 'webr';
import fs from 'fs';
const R = JSON.parse(fs.readFileSync('/tmp/whiskers-audit-repro.json', 'utf8'));
const webR = new WebR({ interactive: false }); await webR.init();
await webR.FS.writeFile('/tmp/whiskers.R', new TextEncoder().encode(fs.readFileSync(new URL('../../docs/r/whiskers.R', import.meta.url), 'utf8')));
let ok = 0, bad = 0;
for (const e of R) {
  const lines = e.code.split('\n'); const i = lines.findIndex(l => l.startsWith('datos <-'));
  if (i < 0) { console.log('NO datos line', e.name); bad++; continue; }
  const dec = e.name === 'dec_comma' ? ', dec=","' : '';
  lines[i] = `datos <- read.delim(text = ${JSON.stringify(e.tsv)}, check.names = FALSE, stringsAsFactors = FALSE${dec})`;
  const code = lines.filter(l => !l.startsWith('source(')).join('\n').replace(/file = "whiskers.svg"/, 'file = "/tmp/out.svg"');
  try {
    const out = await webR.evalRString(`source('/tmp/whiskers.R'); ${code.replace(/^res\$.*$/gm, '')}\n if (exists('res')) { if (!is.null(res$omnibus)) format(res$omnibus$p, digits=12) else format(res$table$F[1], digits=12) } else 'nores'`);
    const exp = e.kind === 'two' ? e.F[0] : e.p;
    const got = parseFloat(out);
    if (Math.abs(got - exp) <= 1e-9 * Math.max(1, Math.abs(exp))) ok++; else { bad++; console.log('MISMATCH', e.name, e.test, 'web', exp, 'R', out); }
  } catch (err) { bad++; console.log('R ERROR', e.name, e.test, String(err).slice(0, 300)); }
}
console.log('repro ok', ok, 'bad', bad); process.exit(0);
