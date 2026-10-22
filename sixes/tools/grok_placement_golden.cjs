// The placement facts of the Grok build (492edc5) for sixes/prototype/placement.grok.json (REGRESSION-AUDIT.md). Re-make it with:
//   git archive 492edc5 sixes/prototype | tar -x -C /tmp/grok && node sixes/tools/grok_placement_golden.cjs /tmp/grok/sixes/prototype sixes/prototype/placement.grok.json
const fs = require('fs'), path = require('path'), OLD = process.argv[2], OUT = process.argv[3];
const C0 = require(path.join(OLD, 'config.js')), Sim = require(path.join(OLD, 'sim.js'));
const r3 = v => Math.round(v * 1000) / 1000;
const field = {};
for (const venue of ['english', 'subcontinent', 'aussie']) for (const b of ['machine', 'trundler', 'quick', 'offspin', 'express', 'legspin']) for (const over of [1, 7, 16]) {
  const C = JSON.parse(JSON.stringify(Sim.applyVenue(C0, venue))); C.fieldOver = over;
  field[`${venue}/${b}/${over}`] = Sim.fieldLayout(C, b).map(f => [f.n, r3(f.x), r3(f.y), f.kind, !!f.up]); }
// a top-level function or const block from a source file, by brace matching from its first line
function block(src, start, o = '{', c = '}') { const i = src.indexOf(start); if (i < 0) throw new Error('no ' + start); let d = 0, j = src.indexOf(o, i); for (; j < src.length; j++) { if (src[j] === o) d++; else if (src[j] === c && --d === 0) break; } return src.slice(i, j + 1); }
const cast = fs.readFileSync(path.join(OLD, 'src/cast.js'), 'utf8'), basePos = new Function('return ' + block(cast, 'function basePos(C)'))();
const spots = {}; for (const v of ['english', 'aussie']) { const C = Sim.applyVenue(C0, v); const B = basePos(C); spots[v] = Object.fromEntries(Object.entries(B).map(([k, p]) => [k, [r3(p.x), r3(p.y)]])); }
// the bowler's timeline (bowler.js bowlerFrame) with the pose helpers stubbed (only along, veer, lift and the ball in hand are kept)
const bsrc = fs.readFileSync(path.join(OLD, 'src/bowler.js'), 'utf8').replace(/^import .*$/mg, '').replace(/^export /mg, '');
const stubP = o => Object.assign({ upperArmR: [0, 0, 0] }, JSON.parse(JSON.stringify(o || {}))), mixS = (a, b) => stubP(Object.assign({}, a, b));
const bowlerFrame = new Function('makePose', 'mixPose', 'locoPose', 'THREE', bsrc + '\nreturn bowlerFrame;')(stubP, mixS, () => stubP({}), {});
const bowler = {}; for (const k of ['pace', 'spin']) bowler[k] = [-2.5, -1.5, -0.8, -0.3, -0.1, 0, 0.2, 0.6, 1.2, 2].map(tr => { const f = bowlerFrame(k, tr); return [tr, r3(f.along), r3(f.veer), r3(f.lift), f.ballInHand, f.phase]; });
const main = fs.readFileSync(path.join(OLD, 'main.js'), 'utf8'), presets = new Function('const url = new URLSearchParams(""); ' + block(main, 'const PRESETS = [', '[', ']') + '; return PRESETS;')();
const targetCam = block(main, 'function targetCam()').replace(/\/\/[^\n]*/g, '').replace(/\s+/g, ' ');
fs.writeFileSync(OUT, JSON.stringify({ source: 'scout-games 492edc5 (the Grok bot source of the live build, imported 2026-10-21)', field, spots, bowler, presets, targetCam }, null, 1) + '\n');
console.log('field', Object.keys(field).length, 'spots', JSON.stringify(spots), 'presets', presets.length);
