// v23 Nets tutorial: learn → practise → master every major shot (right-handed batter). Presentation + scoring only:
// the delivery is bowled exactly through C.netsPick and every verdict is read from the real sim result (S.debug, S.result, S.bat).
// The pure part (LESSONS, deliveryFor, evaluateBall, masteryOf, progress) runs headless in tutorial.test.js.
import { HK } from '../hooks.js'; // the shared __ handles: window on a dev host, private on the live site
import { SHOT_CARDS } from './shotcards.js';

export const TIERS = ['beginner', 'intermediate', 'advanced', 'elite'];
// Delivery spec per shot (machine, no swing or seam: the lesson ball must be the same every time).
// len = metres from the batter's stumps where it pitches, line = metres at the stumps (+ off side), kmh = release pace.
// arrive = where it must reach the batter (1 m in front of the stumps): x and height z in metres. Verified in tutorial.test.js.
export const DELIVERIES = {
  leave:    [{ len: 6.0, line: 0.40, kmh: 125, arrive: { x: [0.30, 0.55], z: [0.3, 0.7] }, label: 'Good length, outside off' },
             { len: 9.5, line: 0.04, kmh: 145, arrive: { x: [-0.05, 0.12], z: [0.78, 1.0] }, stumpsZ: 0.8, label: 'Back of a length at the stumps, bounces over them' }],
  fdef:     [{ len: 3.6, line: 0.02, kmh: 120, arrive: { x: [-0.05, 0.10], z: [0.0, 0.35] }, label: 'Full, on the stumps' }],
  bdef:     [{ len: 7.5, line: 0.03, kmh: 130, arrive: { x: [-0.05, 0.10], z: [0.5, 0.75] }, label: 'Back of a length, at the stumps' }],
  straight: [{ len: 3.0, line: 0.00, kmh: 115, arrive: { x: [-0.05, 0.08], z: [0.0, 0.3] }, label: 'Full, on middle' }],
  cover:    [{ len: 3.2, line: 0.18, kmh: 115, arrive: { x: [0.14, 0.26], z: [0.05, 0.35] }, label: 'Full, a fraction outside off' }],
  ondrive:  [{ len: 3.0, line: -0.06, kmh: 115, arrive: { x: [-0.10, 0.03], z: [0.0, 0.3] }, label: 'Full, middle and leg' }],
  flick:    [{ len: 3.2, line: -0.14, kmh: 115, arrive: { x: [-0.18, -0.06], z: [0.05, 0.35] }, label: 'Full, on the pads' }],
  cut:      [{ len: 10.3, line: 0.50, kmh: 130, arrive: { x: [0.42, 0.58], z: [0.85, 1.05] }, label: 'Short and wide outside off' }],
  fcut:     [{ len: 5.0, line: 0.50, kmh: 120, arrive: { x: [0.42, 0.58], z: [0.25, 0.55] }, label: 'Fullish, wide outside off' }],
  latecut:  [{ len: 10.0, line: 0.50, kmh: 145, arrive: { x: [0.42, 0.58], z: [0.85, 1.05] }, label: 'Short and wide, a bit fuller and quicker' }],
  pull:     [{ len: 10.0, line: 0.02, kmh: 145, arrive: { x: [-0.05, 0.10], z: [0.85, 1.05] }, label: 'Short, at the hip, waist high' }],
  hook:     [{ len: 12.0, line: 0.02, kmh: 150, arrive: { x: [-0.05, 0.10], z: [1.25, 1.5] }, label: 'Short and rising, shoulder high' }],
  bpunch:   [{ len: 8.0, line: 0.12, kmh: 130, arrive: { x: [0.06, 0.20], z: [0.45, 0.85] }, label: 'Back of a length, on off stump' }],
  glance:   [{ len: 3.2, line: -0.10, kmh: 115, arrive: { x: [-0.16, -0.04], z: [0.05, 0.35] }, label: 'Full, on leg stump' }],
  slog:     [{ len: 3.0, line: 0.0, kmh: 115, arrive: { x: [-0.06, 0.06], z: [0.0, 0.3] }, label: 'Full, on middle' }],
};
// v26 every lesson = FOOTWORK (foot: W/S weight; hips + move: the A/D shuffle, tap = one step, hold = further) + SHOT (the drag).
// demo: the drag the ghost shows (cricket degrees: 0 straight, + off side; px on screen; ms of drag). dir: where a completed shot goes.
// cell: the stroke the sim's mapping table must read (Sim.grammar via ShotInput.shotCell). drag/dragShort: coach wording for the Shot.
import { FOOT, footworkText, footworkHTML, hipsHint, leaveText, comboHTML, modelHTML, dual } from './controls.js';
export const LESSONS = [
  { id: 'leave', shot: 'leave', name: 'Leave', card: 'leave', foot: null, hips: null, cell: 'leave', demo: { leave: true } },
  { id: 'fdef', name: 'Forward defence', card: 'fdef', foot: 'front', hips: null, cell: 'fdef', dragShort: 'a tiny pull back', demo: { aim: 180, px: 25, ms: 220 }, block: true },
  { id: 'bdef', name: 'Back-foot defence', card: 'bdef', foot: 'back', hips: null, cell: 'bdef', dragShort: 'a tiny push at the bowler', demo: { aim: 0, px: 30, ms: 220 }, block: true },
  { id: 'straight', name: 'Straight drive', card: 'drive', foot: 'front', hips: 'neutral', cell: 'straight', dragShort: 'straight back at the bowler', dir: [-12, 14], demo: { aim: 0, px: 130, ms: 260 } },
  { id: 'cover', name: 'Cover drive', card: 'cover', foot: 'front', hips: 'open', move: 'tap', cell: 'cover', dragShort: 'through cover', dir: [30, 80], demo: { aim: 50, px: 130, ms: 260 } },
  { id: 'ondrive', name: 'On drive', card: 'ondrive', foot: 'front', hips: 'closed', move: 'tap', cell: 'ondrive', dragShort: 'toward mid-on', dir: [-45, -8], demo: { aim: -25, px: 125, ms: 260 } },
  { id: 'flick', name: 'Flick', card: 'flick', foot: 'front', hips: 'closed', move: 'tap', cell: 'flick', dragShort: 'toward midwicket', dir: [-110, -45], demo: { aim: -65, px: 110, ms: 240 } },
  { id: 'cut', name: 'Back cut', card: 'cut', foot: 'back', hips: 'open', move: 'tap', cell: 'cut', dragShort: 'square, toward point', dir: [65, 118], demo: { aim: 92, px: 120, ms: 240 } },
  { id: 'fcut', name: 'Forward cut', card: 'fcut', foot: 'front', hips: 'open', move: 'tap', cell: 'fcut', dragShort: 'square, toward point', dir: [55, 118], demo: { aim: 95, px: 120, ms: 240 } },
  { id: 'latecut', name: 'Late cut', card: 'latecut', foot: 'back', hips: 'open', move: 'tap', cell: 'latecut', dragShort: 'fine, toward third man', dir: [100, 165], demo: { aim: 132, px: 90, ms: 220 } },
  { id: 'pull', name: 'Pull', card: 'pull', foot: 'back', hips: 'closed', move: 'tap', cell: 'pull', dragShort: 'square, toward square leg', dir: [-135, -60], demo: { aim: -88, px: 120, ms: 240 } },
  { id: 'hook', name: 'Hook', card: 'hook', foot: 'back', hips: 'closed', move: 'tap', cell: 'hook', dragShort: 'behind square, toward fine leg', dir: [-170, -95], demo: { aim: -132, px: 125, ms: 240 } },
  { id: 'bpunch', name: 'Back-foot punch', card: 'bpunch', foot: 'back', hips: 'neutral', cell: 'bpunch', dragShort: 'through cover, a short firm drag', dir: [10, 65], demo: { aim: 35, px: 100, ms: 220 } },
  { id: 'glance', name: 'Leg glance', card: 'glance', foot: 'front', hips: 'closed', move: 'hold', cell: 'glance', dragShort: 'fine, toward fine leg (a short drag)', dir: [-175, -110], demo: { aim: -140, px: 80, ms: 220 } },
  { id: 'slog', name: 'Off-side slog', card: 'slog', foot: 'front', hips: 'open', move: 'hold', cell: 'slog', dragShort: 'long, over cover', loft: true, dir: [15, 100], demo: { aim: 55, px: 150, ms: 260 }, lofted: true },
];
export const PASS = { need: 8, of: 10, practiseBalls: 6, timingOkMs: 25 };
// v24: wording from controls.js (Footwork + Shot model; touch never names keys)
const CELL_NAME = { leave: 'Leave', fdef: 'Forward block', bdef: 'Back-foot block', straight: 'Straight drive', ondrive: 'On drive', cover: 'Cover drive', flick: 'Flick', bpunch: 'Back-foot punch', pull: 'Pull', hook: 'Hook', cut: 'Back cut', latecut: 'Late cut', fcut: 'Forward cut', glance: 'Leg glance', scoop: 'Scoop', slog: 'Off-side slog', none: 'No shot' };
// v26 footwork read at contact: weight + hips (from the shuffle) + how far across
export function footworkOf(S, Sim) { const b = S.bat, sw = b.swing, C = S.C, o = sw ? (sw.open ?? b.open ?? 0) : (b.open || 0), hz = sw ? (sw.hz ?? b.hz ?? 0) : (b.hz || 0), F = C.footwork || {};
  return { foot: b.hx >= 0 ? 'front' : 'back', hips: Sim.hipsOf ? Sim.hipsOf(C, o) : (o <= -0.3 ? 'open' : o >= 0.3 ? 'closed' : 'neutral'), far: Math.abs(hz) >= (F.farT ?? 0.8), hz }; }

// small deterministic rng so a mastery run's variation is replayable
function rngOf(seed) { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
// stage 'practise' bowls the ideal ball; 'master' varies line ±3 cm, length ±0.3 m, pace ±4 km/h around it.
export function deliveryFor(lessonId, stage, n, seed = 1) { const L = DELIVERIES[lessonId], base = L[n % L.length];
  if (stage !== 'master') return { ...base };
  const r = rngOf(seed * 9973 + n * 131 + lessonId.length), j = k => (r() * 2 - 1) * k;
  return { ...base, len: +(base.len + j(0.3)).toFixed(2), line: +(base.line + j(0.03)).toFixed(3), kmh: Math.round(base.kmh + j(4)) }; }
export function netsPickOf(C, spec) { return { bowler: 'machine', bounceY: C.stumpsY - spec.len, line: spec.line, speed: spec.kmh / 3.6 }; }

// one ball, read from the sim. SI = ShotInput (for the shot cell), Sim for nothing but constants.
export function evaluateBall(S, lesson, SI, spec, Sim) { Sim = Sim || globalThis.ScoutSim;
  const D = S.debug || {}, R = S.result || {}, sw = S.bat.swing, C = S.C;
  const out = { intended: lesson.name, detected: 'No shot', timingMs: D.timingErrMs ?? null, contact: S.hit ? (D.contact || 'MISS') : (sw ? 'MISS' : 'NONE'), faceDeg: D.faceAngDeg != null ? Math.round(D.faceAngDeg) : null,
    dir: D.exitAngleDeg ?? null, exit: D.exitSpeed ?? null, footOk: true, dirOk: true, shotOk: false, middled: false, out: !!R.out, how: R.how || '', pass: false, tip: '' };
  if (lesson.cell === 'leave') {
    out.detected = S.bat.leave ? 'Leave' : sw ? (CELL_NAME[SI.shotCell(C, S.bat.hx, sw.open || 0, sw.ax, sw.ay, sw.speed, Sim, sw.loft, sw.hz)] || 'Shot') : 'No shot';
    out.shotOk = !!S.bat.leave && !S.hit; out.pass = out.shotOk && !R.out;
    out.tip = R.out ? (/LBW/.test(R.how) ? 'Out LBW. Only leave it when it is missing the stumps; get your pad outside the line.' : 'Bowled. Watch the length: that one was full enough to hit the stumps.')
      : S.hit ? 'You played at it. Commit to the leave before it pitches: ' + leaveText() + '.' : !S.bat.leave ? 'No leave signal. Use the leave gesture so the bat goes up out of the way.' : 'Good leave. Bat high, eyes on the ball into the keeper.';
    return out; }
  if (!sw) { out.tip = 'No swing. Start the drag as the ball is released and let go as it arrives.'; return out; }
  const cell = SI.shotCell(C, S.bat.hx, sw.open || 0, sw.ax, sw.ay, sw.speed, Sim, sw.loft, sw.hz), FWk = footworkOf(S, Sim);
  out.detected = CELL_NAME[cell] || cell; out.footwork = FWk;
  out.shotOk = cell === lesson.cell;
  out.footOk = !lesson.foot || lesson.foot === FWk.foot;
  out.hipsOk = !lesson.hips || (lesson.hips === FWk.hips && (lesson.move !== 'hold' || FWk.far)); // v26: the shuffle (hips open / closed / square, far enough) is part of the stroke
  out.footOk = out.footOk && out.hipsOk;
  out.middled = out.contact === 'SWEET';
  if (lesson.block) out.dirOk = S.hit && (D.exitSpeed || 0) < 8; else out.dirOk = S.hit && out.dir != null && out.dir >= lesson.dir[0] && out.dir <= lesson.dir[1] && (!lesson.lofted || (D.launchDeg || 0) >= 10);
  out.pass = out.shotOk && out.footOk && out.middled && out.dirOk && !out.out;
  if (lesson.block) out.timingMs = null; // blocks meet the ball whenever it arrives (defendContact): timing is not graded
  const t = out.timingMs;
  out.tip = R.out ? (/BOWLED/.test(R.how) ? 'Bowled. Bat came down the wrong line or too late; get it there earlier.' : /LBW/.test(R.how) ? 'Out LBW. The pad got there before the bat.' : 'Edged and would be caught. Play it under your eyes.')
    : !out.footOk ? (lesson.foot && lesson.foot !== FWk.foot ? `Wrong weight. Footwork for this one: ${footworkText(lesson)}. Keep it there through contact.`
      : `Footwork: ${footworkText(lesson)}. Your hips were ${FWk.hips === 'neutral' ? 'square on' : FWk.hips}${lesson.move === 'hold' && !FWk.far ? ', not far enough across' : ''}: ${hipsHint(lesson.hips, lesson.move)} before the ball arrives.`)
    : !out.shotOk && lesson.id === 'flick' && cell === 'ondrive' ? 'That became an on drive. Drag squarer, toward midwicket.'
    : !out.shotOk && lesson.id === 'pull' && cell === 'hook' ? 'That became a hook. Drag square, toward square leg, not behind it.'
    : !out.shotOk && lesson.id === 'hook' && cell === 'pull' ? 'That became a pull. Drag behind square, toward fine leg.'
    : !out.shotOk ? `That came out as ${out.detected}. ${lesson.dragShort ? 'Shot: drag ' + lesson.dragShort + '.' : ''}${lesson.loft ? ' Loft it: ' + (lesson.loftHint || 'flick up at the end of the drag') + '.' : ''}${lesson.block ? ' Keep the drag short: a block has almost no swing.' : ''}`
    : !S.hit ? (t != null && t < 0 ? 'Missed: you were early. Wait for it.' : 'Missed: you were late. Start the drag sooner.')
    : t != null && Math.abs(t) > PASS.timingOkMs ? `${Math.abs(t)} ms ${t > 0 ? 'late' : 'early'}. ${t > 0 ? 'Let go a fraction sooner.' : 'Let it come to you.'}`
    : !out.middled ? 'Off the edge. Get your head over the line of the ball and keep the drag steady.'
    : !out.dirOk ? (lesson.block ? 'Too much bat. Soft hands: shorter drag, no flick.' : lesson.lofted && (D.launchDeg || 0) < 10 ? 'Kept it on the ground. Loft it: flick up at the end of the drag.' : `Went to ${Math.round(out.dir)}°, not where you aimed. Your hips set the face: open for the off side, closed for the leg side. Early closes it, late opens it.`)
    : 'Well played. Same again.';
  return out; }
function aimWords(a) { return a === 0 ? 'the bowler' : a > 0 ? (a > 110 ? 'third man' : a > 70 ? 'point' : 'cover') : (a < -110 ? 'fine leg' : a < -60 ? 'square leg' : a < -35 ? 'midwicket' : 'mid-on'); }
// mastery: pass bar over the last PASS.of balls
export function masteryOf(results) { const last = results.slice(-PASS.of), n = last.filter(r => r.pass).length; return { n, of: last.length, mastered: last.length >= PASS.of && n >= PASS.need }; }

// progress: stars per shot per tier. 1 bronze learnt, 2 silver practised, 3 gold mastered. Unlock in order (beginner track).
const KEY = 'ss_tutorial';
export function loadProgress(store) { try { const p = JSON.parse((store || globalThis.localStorage).getItem(KEY) || '{}'); return { stars: p.stars || {}, tier: p.tier || 'beginner', seenModel: p.seenModel || 0, exam: p.exam }; } catch (e) { return { stars: {}, tier: 'beginner' }; } }
export function saveProgress(p, store) { try { (store || globalThis.localStorage).setItem(KEY, JSON.stringify(p)); } catch (e) {} }
export function starsOf(p, id, tier = 'beginner') { return ((p.stars[id] || {})[tier]) || 0; }
// the lesson chip's progress and what comes after a finished lesson (Nelson 2026-10-23: a filled mastery showed "6/6", the practice
// count, and the lesson stopped with no way forward). cur = { i, stage, n, res, order? }; short = the lesson's short name
export function lessonChip(cur, short) {
  const m = masteryOf(cur.res);
  if (cur.stage === 'exam') return `Exam ${cur.res.filter(r => r.pass).length}/5`;
  if (cur.stage === 'done') return cur.order ? `Exam ${cur.res.filter(r => r.pass).length}/6 done` : `${short} ★ mastered`;
  return cur.stage === 'master' ? `${short} ${m.n}/${PASS.need}` : `${short} ${Math.min(cur.n, PASS.practiseBalls)}/${PASS.practiseBalls}`;
}
// after a finished lesson: the next lesson (index), or the lesson list (null) after the last one or after the exam
export function nextAfterDone(cur, count) { return !cur || cur.order ? null : cur.i + 1 < count ? cur.i + 1 : null; }
export function award(p, id, tier, n) { const s = p.stars[id] = p.stars[id] || {}; s[tier] = Math.max(s[tier] || 0, n); return p; }
export function unlocked(p, i) { return i === 0 || LESSONS.slice(0, i).every(L => starsOf(p, L.id, 'beginner') >= 3 || TIERS.some(t => starsOf(p, L.id, t) >= 3)); }

// ---------------- browser UI ----------------
export function createTutorialUI(opts) {
  const P = loadProgress(); let cur = null; // { i, stage: 'learn'|'practise'|'master'|'exam', n, res: [] }
  const css = document.createElement('style'); css.textContent = `
  #ss-tut{position:fixed;inset:0;pointer-events:none;z-index:32;font:13px/1.4 var(--mms-font-ui);color:#F2EBE8}
  #ss-tut .card{position:absolute;background:rgba(10,8,5,.86);border-radius:12px;box-shadow:0 4px 18px rgba(0,0,0,.35);pointer-events:auto;box-sizing:border-box}
  #ss-tut h3{margin:0 0 6px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#FF5408}
  #ss-tut .menu{left:50%;top:50%;transform:translate(-50%,-50%);width:min(440px,94vw);max-height:88vh;overflow:auto;padding:12px 14px}
  #ss-tut .ls{display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:8px;background:#2E2421;margin:4px 0;cursor:pointer;border:0;width:100%;color:inherit;font:inherit;text-align:left}
  #ss-tut .ls[disabled]{opacity:.4;cursor:default}#ss-tut .ls .nm{flex:1}#ss-tut .st{letter-spacing:2px;font-size:14px}
  #ss-tut .b{color:#cd7f32}#ss-tut .s{color:#c9d1d9}#ss-tut .g{color:#ffd34d}#ss-tut .o{color:#4a3d38}
  #ss-tut .btn{border:0;border-radius:999px;padding:7px 12px;background:#2E2421;color:#F2EBE8;font:inherit;font-weight:600;cursor:pointer;margin:4px 4px 0 0}
  #ss-tut .btn.pri{background:#FF5408;color:#0A0805}#ss-tut .seg{display:flex;gap:3px;margin:6px 0}#ss-tut .seg .btn{flex:1;margin:0;padding:5px 4px;font-size:12px}#ss-tut .seg .on{background:#FF5408;color:#0A0805}
  #ss-tut .learn{left:50%;top:50%;transform:translate(-50%,-50%);width:min(460px,94vw);max-height:90vh;overflow:auto;padding:12px 14px}
  #ss-tut .learn canvas{position:static!important;inset:auto!important;height:auto!important;display:block;width:100%;max-width:300px;aspect-ratio:3/2;margin:6px auto;border-radius:8px;background:#2f7d3b}
  #ss-tut .learn p{margin:2px 0}#ss-tut .muted{color:#b9aea8;font-size:11px}
  #ss-tut .bar{top:calc(max(8px,env(safe-area-inset-top)) + 136px);left:max(8px,env(safe-area-inset-left));transform:none;width:auto;max-width:150px;padding:4px 6px 4px 9px;display:flex;align-items:center;gap:6px;white-space:nowrap;font-size:12px}
  #ss-tut .bar .pg{font-weight:800}#ss-tut .bar .lr{display:inline-block;width:7px;height:7px;border-radius:50%;background:#7dff8a}#ss-tut .bar .lr.f{background:#ff8a5c}#ss-tut .bar .dots{margin:0;gap:2px}#ss-tut .bar .dots i{width:6px;height:6px}#ss-tut .bar .ib{font-size:12px;padding:3px 6px;min-width:26px;line-height:1;margin:0}
  #ss-tut .fb{left:50%;bottom:12px;transform:translateX(-50%);width:min(420px,94vw);padding:8px 12px;display:none}
  #ss-tut .grid{display:grid;grid-template-columns:auto 1fr;gap:1px 10px;font-size:12px}#ss-tut .ok{color:#7dff8a}#ss-tut .no{color:#ff8a5c}
  #ss-tut details.model{background:#2E2421;border-radius:8px;padding:6px 8px;margin:6px 0}#ss-tut details.model p{margin:4px 0}#ss-tut summary{cursor:pointer;min-height:28px;line-height:28px}
  #ss-tut .dots{display:flex;gap:3px;margin-top:4px}#ss-tut .dots i{width:14px;height:6px;border-radius:3px;background:#4a3d38}#ss-tut .dots i.p{background:#7dff8a}#ss-tut .dots i.f{background:#ff8a5c}
  @media (orientation:landscape) and (max-height:500px){#ss-tut .bar{top:calc(max(6px,env(safe-area-inset-top)) + 64px)}#ss-tut .fb{left:auto;right:10px;transform:none;width:300px;bottom:10px}#ss-tut .learn canvas{max-width:220px}}
  /* v26.1: the feedback / coach-tip card takes the commentary slot under the scorebug (never the bottom band where the Footwork pad and NEXT live);
     main.js fitOverlays() clamps it to the free space with scrolling. */
  #ss-tut .fb,#ss-tut .bar{overflow-wrap:anywhere;box-sizing:border-box;overscroll-behavior:contain}
  @media (orientation:portrait) and (max-width:600px){#ss-tut .fb{bottom:auto;top:calc(max(8px,env(safe-area-inset-top)) + 206px);width:auto;left:max(8px,env(safe-area-inset-left));right:max(8px,env(safe-area-inset-right));transform:none}}
  @media (orientation:landscape) and (max-height:500px){#ss-tut .fb{bottom:calc(max(10px,env(safe-area-inset-bottom)) + 58px);right:max(10px,env(safe-area-inset-right))}#ss-tut .bar{left:max(10px,env(safe-area-inset-left))}}
  #ss-tut .fb{display:none!important} /* v26.2: per-ball feedback lives in the bottom-right card (#ss-card) */`;
  document.head.appendChild(css);
  const root = document.createElement('div'); root.id = 'ss-tut'; root.style.display = 'none'; document.body.appendChild(root);
  const star = n => [1, 2, 3].map(k => `<span class="${n >= k ? ['b', 's', 'g'][k - 1] : 'o'}">★</span>`).join('');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let demoRAF = 0;
  function menu() { const firstModel = !P.seenModel; if (firstModel) setTimeout(() => { P.seenModel = 1; saveProgress(P); }, 0); cur = null; cancelAnimationFrame(demoRAF); const t = P.tier;
    root.innerHTML = `<div class="card menu"><h3>Nets tutorial</h3><div class="muted">Learn each shot, practise it on the right ball, then master it: ${PASS.need} of the last ${PASS.of} played correctly and middled.</div>
    <details class="model" ${P.seenModel ? '' : 'open'}><summary><b>How strokes work: Footwork + Shot</b></summary>${modelHTML()}</details>
    <div class="seg">${TIERS.map(x => `<button class="btn ${x === t ? 'on' : ''}" data-tier="${x}">${x[0].toUpperCase() + x.slice(1)}</button>`).join('')}</div>
    ${LESSONS.map((L, i) => `<button class="ls" data-i="${i}" ${unlocked(P, i) ? '' : 'disabled'}><span class="nm">${i + 1}. ${esc(L.name)} <span class="muted">${L.cell === 'leave' ? 'Leave' : esc(footworkText(L).replace(/ \(.*\)$/, ''))}</span></span><span class="st">${star(starsOf(P, L.id, t))}</span></button>`).join('')}
    <button class="ls" data-exam="1" ${LESSONS.every(L => starsOf(P, L.id, 'beginner') >= 3) ? '' : 'disabled'}><span class="nm">Exam: a mixed over</span><span class="st">${P.exam && P.exam[t] ? star(3) : ''}</span></button>
    <div style="margin-top:6px"><button class="btn" data-act="close">Back to Nets</button></div></div>`; }
  function learn(i) { const L = LESSONS[i], card = SHOT_CARDS.find(c => c.id === L.card) || {}, D = DELIVERIES[L.id];
    cur = { i, stage: 'learn', n: 0, res: [] };
    root.innerHTML = `<div class="card learn"><h3>${i + 1}. ${esc(L.name)} · Learn</h3>
    <p><b>Ball:</b> ${esc(D.map(d => d.label).join('; '))}</p><p>${L.cell === 'leave' ? comboHTML({ shot: 'leave' }) : `<b>Footwork:</b> ${footworkHTML(L)}`}</p>${L.cell === 'leave' ? '' : `<p><b>Shot:</b> drag ${esc(L.dragShort || '')}${L.loft ? ', ' + dual('flick up at the end', 'flick up at the end or hold <kbd>Shift</kbd>') : ''}. Length = power, let go = timing.</p>`}<p><b>Timing:</b> ${esc(card.when || '')}</p><p class="muted">${esc(card.tip || '')}</p>
    <canvas width="300" height="200"></canvas><div class="muted" style="text-align:center">Ghost demo: ball in yellow, your drag in orange.</div>
    <button class="btn pri" data-act="practise">Practise (${PASS.practiseBalls} balls)</button><button class="btn" data-act="master">Go for mastery</button><button class="btn" data-act="menu">Lessons</button></div>`;
    award(P, L.id, P.tier, 1); saveProgress(P); demo(root.querySelector('canvas'), L, D[0]); }
  // ghost demo: 2D side-on-ish view, ball travels from the top, the drag path draws in time with the ball arriving
  function demo(cv, L, d) { const g = cv.getContext('2d'), T = 1800, start = performance.now();
    const tick = now => { const u = ((now - start) % T) / T; g.clearRect(0, 0, 300, 200); g.fillStyle = '#2f7d3b'; g.fillRect(0, 0, 300, 200); g.fillStyle = '#d8c08a'; g.fillRect(120, 0, 60, 200);
      g.fillStyle = '#fff'; g.fillRect(140, 168, 20, 3); // crease
      const bx = 150 + d.line * 60, by = 10 + u * 160, pitchY = 170 - d.len * 13; g.fillStyle = '#ffd34d'; if (u < 0.92) { g.beginPath(); g.arc(bx, by, 4, 0, 6.283); g.fill(); }
      g.strokeStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(bx, pitchY, 6, 0, 6.283); g.stroke();
      g.fillStyle = '#FF5408'; g.beginPath(); g.arc(150, 172, 7, 0, 6.283); g.fill();
      if (L.demo.leave) { if (u > 0.4) { g.fillStyle = '#F2EBE8'; g.font = '600 13px system-ui'; g.fillText('LEAVE', 200, 150); } }
      else { const dragStart = 0.92 - L.demo.ms / T * 1.6, v = Math.max(0, Math.min(1, (u - dragStart) / (0.92 - dragStart))), r = L.demo.aim * Math.PI / 180, len = L.demo.px * 0.6 * v;
        g.strokeStyle = '#FF5408'; g.lineWidth = 3; g.beginPath(); g.moveTo(150, 172); g.lineTo(150 + Math.sin(r) * len, 172 - Math.cos(r) * len * (Math.abs(L.demo.aim) > 90 ? -1 : 1)); g.stroke();
        g.fillStyle = '#F2EBE8'; g.font = '600 12px system-ui'; g.fillText(footworkText(L).replace(/ \(.*\)$/, ''), 8, 190); drawPaws(g, L, u); if (v >= 1) g.fillText('let go', 200, 190); }
      demoRAF = requestAnimationFrame(tick); }; demoRAF = requestAnimationFrame(tick); }
  // ghost demo paws: where the feet go for this lesson (weight + shuffle), stepping in as the ball comes down
  function drawPaws(g, L, u) { const k = Math.max(0, Math.min(1, (u - 0.25) / 0.3)), hz = (L.hips === 'open' ? -1 : L.hips === 'closed' ? 1 : 0) * (L.move === 'hold' ? 1 : 0.45) * k, hx = (L.foot === 'front' ? 1 : L.foot === 'back' ? -1 : 0) * k;
    if (HK.__drawPaws) HK.__drawPaws(g, 262, 150, 22, hx, hz, hz); }
  // v26.2: the lesson bar is a tiny top-left chip (name, progress, last results, two icon buttons) so it never covers the bowler or the ball
  const shortName = n => String(n || '').replace('Forward defence', 'Fwd def').replace('Back-foot defence', 'Back def').replace('Back-foot punch', 'Punch').replace('Leg glance', 'Glance').replace(/ drive$/, '').slice(0, 10);
  function progressChip() { return lessonChip(cur, shortName((LESSONS[cur.i] || {}).name)); }
  function bar() { const last = cur.res.slice(-PASS.of);
    return `<div class="card bar" aria-label="${cur.stage === 'exam' ? 'Exam: mixed over' : esc((LESSONS[cur.i] || {}).name + ' · ' + (cur.stage === 'master' ? 'Master' : 'Practise'))}"><b class="pg">${esc(progressChip())}</b>${last.length ? `<i class="lr ${last[last.length - 1].pass ? 'p' : 'f'}" title="last ball"></i>` : ''}${cur.stage === 'done' && !cur.order ? '<button class="btn ib pri" data-act="next" aria-label="Next shot" title="Next shot">▶▶</button>' : ''}<button class="btn ib" data-act="menu" aria-label="Lessons" title="Lessons">☰</button><button class="btn ib" data-act="pause" aria-label="${paused ? 'Resume auto-bowl' : 'Pause auto-bowl'}" title="${paused ? 'Resume auto-bowl' : 'Pause auto-bowl'}">${paused ? '▶' : '❚❚'}</button></div><div class="card fb"></div>`; }
  function stage(s) { cancelAnimationFrame(demoRAF); cur.stage = s; cur.n = 0; cur.res = []; if (s === 'exam') cur.order = LESSONS.map((_, k) => k).sort(() => Math.random() - 0.5).slice(0, 6); root.innerHTML = bar(); if (HK.__newBall) HK.__newBall(); }
  function lessonNow() { return cur.stage === 'exam' ? LESSONS[cur.order[cur.n % 6]] : LESSONS[cur.i]; }
  // called by the nets flow before each ball
  function prepare(C, n, bw) { if (cur && cur.stage === 'done') { const nx = nextAfterDone(cur, LESSONS.length); setTimeout(() => (nx != null ? learn(nx) : menu()), 0); } // another ball after a finished lesson: on to the next one
    if (!cur || cur.stage === 'learn' || cur.stage === 'done') { C.netsPick = { bowler: 'machine', bounceY: C.stumpsY - 3.5, line: 0.3, speed: 30 }; return 'machine'; }
    const L = lessonNow(); cur.spec = deliveryFor(L.id, cur.stage === 'practise' ? 'practise' : 'master', cur.n, (cur.seed = cur.seed || (Date.now() & 0xffff)));
    C.netsPick = netsPickOf(C, cur.spec); C.assistLevel = C.assist.tier[P.tier]; const G = opts.getG && opts.getG(); if (G && C.tiers[P.tier]) G.tier = P.tier; return 'machine'; }
  let autoT = 0, paused = false;
  function autoNext() { clearTimeout(autoT); if (paused || !cur || cur.stage === 'learn' || cur.stage === 'done' || (cur.stage === 'practise' && cur.n >= PASS.practiseBalls)) return; autoT = setTimeout(() => { if (!paused && HK.__newBall) HK.__newBall(); }, 2600); }
  function afterBall(S) { if (!cur || cur.stage === 'learn') return; const L = lessonNow(), SI = window.ShotInput, r = evaluateBall(S, L, SI, cur.spec); cur.res.push(r); cur.n++;
    const fb = root.querySelector('.fb'), row = (k, v, good) => `<span>${k}</span><span class="${good == null ? '' : good ? 'ok' : 'no'}">${esc(v)}</span>`;
    const t = r.timingMs; root.querySelector('.bar').outerHTML = bar().split('<div class="card fb">')[0];
    fb.style.display = 'block'; fb.innerHTML = `<h3 class="${r.pass ? 'ok' : 'no'}">${r.pass ? 'Correct' : 'Not yet'}</h3><div class="grid">
      ${row('Shot', r.detected + (r.detected === L.name ? '' : ' (wanted ' + L.name + ')'), r.shotOk)}
      ${L.cell === 'leave' ? row('Result', r.out ? r.how : S.hit ? 'Played at it' : 'Left alone', r.pass) : row('Timing', t == null ? '-' : Math.abs(t) <= PASS.timingOkMs ? `on time (${t > 0 ? '+' : ''}${t} ms)` : `${Math.abs(t)} ms ${t > 0 ? 'late' : 'early'}`, t != null && Math.abs(t) <= PASS.timingOkMs)}
      ${L.cell === 'leave' ? '' : row('Contact', r.contact === 'SWEET' ? 'Middled' : r.contact === 'NONE' || r.contact === 'MISS' ? 'Missed' : r.contact.toLowerCase().replace('edge', 'edge'), r.middled)}
      ${L.cell === 'leave' || r.faceDeg == null ? '' : row('Face', `${Math.abs(r.faceDeg)}° ${r.faceDeg >= 0 ? 'off side' : 'leg side'}${r.dir != null ? ', went ' + Math.round(Math.abs(r.dir)) + '° ' + (r.dir >= 0 ? 'off' : 'leg') : ''}`, r.dirOk)}
      ${L.foot ? row('Footwork', r.footwork ? `${r.footwork.foot === 'front' ? 'Front' : 'Back'} foot + ${r.footwork.hips === 'neutral' ? 'square on' : r.footwork.hips}${r.footwork.far ? ' (far)' : ''}` : '-', r.footOk) : ''}</div><div style="margin-top:4px">${esc(r.tip)}</div>`;
    if (cur.stage === 'practise' && cur.n >= PASS.practiseBalls) { award(P, L.id, P.tier, 2); saveProgress(P); fb.innerHTML += `<div><button class="btn pri" data-act="master">Go for mastery</button><button class="btn" data-act="practise">Practise again</button></div>`; }
    if (cur.stage === 'master') { const m = masteryOf(cur.res); if (m.mastered) { award(P, L.id, P.tier, 3); saveProgress(P); fb.innerHTML += `<div class="g" style="font-weight:700;margin-top:4px">★ Mastered at ${P.tier}</div><button class="btn pri" data-act="next">Next shot</button><button class="btn" data-act="menu">Lessons</button>`; cur.stage = 'done'; root.querySelector('.bar').outerHTML = bar().split('<div class="card fb">')[0]; } }
    if (cur.stage === 'exam' && cur.n >= 6) { const n = cur.res.filter(x => x.pass).length; if (n >= 5) { P.exam = P.exam || {}; P.exam[P.tier] = 1; saveProgress(P); } fb.innerHTML += `<div style="margin-top:4px">${n} of 6. ${n >= 5 ? 'Exam passed.' : 'Need 5.'}</div><button class="btn" data-act="menu">Lessons</button>`; cur.stage = 'done'; }
    if (HK.__ssCard) { const acts = [...fb.querySelectorAll('button[data-act]')].map(b => ({ label: b.textContent.replace('Go for mastery', 'Mastery').replace('Practise again', 'Again'), act: b.dataset.act, pri: b.classList.contains('pri') }));
      const ex = cur.stage === 'done' && cur.order ? cur.res.filter(x => x.pass).length : null, done = fb.querySelector('.g') ? '★ Mastered at ' + P.tier : ex != null ? `${ex} of 6: ${ex >= 5 ? 'exam passed' : 'need 5'}` : null;
      HK.__ssCard.fromBall(S, null, { /* lesson progress lives in the top-left chip */ pass: r.pass, tip: done ? ['arrow', done] : shortTip(S, L, r), shot: r.detected, acts, onAct: a => act(a) }); }
    autoNext(); }
  // v26.2: one short coach line (<= 8 words) for the card; null when the ball was right
  function shortTip(S, L, r) { const t = r.timingMs, sw = S.bat.swing, D = S.debug || {};
    if (r.pass) return null;
    if (r.out) return /LBW/.test(r.how || '') ? ['bat', 'Bat first, not pad'] : /BOWLED/.test(r.how || '') ? ['stumps', 'Bring the bat down earlier'] : ['bat', 'Keep it down, watch the ball'];
    if (L.cell === 'leave') return S.hit ? ['bat', 'Commit to the leave earlier'] : !S.bat.leave ? ['bat', 'Use the leave gesture'] : null;
    if (!sw) return ['clock', 'Drag as the ball is released'];
    if (!r.footOk) return ['paw', 'Footwork: ' + footworkText(L)];
    if (!r.shotOk) return ['arrow', L.dragShort ? 'Drag ' + L.dragShort : 'That was a ' + r.detected];
    if (!S.hit) return ['clock', t != null && t < 0 ? 'Early: wait for it' : 'Late: start the drag sooner'];
    if (t != null && Math.abs(t) > PASS.timingOkMs) return ['clock', t > 0 ? 'Late: let go a fraction sooner' : 'Early: let it come to you'];
    if (!r.middled) return ['bat', 'Head over the line, steady drag'];
    if (!r.dirOk) return L.block ? ['bat', 'Soft hands: shorter drag'] : L.lofted && (D.launchDeg || 0) < 10 ? ['arrow', 'Loft it: flick up at the end'] : ['arrow', L.dragShort ? 'Drag ' + L.dragShort : 'Aim the drag'];
    return null; }
  function act(a) { clearTimeout(autoT); if (a === 'menu') menu(); else if (a === 'close') close(); else if (a === 'practise' || a === 'master') stage(a);
    else if (a === 'next') { const i = nextAfterDone(cur, LESSONS.length); if (i != null) learn(i); else menu(); } }
  root.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
    if (b.dataset.tier) { P.tier = b.dataset.tier; saveProgress(P); menu(); return; }
    if (b.dataset.i != null) { learn(+b.dataset.i); return; } if (b.dataset.exam) { cur = { i: 0, stage: 'exam', n: 0, res: [] }; stage('exam'); return; }
    const a = b.dataset.act; if (a === 'pause') { paused = !paused; b.textContent = paused ? '▶' : '❚❚'; b.setAttribute('aria-label', paused ? 'Resume auto-bowl' : 'Pause auto-bowl'); b.title = b.getAttribute('aria-label'); if (paused) clearTimeout(autoT); else if (HK.__G && HK.__G.S.phase === 'done') HK.__newBall && HK.__newBall(); return; } act(a); });
  ['pointerdown', 'mousedown', 'touchstart', 'contextmenu'].forEach(ev => root.addEventListener(ev, e => { if (e.target.closest('.card')) e.stopPropagation(); }));
  function open() { root.style.display = ''; if (opts.onOpen) opts.onOpen(); menu(); }
  // share fix: leaving the tutorial any way (Back to Nets, pause-menu quit, new innings) fully resets it: auto-bowl timer, paused flag,
  // the lesson's forced delivery/assist on C, and the overlay. Before this a pause-menu quit left the overlay active and its timer bowling.
  function close() { cancelAnimationFrame(demoRAF); clearTimeout(autoT); autoT = 0; paused = false; cur = null; root.innerHTML = ''; root.style.display = 'none';
    const C = HK.__getC && HK.__getC(); if (C) { delete C.netsPick; delete C.assistLevel; } if (opts.onClose) opts.onClose(); }
  const api = { open, close, reset: close, prepare, afterBall, active: () => root.style.display !== 'none', blocking: () => root.style.display !== 'none' && (!cur || cur.stage === 'learn'), progress: P, _learn: learn, _stage: stage, _cur: () => cur };
  HK.__tutorial = api; return api; }
