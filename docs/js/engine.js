// WebR wrapper: starts R, loads the Whiskers sources, runs one analysis, returns parsed JSON.
import { WebR, ChannelType } from '../webr/webr.js';
let webR = null, ready = null;
export function start(onStatus = () => {}) {
  if (ready) return ready;
  ready = (async () => {
    webR = new WebR({ baseUrl: new URL('./webr/', location.href).href, channelType: ChannelType.PostMessage });
    await webR.init();
    onStatus('sources');
    for (const f of ['cld.R', 'stats.R', 'more.R', 'tools.R', 'plots.R', 'json.R', 'api.R']) {
      const txt = await (await fetch(new URL('./r/' + f, location.href))).text();
      await webR.FS.writeFile('/tmp/' + f, new TextEncoder().encode(txt));
      await webR.evalRVoid(`source('/tmp/${f}')`);
    }
    return true;
  })();
  ready.catch(() => { ready = null; });
  return ready;
}
async function bindVec(name, kind, arr) {
  const O = kind === 'num' ? webR.RDouble : webR.RCharacter;
  const obj = await new O(arr);
  await webR.objs.globalEnv.bind(name, obj);
}
export async function runBatch(ds, opts) {
  await start();
  const n = ds.group.length; await bindVec('wh_g', 'chr', ds.group.map(String)); await bindVec('wh_v', 'num', ds.matrix.flat()); await bindVec('wh_cols', 'chr', ds.columns); await bindVec('wh_n', 'num', [n]);
  await bindVec('wh_alpha', 'num', [opts.alpha]); await bindVec('wh_test', 'chr', [opts.test]);
  return JSON.parse(await webR.evalRString('wh_run_batch(wh_g, wh_v, wh_n, wh_cols, wh_alpha, wh_test)'));
}
export async function run(ds, opts) {
  await start();
  if (ds.outcome) {   // categorical outcome: counts per group
    await bindVec('wh_g', 'chr', ds.group.map(String)); await bindVec('wh_o', 'chr', ds.outcome.map(String)); await bindVec('wh_w', 'num', ds.weight);
    await bindVec('wh_alpha', 'num', [opts.alpha]); await bindVec('wh_xlab', 'chr', [opts.xlab || 'Group']);
    return JSON.parse(await webR.evalRString(`wh_run_cat(wh_g, wh_o, ${opts.hasCount ? 'wh_w' : 'NULL'}, wh_alpha, wh_xlab)`));
  }
  if (ds.id) {   // paired / repeated measures
    await bindVec('wh_g', 'chr', ds.group.map(String)); await bindVec('wh_v', 'num', ds.value); await bindVec('wh_id', 'chr', ds.id.map(String));
    await bindVec('wh_alpha', 'num', [opts.alpha]); await bindVec('wh_test', 'chr', [opts.test]); await bindVec('wh_ylab', 'chr', [opts.ylab || 'Value']); await bindVec('wh_xlab', 'chr', [opts.xlab || 'Condition']);
    return JSON.parse(await webR.evalRString('wh_run_paired(wh_g, wh_v, wh_id, wh_alpha, wh_test, wh_ylab, wh_xlab)'));
  }
  await bindVec('wh_g', 'chr', ds.group.map(String));
  await bindVec('wh_v', 'num', ds.value);
  if (ds.factor2) await bindVec('wh_f', 'chr', ds.factor2.map(String)); else await webR.evalRVoid('wh_f <- NULL');
  await bindVec('wh_alpha', 'num', [opts.alpha]);
  await bindVec('wh_test', 'chr', [opts.test]);
  await bindVec('wh_ylab', 'chr', [opts.ylab || 'Value']);
  await bindVec('wh_xlab', 'chr', [opts.xlab || 'Group']);
  if (opts.control) await bindVec('wh_control', 'chr', [opts.control]); else await webR.evalRVoid('wh_control <- NULL');
  const s = await webR.evalRString('wh_run(wh_g, wh_v, wh_f, wh_alpha, wh_test, wh_ylab, wh_xlab, FALSE, NULL, wh_control)');
  return JSON.parse(s);
}

// Extra tools (regression, dose-response, qPCR, survival, power). `vars` binds data vectors under wh_* names, `code` is a fixed R call built by the app
// (never from user text), and the answer is JSON. NA is sent as null.
export async function callTool(code, vars = {}) {
  await start();
  for (const [name, [kind, arr]] of Object.entries(vars)) {
    if (!/^wh_[a-z0-9_]+$/.test(name)) throw new Error('bad variable name');
    if (arr === null) { await webR.evalRVoid(`${name} <- NULL`); continue; }
    if (kind === 'num') { const o = await new webR.RDouble(arr.map(v => (v === null || v === undefined || !Number.isFinite(v) ? null : v))); await webR.objs.globalEnv.bind(name, o); }
    else await bindVec(name, 'chr', arr.map(String));
  }
  return JSON.parse(await webR.evalRString(code));
}
