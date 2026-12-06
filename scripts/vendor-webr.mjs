// Copies the WebR runtime from node_modules into docs/webr so the page works offline and without any CDN.
import fs from 'fs';
const src = 'node_modules/webr/dist', dst = 'docs/webr';
fs.rmSync(dst, { recursive: true, force: true }); fs.mkdirSync(dst, { recursive: true });
for (const f of ['R.js', 'R.wasm', 'libRblas.so', 'libRlapack.so', 'webr-worker.js', 'webr.js', 'vfs']) fs.cpSync(`${src}/${f}`, `${dst}/${f}`, { recursive: true });
console.log('WebR copied to', dst);
