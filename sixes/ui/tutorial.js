// Scout Sixes UI: the nets tutorial (#ss-tut). 15 lessons, one per stroke: Learn (card + ghost demo), Practise (6 balls),
// Master (8 of the last 10 correct and middled), then a mixed-over exam. Stars per lesson and helper tier, saved in
// localStorage "ss_tutorial". The bowling machine bowls each lesson's ball; the nets panel hands prepare / afterBall here
// while it is open. window.createTutorialUI and window.__tutorial (open, close, reset, prepare, afterBall, active, blocking).
(function (root) {
  const ctl = root.__ctl, esc = root.SixesUI.esc, SHOT_CARDS = root.SixesUI.SHOT_CARDS;
  const TIERS = ['beginner', 'intermediate', 'advanced', 'elite'];
  // the balls for each lesson: len = bounce distance from the stumps (m), line (m, + = off), kmh; arrive = target window at the batter
  const LESSON_BALLS = {
    leave: [{ len: 6, line: 0.4, kmh: 125, arrive: { x: [0.3, 0.55], z: [0.3, 0.7] }, label: 'Good length, outside off' },
      { len: 9.5, line: 0.04, kmh: 145, arrive: { x: [-0.05, 0.12], z: [0.78, 1] }, stumpsZ: 0.8, label: 'Back of a length at the stumps, bounces over them' }],
    fdef: [{ len: 3.6, line: 0.02, kmh: 120, arrive: { x: [-0.05, 0.1], z: [0, 0.35] }, label: 'Full, on the stumps' }],
    bdef: [{ len: 7.5, line: 0.03, kmh: 130, arrive: { x: [-0.05, 0.1], z: [0.5, 0.75] }, label: 'Back of a length, at the stumps' }],
    straight: [{ len: 3, line: 0, kmh: 115, arrive: { x: [-0.05, 0.08], z: [0, 0.3] }, label: 'Full, on middle' }],
    cover: [{ len: 3.2, line: 0.18, kmh: 115, arrive: { x: [0.14, 0.26], z: [0.05, 0.35] }, label: 'Full, a fraction outside off' }],
    ondrive: [{ len: 3, line: -0.06, kmh: 115, arrive: { x: [-0.1, 0.03], z: [0, 0.3] }, label: 'Full, middle and leg' }],
    flick: [{ len: 3.2, line: -0.14, kmh: 115, arrive: { x: [-0.18, -0.06], z: [0.05, 0.35] }, label: 'Full, on the pads' }],
    cut: [{ len: 10.3, line: 0.5, kmh: 130, arrive: { x: [0.42, 0.58], z: [0.85, 1.05] }, label: 'Short and wide outside off' }],
    fcut: [{ len: 5, line: 0.5, kmh: 120, arrive: { x: [0.42, 0.58], z: [0.25, 0.55] }, label: 'Fullish, wide outside off' }],
    latecut: [{ len: 10, line: 0.5, kmh: 145, arrive: { x: [0.42, 0.58], z: [0.85, 1.05] }, label: 'Short and wide, a bit fuller and quicker' }],
    pull: [{ len: 10, line: 0.02, kmh: 145, arrive: { x: [-0.05, 0.1], z: [0.85, 1.05] }, label: 'Short, at the hip, waist high' }],
    hook: [{ len: 12, line: 0.02, kmh: 150, arrive: { x: [-0.05, 0.1], z: [1.25, 1.5] }, label: 'Short and rising, shoulder high' }],
    bpunch: [{ len: 8, line: 0.12, kmh: 130, arrive: { x: [0.06, 0.2], z: [0.45, 0.85] }, label: 'Back of a length, on off stump' }],
    glance: [{ len: 3.2, line: -0.1, kmh: 115, arrive: { x: [-0.16, -0.04], z: [0.05, 0.35] }, label: 'Full, on leg stump' }],
    slog: [{ len: 3, line: 0, kmh: 115, arrive: { x: [-0.06, 0.06], z: [0, 0.3] }, label: 'Full, on middle' }]
  };
  // lessons in order: card = shot card id, cell = ShotInput.shotCell id to match, dir = accepted exit angle (deg, + = off), demo = ghost drag
  const LESSONS = [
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
    { id: 'slog', name: 'Off-side slog', card: 'slog', foot: 'front', hips: 'open', move: 'hold', cell: 'slog', dragShort: 'long, over cover', loft: true, dir: [15, 100], demo: { aim: 55, px: 150, ms: 260 }, lofted: true }
  ];
  const RULES = { need: 8, of: 10, practiseBalls: 6, timingOkMs: 25 };
  const CELL_NAMES = { leave: 'Leave', fdef: 'Forward block', bdef: 'Back-foot block', straight: 'Straight drive', ondrive: 'On drive', cover: 'Cover drive', flick: 'Flick',
    bpunch: 'Back-foot punch', pull: 'Pull', hook: 'Hook', cut: 'Back cut', latecut: 'Late cut', fcut: 'Forward cut', glance: 'Leg glance', scoop: 'Scoop', slog: 'Off-side slog', none: 'No shot' };

  // the batter's footwork at the swing: weight, hips (open / closed / neutral), far across
  function footworkOf(S, Sim) {
    const bat = S.bat, sw = bat.swing, C = S.C, open = sw ? (sw.open ?? bat.open ?? 0) : bat.open || 0, hz = sw ? (sw.hz ?? bat.hz ?? 0) : bat.hz || 0, fw = C.footwork || {};
    return { foot: bat.hx >= 0 ? 'front' : 'back', hips: Sim.hipsOf ? Sim.hipsOf(C, open) : open <= -0.3 ? 'open' : open >= 0.3 ? 'closed' : 'neutral', far: Math.abs(hz) >= (fw.farT ?? 0.8), hz };
  }
  function lcg(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0), s / 4294967296); }
  // ball n of a lesson; in mastery it wobbles a little (seeded) so it is not the same ball every time
  function ballSpec(lessonId, stage, n, seed = 1) {
    const list = LESSON_BALLS[lessonId], b = list[n % list.length];
    if (stage !== 'master') return { ...b };
    const rnd = lcg(seed * 9973 + n * 131 + lessonId.length), j = amp => (rnd() * 2 - 1) * amp;
    return { ...b, len: +(b.len + j(0.3)).toFixed(2), line: +(b.line + j(0.03)).toFixed(3), kmh: Math.round(b.kmh + j(4)) };
  }
  const pickFromSpec = (C, spec) => ({ bowler: 'machine', bounceY: C.stumpsY - spec.len, line: spec.line, speed: spec.kmh / 3.6 });

  // grade one ball against the lesson: shot, footwork, middle, direction, not out; plus one tip
  function grade(S, L, SI, spec, Sim) {
    Sim = Sim || globalThis.ScoutSim;
    const D = S.debug || {}, r = S.result || {}, sw = S.bat.swing, C = S.C;
    const g = { intended: L.name, detected: 'No shot', timingMs: D.timingErrMs ?? null, contact: S.hit ? D.contact || 'MISS' : sw ? 'MISS' : 'NONE',
      faceDeg: D.faceAngDeg != null ? Math.round(D.faceAngDeg) : null, dir: D.exitAngleDeg ?? null, exit: D.exitSpeed ?? null,
      footOk: true, dirOk: true, shotOk: false, middled: false, out: !!r.out, how: r.how || '', pass: false, tip: '' };
    if (L.cell === 'leave') {
      g.detected = S.bat.leave ? 'Leave' : sw ? CELL_NAMES[SI.shotCell(C, S.bat.hx, sw.open || 0, sw.ax, sw.ay, sw.speed, Sim, sw.loft, sw.hz)] || 'Shot' : 'No shot';
      g.shotOk = !!S.bat.leave && !S.hit; g.pass = g.shotOk && !r.out;
      g.tip = r.out ? (/LBW/.test(r.how) ? 'Out LBW. Only leave it when it is missing the stumps; get your pad outside the line.' : 'Bowled. Watch the length: that one was full enough to hit the stumps.')
        : S.hit ? 'You played at it. Commit to the leave before it pitches: ' + ctl.leaveText() + '.'
        : S.bat.leave ? 'Good leave. Bat high, eyes on the ball into the keeper.' : 'No leave signal. Use the leave gesture so the bat goes up out of the way.';
      return g;
    }
    if (!sw) { g.tip = 'No swing. Start the drag as the ball is released and let go as it arrives.'; return g; }
    const cell = SI.shotCell(C, S.bat.hx, sw.open || 0, sw.ax, sw.ay, sw.speed, Sim, sw.loft, sw.hz), fw = footworkOf(S, Sim);
    g.detected = CELL_NAMES[cell] || cell; g.footwork = fw; g.shotOk = cell === L.cell;
    g.footOk = !L.foot || L.foot === fw.foot;
    g.hipsOk = !L.hips || (L.hips === fw.hips && (L.move !== 'hold' || fw.far));
    g.footOk = g.footOk && g.hipsOk;
    g.middled = g.contact === 'SWEET';
    g.dirOk = L.block ? S.hit && (D.exitSpeed || 0) < 8 : S.hit && g.dir != null && g.dir >= L.dir[0] && g.dir <= L.dir[1] && (!L.lofted || (D.launchDeg || 0) >= 10);
    g.pass = g.shotOk && g.footOk && g.middled && g.dirOk && !g.out;
    if (L.block) g.timingMs = null;
    const ms = g.timingMs;
    if (r.out) g.tip = /BOWLED/.test(r.how) ? 'Bowled. Bat came down the wrong line or too late; get it there earlier.' : /LBW/.test(r.how) ? 'Out LBW. The pad got there before the bat.' : 'Edged and would be caught. Play it under your eyes.';
    else if (!g.footOk) g.tip = L.foot && L.foot !== fw.foot ? `Wrong weight. Footwork for this one: ${ctl.footworkText(L)}. Keep it there through contact.`
      : `Footwork: ${ctl.footworkText(L)}. Your hips were ${fw.hips === 'neutral' ? 'square on' : fw.hips}${L.move === 'hold' && !fw.far ? ', not far enough across' : ''}: ${ctl.hipsHint(L.hips, L.move)} before the ball arrives.`;
    else if (!g.shotOk && L.id === 'flick' && cell === 'ondrive') g.tip = 'That became an on drive. Drag squarer, toward midwicket.';
    else if (!g.shotOk && L.id === 'pull' && cell === 'hook') g.tip = 'That became a hook. Drag square, toward square leg, not behind it.';
    else if (!g.shotOk && L.id === 'hook' && cell === 'pull') g.tip = 'That became a pull. Drag behind square, toward fine leg.';
    else if (!g.shotOk) g.tip = `That came out as ${g.detected}. ${L.dragShort ? 'Shot: drag ' + L.dragShort + '.' : ''}${L.loft ? ' Loft it: ' + (L.loftHint || 'flick up at the end of the drag') + '.' : ''}${L.block ? ' Keep the drag short: a block has almost no swing.' : ''}`;
    else if (!S.hit) g.tip = ms != null && ms < 0 ? 'Missed: you were early. Wait for it.' : 'Missed: you were late. Start the drag sooner.';
    else if (ms != null && Math.abs(ms) > RULES.timingOkMs) g.tip = `${Math.abs(ms)} ms ${ms > 0 ? 'late' : 'early'}. ${ms > 0 ? 'Let go a fraction sooner.' : 'Let it come to you.'}`;
    else if (!g.middled) g.tip = 'Off the edge. Get your head over the line of the ball and keep the drag steady.';
    else if (g.dirOk) g.tip = 'Well played. Same again.';
    else if (L.block) g.tip = 'Too much bat. Soft hands: shorter drag, no flick.';
    else if (L.lofted && (D.launchDeg || 0) < 10) g.tip = 'Kept it on the ground. Loft it: flick up at the end of the drag.';
    else g.tip = `Went to ${Math.round(g.dir)}°, not where you aimed. Your hips set the face: open for the off side, closed for the leg side. Early closes it, late opens it.`;
    return g;
  }
  function mastery(results) { const last = results.slice(-RULES.of), n = last.filter(x => x.pass).length; return { n, of: last.length, mastered: last.length >= RULES.of && n >= RULES.need }; }

  // ---- saved progress: stars[lessonId][tier] 0-3, tier, seenModel, exam[tier] ----
  const STORE_KEY = 'ss_tutorial';
  function loadProgress(store) {
    try { const p = JSON.parse((store || globalThis.localStorage).getItem(STORE_KEY) || '{}'); return { stars: p.stars || {}, tier: p.tier || 'beginner', seenModel: p.seenModel || 0, exam: p.exam }; }
    catch (e) { return { stars: {}, tier: 'beginner' }; }
  }
  function saveProgress(p, store) { try { (store || globalThis.localStorage).setItem(STORE_KEY, JSON.stringify(p)); } catch (e) {} }
  const starsOf = (p, id, tier = 'beginner') => (p.stars[id] || {})[tier] || 0;
  function award(p, id, tier, n) { const s = (p.stars[id] = p.stars[id] || {}); s[tier] = Math.max(s[tier] || 0, n); return p; }
  // lesson i opens when every earlier lesson has 3 stars (beginner or any tier)
  const unlocked = (p, i) => i === 0 || LESSONS.slice(0, i).every(L => starsOf(p, L.id, 'beginner') >= 3 || TIERS.some(t => starsOf(p, L.id, t) >= 3));

  const CSS = `
  #ss-tut{position:fixed;inset:0;pointer-events:none;z-index:32;font:13px/1.4 Inter,system-ui,sans-serif;color:#F2EBE8}
  #ss-tut .card{position:absolute;background:rgba(10,8,5,.86);border-radius:12px;box-shadow:0 4px 18px rgba(0,0,0,.35);pointer-events:auto;box-sizing:border-box}
  #ss-tut h3{margin:0 0 6px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#FF5408}
  #ss-tut .menu{left:50%;top:50%;transform:translate(-50%,-50%);width:min(440px,94vw);max-height:88vh;overflow:auto;padding:12px 14px}
  #ss-tut .ls{display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:8px;background:#2E2421;margin:4px 0;cursor:pointer;border:0;width:100%;color:inherit;font:inherit;text-align:left}
  #ss-tut .ls[disabled]{opacity:.4;cursor:default}#ss-tut .ls .nm{flex:1}#ss-tut .st{letter-spacing:2px;font-size:14px}
  #ss-tut .b{color:#cd7f32}#ss-tut .s{color:#c9d1d9}#ss-tut .g{color:#ffd34d}#ss-tut .o{color:#4a3d38}
  #ss-tut .btn{border:0;border-radius:8px;padding:7px 12px;background:#2E2421;color:#F2EBE8;font:inherit;font-weight:600;cursor:pointer;margin:4px 4px 0 0}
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
  const PLAY = '▶︎', PAUSE = '❚❚'; // text presentation: no emoji play button on iOS

  // opts: getG, onOpen, onClose
  function createTutorialUI(opts) {
    const prog = loadProgress();
    let cur = null; // the open lesson: { i, stage: learn / practise / master / exam / done, n, res, spec, seed, order }
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const el = document.createElement('div'); el.id = 'ss-tut'; el.style.display = 'none'; document.body.appendChild(el);
    const stars = n => [1, 2, 3].map(k => `<span class="${n >= k ? ['b', 's', 'g'][k - 1] : 'o'}">★</span>`).join('');
    const plainFootwork = L => ctl.footworkText(L).replace(/ \(.*\)$/, '');
    let raf = 0;

    // lesson list
    function showMenu() {
      if (!prog.seenModel) setTimeout(() => { prog.seenModel = 1; saveProgress(prog); }, 0); // the explainer starts open once
      cur = null; cancelAnimationFrame(raf);
      const tier = prog.tier;
      el.innerHTML = `<div class="card menu"><h3>Nets tutorial</h3><div class="muted">Learn each shot, practise it on the right ball, then master it: ${RULES.need} of the last ${RULES.of} played correctly and middled.</div>
    <details class="model" ${prog.seenModel ? '' : 'open'}><summary><b>How strokes work: Footwork + Shot</b></summary>${ctl.modelHTML()}</details>
    <div class="seg">${TIERS.map(t => `<button class="btn ${t === tier ? 'on' : ''}" data-tier="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>
    ${LESSONS.map((L, i) => `<button class="ls" data-i="${i}" ${unlocked(prog, i) ? '' : 'disabled'}><span class="nm">${i + 1}. ${esc(L.name)} <span class="muted">${L.cell === 'leave' ? 'Leave' : esc(plainFootwork(L))}</span></span><span class="st">${stars(starsOf(prog, L.id, tier))}</span></button>`).join('')}
    <button class="ls" data-exam="1" ${LESSONS.every(L => starsOf(prog, L.id, 'beginner') >= 3) ? '' : 'disabled'}><span class="nm">Exam: a mixed over</span><span class="st">${prog.exam && prog.exam[tier] ? stars(3) : ''}</span></button>
    <div style="margin-top:6px"><button class="btn" data-act="close">Back to Nets</button></div></div>`;
    }
    // Learn card for lesson i
    function showLearn(i) {
      const L = LESSONS[i], card = SHOT_CARDS.find(c => c.id === L.card) || {}, balls = LESSON_BALLS[L.id];
      cur = { i, stage: 'learn', n: 0, res: [] };
      el.innerHTML = `<div class="card learn"><h3>${i + 1}. ${esc(L.name)} · Learn</h3>
    <p><b>Ball:</b> ${esc(balls.map(b => b.label).join('; '))}</p><p>${L.cell === 'leave' ? ctl.shotHTML({ shot: 'leave' }) : `<b>Footwork:</b> ${ctl.footworkHTML(L)}`}</p>${L.cell === 'leave' ? '' : `<p><b>Shot:</b> drag ${esc(L.dragShort || '')}${L.loft ? ', ' + ctl.dual('flick up at the end', 'flick up at the end or hold <kbd>Shift</kbd>') : ''}. Length = power, let go = timing.</p>`}<p><b>Timing:</b> ${esc(card.when || '')}</p><p class="muted">${esc(card.tip || '')}</p>
    <canvas width="300" height="200"></canvas><div class="muted" style="text-align:center">Ghost demo: ball in yellow, your drag in orange.</div>
    <button class="btn pri" data-act="practise">Practise (${RULES.practiseBalls} balls)</button><button class="btn" data-act="master">Go for mastery</button><button class="btn" data-act="menu">Lessons</button></div>`;
      award(prog, L.id, prog.tier, 1); saveProgress(prog);
      runDemo(el.querySelector('canvas'), L, balls[0]);
    }
    // ghost demo loop (1.8 s): the ball comes down the pitch, the drag grows to the let-go point, paws show the footwork
    function runDemo(cv, L, ball) {
      const g = cv.getContext('2d'), period = 1800, t0 = performance.now();
      const frame = now => {
        const p = ((now - t0) % period) / period;
        g.clearRect(0, 0, 300, 200); g.fillStyle = '#2f7d3b'; g.fillRect(0, 0, 300, 200); g.fillStyle = '#d8c08a'; g.fillRect(120, 0, 60, 200); g.fillStyle = '#fff'; g.fillRect(140, 168, 20, 3);
        const bx = 150 + ball.line * 60, by = 10 + p * 160, bounceY = 170 - ball.len * 13;
        g.fillStyle = '#ffd34d'; if (p < 0.92) { g.beginPath(); g.arc(bx, by, 4, 0, 6.283); g.fill(); }
        g.strokeStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(bx, bounceY, 6, 0, 6.283); g.stroke();
        g.fillStyle = '#FF5408'; g.beginPath(); g.arc(150, 172, 7, 0, 6.283); g.fill();
        if (L.demo.leave) { if (p > 0.4) { g.fillStyle = '#F2EBE8'; g.font = '600 13px system-ui'; g.fillText('LEAVE', 200, 150); } }
        else {
          const start = 0.92 - (L.demo.ms / period) * 1.6, k = Math.max(0, Math.min(1, (p - start) / (0.92 - start))), a = (L.demo.aim * Math.PI) / 180, len = L.demo.px * 0.6 * k;
          g.strokeStyle = '#FF5408'; g.lineWidth = 3; g.beginPath(); g.moveTo(150, 172); g.lineTo(150 + Math.sin(a) * len, 172 - Math.cos(a) * len * (Math.abs(L.demo.aim) > 90 ? -1 : 1)); g.stroke();
          g.fillStyle = '#F2EBE8'; g.font = '600 12px system-ui'; g.fillText(plainFootwork(L), 8, 190);
          drawDemoPaws(g, L, p);
          if (k >= 1) g.fillText('let go', 200, 190);
        }
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    }
    function drawDemoPaws(g, L, p) {
      const k = Math.max(0, Math.min(1, (p - 0.25) / 0.3)), hips = (L.hips === 'open' ? -1 : L.hips === 'closed' ? 1 : 0) * (L.move === 'hold' ? 1 : 0.45) * k, weight = (L.foot === 'front' ? 1 : L.foot === 'back' ? -1 : 0) * k;
      if (root.__drawPaws) root.__drawPaws(g, 262, 150, 22, weight, hips, hips); // main.js draws the paw prints
    }
    // progress bar: short lesson name + count, last-ball dot, Lessons and pause buttons
    const shortName = s => String(s || '').replace('Forward defence', 'Fwd def').replace('Back-foot defence', 'Back def').replace('Back-foot punch', 'Punch').replace('Leg glance', 'Glance').replace(/ drive$/, '').slice(0, 10);
    function progressText() {
      const L = LESSONS[cur.i] || {}, m = mastery(cur.res);
      return cur.stage === 'exam' ? `Exam ${cur.res.filter(x => x.pass).length}/5` : cur.stage === 'master' ? `${shortName(L.name)} ${m.n}/${RULES.need}` : `${shortName(L.name)} ${Math.min(cur.n, RULES.practiseBalls)}/${RULES.practiseBalls}`;
    }
    function barHTML() {
      const last = cur.res.slice(-RULES.of), label = cur.stage === 'exam' ? 'Exam: mixed over' : esc((LESSONS[cur.i] || {}).name + ' · ' + (cur.stage === 'master' ? 'Master' : 'Practise'));
      const pauseLabel = paused ? 'Resume auto-bowl' : 'Pause auto-bowl';
      return `<div class="card bar" aria-label="${label}"><b class="pg">${esc(progressText())}</b>${last.length ? `<i class="lr ${last[last.length - 1].pass ? 'p' : 'f'}" title="last ball"></i>` : ''}<button class="btn ib" data-act="menu" aria-label="Lessons" title="Lessons">☰</button><button class="btn ib" data-act="pause" aria-label="${pauseLabel}" title="${pauseLabel}">${paused ? PLAY : PAUSE}</button></div><div class="card fb"></div>`;
    }
    function startStage(stage) {
      cancelAnimationFrame(raf); cur.stage = stage; cur.n = 0; cur.res = [];
      if (stage === 'exam') cur.order = LESSONS.map((L, i) => i).sort(() => Math.random() - 0.5).slice(0, 6); // six random lessons
      el.innerHTML = barHTML();
      if (root.__newBall) root.__newBall();
    }
    const lessonNow = () => (cur.stage === 'exam' ? LESSONS[cur.order[cur.n % 6]] : LESSONS[cur.i]);
    // nets prepare hook: the machine bowls the lesson ball at the tier's assist
    function prepare(C, ballNo, bowlerId) {
      if (!cur || cur.stage === 'learn') { C.netsPick = { bowler: 'machine', bounceY: C.stumpsY - 3.5, line: 0.3, speed: 30 }; return 'machine'; }
      const L = lessonNow();
      cur.spec = ballSpec(L.id, cur.stage === 'practise' ? 'practise' : 'master', cur.n, (cur.seed = cur.seed || Date.now() & 65535));
      C.netsPick = pickFromSpec(C, cur.spec); C.assistLevel = C.assist.tier[prog.tier];
      const G = opts.getG && opts.getG(); if (G && C.tiers[prog.tier]) G.tier = prog.tier;
      return 'machine';
    }
    // auto-bowl the next ball 2.6 s after the last, unless paused or the stage is over
    let autoTimer = 0, paused = false;
    function scheduleNext() {
      clearTimeout(autoTimer);
      if (paused || !cur || cur.stage === 'learn' || cur.stage === 'done' || (cur.stage === 'practise' && cur.n >= RULES.practiseBalls)) return;
      autoTimer = setTimeout(() => { if (!paused && root.__newBall) root.__newBall(); }, 2600);
    }
    // nets afterBall hook: grade, update the bar and the (hidden) feedback card, award stars, fill the per-ball card
    function afterBall(S) {
      if (!cur || cur.stage === 'learn') return;
      const L = lessonNow(), res = grade(S, L, root.ShotInput, cur.spec);
      cur.res.push(res); cur.n++;
      const fb = el.querySelector('.fb'), row = (k, v, ok) => `<span>${k}</span><span class="${ok == null ? '' : ok ? 'ok' : 'no'}">${esc(v)}</span>`, ms = res.timingMs;
      el.querySelector('.bar').outerHTML = barHTML().split('<div class="card fb">')[0];
      fb.style.display = 'block';
      const timingText = ms == null ? '-' : Math.abs(ms) <= RULES.timingOkMs ? `on time (${ms > 0 ? '+' : ''}${ms} ms)` : `${Math.abs(ms)} ms ${ms > 0 ? 'late' : 'early'}`;
      const contactText = res.contact === 'SWEET' ? 'Middled' : res.contact === 'NONE' || res.contact === 'MISS' ? 'Missed' : res.contact.toLowerCase();
      fb.innerHTML = `<h3 class="${res.pass ? 'ok' : 'no'}">${res.pass ? 'Correct' : 'Not yet'}</h3><div class="grid">
      ${row('Shot', res.detected + (res.detected === L.name ? '' : ' (wanted ' + L.name + ')'), res.shotOk)}
      ${L.cell === 'leave' ? row('Result', res.out ? res.how : S.hit ? 'Played at it' : 'Left alone', res.pass) : row('Timing', timingText, ms != null && Math.abs(ms) <= RULES.timingOkMs)}
      ${L.cell === 'leave' ? '' : row('Contact', contactText, res.middled)}
      ${L.cell === 'leave' || res.faceDeg == null ? '' : row('Face', `${Math.abs(res.faceDeg)}° ${res.faceDeg >= 0 ? 'off side' : 'leg side'}${res.dir != null ? ', went ' + Math.round(Math.abs(res.dir)) + '° ' + (res.dir >= 0 ? 'off' : 'leg') : ''}`, res.dirOk)}
      ${L.foot ? row('Footwork', res.footwork ? `${res.footwork.foot === 'front' ? 'Front' : 'Back'} foot + ${res.footwork.hips === 'neutral' ? 'square on' : res.footwork.hips}${res.footwork.far ? ' (far)' : ''}` : '-', res.footOk) : ''}</div><div style="margin-top:4px">${esc(res.tip)}</div>`;
      if (cur.stage === 'practise' && cur.n >= RULES.practiseBalls) {
        award(prog, L.id, prog.tier, 2); saveProgress(prog);
        fb.innerHTML += '<div><button class="btn pri" data-act="master">Go for mastery</button><button class="btn" data-act="practise">Practise again</button></div>';
      }
      if (cur.stage === 'master' && mastery(cur.res).mastered) {
        award(prog, L.id, prog.tier, 3); saveProgress(prog);
        fb.innerHTML += `<div class="g" style="font-weight:700;margin-top:4px">★ Mastered at ${prog.tier}</div><button class="btn pri" data-act="next">Next shot</button><button class="btn" data-act="menu">Lessons</button>`;
        cur.stage = 'done';
      }
      if (cur.stage === 'exam' && cur.n >= 6) {
        const passed = cur.res.filter(x => x.pass).length;
        if (passed >= 5) { prog.exam = prog.exam || {}; prog.exam[prog.tier] = 1; saveProgress(prog); }
        fb.innerHTML += `<div style="margin-top:4px">${passed} of 6. ${passed >= 5 ? 'Exam passed.' : 'Need 5.'}</div><button class="btn" data-act="menu">Lessons</button>`;
        cur.stage = 'done';
      }
      // the per-ball card shows the verdict and copies the feedback card's buttons
      if (root.__ssCard) {
        const acts = [...fb.querySelectorAll('button[data-act]')].map(b => ({ label: b.textContent.replace('Go for mastery', 'Mastery').replace('Practise again', 'Again'), act: b.dataset.act, pri: b.classList.contains('pri') }));
        const examScore = cur.stage === 'done' && cur.order ? cur.res.filter(x => x.pass).length : null;
        const banner = fb.querySelector('.g') ? '★ Mastered at ' + prog.tier : examScore != null ? `${examScore} of 6: ${examScore >= 5 ? 'exam passed' : 'need 5'}` : null;
        root.__ssCard.fromBall(S, null, { pass: res.pass, tip: banner ? ['arrow', banner] : cardTip(S, L, res), shot: res.detected, acts, onAct: a => act(a) });
      }
      scheduleNext();
    }
    // one short tip for the per-ball card [icon, text], or null when the ball passed
    function cardTip(S, L, res) {
      const ms = res.timingMs, sw = S.bat.swing, D = S.debug || {};
      if (res.pass) return null;
      if (res.out) return /LBW/.test(res.how || '') ? ['bat', 'Bat first, not pad'] : /BOWLED/.test(res.how || '') ? ['stumps', 'Bring the bat down earlier'] : ['bat', 'Keep it down, watch the ball'];
      if (L.cell === 'leave') return S.hit ? ['bat', 'Commit to the leave earlier'] : S.bat.leave ? null : ['bat', 'Use the leave gesture'];
      if (!sw) return ['clock', 'Drag as the ball is released'];
      if (!res.footOk) return ['paw', 'Footwork: ' + ctl.footworkText(L)];
      if (!res.shotOk) return ['arrow', L.dragShort ? 'Drag ' + L.dragShort : 'That was a ' + res.detected];
      if (!S.hit) return ['clock', ms != null && ms < 0 ? 'Early: wait for it' : 'Late: start the drag sooner'];
      if (ms != null && Math.abs(ms) > RULES.timingOkMs) return ['clock', ms > 0 ? 'Late: let go a fraction sooner' : 'Early: let it come to you'];
      if (!res.middled) return ['bat', 'Head over the line, steady drag'];
      if (res.dirOk) return null;
      if (L.block) return ['bat', 'Soft hands: shorter drag'];
      if (L.lofted && (D.launchDeg || 0) < 10) return ['arrow', 'Loft it: flick up at the end'];
      return ['arrow', L.dragShort ? 'Drag ' + L.dragShort : 'Aim the drag'];
    }
    function act(a) {
      clearTimeout(autoTimer);
      if (a === 'menu') showMenu();
      else if (a === 'close') close();
      else if (a === 'practise' || a === 'master') startStage(a);
      else if (a === 'next') { const i = cur ? cur.i + 1 : 0; if (i < LESSONS.length) showLearn(i); else showMenu(); }
    }
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      e.stopPropagation();
      if (b.dataset.tier) { prog.tier = b.dataset.tier; saveProgress(prog); showMenu(); return; }
      if (b.dataset.i != null) { showLearn(+b.dataset.i); return; }
      if (b.dataset.exam) { cur = { i: 0, stage: 'exam', n: 0, res: [] }; startStage('exam'); return; }
      if (b.dataset.act === 'pause') {
        paused = !paused; b.textContent = paused ? PLAY : PAUSE; b.setAttribute('aria-label', paused ? 'Resume auto-bowl' : 'Pause auto-bowl'); b.title = b.getAttribute('aria-label');
        if (paused) clearTimeout(autoTimer); else if (root.__G && root.__G.S.phase === 'done' && root.__newBall) root.__newBall();
        return;
      }
      act(b.dataset.act);
    });
    // taps on a card never reach the game canvas
    ['pointerdown', 'mousedown', 'touchstart', 'contextmenu'].forEach(t => el.addEventListener(t, e => { if (e.target.closest('.card')) e.stopPropagation(); }));
    function open() { el.style.display = ''; if (opts.onOpen) opts.onOpen(); showMenu(); }
    function close() {
      cancelAnimationFrame(raf); clearTimeout(autoTimer); autoTimer = 0; paused = false; cur = null; el.innerHTML = ''; el.style.display = 'none';
      const C = root.__getC && root.__getC(); if (C) { delete C.netsPick; delete C.assistLevel; }
      if (opts.onClose) opts.onClose();
    }
    const api = { open, close, reset: close, prepare, afterBall,
      active: () => el.style.display !== 'none',
      blocking: () => el.style.display !== 'none' && (!cur || cur.stage === 'learn'), // the lesson menu and Learn card are modal
      progress: prog, _learn: showLearn, _stage: startStage, _cur: () => cur };
    return (root.__tutorial = api);
  }

  root.createTutorialUI = createTutorialUI;
  root.SixesTutorial = { LESSONS, LESSON_BALLS, RULES, CELL_NAMES, grade, mastery, ballSpec, loadProgress, starsOf, unlocked }; // for tests
  // one tutorial per page, created at load; while it is open the nets panel and tally hide
  addEventListener('load', () => {
    if (root.__tutorial) return;
    const netsCards = () => document.querySelectorAll('#ss-nets .ctl, #ss-nets .tally');
    createTutorialUI({ getG: () => root.__G,
      onOpen: () => { for (const n of netsCards()) n.style.display = 'none'; },
      onClose: () => { for (const n of netsCards()) n.style.display = ''; } });
  });
})(window);
