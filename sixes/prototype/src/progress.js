// Scout Sixes progression (PROGRESSION.md section 7, the core MMStudiosProgress): The Little Urn Series (7 fixtures and a Super Over
// final), achievements and looks-only unlocks. The fairness rules: no unlock reaches the sim (bats stay open), this file never calls the
// daily store and adds nothing to the ball log, and every achievement is checked at the end of an innings, so a ranked Daily Field
// never shows one in the middle of play.

// the fixtures: an innings against one attack on one ground, with a target. Season n adds 4 runs (the Super Over final adds 2).
export const STOPS = [
  { id: 'dawn',   no: '1', title: 'Throwdowns at dawn',  venue: 'english',        attack: ['machine'],             balls: 12, wkts: 3, target: 15, goal: 'No wicket lost',              g: f => f.wkts === 0 },
  { id: 'green',  no: '2', title: 'First morning',       venue: 'village',      attack: ['trundler', 'clubspin'], balls: 12, wkts: 3, target: 20, goal: 'A four through the off side', g: f => f.balls.some(b => b.runs === 4 && b.az > 20 && b.az < 135) },
  { id: 'turn',   no: '3', title: 'Turning pitch',       venue: 'subcontinent', attack: ['offspin'],             balls: 12, wkts: 3, target: 18, goal: 'Hit a six',                   g: f => f.balls.some(b => b.runs === 6) },
  { id: 'swing',  no: '4', title: 'Swing and a prayer',  venue: 'english',      attack: ['quick'],               balls: 12, wkts: 3, target: 22, goal: 'Leave 2 balls',               g: f => f.balls.filter(b => b.leave && !b.out).length >= 2 },
  { id: 'dust',   no: '5', title: 'Dust bowl',           venue: 'subcontinent', attack: ['offspin', 'quick'],    balls: 12, wkts: 3, target: 24, goal: 'Hit 2 sixes',                 g: f => f.balls.filter(b => b.runs === 6).length >= 2 },
  { id: 'riddle', no: '6', title: 'The leg-spin riddle', venue: 'aussie',       attack: ['legspin'],             balls: 12, wkts: 3, target: 26, goal: 'No dot ball in the last over', g: f => f.balls.length >= 12 && f.balls.slice(6).every(b => b.runs > 0) },
  { id: 'chin',   no: '7', title: 'Chin music',          venue: 'bridgetown',   attack: ['express', 'bouncer'],  balls: 12, wkts: 3, target: 28, goal: 'A six off a short ball',      g: f => f.balls.some(b => b.runs === 6 && b.short) },
  { id: 'final',  no: 'F', title: 'The Boxing Day Brawl', venue: 'aussie',      attack: ['express'],             balls: 6,  wkts: 2, target: 16, goal: 'Win it with a six', final: true, superover: true, g: f => f.won && f.balls.length && f.balls[f.balls.length - 1].runs === 6 }
];
export const targetFor = (s, season) => s.target + (Math.max(1, season) - 1) * (s.superover ? 2 : 4);

// the achievements: all checked on 'innings' (the end of an innings) from the innings facts, or on 'stop' and 'title'
const A = (id, name, text, test, o) => Object.assign({ id, name, text, on: 'innings', test }, o || {});
export const ACHIEVEMENTS = [
  A('lastball', 'Last-ball hero', 'A six off the last ball of an innings.', c => c.f.full && c.f.balls.length && c.f.balls[c.f.balls.length - 1].runs === 6),
  A('bigrope', 'Over the long rope', 'A six at Bridgetown, the biggest ground.', c => c.f.venue === 'bridgetown' && c.f.balls.some(b => b.runs === 6)),
  A('sticky', 'Sticky wicket', 'Bat out 12 balls with no boundary and no wicket lost.', c => c.f.balls.length >= 12 && c.f.wkts === 0 && c.f.balls.every(b => b.runs < 4)),
  A('three', 'Run like the wind', 'Run three off one ball.', c => c.f.balls.some(b => b.runs === 3 && !b.boundary)),
  A('runout', 'Ran out of luck', 'Run out going for a third.', c => c.f.balls.some(b => b.out && /RUN OUT/.test(b.how) && b.runs >= 2), { secret: true }),
  A('storm', 'Weathered the storm', 'Three short balls in a row from a fast bowler, and still in.', c => { let n = 0; for (const b of c.f.balls) { n = b.short && b.fast && !b.out ? n + 1 : 0; if (n >= 3) return true; } return false; }),
  A('sixsixes', 'Six sixes', 'Six sixes in one innings.', c => c.f.balls.filter(b => b.runs === 6).length >= 6),
  A('fullset', 'Full set', 'Win a fixture at every ground of the series.', (c, P) => P.count('wonAt') >= 6, { on: 'stop' }),
  A('boxing', 'Boxing Day', 'Win the Boxing Day Brawl.', () => true, { on: 'title' }),
  A('regular', 'Daily regular', 'A 7-day Daily Field streak.', c => (c.streak || 0) >= 7)
];

// the unlocks: looks only (Scout's head item and his six celebration) and titles; a bat is never locked
const HEAD = (kind, main, trim) => ({ kind, colours: { main, trim, accent: '#F2EBE8', leaf: '#4f9a3a' } });
export const UNLOCKS = [
  { id: 'head_cap', slot: 'head', name: 'Blue cap', text: 'The club cap.', swatch: '#196B8E', item: HEAD('cap', '#196B8E', '#0f4560'), from: { start: true } },
  { id: 'head_bucket', slot: 'head', name: 'Sun hat', text: 'For a long day in the field.', swatch: '#e9e2c9', item: HEAD('bucket', '#e9e2c9', '#196B8E'), how: 'Win First morning.', from: { stop: 'green' } },
  { id: 'head_band', slot: 'head', name: 'Red sweatband', text: 'Earned the hard way.', swatch: '#E65C3B', item: HEAD('headband', '#E65C3B', '#8a2a18'), how: 'Run three off one ball.', from: { ach: 'three' } },
  { id: 'head_visor', slot: 'head', name: 'Gold visor', text: 'For the Little Urn winner.', swatch: '#F5C563', item: HEAD('visor', '#F5C563', '#a87a22'), how: 'Win the Boxing Day Brawl.', from: { titles: 1 } },
  { id: 'wrist_bands', slot: 'wrists', name: 'Orange wristbands', text: 'Six sixes on your wrists.', swatch: '#FF5408', item: HEAD('wristbands', '#FF5408', '#a83a06'), how: 'Hit six sixes in one innings.', from: { ach: 'sixsixes' } },
  { id: 'cel_bat', slot: 'celebrate', name: 'Bat raise', text: 'The bat up after a six.', clip: 'celebrate_bat', from: { start: true } },
  { id: 'cel_jump', slot: 'celebrate', name: 'The leap', text: 'Both paws up after a six.', clip: 'celebrate', how: 'Win Turning pitch.', from: { stop: 'turn' } },
  { id: 'title_nets', slot: 'title', name: 'Machine breaker', text: 'A title for the series screen.', how: 'Win Throwdowns at dawn.', from: { stop: 'dawn' } },
  { id: 'title_urn', slot: 'title', name: 'Keeper of the ashtray', text: 'A title for the series screen.', how: 'Win the Boxing Day Brawl.', from: { titles: 1 } }
];
export const SLOTS = [['head', 'Head', 'None'], ['wrists', 'Wrists', 'None'], ['celebrate', 'Six celebration', null], ['title', 'Title', 'None']];

let P = null;
export function openProgress() {
  const MP = typeof window !== 'undefined' && window.MMStudiosProgress; if (!MP || P) return P;
  P = MP.create({ game: 'sixes', defs: { stops: STOPS.map(s => ({ id: s.id, final: !!s.final })), achievements: ACHIEVEMENTS, unlocks: UNLOCKS } });
  if (!P.wearing('celebrate')) P.wear('celebrate', 'cel_bat'); // the default six celebration
  return (window.__sixesProgress = P);
}
export const progress = () => P;
export const stopById = id => STOPS.find(s => s.id === id) || null;

// the innings tracker: facts about each ball, read after the ball from the sim's result (never during it)
let cur = null;
export function beginInnings(o) { cur = { venue: o.venue, stop: o.stop || null, mode: o.mode, balls: [] }; }
export function ball(S, G) {
  if (!cur || !S || !S.result) return; const r = S.result, d = S.d || {}, bw = (d.bowler || '');
  cur.balls.push({ runs: r.runs | 0, out: !!r.out, how: String(r.how || ''), boundary: /FOUR|SIX/.test(r.how || ''), leave: !!(S.bat && S.bat.leave),
    short: d.variation === 'short', fast: /express|bouncer|quick/.test(bw), az: S.launchAz ?? null });
}
// the end of an innings: { runs, wkts, target, pro, streak }. Returns { awards (achievements and unlocks), stop: { stars, gained, champion } | null }
export function endInnings(o) {
  if (!P || !cur) { cur = null; return { awards: [], stop: null }; }
  const f = Object.assign({}, cur, { runs: o.runs | 0, wkts: o.wkts | 0, full: !!o.full, won: !!(o.target && o.runs >= o.target) });
  let awards = P.check('innings', { f, streak: o.streak || 0 }), stop = null; const S0 = cur.stop && stopById(cur.stop);
  if (S0) {
    stop = P.recordStop(S0.id, { won: f.won, goal: f.won && !!S0.g(f), pro: f.won && !!o.pro, best: `${f.runs}/${f.wkts}` });
    if (f.won) P.bump('wonAt', S0.venue);
    awards = awards.concat(P.check('stop', { f })); if (stop.champion) awards = awards.concat(P.check('title', { f }));
  }
  cur = null; return { awards, stop, won: f.won };
}
