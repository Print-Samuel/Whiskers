// Saving, reopening and sharing an analysis: the table, the column choices, the options and the chart style as one small JSON.
const rep = function (k, v) { const o = this[k]; return o instanceof Date ? { $d: o.toISOString() } : v; };
const rev = (k, v) => v && typeof v === 'object' && typeof v.$d === 'string' && Object.keys(v).length === 1 ? new Date(v.$d) : v;
export const stringify = o => JSON.stringify(o, rep);
export const parse = txt => JSON.parse(txt, rev);
const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = t => { const s = atob(t.replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(s, c => c.charCodeAt(0)); };
const MAX_BYTES = 40e6;   // a small link must not be able to inflate into gigabytes
async function pipe(bytes, stream) {
  const rd = new Blob([bytes]).stream().pipeThrough(stream).getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > MAX_BYTES) { await rd.cancel(); throw new Error('too large'); } parts.push(value); }
  const out = new Uint8Array(n); let k = 0; for (const v of parts) { out.set(v, k); k += v.length; } return out;
}
// token = "z." + deflate-raw (when the browser can) or "r." + plain UTF-8
export async function pack(obj) {
  const bytes = new TextEncoder().encode(stringify(obj));
  if (typeof CompressionStream === 'function') { try { return 'z.' + b64(await pipe(bytes, new CompressionStream('deflate-raw'))); } catch {} }
  return 'r.' + b64(bytes);
}
export async function unpack(tok) {
  const kind = tok.slice(0, 2), bytes = unb64(tok.slice(2));
  const raw = kind === 'z.' ? await pipe(bytes, new DecompressionStream('deflate-raw')) : kind === 'r.' ? bytes : (() => { throw new Error('bad token'); })();
  const o = parse(new TextDecoder().decode(raw)); if (!o || o.app !== 'whiskers') throw new Error('not a Whiskers session'); return o;
}
