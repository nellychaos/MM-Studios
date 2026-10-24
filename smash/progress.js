// Scout Smash progression (PROGRESSION.md): the Jumbo Ears Tour, the 20 achievements, Scout's locker, and the facts each
// point and match give them. The store and the engine are the core's (core/mm-studios-progress.js); this file is content and
// detection. Nothing here reaches the sim: a tour stop is a normal match with the player's own kit and helper, and the locker
// only changes what Scout wears and how he celebrates. Plain JS, no DOM. Browser global: window.SmashProgress. Node: require.
(function (root) {
  const FORMATS = ['tiebreak', 'shortset', 'set', 'match'];
  // the tour (season 1 formats; each later season is one format longer, capped at best of three)
  const STOPS = [
    { id: 's1', name: 'The Sandwich Invitational', opp: 'dusty', surface: 'grass', format: 'tiebreak', goal: 'margin4', goalText: 'Win by 4 points or more' },
    { id: 's2', name: 'The Net Post Cup', opp: 'chewitt', surface: 'hard', format: 'tiebreak', goal: 'returnWinner', goalText: 'Hit a winner off his serve (a return winner)' },
    { id: 's3', name: 'The Poker Face Trophy', opp: 'borg', surface: 'clay', format: 'shortset', goal: 'rally12', goalText: 'Win a rally of 12 shots or more' },
    { id: 's4', name: 'The Wrong Way Round Robin', opp: 'martina', surface: 'grass', format: 'shortset', goal: 'pass', goalText: 'Pass her with a winner while she is at the net' },
    { id: 's5', name: 'The Changeover Snack Masters', opp: 'chomp', surface: 'hard', format: 'shortset', goal: 'errors3', goalText: 'Win with 3 errors or fewer' },
    { id: 's6', name: 'The Woolly Hat Marathon', opp: 'furry', surface: 'clay', format: 'set', goal: 'dropLob', goalText: 'Win a point with a drop shot or a lob' },
    { id: 's7', name: 'The Yawning Grand Prix', opp: 'pete', surface: 'hard', format: 'set', goal: 'break', goalText: 'Break his serve' },
    { id: 's8', name: 'The Chompionships', opp: 'steffi', surface: 'grass', format: 'set', goal: 'aces3', goalText: 'Hit 3 aces or more', final: true }
  ];
  const TOUR = 'The Jumbo Ears Tour';
  const formatFor = (stop, season) => FORMATS[Math.min(FORMATS.length - 1, FORMATS.indexOf(stop.format) + Math.max(0, (season || 1) - 1))];
  const PRO = ['advanced', 'elite']; // the Light and Off helpers: the third star
  // a stop's goal from the match facts (m: matchFacts below)
  const GOALS = {
    margin4: m => m.ptsFor - m.ptsAgainst >= 4, returnWinner: m => m.returnWinners >= 1, rally12: m => m.rallyWon >= 12, pass: m => m.passes >= 1,
    errors3: m => m.st.errors <= 3, dropLob: m => m.dropLob >= 1, break: m => m.breaks >= 1, aces3: m => m.st.aces >= 3
  };

  // ---- the locker: souvenirs (what Scout wears), item colours, celebrations, titles. All looks; none reaches the sim ----
  const COLOURS = { brown: { main: '#3a2c27', trim: '#F2EBE8' }, cream: { main: '#F2EBE8', trim: '#3a2c27' }, green: { main: '#6CBFA0', trim: '#F2EBE8' }, gold: { main: '#E8B64A', trim: '#3a2c27' } };
  const SOUVENIR = { // the item spec for cast3d.js; colours come from the worn colour set
    bucket: { kind: 'bucket' }, capback: { kind: 'cap', back: true, badge: false }, headband: { kind: 'headband' }, visor: { kind: 'visor' },
    cap: { kind: 'cap', badge: false }, beanie: { kind: 'beanie' }, scrunchie: { kind: 'scrunchie', ear: 'L' }, wristbands: { kind: 'wristbands' }
  };
  const CELEBRATE = { // after Scout wins a point: a clip in scout_clips.glb (render3d.js plays it like an opponent's cast reaction)
    leap: { clip: 'celebrate', face: 'happy' }, airsmash: { clip: 'smash', face: 'happy' }, hops: { clip: 'split_step', reps: 3, face: 'happy' },
    shadowfh: { clip: 'forehand', face: 'happy' }, lap: { clip: 'run', rate: 1.3, reps: 2, face: 'happy' }, poker: { clip: 'idle', face: 'none' }, salute: { clip: 'volley_fh', face: 'happy' }
  };
  const stopWon = (P, id) => Object.values(P.state().tour.stops[id] || {}).some(r => r.stars && r.stars[0]);
  const UNLOCKS = [
    { id: 'bucket', slot: 'head', name: 'Bucket hat', text: 'Tim Henmunch’s spare. Smells faintly of sandwiches.', from: { stop: 's1' }, how: 'Win the Sandwich Invitational' },
    { id: 'capback', slot: 'head', name: 'Backwards cap', text: 'Lleyton Chewitt wears his this way. So does Scout now.', from: { stop: 's2' }, how: 'Win the Net Post Cup' },
    { id: 'headband', slot: 'head', name: 'Headband', text: 'Bjorn Boing’s. It shows no feelings either.', from: { stop: 's3' }, how: 'Win the Poker Face Trophy' },
    { id: 'visor', slot: 'head', name: 'Visor', text: 'Martina Netratilova’s. Keeps the sun out at the net.', from: { stop: 's4' }, how: 'Win the Wrong Way Round Robin' },
    { id: 'cap', slot: 'head', name: 'Cap', text: 'Novak Jogovic’s, without the carrot. He ate it.', from: { stop: 's5' }, how: 'Win the Changeover Snack Masters' },
    { id: 'beanie', slot: 'head', name: 'Woolly hat', text: 'Andy Furry brought two, just in case.', from: { stop: 's6' }, how: 'Win the Woolly Hat Marathon' },
    { id: 'scrunchie', slot: 'head', name: 'Scrunchie', text: 'Steffi Grass’s. One ear only, the forehand side.', from: { stop: 's8' }, how: 'Win the Chompionships' },
    { id: 'wristbands', slot: 'wrists', name: 'Wristbands', text: 'Pete Hopras’s. Wipes a bored face between aces.', from: { stop: 's7' }, how: 'Win the Yawning Grand Prix' },
    { id: 'brown', slot: 'colours', name: 'Brown and cream', text: 'The house colours.', from: { start: true } },
    { id: 'cream', slot: 'colours', name: 'Cream and brown', text: 'For a week of dailies in a row.', from: { streak: 7 }, how: 'Play the daily 7 days in a row' },
    { id: 'green', slot: 'colours', name: 'Court green', text: 'For a month of dailies in a row.', from: { streak: 30 }, how: 'Play the daily 30 days in a row' },
    { id: 'gold', slot: 'colours', name: 'Champion gold', text: 'For the Jumbo Ears.', from: { titles: 1 }, how: 'Win the Chompionships' },
    { id: 'leap', slot: 'celebrate', name: 'The leap', text: 'Up, ears first.', from: { start: true } },
    { id: 'airsmash', slot: 'celebrate', name: 'Air smash', text: 'An overhead at nothing at all.', from: { ach: 'title_track' }, how: 'Achievement: Title track' },
    { id: 'hops', slot: 'celebrate', name: 'Hop, hop, hop', text: 'Three small hops. A rabbit thing.', from: { stars: 6 }, how: 'Earn 6 stars in one tour season' },
    { id: 'shadowfh', slot: 'celebrate', name: 'Shadow forehand', text: 'The winner again, without the ball.', from: { stars: 12 }, how: 'Earn 12 stars in one tour season' },
    { id: 'lap', slot: 'celebrate', name: 'Lap of honour', text: 'A short run. Two short runs.', from: { ach: 'passport' }, how: 'Achievement: Passport stamped' },
    { id: 'poker', slot: 'celebrate', name: 'Poker face', text: 'Nothing. Not a flicker.', from: { test: (c, P) => Object.values(P.state().tour.stops.s3 || {}).some(r => r.stars && r.stars.every(Boolean)) }, how: 'Three stars at the Poker Face Trophy' },
    { id: 'salute', slot: 'celebrate', name: 'Volley salute', text: 'A crisp volley to the crowd.', from: { drillStars: 18 }, how: 'Earn 18 drill stars' },
    { id: 'club', slot: 'title', name: 'Club hitter', text: 'Everyone starts here.', from: { start: true } },
    { id: 'regular', slot: 'title', name: 'Tour regular', text: 'Three tour stops won.', from: { test: (c, P) => STOPS.filter(s => stopWon(P, s.id)).length >= 3 }, how: 'Win 3 tour stops' },
    { id: 'finalist', slot: 'title', name: 'Finalist', text: 'Through to the Chompionships.', from: { stop: 's7' }, how: 'Reach the Chompionships' },
    { id: 'champion', slot: 'title', name: 'Jumbo Ears champion', text: 'Winner of the Chompionships.', from: { titles: 1 }, how: 'Win the Chompionships' },
    { id: 'twotime', slot: 'title', name: 'Two-time champion', text: 'Won the Chompionships twice. Or more.', from: { titles: 2 }, how: 'Win the Chompionships in a second season' },
    { id: 'whisperer', slot: 'title', name: 'Machine whisperer', text: 'Three stars on every drill.', from: { ach: 'whisperer' }, how: 'Three stars on every drill' },
    { id: 'habit', slot: 'title', name: 'Creature of habit', text: 'Seven dailies in a row.', from: { ach: 'habit' }, how: 'Play the daily 7 days in a row' }
  ];
  const SLOTS = [['head', 'Head', 'Nothing'], ['wrists', 'Wrists', 'Nothing'], ['colours', 'Item colours'], ['celebrate', 'Celebration'], ['title', 'Title']];
  const DEFAULT_WEAR = { colours: 'brown', celebrate: 'leap', title: 'club' };

  // ---- the 20 achievements. on: the moment the game checks them ('point', 'match', 'stop', 'drill', 'title') ----
  const ACH = [
    { id: 'mp_ace', name: 'Serve and goodnight', text: 'Win the match with an ace on match point.', on: 'point', test: c => c.won && c.how === 'ace' && c.res === 'match' },
    { id: 'passport', name: 'Passport stamped', text: 'Win a match on grass, on hard court and on clay.', on: 'match', test: (c, P) => P.count('won') >= 3 },
    { id: 'bagel', name: 'Bagel with everything', text: 'Win without the opponent scoring: 7-0 in a tiebreak, or every set to love.', on: 'match', test: c => c.won && c.bagel },
    { id: 'rabbit_foot', name: 'Rabbit’s foot', text: 'Win a match after facing a match point.', on: 'match', test: c => c.won && c.facedMP },
    { id: 'pen_pals', name: 'Pen pals', text: 'Play a rally of 20 shots or more.', on: 'point', test: c => c.shots >= 20 },
    { id: 'floor_show', name: 'Floor show', text: 'Dive for a ball and still win the point.', on: 'point', test: c => c.won && c.dive },
    { id: 'feather', name: 'Feather duster', text: 'Hit a drop shot winner.', on: 'point', test: c => c.won && c.how === 'winner' && c.kind === 'drop' },
    { id: 'over_top', name: 'Over the top', text: 'Lob an opponent who is at the net, for a winner.', on: 'point', test: c => c.won && c.how === 'winner' && c.kind === 'lob' && c.oppAtNet },
    { id: 'title_track', name: 'Title track', text: 'Hit a smash winner.', on: 'point', test: c => c.won && c.how === 'winner' && c.kind === 'smash' },
    { id: 'net_worth', name: 'Net worth', text: 'Win 5 points at the net (volley, half-volley or smash) in one match.', on: 'match', test: c => c.netPoints >= 5 },
    { id: 'speeding', name: 'Speeding fine', text: 'Land a serve at 180 km/h or more.', on: 'point', test: c => c.serveKmh >= 180 },
    { id: 'spotless', name: 'Not a hair out of place', text: 'Win a match with no errors and no double faults.', on: 'match', test: c => c.won && c.st.errors === 0 && c.st.df === 0 },
    { id: 'ace_stack', name: 'Ace stack', text: 'Hit 5 aces in one match.', on: 'match', test: c => c.st.aces >= 5 },
    { id: 'yips', name: 'The yips', text: 'Hit 3 double faults in one game.', on: 'point', secret: true, test: c => c.dfInGame >= 3 },
    { id: 'full_house', name: 'Full house', text: 'Beat all eight opponents.', on: 'match', test: (c, P) => P.count('beat') >= 8 },
    { id: 'jumbo', name: 'Jumbo Ears', text: 'Win the Chompionships.', on: 'stop', test: c => !!c.champion },
    { id: 'teachers_pet', name: 'Teacher’s pet', text: 'Earn all 24 stars in one tour season.', on: 'stop', test: (c, P) => P.seasonStars(c.season) >= STOPS.length * 3 },
    { id: 'whisperer', name: 'Machine whisperer', text: 'Three stars on every drill.', on: 'drill', test: c => c.drillMax > 0 && c.drillStars >= c.drillMax },
    { id: 'habit', name: 'Creature of habit', text: 'Play the daily 7 days in a row.', on: ['title', 'daily'], secret: true, test: c => c.streak >= 7 },
    { id: 'no_stab', name: 'No stabilisers', text: 'Win a match with the helper Off.', on: 'match', secret: true, test: c => c.won && c.helper === 'elite' }
  ];

  // ---- the facts, from the sim's point log and the score (read after the point; nothing is written back) ----
  // one per match
  const track = () => ({ facedMP: false, netPoints: 0, dfGame: 0, rallyWon: 0, returnWinners: 0, passes: 0, dropLob: 0, breaks: 0, pre: null });
  // before each point: does the opponent have match point, who serves, is it a tiebreak (Sc = SmashScore)
  function prePoint(T, M, Sc) {
    if (!M || M.winner != null) { T.pre = null; return; }
    const X = JSON.parse(JSON.stringify(M)); T.pre = { mp: Sc.point(X, 1) === 'match', srv: Sc.serverOf(M), tb: !!M.tiebreak };
    if (T.pre.mp) T.facedMP = true;
  }
  // after a scored point: S = the sim state (S.result, S.log, S.pl), res = 'point' | 'game' | 'set' | 'match'. Returns the point facts.
  function point(T, S, res) {
    const R = S.result, won = R.winner === 'H', log = S.log || [], pre = T.pre || {};
    let kind = null, dive = false, serveKmh = 0, pend = null;
    for (const e of log) {
      if (e.type === 'hit' && e.who === 'H') kind = e.kind;
      else if (e.type === 'dive' && e.who === 'H') dive = true;
      else if (e.type === 'serve') { if (pend) serveKmh = Math.max(serveKmh, pend); pend = e.who === 'H' ? Math.round(e.speed * 3.6) : null; }
      else if (e.type === 'fault' || e.type === 'let') pend = null;
    }
    if (pend) serveKmh = Math.max(serveKmh, pend);
    const O = S.pl && S.pl.O, oppAtNet = !!O && (!!O.atNet || Math.abs(O.y) < 6.4);
    const lastH = [...log].reverse().find(e => e.type === 'hit' || e.type === 'serve'); // the last stroke of the point
    const scoutLast = !!lastH && lastH.who === 'H' && lastH.type === 'hit';
    if (R.how === 'double fault' && R.winner === 'O') T.dfGame++;
    const dfInGame = T.dfGame; if (res && res !== 'point') T.dfGame = 0;
    if (won && R.how === 'winner' && scoutLast && ['volley', 'half-volley', 'smash'].includes(kind)) T.netPoints++;
    if (won) T.rallyWon = Math.max(T.rallyWon, R.shots || 0);
    const returnWinner = won && R.how === 'winner' && pre.srv === 1 && R.shots === 2;
    if (returnWinner) T.returnWinners++;
    if (won && R.how === 'winner' && scoutLast && oppAtNet) T.passes++;
    if (won && R.how === 'winner' && scoutLast && (kind === 'drop' || kind === 'lob')) T.dropLob++;
    if (won && res && res !== 'point' && pre.srv === 1 && !pre.tb) T.breaks++;
    return { won, how: R.how, res, kind: scoutLast ? kind : null, dive, serveKmh, oppAtNet, shots: R.shots || 0, dfInGame, returnWinner };
  }
  // after the match: M = the finished match, st = Scout's stats { winners, errors, aces, df }, helper = the helper key
  function match(T, M, st, o) {
    const ptsFor = M.log.filter(x => x === 0).length, ptsAgainst = M.log.length - ptsFor, won = M.winner === 0;
    const bagel = M.fmt.tiebreakOnly ? M.points[1] === 0 : M.sets.length > 0 && M.sets.every(s => s[1] === 0);
    return Object.assign({ won, ptsFor, ptsAgainst, bagel, st: Object.assign({ winners: 0, errors: 0, aces: 0, df: 0 }, st), facedMP: T.facedMP, netPoints: T.netPoints,
      rallyWon: T.rallyWon, returnWinners: T.returnWinners, passes: T.passes, dropLob: T.dropLob, breaks: T.breaks }, o || {});
  }
  // a finished tour match: the stars it earns (the core keeps the best)
  function stopResult(stop, m) { return { won: m.won, goal: m.won && !!GOALS[stop.goal](m), pro: m.won && PRO.includes(m.helper), best: m.score }; }

  // what Scout wears in the 3D view (render3d.js setScout): the items in the worn colours, and the celebration
  function scoutKit(P) {
    const col = COLOURS[P.wearing('colours') || 'brown'] || COLOURS.brown, items = [];
    for (const sl of ['head', 'wrists']) { const id = P.wearing(sl); if (id && SOUVENIR[id]) items.push(Object.assign({}, SOUVENIR[id], { colours: { main: col.main, trim: col.trim, accent: col.trim, leaf: col.trim } })); }
    const cel = CELEBRATE[P.wearing('celebrate')] ? P.wearing('celebrate') : 'leap';
    // the leap is Scout's own reaction on main (render3d.js reactionFor), so it sets nothing: his reactions stay as they were
    return { key: items.map(i => i.kind + (i.back ? 'b' : '')).join('+') + '/' + (P.wearing('colours') || 'brown') + '/' + cel, items, win: cel === 'leap' ? null : CELEBRATE[cel] };
  }
  // the title under Scout's name (a champion counts their titles)
  function titleOf(P) {
    const id = P.wearing('title') || 'club', U = UNLOCKS.find(u => u.id === id) || UNLOCKS.find(u => u.id === 'club'), n = P.titles();
    return id === 'twotime' && n > 2 ? `${n}-time champion` : U.name;
  }
  const defs = () => ({ stops: STOPS, achievements: ACH, unlocks: UNLOCKS });
  // the progress store for Smash: the core's, with these defs; the worn items start at the defaults
  function open(Core, o) {
    const P = Core.create(Object.assign({ game: 'smash', defs: defs() }, o || {}));
    const W = P.state().wear; for (const k in DEFAULT_WEAR) if (W[k] === undefined) W[k] = DEFAULT_WEAR[k];
    return P;
  }

  const API = { TOUR, STOPS, FORMATS, GOALS, PRO, COLOURS, SOUVENIR, CELEBRATE, UNLOCKS, SLOTS, ACH, DEFAULT_WEAR, formatFor, track, prePoint, point, match, stopResult, scoutKit, titleOf, defs, open };
  if (typeof module !== 'undefined') module.exports = API; else root.SmashProgress = API;
})(this);
