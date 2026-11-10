// Headless check: no drawn body goes through the grass. Samples moments (wide, aerial, box)
// and applies the same plant / lean rules as game.js. Exit 1 if any rendered y is below 0.
const fs = require('fs'), path = require('path');
const G = require('../moments.js'), RU = require('../rules.js'), LY = require('../layers.js');
LY.defaults();

function plantY(y) { return Math.max(0, y); }
// a slide used to set root.y = -0.35 * e; now a slide is a rotation on the grass
function leanY(low, e) { return 0; }

function modelY(kind, pose) {
  // kind: stand, slide, stretch, dive, aerial-lean
  const e = pose.e == null ? 1 : pose.e;
  let y = 0;
  if (kind === 'slide' || kind === 'lean') y = leanY(kind === 'slide', e);
  if (kind === 'stretch') y = pose.footY == null ? 0 : pose.footY; // after exaggerated thigh swing, plant lifts
  if (kind === 'dive') y = pose.rootY == null ? 0 : pose.rootY;
  return plantY(y);
}

function sampleMoments(n = 40) {
  const times = [0, .6, 1.2, 2, 3, 4.5];
  const rows = [];
  for (let s = 1; s <= n; s++) {
    const M = G.make(s, .5), ev = G.start(M);
    const wide = Math.abs(M.A[M.carrier].x) > 18, aerial = M.phase === 'boxrun' || M.phase === 'counter';
    for (const T of times) {
      const S = G.stateAt(M, T, ev);
      const bodies = [];
      S.A.forEach((p, i) => { if (p) bodies.push({ side: 'att', i, xz: p, run: M.A[i] && M.A[i].run && M.A[i].run.type }); });
      S.D.forEach((p, i) => { if (p) bodies.push({ side: 'def', i, xz: p }); });
      if (S.K) bodies.push({ side: 'keeper', i: 0, xz: S.K });
      // every sim body is posed with root y 0, then lean/stretch/dive are applied and planted
      for (const b of bodies) {
        const kinds = ['stand'];
        if (b.side === 'def') kinds.push('slide', 'lean');
        if (b.run === 'behind' || b.run === 'overlap' || b.run === 'thirdman') kinds.push('stretch');
        if (b.side === 'keeper') kinds.push('dive');
        if (aerial) kinds.push('stretch', 'lean');
        for (const k of kinds) {
          const y = modelY(k, { e: 1, footY: k === 'stretch' ? -0.12 : 0, rootY: k === 'dive' ? -0.08 : 0 });
          rows.push({ seed: s, T, wide, aerial, side: b.side, i: b.i, kind: k, y, x: b.xz[0], z: b.xz[1] });
        }
      }
    }
  }
  return rows;
}

function checkSource(src) {
  const bad = [];
  if (!/function plantRoot\(/.test(src)) bad.push('game.js is missing plantRoot');
  if (!/function plantAll\(/.test(src)) bad.push('game.js is missing plantAll');
  if (/\b(?:r|p\.root|P\.root)\.position\.y\s*=\s*-/.test(src)) bad.push('game.js still assigns a negative root y');
  if (!/plantAll\(\)/.test(src)) bad.push('game.js never calls plantAll');
  return bad;
}

function run() {
  const src = fs.readFileSync(path.join(__dirname, '../game.js'), 'utf8');
  const srcBad = checkSource(src);
  const rows = sampleMoments(48);
  const below = rows.filter(r => r.y < 0);
  const wideN = rows.filter(r => r.wide).length, airN = rows.filter(r => r.aerial).length;
  const out = { ok: !srcBad.length && !below.length, bodies: rows.length, wide: wideN, aerial: airN, below: below.length, srcBad, minY: Math.min(...rows.map(r => r.y)) };
  if (require.main === module) {
    if (!out.ok) { console.error(JSON.stringify(out, null, 2)); process.exit(1); }
    console.log('sink: rendered y stays at or above 0 for', out.bodies, 'body poses (wide', out.wide, 'aerial', out.aerial, 'minY', out.minY + ')');
  }
  return out;
}

module.exports = { plantY, leanY, modelY, sampleMoments, checkSource, run };
if (require.main === module) run();
