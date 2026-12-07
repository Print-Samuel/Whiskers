import { WebR } from 'webr';
import fs from 'fs';
const R = JSON.parse(fs.readFileSync('/tmp/whiskers-gallery-repro.json', 'utf8'));
const webR = new WebR({ interactive: false }); await webR.init();
await webR.FS.writeFile('/tmp/whiskers.R', new TextEncoder().encode(fs.readFileSync(new URL('../../docs/r/whiskers.R', import.meta.url), 'utf8')));
let ok = 0, bad = 0;
for (const e of R) {
  const lines = e.code.split('\n'); const i = lines.findIndex(l => l.startsWith('datos <-'));
  if (i < 0) { console.log('NO datos line', e.name); bad++; continue; }
  lines[i] = `datos <- read.delim(text = ${JSON.stringify(e.tsv)}, check.names = FALSE, stringsAsFactors = FALSE)`;
  const code = lines.filter(l => !l.startsWith('source(')).join('\n').replace(/file = "[^"]*\.(svg|pdf|png)"/g, 'file = "/tmp/out.svg"');
  try {
    const out = await webR.evalRString(`source('/tmp/whiskers.R'); ${code}\n if (exists('res') && is.list(res) && !is.null(res$omnibus$p)) format(res$omnibus$p, digits = 12) else "ran"`);
    const exp = e.web && e.web.p;
    if (out === 'ran' || exp == null) { ok++; console.log('ran without error', e.name); }
    else if (Math.abs(parseFloat(out) - exp) <= 1e-9 * Math.max(1, Math.abs(exp))) { ok++; console.log('same p', e.name, out); }
    else { bad++; console.log('MISMATCH', e.name, 'web', exp, 'R', out); }
  } catch (err) { bad++; console.log('R ERROR', e.name, String(err).slice(0, 400)); }
}
console.log('gallery repro ok', ok, 'bad', bad); process.exit(0);
