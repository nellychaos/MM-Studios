// Scout Sixes guided first match (the Smash pattern, smash/ONBOARDING.md on branch onboarding): about two minutes, one thing at a time,
// in play, never forced. The runner, the ghost hints and the step card come from the core guide kit (core/mm-studios-guide.js, global
// MMStudiosGuide); this file holds the Sixes steps: where each one is played, what counts toward its target, its words and its ghost.
// It is practice: main.js runs it as the 'guided' mode, so it never reaches the daily store (no start, progress, save or input log).
// env (main.js, HK.__sixesEnv): G, C(), touch(), proj(x, y, z), padGeom(), runRect(), restart(step), showDone(), cardTop()
import { HK } from '../hooks.js'; // the shared __ handles: window on a dev host, private on the live site

const STEPS = [
  { id: 'feet', target: 4, ground: 'nets', title: 'Footwork', goal: 'Front, back, across, away',
    touch: 'Use the pad, bottom left. Push up for the front foot, down for the back foot, right to go across, left to back away.',
    keys: 'W is the front foot, S the back foot, D goes across, A backs away. Try each one.' },
  { id: 'timing', target: 3, ground: 'nets', title: 'Timing', goal: '3 balls on the bat',
    touch: 'Drag up from Scout toward the bowler, and let go as the ball arrives. The hint lets go at the right moment.',
    keys: 'Drag with the mouse toward the bowler, and let go as the ball arrives. The hint lets go at the right moment.' },
  // the aim ball pitches just outside off stump (line 0.2 m), where a drive into the off side is the natural shot: a first-go player
  // lands 85 percent of them there, against 44 percent of the straight machine balls (DIFFICULTY.md)
  { id: 'aim', target: 3, ground: 'nets', line: 0.2, title: 'Aim', goal: '3 into the off side',
    touch: 'The drag aims the shot. Drag up and to the right to hit it into the off side, toward the ring.',
    keys: 'The drag aims the shot. Drag up and to the right to hit it into the off side, toward the ring.' },
  { id: 'leave', target: 2, ground: 'nets', line: 0.5, title: 'Leave', goal: 'Leave 2 wide balls',
    touch: 'This ball is wide of off stump. Tap with two fingers to leave it.',
    keys: 'This ball is wide of off stump. Press Space, or right-click, to leave it.' },
  { id: 'run', target: 1, ground: 'aussie', title: 'Running', goal: '1 run',
    touch: 'Hit the ball into a gap, then tap Run. Tap Back to stay in.',
    keys: 'Hit the ball into a gap, then press R to run when your partner\'s light is green. Press B for no.' },
  { id: 'over', target: 6, ground: 'aussie', coach: true, title: 'An over', goal: '6 balls',
    touch: 'Six balls from the bowling machine. The coach names each ball and says the shot.',
    keys: 'Six balls from the bowling machine. The coach names each ball and says the shot.' },
  { id: 'daily', target: 0, card: true, title: 'The Daily Field' }
];
const FEET = [['up', 'w'], ['down', 's'], ['right', 'd'], ['left', 'a']];

export function createFirstMatch() {
  const MG = window.MMStudiosGuide; if (!MG) return null;
  const R = MG.runner({ key: 'mms.guide.sixes', steps: STEPS.map(s => ({ id: s.id, target: s.target })) });
  let card = null; const getCard = () => card || (card = MG.card({ onSkip: () => T.skip() }));
  let metAt = 0, hitS = null, hitDir = null, onDone = null, feetBase = null;
  const speedGfx = on => { const el = document.getElementById('ss-bc'); if (el) el.style.visibility = on ? '' : 'hidden'; }; // the speed graphic would sit on the card
  const env = () => HK.__sixesEnv;
  const cur = () => STEPS[R.index()];
  const words = s => (env() && env().touch() ? s.touch : s.keys) || '';

  const T = {
    steps: STEPS, runner: R, active: false, total: STEPS.length,
    status: () => R.status(), stepNo: () => R.index() + 1, cur,
    coach: () => !!(T.active && cur() && cur().coach),
    // the title card: offered until the first match is done (or skipped to the end), or the player has 3 dailies on the device
    titleCard(dailies) {
      if (R.status() === 'done' || dailies >= 3) return null;
      if (R.status() === 'new') return { text: 'A guided first match. About two minutes, one thing at a time.', label: 'Start', onClick: () => T.start(false) };
      return { title: 'Your first match', text: `Step ${T.stepNo()} of ${T.total}: ${cur().title.toLowerCase()}.`, label: 'Carry on', onClick: () => T.start(false) };
    },
    onFinish(fn) { onDone = fn; },
    start(fresh) { R.begin(fresh); T.active = true; T.enter(); },
    enter() { metAt = 0; hitS = null; hitDir = null; feetBase = null; speedGfx(false); if (cur().card) { T.stop(); R.finish(); if (onDone) onDone(); return; } const e = env(); if (e) e.restart(cur()); },
    stop() { T.active = false; if (card) card.show(false); speedGfx(true); },
    skip() { if (!T.active) return; R.skip(); if (R.status() === 'done') { T.stop(); if (onDone) onDone(); } else T.enter(); },
    // the nets delivery for this step: the bowling machine, on the stumps, just outside off (aim) or (leave) wide of off stump
    netsPick(C) { const s = cur(); return s && s.line ? { bowler: 'machine', line: s.line, bounceY: C.stumpsY - 5.5, speed: null } : null; },
    // every frame: the footwork marks, and the shot's direction on the first frame after the hit
    tick(S) {
      if (!T.active || !S || metAt) return; const s = cur();
      if (s.id === 'feet' && S.bat) { const b = S.bat, f0 = feetBase || (feetBase = { hx: b.hx || 0, open: b.open || 0 }); // a mark needs a move by the player, not the stance
        if (b.hx > 0.4 && b.hx - f0.hx > 0.3) R.mark(0); if (b.hx < -0.4 && f0.hx - b.hx > 0.3) R.mark(1); if (b.open < -0.25 && f0.open - b.open > 0.2) R.mark(2); if (b.open > 0.25 && b.open - f0.open > 0.2) R.mark(3); }
      if (S.hit && hitS !== S) { hitS = S; hitDir = Math.atan2(S.ball.vx, -S.ball.vy) * 180 / Math.PI; }
      if (R.met()) metAt = performance.now();
    },
    // every ball: what counts toward the target
    onResult(S) {
      if (!T.active || !S || !S.result || metAt) return; const s = cur(), r = S.result, contact = S.hit && !/miss/i.test((S.debug && S.debug.contact) || '');
      let ok = false;
      if (s.id === 'timing') ok = !!contact;
      else if (s.id === 'aim') ok = !!contact && hitDir != null && hitDir > 30 && hitDir < 125; // the off side (+x), from cover round to point (straight drives do not count)
      else if (s.id === 'leave') ok = !!(S.bat && S.bat.leave) && !r.out;
      else if (s.id === 'run') ok = !!(S.run && S.run.completed >= 1) || (!r.out && r.runs > 0 && r.runs < 4);
      else if (s.id === 'over') ok = true;
      if (s.id === 'feet') return;
      if (ok) R.mark(); else R.miss();
      if (R.met()) metAt = performance.now();
    },
    // the card clear of the bowler, the ghost over the field; after a met target "Done" shows for 1.3 s, then the next step starts.
    // The Grok rule (main.js v26.2): no overlay sits on the protected corridor (the pitch and the bowler's run-up). During the delivery the
    // card takes a spot clear of it (env.cardSpot); if the full card does not fit it drops its text, and if that does not fit it waits
    // for the end of the ball. Between balls it may also sit in its old place under the scorebug.
    draw(ctx, S, t, W, H) {
      const e = env(); if (!T.active || !e) return; const s = cur(); if (!s || s.card) return;
      const c = getCard(), want = { kicker: `First match · ${T.stepNo()} of ${T.total}`, title: metAt ? 'Done' : s.title, text: words(s), marks: R.marks, goal: s.goal, met: !!metAt, nudge: R.nudge() };
      const delivery = !!(S && !S.hit && S.phase !== 'done');
      c.set(want); let spot = e.cardSpot ? e.cardSpot(c.el) : null;
      if (!spot && e.cardSpot) { c.set(Object.assign({}, want, { text: '' })); spot = e.cardSpot(c.el); }
      if (!spot && !delivery) { c.set(want); spot = { top: e.cardTop(), left: 8, width: Math.min(380, W - 16) }; }
      if (spot) c.place(spot.top, spot.left, spot.width); c.show(!!spot);
      if (metAt) { if (performance.now() - metAt > 1300) { R.next(); T.enter(); } return; }
      if (!S) return; const G = e.G, C = e.C(), touch = e.touch(), gh = MG.ghost;
      if (s.id === 'feet') { const k = Math.max(0, R.marks.indexOf(false)), [dir, key] = FEET[k];
        if (touch) { const P = e.padGeom(); gh.pad(ctx, P.x, P.y, P.r, dir, t); } else gh.wasd(ctx, 110, H - 150, { [key]: 'blink' }, t); return; }
      const pj = (x, y, z) => { const q = e.proj(x, y, z); return q ? q.slice() : null; }; // main.js proj returns one shared array: copy each point
      const sp = pj(C.batX || 0, C.stumpsY, 0.6); if (!sp || sp[2] <= 0) return;
      const PL = window.SixesPlacement, bb = PL ? PL.bowlerBox(pj, C) : null; // the ghost never draws over the bowler (any camera)
      if ((s.id === 'timing' || s.id === 'aim' || s.id === 'run' && !S.hit) && !S.hit && S.phase !== 'done') {
        const P = G.predFor ? G.predFor(1) : null, sw = window.ScoutSim && P && P.cross ? window.ScoutSim.swingDur(C, 0.85, window.ScoutSim.batKit(C)) : 0.2;
        const letGo = P && P.cross ? P.cross.tick - sw * C.hz : null, lead = 0.5 * C.hz, u = letGo == null ? null : (S.tick - (letGo - lead)) / lead;
        const dx = s.id === 'aim' ? 90 : 0, x1 = sp[0] + dx; let y1 = sp[1] - 150;
        if (bb && x1 + 24 > bb.x0 && Math.min(sp[0], x1) - 24 < bb.x1 && y1 - 24 < bb.y1) y1 = Math.min(sp[1] - 40, bb.y1 + 28);
        if (u == null || u < 1.3) gh.swipe(ctx, sp[0], sp[1], x1, y1, t, u == null ? null : Math.max(0, Math.min(1, u)));
        if (u != null && u >= 1 && u < 1.6) gh.release(ctx, x1, y1, t);
      }
      if (s.id === 'aim') { const pts = []; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; const p = pj(5 + Math.cos(a) * 2.5, C.stumpsY - 9 + Math.sin(a) * 2.5, 0); pts.push(p && p[2] > 0 ? p : null); } gh.groundRing(ctx, pts, t); }
      if (s.id === 'leave' && !S.hit && S.phase !== 'done') { if (touch) gh.tap(ctx, sp[0], sp[1] - 60, t, 2); else gh.keys(ctx, sp[0], sp[1] - 70, [['Space', 'blink']], t); }
      if (s.id === 'run' && S.hit && S.phase === 'hit') { const r = e.runRect(); if (touch && r) gh.pulse(ctx, 0, 0, r, t); else if (!touch) gh.keys(ctx, W / 2, H - 120, [['R', 'blink']], t); }
    }
  };
  return (HK.__firstMatch = T);
}
