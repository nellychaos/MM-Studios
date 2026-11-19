// The difficulty curves (DIFFICULTY.md "The target curves"): each one a target and the measurement on the real sims that checks it.
// measure(k) runs the bots with sample sizes scaled by k (check.js: a quick k; run.js: a full k) and returns a number.
// slack = how far a quick sample may sit on the wrong side of the target before check.js fails it (the quick samples are small).
const L = require('./lib.js'), SM = require('./smash.js'), SX0 = require('./sixes.js'), SW = require('./swing.js'), RW = require('../../core/mm-studios-rewards.js');
// every stat of the start racquet and bat at its cap (REWARDS.md: 5 steps of about 1 percent), for the curves that keep skill ahead of upgrades
const FULL = id => RW.mods(id, Object.fromEntries(Object.keys(RW.STATS[RW.item(id).slot]).map(k => [k, RW.MAX_STEP])));
// heavy: the curve plays hundreds of Sixes innings (30 s to minutes); check.js --quick (in npm test) leaves it out, the gate's curves
// step and the nightly run it. The bots are seeded, so a Daily Field with the same options gives the same result: it is played once in
// a run (SX4 reads SX3's innings, SX9 reads those of SX6, SX7 and SX8).
const memo = new Map(), SX = Object.assign({}, SX0, { daily: o => { const k = JSON.stringify(o); if (!memo.has(k)) memo.set(k, SX0.daily(o)); return memo.get(k); } });
const n = (k, base) => Math.max(2, Math.round(base * k));

const CURVES = [
  // ---- Scout Smash ----
  { id: 'SM1', game: 'Smash', text: 'Guided match, timing step (Coach): a first-go player lands a ball in within 3 tries', unit: 'share of players', op: '>=', target: 0.9, slack: 0.1,
    measure: k => L.share(SM.guided({ skill: 'first', players: n(k, 12), steps: ['timing'] }).timing.first, x => x <= 3) },
  { id: 'SM2', game: 'Smash', text: 'Guided match: the median first-go player meets every step\'s target (timing, aim, serve) within 8 tries, before Skip pulses', unit: 'tries, worst step', op: '<=', target: 8, slack: 1,
    measure: k => { const g = SM.guided({ skill: 'first', players: n(k, 12), steps: ['timing', 'aim', 'serve'] }); return Math.max(...['timing', 'aim', 'serve'].map(s => L.q(g[s].done, 0.5))); } },
  { id: 'SM3', game: 'Smash', text: 'Daily Tiebreak at Hints (the default): a median player wins the points of a rally game against the Intermediate opponent', unit: 'points won vs Bjorn Boing', op: '>=', target: 0.6, slack: 0.08,
    measure: k => SM.points({ skill: 'median', players: n(k, 3), points: 20, opp: 'borg', guides: 'intermediate' }).win },
  { id: 'SM4', game: 'Smash', text: 'Daily Tiebreak at Hints: a first-go player wins half the points against the Beginner opponent', unit: 'points won vs Tim Henmunch', op: '>=', target: 0.5, slack: 0.08,
    measure: k => SM.points({ skill: 'first', players: n(k, 3), points: 20, opp: 'dusty', guides: 'intermediate' }).win },
  { id: 'SM5', game: 'Smash', text: 'The top stays hard: a good player at Off wins no more than 40 percent of points against the Elite opponent (MECHANICS.md: about a third at 25 ms)', unit: 'points won vs Steffi Grass', op: '<=', target: 0.4, slack: 0.08,
    measure: k => SM.points({ skill: 'good', players: n(k, 3), points: 20, opp: 'steffi', guides: 'elite' }).win },
  { id: 'SM6', game: 'Smash', text: 'The ladder: Novak Jogovic (Advanced) is no harder than Steffi Grass (Elite) for a good player at Light', unit: 'points won vs Novak minus vs Steffi', op: '>=', target: 0, slack: 0.08,
    measure: k => SM.points({ skill: 'good', players: n(k, 3), points: 20, opp: 'chomp', guides: 'advanced' }).win - SM.points({ skill: 'good', players: n(k, 3), points: 20, opp: 'steffi', guides: 'advanced' }).win },
  { id: 'SM7', game: 'Smash', text: 'Each helper is easier than the next: a median player wins more points at Coach than at Off against the same opponent', unit: 'Coach minus Off, vs Bjorn Boing', op: '>=', target: 0.15, slack: 0.08,
    measure: k => SM.points({ skill: 'median', players: n(k, 3), points: 20, opp: 'borg', guides: 'beginner' }).win - SM.points({ skill: 'median', players: n(k, 3), points: 20, opp: 'borg', guides: 'elite' }).win },
  { id: 'SM8', game: 'Smash', text: 'Drop shot drill at Hints: a median player lands at least 7 of 10 (2 stars)', unit: 'share of balls', op: '>=', target: 0.7, slack: 0.1,
    measure: k => SM.drills({ helpers: ['intermediate'], skills: ['median'], players: n(k, 3), balls: 10, only: ['drop'] }).intermediate.median.drop },
  { id: 'SM9', game: 'Smash', text: 'Volley drill at Hints: a median player lands at least 7 of 10 (2 stars)', unit: 'share of balls', op: '>=', target: 0.7, slack: 0.1,
    measure: k => SM.drills({ helpers: ['intermediate'], skills: ['median'], players: n(k, 3), balls: 10, only: ['net'] }).intermediate.median.net },
  { id: 'SM10', game: 'Smash', text: 'Aces are earned: an expert at Off serves no more than 15 percent aces against the Elite opponent', unit: 'aces per service point', op: '<=', target: 0.15, slack: 0.05,
    measure: k => SM.points({ skill: 'expert', players: n(k, 3), points: 20, opp: 'steffi', guides: 'elite' }).acesFor },
  { id: 'SM11', game: 'Smash', text: 'A new player\'s first Dailies play at Coach (Nelson, 2026-10-30): a first-go player scores 1 point or fewer in no more than a quarter of them', unit: 'share of Dailies', op: '<=', target: 0.25, slack: 0.08,
    measure: k => SM.daily({ skill: 'first', players: n(k, 2), days: 14, guides: 'beginner' }).zero },
  // equipment upgrades (systems-design 5b, REWARDS.md): skill stays the largest factor. Measured 2026-11-03 at k 2: the good player 75 percent
  // of points, the fully upgraded median player 48 (the same median player with no upgrades: 48)
  { id: 'SM12', game: 'Smash', text: 'Upgrades never beat skill: at Light, a good player with no upgrades wins more points against Bjorn Boing than a median player with every racquet stat at its cap', unit: 'good minus upgraded median', op: '>=', target: 0.1, slack: 0.08,
    measure: k => SM.points({ skill: 'good', players: n(k, 3), points: 20, opp: 'borg', guides: 'advanced' }).win - SM.points({ skill: 'median', players: n(k, 3), points: 20, opp: 'borg', guides: 'advanced', mods: FULL('smash.racquet.carrot100') }).win },
  // ---- Scout Sixes ----
  { id: 'SX1', game: 'Sixes', text: 'Guided match, timing step (Coach, Flick): a first-go player puts bat on ball within 3 balls', unit: 'share of players', op: '>=', target: 0.9, slack: 0.1,
    measure: k => L.share(SX.guided({ skill: 'first', players: n(k, 20) }).timing.first, x => x <= 3) },
  { id: 'SX2', game: 'Sixes', text: 'Guided match, aim step: a first-go player hits the off side within 3 balls', unit: 'share of players', op: '>=', target: 0.8, slack: 0.1,
    measure: k => L.share(SX.guided({ skill: 'first', players: n(k, 20) }).aim.first, x => x <= 3) },
  { id: 'SX3', game: 'Sixes', heavy: true, text: 'Daily Field at Hints (the default), Standard days: a median batter bats out the 12 balls', unit: 'share of innings', op: '>=', target: 0.8, slack: 0.05,
    measure: k => SX.daily({ skill: 'median', players: n(k, 8), days: 35, helper: 'Hints', rule: 'standard' }).full },
  { id: 'SX4', game: 'Sixes', heavy: true, text: 'Daily Field at Hints: a median batter loses no more than 1.7 wickets', unit: 'wickets per innings', op: '<=', target: 1.7, slack: 0.1,
    measure: k => SX.daily({ skill: 'median', players: n(k, 8), days: 35, helper: 'Hints', rule: 'standard' }).wkts },
  { id: 'SX5', game: 'Sixes', text: 'Daily Field at Coach: a first-go batter bats out the 12 balls', unit: 'share of innings', op: '>=', target: 0.85, slack: 0.1,
    measure: k => SX.daily({ skill: 'first', players: n(k, 3), days: 35, helper: 'Coach', rule: 'standard' }).full },
  // Off and Light (Nelson, 2026-10-30): Off was too hard (an expert batted out 47 percent of Off innings). Off is hard but fair: an expert
  // bats out most innings and a median batter has a real chance, and it stays clearly harder than Light
  { id: 'SX6', game: 'Sixes', heavy: true, text: 'Off, Standard days: an expert batter bats out the 12 balls in most innings (at least 65 percent; the old levels gave 58)', unit: 'share of innings', op: '>=', target: 0.65, slack: 0.06,
    measure: k => SX.daily({ skill: 'expert', players: n(k, 10), days: 35, helper: 'Off', rule: 'standard' }).full },
  { id: 'SX7', game: 'Sixes', heavy: true, text: 'Each helper is easier than the next: a median batter bats out more Standard innings at Hints than at Light', unit: 'Hints minus Light, share of innings', op: '>=', target: 0.1, slack: 0.04,
    measure: k => SX.daily({ skill: 'median', players: n(k, 10), days: 35, helper: 'Hints', rule: 'standard' }).full - SX.daily({ skill: 'median', players: n(k, 10), days: 35, helper: 'Light', rule: 'standard' }).full },
  { id: 'SX8', game: 'Sixes', heavy: true, text: 'Off, Standard days: a median batter has a real chance (bats out the 12 balls in more than half the innings: at least 55 percent; the old levels gave 51)', unit: 'share of innings', op: '>=', target: 0.55, slack: 0.06,
    measure: k => SX.daily({ skill: 'median', players: n(k, 10), days: 35, helper: 'Off', rule: 'standard' }).full },
  { id: 'SX9', game: 'Sixes', heavy: true, text: 'Off stays clearly harder than Light: median and expert batters bat out fewer Standard innings at Off (the mean gap)', unit: 'Light minus Off, share of innings', op: '>=', target: 0.08, slack: 0.03,
    measure: k => { const f = (h, sk) => SX.daily({ skill: sk, players: n(k, 10), days: 35, helper: h, rule: 'standard' }).full; return ((f('Light', 'median') - f('Off', 'median')) + (f('Light', 'expert') - f('Off', 'expert'))) / 2; } },
  // the v32 batting alone (BATTING.md; no calls, so no run-outs): each helper clearly harder than the one below it
  { id: 'SX11', game: 'Sixes', heavy: true, text: 'The batting alone keeps the ladder: a median batter middles clearly fewer balls at each step from Coach to Hints to Light to Off (the smallest of the three gaps)', unit: 'share of balls, smallest gap', op: '>=', target: 0.08, slack: 0.03,
    measure: k => { const m = h => SX.batting({ skill: 'median', helper: h, players: n(k, 3), balls: 20 }).middled, a = ['Coach', 'Hints', 'Light', 'Off'].map(m); return Math.min(a[0] - a[1], a[1] - a[2], a[2] - a[3]); } },
  // no auto-runs since sim v31 (RUNNING.md): runs come only from calls on the partner's read, so the read must be honest
  { id: 'SX10', game: 'Sixes', text: 'The read is honest: a median batter at Hints who calls Run only on green, 0.3 s after the light, is run out on at most 3 percent of calls (RUNNING.md target)', unit: 'share of calls run out', op: '<=', target: 0.03, slack: 0.01,
    measure: k => SX.greenCalls({ skill: 'median', helper: 'Hints', players: n(k, 3), balls: 30 }).runOut },
  // measured 2026-11-03 at k 2: the good batter 10.5 runs, the fully upgraded median batter 8.1 (with no upgrades: 8.5)
  { id: 'SX12', game: 'Sixes', text: 'Upgrades never beat skill: at Light, Standard days, a good batter with no upgrades scores more runs than a median batter with every bat stat at its cap', unit: 'runs, good minus upgraded median', op: '>=', target: 0.5, slack: 0.5,
    measure: k => SX.daily({ skill: 'good', players: n(k, 2), days: 35, helper: 'Light', rule: 'standard' }).mean - SX.daily({ skill: 'median', players: n(k, 2), days: 35, helper: 'Light', rule: 'standard', mods: FULL('sixes.bat.hopaburra') }).mean },
  // ---- Scout Swing: the four assist levels (golf-v3/rules.js LEVELS; docs/systems-design.md 1 and 5a). A new golfer's first Daily plays at
  // Beginner (game.js levelFor), the Daily's default after it is Amateur, and Beginner and Amateur help the strike in the sim ----
  { id: 'SW1', game: 'Swing', text: 'The guided hole (Beginner): a first-go golfer finishes the first hole of the first Daily without a pick-up', unit: 'share of players', op: '>=', target: 0.9, slack: 0.08,
    measure: k => L.share(SW.guided({ players: n(k, 4), days: 6 }).rounds, r => !r.holes[0].picked) },
  { id: 'SW2', game: 'Swing', text: 'The first Daily (Beginner): a first-go golfer picks up on few holes', unit: 'share of holes picked up', op: '<=', target: 0.12, slack: 0.05,
    measure: k => SW.guided({ players: n(k, 4), days: 6 }).pickedHoles },
  { id: 'SW3', game: 'Swing', text: 'Skill shows on the card (Amateur): a median golfer scores clearly lower than a first-go golfer in the Daily, and a good golfer clearly lower than a median one (the smaller step)', unit: 'strokes per Daily, smaller step', op: '>=', target: 1, slack: 0.4,
    measure: k => { const t = ['first', 'median', 'good'].map(sk => SW.rounds({ skill: sk, players: n(k, 2), days: 6, level: 'intermediate' }).toPar); return Math.min(t[0] - t[1], t[1] - t[2]); } },
  { id: 'SW4', game: 'Swing', text: 'A fair board (Amateur): the Daily scores of a field of novice, median and good golfers spread wide (standard deviation)', unit: 'strokes', op: '>=', target: 1.5, slack: 0.2,
    measure: k => { const tp = ['novice', 'median', 'good'].flatMap(sk => SW.rounds({ skill: sk, players: n(k, 2), days: 6, level: 'intermediate' }).rounds.map(r => r.toPar)), m = L.avg(tp); return Math.sqrt(L.avg(tp.map(x => (x - m) ** 2))); } },
  { id: 'SW5', game: 'Swing', text: 'The top stays hard (Elite): an expert does not average under par in the Daily', unit: 'strokes to par per Daily', op: '>=', target: 0, slack: 0.4,
    measure: k => SW.rounds({ skill: 'expert', players: n(k, 2), days: 6, level: 'elite' }).toPar },
  // SW6 plays the holes the game's Range offers (retired holes out) as the game's Range does: practice rounds, the new drops and lies, a
  // different day's wind each try (swing.js holes). Tide Pool (sm5) was left out by name until its drop moved: the clean drops moved it, and
  // it is retired with Saltmarsh v1. The Tor (my2v2, retired from 2026-11-23 for my2v3) is out too: a median golfer picks up 24 tries in 24
  { id: 'SW6', game: 'Swing', text: 'Every hole is fair (the Range at Amateur, the middle pin, the wind of a different day each try): a median golfer picks up on no hole more than 1 try in 4 (the worst hole)', unit: 'share of tries picked up, worst hole', op: '<=', target: 0.25, slack: 0.15,
    measure: k => Math.max(...Object.values(SW.holes({ skill: 'median', players: n(k, 1), tries: 2, level: 'intermediate' })).map(h => h.picked)) },
  // SW7 is the ladder of the levels that differ in help: Beginner and Amateur help the strike in the sim, and Pro still shows the target ring.
  // Elite differs from Pro by the target ring only, and on the v2 holes (the Daily from 2026-11-09) the ring is worth about nothing to a median
  // golfer: Elite minus Pro 0.03 strokes a Daily, standard error 0.15 (240 rounds a level on the Dailies from 2026-11-23); 0.58 on the old holes.
  // So SW9 only stops Elite from playing easier than Pro. A clear Pro to Elite step needs a game change (Nelson's call, DIFFICULTY.md)
  { id: 'SW7', game: 'Swing', text: 'Each level is easier than the next: a median golfer scores clearly lower at Beginner than Amateur, and at Amateur than Pro (the smaller step)', unit: 'strokes per Daily, smaller step', op: '>=', target: 0.4, slack: 0.25,
    measure: k => { const t = ['beginner', 'intermediate', 'advanced'].map(lv => SW.rounds({ skill: 'median', players: n(k, 5), days: 12, level: lv }).toPar); return Math.min(t[1] - t[0], t[2] - t[1]); } },
  { id: 'SW8', game: 'Swing', text: 'The putting help (Nelson: "especially around putting"): a median golfer three-putts clearly fewer holes at Beginner than at Elite', unit: 'Elite minus Beginner, share of holes', op: '>=', target: 0.15, slack: 0.05,
    measure: k => SW.rounds({ skill: 'median', players: n(k, 5), days: 12, level: 'elite' }).threePutt - SW.rounds({ skill: 'median', players: n(k, 5), days: 12, level: 'beginner' }).threePutt },
  { id: 'SW9', game: 'Swing', text: 'Elite is not easier than Pro: a median golfer does not score lower at Elite than at Pro (Elite takes away the target ring only)', unit: 'Elite minus Pro, strokes per Daily', op: '>=', target: 0, slack: 0.3,
    measure: k => SW.rounds({ skill: 'median', players: n(k, 5), days: 12, level: 'elite' }).toPar - SW.rounds({ skill: 'median', players: n(k, 5), days: 12, level: 'advanced' }).toPar }
];
const passes = (c, v, slack) => (c.op === '>=' ? v >= c.target - slack : v <= c.target + slack);
module.exports = { CURVES, passes };
