// The difficulty curves (DIFFICULTY.md "The target curves"): each one a target and the measurement on the real sims that checks it.
// measure(k) runs the bots with sample sizes scaled by k (check.js: a quick k; run.js: a full k) and returns a number.
// slack = how far a quick sample may sit on the wrong side of the target before check.js fails it (the quick samples are small).
const L = require('./lib.js'), SM = require('./smash.js'), SX = require('./sixes.js');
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
  // ---- Scout Sixes ----
  { id: 'SX1', game: 'Sixes', text: 'Guided match, timing step (Coach, Flick): a first-go player puts bat on ball within 3 balls', unit: 'share of players', op: '>=', target: 0.9, slack: 0.1,
    measure: k => L.share(SX.guided({ skill: 'first', players: n(k, 20) }).timing.first, x => x <= 3) },
  { id: 'SX2', game: 'Sixes', text: 'Guided match, aim step: a first-go player hits the off side within 3 balls', unit: 'share of players', op: '>=', target: 0.8, slack: 0.1,
    measure: k => L.share(SX.guided({ skill: 'first', players: n(k, 20) }).aim.first, x => x <= 3) },
  { id: 'SX3', game: 'Sixes', text: 'Daily Field at Hints (the default): a median batter bats out the 12 balls', unit: 'share of innings', op: '>=', target: 0.8, slack: 0.05,
    measure: k => SX.daily({ skill: 'median', players: n(k, 8), days: 15, helper: 'Hints' }).full },
  { id: 'SX4', game: 'Sixes', text: 'Daily Field at Hints: a median batter loses no more than 1.7 wickets', unit: 'wickets per innings', op: '<=', target: 1.7, slack: 0.1,
    measure: k => SX.daily({ skill: 'median', players: n(k, 8), days: 15, helper: 'Hints' }).wkts },
  { id: 'SX5', game: 'Sixes', text: 'Daily Field at Coach: a first-go batter bats out the 12 balls', unit: 'share of innings', op: '>=', target: 0.85, slack: 0.1,
    measure: k => SX.daily({ skill: 'first', players: n(k, 3), days: 15, helper: 'Coach' }).full },
  { id: 'SX6', game: 'Sixes', text: 'The top stays hard: an expert at Off loses at least 1.5 wickets in the Daily Field', unit: 'wickets per innings', op: '>=', target: 1.5, slack: 0.25,
    measure: k => SX.daily({ skill: 'expert', players: n(k, 3), days: 15, helper: 'Off' }).wkts },
  { id: 'SX7', game: 'Sixes', text: 'Each helper is easier than the next: a median batter loses fewer wickets at Hints than at Light', unit: 'Light minus Hints, wickets', op: '>=', target: 0.4, slack: 0.2,
    measure: k => SX.daily({ skill: 'median', players: n(k, 3), days: 15, helper: 'Light' }).wkts - SX.daily({ skill: 'median', players: n(k, 3), days: 15, helper: 'Hints' }).wkts }
];
const passes = (c, v, slack) => (c.op === '>=' ? v >= c.target - slack : v <= c.target + slack);
module.exports = { CURVES, passes };
