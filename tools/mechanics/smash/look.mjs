// Smash look bench: where each player's head points, by phase and role. The game's own page (?demo, a match the bot plays) in a throwaway
// headless Chrome; each rendered frame, for both players: the head bone's forward direction, as a pitch (degrees below level; + = looking
// down) and the angle to the opponent's chest. Per phase (ready = the server holds the ball, toss, play) and role (server, receiver).
// node tools/mechanics/smash/look.mjs [--seconds 60] [--ref <git ref>] (--ref: render3d.js from that commit, the before)
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const secs = +opt('seconds', 60), ref = opt('ref', null);
const over = ref ? { '/smash/render3d.js': execFileSync('git', ['show', `${ref}:smash/render3d.js`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }) } : {};
const PAGE = `(() => { const R3 = window.SmashR3, rec = window.__look = [], orig = R3.render;
  R3.render = st => { orig(st); const S = st.S; if (!S || rec.length > 40000) return;
    for (const w of ['H', 'O']) { const pl = R3.players[w], o = R3.players[w === 'H' ? 'O' : 'H']; if (!pl || !pl.root) continue; const head = pl.root.getObjectByName('head'); if (!head) continue;
      const V = head.position.constructor, q = head.getWorldQuaternion(new head.quaternion.constructor()), f = new V(0, 0, 1).applyQuaternion(q), hp = head.getWorldPosition(new V());
      const to = o.holder.position.clone().setY(1.0).sub(hp).normalize();
      rec.push([S.phase, S.server === w ? 'server' : 'receiver', +(Math.asin(Math.max(-1, Math.min(1, -f.y))) * 57.3).toFixed(1), +(Math.acos(Math.max(-1, Math.min(1, f.dot(to)))) * 57.3).toFixed(1)]); } };
  return true; })()`;
const srv = await serve(ROOT, over), ch = await launch();
try {
  await ch.page.size(1280, 720);
  await ch.page.goto(srv.url + '/smash/index.html?demo');
  for (let i = 0; i < 200 && !(await ch.page.eval('!!(window.SmashR3 && window.SmashR3.ready && window.__smash && window.__smash.S)')); i++) await new Promise(r => setTimeout(r, 300));
  await ch.page.eval('__smash.api.startMatch()'); await ch.page.eval(PAGE);
  await new Promise(r => setTimeout(r, secs * 1000));
  const F = JSON.parse(await ch.page.eval('JSON.stringify(window.__look)', 120000)), by = {};
  for (const [ph, role, pitch, toOpp] of F) { const k = ph + ' ' + role; (by[k] = by[k] || { pitch: [], toOpp: [] }).pitch.push(pitch); by[k].toOpp.push(toOpp); }
  const med = a => { const s = [...a].sort((x, y) => x - y); return +s[s.length >> 1].toFixed(1); };
  const out = Object.fromEntries(Object.entries(by).filter(([k]) => /^(ready|toss|play) /.test(k)).map(([k, v]) => [k, { frames: v.pitch.length, pitchDownDeg: med(v.pitch), pitchDownP90: +[...v.pitch].sort((x, y) => x - y)[Math.floor(0.9 * (v.pitch.length - 1))].toFixed(1), downOver20: +(v.pitch.filter(p => p > 20).length / v.pitch.length).toFixed(2), offOpponentDeg: med(v.toOpp) }]));
  console.log(JSON.stringify({ build: ref || 'this tree', out, pageErrors: ch.page.errors.slice(0, 3) }, null, 1));
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(0), 50); }
