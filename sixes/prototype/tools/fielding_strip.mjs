// Scout Sixes fielding lab, the top-down strips (FIELDING.md). For a listed ball it plays the sim, then draws an SVG from above
// (the bowler at the top, the off side on the right): every fielder's path, the ball's path with a mark each 0.25 s, the primary's
// path with the same marks (so "where he is" can be read against "where the ball is"), the best cut-off point for the sim's own
// speed, the gather, and the throw with its backer-up. Read only.
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON sixes/prototype/tools/fielding_strip.mjs <outDir> <ground> <bowler> <seed> <foot> <ax> <ay> <speed> <loft> <offMs> <call 0|1> [label]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url), C0 = require('../config.js'), Sim = require('../sim.js');
const [out, g, bw, seed, foot, ax, ay, sp, loft, off, call, label] = process.argv.slice(2), C = Sim.applyVenue(C0, g);
const ct = Sim.crossTick(C, +seed, bw, foot), rel = Math.round(ct.tick - Sim.swingDur(C, +sp) * C.hz + +off / 1000 * C.hz);
const evs = [{ tick: 0, type: 'foot', v: foot }, { tick: 0, type: 'shift', v: ct.ball.x - C.batX - +ax * (foot === 'back' ? C.horiz.reach : C.vert.reach) }, { tick: rel, type: 'swing', ax: +ax, ay: +ay, speed: +sp, loft: +loft }];
const S = Sim.create(C, +seed, bw); let k = 0, prim = -1, sec = -1, P0 = null; const rec = [];
while (S.phase !== 'done') { while (k < evs.length && evs[k].tick <= S.tick) Sim.input(S, evs[k++]); if (S.hit && call === '1' && S.tick === S.hit.tick + Math.round(0.25 * C.hz)) Sim.input(S, { type: 'run', call: 'go' });
  Sim.step(S); if (S.hit && prim < 0) { prim = S.fielders.findIndex(f => f.role === 'chase'); sec = S.fielders.findIndex(f => f.role === 'backup'); P0 = { ...S.fielders[prim] }; }
  if (S.hit) rec.push({ t: (S.tick - S.hit.tick) / C.hz, b: [S.ball.x, S.ball.y, S.ball.z], f: S.fielders.map(f => [f.x, f.y]) }); }
// the box: everything that moved, plus 6 m
const pts = [...rec.map(q => q.b), ...rec.flatMap(q => q.f.filter((p, i) => i === prim || i === sec || Math.hypot(p[0] - S.fielders[i].x0, p[1] - S.fielders[i].y0) > 2.5)), [0, C.stumpsY], [0, -C.stumpsY]]; const rp = S.result.runPlan; if (rp && rp.backer) pts.push(rp.backer.to, rp.backer.from);
let x0 = Math.min(...pts.map(p => p[0])) - 6, x1 = Math.max(...pts.map(p => p[0])) + 6, y0 = Math.min(...pts.map(p => p[1])) - 6, y1 = Math.max(...pts.map(p => p[1])) + 6;
const W = 720, sc = Math.min(W / (x1 - x0), 900 / (y1 - y0)), H = Math.round((y1 - y0) * sc), X = x => ((x - x0) * sc).toFixed(1), Y = y => ((y - y0) * sc).toFixed(1);
const poly = (a, col, w, dash = '') => `<polyline fill="none" stroke="${col}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ''} points="${a.map(p => X(p[0]) + ',' + Y(p[1])).join(' ')}"/>`;
const dot = (p, r, col, extra = '') => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="${r}" fill="${col}" ${extra}/>`;
const txt = (p, s, col = '#222', dx = 6, dy = -6, sz = 12) => `<text x="${(+X(p[0]) + dx).toFixed(1)}" y="${(+Y(p[1]) + dy).toFixed(1)}" font-size="${sz}" font-family="Helvetica" fill="${col}">${s}</text>`;
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H + 70}" viewBox="0 0 ${W} ${H + 70}"><rect width="100%" height="100%" fill="#f4f7ef"/>`;
svg += `<circle cx="${X(0)}" cy="${Y(0)}" r="${(C.boundaryR * sc).toFixed(1)}" fill="none" stroke="#9bb07f" stroke-width="2"/>`; for (let m = Math.ceil(x0 / 5) * 5; m <= x1; m += 5) svg += `<line x1="${X(m)}" y1="0" x2="${X(m)}" y2="${H}" stroke="#e2e8da"/>`; for (let m = Math.ceil(y0 / 5) * 5; m <= y1; m += 5) svg += `<line x1="0" y1="${Y(m)}" x2="${W}" y2="${Y(m)}" stroke="#e2e8da"/>`; svg += `<text x="${W - 90}" y="16" font-size="10" font-family="Helvetica" fill="#889">grid 5 m</text>`;
svg += `<rect x="${X(-1.5)}" y="${Y(-C.stumpsY)}" width="${(3 * sc).toFixed(1)}" height="${(2 * C.stumpsY * sc).toFixed(1)}" fill="#e3d7b5"/>`;
for (const e of [C.stumpsY, -C.stumpsY]) svg += `<rect x="${X(-0.12)}" y="${Y(e - 0.1)}" width="${(0.24 * sc).toFixed(1)}" height="${(0.2 * sc).toFixed(1)}" fill="#7a4b1e"/>`;
const tAt = t => rec.find(q => q.t >= t - 1e-9) || rec[rec.length - 1];
S.fielders.forEach((F, i) => { const path = rec.map(q => q.f[i]); svg += dot([F.x0, F.y0], 4, '#999'); if (i !== prim) svg += poly(path, i === sec ? '#e39b2d' : '#8a8a8a', i === sec ? 2 : 1.4); svg += txt([F.x0, F.y0], F.n, '#666', 5, 12, 10); });
svg += poly(rec.map(q => q.b), '#2b6fd6', 2, '5,4');
for (let t = 0; t <= rec[rec.length - 1].t + 1e-9; t += 0.25) { const q = tAt(t), lab = Math.round(t * 100) / 100; svg += dot(q.b, 3.2, '#2b6fd6') + (Math.abs(t % 0.5) < 1e-6 ? txt(q.b, lab + 's', '#2b6fd6', 5, -5, 10) : '');
  if (prim >= 0) { svg += dot(q.f[prim], 3.2, '#d63b2b'); svg += `<line x1="${X(q.b[0])}" y1="${Y(q.b[1])}" x2="${X(q.f[prim][0])}" y2="${Y(q.f[prim][1])}" stroke="#d63b2b" stroke-opacity="0.18"/>`; } }
if (prim >= 0) { svg += poly(rec.map(q => q.f[prim]), '#d63b2b', 2.6);
  // the best cut-off for the sim's own speed and reaction: the first point on the ball's path he can reach before it
  const F0 = rec[0].f[prim], react = S.fielders[prim].close ? C.keeperReact : C.fielderReact; const best = rec.find(q => q.b[2] < C.fieldZ && Math.hypot(q.b[0] - F0[0], q.b[1] - F0[1]) - C.reach * 0.7 <= (Sim.bodyReach && P0 && P0.vmax ? Sim.bodyReach(C, P0, q.b[0], q.b[1], q.t) : C.fielderSpeed * Math.max(0, q.t - react))); // v31: his body (reaction, start, turn)
  if (best) { svg += `<path d="M${+X(best.b[0]) - 7},${+Y(best.b[1]) - 7}l14,14m0,-14l-14,14" stroke="#1a9a3a" stroke-width="3"/>` + txt(best.b, 'best cut-off ' + best.t.toFixed(2) + 's', '#1a9a3a', 8, 14, 11); } }
const fin = rec[rec.length - 1]; svg += dot(fin.b, 6, 'none', 'stroke="#000" stroke-width="2"') + txt(fin.b, 'end ' + fin.t.toFixed(2) + 's', '#000', 8, 4, 11);
if (rp) { const end = rp.throwEnd === 0 ? [0, C.stumpsY] : [0, -C.stumpsY], ti = S.fielders.findIndex(f => f.n === rp.fielder); rp.throwFrom = ti >= 0 ? fin.f[ti] : fin.b; svg += `<line x1="${X(rp.throwFrom[0])}" y1="${Y(rp.throwFrom[1])}" x2="${X(end[0])}" y2="${Y(end[1])}" stroke="#7a2bd6" stroke-width="2" stroke-dasharray="2,3"/>`;
  if (rp.backer) { svg += `<line x1="${X(rp.backer.from[0])}" y1="${Y(rp.backer.from[1])}" x2="${X(rp.backer.to[0])}" y2="${Y(rp.backer.to[1])}" stroke="#7a2bd6" stroke-width="1.5"/>` + dot(rp.backer.to, 4, '#7a2bd6') + txt(rp.backer.to, 'backer ' + rp.backer.name + (rp.backer.inPlace ? '' : ' (late)'), '#7a2bd6', 6, 12, 10); } }
const head = `${label || ''} ${g} ${bw} seed ${seed}: ${S.debug.shot}, ${S.debug.exitSpeed} m/s, ${S.result.how}`.trim();
svg += `<text x="10" y="${H + 24}" font-size="14" font-family="Helvetica" fill="#111">${head.replace(/&/g, '&amp;')}</text>`;
svg += `<text x="10" y="${H + 46}" font-size="11" font-family="Helvetica" fill="#444">blue: ball (dot each 0.25 s); red: the primary (dot each 0.25 s, faint line to the ball at the same moment); orange: the secondary; grey: the others; green x: best cut-off for his own body</text>`;
svg += `<text x="10" y="${H + 62}" font-size="11" font-family="Helvetica" fill="#444">purple: the throw and the backer-up's run. The bowler is at the top, the off side on the right.</text></svg>`;
writeFileSync(out, svg); console.log('wrote', out, head);
