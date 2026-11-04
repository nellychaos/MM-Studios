// Scout Kick player cards: a position from the formation slot, a role tendency, attributes from the seed, an overall weighted by
// position, a stronger foot, and the mapping from those numbers to the body and the ball (physics, sim, rules). An original Scout design:
// our own attribute names, our own weights. Deterministic: integer hash and + - * / only, no Math.random.
(function (root) {
  const N = typeof module !== 'undefined' && module.exports, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), r2 = x => Math.round(x * 100) / 100;
  function hash(a) { a = (a ^ 61) ^ (a >>> 16); a = Math.imul(a, 9); a ^= a >>> 4; a = Math.imul(a, 0x27d4eb2d); a ^= a >>> 15; return (a >>> 0) / 4294967296; }
  // formation role to card position
  const POS = { GK: 'GK', RB: 'RB', LB: 'LB', RCB: 'CB', LCB: 'CB', CB: 'CB', RWB: 'RWB', LWB: 'LWB', DM: 'CDM', RDM: 'CDM', LDM: 'CDM', RCM: 'CM', LCM: 'CM', CM: 'CM',
    AM: 'CAM', RAM: 'CAM', LAM: 'CAM', RM: 'RM', LM: 'LM', RW: 'RW', LW: 'LW', ST: 'ST', ST2: 'ST' };
  const pos = role => POS[role] || 'CM';
  const GROUP = { GK: 'gk', CB: 'cb', RB: 'fb', LB: 'fb', RWB: 'fb', LWB: 'fb', CDM: 'dm', CM: 'cm', CAM: 'am', RM: 'wm', LM: 'wm', RW: 'w', LW: 'w', ST: 'st' };
  // role tendencies and what they do off the ball (moments.build reads .run)
  const TEND = { gk: [['Sweeper keeper', 'hold'], ['Line keeper', 'hold']], cb: [['Ball playing CB', 'drop'], ['Stopper', 'hold']],
    fb: [['Overlapping full back', 'overlap'], ['Inverted full back', 'inside'], ['Holding full back', 'hold']], dm: [['Anchor', 'hold'], ['Deep playmaker', 'check']],
    cm: [['Box to box', 'thirdman'], ['Playmaker', 'check']], am: [['Shadow striker', 'thirdman'], ['Creator', 'check']],
    wm: [['Wide runner', 'behind'], ['Wide playmaker', 'check']], w: [['Inverted winger', 'inside'], ['Touchline winger', 'behind']],
    st: [['Target striker', 'check'], ['Runner in behind', 'behind'], ['Poacher', 'behind']] };
  // face attributes and their parts
  const FACE = ['pace', 'shooting', 'passing', 'dribbling', 'defending', 'physical'];
  const LABEL = { pace: 'Pace', shooting: 'Shoot', passing: 'Pass', dribbling: 'Dribble', defending: 'Defend', physical: 'Physical' };
  const SUB = { pace: ['acceleration', 'sprint'], shooting: ['finishing', 'power'], passing: ['short', 'long', 'vision', 'curve'], dribbling: ['firstTouch', 'control', 'agility'],
    defending: ['positioning', 'tackling', 'interceptions', 'marking'], physical: ['strength', 'stamina', 'balance'] };
  const GKF = ['reach', 'reflex', 'hands', 'kicking', 'agility', 'setting'], GKL = { reach: 'Reach', reflex: 'Reflex', hands: 'Hands', kicking: 'Kicking', agility: 'Agility', setting: 'Setting' };
  // the shape of each position: offsets from the team's mean for the six faces (our own numbers)
  const SHAPE = { cb: [-6, -22, -6, -12, 12, 8], fb: [4, -16, -2, -2, 4, 0], dm: [-6, -10, 4, -2, 8, 6], cm: [-2, -4, 6, 2, 0, 0], am: [0, 2, 8, 8, -18, -8],
    wm: [6, -4, 2, 4, -12, -6], w: [8, 0, 0, 8, -24, -10], st: [4, 8, -6, 2, -28, 4], gk: [-20, -30, -14, -20, -20, 0] };
  const W = { cb: [.05, 0, .1, .05, .55, .25], fb: [.2, 0, .15, .15, .35, .15], dm: [.05, .03, .27, .1, .35, .2], cm: [.07, .08, .35, .2, .17, .13], am: [.1, .18, .32, .3, .04, .06],
    wm: [.25, .1, .25, .25, .05, .1], w: [.27, .2, .15, .3, .02, .06], st: [.18, .45, .05, .17, 0, .15] };
  // Irwin Hall noise: the sum of three uniforms, centred, about normal with sd 0.5
  const noise = (s, k) => hash((s + k * 2654435761) >>> 0) + hash((s + k * 40503 + 7) >>> 0) + hash((s + k * 69069 + 13) >>> 0) - 1.5;
  /* a player: seed, slot index, role, team tier q in [0, 1] (0.5 an ordinary side). Team mean 58 + 22q, each man about 4.5 either side,
     each part 4 either side of its face */
  function make(seed, i, role, q = .5) { const P = pos(role), g = GROUP[P], s = (seed * 7919 + i * 104729 + 3) >>> 0, mean = 58 + 22 * q + 9 * noise(s, 1);
    const tl = TEND[g], tend = tl[Math.floor(hash((s + 99) >>> 0) * tl.length)], foot = hash((s + 5) >>> 0) < .76 ? 'R' : 'L', wu = hash((s + 6) >>> 0), weak = wu < .2 ? 2 : wu < .7 ? 3 : wu < .95 ? 4 : 5;
    const c = { pos: P, role, group: g, tend: tend[0], run: tend[1], foot: (P[0] === 'L' && hash((s + 9) >>> 0) < .45) ? 'L' : foot, weak: clamp(weak, 1, 5), num: 0, sub: {}, face: {} };
    const sh = SHAPE[g]; FACE.forEach((f, k) => { const fv = clamp(Math.round(mean + sh[k] + 8 * noise(s, 10 + k)), 25, 97); c.face[f] = fv; SUB[f].forEach((n, j) => { c.sub[n] = clamp(Math.round(fv + 8 * noise(s, 30 + k * 7 + j)), 20, 99); }); });
    FACE.forEach(f => { const a = SUB[f].map(n => c.sub[n]); c.face[f] = clamp(Math.round(a.reduce((x, y) => x + y, 0) / a.length), 25, 97); });
    if (g === 'gk') { c.gk = {}; GKF.forEach((n, k) => { c.gk[n] = clamp(Math.round(mean + 8 + 9 * noise(s, 60 + k)), 30, 97); }); c.ovr = Math.round(.22 * c.gk.reach + .24 * c.gk.reflex + .2 * c.gk.hands + .1 * c.gk.kicking + .12 * c.gk.agility + .12 * c.gk.setting); }
    else { const w = W[g]; c.ovr = Math.round(FACE.reduce((x, f, k) => x + w[k] * c.face[f], 0)); }
    c.ovr = clamp(c.ovr, 30, 97); return c; }
  const NUMS = { GK: 1, RB: 2, LB: 3, CB: 5, RWB: 2, LWB: 3, CDM: 6, CM: 8, CAM: 10, RM: 7, LM: 11, RW: 7, LW: 11, ST: 9 };
  function team(seed, roles, q, base) { const used = {}; return roles.map((r, i) => { const c = make(seed, base + i, r, q); let n = NUMS[c.pos] || 14; while (used[n]) n = n < 12 ? n + 12 : n + 1; used[n] = 1; c.num = n; return c; }); }
  /* the body and the ball from the card. u = (x - 25) / 72 runs 0 at 25 to 1 at 97 */
  const u = x => clamp((x - 25) / 72, 0, 1);
  function body(c) { const S = c.sub, keeperish = c.group === 'gk';
    const P = { vmax: r2(7.8 + 2 * u(S.sprint)), a0: r2(8.6 + 3 * u(S.acceleration)), react: r2(.40 - .16 * u((S.positioning + S.vision) / 2)), mass: Math.round(64 + 22 * u(S.strength)),
      ft: r2(1.25 - .5 * u(S.firstTouch)), serr: Math.round((.06 + .1 * (1 - u((S.finishing + S.power) / 2))) * 10000) / 10000, perr: Math.round((.004 + .03 * (1 - u((S.short + S.long) / 2))) * 10000) / 10000, curve: r2(.55 + .45 * u(S.curve)), weak: c.weak, foot: c.foot,
      tight: r2(1.2 - .4 * u(S.control)), tackle: r2(.75 + .3 * u(S.tackling)), inter: r2(.66 + .24 * u(S.interceptions)), rlag: r2(.6 - .35 * u((S.positioning + S.marking) / 2)), jump: r2(.35 + .35 * u((S.strength + S.agility) / 2)), read: r2(u((S.positioning + S.balance) / 2)) };
    if (keeperish) { P.kreact = r2(.37 - .1 * u(c.gk.reflex)); P.kdive = r2(.9 + .3 * u(c.gk.reach)); P.kspeed = r2(3.5 + .8 * u(c.gk.agility)); }
    return P; }
  const API = { hash, pos, POS, TEND, FACE, LABEL, SUB, GKF, GKL, make, team, body, u };
  root.KickCards = API; if (N) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
