// Difficulty harness (DIFFICULTY.md): shared parts. The bot players, their skill levels and the statistics.
// A bot player is a population of people, not one perfect bot: each player gets a lasting timing bias of their own (device lag,
// anticipation) on top of a per-swing timing spread, an aim spread and a gesture spread. The skill levels are the assumptions of
// DIFFICULTY.md, section "The bot players". Nothing here touches a sim's own random numbers: every bot has its own generator.

// mulberry32, the same generator the sims use, so a run is repeatable
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function gauss(r) { const u = Math.max(1e-9, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

// sd = timing spread per swing (ms), bias = the mean lateness of the level (ms, + = late), spread = how far one player's own bias
// sits from the level's (ms), gest = the gesture's size spread (share), ang = the aim spread (degrees), read = how often the player
// plays the right footwork and shot for the ball, line = the batting line-up spread (m, Sixes), misread = a wrong length read (Sixes),
// call = how the batter calls runs from the partner's read (Sixes v31, RUNNING.md 2 and 3): the light colours it runs on, whether it reads a
// second run at the turn ('again'), and its reaction time to the read (s)
const SKILLS = {
  first:  { label: 'First go', sd: 75, bias: 25, spread: 25, gest: 0.35, ang: 14, read: 0, line: 0.16, misread: 0.3, call: { on: ['yes'], again: false, delay: 0.45 } },
  novice: { label: 'Novice',   sd: 55, bias: 15, spread: 20, gest: 0.25, ang: 10, read: 0.25, line: 0.12, misread: 0.2, call: { on: ['yes'], again: false, delay: 0.35 } },
  median: { label: 'Median',   sd: 40, bias: 8,  spread: 15, gest: 0.18, ang: 7,  read: 0.5, line: 0.09, misread: 0.12, call: { on: ['yes', 'wait'], again: false, delay: 0.3 } },
  good:   { label: 'Good',     sd: 26, bias: 4,  spread: 10, gest: 0.12, ang: 5,  read: 0.8, line: 0.06, misread: 0.06, call: { on: ['yes', 'wait'], again: false, delay: 0.25 } },
  expert: { label: 'Expert',   sd: 16, bias: 0,  spread: 6,  gest: 0.07, ang: 3,  read: 0.95, line: 0.04, misread: 0.03, call: { on: ['yes', 'wait'], again: true, delay: 0.2 } }
};
const SKILL_IDS = Object.keys(SKILLS);

// one player of a level: their own lasting bias
function player(skill, seed) { const sk = SKILLS[skill], r = rng(seed); return Object.assign({ id: skill, seed, r, own: sk.bias + gauss(r) * sk.spread }, sk); }

const avg = a => (a.length ? a.reduce((p, c) => p + c, 0) / a.length : NaN);
const q = (a, p) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * s.length)))]; };
const share = (a, f) => (a.length ? a.filter(f).length / a.length : NaN);
const r2 = x => Math.round(x * 100) / 100, r1 = x => Math.round(x * 10) / 10, pc = x => (Number.isFinite(x) ? Math.round(x * 100) + '%' : '-');
// "tries to the first success" of a run: the try number (1-based), or Infinity when it never came within the run
const firstAt = list => { const i = list.indexOf(true); return i < 0 ? Infinity : i + 1; };
const fmtTries = x => (Number.isFinite(x) ? String(x) : `>${x === Infinity ? '' : x}`);

module.exports = { rng, gauss, SKILLS, SKILL_IDS, player, avg, q, share, r2, r1, pc, firstAt, fmtTries };
