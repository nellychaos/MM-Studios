// Scout Sixes progression (PROGRESSION.md section 7, the core MMStudiosProgress): The Little Urn Series (7 fixtures and a Super Over
// final), achievements and looks-only unlocks. The fairness rules: no unlock reaches the sim (bats stay open), this file never calls the
// daily store and adds nothing to the ball log, and every achievement is checked at the end of an innings, so a ranked Daily Field
// never shows one in the middle of play.
import { HK } from './hooks.js'; // the shared __ handles: window on a dev host, private on the live site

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
  A('regular', 'Daily regular', 'A 7-day Daily Field streak.', c => (c.streak || 0) >= 7),
  // depth (DEPTH.md): ten more, to the Smash level of 20, three of them secret
  A('fifty', 'Half-century', '50 runs in one innings.', c => c.f.runs >= 50),
  A('duck', 'Golden duck', 'Out first ball.', c => c.f.balls.length >= 1 && c.f.balls[0].out, { secret: true }),
  A('fours', 'Boundary rider', 'Five fours in one innings.', c => c.f.balls.filter(b => b.runs === 4).length >= 5),
  A('rotator', 'Strike rotator', 'No dot ball in an innings of 12 balls or more.', c => c.f.balls.length >= 12 && c.f.balls.every(b => b.runs > 0)),
  A('spare', 'With balls to spare', 'Win a chase with 3 balls or more left.', c => c.f.won && c.f.max - c.f.balls.length >= 3),
  A('grounds', 'Grand tour', 'Bat at five different grounds.', (c, P) => P.count('playedAt') >= 5),
  A('superover', 'Super Over hero', 'Win a Super Over.', c => c.f.won && c.f.mode === 'superover'),
  A('barepaws', 'Bare paws', 'Win a chase at Elite.', c => c.f.won && c.f.helper === 'Off', { secret: true }),
  A('fullmarks', 'Full marks', 'All 24 stars in one series season.', (c, P) => P.seasonStars(P.season()) >= STOPS.length * 3, { on: 'stop' }),
  A('overseas', 'Overseas pro', 'Win a weekly event.', c => !!c.won, { on: 'event' })
];

// a weekly event reward (core/games.js events): win that week's event once to keep it; a missed one comes round again
function ev(id, slot, name, text, event, eventName, item, swatch, clip) {
  return Object.assign({ id, slot, name, text, how: `Win ${eventName.replace(/^The /, 'the ')}, a weekly event.`, from: { test: (c, P) => P.count('evwon', event) > 0 } }, item ? { item } : {}, swatch ? { swatch } : {}, clip ? { clip } : {});
}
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
  { id: 'title_urn', slot: 'title', name: 'Keeper of the ashtray', text: 'A title for the series screen.', how: 'Win the Boxing Day Brawl.', from: { titles: 1 } },
  // depth (DEPTH.md): a souvenir from every fixture, item colours, more six celebrations and titles, the weekly event rewards
  { id: 'wrist_white', slot: 'wrists', name: 'White sweatbands', text: 'The machine never sweats. Scout does.', swatch: '#F4F1EA', item: HEAD('wristbands', '#F4F1EA', '#c9c3b6'), how: 'Win Throwdowns at dawn.', from: { stop: 'dawn' } },
  { id: 'head_scrunchie', slot: 'head', name: 'Ear scrunchie', text: 'Keeps one ear out of the swing.', swatch: '#6CBFA0', item: HEAD('scrunchie', '#6CBFA0', '#2f6f5a'), how: 'Win Swing and a prayer.', from: { stop: 'swing' } },
  { id: 'head_dust', slot: 'head', name: 'Dust hat', text: 'The colour of the pitch by day two.', swatch: '#cfb27a', item: HEAD('bucket', '#cfb27a', '#8a6a3a'), how: 'Win Dust bowl.', from: { stop: 'dust' } },
  { id: 'head_baggy', slot: 'head', name: 'Baggy green', text: 'Worn in until it fits.', swatch: '#1f4d2b', item: HEAD('cap', '#1f4d2b', '#F5C563'), how: 'Win The leg-spin riddle.', from: { stop: 'riddle' } },
  { id: 'head_maroon', slot: 'head', name: 'Maroon cap', text: 'For a day of short balls survived.', swatch: '#7a1f2b', item: HEAD('cap', '#7a1f2b', '#F5C563'), how: 'Win Chin music.', from: { stop: 'chin' } },
  { id: 'col_own', slot: 'colours', name: 'Own colours', text: 'Each item in its own colours.', from: { start: true } },
  { id: 'col_whites', slot: 'colours', name: 'Test whites', text: 'For a week of Daily Fields in a row.', swatch: '#F4F1EA', how: 'Play the Daily Field 7 days in a row.', from: { streak: 7 } },
  { id: 'col_green', slot: 'colours', name: 'Pitch green', text: 'For a month of Daily Fields in a row.', swatch: '#4f8f3f', how: 'Play the Daily Field 30 days in a row.', from: { streak: 30 } },
  { id: 'col_gold', slot: 'colours', name: 'Urn gold', text: 'For the Little Urn.', swatch: '#F5C563', how: 'Win the Boxing Day Brawl.', from: { titles: 1 } },
  { id: 'cel_signal', slot: 'celebrate', name: 'Signal it yourself', text: 'Both arms up. The umpire was slow.', clip: 'signal_six', how: 'Achievement: Last-ball hero.', from: { ach: 'lastball' } },
  { id: 'cel_fist', slot: 'celebrate', name: 'Fist pump', text: 'One pump, eyes on the next ball.', clip: 'walkback_fist', how: 'Earn 6 stars in one series season.', from: { stars: 6 } },
  { id: 'cel_drive', slot: 'celebrate', name: 'Shadow drive', text: 'The shot again, for the cameras.', clip: 'cover_drive', how: 'Earn 12 stars in one series season.', from: { stars: 12 } },
  { id: 'cel_guard', slot: 'celebrate', name: 'Take guard again', text: 'Nothing to see here.', clip: 'take_guard', how: 'Three stars at The leg-spin riddle.', from: { test: (c, P) => Object.values(P.state().tour.stops.riddle || {}).some(r => r.stars && r.stars.every(Boolean)) } },
  { id: 'cel_slog', slot: 'celebrate', name: 'Air slog', text: 'Another one, at nothing at all.', clip: 'slog', how: 'Achievement: Half-century.', from: { ach: 'fifty' } },
  { id: 'title_tail', slot: 'title', name: 'Tail-ender', text: 'Everyone starts somewhere.', from: { start: true } },
  { id: 'title_middle', slot: 'title', name: 'Middle order', text: 'Three fixtures won.', how: 'Win 3 series fixtures.', from: { test: (c, P) => STOPS.filter(x => Object.values(P.state().tour.stops[x.id] || {}).some(r => r.stars && r.stars[0])).length >= 3 } },
  { id: 'title_twotime', slot: 'title', name: 'Two-time urn keeper', text: 'The Little Urn twice. Or more.', how: 'Win the Boxing Day Brawl in a second season.', from: { titles: 2 } },
  { id: 'title_habit', slot: 'title', name: 'Creature of the crease', text: 'Seven Daily Fields in a row.', how: 'Achievement: Daily regular.', from: { ach: 'regular' } },
  ev('ev_vicarage', 'head', "Vicar's straw hat", 'Borrowed for the afternoon. Returned with a dent.', 'vicarage', 'The Vicarage Tea Interval', HEAD('bucket', '#e3c98a', '#6b3b6b'), '#e3c98a'),
  ev('ev_calypso', 'colours', 'Calypso maroon', 'Maroon and gold, for Bridgetown.', 'calypso', 'The Calypso Slogfest', null, '#7a1f2b'),
  ev('ev_monsoon', 'celebrate', 'Puddle hop', 'A bounce on the spot. The outfield is wet.', 'monsoon', 'The Monsoon Mayhem', null, null, 'walkback_bounce'),
  ev('ev_picnic', 'title', 'Scone appreciator', 'Won at the Pavilion Picnic.', 'picnic', 'The Pavilion Picnic'),
  ev('ev_barbie', 'wrists', 'Sauce-red wristbands', 'Barbecue sauce. It will not wash out.', 'barbie', 'The Barbecue Bash', HEAD('wristbands', '#b3261e', '#5e130f'), '#b3261e'),
  ev('ev_floodlit', 'celebrate', 'Crowd wave', 'An arm out, side to side, for the night crowd.', 'floodlit', 'The Floodlit Frenzy', null, null, 'signal_four'),
  // new-venues (2026-10-29): the Wellington, Cape Town and Dharamsala events, from 2026-12-14
  ev('ev_gale', 'title', 'Weathervane', 'Chased it down in a Wellington gale.', 'gale', 'The Gale Force Gully'),
  ev('ev_tablecloth', 'colours', 'Cape slate', 'Slate and cloud white, for the mountain.', 'tablecloth', 'The Tablecloth Tussle', null, '#3f5a78'),
  ev('ev_altitude', 'title', 'Thin air specialist', 'Won where the big hits carry.', 'altitude', 'The High Altitude Hoick'),
  // the events of the three new bowlers (core/games.js, from 2026-12-14; DEPTH.md section 6)
  ev('ev_greysky', 'title', 'Seam reader', 'Read the seam, left the late one.', 'greysky', 'The Grey Sky Graft'),
  ev('ev_sightscreen', 'celebrate', 'Wipe the brow', 'A paw across the forehead. That was quick.', 'sightscreen', 'The Sightscreen Sprint', null, null, 'wipe_brow'),
  ev('ev_googly', 'head', 'Garden party hat', 'Lilac, with a green ribbon. For picking the googly.', 'googly', 'The Googly Garden Party', HEAD('sunhat', '#b9a3d6', '#3f7d4a'), '#b9a3d6')
];
// the item colours a worn colour set gives every item (app3d.js __sixesWear); col_own keeps each item's own colours
export const COLOURS = { col_whites: { main: '#F4F1EA', trim: '#c9c3b6' }, col_green: { main: '#4f8f3f', trim: '#F4F1EA' }, col_gold: { main: '#F5C563', trim: '#a87a22' }, ev_calypso: { main: '#7a1f2b', trim: '#F5C563' }, ev_tablecloth: { main: '#3f5a78', trim: '#F4F1EA' } };
export const SLOTS = [['head', 'Head', 'None'], ['wrists', 'Wrists', 'None'], ['colours', 'Item colours', null], ['celebrate', 'Six celebration', null], ['title', 'Title', 'None']];
// planned bowlers (DEPTH.md section 4): their souvenir joins the locker once the bowler type is in config.js (openProgress gets the ids)
export const PLANNED = [
  { type: 'swingbowler', name: 'Pat Cummquat', id: 'wrist_captain', slot: 'wrists', item: "Captain's armbands", text: 'He leads by example. Scout copies the bands.', kind: 'wristbands', colours: ['#1f3a68', '#F5C563'] },
  { type: 'tearaway', name: 'Kagiso Rhubarba', id: 'head_shades', slot: 'head', item: 'Sunglasses cap', text: 'The glasses stay on the peak, never on the eyes.', kind: 'shadescap', colours: ['#c43d6b', '#7a2140'] },
  { type: 'wristspin', name: 'Rashid Kale', id: 'head_kale', slot: 'head', item: 'Long-sleeve sun hat', text: 'Keeps the sun off a spinning wrist.', kind: 'sunhat', colours: ['#3f7d4a', '#F4F1EA'] }
];
// kind: the cast item (src/cast3d.js) Scout wears; the bowlers' own items are in config.js cast (sixes-cast: the shades cap is the tearaway's own kind)
const plannedUnlocks = types => PLANNED.filter(p => types.includes(p.type)).map(p => ({ id: p.id, slot: p.slot, name: p.item, text: p.text, swatch: p.colours[0],
  item: Object.assign(HEAD(p.kind, p.colours[0], p.colours[1]), p.kind === 'shadescap' ? { colours: { main: p.colours[0], trim: p.colours[1], accent: '#1d1d1f', leaf: '#F5C563' } } : {}), how: `Face ${p.name} in an innings.`, from: { test: (c, P) => P.count('faced', p.type) > 0 } }));

let P = null, DEFS = null;
// an unlock by id, the planned bowlers' souvenirs included once they are in the store (app3d.js puts the worn items on Scout)
export const unlockOf = id => (DEFS || defs()).unlocks.find(u => u.id === id) || null;
// the defs for the core store (exported for the tests); types: the bowler types in config.js, for the planned bowlers' souvenirs
export const defs = (types = []) => ({ stops: STOPS.map(s => ({ id: s.id, final: !!s.final })), achievements: ACHIEVEMENTS, unlocks: UNLOCKS.concat(plannedUnlocks(types)) });
export function openProgress(o = {}) {
  const MP = o.core || (typeof window !== 'undefined' && window.MMStudiosProgress); if (!MP || (P && !o.core)) return P;
  DEFS = defs(o.types || []);
  P = MP.create(Object.assign({ game: 'sixes', defs: DEFS }, o.backend ? { backend: o.backend } : {}, o.now ? { now: o.now } : {}));
  if (!P.wearing('celebrate')) P.wear('celebrate', 'cel_bat'); // the default six celebration
  if (P.state().wear.colours === undefined) P.wear('colours', 'col_own');
  if (P.state().wear.title === undefined) P.wear('title', 'title_tail');
  if (typeof window !== 'undefined' && !o.core) HK.__sixesProgress = P;
  return P;
}
export const progress = () => P;
export const stopById = id => STOPS.find(s => s.id === id) || null;

// the innings tracker: facts about each ball, read after the ball from the sim's result (never during it)
let cur = null;
export function beginInnings(o) { cur = { venue: o.venue, stop: o.stop || null, mode: o.mode, balls: [], faced: new Set() }; }
export function ball(S, G) {
  if (!cur || !S || !S.result) return; const r = S.result, d = S.d || {}, bw = (d.bowler || '');
  cur.balls.push({ runs: r.runs | 0, out: !!r.out, how: String(r.how || ''), boundary: /FOUR|SIX/.test(r.how || ''), leave: !!(S.bat && S.bat.leave),
    short: d.variation === 'short', fast: /express|bouncer|quick|tearaway|swingbowler/.test(bw), az: S.launchAz ?? null });
  if (bw) cur.faced.add(bw);
}
// the end of an innings: { runs, wkts, target, pro, streak }. Returns { awards (achievements and unlocks), stop: { stars, gained, champion } | null }
export function endInnings(o) {
  if (!P || !cur) { cur = null; return { awards: [], stop: null }; }
  const f = Object.assign({}, cur, { runs: o.runs | 0, wkts: o.wkts | 0, full: !!o.full, won: !!(o.target && o.runs >= o.target), max: o.maxBalls || 12, helper: o.helper || '' });
  if (cur.mode !== 'nets' && cur.venue && cur.venue !== 'nets') P.bump('playedAt', cur.venue);
  for (const t of cur.faced) if (PLANNED.some(p => p.type === t)) P.bump('faced', t); // only the planned types: the counters stay small
  let awards = P.check('innings', { f, streak: o.streak || 0 }), stop = null, event = null; const S0 = cur.stop && stopById(cur.stop);
  if (o.event) { const e = o.event, c = 'ev' + e.week.slice(0, 4), prev = P.count(c, e.week), best = o.rank > prev; // the week's best (merge keeps the higher)
    if (best) P.bump(c, e.week, o.rank - prev); if (f.won && !P.count('evwon', e.id)) P.bump('evwon', e.id);
    event = { e, best, prev, won: f.won }; awards = awards.concat(P.check('event', { won: f.won, event: e.id })); }
  if (S0) {
    stop = P.recordStop(S0.id, { won: f.won, goal: f.won && !!S0.g(f), pro: f.won && !!o.pro, best: `${f.runs}/${f.wkts}` });
    if (f.won) P.bump('wonAt', S0.venue);
    awards = awards.concat(P.check('stop', { f })); if (stop.champion) awards = awards.concat(P.check('title', { f }));
  }
  const facts = { sixes: f.balls.filter(b => b.runs === 6).length, fours: f.balls.filter(b => b.runs === 4).length, leaves: f.balls.filter(b => b.leave && !b.out).length, runs: f.runs }; // for the daily goals
  cur = null; return { awards, stop, event, won: f.won, facts };
}
