// Scout Smash guided first match (ONBOARDING.md): eight steps, one thing at a time, in play. The runner, ghosts and card come from
// the core guide kit (core/mm-studios-guide.js); this file holds the Smash steps: how each one is set up, what counts toward its target, its words and its ghost.
// It is practice: game.js runs it as the 'guided' mode, so it never reaches the daily store.
(function (root) {
  const MG = root.MMStudiosGuide || (typeof require !== 'undefined' ? require('../core/mm-studios-guide.js') : null), DOT = ' · ';
  // the ball machine feeds for the steps (passed to the sim as extra drills in a copy of the config; the Practice list never sees them)
  const DRILLS = {
    _t_move:   { label: 'Move', teach: '', check: 'in', feeds: { rally: { p: 1, speed: [20, 22], top: 1600, x: [0.8, 2.0], depth: [8.5, 10.0] } } },
    _t_timing: { label: 'Timing', teach: '', check: 'in', feeds: { rally: { p: 1, speed: [19, 22], top: 1600, x: [0.8, 2.0], depth: [8.5, 10.0] } } },
    _t_aim:    { label: 'Aim', teach: '', check: 'cross', feeds: { fore: { p: 1, speed: [19, 22], top: 1600, x: [1.6, 2.6], depth: [8.0, 9.5] } } },
    _t_serve:  { label: 'Serve', teach: '', check: 'serve', serve: true },
    _t_dive:   { label: 'Dive', teach: '', check: 'in', start: [-3.5, -12.4], feeds: { angle: { p: 1, speed: [31, 33], top: 2500, x: [4.3, 4.7], depth: [3.0, 4.0] } } }
  };
  const SERVES = ['flat', 'kick', 'slice'];
  // mode: machine (the ball machine), rally (the beginner opponent, points not scored), game (one scored game, Scout serves), card (a menu card)
  const STEPS = [
    { id: 'move', target: 4, mode: 'machine', drill: '_t_move', title: 'Move', goal: 'Up, down, left, right',
      touch: 'Put your left thumb down in the lower left and push. Up, down, left and right.', keys: 'Hold W, A, S and D to move. Up, down, left and right.' },
    { id: 'timing', target: 3, mode: 'machine', drill: '_t_timing', title: 'Timing the swing', goal: '3 balls in',
      touch: 'Swipe up on the right side. Let go when the ring on the ball turns green.', keys: 'Hold J as the ball comes. Let go when the ring on the ball turns green.' },
    { id: 'aim', target: 3, mode: 'machine', drill: '_t_aim', title: 'Aiming the swing', goal: '3 cross-court',
      touch: 'Your swipe aims the ball. Swipe up and to the left to hit it cross-court.', keys: 'Hold the left arrow with J to aim left. Hit it cross-court.' },
    { id: 'serve', target: 3, mode: 'machine', drill: '_t_serve', title: 'Serve', goal: 'Flat, kick, slice',
      touch: { flat: 'Flat serve: flick the pad up, tap to toss, then swipe up near the top.', kick: 'Kick serve: flick the pad down before the toss. It clears the net high.', slice: 'Slice serve: tap to toss, then flick the pad sideways. It curves wide.' },
      keys: { flat: 'Flat serve: tap W, press Space to toss, then hold J and let go near the top.', kick: 'Kick serve: tap S before the toss. It clears the net high.', slice: 'Slice serve: press Space to toss, then tap A or D. It curves wide.' } },
    { id: 'split', target: 3, mode: 'rally', title: 'Split step', goal: '3 split steps',
      touch: n => `After your shot the ring turns blue: the pad moves you. Then let go, and be still when ${n} hits.`, keys: n => `After your shot the ring turns blue: WASD moves you. Then let go, and be still when ${n} hits.` },
    { id: 'dive', target: 1, mode: 'machine', drill: '_t_dive', title: 'Dive', goal: '1 dive',
      touch: 'This one is out of reach. Double-tap the pad, then push toward the ball.', keys: 'This one is out of reach. Double-tap D toward the ball.' },
    { id: 'score', target: 1, mode: 'game', title: 'Scoring', goal: 'Play the game out', coach: true,
      touch: 'You serve. Points go 15, 30, 40, then game. At 40-40, win two in a row.', keys: 'You serve. Points go 15, 30, 40, then game. At 40-40, win two in a row.' }, // short, so the card fits above the far end
    { id: 'daily', target: 0, mode: 'card', title: 'The daily' }
  ];
  const MOVE_KEYS = ['w', 's', 'a', 'd'], MOVE_DIR = { w: 'up', s: 'down', a: 'left', d: 'right' };

  // env (from game.js): C, Sim, Sc, store (optional: the core browser storage by default), touch(), restart(), showDone(), setSlow(on), proj(x, y, z), padHome(W, H), hudRect(), match()
  function create(env) {
    const C = env.C, Sim = env.Sim, HZ = C.hz;
    const cfg = Object.assign({}, C, { drills: Object.assign({}, C.drills, DRILLS) });
    const R = MG.runner({ key: 'mms.guide.smash', steps: STEPS.map(s => ({ id: s.id, target: s.target })), store: env.store });
    let card = null; const getCard = () => card || (card = MG.card({ onSkip: () => T.skip() })); // made on first use (node tests have no DOM)
    const oppId = 'dusty', oppName = () => C.opponents[oppId].name; // read live: the name can change in config.js
    let placed = null, watch = { S: null, n: 0 }, hold = {}, moved = false, metAt = 0, pointN = 0, dived = false, t0 = 0;
    const cur = () => STEPS[R.index()];
    const words = (s, need) => { const w = env.touch() ? s.touch : s.keys; return typeof w === 'function' ? w(oppName()) : w && typeof w === 'object' ? w[need] : w || ''; };
    const need = () => SERVES[Math.max(0, R.marks.indexOf(false))];

    const T = {
      cfg, runner: R, steps: STEPS, active: false,
      status: () => R.status(),
      stepNo: () => R.index() + 1, total: STEPS.length,
      cur,
      coach: () => !!(cur() && cur().coach),
      text: () => words(cur(), need()), // the prompt for this device (touch or keys)
      // the title card: offered until the first match is done (or skipped to the end), or the player has 3 dailies on the device
      titleCard(dailies) {
        if (R.status() === 'done' || dailies >= 3) return null;
        if (R.status() === 'new') return { text: 'A guided first match. About two minutes, one thing at a time.', label: 'Start', onClick: () => T.start(false) };
        return { title: 'Your first match', text: `Step ${T.stepNo()} of ${T.total}: ${cur().title.toLowerCase()}.`, label: 'Carry on', onClick: () => T.start(false) };
      },
      // start (or carry on): fresh = from step 1
      start(fresh) { R.begin(fresh); T.active = true; T.enter(); },
      enter() { metAt = 0; pointN = 0; dived = false; moved = false; hold = {}; watch = { S: null, n: 0 }; env.setSlow(false);
        if (cur().mode === 'card') { T.stop(); R.finish(); env.showDone(); return; }
        env.restart(T.matchOpts()); },
      stop() { T.active = false; if (card) card.show(false); env.setSlow(false); },
      skip() { if (!T.active) return; R.skip(); if (R.status() === 'done') { T.stop(); env.showDone(); } else T.enter(); },
      // what startMatch needs for this step
      matchOpts() { const s = cur(); return { practice: s.mode === 'machine', opp: s.mode === 'machine' ? 'machine' : oppId, scored: s.mode === 'game', firstServer: 0 }; },
      // every point: the helper is Coach, and the step decides the feed, the opponent and who serves
      pointSetup(setup) {
        const s = cur(); setup.guides = 'beginner'; setup.surface = 'hard';
        if (s.mode === 'machine') { setup.opp = 'machine'; setup.drill = s.drill; setup.side = pointN % 2 ? 'ad' : 'deuce'; }
        else if (s.mode === 'rally') { setup.opp = oppId; setup.drill = undefined; setup.server = 'O'; setup.side = pointN % 2 ? 'ad' : 'deuce'; }
        else { setup.opp = oppId; setup.drill = undefined; }
        pointN++; return setup;
      },
      // every frame the sim runs: read what happened since the last frame
      tick(S, dt, now) {
        if (!T.active || !S) return;
        T.now = now; const s = cur(), H = S.pl.H;
        if (watch.S !== S) { watch = { S, n: S.log.length }; moved = false; }
        const fresh = S.log.slice(watch.n); watch.n = S.log.length;
        if (metAt) { if (now - metAt > 1300) { R.next(); T.enter(); } return; }
        if (s.id === 'move') {
          if (S.phase === 'feedwait') S.feedTick = S.tick + HZ; // the machine waits while you move
          for (const k of MOVE_KEYS) { hold[k] = H.keys[k] ? (hold[k] || 0) + dt : 0; if (hold[k] >= 0.25) R.mark(MOVE_KEYS.indexOf(k)); }
        }
        if (s.id === 'split') {
          if (S.phase === 'play' && S.lastHitter === 'H' && !Sim.footworkPhase(S, H) && (H.keys.w || H.keys.a || H.keys.s || H.keys.d)) moved = true;
          for (const e of fresh) {
            if (e.type === 'hit' && e.who === 'O') { const wrong = S.fb && S.fb.tick === e.tick && S.fb.text === 'WRONG-FOOTED'; if (moved && !wrong) R.mark(); else if (moved) R.miss(); moved = false; }
            else if (e.type === 'hit' || e.type === 'serve') moved = false;
          }
        }
        if (s.id === 'dive') {
          if (fresh.some(e => e.type === 'dive' && e.who === 'H')) { dived = true; R.mark(); }
          env.setSlow(!dived && Sim.footworkPhase(S, H) && !!H.plan && !H.plan.ok); // time slows while the ball is out of reach
        }
        if (R.met() && !metAt) { metAt = now; env.setSlow(false); }
      },
      // a point (or a ball) ended. res = the scoring result in the game step
      onResult(S, res) {
        if (!T.active || metAt) return; const s = cur(), Rr = S.result, good = Rr.winner === 'H';
        if (s.id === 'timing' || s.id === 'aim') { if (good) R.mark(); else R.miss(); }
        else if (s.id === 'serve') { const n = need(); if (good && S.lastShot && S.lastShot.kind === 'serve ' + n) R.mark(SERVES.indexOf(n)); else R.miss(); }
        else if (s.id === 'dive' && !dived) R.miss();
        else if (s.id === 'split') R.miss();
        else if (s.id === 'score' && (res === 'game' || res === 'set' || res === 'match')) R.mark();
        if (R.met() && !metAt) metAt = T.now || performance.now(); // the same clock as tick
      },
      // the card: placed under the HUD box; returns its bottom edge so the HUD can draw below it
      // o = { zone: the far end of the court in the same units (camera.js farZone), near: Scout's end, narrow, maxBottom: the lowest edge allowed,
      // scale: the HUD text scale, busy: the opponent serves, feeds or hits now (busyAt) }. The card takes the first
      // of full, compact and mini, at full width or narrowed, that stays clear of the far end (placeCard), so the server, the toss
      // and the opponent's contact stay in view
      layout(top, left, width, show, o) {
        if (!T.active || !show) { if (card) card.show(false); placed = null; return top; }
        const cd = getCard();
        const s = cur(), met = R.met();
        let text = T.text();
        if (s.id === 'score' && env.match()) { const L = env.Sc.label(env.match(), ['Scout', oppName()]), M = env.match(); text = M.points[0] + M.points[1] === 0 ? text : `${L.pts[0] || '0'}-${L.pts[1] || '0'}${L.call ? DOT + L.call : ''}. Points go 15, 30, 40, game.`; }
        cd.set({ kicker: `First match${DOT}${T.stepNo()} of ${T.total}`, title: met ? 'Done' : s.title, text: met ? '' : text, marks: R.marks, goal: met ? '' : s.goal, met, nudge: R.nudge() });
        const zone = o && o.zone, k = (o && o.scale) || 1;
        const sig = [top, left, width, zone ? zone.map(Math.round).join(',') : '', o && o.near ? o.near.map(Math.round).join(',') : '', o && o.narrow, o && o.maxBottom, s.id, met, text, k].join('|');
        if (!placed || placed.sig !== sig) {
          const measure = (mode, w) => { cd.el.classList.toggle('sm-compact', mode === 'compact'); cd.el.classList.toggle('sm-mini', mode === 'mini'); cd.place(top, left, w); cd.show(true); return cd.el.getBoundingClientRect().height / k; };
          const p = placeCardSafe({ top, left, maxW: width, zone, maxBottom: o && o.maxBottom, reserve: fbReserve(o && o.narrow, zone, o && o.near), measure }); measure(p.mode, p.width);
          placed = { ...p, sig, k };
        }
        cd.show(true);
        cd.el.style.opacity = !placed.clear && o && o.busy ? '0.12' : ''; // no clear place (Larger text on a small landscape screen): it fades while the opponent serves, feeds or hits
        return cd.bottom();
      },
      // the card's box in the HUD's units (null when it is hidden)
      cardRect() { if (!card || card.el.hidden || !placed) return null; const r = card.el.getBoundingClientRect(), k = placed.k; return [r.left / k, r.top / k, r.right / k, r.bottom / k]; },
      placement: () => placed, // the last placement: mode, width, rect, clear
      // the ghost for the step, drawn over the court
      draw(ctx, S, W, H, now) {
        if (!T.active || !S || metAt) return;
        const t = now / 1000, s = cur(), P = S.pl.H, G = MG.ghost, touch = env.touch(), home = env.padHome(W, H), kx = W >= 700 ? W - 170 : W / 2, ky = H - 120; // key caps: lower right on a wide screen, clear of Scout
        const swX = W * 0.74, swY0 = H * 0.80, swY1 = H * 0.58;
        // ticks until Scout must start the swing (the timing ring's clock), for the stroke and the serve
        let tl = null;
        if (S.phase === 'play' && S.lastHitter === 'O' && P.plan && !P.swing && !P.passed) tl = P.plan.tick - Math.round(Sim.swingDur(S, P, 0.7) * HZ) - S.tick;
        if (S.phase === 'toss' && S.server === 'H' && !P.swing) { const sv = C.serve, B = S.ball, ft = (B.vz + Math.sqrt(Math.max(0, B.vz * B.vz - 2 * C.g * (sv.contactZ - B.z)))) / C.g; tl = Math.round(ft * HZ) - Math.round(sv.swingDur * S.kit.pickup * HZ); }
        const swing = (x1, y1, keyRow) => {
          if (tl != null && tl < 90 && tl > -12) { const u = 1 - Math.max(0, tl) / 90;
            if (touch) { G.swipe(ctx, swX, swY0, x1, y1, t, u); if (tl <= 6) { G.release(ctx, x1, y1, t); G.caption(ctx, x1, y1 - 34, 'Let go'); } }
            else { G.keys(ctx, kx, ky, keyRow(tl <= 6 ? true : 'blink'), t); G.caption(ctx, kx, ky - 34, tl <= 6 ? 'Let go' : 'Hold'); } }
          else if (touch) { ctx.save(); ctx.globalAlpha = 0.45; G.swipe(ctx, swX, swY0, x1, y1, t); ctx.restore(); }
          else G.keys(ctx, kx, ky, keyRow(false), t);
        };
        if (s.id === 'move') {
          const k = MOVE_KEYS[R.marks.indexOf(false)];
          if (touch) G.pad(ctx, home[0], home[1], home[2], MOVE_DIR[k], t);
          else G.wasd(ctx, kx, ky, Object.fromEntries(MOVE_KEYS.map(q => [q, q === k ? 'blink' : P.keys[q]])), t);
        } else if (s.id === 'timing') swing(swX, swY1, lit => [['J', lit]]);
        else if (s.id === 'aim') {
          swing(W * 0.5, swY1, lit => [['←', lit === true || lit === 'blink' ? true : false], ['J', lit]]); // the left arrow key
          const pts = []; for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; pts.push(env.proj(-2.3 + Math.cos(a) * 0.9, 8.6 + Math.sin(a) * 0.9, 0.02)); } G.groundRing(ctx, pts, t);
        } else if (s.id === 'serve' && S.server === 'H') {
          const n = need();
          if (S.phase === 'ready') {
            if (n !== 'slice' && P.serveFoot !== n) { if (touch) G.pad(ctx, home[0], home[1], home[2], n === 'flat' ? 'up' : 'down', t); else G.keys(ctx, kx, ky, [[n === 'flat' ? 'W' : 'S', 'blink']], t); }
            else if (touch) G.tap(ctx, swX, H * 0.76, t, 1); // the prompt at the bottom says "Tap to toss"
            else G.keys(ctx, kx, ky, [['Space', 'blink']], t);
          } else if (S.phase === 'toss') {
            if (n === 'slice' && !P.serveFoot) { if (touch) G.pad(ctx, home[0], home[1], home[2], 'right', t * 2); else G.keys(ctx, kx, ky, [['A', 'blink'], ['D', 'blink']], t); }
            else swing(swX, swY1, lit => [['J', lit]]);
          }
        } else if (s.id === 'split' && S.phase === 'play' && S.lastHitter === 'H' && !Sim.footworkPhase(S, P)) {
          const anyKey = P.keys.w || P.keys.a || P.keys.s || P.keys.d;
          if (!moved) { if (touch) G.pad(ctx, home[0], home[1], home[2], 'up', t); else G.keys(ctx, kx, ky, [['W', 'blink']], t); G.caption(ctx, touch ? home[0] + 20 : kx, touch ? home[1] - home[2] - 34 : ky - 34, 'Move'); }
          else if (anyKey) { if (touch) G.release(ctx, home[0], home[1], t); G.caption(ctx, touch ? home[0] + 20 : kx, touch ? home[1] - home[2] - 34 : ky - 34, 'Let go: be still'); }
        } else if (s.id === 'dive' && Sim.footworkPhase(S, P) && P.plan && !P.plan.ok && !dived) {
          if (touch) { if (t % 2 < 1) G.tap(ctx, home[0], home[1], t, 2); else G.pad(ctx, home[0], home[1], home[2], 'right', t); G.caption(ctx, home[0] + 20, home[1] - home[2] - 34, 'Double-tap, push right'); }
          else { G.keys(ctx, kx, ky, [['D', 'blink']], t * 2); G.caption(ctx, kx, ky - 34, 'Double-tap D'); }
        } else if (s.id === 'score') { const r = env.hudRect(); if (r && env.match() && (S.phase === 'dead' || S.phase === 'over' || S.phase === 'ready')) G.pulse(ctx, 0, 0, r, t); }
      },
      // the last card (the daily), on a menu screen
      fillDone(mount, o) {
        const skipped = R.state.skipped.map(id => (STEPS.find(s => s.id === id) || {}).title).filter(Boolean);
        mount.innerHTML = `<div class="mms mms-col" data-game="smash"><section class="mms-plate mms-result" aria-live="polite">
          <p class="mms-kicker">First match</p><h1 class="mms-h1">Done</h1>
          <p class="mms-p mms-small">${skipped.length ? `Skipped: ${o.esc(skipped.join(', ').toLowerCase())}. How to play has the first match to play again.` : 'Every step done.'}</p></section>
          <section class="mms-plate" style="display:flex;flex-direction:column;gap:8px"><p class="mms-kicker">The Daily Tiebreak</p>
          <p class="mms-p">One tiebreak a day, first to 7. Every player gets the same opponent and court.</p>
          <p class="mms-p mms-small">Your first go each day is the ranked one. Later goes that day are practice.</p></section>
          <button class="mms-cta" data-daily>${o.played ? 'Play today’s Daily (practice)' : 'Play today’s Daily (ranked)'}</button>
          <div class="sm-duo"><button class="mms-btn" data-drills>Try the drills</button><button class="mms-btn" data-home>Menu</button></div></div>`;
        const col = mount.firstElementChild;
        col.querySelector('[data-daily]').onclick = o.onDaily; col.querySelector('[data-drills]').onclick = o.onDrills; col.querySelector('[data-home]').onclick = o.onHome;
        return col;
      },
      // the plate at the top of How to play
      fillHelp(mount, esc) {
        const part = R.status() === 'part';
        mount.innerHTML = `<section class="mms-plate mms-plate--accent mms-spread"><div class="mms-grow"><h2 class="mms-h3" style="margin:0 0 4px">Guided first match</h2>
          <p class="mms-p mms-small">${part ? esc(`Step ${T.stepNo()} of ${T.total}: ${cur().title.toLowerCase()}.`) : 'About two minutes. One thing at a time.'}${part ? ' <button class="mms-link" data-tut-new>Start again</button>' : ''}</p></div>
          <button class="mms-btn" data-tut-go>${part ? 'Carry on' : 'Play it'}</button></section>`;
        mount.querySelector('[data-tut-go]').onclick = () => T.start(!part);
        const n = mount.querySelector('[data-tut-new]'); if (n) n.onclick = () => T.start(true);
      },
      where() { return `First match${DOT}step ${T.stepNo()} of ${T.total}: ${cur().title.toLowerCase()}`; }
    };
    return T;
  }
  // ---------- the step card's place (pure, so test.js can check every step at every screen size) ----------
  const MODES = ['full', 'compact', 'mini'];
  const hits = (a, b) => !!(a && b && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]);
  // o = { top, left, maxW, zone, maxBottom, reserve, measure(mode, width) -> height, gap, minW } (reserve = room kept free above the zone): the first of full, compact and mini, at the full
  // width or narrowed to end left of the zone, whose box stays clear of the zone by the gap and ends above maxBottom (on a touch screen,
  // above the idle thumb pad and its hint). If none is clear, the last (the smallest) one.
  function placeCard(o) {
    const gap = o.gap == null ? 12 : o.gap, minW = o.minW || 220, z = o.zone && [o.zone[0] - gap, o.zone[1] - gap - (o.reserve || 0), o.zone[2] + gap, o.zone[3] + gap];
    let last = null;
    for (const mode of MODES) {
      const ws = [o.maxW]; if (z) { const w = Math.floor(z[0] - o.left); if (w >= minW && w < o.maxW) ws.push(w); }
      for (const w of ws) { const h = o.measure(mode, w), rect = [o.left, o.top, o.left + w, o.top + h]; last = { mode, width: w, rect, clear: !hits(rect, z) && (o.maxBottom == null || rect[3] <= o.maxBottom) }; if (last.clear) return last; }
    }
    return last;
  }
  // the opponent's moments: its serve and toss, a ball machine feed, and the ball on its way to it and just after its contact
  const busyAt = (S, hz) => S.phase === 'feedwait' || (S.server === 'O' && (S.phase === 'ready' || S.phase === 'toss')) || (S.phase === 'play' && (S.lastHitter === 'H' || S.tick - S.lastHitTick < 0.4 * hz));
  // with o.reserve, and when nothing is clear, again without it (the feedback words may then have no place: feedbackSpot hides them)
  function placeCardSafe(o) { const p = placeCard(o); return p.clear || !o.reserve ? p : placeCard({ ...o, reserve: 0 }); }
  // the card's height without a page (test.js): Inter 14 px at about 7.2 px a character; the game measures the real card
  function estimateHeight(mode, w, text) {
    const lines = Math.max(1, Math.ceil(text.length * 7.2 / Math.max(80, w - 30)));
    return mode === 'mini' ? 62 : mode === 'compact' ? 16 + 44 + 4 + lines * 20 + 2 : 24 + 44 + 6 + 21 + 6 + lines * 20 + 6 + 20 + 2; // the Skip button is 44 px (the access rules)
  }
  // where the shot feedback words go in the guided match (o = { W, narrow, top, below, card, zone, near, btnW }; zone = the far end,
  // near = Scout's end). Narrow screens: under the card if that is clear of both ends, else in the larger gap (between the card and the
  // far end, or between the two ends); without the second line when no gap fits both lines. Wide screens: top centre, or right of the card.
  // on a narrow screen the feedback words go between the card and the far end when the gap between the two ends is too small for
  // them, so the card keeps that much room free (placeCard reserve)
  const fbReserve = (narrow, zone, near) => (narrow && zone && near && near[1] - zone[3] < 64 ? 64 : 0);
  const fbBox = (x, y, sub) => [x - 140, y - 30, x + 140, y + (sub ? 26 : 6)];
  function feedbackSpot(o) {
    const clear = b => !hits(b, o.zone) && !hits(b, o.near);
    if (!o.narrow) { let x = o.W / 2; const y = o.top + 30; if (o.card && hits(fbBox(x, y, true), o.card)) x = Math.max(o.card[2] + 150, (o.card[2] + o.W - (o.btnW || 0)) / 2); return { x, y, sub: true, box: fbBox(x, y, true) }; }
    const x = o.W / 2, under = o.below + 36;
    if (clear(fbBox(x, under, true))) return { x, y: under, sub: true, box: fbBox(x, under, true) };
    const gaps = []; if (o.zone) { gaps.push([o.below + 4, o.zone[1] - 4]); if (o.near) gaps.push([o.zone[3] + 4, o.near[1] - 4]); }
    for (const sub of [true, false]) { const need = sub ? 56 : 36, g = gaps.filter(([a, b]) => b - a >= need).sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))[0];
      if (g) { const y = Math.round((g[0] + g[1]) / 2 + (sub ? 2 : 12)); return { x, y, sub, box: fbBox(x, y, sub) }; } }
    return { x, y: under, sub: false, hide: true, box: null }; // no clear place: the words are left out for this shot
  }
  root.SmashTutorial = { create, STEPS, DRILLS, placeCard, placeCardSafe, busyAt, estimateHeight, feedbackSpot, fbReserve, hits };
  if (typeof module !== 'undefined') module.exports = root.SmashTutorial;
})(typeof window !== 'undefined' ? window : this);
