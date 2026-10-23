// Sixes foot slip: the fielders in the demo innings (?demo), the game's own page and renderer in a throwaway headless Chrome, read
// through the game's hook window.__fieldDbg() (sixes/prototype/src/fielders.js). Each frame, for every visible fielder on a steady run
// clip (walk, run or sprint at weight 0.97 or more): its ground speed (its world position) and the speed of a toe on the ground (within
// 1 cm, model, of that fielder's lowest toe height on those frames). Slip share = planted toe speed / ground speed, the median.
// node tools/mechanics/sixes/feet.mjs [--before-loop] [--seconds 90] [--json out.json]
//   --before-loop: the same bundle with runCycle's loop as it was before 5b7d73c (cycle over [0, duration], so it holds frame 1)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const beforeLoop = argv.includes('--before-loop'), secs = +(opt('seconds') || 90), jsonAt = opt('json');
let over = {};
if (beforeLoop) {
  const src = fs.readFileSync(path.join(ROOT, 'sixes/prototype/app3d.bundle.js'), 'utf8');
  const re = /(\w+)=(\w+)\(\),(\w+)=(\w+)\((\w+),(\w+)\)-\1;return \5\.runT=\(\(\5\.runT\|\|0\)\+(\w+)\*(\w+)\)%\3,\{clip:\6,time:\1\+\5\.runT\}/;
  const m = re.exec(src); if (!m) throw new Error('runCycle not found in the bundle: the before-loop patch no longer applies');
  const [all, l, , c, Il, n, r, e, a] = m;
  over['/sixes/prototype/app3d.bundle.js'] = src.replace(all, `${l}=0,${c}=${Il}(${n},${r});return ${n}.runT=((${n}.runT||0)+${e}*${a})%${c},{clip:${r},time:${n}.runT}`);
}
const SAMPLER = `(() => {
  const S = window.__feetS = { rows: [], fps: [], f: new Map() }; let last = performance.now();
  const tick = now => { const dt = (now - last) / 1000; last = now; if (S.fps.length < 4000) S.fps.push(dt);
    for (const d of window.__fieldDbg()) {
      const k = d.name, prev = S.f.get(k), ok = d.rig && d.rig.holder && /^(walk|run|sprint)$/.test(d.clip) && d.weight >= 0.97;
      if (!ok) { S.f.delete(k); continue; }
      const h = d.rig.holder.getWorldPosition(d.rig.holder.position.clone()); d.x = h.x; d.y = h.z; // the hook's x / y / visible are commented out at c81b98d: the rig holder is the fielder's position
      const b = d.rig.bones, L = b.toeL.getWorldPosition(b.toeL.position.clone()), R = b.toeR.getWorldPosition(b.toeR.position.clone());
      const st = prev || { min: { L: 1e9, R: 1e9 }, n: 0 }; st.min.L = Math.min(st.min.L, L.y); st.min.R = Math.min(st.min.R, R.y); st.n++;
      if (prev && prev.p && dt > 0.005 && dt < 0.025 && st.n > 10) {
        const gs = Math.hypot(d.x - prev.p.x, d.y - prev.p.y) / dt;
        if (gs > 0.3) for (const [f, p, q] of [['L', L, prev.p.L], ['R', R, prev.p.R]]) if (p.y < st.min[f] + 0.0145 && q.y < st.min[f] + 0.0145) S.rows.push([d.clip, +gs.toFixed(3), +(Math.hypot(p.x - q.x, p.z - q.z) / dt).toFixed(3)]);
      }
      st.p = { x: d.x, y: d.y, L, R }; S.f.set(k, st);
    }
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); return window.__fieldDbg().length; })()`;

const srv = await serve(ROOT, over), ch = await launch();
try {
  await ch.page.size(1280, 720);
  await ch.page.goto(srv.url + '/sixes/prototype/index.html?demo');
  for (let i = 0; i < 200 && !(await ch.page.eval('!!(window.__fieldDbg && window.__sceneReady && window.__sceneReady())')); i++) await new Promise(r => setTimeout(r, 300));
  const n = await ch.page.eval(SAMPLER);
  await new Promise(r => setTimeout(r, secs * 1000));
  const rows = await ch.page.eval('window.__feetS.rows'), dts = await ch.page.eval('window.__feetS.fps');
  const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : null; };
  const by = c => { const b = rows.filter(r => r[0] === c); return { frames: b.length, groundMs: b.length ? +pct(b.map(r => r[1]), 0.5).toFixed(2) : null, slip: b.length ? +pct(b.map(r => r[2] / r[1]), 0.5).toFixed(3) : null, slipP90: b.length ? +pct(b.map(r => r[2] / r[1]), 0.9).toFixed(3) : null }; };
  const res = { build: beforeLoop ? 'before the loop fix (runCycle over [0, duration])' : 'this tree', fielders: n, seconds: secs, fps: dts.length ? +(1 / pct(dts, 0.5)).toFixed(1) : null, walk: by('walk'), run: by('run'), sprint: by('sprint') };
  if (jsonAt) fs.writeFileSync(jsonAt, JSON.stringify(res, null, 1));
  console.log(JSON.stringify(res), ch.page.errors.length ? 'page errors: ' + ch.page.errors.slice(0, 3).join(' | ') : '');
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(0), 50); }
