// Scout Smash greybox: renderer, input and match flow. The sim (sim.js) owns all rules and physics.
(function () {
  const C = window.SMASH_CFG, Ph = window.SmashPhysics, Sim = window.SmashSim, Sc = window.SmashScore, Stats = window.SmashStats, Cam = window.SmashCam;
  const cv = document.getElementById('cv'), ctx = cv.getContext('2d');
  // the drawing area: the canvas's own box (CSS 100% of its containing block), not innerWidth/innerHeight: in an iOS home-screen app the
  // layout viewport is short by the status bar while the canvas spans the screen, and in Safari 100vh is taller than the view while the toolbar shows
  const vw = () => cv.clientWidth || innerWidth, vh = () => cv.clientHeight || innerHeight;
  const url = new URLSearchParams(location.search), $ = id => document.getElementById(id);
  const K = C.court, HZ = C.hz;
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };

  const G = {
    sel: { opp: store('sm_opp') || C.defaultOpponent, surface: store('sm_surface') || C.defaultSurface, racquet: store('sm_racquet') || C.defaultRacquet,
      format: store('sm_format') || C.defaultFormat, guides: store('sm_guides') || '', drill: store('sm_drill') || '', strings: store('sm_strings') || C.defaultStrings, tension: store('sm_tension') || String(C.defaultTension) },
    match: null, S: null, pointNo: 0, acc: 0, last: 0, slow: false, debug: url.has('debug'), paused: true, cam: +(store('sm_cam') || 0),
    keys: { w: 0, a: 0, s: 0, d: 0, left: 0, right: 0 }, charge: null, drag: null, shift: false, trail: [], path: null, pathKey: null,
    queue: [], demo: url.has('demo'), botRand: Sim.rng(7), scored: false, nextAt: 0, stats: null, marks: [],
    ends: 0, orbit: 0, endsAnim: null, pendingEnds: false, lastFx: 0, rally: 0,
    steps: window.SmashSteps ? window.SmashSteps.create() : null,
    audio: window.SmashAudio ? window.SmashAudio.create({ opponents: Object.keys(C.opponents).filter(k => !C.opponents[k].machine && C.opponents[k].calls !== false) }) : null, // calls false: no recorded umpire calls yet
    vis: { H: null, O: null, parts: [], marks: [], net: null, squash: null, shake: 0, mood: {} }
  };
  // access settings: reduce motion, larger text, high contrast. They live in the core (MMStudios.access, shared with Sixes and the hub)
  // and follow the device until the player picks one; a11y.js keeps the Smash HUD colours and the live-region words
  const A11Y = window.SmashA11y, HC = A11Y.HUD, ACC = window.MMStudios.access;
  const readAccess = () => { G.a11y = ACC.init(); };
  readAccess();
  if (window.matchMedia) for (const q of ['(prefers-reduced-motion: reduce)', '(prefers-contrast: more)']) { const m = matchMedia(q); if (m.addEventListener) m.addEventListener('change', () => { readAccess(); if (curScreen() === 'you') fillYou(); }); }
  const newVis = () => ({ ph: 0, ears: [{ a: 0, v: 0 }, { a: 0, v: 0 }], hopT: -1e9, pv: [0, 0], trail: [] });
  G.vis.H = newVis(); G.vis.O = newVis();
  // static crowd for the stands (presentation only, so Math.random is fine)
  const crowdDots = []; for (let i = 0; i < 520; i++) crowdDots.push({ side: i % 2 ? 1 : -1, y: -16 + Math.random() * 32, u: Math.random(), col: ['#c9b8a6', '#8f7f73', '#d9634a', '#e6d9c6', '#5a6f8f', '#b88b5a', '#f2ebe8', '#7a9a6a'][i % 8], ph: Math.random() * 6 });
  const endDots = []; for (let i = 0; i < 260; i++) endDots.push({ end: i % 2 ? 1 : -1, x: -15 + Math.random() * 30, u: Math.random(), col: ['#c9b8a6', '#d9634a', '#e6d9c6', '#5a6f8f', '#f2ebe8'][i % 5], ph: Math.random() * 6 });
  G.cur = { opp: G.sel.opp, surface: G.sel.surface, format: G.sel.format, mode: 'match', daily: null };
  const oppName = () => (G.practice ? C.opponents.machine.name : C.opponents[G.cur.opp].name);
  const castLine = o => (o && o.cast && o.cast.line) || ''; // the opponent's menu line (config.js cast, smash/CAST.md)
  // MM Studios core (core/CORE.md): the daily rules, device and server storage, boards and the shared screens.
  // On a static build with no API every rule runs on the device, and the boards say they are not in the build yet.
  const MM = window.MMStudios, MMG = window.MMStudiosGames, UI = window.MMStudiosUI, today = () => MM.dateKey(), CLIENT = 'smash-0.3';
  const conn = MM.connect({ base: C.api }), mstore = MM.serverStore({ game: 'smash', conn });
  // a friend, club, league or challenge link opened this page (CLUBS.md, SOCIAL.md): a challenge's sheet starts the daily that answers it
  UI.acceptLinks(conn, { onChange: () => { if ($('youMount') && G.youTab === 'settings') refill(fillYou); if (!G.match || G.attract) refreshTitle(); },
    onChallenge: () => startDaily(), onBoard: () => { toTitle(); showScreen('board'); } });
  const ranked = () => G.cur.mode === 'daily' && !!G.cur.daily && !G.cur.daily.practice; // no slow motion, demo bots or debug panel
  // play events, error reports and feedback (core/TELEMETRY.md); nothing goes to analytics without a PostHog key, and nothing reaches the sim
  const TM = window.MMStudiosTelemetry || null;
  if (TM) TM.init({ game: 'smash', conn, version: CLIENT, store: mstore, screen: () => curScreen() || 'play', settings: { sm_guides: ['helper', ''], sm_cam: ['camera', '0'], sm_r3: ['3d', '1'] } });
  const tmStart = () => { if (!TM || (G.guided && TM.playing() === 'guided')) return; // the guided match restarts each step: one play
    const pts = w => (G.match ? G.match.log.filter(x => x === w).length : 0);
    TM.playStart(G.drillId ? 'drill' : G.cur.tour ? 'tour' : G.cur.mode, { ranked: ranked(), opp: G.practice ? 'machine' : G.cur.opp, surface: G.cur.surface, format: G.cur.format, drill: G.drillId || undefined, tour: G.cur.tour || undefined,
      replay: G.cur.daily ? !!G.cur.daily.practice : undefined, helper: G.sel.guides || 'auto', progress: () => (G.drillId ? { balls: G.drill.n, good: G.drill.ok } : G.match ? { points_won: pts(0), points_lost: pts(1) } : {}) }); };
  // progression (PROGRESSION.md, progress.js): the Jumbo Ears Tour, achievements and Scout's locker, in the core progress store
  // (mms.progress.smash). Looks only: nothing here reaches the sim, and it never calls the daily store.
  const PR = window.SmashProgress, PROG = PR.open(window.MMStudiosProgress, { opponents: Object.keys(C.opponents) });
  G.scoutKit = PR.scoutKit(PROG);
  // personal bests (core/mm-studios-bests.js, DEPTH.md section 8): one per challenge, keyed to a fingerprint of what makes it
  const BESTS = window.MMStudiosBests ? window.MMStudiosBests.create({ game: 'smash' }) : null;
  const drillSpec = id => ({ drill: C.drills[id], balls: C.drillBalls, machine: C.opponents.machine, check: Sim.drillCheck, helper: G.sel.guides || 'auto' });
  const matchSpec = (rec, M) => ({ opp: C.opponents[G.cur.opp], courtId: G.cur.surface, surface: C.surfaces[G.cur.surface], format: M.fmt, start: G.cur.start || null, helper: rec.kit.guides }); // the court id too: the sim reads each opponent's comfort by it
  G.touch = false;
  G.r3 = store('sm_r3') !== '0' && !url.has('2d'); // 3D world when the renderer is ready; the 2D greybox otherwise
  const TP = window.SmashTouch.create(k => { Object.assign(G.keys, k); sendKeys(); }, dir => push({ type: 'dive', dir }));
  // the guided first match (tutorial.js, ONBOARDING.md): its own practice mode, so it never reaches the daily store
  const TUT = window.SmashTutorial.create({ C, Sim, Sc, touch: () => G.touch, // progress saves in the core storage, key mms.guide.smash
    restart: o => startMatch({ mode: 'guided', opp: o.opp === 'machine' ? 'dusty' : o.opp, surface: 'hard', format: 'shortset', practice: o.practice, scored: o.scored }),
    showDone: () => showTutDone(), setSlow: on => { G.slow = on; }, proj: (x, y, z) => proj(x, y, z), padHome: (W, H) => TP.home(W, H), hudRect: () => G.hudRect, match: () => G.match });
  // the drill coach (coach.js): the ghost of each drill's swipe before it starts and on Show me (H), and after every ball the swipe,
  // the timing and the bounce against the target, with one thing to change. Practice drills only: it reads the sim and holds the
  // first feed while the ghost plays, and never touches a match or the daily
  const COACH = window.SmashCoach.create(), coachBtn = window.SmashCoach.button(() => coachShow());
  const swipeSc = () => Math.min(vw(), vh()) / 700;
  function coachShow() { if (!G.drillId || G.drillDone || !menuHidden()) return; if (COACH.holding()) { COACH.dismiss(); return; } COACH.show(performance.now()); announce('Show me. ' + coachWords()); }
  const coachWords = () => { const g = window.SmashCoach.GEST[G.drillId]; return g ? (G.touch ? g.touch : g.keyText) : ''; };
  if (window.matchMedia && matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) { G.touch = true; TP.enabled = true; document.body.classList.add('touch'); } // a phone starts in touch mode

  // ---------- menu ----------
  // Matchday (core/MENUS-REDESIGN.md, Nelson 2026-10-23): the daily is a lower third over the court, one tab bar (Today, Practice,
  // Boards, You), the tab pages are sheets over the venue, and How to play and the results are full screens. Rows are a label and a
  // value; a choice opens a picker sheet. The parts are the core's (mm-studios-ui.js); the sm- parts in index.html are Smash's own.
  const esc = UI.esc, DOT = ' · ', plural = (n, w) => `${n} ${n === 1 ? w : w + 's'}`;
  const SVG = p => `<svg class="mms-icon" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const ICON = { minus: '<path d="M6 12h12"/>', plus: '<path d="M12 6v12M6 12h12"/>',
    soundOn: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>', soundOff: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>' };
  // a segmented choice (the helper, Touch or Keys): it looks like the core tabs but it is a radio group, since no panel changes
  const seg = (attr, items, cur, label, cls) => `<div class="mms-tabs${cls ? ' ' + cls : ''}" role="radiogroup" aria-label="${esc(label)}">${items.map(([v, t]) => `<button class="mms-tab" role="radio" aria-checked="${v === cur}" data-${attr}="${v}">${esc(t)}</button>`).join('')}</div>`;
  // keyboard: one tab stop for each radio group and tab list, arrow keys move and pick (the ARIA pattern), Home and End jump
  function rove(root) {
    root.querySelectorAll('[role=radiogroup], [role=tablist]').forEach(g => { const items = [...g.querySelectorAll('[role=radio], [role=tab]')]; if (!items.length) return;
      const on = items.find(b => b.getAttribute('aria-checked') === 'true' || b.getAttribute('aria-selected') === 'true') || items[0];
      items.forEach(b => b.tabIndex = b === on ? 0 : -1); });
  }
  function roveKey(e) {
    const b = e.target.closest && e.target.closest('[role=radio], [role=tab]'), g = b && b.closest('[role=radiogroup], [role=tablist]'); if (!g) return;
    const items = [...g.querySelectorAll('[role=radio], [role=tab]')].filter(x => !x.disabled), i = items.indexOf(b), n = items.length;
    const j = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.key]; if (j == null) return;
    e.preventDefault(); const t = items[(j + n) % n]; t.focus(); t.click();
  }
  // a re-render keeps the keyboard focus on the same control (the screens redraw after each pick)
  const focusKey = () => { const a = document.activeElement, d = a && a.closest && $('menu').contains(a) && [...a.attributes].find(x => x.name.startsWith('data-')); return d ? `[${d.name}="${CSS.escape(d.value)}"]` : null; };
  function refill(fn) { const k = focusKey(); fn(); rove($('menu')); const t = k && $('menu').querySelector('.screen.on ' + k); if (t) t.focus({ preventScroll: true }); }
  const stars = (n, big) => `<span class="mms-stars${big ? ' mms-stars--big' : ''}" role="img" aria-label="${n} of 3 stars">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
  function drillBest() { try { return JSON.parse(store('sm_drill_best') || '{}'); } catch (e) { return {}; } }
  const starsFor = n => C.drillStars.filter(t => n >= t).length;
  const drillKeys = Object.keys(C.drills);
  const TIERS = ['practice', 'beginner', 'intermediate', 'advanced', 'elite'];
  const surfName = k => `${C.surfaces[k].label}, ${C.surfaces[k].city}`;
  // the court's conditions in one line, the last of the Daily card's facts (config.js surfaces blurb; the court picker shows the same line)
  const courtLine = o => { const facts = o.facts; return Object.assign(o, { facts: T => facts(T).concat(C.surfaces[T.surface].blurb ? [{ icon: 'court', text: C.surfaces[T.surface].blurb }] : []) }); };
  const fmtName = k => C.formats[k].label.replace(/ \(.*\)$/, '');
  const helperKey = () => G.sel.guides || C.tiers[C.opponents[G.sel.opp].tier].guides;
  // the helper levels: what each one does, and which board a daily played at it goes on
  const DAILY_HELPER = 'intermediate'; // the daily's helper until the player picks one: Hints, with the timing ring (Nelson 2026-10-22)
  // a brand-new player's daily: Coach until the guided match is done (Nelson 2026-10-30, DIFFICULTY.md: a first go at Hints against an Elite
  // opponent was a whitewash). A helper the player picked always wins. The record keeps helper 'Coach' (the board shows the helper used)
  // and firstDaily, which the daily card and the result show as "Coach, first daily"
  const firstDaily = () => !G.sel.guides && TUT.status() !== 'done';
  const dailyHelper = () => G.sel.guides || (firstDaily() ? 'beginner' : DAILY_HELPER);
  // the assist levels (docs/systems-design.md 1.1): the keys stay (the stored guides ids); the screens show Beginner, Amateur, Pro, Elite
  const HELPERS = [['', 'Match the opponent', 'Follows the opponent. The daily uses Amateur, or Beginner until you finish the guided match.', ''],
    ['beginner', 'Beginner', 'The game helps you play. Big timing windows; calls the pattern.', ''],
    ['intermediate', 'Amateur', 'The game shows you and helps a little. Names the ball; wide timing windows.', ''],
    ['advanced', 'Pro', 'The game shows you; you play it. Reviews your shot; near-real windows.', 'Pro and Elite board'],
    ['elite', 'Elite', 'No help. Real timing.', 'Pro and Elite board']];
  const helperName = k => (HELPERS.find(h => h[0] === k) || HELPERS[0])[1];
  const CAM_NOTE = ['High behind the baseline.', 'Behind Scout. It moves with you.', 'Low behind the baseline.', 'From the side.', 'Straight down.'];
  const fmtNote = f => f.tiebreakOnly ? `First to ${f.tbTo} by 2.` : f.bestOf > 1 ? `Best of ${f.bestOf} sets of ${f.games} games.` : `First to ${f.games} games by 2.`;
  if (!C.opponents[G.sel.opp] || C.opponents[G.sel.opp].machine) G.sel.opp = C.defaultOpponent; // the ball machine lives on Practice now
  // the draw-sheet seed: the opponents ranked by tier, best first; a beginner comes through qualifying (Q)
  const DRAW = Object.entries(C.opponents).filter(([, o]) => !o.machine).sort((a, b) => TIERS.indexOf(b[1].tier) - TIERS.indexOf(a[1].tier));
  const seedOf = k => { const o = C.opponents[k]; if (!o || o.machine) return ''; return o.tier === 'beginner' ? 'Q' : `(${DRAW.findIndex(([id]) => id === k) + 1})`; };
  // the drill tiles: a side view of the court (the ground, the net, the ball's path and its bounce)
  const DRILL_ART = { rally: ['Rally', 'M6 20 Q32 2 54 26', 54], high: ['High ball', 'M6 20 Q30 -12 50 26', 50], short: ['Short ball', 'M6 20 Q22 4 40 26', 40], low: ['Low slice', 'M6 22 Q32 12 56 26', 56],
    wide: ['Wide ball', 'M6 20 Q34 6 60 26', 60], net: ['At the net', 'M6 20 Q18 8 29 18', 0], drop: ['Drop shot', 'M6 20 Q24 6 37 26', 37], serve: ['Serve', 'M10 24 L10 3 Q36 2 46 26', 46], kick: ['Second serve', 'M10 24 L10 3 Q30 0 44 26 Q50 10 58 6', 44] };
  const drillArt = k => { const a = DRILL_ART[k] || [C.drills[k].label, 'M6 20 Q32 2 54 26', 54];
    return `<svg viewBox="0 0 64 30" aria-hidden="true"><path class="mms-draw mms-draw--dim" d="M2 26H62"/><path class="mms-draw mms-draw--mid" d="M32 26V17"/><path class="mms-draw mms-draw--dash" d="${a[1]}"/>${a[2] ? `<circle class="mms-draw--fill" cx="${a[2]}" cy="26" r="2.2"/>` : '<path class="mms-draw mms-draw--mid" d="M27 10v8"/>'}</svg>`; };
  const drillName = k => (DRILL_ART[k] ? DRILL_ART[k][0] : C.drills[k].label);

  // navigation: the tab pages, and Back to the title or to the pause sheet when the screen opened from it
  G.ret = null; G.youTab = 'settings';
  const TABS = [{ id: 'title', label: 'Today', icon: 'today' }, { id: 'practice', label: 'Practice', icon: 'practice' }, { id: 'board', label: 'Boards', icon: 'boards' }, { id: 'you', label: 'You', icon: 'you' }];
  let TB = null;
  const curScreen = () => { const s = document.querySelector('#menu .screen.on'); return s ? s.id.replace(/^s-/, '') : ''; };
  function goBack() { const r = G.ret; G.ret = null; if (r === 'pause') pauseMenu(); else showScreen(r || 'title'); }
  function buildMenu() {
    TB = UI.tabbar({ items: TABS, current: 'title', onPick: id => { G.ret = null; showScreen(id); } }); $('menu').append(TB.el);
    $('menu').addEventListener('click', e => { const b = e.target.closest('[data-back]'); if (b && $('menu').contains(b)) goBack(); });
    $('bMenu').onclick = () => pauseMenu();
    $('bCam').onclick = () => { G.cam = (G.cam + 1) % CAMS.length; store('sm_cam', String(G.cam)); toast('Camera: ' + CAMS[G.cam].name); };
    $('bSound').onclick = () => { if (!G.audio) return; G.audio.unlock(); setSound(!G.audio.enabled()); toast(G.audio.enabled() ? 'Sound on' : 'Sound off'); };
    $('menu').addEventListener('keydown', roveKey);
    soundIcon();
  }
  function setSound(on) { if (!G.audio) return; G.audio.setEnabled(on); soundIcon(); } // the shared audio settings keep it (core/audio)
  function soundIcon() { const on = !G.audio || G.audio.enabled(); $('bSound').innerHTML = SVG(on ? ICON.soundOn : ICON.soundOff); $('bSound').setAttribute('aria-pressed', String(on)); } // a toggle: the label stays "Sound", the pressed state says on or off
  // the screen-reader live region (index.html #sr): the score after each point, the calls, the drill balls
  let srT = 0;
  function announce(t) { const el = $('sr'); if (!el || !t) return; clearTimeout(srT); el.textContent = ''; srT = setTimeout(() => { el.textContent = t; }, 60); }
  function showScreen(name) {
    if (name === 'settings' || name === 'stats') { G.youTab = name; name = 'you'; } // the old names: both live under You
    if (name === 'setup') name = 'practice';
    if (name === 'you' && G.youRet) { G.ret = G.youRet; G.youRet = null; } // back from How to play: You opened from the pause goes back to the pause
    if (G.pauseSheet) { const s = G.pauseSheet; G.pauseSheet = null; s.close('nav'); }
    $('menu').classList.remove('hide'); $('hudb').classList.remove('on'); toastLift(false); TUT.layout(0, 0, 0, false);
    const id = name === 'result' ? 'result' : 's-' + name;
    document.querySelectorAll('#menu .screen').forEach(el => el.classList.toggle('on', el.id === id));
    if (G.audio && !liveMatch()) { G.audio.menu(true); G.audio.quiet(); } // the menu loop plays on the menus, never in a match (a pause keeps the crowd)
    const sc = $(id), look = (sc && sc.dataset.look) || 'full', m = $('menu'), tabbed = TABS.some(t => t.id === name) && !G.ret;
    m.classList.remove('mms-stage--title', 'mms-stage--sheet', 'mms-stage--full'); m.classList.add('mms-stage--' + look); m.classList.toggle('tabbed', tabbed);
    TB.show(tabbed); TB.set(name);
    if (name === 'title') { G.ret = null; refreshTitle(); } else if (name === 'practice') fillPractice(); else if (name === 'you') fillYou();
    else if (name === 'board') fillBoard(); else if (name === 'howto') fillHowto(); else if (name === 'tour') fillTour();
    m.scrollTop = 0; const pg = sc && sc.querySelector('.mms-page'); if (pg) pg.scrollTop = 0; rove(m);
    const h = document.querySelector('#menu .screen.on h1, #menu .screen.on .mms-cta'); if (h && name !== 'title') { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  function openMenu() { G.paused = true; showScreen('title'); }
  // leave a match or a result for the title, with the attract rally running behind it again
  function toTitle() { if (TM) TM.playQuit('menu'); clearTimeout(G.resultT); clearTimeout(G.drillT); TUT.stop(); G.guided = false; startAttract(); openMenu(); }
  // the end of the guided first match: the daily card (the player's own tap starts the daily)
  function showTutDone() {
    G.paused = true; G.guided = false; G.slow = false;
    TUT.fillDone($('tutMount'), { esc, played: !!mstore.record(today()), onDaily: () => startDaily(), onDrills: () => { toTitle(); showScreen('practice'); }, onHome: () => toTitle() });
    showScreen('tutdone');
  }
  const menuHidden = () => $('menu').classList.contains('hide');
  // in a match the core toast sits above the prompt (and above the thumb pad on a touch screen); in the menus it goes back to the bottom
  const toastLift = on => { if (on) document.documentElement.style.setProperty('--mms-toast-bottom', G.touch ? '176px' : '64px'); else document.documentElement.style.removeProperty('--mms-toast-bottom'); };
  const liveMatch = () => !!(G.S && !G.attract && !G.over && !G.drillDone && !G.resultShown);
  function hideMenu() { if (G.audio) G.audio.menu(false); const a = document.activeElement; if (a && a.blur && $('menu').contains(a)) a.blur(); // no focus left on a hidden button, so Space is the toss
    $('menu').classList.add('hide'); $('hudb').classList.add('on'); G.paused = false; toastLift(true); }
  function refreshTitle() {
    const go = name => () => showScreen(name), nt = TUT.titleCard(mstore.history(30).length); // the guided first match, until it is done or the player has 3 dailies
    UI.title($('titleMount'), courtLine({ game: 'smash', store: mstore, conn, logo: { src: 'assets/ui/logo/logo-a-transparent-light.svg', alt: 'Scout Smash' }, cta: 'Play',
      seed: T => seedOf(T.opp),
      facts: T => { const s = C.surfaces[T.surface], R = T.rule; return [{ swatch: s.court, text: surfName(T.surface) }, { icon: 'flag', text: R.id === 'standard' ? R.text : `${R.name}, ${R.text[0].toLowerCase()}${R.text.slice(1)}` }]; }, // the day's rule (core/games.js ruleOf, DEPTH.md)
      onPlay: () => startDaily(), onReplay: () => startDaily(), onBoard: go('board'), onArchive: day => startDaily(day), // the archive: an earlier Daily as practice
      inCard: (slot, { record, live }) => { if (record || live) return; // the helper decides today's board, so it sits in the daily card
        const cur = dailyHelper(), pro = cur === 'advanced' || cur === 'elite', first = firstDaily();
        slot.innerHTML = `<div class="mms-inrow"><span class="mms-kicker">${UI.WORDS.helper}</span>${seg('dh', HELPERS.slice(1).map(([k, t]) => [k, t]), cur, `Assist for the daily${pro ? ': on the Pro and Elite board too' : ''}`, 'mms-tabs--sm')}</div>`
          + (first ? '<p class="mms-hint">Assist is Beginner for your first daily, until your first match is done.</p>' : '');
        slot.querySelectorAll('[data-dh]').forEach(b => b.onclick = () => { G.sel.guides = b.dataset.dh; store('sm_guides', G.sel.guides); G.dhFocus = performance.now(); refill(refreshTitle); }); rove(slot);
        // the core title redraws again when the server answers; keep the keyboard focus on the helper picker through that redraw
        if (performance.now() - (G.dhFocus || -1e9) < 3000 && document.activeElement === document.body) { const t = slot.querySelector('[aria-checked=true]'); if (t) setTimeout(() => t.focus({ preventScroll: true })); } },
      newTo: nt && { title: nt.title ? 'Carry on your first match' : 'Your first match', text: nt.title ? nt.text.replace(/\.$/, '') : '2 min, guided', onClick: nt.onClick } }));
    awards(PROG.check('title', progCtx())); // a daily streak or drill stars can unlock things between visits
  }
  function fillBoard() {
    const m = $('boardPage'); m.querySelector('header') && m.querySelector('header').remove();
    m.prepend(UI.appbar({ title: 'Boards' }));
    UI.board($('boardMount'), { conn, game: 'smash', inviteUrl: C.daily.shareUrl || undefined });
    $('boardReplay').hidden = !mstore.record(today()); $('boardReplay').onclick = () => startDaily();
  }

  // the pause sheet: one orange action, settings and help, and a guarded way out of a ranked daily
  function pauseMenu() {
    if (!G.S || G.attract || G.over || G.resultShown || G.pauseSheet) return;
    G.paused = true; $('menu').classList.add('hide'); $('hudb').classList.remove('on'); TUT.layout(0, 0, 0, false);
    const M = G.match, L = M && Sc.label(M, ['Scout', oppName()]), isRanked = ranked();
    const where = G.guided ? 'First match' : G.drillId ? `${drillName(G.drillId)}${DOT}ball ${Math.min(G.drill.n + 1, C.drillBalls)} of ${C.drillBalls}` : G.practice ? 'Free practice' : G.cur.mode === 'daily' ? (isRanked ? 'Ranked' : 'Practice') : G.cur.tour ? tourStop(G.cur.tour).name : G.cur.event ? G.cur.event.name : fmtName(G.cur.format);
    const score = M ? (M.fmt.tiebreakOnly ? `${M.points[0]}-${M.points[1]}` : [...M.sets.map(s => s.join('-')), `${L.games[0]}-${L.games[1]}`].join(' ')) : '';
    G.pauseSheet = UI.pause({ where: where + (score ? DOT + score : ''), ranked: isRanked, standing: score, // the core pause sheet, the same in Sixes
      onClose: v => { G.pauseSheet = null; if (v !== 'nav' && v !== 'quit') hideMenu(); },
      onSettings: () => { G.ret = 'pause'; showScreen('settings'); }, onHelp: () => { G.ret = 'pause'; showScreen('howto'); },
      onLeave: () => { if (isRanked) mstore.leave(G.cur.daily.key); toTitle(); } }); // the core rule: leaving ends the go, as it stood
  }

  // practice: a match (the opponents as a draw, the court, the format and the kit) and the drills, on one sheet
  function fillPractice() {
    const best = drillBest(), earned = drillKeys.reduce((a, k) => a + (best[k] != null ? starsFor(best[k]) : 0), 0), m = $('practiceMount');
    const R = C.racquets[G.sel.racquet], St = C.strings[G.sel.strings], O = C.opponents[G.sel.opp];
    m.innerHTML = '';
    m.append(UI.appbar({ title: 'Practice', right: `<span class="mms-kicker">${earned} of ${drillKeys.length * 3} stars</span>` }));
    const EV = MMG.event('smash');
    m.insertAdjacentHTML('beforeend', `${UI.rows([{ icon: 'trophy', title: PR.TOUR, value: tourValue(), attrs: 'data-tour' }, EV ? { icon: 'today', title: EV.name, value: eventValue(EV), attrs: 'data-event' } : null])}<p class="mms-sect">Match</p>
      <div class="mms-cards" role="radiogroup" aria-label="Opponent">${DRAW.slice().reverse().map(([k, o]) => `<button class="mms-card" role="radio" aria-checked="${k === G.sel.opp}" data-opp="${k}" aria-label="${esc(o.name)}, ${esc(C.tiers[o.tier].label)}, ${esc(o.style)}"><span class="mms-card__k" aria-hidden="true">${seedOf(k)}</span><b>${esc(o.name)}</b><span>${esc(o.style)}</span>${UI.bars(TIERS.indexOf(o.tier))}</button>`).join('')}</div>${castLine(O) ? `<p class="sm-cast">\u201C${esc(castLine(O))}\u201D</p>` : ''}
      ${UI.rows([{ icon: 'court', title: surfName(G.sel.surface), value: '', attrs: 'data-pick="surface" aria-label="Court: ' + esc(surfName(G.sel.surface)) + '"' },
        { icon: 'flag', title: fmtName(G.sel.format), value: fmtNote(C.formats[G.sel.format]).replace(/\.$/, ''), attrs: 'data-pick="format"' },
        { icon: 'racquet', title: R.name, value: `${St.name.split(' ')[0]} ${G.sel.tension} lb`, attrs: 'data-pick="kit"' }])}
      <button class="mms-cta" data-playmatch>${UI.icon('play')}Play ${esc(O.name.split(' ').pop())}</button>
      <p class="mms-sect">Drills</p>
      ${UI.rows([{ icon: 'nets', title: 'Ball machine', value: 'No score', attrs: 'data-drill="free"' }])}
      <div class="mms-tiles3">${drillKeys.map(k => { const b = best[k], n = b != null ? starsFor(b) : 0;
        return `<button class="mms-dtile" data-drill="${k}" aria-label="${esc(C.drills[k].label)}, ${n} of 3 stars${b != null ? `, best ${b} of ${C.drillBalls}` : ''}">${drillArt(k)}<b>${esc(drillName(k))}</b>${stars(n)}</button>`; }).join('')}</div>`);
    m.querySelectorAll('[data-drill]').forEach(b => b.onclick = () => { store('sm_seen_new', '1'); startMatch({ mode: 'practice', drill: b.dataset.drill === 'free' ? '' : b.dataset.drill }); });
    m.querySelectorAll('[data-opp]').forEach(b => b.onclick = () => { saveSel('opp', b.dataset.opp); refill(fillPractice); });
    m.querySelector('[data-playmatch]').onclick = () => startMatch({ mode: 'match', opp: G.sel.opp, surface: G.sel.surface, format: G.sel.format });
    m.querySelector('[data-pick="surface"]').onclick = () => UI.picker({ title: 'Court', value: G.sel.surface, onPick: v => { saveSel('surface', v); refill(fillPractice); },
      items: Object.entries(C.surfaces).map(([k, s]) => ({ id: k, title: s.label, meta: s.city, desc: s.blurb, html: `<span class="sm-swatch" aria-hidden="true" style="background:${s.court}"></span>` })) });
    m.querySelector('[data-pick="format"]').onclick = () => UI.picker({ title: 'Format', value: G.sel.format, onPick: v => { saveSel('format', v); refill(fillPractice); },
      items: Object.entries(C.formats).filter(([, f]) => !f.dailyOnly).map(([k, f]) => ({ id: k, title: fmtName(k), meta: fmtNote(f) })) }); // tb5 and tb10 are for the daily rules and the events
    m.querySelector('[data-pick="kit"]').onclick = () => kitSheet();
    m.querySelector('[data-tour]').onclick = () => openTour('tour');
    if (EV) m.querySelector('[data-event]').onclick = () => eventSheet(EV);
    rove(m);
  }
  // the kit: the racquet picture and its numbers, the racquet, the strings and the tension. Your kit plays the daily too
  function bar(label, v, max) { return `<span>${label}</span><span class="sm-bar"><i style="width:${Math.round(Math.max(0.04, Math.min(1, v / max)) * 100)}%"></i></span>`; }
  function saveSel(k, v) { G.sel[k] = v; store('sm_' + k, v); }
  function kitSheet() {
    UI.sheet({ title: 'Kit', onClose: () => { if (curScreen() === 'practice') refill(fillPractice); }, body: b => {
      const draw = () => {
        const R = C.racquets[G.sel.racquet], kit = Sim.racquetKit(C, G.sel.racquet, G.sel.strings, +G.sel.tension), k0 = focusKey();
        b.innerHTML = `<section class="mms-plate sm-kit"><div class="sm-hero" id="racHero"></div><div><p class="mms-h3">${esc(R.name)}</p>
            <p class="sm-specs">${R.head} sq in${DOT}${R.mass} g${DOT}${R.balance} mm${DOT}SW ${R.sw}${DOT}${R.mains}x${R.crosses}${DOT}RA ${R.ra}</p>
            <div class="sm-bars">${bar('Sweet zone', kit.sweetR - 0.035, 0.025)}${bar('Power', kit.power - 0.85, 0.3)}${bar('Spin', kit.spin - 0.8, 0.6)}${bar('Control', kit.control - 0.8, 0.45)}${bar('Stability', kit.stability - 0.7, 0.6)}</div></div></section>
          <p class="mms-sect">Racquet</p><div class="mms-list" role="radiogroup" aria-label="Racquet">${Object.entries(C.racquets).map(([k, r]) => `<button class="mms-opt" role="radio" aria-checked="${G.sel.racquet === k}" data-racquet="${k}"><span class="mms-opt__t">${esc(r.name)}</span><span class="mms-opt__m">${r.head} sq in${DOT}${r.mass} g</span><span class="mms-opt__r"><span class="mms-radio"></span></span></button>`).join('')}</div>
          <p class="mms-sect">Strings</p><div class="mms-list"><div class="sm-group" role="radiogroup" aria-label="Strings">${Object.entries(C.strings).map(([k, s]) => `<button class="mms-opt" role="radio" aria-checked="${G.sel.strings === k}" data-strings="${k}"><span class="mms-opt__t">${esc(s.name)}</span><span class="mms-opt__r"><span class="mms-radio"></span></span></button>`).join('')}</div>
            <div class="mms-prow" role="group" aria-label="Tension"><span>Tension</span><div class="sm-stepper"><button class="mms-iconbtn" data-ten="-1" aria-label="Looser">${SVG(ICON.minus)}</button><output>${G.sel.tension} lb</output><button class="mms-iconbtn" data-ten="1" aria-label="Tighter">${SVG(ICON.plus)}</button></div></div></div>`;
        b.querySelectorAll('[data-racquet]').forEach(x => x.onclick = () => { saveSel('racquet', x.dataset.racquet); draw(); });
        b.querySelectorAll('[data-strings]').forEach(x => x.onclick = () => { saveSel('strings', x.dataset.strings); draw(); });
        b.querySelectorAll('[data-ten]').forEach(x => x.onclick = () => { const t = Math.max(C.racquet.tensionMin, Math.min(C.racquet.tensionMax, +G.sel.tension + +x.dataset.ten)); saveSel('tension', String(t)); draw(); announce(`Tension ${t} lb`); });
        b.addEventListener('keydown', roveKey); rove(b);
        const t = k0 && b.querySelector(k0); if (t) t.focus({ preventScroll: true });
        const hero = b.querySelector('#racHero'); if (hero && window.SmashKit) hero.replaceChildren(window.SmashKit.racquetHeroCanvas(G.sel.racquet, 200, 316, G.sel.strings, C.racquets[G.sel.racquet])); // the kit picture (3D renderer loaded)
      };
      draw();
    } });
  }

  // you: stats and settings, one tab each
  function fillYou() {
    const m = $('youMount'); m.innerHTML = '';
    m.append(UI.appbar({ title: 'You', onBack: G.ret ? goBack : null, right: `<div class="mms-tabs mms-tabs--sm" role="tablist" aria-label="You">${[['stats', 'Stats'], ['settings', 'Settings']].map(([k, l]) => `<button class="mms-tab" role="tab" aria-selected="${G.youTab === k}" data-you="${k}">${l}</button>`).join('')}</div>` }));
    const body = UI.el('<div class="mms-col" style="width:100%;gap:12px"></div>'); m.append(body);
    if (G.youTab === 'stats') Stats.render(body, { C, UI, MMG, store, mstore, today: today(), drillBest, bare: true }); else fillSettings(body);
    m.querySelectorAll('[data-you]').forEach(b => b.onclick = () => { G.youTab = b.dataset.you; refill(fillYou); });
    rove(m);
  }
  // settings: rows with a value or a switch; a choice opens a picker. No notes: the picker says what each choice does
  function fillSettings(body) {
    const R3 = window.SmashR3, pf = R3 && R3.perf, snd = !G.audio || G.audio.enabled();
    const au = G.audio && G.audio.settings ? G.audio.settings() : { volume: 0.8, music: true, calls: true }; // the shared settings (core/audio, the key mms.audio): one volume, Sound, Music, Calls
    const gfx = !G.r3 ? '' : R3 && R3.failed ? '3D did not load. Playing in 2D.' : '';
    // the core settings panel (the same order and words in Sixes): Play, Sound (these rows as they are), Access, More, the build
    UI.settings(body, { conn, sport: 'tennis', leagueUrl: C.daily.shareUrl || undefined, foot: [CLIENT, pf ? `${pf.fps} fps${DOT}${pf.pixelRatio}x` : ''],
      play: [{ icon: 'star', title: UI.WORDS.helper, value: helperName(G.sel.guides), attrs: 'data-pick="helper"' }, { icon: 'camera', title: 'Camera', value: CAMS[G.cam].name, attrs: 'data-pick="cam"' },
        { icon: 'cube', title: '3D', sub: gfx, html: UI.switchHtml(G.r3, '3D graphics', 'data-sw="r3"') }],
      sound: [{ icon: 'sound', title: 'Volume', html: `<input type="range" min="0" max="1" step="0.05" value="${au.volume}" data-vol aria-label="Volume">` },
        { icon: 'mix', title: 'Sound', html: UI.switchHtml(snd, 'Sound', 'data-sw="sound"') }, { icon: 'music', title: 'Music', html: UI.switchHtml(au.music, 'Music', 'data-aud="music"') },
        { icon: 'voice', title: 'Calls', html: UI.switchHtml(au.calls, "The umpire's calls", 'data-aud="calls"') }],
      lab: { title: 'Rally Lab', onClick: () => { location.href = 'lab.html'; } },
      onHowto: () => { G.youRet = G.ret; G.ret = 'you'; showScreen('howto'); }, // Back returns to You, and You keeps its own way back (the pause)
      onAccess: () => readAccess(), onChange: () => refill(fillYou),
      feedback: () => { const R3b = window.SmashR3, p = R3b && R3b.perf; return { screen: G.ret === 'pause' ? 'settings in a match' : 'settings', device: { renderer: G.r3 ? (R3b && R3b.failed ? '2d (3d failed)' : '3d') : '2d', fps: p ? p.fps : null } }; },
      details: async () => { const R3b = window.SmashR3, p = R3b && R3b.perf;
        return [`Scout Smash ${await buildStamp()}`, `${innerWidth}x${innerHeight} at ${devicePixelRatio || 1}x`, G.touch ? 'touch' : 'mouse and keyboard', G.r3 ? (R3b && R3b.failed ? '3D failed, 2D' : '3D') : '2D', p ? `${p.fps} fps at ${p.pixelRatio}x` : 'no frame rate yet', navigator.userAgent].join(DOT); } });
    body.querySelector('[data-pick="helper"]').onclick = () => UI.picker({ title: UI.WORDS.helper, value: G.sel.guides || 'auto', onPick: v => { G.sel.guides = v === 'auto' ? '' : v; store('sm_guides', G.sel.guides); refill(fillYou); },
      items: HELPERS.map(([k, t, d, b]) => ({ id: k || 'auto', title: t, meta: b, desc: d })) });
    body.querySelector('[data-pick="cam"]').onclick = () => UI.picker({ title: 'Camera', value: String(G.cam), onPick: v => { G.cam = +v; store('sm_cam', v); refill(fillYou); },
      items: CAMS.map((c, i) => ({ id: String(i), title: c.name, desc: CAM_NOTE[i] || '' })) });
    body.querySelector('[data-sw="sound"]').onclick = () => { if (G.audio) G.audio.unlock(); setSound(!snd); refill(fillYou); };
    body.querySelectorAll('[data-aud]').forEach(b => b.onclick = () => { const k = b.dataset.aud; if (G.audio && G.audio.set) { G.audio.unlock(); G.audio.set({ [k]: !au[k] }); } refill(fillYou); });
    const vol = body.querySelector('[data-vol]'); if (vol) { vol.oninput = () => { if (G.audio && G.audio.set) G.audio.set({ volume: +vol.value }); }; vol.onchange = () => { if (G.audio && G.audio.strike) { G.audio.unlock(); G.audio.strike(30, true, false, 'drive'); } }; } // a hit at the new level
    body.querySelector('[data-sw="r3"]').onclick = () => { G.r3 = !G.r3; store('sm_r3', G.r3 ? '1' : '0'); if (G.r3 && window.SmashLoad3D) window.SmashLoad3D(); refill(fillYou); };
    buildStamp().then(v => { const el = body.querySelector('.mms-foot p:not(.mms-publisher)'); if (el) el.textContent = v; }); // the build line, never the publisher line
  }

  // the build stamp: the client version, plus the deploy commit that tools/build_playtest.sh stamps into sw.js
  let stamp = null;
  const buildStamp = () => stamp || (stamp = fetch('sw.js', { cache: 'no-store' }).then(r => r.text()).then(t => { const v = (t.match(/VERSION = '([^']+)'/) || [])[1]; return v && v !== 'smash-dev' ? `${CLIENT} (${v.replace(/^smash-/, '')})` : `${CLIENT} (local build)`; }).catch(() => CLIENT));
  // how to play: six drawings, touch or keys (set to the device first); the keys list on Keys; the guided first match
  const HOW = {
    swing: '<svg viewBox="0 0 140 92" aria-hidden="true"><path class="mms-draw mms-draw--mid" d="M30 86L46 8h48l16 78z"/><path class="mms-draw mms-draw--dim" d="M38 47h64"/><path class="mms-draw mms-draw--hot" d="M74 78C70 64 64 50 54 26"/><path class="mms-draw mms-draw--hot" d="M48 32l6-6 5 8"/><circle cx="74" cy="78" r="5" fill="#FF5408"/></svg>',
    shape: '<svg viewBox="0 0 140 92" aria-hidden="true"><path class="mms-draw mms-draw--mid mms-draw--dash" d="M24 74V46"/><path class="mms-draw mms-draw--hot" d="M24 46Q24 28 30 12"/><path class="mms-draw mms-draw--hot" d="M24 16l6-5 3 7"/><text class="mms-draw-t" x="24" y="90" text-anchor="middle">Whip</text><path class="mms-draw mms-draw--mid" d="M70 74V22"/><path class="mms-draw mms-draw--hot" d="M61 20h18"/><text class="mms-draw-t" x="70" y="90" text-anchor="middle">Stop</text><path class="mms-draw mms-draw--mid" d="M112 74V30"/><path class="mms-draw mms-draw--hot" d="M112 30Q112 14 121 16Q127 18 127 34"/><path class="mms-draw mms-draw--hot" d="M122 30l5 6 4-7"/><text class="mms-draw-t" x="118" y="90" text-anchor="middle">Curl</text></svg>',
    pad: '<svg viewBox="0 0 140 92" aria-hidden="true"><circle class="mms-draw mms-draw--mid" cx="70" cy="46" r="32"/><circle cx="70" cy="46" r="11" fill="rgba(242,235,232,.25)"/><path class="mms-draw mms-draw--hot" d="M70 27V17M64 22l6-6 6 6M70 65v10M64 70l6 6 6-6M51 46H41M46 40l-6 6 6 6M89 46h10M94 40l6 6-6 6"/><text class="mms-draw-t" x="80" y="12">In</text><text class="mms-draw-t" x="80" y="88">Back</text></svg>',
    serve: '<svg viewBox="0 0 140 92" aria-hidden="true"><path class="mms-draw mms-draw--dim" d="M16 84H124"/><path class="mms-draw mms-draw--hot" d="M56 80V14"/><circle cx="56" cy="12" r="5" fill="#F2EBE8"/><path class="mms-draw mms-draw--mid mms-draw--dash" d="M58 26Q92 18 116 82"/><circle class="mms-draw--fill" cx="116" cy="84" r="3"/></svg>',
    split: '<svg viewBox="0 0 140 92" aria-hidden="true"><path class="mms-draw mms-draw--dim" d="M16 80H124"/><ellipse class="mms-draw mms-draw--mid" cx="56" cy="72" rx="9" ry="5"/><ellipse class="mms-draw mms-draw--mid" cx="84" cy="72" rx="9" ry="5"/><path class="mms-draw mms-draw--hot" d="M48 54Q70 30 92 54"/><text class="mms-draw-t" x="52" y="22">As they hit</text></svg>',
    dive: '<svg viewBox="0 0 140 92" aria-hidden="true"><path class="mms-draw mms-draw--dim" d="M16 80H124"/><circle cx="38" cy="58" r="8" fill="rgba(242,235,232,.3)"/><path class="mms-draw mms-draw--hot mms-draw--dash" d="M50 58H104"/><path class="mms-draw mms-draw--hot" d="M98 52l6 6-6 6"/><circle cx="116" cy="58" r="5" fill="#F2EBE8"/><text class="mms-draw-t" x="52" y="40">Tap tap</text></svg>' };
  function fillHowto() { // the core How to play layout (the same in Sixes): the header, Touch or Desktop, the cards, then the keys and the first match
    UI.howto($('howMount'), { mode: G.helpMode || (G.touch ? 'touch' : 'keys'), onMode: v => { G.helpMode = v; }, onBack: goBack, cards: mode => { const t = mode === 'touch'; return [
      { svg: HOW.swing, title: t ? 'Swipe to swing' : 'Drag to swing', text: 'Direction aims. Length is pace. Let go to hit.' },
      { svg: HOW.shape, title: 'Shape the end', text: `${t ? 'Swipe' : 'Drag'} up, then whip for topspin, stop for flat, or curl down for slice. Short with a curl: a drop shot.` },
      { svg: HOW.pad, title: t ? 'Thumb pad' : 'W A S D', text: 'Move, then set your feet before the bounce.' },
      { svg: HOW.serve, title: 'Serve', text: t ? 'Tap to toss. Swipe at the top.' : 'Space to toss. Drag at the top.' },
      { svg: HOW.pad, title: 'Volley', text: t ? 'Push the pad toward the net and keep it there. Scout takes the ball before it bounces.' : 'Hold W to move in, and keep holding. Scout takes the ball before it bounces.' },
      { svg: HOW.split, title: 'Split step', text: 'Be still as they hit.' },
      { svg: HOW.dive, title: 'Dive', text: t ? 'Double-tap the pad toward the ball.' : 'Double-tap a key toward the ball.' }]; },
      after: (box, mode) => { box.innerHTML = (mode === 'touch' ? '' : `<div class="mms-rows sm-keyrows"><div class="mms-keys" style="padding:14px">
          <span><span class="mms-key">J</span><span class="mms-key">O</span><span class="mms-key">I</span></span><span>Topspin, heavy, flat</span>
          <span><span class="mms-key">K</span><span class="mms-key">L</span><span class="mms-key">U</span></span><span>Slice, lob, drop</span>
          <span><span class="mms-key">&larr;</span><span class="mms-key">&rarr;</span></span><span>Aim a key swing</span>
          <span><span class="mms-key">C</span><span class="mms-key">M</span><span class="mms-key">Esc</span></span><span>Camera, sound, pause</span>
          <span><span class="mms-key">Z</span></span><span>Slow motion (not ranked)</span></div></div>`) + '<div data-tut></div>';
        TUT.fillHelp(box.querySelector('[data-tut]'), esc); rove(box); } });
    rove($('howMount'));
  }
  function toast(t, ms) { UI.toast(t, ms || 1800); }

  // ---------- progression: the tour, achievements and the locker (progress.js, core/mm-studios-progress.js) ----------
  const progOn = () => !G.demo && !G.guided && !G.attract; // the ?demo bot earns nothing
  const drillTotals = () => { const b = drillBest(); return { drillStars: drillKeys.reduce((a, k) => a + (b[k] != null ? starsFor(b[k]) : 0), 0), drillMax: drillKeys.length * 3 }; };
  const progCtx = () => Object.assign({ streak: mstore.streak(today()) }, drillTotals());
  const tourStop = id => PR.STOPS.find(s => s.id === id);
  const stopNo = stop => (stop.final ? 'Final' : `Stop ${PR.STOPS.indexOf(stop) + 1} of ${PR.STOPS.length}`);
  // the tour row's value on Practice: where the player is on the tour
  function tourValue() {
    const se = PROG.season(), nx = PROG.next(), i = nx ? PR.STOPS.indexOf(nx) + 1 : 0;
    return !nx ? (PROG.champion() ? 'Champion' : '') : se > 1 ? `Season ${se}, stop ${i}` : `Stop ${i} of ${PR.STOPS.length}`;
  }
  // new achievements and unlocks: a toast now, and a row on the next result. quiet (a ranked daily): the result only
  function awards(list, quiet) {
    if (!list || !list.length) return;
    G.awards = (G.awards || []).concat(list);
    if (list.some(a => a.unlock)) G.scoutKit = PR.scoutKit(PROG);
    const word = a => a.chip || (a.unlock ? 'Unlocked' : 'Achievement'); // a daily goal is a "Goal"
    if (!quiet) list.forEach((a, i) => setTimeout(() => toast(`${word(a)}: ${a.name}`, 2600), i * 2700));
    announce(list.map(a => `${word(a)}: ${a.name}.`).join(' '));
  }
  // the end of a match, a daily or a tour stop: the counters, the match achievements, the stop's stars. No toasts: the result lists them
  function progMatchOver(rec) {
    const M = G.match, quiet = true;
    const m = PR.match(G.track, M, G.stats.H, { surface: G.cur.surface, opp: G.cur.opp, helper: rec.kit.guides, score: M.fmt.tiebreakOnly ? rec.score.join('-') : rec.sets.join(' ') });
    if (m.won) { PROG.bump('won', G.cur.surface); PROG.bump('beat', G.cur.opp); }
    awards(PROG.check('match', Object.assign(m, progCtx())), quiet);
    if (ranked()) awards(PROG.check('daily', progCtx()), quiet);
    const stop = G.cur.tour && tourStop(G.cur.tour);
    const E = G.cur.event;
    if (E) { const g = MMG.get('smash'), er = { won: m.won, margin: m.ptsFor - m.ptsAgainst, stats: rec.stats, scoreText: m.score }, x = PR.eventOver(PROG, E, g.eventRank(er), m.won);
      G.eventRes = Object.assign({ e: E, summary: g.eventSummary(er) }, x); awards(x.list, quiet); if (x.best) store('sm_event_best', JSON.stringify({ week: E.week, summary: G.eventRes.summary })); }
    if (stop) { const r = PROG.recordStop(stop.id, PR.stopResult(stop, m)); G.tourRes = Object.assign({ stop, m, season: PROG.season() }, r);
      awards(PROG.check('stop', Object.assign({ champion: r.champion, season: PROG.season() }, progCtx())), quiet); }
  }
  // a tour match is a normal match with the stop's opponent, court and format, and the player's own kit and helper
  function startTour(stop) { startMatch({ mode: 'match', opp: stop.opp, surface: stop.surface, format: PR.formatFor(stop, PROG.season()), tour: stop.id }); }
  // ---------- the weekly event (core/games.js events, DEPTH.md): one challenge a week, as often as you like; the best result counts ----------
  const eventBestText = E => { if (!PR.eventBest(PROG, E)) return ''; try { const b = JSON.parse(store('sm_event_best') || 'null'); return b && b.week === E.week ? b.summary : 'Played'; } catch (e) { return 'Played'; } };
  const daysLeft = E => Math.max(0, Math.round((Date.parse(E.ends) - Date.parse(today())) / 864e5));
  const eventValue = E => eventBestText(E) || (daysLeft(E) ? `${plural(daysLeft(E) + 1, 'day')} left` : 'Last day');
  function startEvent(E) { startMatch({ mode: 'match', opp: E.opp, surface: E.surface, format: E.format, start: E.start, event: E }); }
  function eventSheet(E) {
    const o = C.opponents[E.opp], U = PR.UNLOCKS.find(u => u.id === E.reward), have = U && PROG.unlocked(U.id);
    UI.sheet({ title: E.name, body: (b, close) => {
      b.innerHTML = `<p class="mms-kicker" style="color:var(--mms-ink-2)">This week${DOT}${daysLeft(E) ? plural(daysLeft(E) + 1, 'day') + ' left' : 'last day'}</p>
        ${castLine(o) ? `<p class="sm-cast">\u201C${esc(castLine(o))}\u201D</p>` : ''}
        ${UI.rows([{ icon: 'you', title: o.name, value: seedOf(E.opp) }, { icon: 'court', title: surfName(E.surface) }, C.surfaces[E.surface].blurb ? { icon: 'court', title: C.surfaces[E.surface].blurb } : null, { icon: 'flag', title: fmtName(E.format), value: E.start ? `From ${E.start.join('-')} down` : '' },
          { icon: 'star', title: 'Your best', value: eventBestText(E) || 'Not played' }, U ? { icon: 'trophy', title: U.name, value: have ? 'Yours' : 'Win it' } : null])}
        <button class="mms-cta" data-go>${UI.icon('play')}Walk on court</button>`;
      b.querySelector('[data-go]').onclick = () => { close('nav'); startEvent(E); };
    } });
  }
  // an event attempt: the verdict, the scorebug, the week's best, the reward when it is new. Play again is the one orange action
  function showEventResult(r) {
    const X = G.eventRes, E = X.e, U = PR.UNLOCKS.find(u => u.id === E.reward);
    const line = X.best ? (X.prev ? 'A new best this week.' : 'Your first go this week.') : `Your best this week: ${eventBestText(E)}.`;
    const W = UI.WORDS; // the core result card (the same as every result in both games); where the week stands sits under the score
    const col = UI.resultCard($('resultMount'), { game: 'smash', kicker: `This week${DOT}${E.name}`, head: r.won ? 'Won' : 'Lost', panel: scorePanel(r),
      status: `<p class="mms-kicker" style="color:var(--mms-ink-2)">${esc(line)}${U && !PROG.unlocked(U.id) ? ` Win it to keep ${esc(U.name)}.` : ''}</p>`,
      sr: `Point by point: Scout won ${r.log.filter(x => x === 0).length} of ${r.log.length} points.`,
      cta: { label: W.again, icon: 'again', attrs: 'data-again', onClick: () => startEvent(E) },
      quiet: [{ label: W.practice, icon: 'practice', attrs: 'data-setup', onClick: () => { toTitle(); showScreen('practice'); } }, { label: W.stats, icon: 'you', attrs: 'data-stats', onClick: () => { toTitle(); showScreen('stats'); } }],
      onHome: () => toTitle() }).el;
    earnedRows(col);
    showScreen('result'); col.querySelector('[data-again]').focus({ preventScroll: true });
  }
  const tourHelper = stop => G.sel.guides || C.tiers[C.opponents[stop.opp].tier].guides; // what the match plays at (dailyRec kit.guides)
  // a stop's three stars as rows: win it, its goal, win it at Pro or Elite (with the level it would play at now)
  const star1 = on => `<span class="mms-stars" role="img" aria-label="${on ? 'Earned' : 'Not earned yet'}"><i class="${on ? 'on' : ''}"></i></span>`;
  const starRows = (stop, st) => `<div class="sm-starrow">${UI.rows([{ title: 'Win', html: star1(st[0]) }, { title: stop.goalText, html: star1(st[1]) },
    { title: 'Win at Pro or Elite', value: helperName(tourHelper(stop)), html: star1(st[2]) }])}</div>`;
  // a stop's card: the opponent, the court, the format, the stars, and Walk on court
  function stopSheet(stop) {
    const o = C.opponents[stop.opp], f = PR.formatFor(stop, PROG.season()), rc = PROG.stopRec(stop.id), st = rc ? rc.stars : [0, 0, 0];
    UI.sheet({ title: stop.name, body: (b, close) => {
      b.innerHTML = `<p class="mms-kicker" style="color:var(--mms-ink-2)">${stopNo(stop)}${DOT}${esc(o.name)}${DOT}${esc(C.surfaces[stop.surface].label)}${DOT}${esc(fmtName(f))}</p>
        ${castLine(o) ? `<p class="sm-cast">\u201C${esc(castLine(o))}\u201D</p>` : ''}${starRows(stop, st)}
        <button class="mms-cta" data-go>${UI.icon('play')}Walk on court</button>`;
      b.querySelector('[data-go]').onclick = () => { close('nav'); startTour(stop); };
    } });
  }
  // the tour page (from the tour row on Practice, as the Sixes series page): Tour, Achievements and Locker tabs
  function openTour(tab) { G.tourTab = tab; G.ret = 'practice'; showScreen('tour'); }
  function fillTour() {
    const m = $('tourMount'), tab = G.tourTab || 'tour', se = PROG.season();
    m.innerHTML = '';
    m.append(UI.appbar({ title: PR.TOUR, onBack: goBack }));
    m.insertAdjacentHTML('beforeend', `<div class="mms-tabs" role="tablist" aria-label="Tour">${[['tour', 'Tour'], ['ach', 'Achievements'], ['locker', 'Locker']].map(([k, l]) => `<button class="mms-tab" role="tab" aria-selected="${k === tab}" data-ttab="${k}">${l}</button>`).join('')}</div>`);
    const body = UI.el('<div class="mms-col" style="width:100%;gap:12px"></div>'); m.append(body);
    if (tab === 'tour') {
      body.append(UI.el(`<div class="sm-tourhd"><span class="mms-kicker">Season ${se}${DOT}${PROG.seasonStars(se)} of ${PR.STOPS.length * 3} stars</span><span class="mms-kicker">${esc(PR.titleOf(PROG))}</span></div>`));
      body.append(UI.ladder(PR.STOPS.map((s, i) => { const o = C.opponents[s.opp], state = PROG.stopState(s.id), prev = PR.STOPS[i - 1];
        return { id: s.id, no: s.final ? 'F' : i + 1, title: s.name, chip: s.final ? 'Final' : '', meta: `${o.name}${DOT}${C.surfaces[s.surface].label}${DOT}${fmtName(PR.formatFor(s, se))}`,
          desc: state === 'next' ? s.goalText : '', stars: PROG.stars(s.id), state, why: prev ? `Win ${prev.name.replace(/^The /, 'the ')} to open it.` : '' }; }), // the copy budget: why a stop is locked shows on a tap
        { label: 'Tour stops', onPick: r => stopSheet(tourStop(r.id)), onLocked: r => toast(r.why) }));
      if (PROG.champion(se)) { const b = UI.el(UI.qb(`Start season ${se + 1}`, 'next', 'data-season')); b.onclick = () => { PROG.newSeason(); toast(`Season ${PROG.season()}. Every stop is one format longer.`); refill(fillTour); }; body.append(b); }
    } else if (tab === 'ach') body.append(UI.achievements(PROG.list()));
    else {
      const LBL = Object.fromEntries(PR.SLOTS.map(([k, l, none]) => [k, { l, none }]));
      body.append(UI.locker(PROG.locker(PR.SLOTS.map(x => x[0])).map(g => ({ slot: g.slot, label: LBL[g.slot].l, none: LBL[g.slot].none,
        items: g.items.map(it => Object.assign(it, { swatch: g.slot === 'colours' ? PR.COLOURS[it.id].main : null, name: g.slot === 'title' && it.id === 'twotime' && PROG.titles() > 2 ? PR.titleOf(PROG) : it.name })) })),
        { onWear: (slot, id) => { PROG.wear(slot, id); G.scoutKit = PR.scoutKit(PROG); refill(fillTour); }, onLocked: it => toast(it.how || 'Locked') }));
    }
    m.querySelectorAll('[data-ttab]').forEach(b => b.onclick = () => { G.tourTab = b.dataset.ttab; refill(fillTour); });
    rove(m);
  }

  // ---------- match flow ----------
  function hashStr(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
  // today's daily: the store decides ranked (the first attempt that starts) or practice
  async function startDaily(day) {
    // an earlier day (the archive, docs/systems-design.md 2.4, or a challenge taken from an earlier day, SOCIAL.md) is a practice round
    // of that day; it never touches today's go
    const ch = conn.social.activeChallenge('smash'), past = MM.archive.past('smash', conn, day);
    const T = MMG.today('smash', past || undefined), { ranked: isRanked } = past ? { ranked: false } : await mstore.start(T.key);
    startMatch({ mode: 'daily', opp: T.opp, surface: T.surface, format: T.rule.format, start: T.rule.start, daily: { key: T.key, no: T.no, seed: T.seed, firstServer: T.firstServer, practice: !isRanked, helper: dailyHelper(), first: firstDaily() } }); // the day's rule; the helper is fixed for the whole daily
    if (!isRanked) G.banner = { t: performance.now(), text: past ? (ch && ch.day === past ? 'Challenge round' : `Daily No. ${T.no}, practice`) : ch && ch.day === T.key && ch.round ? 'Challenge round' : 'Practice replay' }; // today's challenge after the ranked go (a Rematch, Send it back)
  }
  function startMatch(o) {
    o = o || { mode: 'match', opp: G.sel.opp, surface: G.sel.surface, format: G.sel.format };
    G.attract = false; clearTimeout(G.resultT); clearTimeout(G.drillT); G.ret = null;
    G.cur = { mode: o.mode, opp: o.opp || G.sel.opp, surface: o.surface || G.sel.surface, format: o.format || G.sel.format, drill: o.drill || '', daily: o.daily || null, tour: o.tour || null, event: o.event || null, start: o.start || null };
    G.guided = o.mode === 'guided'; if (!G.guided) TUT.stop();
    G.practice = o.mode === 'practice' || (G.guided && !!o.practice);
    G.inputs = []; if (ranked()) { G.slow = false; G.demo = false; G.debug = false; }
    // the racquet's upgrades (core/mm-studios-rewards.js, REWARDS.md): in practice, drills, the tour and events always; in a ranked daily once the
    // server keeps the inventory (else the base racquet). The record carries them as equip, and the server replay plays the same mods
    { const RW = window.MMStudiosRewards, R = RW && RW.shared(), it = RW && RW.equipOf('smash', 'racquet', G.sel.racquet); G.load = R && it && !G.guided ? R.loadout('smash', 'racquet', { id: it.id, ranked: ranked() }) : null; }
    G.drillId = G.practice && C.drills[G.cur.drill] ? G.cur.drill : null; G.drill = { n: 0, ok: 0, results: [] }; G.drillDone = false;
    if (G.drillId) { COACH.begin(G.drillId, true, performance.now()); announce(`${drillName(G.drillId)}. ${coachWords()} ${G.touch ? 'Tap' : 'Press Space'} to start.`); } else COACH.end();
    const CH = G.cur.daily || G.cur.event; // a daily or a weekly event: its own seeds and first server, the same for every player (api/_lib/replay/smash.js)
    G.baseSeed = CH ? CH.seed : (C.seed + hashStr(G.cur.opp + G.cur.surface)) >>> 0;
    G.match = G.guided ? (o.scored ? Sc.newMatch(C.formats[G.cur.format], 0) : null) : G.practice ? null : Sc.newMatch(C.formats[G.cur.format], CH ? CH.firstServer : G.baseSeed & 1);
    if (G.match && !G.guided && o.start) G.match.points = [...o.start]; // a comeback starts from its score; the point log holds only the points played
    G.resultShown = false; G.awards = []; G.tourRes = null; G.eventRes = null; G.matchPB = null; G.drillPB = null;
    G.track = G.match && !G.guided ? PR.track() : null; // the facts for the achievements and the tour goal (progress.js); read only
    G.pointNo = 0; G.tally = Stats.tally(); G.stats = { H: { winners: 0, errors: 0, aces: 0, df: 0 }, O: { winners: 0, errors: 0, aces: 0, df: 0 }, practice: { n: 0, good: 0, streak: 0, best: 0 } };
    G.marks = []; G.over = false; G.ends = 0; G.orbit = 0; G.endsAnim = null; G.pendingEnds = false;
    if (G.audio) { G.audio.venue(G.cur.surface, !G.practice); if (G.practice) G.audio.quiet(); } // the venue's crowd and umpire; practice has empty stands
    tmStart(); newPoint(); hideMenu();
  }
  function newPoint() {
    const M = G.match;
    const setup = { seed: (G.baseSeed + G.pointNo * 7919) >>> 0, opp: G.practice ? 'machine' : G.cur.opp, surface: G.cur.surface, racquet: G.sel.racquet, strings: G.sel.strings, tension: +G.sel.tension, drill: G.drillId || undefined,
      guides: G.cur.mode === 'daily' ? G.cur.daily.helper || DAILY_HELPER : G.sel.guides || undefined,
      server: M ? (Sc.serverOf(M) === 0 ? 'H' : 'O') : 'O', side: M ? Sc.sideOf(M) : G.drill.n % 2 ? 'ad' : 'deuce',
      ...(G.load && Object.keys(G.load.mods).length ? { mods: G.load.mods } : {}) }; // the racquet's upgrades (startMatch)
    if (G.drillId) COACH.newBall();
    if (G.guided) TUT.pointSetup(setup); // the step picks the feed, the opponent and who serves, at the Coach helper
    G.S = Sim.create(G.guided ? TUT.cfg : C, setup); G.trail = []; G.path = null; G.pathKey = null; G.scored = false; G.nextAt = 0; G.queue = [];
    G.lastFx = 0; G.vis.marks = []; G.vis.parts = []; G.vis.H.trail = []; G.vis.O.trail = []; G.vis.H.pv = [0, 0]; G.vis.O.pv = [0, 0]; G.rally = 0; G.lastBounce = null; if (G.audio && !G.attract && !G.practice) G.audio.newPoint();
    G.queue.push({ type: 'keys', ...G.keys });
    if (G.track && progOn()) PR.prePoint(G.track, M, Sc); // does the opponent have match point, who serves (for Rabbit's foot and the breaks)
    G.pointNo++;
  }
  function onResult() {
    const S = G.S, R = S.result; G.scored = true;
    if (G.guided) { let res = null; // practice: the step counts it; a scored game never touches the daily
      if (G.match) { res = Sc.point(G.match, R.winner === 'H' ? 0 : 1); if (res !== 'point') G.banner = { t: performance.now(), text: 'Game ' + (R.winner === 'H' ? 'Scout' : oppName()), who: R.winner }; }
      TUT.onResult(S, res); return; }
    if (G.practice && G.drillId) {
      const D = G.drill, good = R.winner === 'H'; D.n++; if (good) D.ok++; D.results.push(good);
      const rv = COACH.review(S, D.n, tw); // the comparison card for this ball, and its one change
      announce(`Ball ${D.n} of ${C.drillBalls}: ${good ? 'good' : 'missed'}. ${D.ok} good.${rv ? ' ' + rv.fix : ''}`);
      if (D.n >= C.drillBalls) { G.drillDone = true; if (TM) TM.playEnd('done', { good: D.ok, balls: D.n }); const b = drillBest(); if (b[G.drillId] == null || D.ok > b[G.drillId]) { b[G.drillId] = D.ok; store('sm_drill_best', JSON.stringify(b)); }
        if (progOn() && starsFor(D.ok) > 0) awards(MM.goals.asAwards(MM.goals.note(conn.backend, 'smash', 'drillstar'))); // a daily goal
        if (BESTS && progOn()) G.drillPB = BESTS.record('drill:' + G.drillId, drillSpec(G.drillId), D.ok, { meta: `${D.ok} of ${C.drillBalls}` }); // the drill's best for this feed, rule and helper
        if (progOn()) awards(PROG.check('drill', progCtx())); // drill stars: Machine whisperer and the volley salute
        clearTimeout(G.drillT); G.drillT = setTimeout(showDrillResult, 1100); }
      return;
    }
    if (G.practice) { const P = G.stats.practice; P.n++; if (R.winner === 'H') { P.good++; P.streak++; P.best = Math.max(P.best, P.streak); } else P.streak = 0; return; }
    const st = G.stats, w = R.winner, l = w === 'H' ? 'O' : 'H'; Stats.notePoint(G.tally, S.log, R); // the fastest serve in and the longest rally
    if (R.how === 'ace') st[w].aces++; else if (R.how === 'double fault') st[l].df++; else if (R.how === 'winner' || R.how === 'service winner') st[w].winners++; else st[l].errors++;
    G.wasBig = !!Sc.bigPoint(G.match); // for the crowd: a break, set or match point
    const e0 = G.match.ends, res = Sc.point(G.match, w === 'H' ? 0 : 1);
    if (G.track && progOn()) { const pf = PR.point(G.track, S, res), q = ranked() || res === 'match'; awards(PROG.check('point', pf), q); // in a ranked daily, and on match point, they wait for the result
      if (pf.won) { const gn = (k, n) => awards(MM.goals.asAwards(MM.goals.note(conn.backend, 'smash', k, n)), q); // the daily goals (docs/systems-design.md 2.4): reported after the point, never read by the sim
        if (pf.how === 'ace') gn('ace'); if (pf.how === 'winner' || pf.how === 'ace' || pf.how === 'service winner') gn('winner');
        if (pf.how === 'winner' && ['volley', 'half-volley', 'smash'].includes(pf.kind)) gn('net'); if (pf.shots >= 10) gn('rally10'); } }
    if (G.audio) G.audio.scoreCall(G.match, res, G.cur.opp);
    if (res === 'match') { G.over = true; matchOver(); }
    else { if (ranked()) mstore.progress(dailyRec()); // the result so far: it counts as it stands if the player leaves
      if (G.match.ends !== e0) G.pendingEnds = true; } // the next point starts with a change of ends (in a ranked daily too)
    const nm = ['Scout', oppName()], wi = w === 'H' ? 0 : 1;
    const err = { out: 'hit out', net: 'hit into the net', 'double fault': 'double fault' }[R.how]; // an error names the player who made it
    announce(`Point ${nm[wi]}${err ? `: ${nm[1 - wi]} ${err}` : R.how ? ', ' + R.how : ''}. ${res === 'game' ? `Game ${nm[wi]}. ` : res === 'set' ? `Set ${nm[wi]}. ` : ''}${A11Y.scoreLine(G.match, nm, Sc)}`);
    G.banner = { t: performance.now(), text: res === 'match' ? (G.match.winner === 0 ? 'Game, set and match Scout' : 'Game, set and match ' + oppName()) : res === 'set' ? 'Set ' + (w === 'H' ? 'Scout' : oppName()) : res === 'game' ? 'Game ' + (w === 'H' ? 'Scout' : oppName()) : '', who: w };
  }

  // ---------- input ----------
  const push = ev => G.queue.push(ev);
  const kindKey = { j: 'drive', o: 'drive', k: 'slice', l: 'lob', u: 'drop', i: 'flat' }, keySpin = { j: 0.45, o: 0.95, k: 0.6 };
  const serveKind = { j: 'flat', o: 'kick', k: 'slice', l: 'kick', u: 'flat', i: 'flat' }, lastDown = {};
  function serving() { const S = G.S; return S && S.server === 'H' && (S.phase === 'ready' || S.phase === 'toss'); }
  function aimKeys() { return (G.keys.right - G.keys.left) * 0.7; }
  function sendKeys() { push({ type: 'keys', w: G.keys.w, a: G.keys.a, s: G.keys.s, d: G.keys.d }); }
  addEventListener('keydown', e => {
    if (G.audio) G.audio.unlock();
    if (e.repeat || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target && e.target.tagName)) return; const k = e.key.toLowerCase(); // typing a name is not a key command
    if (k === 'm' && G.audio) { const on = !G.audio.enabled(); setSound(on); G.banner = { t: performance.now(), text: on ? 'Sound on' : 'Sound off' }; return; }
    if (k === 'shift') G.shift = true;
    if (k === 'escape') { if (menuHidden()) pauseMenu(); else if (!['title', 'result', 'mresult', 'drill', 'tutdone'].includes(curScreen())) goBack(); else if (curScreen() === 'drill' || curScreen() === 'tutdone') toTitle(); return; }
    if (G.paused) return;
    if (k === 'h' && G.drillId) { coachShow(); return; }
    if (COACH.holding() && (k === ' ' || k === 'enter')) { e.preventDefault(); COACH.dismiss(); return; }
    if ('wasd'.includes(k) && k.length === 1) { // double-tap = dive (the sim only allows it when the ball is out of reach)
      const now = performance.now(); if (now - (lastDown[k] || 0) < C.foot.dive.window * 1000) push({ type: 'dive', dir: k }); lastDown[k] = now;
      G.keys[k] = 1; sendKeys(); return; }
    if (k === 'arrowleft') G.keys.left = 1; if (k === 'arrowright') G.keys.right = 1;
    if (k === 'c') { G.cam = (G.cam + 1) % CAMS.length; store('sm_cam', String(G.cam)); }
    if (k === 'g' && !ranked()) G.debug = !G.debug;
    if (k === 'z' && !ranked()) G.slow = !G.slow;
    if (k === ' ') { e.preventDefault(); if (G.over) { if (!G.resultShown) showResult(); return; } if (G.drillDone) { againDrill(); return; } if (G.S && G.S.phase === 'over') { advance(); return; } if (serving() && G.S.phase === 'ready') push({ type: 'toss' }); return; }
    if (kindKey[k] && !G.charge) G.charge = { key: k, t: performance.now() };
  });
  addEventListener('keyup', e => {
    const k = e.key.toLowerCase();
    if (k === 'shift') G.shift = false;
    if ('wasd'.includes(k) && k.length === 1) { G.keys[k] = 0; sendKeys(); return; }
    if (k === 'arrowleft') G.keys.left = 0; if (k === 'arrowright') G.keys.right = 0;
    if (G.charge && G.charge.key === k) {
      const held = (performance.now() - G.charge.t) / 1000, power = Math.min(1, 0.2 + held / 0.6);
      const isServe = serving();
      if (isServe && G.S.phase === 'ready') push({ type: 'toss' });
      else { const kind = isServe ? serveKind[k] : (k === 'k' && held < 0.12 ? 'drop' : kindKey[k]); push({ type: 'swing', ax: aimKeys(), power, spin: keySpin[k], kind }); COACH.noteKey(k, held, kind); }
      G.charge = null;
    }
  });
  // the touch stream (core/mm-studios-input.js); without it, one point per event on the handler's clock as before
  const MI = window.MMStudiosInput || { evTime: () => performance.now(), upTime: () => performance.now(), append: (pts, e, map) => { const t = performance.now(); pts.push(map(e, t)); if (pts.length > 60) pts.shift(); return t; } };
  cv.addEventListener('pointerdown', e => {
    if (G.audio) G.audio.unlock();
    if (e.pointerType === 'touch' && !G.touch) { G.touch = true; TP.enabled = true; document.body.classList.add('touch'); }
    if (G.paused || G.endsAnim) return;
    if (COACH.holding()) { COACH.dismiss(); return; } // the ghost is up: this touch starts the drill
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* not capturable (synthetic or already gone): carry on */ }
    if (e.pointerType === 'touch' && TP.id == null && TP.zone(e.clientX, e.clientY, vw(), vh())) { TP.start(e); return; } // left thumb: the pad
    if (G.drag) return; // one swing at a time
    G.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, pts: [[MI.evTime(e), e.clientX, e.clientY]] };
  });
  // every touch sample between frames, each with its own time (core/mm-studios-input.js; phones deliver touch in bursts), kept for 1 s
  cv.addEventListener('pointermove', e => { if (e.pointerId === TP.id) { TP.move(e); return; } if (!G.drag || G.drag.id !== e.pointerId) return;
    MI.append(G.drag.pts, e, (c, t) => [t, c.clientX, c.clientY], { keepMs: 1000 }); const L = G.drag.pts[G.drag.pts.length - 1]; G.drag.x = L[1]; G.drag.y = L[2]; });
  cv.addEventListener('pointercancel', e => { if (e.pointerId === TP.id) TP.end(e); else if (G.drag && G.drag.id === e.pointerId) G.drag = null; });
  // swing shape from the drag (coach.js holds the grammar): whip the end up = topspin (harder whip, more spin), stop before release = flat,
  // hook back down at the end = slice (short + hook = drop shot), drag toward yourself = lob. Shift forces slice, Alt flat.
  const dragShape = (D, shift, alt) => window.SmashCoach.shape(D, swipeSc(), shift, alt);
  // a tap that moves the game on: the drill again, the next point or the toss. The thumb pad passes its taps here too, so "Tap to toss" works anywhere
  function tapAct() {
    if (G.paused || G.over) return G.over;
    if (G.drillDone) { againDrill(); return true; }
    if (G.S && G.S.phase === 'over') { advance(); return true; }
    if (serving() && G.S.phase === 'ready') { push({ type: 'toss' }); return true; }
    return false;
  }
  cv.addEventListener('pointerup', e => {
    if (e.pointerId === TP.id) { if (TP.end(e)) tapAct(); return; }
    if (G.drag && G.drag.id !== e.pointerId) return;
    const D = G.drag; G.drag = null; if (!D || G.paused) return;
    if (tapAct()) return;
    const dx = D.x - D.x0, dy = D.y - D.y0, len = Math.hypot(dx, dy), isServe = serving();
    const sc = Math.min(vw(), vh()) / 700;
    if (isServe) {
      if (len < 12 * sc) { push({ type: 'swing', ax: 0, power: 0.3, kind: 'flat' }); return; }
      const ang = Math.atan2(dx, -dy), ax = Math.max(-1, Math.min(1, ang / (45 * Math.PI / 180))), power = Math.max(0.15, Math.min(1, len / (230 * sc)));
      const now = MI.upTime(D.pts, e), recent = D.pts.filter(p => p[0] >= now - 80), flick = recent.length > 1 && recent[0][2] - recent[recent.length - 1][2] > 22 * sc && dy < 0;
      push({ type: 'swing', ax, power, kind: G.shift ? 'slice' : flick ? 'kick' : 'flat' }); COACH.noteSwipe(D, window.SmashCoach.serveShape(D, sc, G.shift), sc, true); return;
    }
    const sh = dragShape(D, G.shift, e.altKey);
    push({ type: 'swing', ax: sh.ax, power: sh.power, spin: sh.spin, kind: sh.kind }); COACH.noteSwipe(D, sh, sc);
  });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  // the daily record (the shape the registry in core/games.js reads); also the progress record during the match
  function dailyRec() {
    const M = G.match, st = G.stats, tb = !!M.fmt.tiebreakOnly;
    return { key: G.cur.daily ? G.cur.daily.key : today(), no: G.cur.daily ? G.cur.daily.no : 0, opp: G.cur.opp, oppName: oppName(), surface: G.cur.surface, surfaceLabel: C.surfaces[G.cur.surface].label,
      won: M.winner === 0, score: tb ? [...M.points] : [M.setsWon[0], M.setsWon[1]], log: [...M.log], sets: M.sets.map(x => x.join('-')), helper: G.S.guides.label, racquet: G.S.kit.name, strings: `${G.S.kit.stringsName} ${G.S.kit.tension} lb`,
      kit: { racquet: G.sel.racquet, strings: G.sel.strings, tension: +G.sel.tension, guides: G.cur.mode === 'daily' ? G.cur.daily.helper || DAILY_HELPER : G.sel.guides || C.tiers[C.opponents[G.cur.opp].tier].guides }, // the ids the server replay uses (names can change)
      ...(G.cur.mode === 'daily' && G.cur.daily.first ? { firstDaily: true } : {}), // Coach because the guided match is not done yet (the result says so)
      ...(G.cur.event ? { event: G.cur.event.week } : {}), // a weekly event attempt: its week (the replay uses the week's event)
      ...(G.load ? { equip: G.load.equip } : {}), // the racquet and its upgrade steps (REWARDS.md): the server checks them and replays with them
      stats: { winners: st.H.winners, errors: st.H.errors, aces: st.H.aces, df: st.H.df } };
  }
  // the match is over: save a ranked daily with its input log, then show the result card
  function matchOver() {
    const rec = dailyRec(), M = G.match; G.lastRec = rec;
    if (G.audio) G.audio.matchEnd(G.match.winner === 0);
    if (ranked()) mstore.save(rec, { inputs: G.inputs, clientVersion: CLIENT });
    else if (G.cur.mode === 'daily' && G.cur.daily) mstore.reply(rec, { inputs: G.inputs }); // a practice round: the reply to a challenge taken for that day, if any
    if (TM) TM.playEnd(rec.won ? 'won' : 'lost', { score: M.fmt.tiebreakOnly ? rec.score.join('-') : rec.sets.join(' '), points_won: M.log.filter(x => x === 0).length, points_lost: M.log.filter(x => x === 1).length });
    Stats.add(store, Stats.entry({ at: today(), mode: G.cur.mode === 'daily' ? (ranked() ? 'daily' : 'replay') : 'match', no: rec.no, opp: G.cur.opp, oppName: rec.oppName, tier: C.opponents[G.cur.opp].tier,
      surface: G.cur.surface, format: G.cur.format, won: rec.won, score: M.fmt.tiebreakOnly ? rec.score.join('-') : rec.sets.join(' '), pts: [M.log.filter(x => x === 0).length, M.log.filter(x => x === 1).length],
      st: G.stats.H, os: G.stats.O, tally: G.tally, helper: rec.helper })); // the match log on this device (stats.js)
    if (G.track && progOn()) progMatchOver(rec);
    if (G.track && progOn() && G.cur.mode === 'daily' && G.cur.daily.key === today()) awards(MM.goals.asAwards(MM.goals.note(conn.backend, 'smash', 'daily')), true); // a daily goal: shown on the result
    if (BESTS && G.track && progOn()) { const g = MMG.get('smash'), sc = M.fmt.tiebreakOnly ? rec.score.join('-') : rec.sets.join(' '); // the best against this opponent, on this court, format and helper
      G.matchPB = BESTS.record('vs:' + G.cur.opp, matchSpec(rec, M), g.eventRank({ won: rec.won, margin: M.log.filter(x => x === 0).length * 2 - M.log.length, stats: rec.stats }),
        { practice: !!(G.cur.daily && G.cur.daily.practice), meta: `${rec.won ? 'Won' : 'Lost'} ${sc}` }); }
    clearTimeout(G.resultT); G.resultT = setTimeout(() => showResult(), 1700);
  }
  // the score panel under the result headline: the scorebug at full size (sets dim, the final score on the cream cell for the
  // winner), the points as dots, then one line of Scout's numbers
  function scorePanel(r) {
    const M = G.match, tb = M.fmt.tiebreakOnly, st = G.stats.H, opp = r.oppName.split(' ').pop();
    const done = i => (tb ? [] : M.sets.map(s => s[i])), fin = i => (tb ? r.score[i] : M.setsWon[i]);
    const bug = UI.bigbug([{ name: 'Scout', scout: true, sets: done(0), cell: fin(0), on: r.won }, { name: opp, sets: done(1), cell: fin(1), on: !r.won }],
      { label: `Scout ${tb ? r.score.join('-') : r.sets.join(', ')} ${r.oppName}` });
    const el = UI.el('<div style="display:flex;flex-direction:column;gap:12px"></div>');
    if (G.matchPB && G.matchPB.status === 'best') el.append(UI.el(`<p class="mms-kicker" style="color:var(--mms-ink-2);display:flex;gap:8px;align-items:center">${MMStudiosBests.chip(G.matchPB)}<span>Your best against ${esc(opp)} here</span></p>`)); // beat the old best (DEPTH.md section 8)
    el.append(bug, UI.el(`<div class="mms-dots" aria-hidden="true">${r.log.slice(-40).map(x => `<i class="${x === 0 ? 'on' : ''}"></i>`).join('')}</div>`),
      UI.el(`<p class="mms-kicker" style="color:var(--mms-ink-2)">${[plural(st.winners, 'winner'), plural(st.errors, 'error'), plural(st.aces, 'ace'), plural(st.df, 'double fault')].join(DOT)}</p>`));
    return el;
  }
  // the match result (not the daily): the same layout as the core result, with Play again as the one orange action
  function showResult() {
    clearTimeout(G.resultT);
    const r = G.lastRec; if (!r || G.resultShown) return;
    G.paused = true; G.resultShown = true;
    if (G.cur.mode === 'daily') return showDailyResult(r);
    if (G.tourRes) return showTourResult(r);
    if (G.eventRes) return showEventResult(r);
    const W = UI.WORDS, cur = { ...G.cur }; // the core result card, the same as a Sixes innings: Play again, then Practice and Stats
    const col = UI.resultCard($('resultMount'), { game: 'smash', kicker: `${fmtName(G.cur.format)}${DOT}${surfName(r.surface)}`, head: r.won ? 'Won' : 'Lost', panel: scorePanel(r),
      sr: `Point by point: Scout won ${r.log.filter(x => x === 0).length} of ${r.log.length} points.`, meta: [UI.assistText(r.helper), r.racquet],
      cta: { label: W.again, icon: 'again', attrs: 'data-again', onClick: () => startMatch(cur) },
      quiet: [{ label: W.practice, icon: 'practice', attrs: 'data-setup', onClick: () => { toTitle(); showScreen('practice'); } }, { label: W.stats, icon: 'you', attrs: 'data-stats', onClick: () => { toTitle(); showScreen('stats'); } }],
      onHome: () => toTitle() }).el;
    earnedRows(col);
    showScreen('result'); col.querySelector('[data-again]').focus({ preventScroll: true });
  }
  // the daily: the MM Studios result card (percentile line, streaks, share) with the scorebug as its score panel
  function showDailyResult(r) {
    showScreen('mresult');
    UI.result($('mresultMount'), { game: 'smash', rec: r, store: mstore, conn, practice: !!G.cur.daily.practice, url: C.daily.shareUrl || undefined, metaRight: `${UI.assistText(r.helper)}${r.firstDaily ? ', first daily' : ''}`, head: r.won ? 'Won' : 'Lost',
      panel: p => p.append(scorePanel(r)),
      onBoard: () => { toTitle(); showScreen('board'); }, onAgain: () => startDaily(r.key < today() ? r.key : undefined), onHome: () => toTitle() }); // an earlier day plays again as practice
    earnedRows($('mresultMount').firstElementChild); // a ranked daily's awards waited for this card
  }
  // new achievements and unlocks from this match, under the actions, so the one orange action stays in view
  function earnedRows(col) { const n = UI.earned(G.awards, { label: 'New from this match' }); if (n && col) col.querySelector('.mms-res__acts').after(n); if (TM) TM.resultLink(col, { screen: G.cur.mode === 'daily' ? 'daily result' : 'match result' }); }
  // a tour stop: the verdict, the scorebug, the three stars, and the next stop (or the stop again) as the one orange action
  function showTourResult(r) {
    const T = G.tourRes, stop = T.stop, nx = PROG.next(), go = T.champion ? 'locker' : r.won && nx ? 'next' : 'again';
    const line = (T.gained > 0 ? `${plural(T.gained, 'new star')}.` : r.won ? 'No new stars.' : 'Win it to open the next stop.') + (T.champion ? ` Season ${T.season + 1} is open.` : T.opened ? ` ${T.opened.name} is open.` : '');
    const W = UI.WORDS; // the core result card; the stop's stars and what opened sit under the score, as in a Sixes series result
    const col = UI.resultCard($('resultMount'), { game: 'smash', kicker: `${T.season > 1 ? `Season ${T.season}${DOT}` : ''}${stopNo(stop)}${DOT}${stop.name}`, head: T.champion ? 'Champion' : r.won ? 'Won' : 'Lost',
      panel: scorePanel(r), status: `${starRows(stop, T.stars)}<p class="mms-kicker" style="color:var(--mms-ink-2)">${esc(line)}</p>`,
      sr: `Point by point: Scout won ${r.log.filter(x => x === 0).length} of ${r.log.length} points.`,
      cta: { label: go === 'locker' ? 'See the locker' : go === 'next' ? 'Next stop' : W.again, icon: go === 'again' ? 'again' : 'next', attrs: 'data-again',
        onClick: () => { if (go === 'locker') { toTitle(); openTour('locker'); } else if (go === 'next') stopSheet(nx); else startTour(stop); } },
      quiet: [{ label: 'Tour', icon: 'trophy', attrs: 'data-tour', onClick: () => { toTitle(); openTour('tour'); } }, { label: W.stats, icon: 'you', attrs: 'data-stats', onClick: () => { toTitle(); showScreen('stats'); } }],
      onHome: () => toTitle() }).el;
    earnedRows(col);
    showScreen('result'); col.querySelector('[data-again]').focus({ preventScroll: true });
  }
  // the drill result: the score, the stars, ball by ball, and the way on to the next drill
  function showDrillResult() {
    if (!G.drillDone || !G.drillId) return;
    const id = G.drillId, dr = G.drill, n = starsFor(dr.ok), best = drillBest()[id], nextId = drillKeys[(drillKeys.indexOf(id) + 1) % drillKeys.length];
    const need = C.drillStars.find(t => dr.ok < t);
    G.paused = true;
    const col = UI.resultCard($('drillMount'), { game: 'smash', kicker: `Drill${DOT}${drillName(id)}`, head: `${dr.ok} of ${C.drillBalls}`, // the core result card, as every result
      panel: `<div style="display:flex;flex-direction:column;gap:14px;align-items:flex-start">${G.drillPB && G.drillPB.status === 'best' ? MMStudiosBests.chip(G.drillPB) : ''}${stars(n, true)}
        <div class="sm-balls" role="img" aria-label="Ball by ball: ${dr.results.map(g => (g ? 'good' : 'missed')).join(', ')}">${dr.results.map(g => `<i class="${g ? 'ok' : ''}"></i>`).join('')}</div></div>`,
      status: `<p class="mms-kicker" style="color:var(--mms-ink-2)">${n === 3 ? 'Three stars' : `${need} for ${n ? 'the next star' : 'a star'}`}${DOT}Best ${best}</p>`,
      cta: { label: UI.WORDS.again, icon: 'again', attrs: 'data-again', onClick: () => againDrill() },
      quiet: [{ label: drillName(nextId), icon: 'next', attrs: `data-next aria-label="Next drill: ${esc(C.drills[nextId].label)}"`, onClick: () => startMatch({ mode: 'practice', drill: nextId }) },
        { label: 'All drills', icon: 'practice', attrs: 'data-all', onClick: () => { toTitle(); showScreen('practice'); } }],
      onHome: () => toTitle() }).el;
    if (TM) TM.resultLink(col, { screen: 'drill result' });
    showScreen('drill'); col.querySelector('[data-again]').focus({ preventScroll: true });
  }
  function againDrill() { clearTimeout(G.drillT); restartDrill(); hideMenu(); }
  function advance() {
    if (G.over || G.drillDone || G.endsAnim) return;
    const old = G.S; newPoint();
    if (G.pendingEnds) { G.pendingEnds = false; G.endsAnim = { t0: performance.now(), dur: 2800, H0: { x: old.pl.H.x, y: old.pl.H.y }, O0: { x: old.pl.O.x, y: old.pl.O.y } }; if (G.audio) G.audio.crowd(0.35); }
  }
  function restartDrill() { G.drill = { n: 0, ok: 0, results: [] }; G.drillDone = false; G.pointNo = 0; COACH.begin(G.drillId, false); tmStart(); newPoint(); }

  // ---------- camera ----------
  const CAMS = [
    { name: 'Broadcast', pos: () => Cam.broadcast(K).pos, tgt: () => { const t = Cam.broadcast(K).tgt.slice(), n = nearShift(); t[0] += n[0]; t[1] -= n[1]; return t; }, fov: Cam.broadcast(K).fov }, /* camera.js: the guided match tests its layout on this view; it tilts down only while the near player is deep (deepNear) */
    { name: 'Follow', pos: () => { const H = G.S.pl.H; return [H.x * (G.camAsp < 1 ? 0.85 : 0.55), H.y - 6.5, 3.4]; }, /* a tall screen follows him across more (he left its narrow frame in 28 percent of a rally) */ tgt: () => { const H = G.S.pl.H; return [H.x * (G.camAsp < 1 ? 0.6 : 0.25), H.y + 15, 0.4]; }, fov: 58 },
    { name: 'Low', pos: () => [0, -K.L - 11.5, 2.9], tgt: () => [0, 5, 0.9], fov: 58 }, // 6 m further back: Scout was out of frame in 40 percent of a rally (56 in a lob) behind his baseline
    { name: 'Side', pos: () => [31, 0, 7.5], tgt: () => [0, 0, 0.6], fov: 46 }, // further out: a player deep behind a baseline on the near side left the frame
    { name: 'Top', pos: () => [0, -0.01, 44], tgt: () => [0, 0, 0], fov: 52, up: [0, 1, 0] } // wider: players behind the baselines were out of frame in 27 percent of a rally
  ];
  // nearShift: the near player more than 1 m behind his baseline (a clay moonballer stands 6 m back): the Broadcast view aims 1.5 m nearer per metre, eased
  // over 0.6 s, so his feet stay in frame (camera QA 2026-10-29: Scout was out of frame in 40 percent of a clay rally)
  // and on a tall screen (about 50 deg across) a near player more than 4 m wide: the aim pans toward him (he chased a wide ball to 8 m)
  function nearShift() { const S = G.S, now = performance.now(), b = G.bDeep || (G.bDeep = { v: 0, x: 0, t: now }), P = S ? (S.pl.H.y < S.pl.O.y ? S.pl.H : S.pl.O) : null;
    const d = P ? 1.5 * Math.max(0, -P.y - K.L - 1) : 0, /* 6 m back: the aim 7.7 m nearer, 8 deg lower; the far player's head stays in frame */ x = P && G.camAsp < 1 ? Math.sign(P.x) * 1.6 * Math.max(0, Math.abs(P.x) - 4) : 0; /* 8 m wide: the aim 6.4 m across, a 12 deg pan; the far player stays in frame */
    const e = Math.min(0.1, Math.max(0, now - b.t) / 1000); b.v += (d - b.v) * (1 - Math.exp(-e / 0.6)); b.x += (x - b.x) * (1 - Math.exp(-e / 0.35)); b.t = now; return [b.x, b.v]; } // the pan eases faster (0.35 s): a chase out wide lasts about a second
  let V = null;
  function setCam(W, H) {
    G.camAsp = W / H; const c = CAMS[G.cam], up = c.up || [0, 0, 1], th = G.orbit, ro = q => [q[0] * Math.cos(th) - q[1] * Math.sin(th), q[0] * Math.sin(th) + q[1] * Math.cos(th), q[2]];
    let p = ro(c.pos()), t = ro(c.tgt()); const sh = G.a11y.reduceMotion ? 0 : G.vis.shake; if (sh > 0.001) { p[0] += (Math.random() - 0.5) * sh * 4; p[2] += (Math.random() - 0.5) * sh * 3; }
    if (G.a11y.reduceMotion && G.cam === 1 && !G.endsAnim) { // Reduce motion: the Follow camera eases after Scout (about 0.4 s) instead of moving with every step
      const now = performance.now(), C0 = G.calm, k = C0 && now - C0.t < 250 ? 1 - Math.exp(-(now - C0.t) / 400) : 1;
      if (C0 && k < 1) { p = p.map((v, i) => C0.p[i] + (v - C0.p[i]) * k); t = t.map((v, i) => C0.t3[i] + (v - C0.t3[i]) * k); }
      G.calm = { t: now, p, t3: t }; } else G.calm = null;
    V = Cam.view(p, t, up, c.fov, W, H); // portrait phones widen the view so the court fits (camera.js)
  }
  const proj = (x, y, z) => Cam.project(V, x, y, z);
  const scale = (zc, m) => V.focal * m / zc;

  // ---------- drawing helpers ----------
  function poly(pts, fill, stroke, lw) {
    const P = pts.map(p => proj(p[0], p[1], p[2] || 0)); if (P.some(p => !p)) return;
    ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }
  function line(x0, y0, x1, y1, w, col) { // ground line as a thin quad
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), nx = -dy / l * w / 2, ny = dx / l * w / 2;
    poly([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]], col);
  }
  function ellipseG(x, y, rx, col, z) { // ellipse lying on the ground
    const P = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; P.push([x + Math.cos(a) * rx, y + Math.sin(a) * rx, z || 0.001]); } poly(P, col);
  }
  function ringG(x, y, rad, col, lw) {
    const P = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI * 2; const p = proj(x + Math.cos(a) * rad, y + Math.sin(a) * rad, 0.01); if (!p) return; P.push(p); }
    ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.strokeStyle = col; ctx.lineWidth = lw || 2; ctx.stroke();
  }
  // the phase ring in 2D: a cream edge under the colour (3:1 on every court), and for FOOTWORK four marks round the ring
  function phaseRing2D(x, y, fw) {
    const hc = G.a11y.highContrast, w = hc ? 4 : 2.5;
    if (hc) ringG(x, y, 0.55, HC.halo, w + 5);
    ringG(x, y, 0.55, HC.edge, w + 2); ringG(x, y, 0.55, fw ? HC.footwork : HC.position, w);
    if (fw) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, p0 = proj(x + Math.cos(a) * 0.62, y + Math.sin(a) * 0.62, 0.01), p1 = proj(x + Math.cos(a) * 0.82, y + Math.sin(a) * 0.82, 0.01);
      if (p0 && p1) { ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.strokeStyle = HC.edge; ctx.lineWidth = w + 3; ctx.stroke(); ctx.strokeStyle = HC.footwork; ctx.lineWidth = w + 1; ctx.stroke(); } }
  }
  // Hawk-Eye style marks of the last three bounces: a cream mark with a dark edge (3:1 on every court). On clay the venue draws real
  // ball marks, so the overlay shows there only with the high-contrast HUD; the marks are one colour, so nothing rests on colour
  function hawkMarks(S) {
    const hc = G.a11y.highContrast; if ((C.surfaces[G.cur.surface].base || G.cur.surface) === 'clay' && !hc) return;
    for (const e of S.log.filter(e => e.type === 'bounce').slice(-3)) { ellipseG(e.x, e.y, 0.085, hc ? HC.halo : 'rgba(10,8,5,0.55)'); ellipseG(e.x, e.y, 0.06, hc ? HC.mark : 'rgba(242,235,232,0.8)'); }
  }
  // text that sits on the scene with no plate: a dark outline round each letter keeps it readable on any venue
  function halo(t, x, y, col) {
    ctx.lineJoin = 'round'; ctx.lineWidth = G.a11y.highContrast ? 5 : 3.5; ctx.strokeStyle = HC.halo; ctx.strokeText(t, x, y);
    ctx.fillStyle = col; ctx.fillText(t, x, y);
  }

  // stadium: stands with a crowd, end boards, a scoreboard and the umpire's chair. They turn with the ends (phi), the court does not.
  const BOARDS = ['SCOUT SMASH', 'EARS UP', 'SWEET SPOT', 'FOLLOW THE RABBIT', 'DAILY TIEBREAK', 'MM STUDIOS'];
  function drawProps(S, now) {
    const phi = G.ends ? -1 : 1, R = q => [q[0] * phi, q[1] * phi, q[2] || 0], polyR = (pts, f) => poly(pts.map(R), f);
    const fx = K.fenceX, fy = K.fenceY, ex = Math.min(1, 0.2 + G.rally / 10);
    for (const s0 of [-1, 1]) { // side stands
      const side = s0 * phi; if (Math.sign(V.p[0]) === side && Math.abs(V.p[0]) > fx) continue;
      const x0 = s0 * (fx + 0.2), x1 = s0 * (fx + 8);
      polyR([[x0 + s0 * 0.4, -17, 1.1], [x0 + s0 * 0.4, 17, 1.1], [x1, 17, 6.6], [x1, -17, 6.6]], '#2a2420');
      for (const d of crowdDots) { if (d.side !== s0) continue; const jig = Math.max(0, Math.sin(now / 90 + d.ph)) * 0.08 * ex;
        const q = R([x0 + s0 * (0.7 + d.u * 7), d.y, 1.35 + d.u * 5.1 + jig]), pp = proj(q[0], q[1], q[2]); if (!pp) continue; ctx.fillStyle = d.col; ctx.beginPath(); ctx.arc(pp[0], pp[1], Math.max(1, scale(pp[2], 0.13)), 0, 7); ctx.fill(); }
      polyR([[x0, -17, 0], [x0, 17, 0], [x0, 17, 1.0], [x0, -17, 1.0]], '#3b302a');
    }
    for (const e0 of [-1, 1]) { // end stands, boards and (one end only) the scoreboard
      const endW = e0 * phi; if (Math.sign(V.p[1]) === endW && Math.abs(V.p[1]) > fy - 1) continue;
      const y0 = e0 * (fy + 0.1), y1 = e0 * (fy + 7);
      polyR([[-16, y0 + e0 * 0.4, 1.1], [16, y0 + e0 * 0.4, 1.1], [16, y1, 6.2], [-16, y1, 6.2]], '#2a2420');
      for (const d of endDots) { if (d.end !== e0) continue; const jig = Math.max(0, Math.sin(now / 90 + d.ph)) * 0.08 * ex;
        const q = R([d.x, y0 + e0 * (0.7 + d.u * 6.1), 1.35 + d.u * 4.7 + jig]), pp = proj(q[0], q[1], q[2]); if (!pp) continue; ctx.fillStyle = d.col; ctx.beginPath(); ctx.arc(pp[0], pp[1], Math.max(1, scale(pp[2], 0.13)), 0, 7); ctx.fill(); }
      for (let i = 0; i < 6; i++) { const xa = -9 + i * 3, col = e0 > 0 ? (i % 2 ? '#FF5408' : '#d9480a') : (i % 2 ? '#3a2a1e' : '#2a1d14');
        polyR([[xa, y0, 0], [xa + 3, y0, 0], [xa + 3, y0, 0.95], [xa, y0, 0.95]], col);
        const c = R([xa + 1.5, y0, 0.45]), pc = proj(c[0], c[1], c[2]), pa = proj(...R([xa + 0.15, y0, 0.45])), pb = proj(...R([xa + 2.85, y0, 0.45]));
        if (pc && pa && pb) { const txt = BOARDS[(i + (e0 > 0 ? 0 : 3)) % 6], maxW = Math.abs(pb[0] - pa[0]); let fs = Math.min(22, scale(pc[2], 0.42)); ctx.font = `700 ${fs}px system-ui`; const tw = ctx.measureText(txt).width; if (tw > maxW) fs *= maxW / tw;
          if (fs > 4) { ctx.font = `700 ${fs}px system-ui`; ctx.fillStyle = e0 > 0 ? '#F2EBE8' : '#FF5408'; ctx.textAlign = 'center'; ctx.fillText(txt, pc[0], pc[1] + fs * 0.35); ctx.textAlign = 'left'; } }
      }
      if (e0 > 0) { const yb = e0 * (fy + 3.5); polyR([[-4, yb, 6.6], [4, yb, 6.6], [4, yb, 9.4], [-4, yb, 9.4]], '#0A0805');
        const c = R([0, yb, 8.0]), pc = proj(c[0], c[1], c[2]); if (pc && G.match) { const L = Sc.label(G.match, ['SCOUT', oppName().split(' ').pop().toUpperCase()]), fs = Math.min(18, scale(pc[2], 0.55));
          if (fs > 5) { ctx.textAlign = 'center'; ctx.fillStyle = '#FF5408'; ctx.font = `700 ${fs}px system-ui`; ctx.fillText(`SCOUT ${L.games[0]}  ${L.pts[0] || '-'} : ${L.pts[1] || '-'}  ${L.games[1]} ${oppName().split(' ').pop().toUpperCase()}`, pc[0], pc[1]); ctx.textAlign = 'left'; } } }
    }
    // umpire's chair at the net, beside the court
    const ux = K.WD + 1.3, legs = [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]];
    for (const [a, b] of legs) { const p0 = R([ux + a, b, 0]), p1 = R([ux + a * 0.6, b * 0.6, 1.9]), q0 = proj(...p0), q1 = proj(...p1); if (q0 && q1) { ctx.strokeStyle = '#6f6660'; ctx.lineWidth = Math.max(1, scale(q0[2], 0.05)); ctx.beginPath(); ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.stroke(); } }
    polyR([[ux - 0.35, -0.35, 1.9], [ux + 0.35, -0.35, 1.9], [ux + 0.35, 0.35, 1.9], [ux - 0.35, 0.35, 1.9]], '#4a403a');
    const u0 = proj(...R([ux, 0, 2.0])), u1 = proj(...R([ux, 0, 2.7])), uh = proj(...R([ux, 0, 2.9]));
    if (u0 && u1 && uh) { ctx.lineCap = 'round'; ctx.strokeStyle = '#9b948e'; ctx.lineWidth = scale(u1[2], 0.4); ctx.beginPath(); ctx.moveTo(u0[0], u0[1]); ctx.lineTo(u1[0], u1[1]); ctx.stroke(); ctx.fillStyle = '#9b948e'; ctx.beginPath(); ctx.arc(uh[0], uh[1], scale(uh[2], 0.17), 0, 7); ctx.fill();
      for (const s1 of [-1, 1]) { const e1 = proj(...R([ux, s1 * 0.07, 3.0])), e2 = proj(...R([ux, s1 * 0.13, 3.35])); if (e1 && e2) { ctx.lineWidth = scale(e2[2], 0.07); ctx.beginPath(); ctx.moveTo(e1[0], e1[1]); ctx.lineTo(e2[0], e2[1]); ctx.stroke(); } } }
  }

  function drawCourt(sf) {
    poly([[-22, -32], [22, -32], [22, 32], [-22, 32]], sf.surround);
    poly([[-K.WD - 0.05, -K.L - 0.05], [K.WD + 0.05, -K.L - 0.05], [K.WD + 0.05, K.L + 0.05], [-K.WD - 0.05, K.L + 0.05]], sf.court);
    const lc = sf.line, w = 0.05, L = K.L, W = K.W, WD = K.WD, sv = K.svc;
    for (const s of [-1, 1]) { line(-WD, s * L, WD, s * L, w * 2, lc); line(s * WD, -L, s * WD, L, w, lc); line(s * W, -L, s * W, L, w, lc); line(-W, s * sv, W, s * sv, w, lc); line(0, s * L, 0, s * (L - 0.1), w, lc); }
    line(0, -sv, 0, sv, w, lc);
  }
  function drawNet() {
    const P = 6.4, h = Ph.netH, pts = [];
    const W0 = G.vis.net, tn = W0 ? (performance.now() - W0.t0) / 1000 : 9, wob = x => (W0 && tn < 1.2 ? W0.amp * W0.dir * Math.exp(-((x - W0.x0) ** 2) / 1.5) * Math.exp(-tn * 4) * Math.sin(tn * 30) : 0);
    for (let i = 0; i <= 20; i++) { const x = -P + i / 20 * 2 * P; pts.push([x, wob(x), Math.abs(x) > K.stickX ? K.postH : h(C, x)]); }
    poly([[-P, 0, 0], [P, 0, 0], ...pts.slice().reverse()], 'rgba(20,18,16,0.55)');
    const T = pts.map(p => proj(...p)); if (T.every(Boolean)) { ctx.beginPath(); T.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.strokeStyle = '#f4f1e8'; ctx.lineWidth = Math.max(1.5, scale(T[10][2], 0.05)); ctx.stroke(); }
    for (const x of [-P, P, -K.stickX, K.stickX]) { const a = proj(x, 0, 0), b = proj(x, 0, x === P || x === -P ? K.postH : K.postH); if (a && b) { ctx.strokeStyle = '#d8d2c8'; ctx.lineWidth = Math.max(1, scale(a[2], 0.06)); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); } }
  }

  function racquetPose(P, S) {
    const A = P.anim, sw = P.swing; let u = null, serve = false, fore = true;
    if (sw && S.tick >= sw.tick) { u = (S.tick - sw.tick) / (sw.dur * HZ); serve = !!sw.serve; fore = P.plan ? P.plan.fore : true; }
    else if (A && S.tick - A.tick < (A.dur + 0.5) * HZ) { u = (S.tick - A.tick) / (A.dur * HZ); serve = !!A.serve; fore = A.fore !== false; }
    return { u, serve, fore };
  }
  function drawPlayer(P0, S, col, dark, sel, ov, overlayOnly) {
    const P = ov ? { ...P0, ...ov } : P0, vis = G.vis[P0.who], now = performance.now();
    const base = proj(P.x, P.y, 0); if (!base) return;
    if (!overlayOnly) ellipseG(P.x, P.y, 0.42, 'rgba(0,0,0,0.25)'); // in 3D the renderer draws the shadow under the model
    if (P.who === 'H' && !ov) { // phase ring: blue = POSITION (WASD moves you), orange = FOOTWORK (WASD sets the stroke)
      const srv = S.server === 'H' && (S.phase === 'ready' || S.phase === 'toss'), fw = Sim.footworkPhase(S, P) || srv;
      // the colour is not the only cue: FOOTWORK adds four marks round the ring, and a cream edge keeps it 3:1 on every court (ACCESSIBILITY.md)
      if (overlayOnly) { G.vis.ringH = fw ? HC.footwork : HC.position; G.vis.ringFw = fw; G.vis.ringHC = G.a11y.highContrast; } // in 3D the ring lies on the court under Scout, so it never covers him
      else phaseRing2D(P.x, P.y, fw);
      if (S.guides.path || srv) { const stance = P.plan && (P.stanceDir || Math.abs(P.shuffle) > 0.05) ? ((P.stanceDir || Math.sign(P.shuffle)) === (Math.sign(P.plan.cx - P.x) || 1) ? 'CLOSED' : 'OPEN') : '';
          const tag = srv ? 'SERVE · ' + (P.serveFoot ? P.serveFoot.toUpperCase() : G.touch ? (S.phase === 'ready' ? 'pad: sideways walk · up flat · down kick' : 'flick the pad sideways: slice') : S.phase === 'ready' ? 'A/D walk · W flat · S kick' : 'W flat · S kick · A/D slice') : fw ? ['FOOTWORK', P.fwd === 'in' ? 'IN' : P.fwd === 'back' ? 'BACK' : '', stance, Math.abs(P.shuffle) > 0.05 ? 'RUN ROUND' : '', P.plan && !Sim.earlyFoot(S, P) ? 'SET' : ''].filter(Boolean).join(' · ') : (S.phase === 'play' || S.phase === 'ready' || S.phase === 'toss') ? 'POSITION' : '';
        if (tag) { ctx.font = `600 ${Math.round((G.touch ? 12 : 11) * G.a11y.textScale)}px ${UIF}`; ctx.textAlign = 'center'; const tw2 = ctx.measureText(tag).width / 2 + 8; halo(tag, Math.max(tw2, Math.min(vw() - tw2, base[0])), base[1] + 22 * G.a11y.textScale, fw ? HC.footwork : HC.position); ctx.textAlign = 'left'; } }
    }
    if (overlayOnly) return; // the 3D renderer draws the body
    if (S.tick < P.downUntil && S.tick > P.diveUntil && P.diveUntil >= 0) { // on the floor after a dive
      const sgn = P.diveDir === 'a' ? -1 : P.diveDir === 'd' ? 1 : 0, a = proj(P.x, P.y, 0.15), b = proj(P.x + sgn * 1.3 * P.f, P.y + (sgn ? 0 : P.f * 1.3), 0.2);
      if (a && b) { ctx.lineCap = 'round'; ctx.strokeStyle = col; ctx.lineWidth = scale(a[2], 0.46); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
      return;
    }
    const right = [P.f, 0], fwd = [0, P.f];
    const sp = Math.hypot(P.vx, P.vy), mood = G.vis.mood[P0.who], mt = mood ? (now - mood.t0) / 1000 : 9;
    const hopT = (now - vis.hopT) / 1000, hop = hopT < 0.2 ? 0.1 * Math.sin(Math.PI * hopT / 0.2) : 0;
    const cele = mood && mood.v > 0 && mt < 1.3 ? Math.abs(Math.sin(mt * 10)) * 0.13 : 0, droop = mood && mood.v < 0 && mt < 1.6 ? 1 : 0;
    const bz = Math.abs(Math.sin(vis.ph)) * 0.05 * Math.min(1, sp / 4) + hop + cele - droop * 0.04;
    const lean = [P.vx * 0.035, P.vy * 0.035];
    const pz = (z, dxl, dyl) => { const k = Math.max(0, (z - 0.3) / 1.3); return proj(P.x + right[0] * dxl + fwd[0] * dyl + lean[0] * k, P.y + right[1] * dxl + fwd[1] * dyl + lean[1] * k, z + bz); };
    // legs: a stride along the direction of travel, feet apart when still
    const dir = sp > 0.3 ? [P.vx / sp, P.vy / sp] : null, st = Math.sin(vis.ph) * 0.24 * Math.min(1, sp / 3);
    for (const s1 of [-1, 1]) { const hip = pz(0.32, s1 * 0.1, 0); const fx2 = dir ? P.x + dir[0] * st * s1 + right[0] * s1 * 0.1 : P.x + right[0] * s1 * 0.15, fy2 = dir ? P.y + dir[1] * st * s1 + right[1] * s1 * 0.1 : P.y + right[1] * s1 * 0.15;
      const foot = proj(fx2, fy2, 0.03 + (dir ? Math.max(0, Math.sin(vis.ph) * s1) * 0.06 : 0) + hop + cele); if (hip && foot) { ctx.lineCap = 'round'; ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1.5, scale(hip[2], 0.1)); ctx.beginPath(); ctx.moveTo(hip[0], hip[1]); ctx.lineTo(foot[0], foot[1]); ctx.stroke(); } }
    // body capsule and head, with rabbit ears on springs (it is Scout, after all)
    const b0 = pz(0.35, 0, 0), b1 = pz(1.2, 0, 0), hd = pz(1.45 - droop * 0.05, 0, droop * 0.04); if (!b0 || !b1 || !hd) return;
    const bw = scale(b1[2], 0.46);
    ctx.lineCap = 'round'; ctx.strokeStyle = col; ctx.lineWidth = bw; ctx.beginPath(); ctx.moveTo(b0[0], b0[1]); ctx.lineTo(b1[0], b1[1]); ctx.stroke();
    vis.ears.forEach((E, i) => { const s1 = i ? 1 : -1, L = 0.42, a = E.a + s1 * 0.14, e0 = pz(1.6 - droop * 0.05, s1 * 0.08, 0), e1 = pz(1.6 - droop * 0.05 + Math.cos(a) * L, s1 * 0.08 + Math.sin(a) * L, -0.05);
      if (e0 && e1) { ctx.lineWidth = scale(e1[2], 0.09); ctx.beginPath(); ctx.moveTo(e0[0], e0[1]); ctx.lineTo(e1[0], e1[1]); ctx.stroke(); } });
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(hd[0], hd[1], scale(hd[2], 0.2), 0, Math.PI * 2); ctx.fill();
    // racquet
    const R = ov ? { u: null } : racquetPose(P, S), side = (R.fore ? 1 : -1) * P.hand;
    let hand, head;
    if (R.serve && R.u != null) { const u = Math.min(1.4, Math.max(0, R.u)); const zh = 1.0 + 1.75 * Math.sin(Math.min(1, u) * Math.PI / 2); hand = [P.hand * 0.25, 0.15, 1.5 + 0.6 * Math.min(1, u)]; head = [P.hand * 0.25, 0.35 + 0.4 * (u > 1 ? u - 1 : 0), zh]; }
    else {
      let a; if (R.u == null) a = -0.35; else { const u = Math.max(0, R.u); a = u <= 1 ? -1.9 + 2.0 * u : Math.min(1.9, 0.1 + 1.8 * (u - 1) / 0.4); }
      hand = [side * 0.3, 0.1, 1.0]; head = [side * 0.3 + side * 0.62 * Math.cos(a), 0.1 + 0.62 * Math.sin(a), 1.0 + (R.u == null ? 0.1 : 0)];
    }
    const h0 = pz(hand[2], hand[0], hand[1]), h1 = pz(head[2], head[0], head[1]);
    if (h1 && R.u != null && R.u >= 0 && R.u <= 1.35 && !ov) { vis.trail.push([h1[0], h1[1]]); if (vis.trail.length > 12) vis.trail.shift(); } else if (R.u == null || R.u > 1.6) vis.trail.length = 0;
    for (let i = 1; i < vis.trail.length; i++) { const a = vis.trail[i - 1], b = vis.trail[i]; ctx.strokeStyle = `rgba(255,255,255,${(i / vis.trail.length * 0.45).toFixed(2)})`; ctx.lineWidth = Math.max(1, i * 0.6); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    if (h0 && h1) { ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1.5, scale(h1[2], 0.035)); ctx.beginPath(); ctx.moveTo(h0[0], h0[1]); ctx.lineTo(h1[0], h1[1]); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(h1[0], h1[1], scale(h1[2], 0.15), scale(h1[2], 0.12), 0, 0, Math.PI * 2); ctx.stroke(); }
    if (sel) { ctx.fillStyle = col; ctx.font = '600 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText(sel, hd[0], hd[1] - scale(hd[2], 0.8)); ctx.textAlign = 'left'; }
  }
  function drawBall(B) {
    ellipseG(B.x, B.y, 0.05 + Math.min(0.08, B.z * 0.02), 'rgba(0,0,0,' + Math.max(0.12, 0.42 - B.z * 0.08).toFixed(2) + ')');
    for (let i = 0; i < G.trail.length; i++) { const t = G.trail[i], p = proj(t[0], t[1], t[2]); if (!p) continue; ctx.fillStyle = `rgba(222,245,90,${(i / G.trail.length * 0.35).toFixed(2)})`; ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(1, scale(p[2], 0.03)), 0, Math.PI * 2); ctx.fill(); }
    const p = proj(B.x, B.y, B.z); if (!p) return;
    const r = Math.max(2.5, scale(p[2], 0.07)), sq = G.vis.squash && performance.now() - G.vis.squash < 70 ? 1 : 0;
    ctx.fillStyle = '#e2f55a'; ctx.strokeStyle = '#6f7a20'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(p[0], p[1] + sq * r * 0.3, r * (1 + 0.35 * sq), r * (1 - 0.4 * sq), 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  // ---------- guides ----------
  function updatePath(S) {
    const key = S.lastHitTick + ':' + S.cord + ':' + S.phase;
    if (S.phase !== 'play' || S.lastHitter !== 'O') { G.path = null; G.pathKey = key; return; }
    if (key === G.pathKey) return;
    G.pathKey = key; G.path = Ph.flight(C, S.ball, S.sf, { maxBounces: 2, maxT: 4, every: 4 });
  }
  function drawGuides(S) {
    const g = S.guides, H = S.pl.H;
    if (G.path && (g.path || g.bounce)) {
      if (g.path) { ctx.setLineDash([3, 6]); ctx.strokeStyle = 'rgba(226,245,90,0.55)'; ctx.lineWidth = 2; ctx.beginPath(); let first = true; for (const q of G.path.pts) { const p = proj(q[1], q[2], q[3]); if (!p) continue; if (first) { ctx.moveTo(p[0], p[1]); first = false; } else ctx.lineTo(p[0], p[1]); } ctx.stroke(); ctx.setLineDash([]); }
      const b = G.path.events.find(e => e.type === 'bounce'); if (b) ringG(b.x, b.y, 0.22, 'rgba(226,245,90,0.85)', 2);
    }
    if (H.plan && S.phase === 'play' && S.lastHitter === 'O' && g.path) {
      const pl = H.plan; ringG(pl.cx, pl.cy, 0.3, 'rgba(255,84,8,0.9)', 2);
      const a = proj(pl.cx, pl.cy, 0.01), b = proj(pl.cx, pl.cy, pl.cz); if (a && b) { ctx.strokeStyle = 'rgba(255,84,8,0.6)'; ctx.setLineDash([2, 3]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
        ctx.font = `${Math.round(11 * G.a11y.textScale)}px ${UIF}`; halo('contact ' + pl.cz.toFixed(1) + ' m', b[0] + 8, b[1], HC.footwork); }
    }
    // timing ring: shrinks onto the ball; release when it turns green
    if (g.ring && S.ball) {
      let ticksLeft = null; const power = currentPower();
      if (S.phase === 'play' && S.lastHitter === 'O' && H.plan && !H.swing) ticksLeft = H.plan.tick - Math.round(Sim.swingDur(S, H, power) * HZ) - S.tick;
      if (S.phase === 'toss' && S.server === 'H' && !H.swing) { const s = C.serve, B = S.ball, t = (B.vz + Math.sqrt(Math.max(0, B.vz * B.vz - 2 * C.g * (s.contactZ - B.z)))) / C.g; ticksLeft = Math.round(t * HZ) - Math.round(s.swingDur * S.kit.pickup * HZ); }
      if (ticksLeft != null && ticksLeft > -40) {
        const p = proj(S.ball.x, S.ball.y, S.ball.z); if (p) { const near = Math.abs(ticksLeft) <= 6, late = !near && ticksLeft < 0, r = Math.max(6, Math.min(44, 6 + ticksLeft * 0.45)), hc = G.a11y.highContrast;
          // three states with a shape each, not only a colour: a thin cream ring, a thick double ring (let go now), a dashed ring (late)
          const w = (near ? 3.5 : 2) + (hc ? 1.5 : 0), circ = rad => { ctx.beginPath(); ctx.arc(p[0], p[1], rad, 0, Math.PI * 2); };
          if (late) ctx.setLineDash([5, 4]);
          circ(r); ctx.strokeStyle = 'rgba(10,8,5,0.8)'; ctx.lineWidth = w + 3; ctx.stroke(); ctx.strokeStyle = near ? HC.go : late ? HC.late : HC.idle; ctx.lineWidth = w; ctx.stroke();
          if (near) { circ(r + 6); ctx.strokeStyle = 'rgba(10,8,5,0.8)'; ctx.lineWidth = w + 1; ctx.stroke(); ctx.strokeStyle = HC.go; ctx.lineWidth = w - 1; ctx.stroke(); }
          ctx.setLineDash([]); }
      }
    }
  }
  function currentPower() {
    if (G.charge) return Math.min(1, 0.2 + (performance.now() - G.charge.t) / 600);
    if (G.drag) { const sc = Math.min(vw(), vh()) / 700; return Math.max(0.15, Math.min(1, Math.hypot(G.drag.x - G.drag.x0, G.drag.y - G.drag.y0) / (230 * sc))); }
    return 0.7;
  }
  function drawAim(S) {
    const D = G.drag; if (!D || !S) return;
    const dx = D.x - D.x0, dy = D.y - D.y0, len = Math.hypot(dx, dy); if (len < 6) return;
    ctx.strokeStyle = 'rgba(255,84,8,0.85)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(D.x0, D.y0); ctx.lineTo(D.x, D.y); ctx.stroke();
    ctx.fillStyle = 'rgba(255,84,8,0.85)'; ctx.beginPath(); ctx.arc(D.x0, D.y0, 4, 0, Math.PI * 2); ctx.fill();
    const sc = Math.min(vw(), vh()) / 700, ang = Math.atan2(dx, -dy), ax = Math.max(-1, Math.min(1, ang / (45 * Math.PI / 180))), p = Math.max(0.15, Math.min(1, len / (230 * sc)));
    let tx, ty;
    if (serving()) { const sgn = (S.side === 'deuce' ? 1 : -1) * S.pl.O.f; tx = sgn * K.W / 2 + ax * (K.W / 2 - 0.35); ty = K.svc - 0.9; }
    else { tx = ax * (K.W - C.ai.aimMargin); ty = K.L - (C.hit.depthMargin[0] + (C.hit.depthMargin[1] - C.hit.depthMargin[0]) * p); }
    ringG(tx, ty, 0.35, 'rgba(255,84,8,0.9)', 2);
    const label = serving() ? (G.shift ? 'slice serve' : 'flat serve (flick up = kick)') : dragShape(D, G.shift, false).label;
    ctx.font = `${Math.round(12 * G.a11y.textScale)}px ${UIF}`; halo(Math.round(p * 100) + '% pace · ' + label, D.x + 10, D.y - 8, COL.cream);
  }

  // ---------- HUD ----------
  // MM Studios broadcast graphics: dark rounded plates, the HUD face (Barlow Condensed) for the score and the calls, Inter for words.
  // Scout is the one orange. The Cam, Sound and Pause buttons are DOM (index.html, 44 px); on a narrow screen they stand in a column
  // at the right edge, and everything here keeps clear of them.
  // the scorebug numbers are shared with Sixes (MMStudiosUI.BUG, core/CORE.md "The scorebug")
  const BUG = UI.BUG || { plate: 'rgba(10,8,5,0.86)', line: 'rgba(242,235,232,0.14)', divider: 'rgba(242,235,232,0.1)', radius: 10, cellRadius: 7, tagRadius: 8, lineWidth: 1,
    cream: '#F2EBE8', brown: '#0A0805', orange: '#FF5408', ink2: '#C2BAB8', ink3: '#877A78', font: '"MMS HUD", "Barlow Condensed", "Arial Narrow", sans-serif', tagFont: '"MMS Inter", Inter, system-ui, sans-serif' };
  const HUDF = BUG.font, UIF = BUG.tagFont;
  const COL = { orange: BUG.orange, cream: BUG.cream, ink2: BUG.ink2, ink3: BUG.ink3, brown: BUG.brown, ball: '#e2f55a', good: '#6CBFA0', bad: '#E65C3B', gold: '#F5C563' };
  if (document.fonts && document.fonts.load) for (const f of [`800 20px ${HUDF}`, `600 20px ${HUDF}`, `600 14px ${UIF}`, `400 14px ${UIF}`]) document.fonts.load(f).catch(() => {});
  function rr(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }
  function plate(x, y, w, h, r, a) { const hc = G.a11y.highContrast; rr(x, y, w, h, r == null ? BUG.radius : r); ctx.fillStyle = hc ? 'rgba(10,8,5,0.96)' : a ? `rgba(10,8,5,${a})` : BUG.plate; ctx.fill(); ctx.strokeStyle = hc ? 'rgba(242,235,232,0.5)' : BUG.line; ctx.lineWidth = hc ? 1.5 : BUG.lineWidth; ctx.stroke(); } // a = a stronger or lighter plate for calls and banners; the high-contrast HUD makes them all solid
  const font = (w, px, f) => { ctx.font = `${w} ${px}px ${f || UIF}`; };
  // shrink a line to fit, then cut it with a full stop if it still does not fit
  function fitText(t, w, px, min, f, maxW) { let s = px; font(w, s, f); while (s > min && ctx.measureText(t).width > maxW) font(w, --s, f); if (ctx.measureText(t).width <= maxW) return t; let c = t; while (c.length > 2 && ctx.measureText(c + '.').width > maxW) c = c.slice(0, -1); return c + '.'; }
  function wrap(t, maxW) { const out = []; let cur = ''; for (const w of t.split(' ')) { const tst = cur ? cur + ' ' + w : w; if (ctx.measureText(tst).width > maxW && cur) { out.push(cur); cur = w; } else cur = tst; } if (cur) out.push(cur); return out; }
  let safeT = 0, safeB = 0, safeW = 0;
  function hudBox(W) { // the top-left area the boxes may use, clear of the buttons
    if (safeW !== W) { const s = $('safe'), cs = getComputedStyle(s); safeT = parseFloat(cs.paddingTop) || 0; safeB = parseFloat(cs.paddingBottom) || 0; safeW = W; }
    const narrow = W < 600, pad = narrow ? 10 : 14, btn = narrow ? 44 + 10 + 10 : 3 * 44 + 2 * 8 + 10 + 14;
    return { narrow, pad, btnW: btn, top: Math.max(pad, safeT), maxW: Math.min(narrow ? W - pad - btn : 460, W - pad * 2) };
  }
  // whose break, set or match point it is (scoring.js knows only that there is one)
  let bigKey = '', bigVal = null;
  function bigCall(M) {
    const k = M.log.length + ':' + M.sets.length; if (k === bigKey) return bigVal; bigKey = k; bigVal = null;
    for (const w of [0, 1]) { const T = JSON.parse(JSON.stringify(M)), r = Sc.point(T, w), t = r === 'match' ? 'Match point' : r === 'set' ? 'Set point' : r === 'game' && !M.tiebreak && w !== Sc.serverOf(M) ? 'Break point' : '';
      if (t) { bigVal = { text: t + ' ' + (w ? oppName().split(' ').pop() : 'Scout'), who: w }; break; } }
    return bigVal;
  }
  // the scorebug: serve ball, names, finished sets (dim), games in this set, points on a cream cell; a tag under it for the call
  function scorebug(M, B) {
    const tbo = !!M.fmt.tiebreakOnly, lab = Sc.label(M, ['Scout', oppName()]), srv = Sc.serverOf(M), done = M.winner != null;
    const px = B.narrow ? 19 : 22, rowH = B.narrow ? 28 : 32, setW = B.narrow ? 18 : 22, gW = tbo ? 0 : B.narrow ? 22 : 26, pW = B.narrow ? 40 : 48, dotW = 20, gap = 10;
    const sets = tbo ? [] : M.sets, fixedW = dotW + gap + sets.length * setW + gW + pW + 6;
    const full = oppName().toUpperCase(), short = oppName().split(' ').pop().toUpperCase();
    font(700, px, HUDF); const natural = Math.max(ctx.measureText('SCOUT').width, ctx.measureText(full).width);
    const nameW = Math.min(natural, Math.max(64, B.maxW - fixedW)), opp = ctx.measureText(full).width <= nameW ? full : short;
    const w = fixedW + nameW, h = rowH * 2 + 4, x = B.pad, y = B.top;
    plate(x, y, w, h); G.hudRect = { x, y, w, h };
    const cellX = x + w - pW - 3; rr(cellX, y + 3, pW, h - 6, BUG.cellRadius); ctx.fillStyle = COL.cream; ctx.fill(); // the points cell
    ctx.strokeStyle = BUG.divider; ctx.beginPath(); ctx.moveTo(x + 8, y + 2 + rowH); ctx.lineTo(cellX - 6, y + 2 + rowH); ctx.stroke();
    const pts = M.tiebreak ? [String(M.points[0]), String(M.points[1])] : lab.pts.map((p, i) => p || (lab.pts[1 - i] === 'AD' ? '40' : p));
    [['SCOUT', 0], [opp, 1]].forEach(([name, i]) => {
      const yb = y + 2 + rowH * i + rowH * 0.72, my = y + 2 + rowH * i + rowH / 2;
      if (srv === i && !done) { ctx.fillStyle = COL.ball; ctx.beginPath(); ctx.arc(x + 12, my, 4.5, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = i === 0 ? COL.orange : COL.cream; ctx.textAlign = 'left'; ctx.fillText(fitText(name, 700, px, 13, HUDF, nameW), x + dotW, yb);
      ctx.textAlign = 'center'; let cx = x + dotW + nameW + gap + setW / 2;
      sets.forEach(s => { font(600, px, HUDF); ctx.fillStyle = s[i] > s[1 - i] ? COL.ink2 : COL.ink3; ctx.fillText(String(s[i]), cx, yb); cx += setW; });
      if (!tbo) { font(800, px, HUDF); ctx.fillStyle = COL.cream; ctx.fillText(String(lab.games[i]), cx - setW / 2 + gW / 2, yb); }
      font(800, px, HUDF); ctx.fillStyle = COL.brown; ctx.fillText(done ? '' : pts[i], cellX + pW / 2, yb);
    });
    ctx.textAlign = 'left';
    // the tag: tiebreak, deuce or advantage, and whose big point it is
    const p = M.points, base = M.tiebreak ? (tbo ? `Tiebreak${DOT}first to ${M.fmt.tbTo || 7}` : 'Tiebreak') : p[0] >= 3 && p[1] >= 3 ? (p[0] === p[1] ? 'Deuce' : 'Advantage ' + (p[0] > p[1] ? 'Scout' : oppName().split(' ').pop())) : '';
    const big = done ? null : bigCall(M), tag = [base, big && big.text].filter(Boolean).join(DOT);
    let bottom = y + h;
    if (tag && !done) { font(600, 12, UIF); const t = tag.toUpperCase(); const tw0 = Math.min(ctx.measureText(t).width, B.maxW - 20); plate(x, bottom + 4, tw0 + 20, 24, BUG.tagRadius);
      ctx.fillStyle = big && big.who === 0 ? COL.orange : COL.cream; ctx.fillText(fitText(t, 600, 12, 10, UIF, tw0), x + 10, bottom + 20); bottom += 28; }
    return bottom;
  }
  // drill and free-practice boxes: kicker, title, lesson (wrapped), ball by ball
  function practiceBox(B) {
    const x = B.pad, y = B.top, w = B.maxW, inner = w - 24;
    if (G.drillId) {
      const D = C.drills[G.drillId], dr = G.drill, best = drillBest()[G.drillId];
      font(400, 13); const lines = wrap(tw(D.teach), inner).slice(0, 3), h = 58 + lines.length * 17 + 16;
      plate(x, y, w, h, 10);
      font(600, 11); ctx.fillStyle = COL.ink2; ctx.fillText(`DRILL${DOT}BALL ${Math.min(dr.n + 1, C.drillBalls)} OF ${C.drillBalls}`, x + 12, y + 19);
      const bw = coachBtn ? coachBtn.width() / G.a11y.textScale + 8 : 0; ctx.fillStyle = COL.cream; ctx.fillText(fitText(D.label, 600, 15, 12, UIF, inner - bw), x + 12, y + 39); // room for Show me
      if (coachBtn) coachBtn.place(!G.drillDone && !G.paused && !COACH.holding(), (x + w - 8) * G.a11y.textScale - coachBtn.width(), (y + 8) * G.a11y.textScale);
      font(400, 13); ctx.fillStyle = COL.ink2; lines.forEach((l, k) => ctx.fillText(l, x + 12, y + 58 + k * 17));
      const by = y + 58 + lines.length * 17;
      for (let i = 0; i < C.drillBalls; i++) { const r0 = dr.results[i], cx = x + 18 + i * 14; ctx.beginPath(); ctx.arc(cx, by, 4.5, 0, Math.PI * 2);
        if (r0 == null) { ctx.strokeStyle = COL.ink3; ctx.lineWidth = 1.5; ctx.stroke(); } else if (r0) { ctx.fillStyle = COL.good; ctx.fill(); } // good: a filled dot
        else { ctx.beginPath(); ctx.moveTo(cx - 3.5, by - 3.5); ctx.lineTo(cx + 3.5, by + 3.5); ctx.moveTo(cx + 3.5, by - 3.5); ctx.lineTo(cx - 3.5, by + 3.5); ctx.strokeStyle = COL.bad; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.stroke(); } } // missed: a cross, so the shape says it too
      font(600, 12); ctx.fillStyle = COL.ink2; ctx.textAlign = 'right'; ctx.fillText(`${dr.ok} good${best != null ? DOT + 'best ' + best : ''}`, x + w - 12, by + 4); ctx.textAlign = 'left';
      return y + h;
    }
    const P = G.stats.practice, h = 52; plate(x, y, Math.min(w, 300), h, 10);
    font(600, 11); ctx.fillStyle = COL.ink2; ctx.fillText(`FREE PRACTICE${DOT}FEED ${String(G.S.feedKind || '-').toUpperCase()}`, x + 12, y + 19);
    font(600, 14); ctx.fillStyle = COL.cream; ctx.fillText(fitText(`${P.good} of ${P.n} in${DOT}streak ${P.streak}${DOT}best ${P.best}`, 600, 14, 11, UIF, Math.min(w, 300) - 24), x + 12, y + 40);
    return y + h;
  }
  function hud(S, W, H) {
    const B = hudBox(W), pad = B.pad; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    const hc = G.a11y.highContrast; COL.ink2 = hc ? BUG.cream : BUG.ink2; COL.ink3 = hc ? BUG.ink2 : BUG.ink3; // the high-contrast HUD lifts the dim labels one step
    let below = B.top;
    if (G.match) below = scorebug(G.match, B); else if (!G.guided && (G.drillId || G.stats)) below = practiceBox(B);
    const cm = G.drillId && !G.drillDone && !COACH.holding() ? COACH.mode(S) : null, cplate = { plate }; // the drill's comparison card: 'full' after a ball, 'line' while the next one comes
    if (cm === 'full') below += 8 + window.SmashCoach.drawCard(ctx, COACH.last(), B.pad, below + 8, B.maxW, cplate); else if (cm === 'line') below += 8 + window.SmashCoach.drawLine(ctx, COACH.last(), B.pad, below + 8, B.maxW, cplate);
    let zone = null, near = null; // the far end of the court (camera.js), in the HUD's units: the guided match keeps its card and words out of it, so the server, the toss and the opponent's contact stay in view
    if (G.guided && G.cam === 0 && !G.orbit) { const z0 = Cam.farZone(V, K), k = G.a11y.textScale; zone = z0 && z0.map(v => v / k); const n0 = Cam.nearZone(V, K); near = n0 && n0.map(v => v / k); }
    const sv = S.server === 'H' && (S.phase === 'ready' || S.phase === 'toss'), sb = G.guided && V ? Cam.playerBox(V, S.pl.H.x, S.pl.H.y, sv ? 3.4 : 2.4) : null;
    G.guideAvoid = G.guided ? [zone, sb && sb.map(v => v / G.a11y.textScale)].filter(Boolean) : null; // the coach panel steps aside in the guided match rather than cover the far end or Scout
    if (G.guided) { const tb = TUT.layout(G.match ? below + 8 : B.top, B.pad, B.maxW, !G.paused, { zone, near, narrow: B.narrow, busy: window.SmashTutorial.busyAt(S, HZ), scale: G.a11y.textScale, maxBottom: G.touch ? (TP.home(vw(), vh())[1] - TP.R - 48) / G.a11y.textScale : null }); /* on a touch screen the card ends above the idle thumb pad and its hint (touches pass through the card, index.html) */ below = G.paused ? tb : tb / G.a11y.textScale; } // the step card (hidden under the pause sheet); with Larger text the card is zoomed by the same 125% (index.html), so it takes the HUD's numbers and its bottom comes back in screen px
    // context, top right under the buttons (wide screens)
    if (W >= 760) { const sf = S.sf; font(400, 12); ctx.textAlign = 'right'; const ty = B.top + 44 + 20;
      halo(`${sf.label}, ${sf.city}${DOT}${oppName()}${DOT}${S.kit.name}`, W - pad, ty, COL.ink2);
      halo(`Camera ${CAMS[G.cam].name}${DOT}Assist: ${MMG.levelName(S.guides.label)}${G.cur.mode === 'daily' ? DOT + 'Daily #' + G.cur.daily.no + (G.cur.daily.practice ? ' practice' : ' ranked') : ''}${G.slow ? DOT + 'SLOW MOTION' : ''}`, W - pad, ty + 16, COL.ink2); ctx.textAlign = 'left'; }
    // feedback on Scout's last swing (under the score box on a narrow screen, top centre on a wide one). A drill's comparison card, while it
    // is up, carries the timing and the umpire's call, so it replaces both
    const now = S.tick;
    if (S.fb && now - S.fb.tick < 1.8 * HZ && cm !== 'full') { const t = S.fb.text, col = t === 'PERFECT' ? COL.good : t === 'FRAME' || t === 'MISSED' || t === 'TOO LATE' ? COL.bad : COL.gold;
      let fx = W / 2, fy = B.narrow ? below + 36 : B.top + 30, sub = true;
      if (G.guided) { const sp = window.SmashTutorial.feedbackSpot({ W, narrow: B.narrow, top: B.top, below, card: TUT.cardRect(), zone, near, btnW: B.narrow ? 0 : 3 * 44 + 2 * 8 + 14 }); fx = sp.x; fy = sp.y; sub = sp.sub; if (sp.hide) fy = null; } // clear of the step card and both ends of the court
      if (fy != null) { ctx.textAlign = 'center'; font(800, B.narrow ? 26 : 30, HUDF); halo(t, fx, fy, col); }
      if (fy != null && sub) { font(400, 13); wrap(S.fb.sub, B.narrow ? Math.max(160, W - 2 * B.btnW) : W - 40).forEach((l, k) => halo(l, fx, fy + 19 + k * 17, COL.cream)); } // a phone: wrapped between the button column and its mirror (three lines with Larger text)
      ctx.textAlign = 'left'; }
    // the umpire's call (FAULT, OUT, ACE, WINNER)
    if (S.call && now - S.call.tick < 1.6 * HZ && !G.drillDone && cm !== 'full') { font(800, 36, HUDF); const cw = Math.min(W - 24, Math.max(220, ctx.measureText(S.call.text).width + 56)), cy = H * 0.36;
      plate(W / 2 - cw / 2, cy - 38, cw, 62, 12, 0.8); ctx.textAlign = 'center'; ctx.fillStyle = S.result && S.result.winner === 'H' ? COL.good : COL.cream; ctx.fillText(S.call.text, W / 2, cy);
      font(400, 12); ctx.fillStyle = COL.ink2; ctx.fillText(S.call.sub || '', W / 2, cy + 17); ctx.textAlign = 'left'; }
    // banners: game, set, change of ends (Scout's in orange)
    if (G.banner && G.banner.text && performance.now() - G.banner.t < 1800) { font(800, B.narrow ? 28 : 34, HUDF); const t = G.banner.text.toUpperCase(), bw = Math.min(W - 24, ctx.measureText(t).width + 48), by = H * 0.25;
      plate(W / 2 - bw / 2, by - 34, bw, 48, 24, 0.78); ctx.textAlign = 'center'; ctx.fillStyle = G.banner.who === 'H' || /SCOUT$/.test(t) ? COL.orange : COL.cream; ctx.fillText(fitText(t, 800, B.narrow ? 28 : 34, 16, HUDF, bw - 24), W / 2, by + 1); ctx.textAlign = 'left'; }
    // coach: the read before contact, then the review of Scout's shot (wrapped for phones; touch wording on touch screens)
    const Hh = S.pl.H, cmode = G.endsAnim || (G.guided && !TUT.coach()) || COACH.holding() ? 'none' : S.guides.coach; // the drill ghost speaks alone while it plays // the step card is the one voice until the guided game
    const dg = G.drillId && window.SmashCoach.GEST[G.drillId]; // a drill: its own cue as the ball comes, not the read (which can name another shot)
    if (dg && cmode !== 'none' && Sim.footworkPhase(S, Hh)) coachPanel(drillName(G.drillId), G.touch ? dg.cue : dg.keyCue, W, H, COL.orange);
    else if ((cmode === 'full' || cmode === 'hints') && Hh.rec && Sim.footworkPhase(S, Hh)) coachPanel(Hh.rec.label, cmode === 'full' ? tw(Hh.rec.how) : '', W, H, COL.orange);
    else if ((cmode === 'full' || cmode === 'hints') && S.server === 'H' && (S.phase === 'ready' || S.phase === 'toss')) {
      const second = S.serveNo === 2 || (S.drill && S.drill.check === 'kick'), t1 = second ? 'SECOND SERVE' : 'FIRST SERVE';
      const t2 = cmode !== 'full' ? '' : second ? tw('Press S for a kick serve: it clears the net high and has the biggest timing window') : S.phase === 'ready' ? tw('Hold A/D to walk along the baseline. Tap W for flat or S for kick, then toss') : tw('Tap A/D now for a slice (curves wide), then drag and release near the top');
      coachPanel(t1, t2, W, H, COL.orange);
    } else if (cmode !== 'none' && !dg && S.coach && now - S.coach.tick < 2.2 * HZ) coachPanel('', tw('Coach: ' + S.coach.text), W, H, S.coach.text === 'Good read.' ? COL.good : COL.gold);
    // the prompt at the bottom, above the home bar
    let prompt = '';
    if (G.over) prompt = G.touch ? 'Match over' : 'Match over. Space for the result';
    else if (S.phase === 'ready' && S.server === 'H') prompt = (S.serveNo === 2 ? 'Second serve. ' : '') + (G.touch ? 'Tap to toss' : 'Space or click to toss');
    else if (S.phase === 'toss' && S.server === 'H') prompt = (G.touch ? 'Swipe and let go near the top' : 'Drag and release near the top') + (S.pl.H.serveFoot || G.touch ? '' : '. Tap A/D now for a slice'); // on touch the tag under Scout says how to slice
    else if (G.drillDone) prompt = '';
    else if (S.phase === 'over' || S.phase === 'dead') prompt = G.practice ? '' : G.touch ? 'Tap for the next point' : 'Space or click for the next point';
    if (prompt && !G.endsAnim && !COACH.holding()) { font(600, 14); ctx.textAlign = 'center'; const lines = wrap(prompt, Math.min(W - 40, 520)), py = H - safeB - (G.touch ? 14 : 22);
      ctx.fillStyle = 'rgba(10,8,5,0.55)'; lines.forEach((l, k) => { const lw = ctx.measureText(l).width + 24, ly = py - (lines.length - 1 - k) * 20; rr(W / 2 - lw / 2, ly - 16, lw, 22, 11); ctx.fill(); });
      ctx.fillStyle = COL.cream; lines.forEach((l, k) => ctx.fillText(l, W / 2, py - (lines.length - 1 - k) * 20)); ctx.textAlign = 'left'; }
    // last shot readout (keyboard and mouse only)
    if (S.lastShot && !G.touch) { const L = S.lastShot; font(400, 12); halo(`${L.who === 'H' ? 'Scout' : oppName()}: ${Math.round(L.speed * 3.6)} km/h${DOT}${L.rpm.toLocaleString('en')} rpm ${L.spin || ''}${DOT}${L.kind}`, pad, H - safeB - 22, COL.ink2); }
    // match over: the final score while the result screen comes up
    if (G.over && G.match) { const st = G.stats, bw = Math.min(W - 24, 380), bx = W / 2 - bw / 2, by = H * 0.42; plate(bx, by, bw, 96, 12, 0.9); ctx.textAlign = 'center';
      ctx.fillStyle = COL.cream; font(800, 26, HUDF); ctx.fillText(G.match.fmt.tiebreakOnly ? G.match.points.join('-') : G.match.sets.map(s => s.join('-')).join('  '), W / 2, by + 34);
      font(400, 12); ctx.fillStyle = COL.ink2;
      ctx.fillText(fitText(`Scout: ${plural(st.H.winners, 'winner')}, ${plural(st.H.errors, 'error')}, ${plural(st.H.aces, 'ace')}`, 400, 12, 10, UIF, bw - 20), W / 2, by + 58);
      ctx.fillText(fitText(`${oppName()}: ${plural(st.O.winners, 'winner')}, ${plural(st.O.errors, 'error')}, ${plural(st.O.aces, 'ace')}`, 400, 12, 10, UIF, bw - 20), W / 2, by + 76); ctx.textAlign = 'left'; }
    if (G.debug) debugPanel(S, W, H);
  }
  // Larger text: the whole HUD at 125%, laid out for a screen 125% smaller, so the boxes still keep clear of the buttons
  function hudScaled(S, W, H) { const k = G.a11y.textScale; TP.hc = G.a11y.highContrast; if (k === 1) return hud(S, W, H); ctx.save(); ctx.scale(k, k); hud(S, W / k, H / k); ctx.restore(); }
  // keyboard words become thumb-pad words on touch screens
  function tw(t) {
    if (!G.touch) return t;
    const k = r => m => (m[0] === m[0].toUpperCase() ? r[0].toUpperCase() + r.slice(1) : r); // keep a capital at the start of a sentence
    return t.replace(/press S/gi, k('pull the pad down')).replace(/press W/gi, k('push the pad up')).replace(/Tap W for flat or S for kick/g, 'Flick the pad up for flat or down for kick')
      .replace(/Hold A\/D to walk/g, 'Push the pad sideways to walk').replace(/tap A\/D/gi, k('flick the pad sideways')).replace(/\(S\)/g, '(pad down)').replace(/\(W\)/g, '(pad up)').replace(/drag/gi, k('swipe'));
  }
  // a centred plate above the bottom edge (and above the thumb pad on a touch screen), wrapped to the screen width
  function coachPanel(t1, t2, W, H, col) {
    const maxW = Math.min(W - 24, 640); font(400, 14);
    const lines = t2 ? wrap(t2, maxW - 28) : [];
    font(600, 12); const w1 = t1 ? ctx.measureText(t1).width : 0; font(400, 14);
    const bw = Math.min(maxW, Math.max(w1, ...lines.map(l => ctx.measureText(l).width)) + 28), bh = (t1 ? 24 : 8) + lines.length * 19 + 8, y0 = H - safeB - (G.touch ? 172 : 58) - bh;
    if (G.guideAvoid && G.guideAvoid.some(b => window.SmashTutorial.hits([W / 2 - bw / 2, y0, W / 2 + bw / 2, y0 + bh], b))) return; // the guided match: the step card speaks instead
    plate(W / 2 - bw / 2, y0, bw, bh, 12, 0.82); ctx.textAlign = 'center';
    if (t1) { ctx.fillStyle = col; font(600, 12); ctx.fillText(t1.toUpperCase(), W / 2, y0 + 19); }
    font(400, 14); ctx.fillStyle = t1 ? COL.cream : col; lines.forEach((l, k) => ctx.fillText(l, W / 2, y0 + (t1 ? 24 : 8) + 14 + k * 19)); ctx.textAlign = 'left';
  }
  function debugPanel(S, W, H) {
    const B = S.ball, Hh = S.pl.H, O = S.pl.O, lines = [
      `tick ${S.tick} · phase ${S.phase} · serve ${S.serveNo} ${S.side} · last ${S.lastHitter} · bounces ${S.bounces}`,
      B ? `ball x ${B.x.toFixed(2)} y ${B.y.toFixed(2)} z ${B.z.toFixed(2)} · v ${(Math.hypot(B.vx, B.vy, B.vz) * 3.6).toFixed(0)} km/h · spin ${Math.round(Math.hypot(B.wx, B.wy, B.wz) / Ph.RPM)} rpm` : 'ball -',
      `Scout x ${Hh.x.toFixed(2)} y ${Hh.y.toFixed(2)} · plan ${Hh.plan ? `t+${Hh.plan.tick - S.tick} z ${Hh.plan.cz.toFixed(2)} ${Hh.plan.fore ? 'FH' : 'BH'}${Hh.plan.volley ? ' volley' : ''} ${Hh.plan.ok ? '' : 'STRETCH'}` : '-'}`,
      `Opp x ${O.x.toFixed(2)} y ${O.y.toFixed(2)} · plan ${O.plan ? `t+${O.plan.tick - S.tick} ${O.swing && O.swing.ai ? O.swing.ai.kind + ' diff ' + O.swing.ai.diff.toFixed(2) : ''}` : '-'}`,
      `kit ${S.kit.name} · ${S.kit.stringsName} ${S.kit.tension} lb: power point ${(S.kit.bestU * 100).toFixed(1)} cm · e_A ${S.kit.eAmax.toFixed(3)} · swing ${S.kit.vSwing.toFixed(1)} m/s` + (S.lastShot && S.lastShot.u != null ? ` · last impact u ${(S.lastShot.u * 100).toFixed(1)} v ${(S.lastShot.v * 100).toFixed(1)} cm e_A ${S.lastShot.eA.toFixed(3)}` : '')
    ];
    ctx.fillStyle = 'rgba(10,8,5,0.8)'; ctx.fillRect(14, H - 130, 560, 96); ctx.fillStyle = '#cfe'; ctx.font = '11px ui-monospace, Menlo, monospace';
    lines.forEach((l, i) => ctx.fillText(l, 22, H - 112 + i * 17));
  }

  // ---------- bounce puffs (presentation only; render3d.js draws them as round soft points, quality.js Q.puffs) ----------
  // clay: a brick-dust puff that blows on with the ball; grass: green flecks and, on a worn baseline, a little earth; hard and carpet: a
  // faint pale scuff. A ball that lands on a line throws up chalk on grass and clay (the line's paint on a hard court: nothing flies).
  // Math.random only: the sim never sees these (they are not in a replay)
  function bouncePuffs(e, B, surf) {
    const K = C.court, P = G.vis.parts, rr = (a, b) => a + Math.random() * (b - a), bvx = B ? B.vx : 0, bvy = B ? B.vy : 0, ax = Math.abs(e.x), ay = Math.abs(e.y), tol = 0.033 + 0.03;
    const onLine = Math.abs(ax - K.W) < tol || Math.abs(ax - K.WD) < tol || Math.abs(ay - K.L) < tol + 0.02 || (ay < K.svc + tol && Math.abs(ay - K.svc) < tol && ax < K.W) || (ax < tol && ay < K.svc);
    const add = (n, f) => { for (let i = 0; i < n && P.length < 110; i++) P.push(f(i)); };
    if (surf === 'clay') {
      add(10, () => ({ x: e.x, y: e.y, z: 0.03, vx: rr(-0.6, 0.6) + bvx * 0.06, vy: rr(-0.6, 0.6) + bvy * 0.06, vz: rr(0.3, 0.9), life: rr(0.5, 0.8), max: 0.8, col: '196,128,92', r: rr(0.05, 0.09), grow: 1.4, a: 0.55 }));
      add(5, () => ({ x: e.x, y: e.y, z: 0.02, vx: rr(-1, 1) + bvx * 0.04, vy: rr(-1, 1) + bvy * 0.04, vz: rr(0.6, 1.2), life: 0.45, max: 0.45, col: '168,92,58', r: 0.022, a: 0.9 }));
    } else if (surf === 'grass') {
      const worn = ay > K.L - 1.2 && ay < K.L + 2.5 && ax < K.W + 0.5; // the bare patches behind the baselines
      add(5, () => ({ x: e.x, y: e.y, z: 0.03, vx: rr(-0.5, 0.5) + bvx * 0.03, vy: rr(-0.5, 0.5) + bvy * 0.03, vz: rr(0.6, 1.2), life: 0.45, max: 0.45, col: '112,176,82', r: 0.02, a: 0.95 }));
      if (worn) add(5, () => ({ x: e.x, y: e.y, z: 0.02, vx: rr(-0.4, 0.4) + bvx * 0.05, vy: rr(-0.4, 0.4) + bvy * 0.05, vz: rr(0.2, 0.6), life: 0.6, max: 0.6, col: '170,148,104', r: rr(0.05, 0.08), grow: 1.2, a: 0.45 }));
    } else add(4, () => ({ x: e.x, y: e.y, z: 0.02, vx: rr(-0.3, 0.3) + bvx * 0.04, vy: rr(-0.3, 0.3) + bvy * 0.04, vz: rr(0.1, 0.35), life: 0.35, max: 0.35, col: '236,236,228', r: rr(0.04, 0.06), grow: 1.6, a: 0.28 }));
    if (onLine && (surf === 'clay' || surf === 'grass')) add(9, () => ({ x: e.x, y: e.y, z: 0.03, vx: rr(-0.7, 0.7) + bvx * 0.05, vy: rr(-0.7, 0.7) + bvy * 0.05, vz: rr(0.5, 1.3), life: rr(0.5, 0.75), max: 0.75, col: '250,250,244', r: rr(0.035, 0.07), grow: 1.3, a: 0.85 }));
  }
  // ---------- sound and effects from the sim's events ----------
  function processFx(S, now) {
    const A = G.audio, surf = C.surfaces[G.cur.surface].base || G.cur.surface, side = Math.sign(S.pl.H.f || 1), pan = x => x == null ? 0 : Math.max(-0.6, Math.min(0.6, x * side / 8));
    for (const e of S.fx) {
      if (e.id <= G.lastFx) continue; G.lastFx = e.id;
      switch (e.t) {
        case 'strike': {
          if (A) A.strike(e.v, e.sweet, e.frame, e.kind, { far: e.who === 'O', pan: pan(e.x) });
          if (e.who === 'H' && G.touch && navigator.vibrate) try { navigator.vibrate(e.frame ? 30 : e.sweet ? 12 : 18); } catch (err) { /* no haptics */ } // Android; iOS has no web vibration
          if (G.a11y.reduceMotion) { /* Reduce motion: no shake */ } else if (e.kind === 'smash' || e.v > 40) G.vis.shake = Math.max(G.vis.shake, 0.05); else if (e.frame) G.vis.shake = Math.max(G.vis.shake, 0.03);
          const other = e.who === 'H' ? 'O' : 'H', P = S.pl[other]; if (Math.hypot(P.vx, P.vy) < 1.5) G.vis[other].hopT = now; // split step
          if (!e.serve) { G.rally++; if (A) A.rally(G.rally); } break;
        }
        case 'bounce': {
          if (A) A.bounce(e.v, surf, { far: e.y * (S.pl.H.f || 1) > 0, pan: pan(e.x) }); G.vis.squash = now; G.lastBounce = e;
          const B = S.ball, ang = B ? Math.atan2(B.vy, B.vx) : 0;
          if (surf === 'clay') G.vis.marks.push({ x: e.x, y: e.y, ang });
          bouncePuffs(e, B, surf);
          break;
        }
        case 'net': if (A) A.net(e.v); G.vis.net = { x0: e.x, t0: now, amp: Math.min(0.25, e.v / 60), dir: S.lastHitter === 'O' ? -1 : 1 }; break; // the crowd waits for the point to end
        case 'cord': if (A) A.cord(); G.vis.net = { x0: e.x, t0: now, amp: 0.06, dir: S.lastHitter === 'O' ? -1 : 1 }; break;
        case 'fence': if (A) A.fence(e.v); if (!G.a11y.reduceMotion) G.vis.shake = Math.max(G.vis.shake, 0.015); break;
        case 'toss': if (A) A.toss(); break;
        case 'dive': if (A) { A.squeak(surf, 1); setTimeout(() => A.thud(), 250); } break;
        case 'fault': if (A) A.call('fault'); break;
        case 'let': if (A) A.call('let'); break;
        case 'point': {
          const K = C.court, LB = G.lastBounce, m = LB ? Math.max(Math.abs(LB.y) - K.L, Math.abs(LB.x) - K.W) : -1, near = e.how === 'out' && m >= 0 && m < 0.25; // just out: the crowd gasps
          if (A) A.pointEnd({ winner: e.winner, how: e.how, shots: e.shots, big: !!G.wasBig && !G.practice, near: !!near, over: !!G.over });
          G.vis.mood[e.winner] = { v: 1, t0: now, how: e.how }; G.vis.mood[e.winner === 'H' ? 'O' : 'H'] = { v: -1, t0: now, how: e.how }; G.rally = 0; break;
        }
      }
    }
  }
  // springs and particles (presentation time, not sim time)
  function updateVis(S, dt, ov) {
    for (const who of ['H', 'O']) {
      const P = ov && ov[who] ? { ...S.pl[who], ...ov[who] } : S.pl[who], vis = G.vis[who], sp = Math.hypot(P.vx, P.vy);
      vis.ph += sp * dt * 2.6;
      vis.pv = [P.vx, P.vy];
      if (G.audio && G.steps && !ov) for (const ev of window.SmashSteps.update(G.steps, who, P, dt, performance.now() / 1000)) G.audio[ev.k](G.cur.surface, { far: who === 'O', speed: ev.speed }); // footsteps: smash/steps.js
      const mood = G.vis.mood[who], mt = mood ? (performance.now() - mood.t0) / 1000 : 9, vlat = P.vx * P.f;
      vis.ears.forEach((E, i) => { const s1 = i ? 1 : -1; let target = -Math.max(-0.5, Math.min(0.5, vlat * 0.09)) + Math.sin(vis.ph * 2) * 0.1 * Math.min(1, sp / 5);
        if (mood && mood.v < 0 && mt < 1.6) target = s1 * 1.25; // ears droop after a lost point
        E.v += (-(E.a - target) * 70 - E.v * 8) * dt; E.a += E.v * dt; });
    }
    for (const q of G.vis.parts) { q.vz -= (q.grow ? 0.9 : 2.5) * dt; if (q.grow) { const k = Math.exp(-3 * dt); q.vx *= k; q.vy *= k; } q.x += q.vx * dt; q.y += q.vy * dt; q.z = Math.max(0, q.z + q.vz * dt); q.life -= dt; }
    G.vis.parts = G.vis.parts.filter(q => q.life > 0);
    G.vis.shake *= Math.exp(-dt * 8);
  }
  // change of ends: both players walk round the net post while the camera swings 180 degrees
  function walkPos(start, end, lane, t) {
    const sy = Math.sign(start.y) || -1, pts = [start, { x: lane, y: sy * 1.4 }, { x: lane, y: -sy * 1.4 }, end];
    const seg = [], k = Math.max(0, Math.min(1, (t - 0.05) / 0.85)), e = k * k * (3 - 2 * k); let tot = 0;
    for (let i = 1; i < 4; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); seg.push(l); tot += l; }
    let d = e * tot, i = 0; while (i < 2 && d > seg[i]) { d -= seg[i]; i++; }
    const a = pts[i], b = pts[i + 1], u = seg[i] ? Math.min(1, d / seg[i]) : 1, dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, moving = k > 0 && k < 1 ? 2.2 : 0;
    return { x: a.x + dx * u, y: a.y + dy * u, vx: dx / l * moving, vy: dy / l * moving, f: dy >= 0 ? 1 : -1 };
  }

  // ---------- frame ----------
  function frame(now) {
    requestAnimationFrame(frame);
    if (TM && !G.firstFrame) { G.firstFrame = true; TM.firstFrame({ renderer: G.r3 ? '3d' : '2d' }); }
    const dpr = Math.min(2, devicePixelRatio || 1), W = vw(), H = vh();
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const dt = Math.min(0.1, (now - (G.last || now)) / 1000); G.last = now;
    const S = G.S;
    if (coachBtn && !(G.drillId && S && menuHidden() && !G.attract && !G.drillDone)) coachBtn.place(false); // Show me lives on the drill box only
    let walk = null;
    if (G.endsAnim && S) { const EA = G.endsAnim, t = (now - EA.t0) / EA.dur;
      if (t >= 1) { G.ends ^= 1; G.endsAnim = null; G.orbit = 0; }
      else { const k = Math.max(0, Math.min(1, (t - 0.1) / 0.8)); G.orbit = G.a11y.reduceMotion ? (k < 0.5 ? 0 : Math.PI) : Math.PI * k * k * (3 - 2 * k); // Reduce motion: one cut, no swing
        walk = { H: walkPos(EA.H0, { x: -S.pl.H.x, y: -S.pl.H.y }, 6.3, t), O: walkPos(EA.O0, { x: -S.pl.O.x, y: -S.pl.O.y }, 5.5, t) };
        G.banner = { t: now, text: 'Change of ends' }; } }
    if (S && G.attract && G.paused) { // demo rally behind the menu
      G.acc += dt; let n = 0; while (G.acc >= 1 / HZ && n < 48) { for (const e of Sim.bot(S, { rand: G.botRand, noiseMs: 18, read: true })) Sim.input(S, e); Sim.step(S); G.acc -= 1 / HZ; n++; }
      if (S.phase === 'over') newPoint();
    }
    // while 3D loads, a loading screen shows instead of the 2D court, and the match waits; after 45 s the game gives up and runs in 2D
    const R3 = window.SmashR3, wait3d = G.r3 && !(R3 && (R3.ready || R3.failed));
    if (wait3d) { G.wait3dAt = G.wait3dAt || now; if (now - G.wait3dAt > 45000) window.SmashR3 = Object.assign(R3 || {}, { failed: true, error: 'timed out' }); }
    if (S && !G.paused && !G.endsAnim && !wait3d && !COACH.holding()) { // the drill ghost holds the first feed (practice only)
      G.acc += dt * (G.slow ? 0.25 : 1); let n = 0;
      while (G.acc >= 1 / HZ && n < 48) {
        while (G.queue.length) { const ev = G.queue.shift(); if (ranked() || (G.cur.mode === 'daily' && G.cur.daily)) G.inputs.push({ tick: S.tick, point: G.pointNo, ms: Math.round(performance.now()), ...ev }); Sim.input(S, ev); } // the input log for a later replay check
        if (G.demo) for (const e of Sim.bot(S, { rand: G.botRand, noiseMs: 12 })) Sim.input(S, e);
        Sim.step(S); G.acc -= 1 / HZ; n++; if (G.drillId) COACH.watch(S);
        if (S.ball && S.tick % 3 === 0 && (S.phase === 'play' || S.phase === 'dead')) { G.trail.push([S.ball.x, S.ball.y, S.ball.z]); if (G.trail.length > 26) G.trail.shift(); }
        if (S.result && !G.scored) onResult();
      }
      // steady steps: at 60 Hz a frame is 4 sim ticks, but the remainder could sit on a tick boundary, where frame-clock noise of a
      // fraction of a millisecond gave 3, 5, 3, 5 ticks a frame (the ball and the players moved unevenly). Ease the remainder to the
      // middle of a tick: the same ticks at the same pace (never more than half a tick from the clock), a steady count per frame
      if (n < 48) G.acc += (0.5 / HZ - G.acc) * 0.05;
      if (G.guided) TUT.tick(S, dt, now);
      if (S.phase === 'over' && !G.over && !G.drillDone) { if (!G.nextAt) G.nextAt = now + (G.practice || G.demo ? 300 : 900); else if (now >= G.nextAt) advance(); }
    }
    const use3d = G.r3 && window.SmashR3 && window.SmashR3.ready;
    if (use3d) ctx.clearRect(0, 0, W, H);
    else { const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#15161c'); sky.addColorStop(1, '#2a2622'); ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H); }
    $('gl').style.display = use3d ? '' : 'none';
    if (G.r3 && window.SmashR3 && window.SmashR3.failed && !G.r3Told) { G.r3Told = true; toast('3D graphics did not load, so the game runs in 2D. Reload the page to try again.', 6000); }
    load2dButton(wait3d && now - G.wait3dAt > 10000 && menuHidden());
    if (wait3d) { drawLoading(W, H, now); return; }
    if (!S) return;
    if (!G.paused || G.attract) { if (!G.attract) processFx(S, now); else G.lastFx = S.fxN || 0; updateVis(S, dt, walk); }
    setCam(W, H); updatePath(S);
    if (use3d) { // three.js draws the world; this canvas keeps the overlays, on the same camera
      let score = '';
      if (G.match) { const L = Sc.label(G.match, ['SCOUT', oppName()]), nm = oppName().split(' ').pop().toUpperCase(); score = G.match.fmt.tiebreakOnly ? `SCOUT ${G.match.points[0]} : ${G.match.points[1]} ${nm}` : `SCOUT ${L.games[0]}  ${L.pts[0] || '-'} : ${L.pts[1] || '-'}  ${L.games[1]} ${nm}`; }
      window.SmashR3.render({ S, G, W, H, dt, now, walk, surface: G.cur.surface, score, cam: { p: V.p, t: V.t, up: V.up, fov: V.fov } });
      hawkMarks(S);
      if (!walk && !G.attract) { drawGuides(S); drawPlayer(S.pl.H, S, '#FF5408', '#2a1408', '', null, true); }
      if (!G.attract && menuHidden()) { drawAim(S); hudScaled(S, W, H); TP.draw(ctx, W, H); if (G.guided && !G.paused) TUT.draw(ctx, S, W, H, G.a11y.reduceMotion ? now * 0.5 : now); coachDemo(W, H, now); } // the menu and result screens sit on a clean court; Reduce motion: the ghost hints loop, pulse and blink at half speed
      return;
    }
    drawProps(S, now);
    drawCourt(S.sf);
    for (const m of G.vis.marks) { const P = []; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, lx = Math.cos(a) * 0.1, ly = Math.sin(a) * 0.045; P.push([m.x + lx * Math.cos(m.ang) - ly * Math.sin(m.ang), m.y + lx * Math.sin(m.ang) + ly * Math.cos(m.ang), 0.002]); } poly(P, 'rgba(120,60,35,0.55)'); }
    for (const q of G.vis.parts) { const pp = proj(q.x, q.y, q.z); if (pp) { ctx.fillStyle = `rgba(${q.col},${(q.life / q.max * 0.8).toFixed(2)})`; ctx.beginPath(); ctx.arc(pp[0], pp[1], Math.max(1, scale(pp[2], q.r)), 0, 7); ctx.fill(); } }
    // Hawk-Eye style marks of recent bounces
    hawkMarks(S);
    if (!walk && !G.attract) drawGuides(S);
    // painter's order by camera depth (far first)
    const Op = walk ? walk.O : S.pl.O, Hp = walk ? walk.H : S.pl.H;
    const items = [{ p: [0, 0, 0.5], d: () => drawNet() }, { p: [Op.x, Op.y, 1], d: () => drawPlayer(S.pl.O, S, '#d9d0c7', '#3a322c', '', walk && walk.O) }, { p: [Hp.x, Hp.y, 1], d: () => drawPlayer(S.pl.H, S, '#FF5408', '#2a1408', '', walk && walk.H) }];
    if (S.ball && !walk) items.push({ p: [S.ball.x, S.ball.y, S.ball.z], d: () => drawBall(S.ball) });
    const depth = it => { const q = it.p, dx = q[0] - V.p[0], dy = q[1] - V.p[1], dz = q[2] - V.p[2]; return dx * V.f[0] + dy * V.f[1] + dz * V.f[2]; };
    items.sort((a, b) => depth(b) - depth(a));
    for (const it of items) it.d();
    if (!G.attract && menuHidden()) { drawAim(S); hudScaled(S, W, H); TP.draw(ctx, W, H); if (G.guided && !G.paused) TUT.draw(ctx, S, W, H, G.a11y.reduceMotion ? now * 0.5 : now); coachDemo(W, H, now); } // the menu and result screens sit on a clean court
  }
  // the drill ghost over the court (Larger text zooms it like the HUD; the swipe keeps its real size). The Show me button sits on the drill box
  function coachDemo(W, H, now) {
    if (!(G.drillId && COACH.holding() && !G.paused)) return;
    const k = G.a11y.textScale, pad = TP.home(vw(), vh()), B = hudBox(W / k);
    ctx.save(); ctx.scale(k, k);
    window.SmashCoach.drawDemo(ctx, { id: G.drillId, label: drillName(G.drillId), touch: G.touch, sc: swipeSc() / k, W: W / k, H: H / k, t: G.coachT != null ? G.coachT : (now - COACH.holdT()) / 1000 * (G.a11y.reduceMotion ? 0.5 : 1), // G.coachT: a frozen moment for scripted checks
      pad: G.touch ? [pad[0] / k, pad[1] / k, TP.R / k] : null, top: B.top, bottom: safeB, cardX: B.narrow ? B.pad : null, cardW: B.narrow ? B.maxW : null }); // a phone: clear of the button column
    ctx.restore();
  }

  function drawLoading(W, H, now) {
    const low = document.querySelector('.mms-tl__low'), lr = low && low.getBoundingClientRect(); // the Today menu's cards: on a short phone H * 0.46 fell behind "Your first match"
    const s = Math.min(1, W / 420), y = lr && lr.height > 0 ? Math.min(H * 0.46, lr.top - 48) : H * 0.46, bw = Math.min(220, W * 0.5);
    ctx.textAlign = 'center'; ctx.fillStyle = '#F2EBE8'; ctx.font = `700 ${Math.round(20 * s + 4)}px system-ui`; ctx.fillText('Loading the stadium', W / 2, y);
    ctx.fillStyle = 'rgba(242,235,232,0.18)'; ctx.fillRect(W / 2 - bw / 2, y + 18, bw, 3);
    const x0 = ((now / 1400) % 1 * 1.3 - 0.3) * bw, a = Math.max(0, x0), b = Math.min(bw, x0 + 0.3 * bw); // a short orange bar sweeps across
    ctx.fillStyle = '#FF5408'; if (b > a) ctx.fillRect(W / 2 - bw / 2 + a, y + 18, b - a, 3);
    ctx.textAlign = 'left';
  }
  function load2dButton(show) { // after 10 s of loading, the player can play this visit in 2D (the Graphics setting does not change)
    let b = $('load2d');
    if (!b && !show) return;
    if (!b) { b = document.createElement('button'); b.id = 'load2d'; b.className = 'mms-btn'; b.textContent = 'Play in 2D now';
      b.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:max(48px,env(safe-area-inset-bottom));z-index:15';
      b.onclick = () => { G.r3 = false; b.remove(); }; document.body.appendChild(b); }
    b.style.display = show ? '' : 'none';
  }

  function startAttract() {
    const P = MMG.today('smash'); G.attract = true; G.cur = { mode: 'attract', opp: P.opp, surface: P.surface, format: 'set', drill: '', daily: null };
    G.practice = false; G.drillId = null; COACH.end(); G.drill = { n: 0, ok: 0, results: [] }; G.drillDone = false; G.match = null; G.baseSeed = P.seed ^ 0x5f3759df; G.pointNo = 0; G.stats = null; newPoint();
  }
  buildMenu();
  if (url.has('play')) startMatch(); else { startAttract(); openMenu(); }
  requestAnimationFrame(frame);
  window.__smash = G; G.api = { newPoint, onResult, restartDrill, startMatch, tut: TUT, coach: COACH, readAccess, proj: (x, y, z) => (V ? proj(x, y, z) : null), zone: () => (V ? Cam.farZone(V, K) : null) }; // debug hooks for scripted checks
})();
