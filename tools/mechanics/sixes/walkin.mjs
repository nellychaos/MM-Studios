// Sixes walk-in bench: the fielders' walk in with the bowler's run-up (Nelson 2026-10-24, "the rabbits wiggle a lot on their walk-in as
// fielder which is distracting"). The demo innings in the game's own page (a throwaway headless Chrome); each frame, for each fielder
// who moves before the hit (the walk-in, a late carry back to the mark): the clip, the rate it plays at against its own drawn speed, the
// sway and the foot slip. Per walk-in (one fielder, one ball):
//   rate:     the clip's playback rate (clip seconds per second); fit = body speed / the clip's drawn speed (1.0 = the legs match the ground)
//   sway:     the hips' and the head's side-to-side swing across the line of travel, peak to peak (m), with the body's own path taken
//             out (the holder moves the body; the clip moves the hips about it). And the hips' yaw swing on the body (deg, against the root)
//   gaits:    the gait changes in the walk-in; walkInM: the distance walked in (the carry back to the walk-in path not counted)
//   slip:     a planted toe's speed over the body's speed (0 = the foot stays put; the toe within 1 cm, model, of the lowest toe)
// node tools/mechanics/sixes/walkin.mjs [--seconds 400] [--bundle <git ref>] [--json out.json]   (--bundle: app3d.bundle.js from a commit)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve, launch } from '../cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const secs = +(opt('seconds') || 400), bundleRef = opt('bundle'), jsonAt = opt('json');
const over = bundleRef ? { '/sixes/prototype/app3d.bundle.js': execFileSync('git', ['show', `${bundleRef}:sixes/prototype/app3d.bundle.js`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }) } : {};
const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'sixes/prototype/assets/scout/scout_anims.json'), 'utf8')), CLIPS = meta.clips || meta, SCALE = 1.45;

const REC = `(() => { const rec = window.__walkRec = { frames: [] }; let ballN = -1, lastS = null;
  const tick = now => { const G = window.__G, S = G && G.S, D = window.__fieldDir;
    if (S && S !== lastS) { lastS = S; ballN++; }
    if (S && D && D.team && !S.hit && rec.frames.length < 200000) {
      const V = () => new (D.team[0].group.position.constructor)();
      for (const f of D.team) { const R = f.rig; if (!R || !R.holder || !f.group.visible) continue;
        const h = R.holder.getWorldPosition(V()), hip = (R.bones.hips || R.root).getWorldPosition(V()), head = (R.bones.head || R.root).getWorldPosition(V()),
          hq = (R.bones.hips || R.root).getWorldQuaternion(new R.holder.quaternion.constructor()), fw = V().set(0, 0, 1).applyQuaternion(hq), rw = V().set(0, 0, 1).applyQuaternion(R.root.getWorldQuaternion(new R.holder.quaternion.constructor())), a = R.acts[R.cur];
        const tl = R.bones.toeL && R.bones.toeL.getWorldPosition(V()), tr = R.bones.toeR && R.bones.toeR.getWorldPosition(V());
        rec.frames.push([+(now / 1000).toFixed(4), ballN, f.name, R.cur, a ? +a.time.toFixed(4) : null, +(R.w[R.cur] || 0).toFixed(2), h.x, h.y, hip.x, hip.y, head.x, head.y, Math.atan2(fw.y, fw.x), tl ? tl.x : 0, tl ? tl.y : 0, tl ? tl.z : 0, tr ? tr.x : 0, tr ? tr.y : 0, tr ? tr.z : 0, +(f.speed || 0).toFixed(3), !!f.carry, Math.atan2(rw.y, rw.x)]); } }
    requestAnimationFrame(tick); };
  requestAnimationFrame(tick); return true; })()`;

const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.floor(p * (s.length - 1))].toFixed(3) : null; };
function analyse(rows) {
  const runs = new Map(); // one fielder, one ball
  for (const r of rows) { const k = r[1] + ' ' + r[2]; if (!runs.has(k)) runs.set(k, []); runs.get(k).push(r); }
  const per = [], rates = {}, fits = {}, slips = {}, clipFrames = {};
  for (const L of runs.values()) {
    const mv = []; let gaits = 0, lastGait = null, minToe = 1e9, walked = 0;
    for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i], dt = b[0] - a[0]; if (dt <= 0 || dt > 0.05) continue;
      const dx = b[6] - a[6], dy = b[7] - a[7], sp = Math.hypot(dx, dy) / dt; if (sp < 0.15) continue;
      const clip = b[3], cs = CLIPS[clip] && CLIPS[clip].speed; if (!b[20]) walked += sp * dt; // the walk-in itself (not the carry back to it)
      if (/^(walk|walk_brisk|run|stride|sprint)$/.test(clip) && b[5] > 0.9) { clipFrames[clip] = (clipFrames[clip] || 0) + 1;
        if (lastGait && clip !== lastGait) gaits++; lastGait = clip;
        if (a[3] === clip && a[4] != null && b[4] != null && b[4] >= a[4]) (rates[clip] = rates[clip] || []).push((b[4] - a[4]) / dt);
        if (cs) (fits[clip] = fits[clip] || []).push(sp / (cs * SCALE)); }
      const ux = dx / (sp * dt), uy = dy / (sp * dt); // the travel direction
      mv.push({ hipLat: (b[8] - b[6]) * -uy + (b[9] - b[7]) * ux, headLat: (b[10] - b[6]) * -uy + (b[11] - b[7]) * ux, yaw: Math.atan2(Math.sin(b[12] - b[21]), Math.cos(b[12] - b[21])) }); // the hips' turn on the body (the holder's facing)
      minToe = Math.min(minToe, b[15], b[18]);
      for (const [o] of [[13], [16]]) if (a[o + 2] < minToe + 0.0145 && b[o + 2] < minToe + 0.0145) (slips[clip] = slips[clip] || []).push(Math.hypot(b[o] - a[o], b[o + 1] - a[o + 1]) / dt / sp); }
    if (mv.length < 20) continue;
    // the swing about its own running mean (a 0.5 s window), so a slow lean or turn is not counted as sway
    const sw = key => { const v = mv.map(m => m[key]), w = 15, d = v.map((x, i) => { const s = v.slice(Math.max(0, i - w), i + w + 1); return x - s.reduce((p, c) => p + c, 0) / s.length; }); return q(d, 0.95) - q(d, 0.05); };
    per.push({ hipSwayM: sw('hipLat'), headSwayM: sw('headLat'), yawSwayDeg: sw('yaw') * 57.3, gaits, walked });
  }
  const med = k => q(per.map(p => p[k]), 0.5), p90 = k => q(per.map(p => p[k]), 0.9);
  const sum = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v.length >= 20).map(([k, v]) => [k, { n: v.length, med: q(v, 0.5), p90: q(v, 0.9), max: q(v, 1) }]));
  return { walkIns: per.length, clipFrames, rate: sum(rates), fit: sum(fits), slip: sum(slips),
    sway: { hipM: { med: med('hipSwayM'), p90: p90('hipSwayM') }, headM: { med: med('headSwayM'), p90: p90('headSwayM') }, hipYawDeg: { med: +med('yawSwayDeg').toFixed(1), p90: +p90('yawSwayDeg').toFixed(1) } },
    gaitChanges: { med: med('gaits'), p90: p90('gaits'), max: q(per.map(p => p.gaits), 1) }, walkInM: { med: med('walked'), p90: p90('walked'), max: q(per.map(p => p.walked), 1) } };
}

const srv = await serve(ROOT, over), ch = await launch();
try {
  await ch.page.size(1280, 720);
  await ch.page.goto(srv.url + '/sixes/prototype/index.html?demo');
  for (let i = 0; i < 200 && !(await ch.page.eval('!!(window.__fieldDir && window.__sceneReady && window.__sceneReady())')); i++) await new Promise(r => setTimeout(r, 300));
  await ch.page.eval(REC);
  await new Promise(r => setTimeout(r, secs * 1000));
  const rows = await ch.page.eval('window.__walkRec.frames', 300000); if (opt('rows')) fs.writeFileSync(opt('rows'), JSON.stringify(rows));
  const res = { build: bundleRef || 'this tree', seconds: secs, ...analyse(rows), pageErrors: ch.page.errors.slice(0, 5) };
  if (jsonAt) fs.writeFileSync(jsonAt, JSON.stringify(res, null, 1));
  console.log(JSON.stringify(res, null, 1));
} finally { ch.close(); srv.close(); setTimeout(() => process.exit(0), 50); }
