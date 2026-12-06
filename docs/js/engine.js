// WebR wrapper: starts R, loads the Whiskers sources, runs one analysis, returns parsed JSON.
import { WebR, ChannelType } from '../webr/webr.js';
let webR = null, ready = null;
export function start(onStatus = () => {}) {
  if (ready) return ready;
  ready = (async () => {
    webR = new WebR({ baseUrl: new URL('./webr/', location.href).href, channelType: ChannelType.PostMessage });
    await webR.init();
    onStatus('sources');
    for (const f of ['cld.R', 'stats.R', 'plots.R', 'json.R', 'api.R']) {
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
export async function run(ds, opts) {
  await start();
  await bindVec('wh_g', 'chr', ds.group.map(String));
  await bindVec('wh_v', 'num', ds.value);
  if (ds.factor2) await bindVec('wh_f', 'chr', ds.factor2.map(String)); else await webR.evalRVoid('wh_f <- NULL');
  await bindVec('wh_alpha', 'num', [opts.alpha]);
  await bindVec('wh_test', 'chr', [opts.test]);
  await bindVec('wh_ylab', 'chr', [opts.ylab || 'Value']);
  await bindVec('wh_xlab', 'chr', [opts.xlab || 'Group']);
  const s = await webR.evalRString('wh_run(wh_g, wh_v, wh_f, wh_alpha, wh_test, wh_ylab, wh_xlab)');
  return JSON.parse(s);
}
