// Smash animation bench (runs in the page anim.html; driven by anim.mjs). It plays real sim points with the reading bot and draws
// each frame with the game's own renderer (render3d.js, unchanged), then measures the drawn Scout against the sim:
//   contact: the racquet's string-bed centre (and the rig's sweet spot) against the ball at the sim's contact tick, with and without the warp
//   seen:    the same at the drawn frame nearest the contact, at the chosen frame rate
//   feet:    the drift of a planted foot per frame, per clip (walk / run / sprint also give the clip speed against the ground speed)
//   pops:    the second difference of key bone positions per frame, at clip changes against steady play
//   clips:   the stroke clip on screen at contact against the shot the sim played
import * as THREE from 'three';
await import('/smash/' + (new URLSearchParams(location.search).get('r3') || 'render3d.js')); // ?r3=render3d_before.js: the renderer as it is on main (anim.mjs --before)
const R = window.SmashR3, C = window.SMASH_CFG, Sim = window.SmashSim, HZ = C.hz;
await R.init(document.getElementById('gl'), C);
if (!R.ready) throw new Error('renderer failed: ' + R.error);
const v3 = (x, y, z) => new THREE.Vector3(x, z, -y);
const KEY = ['footL', 'footR', 'toeL', 'toeR', 'handR', 'handL', 'head', 'hips'];
const wp = o => o.getWorldPosition(new THREE.Vector3());

// the racquet's string-bed centre in the socket frame: the head is the top of the racquet, its centre one head half-length below the tip
const headLocal = new Map();
function stringCentre(pl) {
  const g = pl.racquet; if (!g) return null;
  let h = headLocal.get(g);
  if (!h) { const m = g.getObjectByName('racquet'); m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox, b = (bb.max.x - bb.min.x) / 2; h = new THREE.Vector3((bb.max.x + bb.min.x) / 2, bb.max.y - b * C.racquet.headAspect, (bb.max.z + bb.min.z) / 2); headLocal.set(g, h); }
  g.updateMatrixWorld(true); return g.localToWorld(h.clone());
}
// what clip the sim's shot calls for (the renderer's own rule set, from the shot the sim actually played)
function wantClip(L) {
  if (/^serve/.test(L.kind)) return 'serve';
  if (L.kind === 'smash') return 'smash';
  if (L.kind === 'volley' || (L.volley && L.kind === 'block')) return L.fore ? 'volley_fh' : 'volley_bh';
  if (L.kind === 'slice' && !L.fore) return 'backhand_slice';
  const low = L.z < 0.74 && R.players.H.acts.forehand_low; // the renderer's low clips (LOW_Z in render3d.js)
  return L.fore ? (low ? 'forehand_low' : 'forehand') : (low ? 'backhand_low' : 'backhand');
}

let META = null, TOE_GROUND = null;
const cpOf = pl => { const cm = META && META.clips[pl.cur]; if (!cm || !cm.contact_point_gltf) return null; pl.root.updateMatrixWorld(true); return pl.root.localToWorld(new THREE.Vector3().fromArray(cm.contact_point_gltf)); };
window.runBench = async (o) => {
  if (TOE_GROUND == null) TOE_GROUND = window.clipSpeed('walk').toeGround;
  META = META || await (await fetch('assets/scout/scout_anims.json')).json();
  R.noWarp = !o.warp;
  const res = { contact: [], seen: [], feet: {}, pops: { change: [], steady: [] }, move: {}, frames: 0, points: 0 };
  const cam = { fov: 40, up: [0, 0, 1], p: [0, -C.court.L - 12, 6.5], t: [0, 0, 0.5] };
  const rand = Sim.rng(o.seed0 || 1);
  for (let pt = 0; pt < o.points; pt++) {
    const S = Sim.create(C, { seed: (o.seed0 || 1) * 1000 + pt * 31, opp: o.opp, surface: o.surface, server: pt % 2 ? 'H' : 'O', side: pt % 4 < 2 ? 'deuce' : 'ad' });
    const G = { vis: { H: { hopT: -1e9 }, O: { hopT: -1e9 }, mood: {}, parts: [], ringH: null }, practice: false, cur: { opp: o.opp }, sel: { racquet: 'carrot100', strings: 'poly' }, trail: [], ends: 0 };
    const hist = { H: [], O: [] }; let nextFrame = 0, lastNow = 0, fxSeen = 0;
    const draw = (forced) => {
      const now = S.tick / HZ * 1000, dt = Math.max(1e-4, (now - lastNow) / 1000); lastNow = now;
      R.render({ S, G, W: 480, H: 270, cam, dt, now, walk: null, surface: o.surface, score: '' });
      res.frames++;
      return now;
    };
    while (S.phase !== 'over' && S.tick < 60 * HZ) {
      for (const e of Sim.bot(S, { rand, noiseMs: o.noiseMs ?? 25, read: true })) Sim.input(S, e);
      const k = S.log.length; Sim.step(S);
      for (const f of S.fx) if (f.id > fxSeen) { fxSeen = f.id; const now = S.tick / HZ * 1000;
        if (f.t === 'strike') { const oth = f.who === 'H' ? 'O' : 'H', P = S.pl[oth]; if (Math.hypot(P.vx, P.vy) < 1.5) G.vis[oth].hopT = now; }
        if (f.t === 'point') { G.vis.mood[f.winner] = { v: 1, t0: now, how: f.how }; G.vis.mood[f.winner === 'H' ? 'O' : 'H'] = { v: -1, t0: now, how: f.how }; } }
      const hits = S.log.slice(k).filter(e => e.type === 'hit' || e.type === 'serve');
      // the contact tick: draw it exactly (a frame landing here), measure the racquet against the ball
      if (hits.length && o.contact) {
        draw(true);
        for (const e of hits) {
          const pl = R.players[e.who], B = S.ball, k = (S.tick - e.tick) / HZ, ball = v3(B.x - B.vx * k, B.y - B.vy * k, B.z - B.vz * k), /* the sim has stepped once since the contact: back to the contact point */ sc = stringCentre(pl), sw = pl.rt.sweetSpot(), L = S.lastShot;
          res.contact.push({ who: e.who, kind: L.kind, clip: pl.cur, want: wantClip(L), err: Math.round((L.err || 0) * 1000), z: +B.z.toFixed(2), dStr: sc ? +sc.distanceTo(ball).toFixed(3) : null, dSweet: +sw.distanceTo(ball).toFixed(3),
            warp: +(pl.rt.lastWarp || 0).toFixed(2), miss: +(pl.miss || 0).toFixed(3), dCp: cpOf(pl) ? +cpOf(pl).distanceTo(ball).toFixed(3) : null, wClip: +(pl.w[pl.cur] || 0).toFixed(3) });
        }
      }
      if (S.tick >= nextFrame) {
        nextFrame += HZ / o.fps;
        draw(false);
        for (const who of ['H', 'O']) {
          const pl = R.players[who], P = S.pl[who], b = pl.rt.bones, row = { clip: pl.cur, w: pl.w[pl.cur] || 0, sp: Math.hypot(P.vx, P.vy), t: S.tick, net: Math.abs(Math.atan2(Math.sin(pl.holder.rotation.y - (P.f > 0 ? Math.PI : 0)), Math.cos(pl.holder.rotation.y - (P.f > 0 ? Math.PI : 0)))), lat: Math.abs(P.vx * Math.cos(P.f > 0 ? Math.PI : 0) + P.vy * Math.sin(P.f > 0 ? Math.PI : 0)) / Math.max(1e-6, Math.hypot(P.vx, P.vy)), face: Math.abs(Math.atan2(Math.sin(pl.holder.rotation.y - Math.atan2(P.vx, -P.vy)), Math.cos(pl.holder.rotation.y - Math.atan2(P.vx, -P.vy)))) };
          for (const n of KEY) row[n] = wp(b[n]);
          hist[who].push(row); const H = hist[who], n = H.length;
          if (n >= 3) {
            const a = H[n - 3], m = H[n - 2], c = H[n - 1], dtF = (c.t - m.t) / HZ;
            // pops: the largest second difference among the key bones, scaled to a 60 fps frame
            let pop = 0; for (const nm of KEY) pop = Math.max(pop, c[nm].clone().sub(m[nm]).sub(m[nm].clone().sub(a[nm])).length());
            pop *= (1 / 60 / dtF) ** 2;
            const changed = a.clip !== c.clip || m.clip !== c.clip;
            (changed ? res.pops.change : res.pops.steady).push({ pop: +pop.toFixed(4), from: a.clip, to: c.clip, who });
            // feet: a foot is planted when it is within 3 cm of its lowest height this point; its drift is the ground-plane motion
            for (const f of ['toeL', 'toeR']) { // a toe on the ground: within 1 cm (model) of the court, at both ends of the step
              const yMin = TOE_GROUND; // the toe's height when it stands on the court (measured from the walk clip in place)
              if (m[f].y < yMin + 0.0145 && c[f].y < yMin + 0.0145) {
                const d = Math.hypot(c[f].x - m[f].x, c[f].z - m[f].z) / dtF / 60; // metres per 60 fps frame
                (res.feet[c.clip] = res.feet[c.clip] || []).push(+d.toFixed(4));
                if (/^(walk|run|run_carry|stride|sprint|sprint_carry|backpedal|shuffle_L|shuffle_R)$/.test(c.clip) && c.w > 0.9) (res.move[c.clip] = res.move[c.clip] || []).push([+(d * 60).toFixed(3), +c.sp.toFixed(2), +c.face.toFixed(2), +m.w.toFixed(2), +c.net.toFixed(2), +c.lat.toFixed(2), f === 'toeL' ? 'L' : 'R']);
              }
            }
          }
        }
        // the drawn frame nearest each contact (what the player sees at this frame rate)
        for (const who of ['H', 'O']) {
          if (S.lastHitter === who && S.tick - S.lastHitTick >= 0 && S.tick - S.lastHitTick < HZ / o.fps && S.lastHitTick !== res['seen' + who]) {
            res['seen' + who] = S.lastHitTick;
            const pl = R.players[who], sc = stringCentre(pl), B = S.ball; // the ball has moved on since the contact: where it was at the contact
            if (sc && B) res.seen.push({ who, after: S.tick - S.lastHitTick, dBall: +sc.distanceTo(v3(B.x, B.y, B.z)).toFixed(3) });
          }
        }
      }
    }
    res.points++;
  }
  return res;
};
const await_meta = Object.fromEntries(Object.entries(await (await fetch('assets/scout/scout_anims.json')).json()).filter(([k]) => k === 'clips').flatMap(([, c]) => Object.entries(c).filter(([, v]) => v.speed).map(([k, v]) => [k, v.speed])));
window.benchReady = true;

// a movement clip's own ground speed: play it in place at 1x and measure how fast a grounded toe moves backwards.
// A clip whose `speed` in scout_anims.json matches this plays with no foot slide at the renderer's rate (sim speed / (speed x scale)).
window.clipSpeed = (name) => {
  // gated on the ground: a toe counts only on frames where it is within 1 cm of its lowest height at both ends of the step
  // (run and sprint have a flight phase, so the lower foot is often the swing foot)
  const pl = R.players['H'], act = pl.acts[name]; if (!act) return null;
  for (const [n, a] of Object.entries(pl.acts)) { a.setEffectiveWeight(n === name ? 1 : 0); }
  pl.holder.position.set(0, 0, 0); pl.holder.rotation.set(0, 0, 0);
  const d = act.getClip().duration, dt = 1 / 240, rows = [];
  const t0 = 1 / 30, len = d - t0; // the loop's keys run from frame 1 (1/30 s) to the end, which repeats frame 1
  for (let t = 0; t < len * 2; t += dt) { act.time = t0 + (t % len); pl.mixer.update(0); pl.root.updateMatrixWorld(true);
    rows.push({ L: wp(pl.rt.bones.toeL), R: wp(pl.rt.bones.toeR) }); }
  const sp = [], min = { L: Math.min(...rows.map(r => r.L.y)), R: Math.min(...rows.map(r => r.R.y)) };
  for (let i = 1; i < rows.length; i++) for (const f of ['L', 'R']) { const a = rows[i - 1][f], b = rows[i][f];
    if (a.y < min[f] + 0.01 * 1.45 && b.y < min[f] + 0.01 * 1.45) sp.push(Math.hypot(b.x - a.x, b.z - a.z) / dt); }
  sp.sort((x, y) => x - y);
  const meta = await_meta[name];
  return { name, duration: +d.toFixed(3), plantedFootMed: sp.length ? +sp[sp.length >> 1].toFixed(3) : null, groundedShare: +(sp.length / (2 * (rows.length - 1))).toFixed(2), toeGround: Math.min(min.L, min.R), metaSpeedScaled: meta ? +(meta * pl.holder.scale.x).toFixed(3) : null };
};

// each stroke clip at its contact frame: where the clip's stored contact point (scout_anims.json contact_point_gltf) sits against the
// racquet that is drawn (the kit racquet's string-bed centre, and the rig's sweet spot), in the model's own frame (metres before the 1.45x)
window.contactOffsets = async () => {
  const meta = await (await fetch('assets/scout/scout_anims.json')).json(), pl = R.players.H, out = {};
  pl.holder.position.set(0, 0, 0); pl.holder.rotation.set(0, 0, 0);
  for (const [name, cm] of Object.entries(meta.clips)) {
    if (cm.sport !== 'tennis' || !cm.contact_point_gltf || !pl.acts[name]) continue;
    for (const [n, a] of Object.entries(pl.acts)) a.setEffectiveWeight(n === name ? 1 : 0);
    pl.acts[name].time = cm.contact_time; pl.mixer.update(0); pl.root.updateMatrixWorld(true);
    const cp = pl.root.localToWorld(new THREE.Vector3().fromArray(cm.contact_point_gltf)), sc = stringCentre(pl), sw = pl.rt.sweetSpot();
    const loc = v => pl.root.worldToLocal(v.clone());
    out[name] = { strMinusCp: loc(sc).sub(new THREE.Vector3().fromArray(cm.contact_point_gltf)).toArray().map(x => +x.toFixed(3)), worldGap: +sc.distanceTo(cp).toFixed(3), sweetGap: +sw.distanceTo(cp).toFixed(3) };
  }
  return out;
};

// a picture of one contact: play points until Scout's nth contact with a given clip, draw that tick from a close side camera
window.shotAt = async (o) => {
  const cv = document.getElementById('gl'); cv.width = 960; cv.height = 540; cv.style.width = '960px'; cv.style.height = '540px';
  const rand = Sim.rng(o.seed0 || 1); let seen = 0;
  for (let pt = 0; pt < 40; pt++) {
    const S = Sim.create(C, { seed: (o.seed0 || 1) * 1000 + pt * 31, opp: o.opp, surface: o.surface, server: pt % 2 ? 'H' : 'O', side: pt % 4 < 2 ? 'deuce' : 'ad' });
    const G = { vis: { H: { hopT: -1e9 }, O: { hopT: -1e9 }, mood: {}, parts: [], ringH: null }, practice: false, cur: { opp: o.opp }, sel: { racquet: 'carrot100', strings: 'poly' }, trail: [], ends: 0 };
    let last = 0, next = 0;
    const draw = cam => { const now = S.tick / HZ * 1000, dt = Math.max(1e-4, (now - last) / 1000); last = now; R.render({ S, G, W: 960, H: 540, cam, dt, now, walk: null, surface: o.surface, score: '' }); };
    while (S.phase !== 'over' && S.tick < 60 * HZ) {
      for (const e of Sim.bot(S, { rand, noiseMs: o.noiseMs ?? 25, read: true })) Sim.input(S, e);
      const k = S.log.length; Sim.step(S);
      const P = S.pl.H, cam = { fov: 30, up: [0, 0, 1], p: [P.x + 3.2, P.y - 0.6, 1.4], t: [P.x, P.y + 0.3, 1.0] };
      const hit = S.log.slice(k).find(e => e.type === 'hit' && e.who === 'H');
      if (hit && R.players.H.cur === o.clip && ++seen === (o.nth || 1)) { draw(cam); return { tick: S.tick, err: Math.round(S.lastShot.err * 1000), z: +S.ball.z.toFixed(2) }; }
      if (S.tick >= next) { next += HZ / 60; draw(cam); }
    }
  }
  return null;
};
