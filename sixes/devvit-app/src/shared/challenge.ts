/**
 * Scout Smash — Daily Challenge config schema (v1).
 * SINGLE SOURCE OF TRUTH shared by the Devvit app (server + client) and the
 * standalone field editor (../../../field-editor imports this file).
 * Pure TS, no runtime deps, so it can run in Devvit server, browser and node tests.
 *
 * Coordinate system (metres, top-down):
 *   origin = centre of the pitch. +y points from the striker's end to the bowler's end.
 *   Striker's stumps at (0, -PITCH_HALF), bowler's stumps at (0, +PITCH_HALF).
 *   The striker faces +y, so for a RIGHT-handed batter the OFF side is +x (their right) and the LEG side is -x
 *   (mirror x for left-handers; fields are always authored for a right-hander).
 */

export const SCHEMA_VERSION = 1 as const;
export const PITCH_LENGTH_M = 20.12;
export const PITCH_HALF = PITCH_LENGTH_M / 2;
export const PITCH_HALF_WIDTH_M = 1.52;
/** 30-yard fielding-restriction circle, approximated as radius from pitch centre. */
export const INNER_RING_M = 27.43;
export const FIELDER_COUNT = 9; // + bowler + wicketkeeper (implicit)
export const MIN_FIELDER_SPACING_M = 2;
export const MIN_DIST_FROM_STRIKER_M = 3; // no fielder on the batter's toes (fairness)

export type Tier = 'rookie' | 'club' | 'pro' | 'legend';
export const TIERS: readonly Tier[] = ['rookie', 'club', 'pro', 'legend'];
export type BowlerType = 'pace' | 'spin';
export type BowlerStyle = 'seam' | 'swing' | 'offspin' | 'legspin' | 'leftarm-orthodox';
export type OutfieldSpeed = 'fast' | 'medium' | 'slow' | 'wet';
export type Restrictions = 'powerplay' | 'standard' | 'none';
export type CaptainPersonality = 'passive' | 'balanced' | 'aggressive';
export type Theme =
  | 'nets-easy' | 'swing' | 'bouncers' | 'spin-rough' | 'reverse' | 'chase' | 'community';

export interface Fielder {
  id: string;
  /** Free-text position name, e.g. "point", "deep midwicket". */
  role: string;
  x: number;
  y: number;
  /** 0..1 fielding skill (reaction/catching/arm). */
  skill: number;
}

export interface Bowler {
  id: string;
  name: string;
  type: BowlerType;
  style: BowlerStyle;
  arm: 'R' | 'L';
  paceKph: number;
  /** 0..1 — how readable this bowler's tells are (higher = more obvious). */
  tellSalience: number;
}

export interface Delivery {
  bowler: number; // index into bowlers
  /** Named variation; the sim interprets it, unknown names fall back to "stock". */
  variation: string;
}

export interface ChallengeConfig {
  schemaVersion: typeof SCHEMA_VERSION;
  /** UTC date YYYY-MM-DD for daily challenges, or any id for drafts/community fields. */
  id: string;
  number: number;
  seed: number; // uint32
  theme: Theme;
  balls: number;
  wickets: number;
  ground: { boundaryRadiusM: number };
  pitch: { greenness: number; wearStart: number; bounceVariance: number };
  outfield: { speed: OutfieldSpeed; muRoll: number };
  wind: { speedMps: number; directionDeg: number };
  ballAgeOvers: number;
  bowlers: Bowler[];
  deliveries: Delivery[];
  field: {
    name: string;
    restrictions: Restrictions;
    captain: CaptainPersonality;
    fielders: Fielder[];
  };
  meta?: { author?: string; credit?: string; createdAt?: string };
}

export interface ValidationIssue { path: string; message: string; level: 'error' | 'warning' }

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const inRange = (v: unknown, lo: number, hi: number) => isNum(v) && v >= lo && v <= hi;

/** Is the point on the leg side and behind square (behind the striker's popping crease line)? */
export function isLegBehindSquare(f: { x: number; y: number }): boolean {
  return f.x < 0 && f.y < -PITCH_HALF;
}
export function isOutsideRing(f: { x: number; y: number }): boolean {
  return Math.hypot(f.x, f.y) > INNER_RING_M;
}
export function maxOutsideRing(r: Restrictions): number {
  return r === 'powerplay' ? 2 : r === 'standard' ? 5 : FIELDER_COUNT;
}

/** Full structural + cricket-law validation. Errors make the config unusable. */
export function validateChallenge(input: unknown): ValidationIssue[] {
  const out: ValidationIssue[] = [];
  const err = (path: string, message: string) => out.push({ path, message, level: 'error' });
  const warn = (path: string, message: string) => out.push({ path, message, level: 'warning' });
  if (typeof input !== 'object' || input === null) { err('', 'config must be an object'); return out; }
  const c = input as Partial<ChallengeConfig>;
  if (c.schemaVersion !== SCHEMA_VERSION) err('schemaVersion', `must be ${SCHEMA_VERSION}`);
  if (typeof c.id !== 'string' || !c.id) err('id', 'required string');
  if (!isNum(c.number) || c.number < 0) err('number', 'non-negative number');
  if (!isNum(c.seed) || c.seed < 0 || c.seed > 0xffffffff || !Number.isInteger(c.seed)) err('seed', 'uint32');
  if (!['nets-easy', 'swing', 'bouncers', 'spin-rough', 'reverse', 'chase', 'community'].includes(c.theme as string)) err('theme', 'unknown theme');
  if (!inRange(c.balls, 1, 60) || !Number.isInteger(c.balls)) err('balls', 'integer 1..60');
  if (!inRange(c.wickets, 1, 10) || !Number.isInteger(c.wickets)) err('wickets', 'integer 1..10');
  const R = c.ground?.boundaryRadiusM;
  if (!inRange(R, 45, 90)) err('ground.boundaryRadiusM', '45..90 m');
  if (!inRange(c.pitch?.greenness, 0, 1)) err('pitch.greenness', '0..1');
  if (!inRange(c.pitch?.wearStart, 0, 1)) err('pitch.wearStart', '0..1');
  if (!inRange(c.pitch?.bounceVariance, 0, 1)) err('pitch.bounceVariance', '0..1');
  if (!['fast', 'medium', 'slow', 'wet'].includes(c.outfield?.speed as string)) err('outfield.speed', 'fast|medium|slow|wet');
  if (!inRange(c.outfield?.muRoll, 0.5, 1.8)) err('outfield.muRoll', '0.5..1.8 (design tuning table)');
  if (!inRange(c.wind?.speedMps, 0, 6)) err('wind.speedMps', '0..6 m/s');
  if (!inRange(c.wind?.directionDeg, 0, 360)) err('wind.directionDeg', '0..360');
  if (!inRange(c.ballAgeOvers, 0, 80)) err('ballAgeOvers', '0..80');

  const bowlers = Array.isArray(c.bowlers) ? c.bowlers : (err('bowlers', 'array required'), []);
  if (bowlers.length < 1 || bowlers.length > 4) err('bowlers', '1..4 bowlers');
  bowlers.forEach((b, i) => {
    const p = `bowlers[${i}]`;
    if (!b || typeof b.id !== 'string') err(`${p}.id`, 'required');
    if (!['pace', 'spin'].includes(b?.type)) err(`${p}.type`, 'pace|spin');
    const paceStyles = ['seam', 'swing'], spinStyles = ['offspin', 'legspin', 'leftarm-orthodox'];
    if (b && !(b.type === 'pace' ? paceStyles : spinStyles).includes(b.style)) err(`${p}.style`, `style not valid for ${b.type}`);
    if (!['R', 'L'].includes(b?.arm)) err(`${p}.arm`, 'R|L');
    const [lo, hi] = b?.type === 'spin' ? [60, 105] : [115, 160];
    if (!inRange(b?.paceKph, lo, hi)) err(`${p}.paceKph`, `${lo}..${hi} kph for ${b?.type}`);
    if (!inRange(b?.tellSalience, 0, 1)) err(`${p}.tellSalience`, '0..1');
  });

  const dels = Array.isArray(c.deliveries) ? c.deliveries : (err('deliveries', 'array required'), []);
  if (isNum(c.balls) && dels.length !== c.balls) err('deliveries', `must have exactly ${c.balls} entries (one per ball)`);
  dels.forEach((d, i) => {
    if (!d || !Number.isInteger(d.bowler) || d.bowler < 0 || d.bowler >= bowlers.length) err(`deliveries[${i}].bowler`, 'bad bowler index');
    if (typeof d?.variation !== 'string') err(`deliveries[${i}].variation`, 'string');
  });
  // Overs: a bowler may not bowl consecutive overs (6-ball overs).
  for (let o = 1; o * 6 < dels.length; o++) {
    const prev = dels[o * 6 - 1], cur = dels[o * 6];
    if (prev && cur && prev.bowler === cur.bowler && bowlers.length > 1) warn(`deliveries[${o * 6}]`, 'same bowler bowls consecutive overs');
  }

  const field = c.field;
  if (!field || !Array.isArray(field.fielders)) { err('field.fielders', 'array required'); return out; }
  if (!['powerplay', 'standard', 'none'].includes(field.restrictions)) err('field.restrictions', 'powerplay|standard|none');
  if (!['passive', 'balanced', 'aggressive'].includes(field.captain)) err('field.captain', 'passive|balanced|aggressive');
  const fs = field.fielders;
  if (fs.length !== FIELDER_COUNT) err('field.fielders', `need exactly ${FIELDER_COUNT} fielders (plus bowler & keeper), got ${fs.length}`);
  const ids = new Set<string>();
  fs.forEach((f, i) => {
    const p = `field.fielders[${i}]`;
    if (!f || !isNum(f.x) || !isNum(f.y)) { err(p, 'x/y numbers required'); return; }
    if (ids.has(f.id)) err(`${p}.id`, `duplicate id ${f.id}`); ids.add(f.id);
    if (!inRange(f.skill, 0, 1)) err(`${p}.skill`, '0..1');
    if (isNum(R) && Math.hypot(f.x, f.y) > R - 1) err(p, `${f.role || f.id} is outside the boundary`);
    if (Math.abs(f.x) < PITCH_HALF_WIDTH_M + 0.5 && Math.abs(f.y) < PITCH_HALF) err(p, `${f.role || f.id} is standing on the pitch`);
    if (Math.hypot(f.x, f.y + PITCH_HALF) < MIN_DIST_FROM_STRIKER_M) err(p, `${f.role || f.id} is within ${MIN_DIST_FROM_STRIKER_M} m of the striker`);
    fs.forEach((g, j) => {
      if (j > i && g && isNum(g.x) && Math.hypot(f.x - g.x, f.y - g.y) < MIN_FIELDER_SPACING_M) warn(p, `${f.role || f.id} overlaps ${g.role || g.id}`);
    });
  });
  const valid = fs.filter((f) => f && isNum(f.x) && isNum(f.y));
  const legBehind = valid.filter(isLegBehindSquare).length;
  if (legBehind > 2) err('field.fielders', `Law 28.4: max 2 fielders behind square on the leg side (have ${legBehind})`);
  if (field.restrictions) {
    const outside = valid.filter(isOutsideRing).length, max = maxOutsideRing(field.restrictions);
    if (outside > max) err('field.fielders', `${field.restrictions}: max ${max} outside the ${INNER_RING_M} m ring (have ${outside})`);
    if (field.restrictions !== 'none' && FIELDER_COUNT - outside < 4) err('field.fielders', 'need at least 4 fielders inside the ring');
  }
  return out;
}

export function isValidChallenge(c: unknown): c is ChallengeConfig {
  return !validateChallenge(c).some((i) => i.level === 'error');
}

// ---------- Seeded daily generation (xoshiro128**, per design §8) ----------
export function hashString(s: string): number {
  let h = 2166136261 >>> 0; // FNV-1a
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
export function xoshiro128ss(seed: number): () => number {
  // splitmix32 to expand the seed into state
  let s = seed >>> 0;
  const sm = () => { s = (s + 0x9e3779b9) >>> 0; let z = s; z = Math.imul(z ^ (z >>> 16), 0x85ebca6b); z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35); return (z ^ (z >>> 16)) >>> 0; };
  let a = sm(), b = sm(), c = sm(), d = sm();
  return () => {
    const r = Math.imul(((Math.imul(b, 5) << 7) | (Math.imul(b, 5) >>> 25)), 9) >>> 0;
    const t = b << 9;
    c ^= a; d ^= b; b ^= c; a ^= d; c ^= t; d = (d << 11) | (d >>> 21);
    return r / 4294967296;
  };
}

const THEMES: Theme[] = ['community', 'nets-easy', 'swing', 'bouncers', 'spin-rough', 'reverse', 'chase']; // by UTC weekday, Sun=0
export const EPOCH = '2026-11-01'; // challenge #1

export function challengeNumber(date: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${EPOCH}T00:00:00Z`)) / 86400000) + 1;
}

/** Preset fields, authored for a right-hander. Each is valid under its restriction. */
export const PRESET_FIELDS: Record<string, ChallengeConfig['field']> = {
  'standard-pace': {
    name: '4th-stump swing', restrictions: 'standard', captain: 'balanced',
    fielders: [
      { id: 'f1', role: 'first slip', x: 2.5, y: -13.5, skill: 0.8 },
      { id: 'f2', role: 'second slip', x: 4.5, y: -13.0, skill: 0.7 },
      { id: 'f3', role: 'gully', x: 9, y: -12, skill: 0.7 },
      { id: 'f4', role: 'point', x: 20, y: -9, skill: 0.75 },
      { id: 'f5', role: 'cover', x: 20, y: 3, skill: 0.8 },
      { id: 'f6', role: 'mid-off', x: 8, y: 20, skill: 0.6 },
      { id: 'f7', role: 'mid-on', x: -8, y: 20, skill: 0.6 },
      { id: 'f8', role: 'deep square leg', x: -55, y: -12, skill: 0.6 },
      { id: 'f9', role: 'fine leg', x: -30, y: -50, skill: 0.5 },
    ],
  },
  'spin-ring': {
    name: 'Spinner ring with rough', restrictions: 'standard', captain: 'aggressive',
    fielders: [
      { id: 'f1', role: 'slip', x: 2.5, y: -13, skill: 0.8 },
      { id: 'f2', role: 'short leg', x: -4.5, y: -7.5, skill: 0.7 },
      { id: 'f3', role: 'point', x: 18, y: -10, skill: 0.7 },
      { id: 'f4', role: 'extra cover', x: 19, y: 8, skill: 0.75 },
      { id: 'f5', role: 'mid-off', x: 7, y: 22, skill: 0.6 },
      { id: 'f6', role: 'mid-on', x: -7, y: 22, skill: 0.6 },
      { id: 'f7', role: 'midwicket', x: -20, y: 2, skill: 0.7 },
      { id: 'f8', role: 'deep midwicket', x: -48, y: 22, skill: 0.6 },
      { id: 'f9', role: 'long-off', x: 25, y: 55, skill: 0.6 },
    ],
  },
  'powerplay': {
    name: 'Powerplay attack', restrictions: 'powerplay', captain: 'aggressive',
    fielders: [
      { id: 'f1', role: 'first slip', x: 2.5, y: -13.5, skill: 0.8 },
      { id: 'f2', role: 'backward point', x: 18, y: -14, skill: 0.75 },
      { id: 'f3', role: 'cover point', x: 21, y: -2, skill: 0.75 },
      { id: 'f4', role: 'mid-off', x: 9, y: 20, skill: 0.6 },
      { id: 'f5', role: 'mid-on', x: -9, y: 20, skill: 0.6 },
      { id: 'f6', role: 'midwicket', x: -21, y: 4, skill: 0.7 },
      { id: 'f7', role: 'square leg', x: -20, y: -10, skill: 0.6 },
      { id: 'f8', role: 'deep fine leg', x: -30, y: -50, skill: 0.5 },
      { id: 'f9', role: 'third man', x: 30, y: -52, skill: 0.5 },
    ],
  },
};

const NAMES_PACE = ['Hedgehog Express', 'Badger Bouncer', 'Fox Swing', 'Stoat Seam'];
const NAMES_SPIN = ['Owl Off-break', 'Weasel Wrist', 'Tortoise Tweak'];

/** Deterministic daily config. Same date ⇒ identical config for everyone. */
export function generateDailyChallenge(date: string, opts: { communityField?: ChallengeConfig['field'] } = {}): ChallengeConfig {
  const seed = hashString(`scout-smash:${date}`);
  const rnd = xoshiro128ss(seed);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const theme = THEMES[new Date(`${date}T00:00:00Z`).getUTCDay()]!;
  const spinDay = theme === 'spin-rough';
  const pace: Bowler = {
    id: 'b1', name: pick(NAMES_PACE), type: 'pace', style: theme === 'swing' || theme === 'reverse' ? 'swing' : 'seam',
    arm: rnd() < 0.3 ? 'L' : 'R', paceKph: Math.round(theme === 'nets-easy' ? 120 + rnd() * 10 : 128 + rnd() * 22),
    tellSalience: r2(theme === 'nets-easy' ? 0.9 : 0.4 + rnd() * 0.4),
  };
  const spin: Bowler = {
    id: 'b2', name: pick(NAMES_SPIN), type: 'spin', style: pick(['offspin', 'legspin', 'leftarm-orthodox'] as const),
    arm: 'R', paceKph: Math.round(75 + rnd() * 20), tellSalience: r2(0.4 + rnd() * 0.4),
  };
  spin.arm = spin.style === 'leftarm-orthodox' ? 'L' : 'R';
  const bowlers = theme === 'bouncers' ? [pace, { ...pace, id: 'b2', name: pick(NAMES_PACE), paceKph: Math.min(160, pace.paceKph + 5) }] : [pace, spin];
  const variationsPace = theme === 'bouncers' ? ['stock', 'bouncer', 'bouncer', 'yorker', 'slower'] : ['stock', 'stock', 'outswinger', 'inswinger', 'yorker', 'bouncer', 'slower'];
  const variationsSpin = ['stock', 'stock', 'arm-ball', 'flighted', 'quicker', 'wrong-un'];
  const balls = 12;
  const overBowler = spinDay ? [1, 0] : [0, 1];
  const deliveries: Delivery[] = Array.from({ length: balls }, (_, i) => {
    const b = overBowler[Math.floor(i / 6) % 2]!;
    const bw = bowlers[b]!;
    return { bowler: b, variation: pick(bw.type === 'pace' ? variationsPace : variationsSpin) };
  });
  const speed = pick(['fast', 'medium', 'medium', 'slow', 'wet'] as const);
  const mu = { fast: 0.6, medium: 0.9, slow: 1.2, wet: 1.5 }[speed];
  const baseField = opts.communityField && theme === 'community' ? opts.communityField
    : spinDay ? PRESET_FIELDS['spin-ring']! : theme === 'nets-easy' || theme === 'chase' ? PRESET_FIELDS['powerplay']! : PRESET_FIELDS['standard-pace']!;
  return {
    schemaVersion: SCHEMA_VERSION, id: date, number: challengeNumber(date), seed, theme, balls, wickets: 3,
    ground: { boundaryRadiusM: Math.round(62 + rnd() * 10) },
    pitch: { greenness: r2(theme === 'swing' ? 0.6 + rnd() * 0.3 : rnd() * 0.5), wearStart: r2(spinDay ? 0.6 + rnd() * 0.3 : rnd() * 0.4), bounceVariance: r2(0.1 + rnd() * 0.4) },
    outfield: { speed, muRoll: mu },
    wind: { speedMps: r2(theme === 'nets-easy' ? 0 : rnd() * 6), directionDeg: Math.floor(rnd() * 360) },
    ballAgeOvers: theme === 'reverse' ? 35 + Math.floor(rnd() * 10) : Math.floor(rnd() * 20),
    bowlers, deliveries,
    field: structuredClone(baseField),
  };
}
