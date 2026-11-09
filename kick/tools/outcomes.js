// Outcome metrics of the bot over many seeds, against real-world ranges. node kick/tools/outcomes.js [seeds]
const G = require('../moments.js'), RU = require('../rules.js'), hyp = (x, z) => Math.sqrt(x * x + z * z);
const SPREAD = +(process.env.SPREAD || 2.4);
/* saves like for like: keepers in the top five leagues save about 69 percent of shots on target, about 60 inside the box and 85 outside
   (Soccerment, The Vitruvian Goalie; save ratio = saves over shots on target). The overall figure depends on where the shots come from, so the
   bot's save rate is also read zone by zone and reweighted to the real on target mix: 69 = 60w + 85(1 - w) gives w = 0.64 inside the box */
const MIX = .64;
/* shots struck with a human's spread (the calibration's jitter), from every state where the bot shot: on target, saved, scored */
function humanShots(M, lines, k, reps, R, H) { const pre = lines.slice(0, k), r0 = RU.play(M, pre); if (r0.end !== 'open') return; const E = G.options(M, r0.T, r0.ev, r0.h), o = E.list.find(q => q.kind === 'shot'); if (!o) return;
  for (let n = 0; n < reps; n++) { const l = RU.lineFor(E.B, o), last = l.pts.length - 1, jx = (R() + R() - 1) * SPREAD, jz = (R() + R() - 1) * SPREAD; l.pts = l.pts.map((p, i) => [G.cm(p[0] + jx * i / last), G.cm(p[1] + jz * i / last)]); l.ms = Math.round(l.ms * (.88 + R() * .24));
    const d = RU.play(M, pre.concat([l])).dec[k]; if (!d) continue; H.shots++; if (global.SK) global.SK.push([d.skel && d.skel.ft ? 1 : 0, d.skel ? d.skel.bal : 0, d.out === 'goal' ? 1 : 0, d.from, d.out, d.skel && d.skel.ft && d.skel.ft.hd ? 1 : 0, (d.touches || []).map(x => x.kind + ':' + x.how).join(' '), d.strike && d.strike.target]); if (d.out === 'goal' || d.out === 'saved') { const f = d.from, z = f[1] > -16.5 && (f[0] < 0 ? -f[0] : f[0]) < 20.16 ? H.zone.inBox : H.zone.outBox; z[1]++; if (d.out === 'saved') z[0]++; } if (d.out === 'goal') H.goal++; else if (d.out === 'saved') H.saved++; else if (d.out === 'wide' || d.out === 'over') H.off++; else H.blocked++; } }
/* the bot's passes struck again with a human's spread (the calibration's 1.2 m and 12 percent pace), by length */
function humanPass(M, lines, k, reps, R, HP, key) { const pre = lines.slice(0, k);
  for (let n = 0; n < reps; n++) { const l = JSON.parse(JSON.stringify(lines[k])), last = l.pts.length - 1, jx = (R() + R() - 1) * 1.2, jz = (R() + R() - 1) * 1.2; l.pts = l.pts.map((p, i) => [G.cm(p[0] + jx * i / last), G.cm(p[1] + jz * i / last)]); l.ms = Math.round(l.ms * (.88 + R() * .24));
    const d = RU.play(M, pre.concat([l])).dec[k]; if (!d || d.out === 'time' || d.out === 'closed' || d.out === 'offside') continue; HP[key][1]++; if (d.out === 'pass') HP[key][0]++; else if (global.OUTS) global.OUTS[key + ':' + d.out] = (global.OUTS[key + ':' + d.out] || 0) + 1; } }
function outcomes(n = 2000, s0 = 1, reps = 10) { const HP = { short: [0, 0], mid: [0, 0], long: [0, 0] }, H = { shots: 0, goal: 0, saved: 0, off: 0, blocked: 0, zone: { inBox: [0, 0], outBox: [0, 0] } }, R = G.rng(4242); const P = { short: [0, 0], mid: [0, 0], long: [0, 0] }, S = { shots: 0, goal: 0, saved: 0, off: 0, blocked: 0 }, ends = {};
  for (let s = s0; s < s0 + n; s++) { const M = G.make(s, .5), { lines, r } = RU.bot(M); ends[r.end] = (ends[r.end] || 0) + 1;
    r.dec.forEach((d, k) => { const l = lines[k]; if (!l || !d.chosen) return; const a = l.pts[0], b = l.pts[l.pts.length - 1], len = hyp(b[0] - a[0], b[1] - a[1]);
      if (d.chosen === 'shot') { humanShots(M, lines, k, reps, R, H); S.shots++; if (d.out === 'goal') S.goal++; else if (d.out === 'saved') S.saved++; else if (d.out === 'wide' || d.out === 'over') S.off++; else S.blocked++; return; }
      if (d.chosen === 'carry') return; if (d.out === 'time' || d.out === 'closed' || d.out === 'offside') return;
      const k2 = len < 15 ? 'short' : len < 30 ? 'mid' : 'long'; P[k2][1]++; humanPass(M, lines, k, 2, R, HP, k2); if (d.out === 'pass') P[k2][0]++; }); }
  const pc = k => P[k][1] ? P[k][0] / P[k][1] : null, ot = S.goal + S.saved;
  const hot = H.goal + H.saved; return { n, hpass: { short: HP.short[0] / (HP.short[1] || 1), mid: HP.mid[0] / (HP.mid[1] || 1), long: HP.long[0] / (HP.long[1] || 1), counts: HP }, human: H, hconv: H.shots ? H.goal / H.shots : null, hsave: hot ? H.saved / hot : null, hsaveIn: H.zone.inBox[1] ? H.zone.inBox[0] / H.zone.inBox[1] : null, hsaveOut: H.zone.outBox[1] ? H.zone.outBox[0] / H.zone.outBox[1] : null, hsaveMix: H.zone.inBox[1] && H.zone.outBox[1] ? MIX * H.zone.inBox[0] / H.zone.inBox[1] + (1 - MIX) * H.zone.outBox[0] / H.zone.outBox[1] : null, pass: { short: pc('short'), mid: pc('mid'), long: pc('long'), counts: P }, shots: S, conv: S.shots ? S.goal / S.shots : null, saveRate: ot ? S.saved / ot : null, ends }; }
if (require.main === module) console.log(JSON.stringify(outcomes(+(process.argv[2] || 2000)), null, 1));
module.exports = { outcomes };
