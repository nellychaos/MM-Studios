// Scout Sixes UI: shared data and helpers (grounds and formats, bowler names, cricket notation, the innings tracker,
// shot cards, nets drills). Observer only: nothing here writes to G, S or the sim. Names come from ui/names.js.
// Exposes window.SixesUI plus the legacy globals main.js and the renderer read: __bowlerPun, __getFormat, __formats.
(function (root) {
  const NAMES = root.SIXES_NAMES;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ctl = () => root.__ctl || {};

  // ---- grounds: colours and format rules here, every word from names.js ----
  const WHITE_COAT = { coat: 0xf7f4ec, trousers: 0x141414, sleeves: 0xf7f4ec, label: 'white coat' };
  const KIT = () => ({ fielder: null, trim: null, batterCuff: 0xf5f2ea });
  const GROUND_RULES = {
    nets: { format: 'Practice', ball: 0xc8102e, seam: 0xf2ece0, sightscreen: 0xf6f4ee, circle: false, umpire: WHITE_COAT, scoreStyle: 'runs-first', practice: true },
    kolkata: { format: 'T20', ball: 0xf4f1ea, seam: 0x8a8a8a, sightscreen: 0x0b0b0b, circle: true, umpire: { coat: 0x2a2f3a, trousers: 0x111111, sleeves: 0x2a2f3a, label: 'T20 shirt' }, scoreStyle: 'runs-first' },
    nw8: { format: 'Test', ball: 0x8c1a1a, seam: 0xf2ece0, sightscreen: 0xf6f4ee, circle: false, umpire: WHITE_COAT, scoreStyle: 'runs-first' },
    mcg: { format: 'Test', ball: 0xc8102e, seam: 0xf2ece0, sightscreen: 0xf6f4ee, circle: false, umpire: WHITE_COAT, scoreStyle: 'wickets-first' }
  };
  const FORMATS = {};
  for (const id in GROUND_RULES) { const T = NAMES.grounds[id], R = GROUND_RULES[id];
    FORMATS[id] = { city: T.city, region: T.region, format: R.format, fmtLabel: T.fmtLabel, ball: R.ball, seam: R.seam, ballName: T.ballName, kit: KIT(),
      sightscreen: R.sightscreen, circle: R.circle, umpire: { ...R.umpire }, scoreStyle: R.scoreStyle, boardLine: T.boardLine, hud: T.hud, blurb: T.blurb };
    if (R.practice) FORMATS[id].practice = true; }
  const getFormat = venue => FORMATS[venue] || FORMATS.mcg; // unknown ground = Melbourne, as the bundle did
  // config venue labels follow the table: "Kolkata (India)"
  function applyVenueLabels(C) { for (const id in FORMATS) if (C && C.venues && C.venues[id]) C.venues[id].label = `${FORMATS[id].city} (${FORMATS[id].region})`; }
  const bowlerPun = (id, venue) => (NAMES.bowlersByGround[venue] && NAMES.bowlersByGround[venue][id]) || NAMES.bowlers[id] || id;
  // ball look per ground: style = maker key in NAMES.ballBrands, colour = renderer palette key, label = menu text
  function ballStyle(venue, F) {
    const L = NAMES.ballLabels;
    if (F && F.dayNight) return { style: venue === 'nw8' ? 'bucks' : venue === 'kolkata' ? 'bg' : 'hopaburra', colour: 'pink', label: L.pink };
    if (F && F.format === 'T20') return { style: 'hopaburra', colour: 'white', label: L.t20 };
    if (venue === 'nw8') return { style: 'bucks', colour: 'bucksRed', label: L.nw8 };
    if (venue === 'kolkata') return { style: 'bg', colour: 'red', label: L.kolkata };
    return { style: 'hopaburra', colour: 'red', label: venue === 'nets' ? L.nets : L.red };
  }

  // ---- cricket notation ----
  const BATTER_NAMES = NAMES.batters;
  const BOWLER_ABBR = { machine: 'MCH', trundler: 'RM', quick: 'RFM', offspin: 'OB', express: 'RF', legspin: 'LB' };
  const overs = balls => `${Math.floor(balls / 6)}.${balls % 6}`;
  const bowlerName = (id, venue, C) => (root.__bowlerPun ? root.__bowlerPun(id, venue) : C && C.bowlers[id] ? C.bowlers[id].name : id);
  const fielderPos = how => { const m = /\(([^)]+)\)/.exec(how || ''); return m ? m[1] : ''; }; // "CAUGHT (cover)" -> "cover"
  const fielderName = pos => (pos && NAMES.fielders[pos]) || pos || '';
  // scorecard shorthand: b X, lbw b X, c Y b X, st †Keeper b X, run out (Y)
  function dismissal(how, bowler) {
    const h = String(how || '').toUpperCase();
    if (h.startsWith('BOWLED')) return `b ${bowler}`;
    if (h.startsWith('LBW')) return `lbw b ${bowler}`;
    if (h.startsWith('STUMPED')) return `st †Keeper b ${bowler}`;
    if (h.startsWith('RUN OUT')) return `run out (${fielderPos(how) || 'fielder'})`;
    if (h.startsWith('CAUGHT')) { const f = fielderPos(how); return /keeper/i.test(f) ? `c †Keeper b ${bowler}` : f ? `c ${f} b ${bowler}` : `c & b ${bowler}`; }
    return how ? `${how.toLowerCase()} b ${bowler}` : `out b ${bowler}`;
  }
  // wicket card: big word + line with the fielder's pun name
  function howOut(how, bowler) {
    const h = String(how || '').toUpperCase(), f = fielderPos(how), dag = f === 'keeper' ? '†' : '';
    if (h.startsWith('BOWLED')) return { word: h.includes('PLAYED ON') ? 'Played on' : 'Bowled', line: `b ${bowler}` };
    if (h.startsWith('LBW')) return { word: 'LBW', line: `lbw b ${bowler}` };
    if (h.startsWith('STUMPED')) return { word: 'Stumped', line: `st †${NAMES.fielders.keeper} b ${bowler}` };
    if (h.startsWith('RUN OUT')) return { word: 'Run out', line: `run out (${dag}${fielderName(f) || 'fielder'})` };
    if (h.startsWith('CAUGHT')) return !f || f === 'bowler' ? { word: 'Caught', line: `c & b ${bowler}` } : { word: 'Caught', line: `c ${dag}${fielderName(f)} b ${bowler}` };
    return { word: 'Out', line: `b ${bowler}` };
  }

  // ---- innings tracker: ball-by-ball record for the scorebug, wicket card and scorecard ----
  // observe(G, S, venue) every frame records each finished delivery once. Nets dismissals never count or bring in a batter.
  function createInnings() {
    const I = { balls: [], key: null, lastS: null, strikerAtStart: 0, order: [0, 1], next: 2, venue: null };
    I.reset = () => { I.balls = []; I.order = [0, 1]; I.next = 2; I.lastS = null; };
    I.observe = (G, S, venue) => {
      if (!G || !S) return;
      I.venue = venue;
      if (G.ball === 0 && G.log === '' && I.balls.length) I.reset();
      if (S !== I.lastS) { I.lastS = S; I.strikerAtStart = G.onStrike; I.done = false; }
      if (I.done || S.phase !== 'done' || !S.result) return;
      I.done = true;
      const slot = I.strikerAtStart, batter = I.order[slot], r = S.result, practice = !!(S.C && S.C.nets) || !!r.practice;
      const ball = { runs: r.runs || 0, out: !!r.out && !practice, how: r.how || '', bowler: S.d && S.d.bowler, batter, runOut: /RUN OUT/i.test(r.how || '') };
      const fillAt = I.balls.findIndex(b => b.fill); // replace a backfilled placeholder first
      if (fillAt >= 0) I.balls[fillAt] = ball; else I.balls.push(ball);
      if (r.out && !practice) I.order[slot] = I.next++;
    };
    // rebuild placeholder balls from G.log (e.g. "1·4W") when the tracker missed them; bowlerOf(i) names the bowler of ball i
    I.backfill = (log, bowlerOf) => { const ch = String(log || '').split('');
      while (I.balls.length < ch.length) { const i = I.balls.length, c = ch[i];
        I.balls.push({ runs: c === 'W' || c === '·' ? 0 : +c || 0, out: c === 'W', how: '', bowler: bowlerOf(i), batter: 0, fill: true }); } };
    I.batters = (C, venue) => {
      const rows = new Map(), get = id => { if (!rows.has(id)) rows.set(id, { id, name: BATTER_NAMES[id] || `No. ${id + 1}`, r: 0, b: 0, f4: 0, f6: 0, out: null }); return rows.get(id); };
      get(0); get(1);
      for (const x of I.balls) { const R = get(x.batter); R.b++; R.r += x.runs; if (x.runs === 4) R.f4++; if (x.runs === 6) R.f6++; if (x.out) R.out = dismissal(x.how, bowlerName(x.bowler, venue, C)); }
      for (const id of I.order) get(id);
      return [...rows.values()].sort((a, b) => a.id - b.id);
    };
    I.bowlers = (C, venue) => {
      const rows = new Map();
      for (const x of I.balls) { if (!rows.has(x.bowler)) rows.set(x.bowler, { id: x.bowler, name: bowlerName(x.bowler, venue, C), b: 0, r: 0, w: 0 });
        const B = rows.get(x.bowler); B.b++; B.r += x.runs; if (x.out && !x.runOut) B.w++; }
      return [...rows.values()];
    };
    return I;
  }

  // ---- shot cards: one card per stroke (footwork + drag + timing); keys text comes from controls.js ----
  const SHOT_CARDS = [
    { id: 'fdef', name: 'Forward block', ball: 'Full or good length, on the stumps', foot: 'front', hips: null, drag: 'a tiny drag back toward yourself', dragShort: 'tiny, back toward you', when: 'Let go early: the bat is placed and held', tip: 'Soft hands: the ball should die at your feet.' },
    { id: 'bdef', name: 'Back-foot block', ball: 'Short of a length, at the body', foot: 'back', hips: null, drag: 'a tiny drag toward the bowler', dragShort: 'tiny, at the bowler', when: 'Let go early', tip: 'Stand tall, bat under your eyes.' },
    { id: 'drive', name: 'Straight drive', ball: 'Full, on the stumps', foot: 'front', hips: 'neutral', drag: 'a long drag straight back past the bowler', dragShort: 'straight back', when: 'Let go as the ball lands', tip: 'Stay square on: no shuffle. Drag across the line and the middle shrinks.' },
    { id: 'cover', name: 'Cover drive', ball: 'Full, a fraction outside off', foot: 'front', hips: 'open', move: 'tap', drag: 'a long drag through cover', dragShort: 'through cover', when: 'Let go as the ball lands', tip: 'One step away opens the hips and the face: the ball goes square of mid-off.' },
    { id: 'ondrive', name: 'On drive', ball: 'Full, middle and leg', foot: 'front', hips: 'closed', move: 'tap', drag: 'a long drag toward mid-on', dragShort: 'toward mid-on', when: 'Let go as the ball lands', tip: 'One step across closes the hips: it goes leg side of the bowler.' },
    { id: 'flick', name: 'Flick', ball: 'Full, on the pads', foot: 'front', hips: 'closed', move: 'tap', drag: 'a drag toward midwicket', dragShort: 'toward midwicket', when: 'Let go as the ball lands', tip: 'Across and closed, wrists turn it off the pads.' },
    { id: 'bpunch', name: 'Back-foot punch', ball: 'Back of a length, on off stump', foot: 'back', hips: 'neutral', drag: 'a short firm drag through cover', dragShort: 'short, through cover', when: 'Let go when the ball is level with your back knee', tip: 'Rock back and stay square on: a checked punch, not a cut.' },
    { id: 'pull', name: 'Pull', ball: 'Short, around waist height', foot: 'back', hips: 'closed', move: 'tap', drag: 'a long drag square on the leg side', dragShort: 'square, leg side', when: 'Let go a touch earlier than for a drive: the ball comes to you', tip: 'Early = finer, late = in front of square. On the front foot it top-edges.' },
    { id: 'hook', name: 'Hook', ball: 'Bouncer, chest height or above', foot: 'back', hips: 'closed', move: 'tap', drag: 'a long drag behind square, toward fine leg', dragShort: 'behind square, leg side', when: 'Same as the pull', tip: 'It goes in the air. Fine leg is waiting.' },
    { id: 'cut', name: 'Back cut', ball: 'Short and wide outside off', foot: 'back', hips: 'open', move: 'tap', drag: 'a drag square to the off side, toward point', dragShort: 'square, toward point', when: 'Let go when the ball is level with you', tip: 'Open hips open the face. Drag behind point and it becomes a late cut.' },
    { id: 'latecut', name: 'Late cut', ball: 'Short and wide outside off', foot: 'back', hips: 'open', move: 'tap', drag: 'a drag behind point, toward third man', dragShort: 'fine, toward third man', when: 'Let it come: play it late', tip: 'The later you play it, the finer it goes.' },
    { id: 'fcut', name: 'Forward cut', ball: 'Good length, wide outside off', foot: 'front', hips: 'open', move: 'tap', drag: 'a drag square to the off side', dragShort: 'square, toward point', when: 'Let go as the ball lands', tip: 'Reach for it with your hands, not your feet.' },
    { id: 'glance', name: 'Leg glance', ball: 'Full, on leg stump', foot: 'front', hips: 'closed', move: 'hold', drag: 'a short drag fine on the leg side', dragShort: 'short, fine leg side', when: 'Let go as the ball reaches your pads', tip: 'Get right across, then just turn the face: the pace does the rest.' },
    { id: 'slog', name: 'Off-side slog', ball: 'Full, on the stumps', foot: 'front', hips: 'open', move: 'hold', loft: true, drag: 'a long drag over cover', dragShort: 'long, over cover', when: 'Let go as the ball lands', tip: 'Back well away to give yourself room, then swing through the line. If it follows you, you are cramped.' },
    { id: 'leave', name: 'Leave', ball: 'Wide outside off', foot: null, shot: 'leave', drag: 'No drag', when: 'Any time before the ball arrives', tip: 'Leave a straight one and you may be bowled or LBW.' }
  ];
  // card.keys = the input combo for the live input type ("Front foot + well away (pad up + far left) + drag ...")
  for (const card of SHOT_CARDS) Object.defineProperty(card, 'keys', { get() { return ctl().comboText ? ctl().comboText(card) : ''; }, enumerable: false });
  const shotCardsHTML = ids => (ids ? SHOT_CARDS.filter(c => ids.includes(c.id)) : SHOT_CARDS).map(c =>
    `<div class="shotcard" data-shot="${c.id}"><h4>${esc(c.name)}</h4><p><b>Ball:</b> ${esc(c.ball)}</p><p>${ctl().shotHTML ? ctl().shotHTML(c) : ''}</p><p><b>Timing:</b> ${esc(c.when)}</p><p class="tip">${esc(c.tip)}</p></div>`).join('');
  // sim shot name ("late cut", "front-foot defence") -> shot card id; hx < 0 = weight back
  function shotIdFromName(shot, hx) {
    const t = String(shot || '');
    if (/late cut/.test(t)) return 'latecut'; if (/forward cut/.test(t)) return 'fcut'; if (/cut/.test(t)) return 'cut';
    if (/hook/.test(t)) return 'hook'; if (/pull/.test(t)) return 'pull';
    if (/defence|block/.test(t)) return /back/.test(t) || hx < 0 ? 'bdef' : 'fdef';
    if (/slog/.test(t)) return 'slog'; if (/glance|scoop/.test(t)) return 'glance'; if (/punch/.test(t)) return 'bpunch';
    if (/flick/.test(t)) return 'flick'; if (/cover/.test(t)) return 'cover'; if (/on drive/.test(t)) return 'ondrive'; if (/drive/.test(t)) return 'drive';
    return null;
  }

  // ---- nets: drills (bounce distance from the stumps m, line m off stump +) and the deliveries you can choose ----
  const DRILLS = [
    { id: 'corridor', name: 'Off-stump corridor', blurb: 'Good length just outside off. Leave or defend; drive only the full ones.', bowler: 'trundler',
      balls: [[5.5, 0.22], [5, 0.3], [6.8, 0.18], [4.6, 0.26], [7.4, 0.12], [5.2, 0.34]] },
    { id: 'drive', name: 'Drive the half-volley', blurb: 'Full and straight from the machine. Front foot, full face.', bowler: 'machine', balls: [[7.2, 0.05], [7.6, 0.12], [6.9, -0.02], [7.4, 0.2]] },
    { id: 'short', name: 'Short ball: pull and hook', blurb: 'Back and across, horizontal bat, roll the wrists.', bowler: 'quick', balls: [[0.2, -0.05], [-0.6, 0.05], [0.8, -0.12], [-1, 0]] },
    { id: 'yorker', name: 'Yorkers', blurb: 'Bat down early and straight.', bowler: 'express', balls: [[9, 0], [9.2, -0.08], [8.8, 0.08]] },
    { id: 'spin', name: 'Use your feet to spin', blurb: 'Off-spin, flighted. Get to the pitch or go right back.', bowler: 'offspin', balls: [[6.5, 0.15], [4.2, 0.1], [7, 0.25], [5, 0]] }
  ];
  // a drill ball is good when the batter played the pattern the drill teaches (the Smash drill rule: 5, 7 and 9 good of 10 earn 1-3 stars)
  const DRILL_GOOD = {
    corridor: S => !S.result.out && (!!S.bat.leave || /defence/.test(S.debug.shot || '') || (S.d.bounceY >= 6.5 && S.debug.contact === 'SWEET')),
    drive: S => S.bat.hx > 0 && S.debug.contact === 'SWEET' && /drive/.test(S.debug.shot || ''),
    short: S => !S.result.out && S.bat.hx < 0 && /pull|hook/.test(S.debug.shot || '') && S.debug.contact === 'SWEET',
    yorker: S => !S.result.out && !!S.hit && !/miss/.test(S.debug.contact || ''),
    spin: S => !S.result.out && !!S.hit && Math.abs(S.bat.hx) > 0.5 && !/EDGE/.test(S.debug.contact || '')
  };
  const drillStars = n => (n >= 9 ? 3 : n >= 7 ? 2 : n >= 5 ? 1 : 0);
  // the coach's read of a delivery from the release (the same read for every helper level; Coach says the shot, Hints only names the ball)
  function readBall(C, S, line, touch) {
    const L = C.stumpsY - S.d.bounceY, k = (key, pad) => (touch ? pad : key);
    if (L < 1.5) return { name: 'YORKER', tip: `Bat down early and straight. ${k('Front foot (W).', 'Pad up: front foot.')}` };
    if (L > 6.5) return { name: 'SHORT BALL', tip: line > 0.15 ? `${k('Back foot (S), open hips (A)', 'Pad down and left')} and cut.` : `${k('Back foot (S), closed hips (D)', 'Pad down and right')} and pull.` };
    if (line > 0.32) return { name: 'WIDE OF OFF', tip: `Leave it: ${k('right-click or Space', 'a two-finger tap')}.` };
    if (L < 3.6) return { name: 'FULL BALL', tip: line > 0.12 ? `${k('Front foot (W), open hips (A)', 'Pad up and left')}: cover drive.` : line < -0.1 ? `${k('Front foot (W), closed hips (D)', 'Pad up and right')}: on drive or flick.` : `${k('Front foot (W)', 'Pad up')}: straight drive.` };
    return { name: S.d.kind === 'spin' ? 'FLIGHTED' : 'GOOD LENGTH', tip: S.d.kind === 'spin' ? `Get to the pitch ${k('(W)', '(pad up)')} or go right back ${k('(S)', '(pad down)')}.` : `${k('Front foot (W)', 'Pad up')} and a soft block, or a short drag.` };
  }
  const DELIVERY_TYPES = [['machine', 'Machine (straight)'], ['trundler', 'Club medium'], ['quick', 'Swing quick'], ['express', 'Express'], ['offspin', 'Off-spin'], ['legspin', 'Leg-spin']];

  root.SixesUI = { NAMES, esc, FORMATS, getFormat, applyVenueLabels, bowlerPun, ballStyle, BATTER_NAMES, BOWLER_ABBR, overs, bowlerName, fielderPos, fielderName,
    dismissal, howOut, createInnings, SHOT_CARDS, shotCardsHTML, shotIdFromName, DRILLS, DELIVERY_TYPES, DRILL_GOOD, drillStars, readBall };
  root.SCOUT_SHOT_CARDS = { SHOT_CARDS, shotCardsHTML }; // legacy global from the bundle
  applyVenueLabels(root.SCOUT_CFG);
  root.__bowlerPun = bowlerPun; root.__formats = FORMATS; root.__getFormat = getFormat;
})(typeof window !== 'undefined' ? window : globalThis);
