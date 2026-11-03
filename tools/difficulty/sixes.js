// Difficulty harness, Scout Sixes (DIFFICULTY.md). Bot batters of five skill levels play the real sim (sixes/prototype/sim.js).
// The batter is reaction-limited, as in qa_react.js: it may use only what it saw REACT ms before it had to commit (the length and the
// line come clearer the longer it watches, exact once it has seen the bounce), picks the stroke a player would for what it read, and
// swings with its level's timing spread and its own bias. It bats with the game's default swing (React), so it has no line-up input.
// Measures, per helper and skill level:
//   balls   bat on ball, middled, runs per ball and outs per ball against each bowler of the Daily attacks
//   daily   the Daily Field (core/games.js picks, played as sixes/prototype/replay.js plays it): runs, wickets and balls faced
//   guided  the guided first match's timing and aim steps (the bowling machine in the nets, the Coach helper, the Flick drag)
const path = require('path');
const ROOT = process.env.DIFF_ROOT ? path.resolve(process.env.DIFF_ROOT) : path.resolve(__dirname, '../..'); // DIFF_ROOT: measure another checkout (run.js --before)
const C0 = require(path.join(ROOT, 'sixes/prototype/config.js')), Sim = require(path.join(ROOT, 'sixes/prototype/sim.js'));
const R = require(path.join(ROOT, 'sixes/prototype/replay.js')), Games = require(path.join(ROOT, 'core/games.js'));
const L = require('./lib.js');

const HZ = C0.hz;
const HELPERS = { Coach: 'beginner', Hints: 'intermediate', Light: 'advanced', Off: 'elite' };
// the guided first match's own aim ball (src/ui/firstmatch.js STEPS, an ES module: read from its source)
const FM = require('fs').readFileSync(path.join(ROOT, 'sixes/prototype/src/ui/firstmatch.js'), 'utf8'), aimLine = (/id: 'aim'[^}]*?line: ([\d.]+)/.exec(FM) || [])[1];
const REACT_MS = { first: 260, novice: 230, median: 200, good: 180, expert: 160 }; // how long before the commit a batter must have seen the ball

// the stroke for what was read: [aim deg, front foot?] (qa_react.js choose)
function choose(est) {
  if (est.short) { if (est.z > 1.05 && est.x < 0.25) return [est.z > 1.35 ? -135 : -90, false]; if (est.x > 0.45) return [90, false]; if (est.z > 0.95) return [-90, false]; return [30, false]; }
  return [est.x > 0.25 ? 40 : est.x < -0.15 ? -35 : 0, true];
}
const cfgFor = (venue, helper) => { const C = JSON.parse(JSON.stringify(Sim.applyVenue(C0, venue))); C.assistLevel = C.assist.tier[HELPERS[helper]]; C.helperName = helper; return C; }; // helperName: the harness's own (the calls)

// the calls (sim v31, RUNNING.md 2, 3 and 8): no call, no run. The batter reads the partner's call (Sim.runRead: yes, wait or no), refreshed
// every 0.1 s as main.js does, and calls Run on the colours its level runs on, after its reaction time. Where the game shows no light (Off;
// Light until a fielder has the ball) it reads the batters' shouts instead: later (shoutDelay) and less exactly (shoutErr, metres of margin).
// Only an expert reads the second run: during a run it calls again when the read for the next run allows it.
const SHOUT = { delay: 0.2, err: 0.6 };
function caller(P, C) {
  const st = { next: 0, r: null, want: 0, calls: 0, lastIntent: 0 }, K = (C.running || {}).read || { yes: -1, wait: 0 }, helper = C.helperName || 'Hints';
  return S => {
    if (!S.hit || S.phase !== 'hit' || !Sim.runRead) return null;
    if (S.tick >= st.next) { st.next = S.tick + 24; st.r = Sim.runRead(S); }
    const r = st.r; if (!r) return null;
    const light = helper === 'Coach' || helper === 'Hints' || (helper === 'Light' && !!S.field), m = light ? r.margin : r.margin + L.gauss(P.r) * SHOUT.err;
    const call = m <= K.yes ? 'yes' : m <= (P.call.amberTo ?? K.wait) ? 'wait' : 'no', R = S.run, going = !!(R && R.going); // amberTo: how far into amber this level runs
    const ok = (going ? (P.call.againOn || ['yes']) : P.call.on).includes(call) && (!going ? st.calls === 0 || P.call.again : P.call.again && R.intent === R.completed + 1 && st.lastIntent !== R.intent);
    if (!ok) { st.want = 0; return null; }
    const delay = P.call.delay + (light ? 0 : SHOUT.delay);
    if (!st.want) st.want = S.tick + Math.round(delay * HZ);
    if (S.tick < st.want) return null;
    st.want = 0; st.calls++; st.lastIntent = going ? R.intent : 1; return { type: 'run', call: 'go' };
  };
}

// play one ball already created (S) with batter P; o.flick = the Flick drag (a plain swing timed by its power), o.aim = a fixed aim,
// o.onStep(S, prevBallY) = called after every sim step (qa_tiers.js checks the stumps with it)
function bat(S, P, o) {
  o = o || {}; const C = S.C, b = S.d.bowler, d = S.d, r = P.r, kit = Sim.batKit(C), rel = S.releaseTick / HZ, bounceDist = C.stumpsY - d.bounceY;
  const front = Sim.predict(C, S.seed, b, 'front', 0.6), back = Sim.predict(C, S.seed, b, 'back', -0.7), speed = o.speed ?? 0.85;
  const dur = o.flick ? Sim.swingDur(C, speed, kit) : Sim.swingTime(C, { react: true }, kit), tCross = (front.cross ? front.cross.tick : S.releaseTick + 0.5 * HZ) / HZ;
  const lead = o.flick ? 0.15 : 0.03, tInfo = tCross - dur - lead - (REACT_MS[P.id] || 200) / 1000 - rel;
  const tBounce = d.bounceY != null ? (d.bounceY - C.releaseY) / (C.bowlers[b].speed || 30) : 9, w = Math.max(0, tInfo), seenBounce = tInfo >= tBounce + 0.02;
  const sigL = seenBounce ? 0.15 : tInfo <= 0 ? 99 : 3.5 * Math.exp(-w / 0.09) + 0.3, sigZ = 0.6 * Math.exp(-w / 0.12) + 0.06, sigX = 0.35 * Math.exp(-w / 0.12) + 0.05;
  const cr = front.cross || back.cross || { x: 0, z: 0.8 }, crB = back.cross || cr;
  let short = (sigL > 50 ? 4.5 : bounceDist + L.gauss(r) * sigL) >= 8; if (r() < P.misread) short = !short;
  const truth = short ? crB : cr, est = { short, z: truth.z + L.gauss(r) * sigZ, x: truth.x - (C.batX || 0) + L.gauss(r) * (sigX + P.line) };
  let [aim, fr] = choose(est); if (o.aim != null) { aim = o.aim; fr = true; }
  aim += L.gauss(r) * P.ang; const rad = aim * Math.PI / 180, ax = Math.sin(rad), ay = -Math.cos(rad), hx = fr ? 0.6 : -0.7;
  const need = Sim.needHips(aim)[0]; let open = need; for (const op of [need, 0, -0.6, 0.6, -1, 1]) { const g = Sim.grammar(C, hx, op, ax, ay, speed, 0, 0); if (g && g !== 'fdef' && g !== 'bdef') { open = op; break; } }
  if (!o.flick) Sim.input(S, { type: 'hips', hx: 0, hz: 0, open: 0 }); // the game starts each ball balanced; the React flick carries the footwork
  const gram = Sim.grammar(C, hx, o.flick ? 0 : open, ax, ay, speed, 0, 0);
  const P2 = Sim.predict(C, S.seed, b, fr ? 'front' : 'back', o.flick ? 0 : hx, { ax, ay, gram }), ct = P2.cross ? P2.cross.tick : Math.round(tCross * HZ);
  const tErr = (P.own + L.gauss(r) * P.sd) / 1000 + (seenBounce ? 0 : Math.min(0.05, 0.02 * Math.min(sigL, 5)) * L.gauss(r));
  const t = Math.max(S.releaseTick + 1, Math.round(ct - dur * HZ + tErr * HZ));
  const ev = o.flick ? { type: 'swing', ax, ay, speed, loft: 0 } : { type: 'swing', ax, ay, speed, loft: 0, scheme: 'react', hx, hz: 0, open };
  let dir = null;
  if (S.b2) { // v32 batting (BATTING.md 3b): the plan (intent) once the bot has read the ball, the lift at the ideal moment plus its timing error
    const intent = o.flick && o.aim == null ? null : { type: 'intent', dir: aim, mode: 'attack' }, tI = Math.max(S.releaseTick + 1, Math.round((rel + Math.max(0, tInfo)) * HZ)); let commit = null, sent = false;
    const call = P.call && !o.flick ? caller(P, C) : null;
    while (S.phase !== 'done' && S.tick < 30 * HZ) { if (!sent && S.tick >= tI) { sent = true; Sim.input(S, intent || { type: 'intent', dir: aim, mode: 'attack' }); }
      if (call) { const ev2 = call(S); if (ev2) Sim.input(S, ev2); }
      if (sent && commit == null) { const ic = Sim.idealCommit(S); if (ic != null) commit = Math.max(S.tick, ic + Math.round(tErr * HZ)); }
      if (commit != null && S.tick >= commit && !S.b2.sw) Sim.input(S, { type: 'swing', ax, ay, speed, loft: 0, keep: true, ...(o.flick ? {} : { scheme: 'react', hx, hz: 0, open }) });
      const py = S.ball.y; Sim.step(S); if (o.onStep) o.onStep(S, py); if (S.hit && dir == null) dir = Math.atan2(S.ball.vx, -S.ball.vy) * 180 / Math.PI; } }
  else while (S.phase !== 'done' && S.tick < 30 * HZ) { if (S.tick === t) Sim.input(S, ev); Sim.step(S); if (S.hit && dir == null) dir = Math.atan2(S.ball.vx, -S.ball.vy) * 180 / Math.PI; }
  const res = S.result || {}, D = S.debug || {}, contact = !!S.hit && !/miss/i.test(D.contact || '');
  return { runs: res.runs | 0, out: !!res.out, contact, middled: /SWEET|middle/i.test(D.contact || ''), edge: /EDGE/.test(D.contact || ''), dir, short: bounceDist >= 8, how: res.how || '' };
}

// a whole Daily Field innings, played as replay.js plays a ranked one
// a whole Daily Field innings under the day's own rule (core/games.js ruleOf: from 2026-11-02 the balls and wickets change by weekday),
// played as replay.js plays a ranked one
function innings(key, helper, P, mods) {
  const day = Games.today('sixes', key), C = cfgFor(R.VENUE_OF[day.ground] || day.ground, helper), log = [], rb = day.rules ? day.rules.balls : 12, rw = day.rules ? day.rules.wickets : 3;
  if (mods) C.batMods = mods; // equipment upgrades on the bat (sim.js batKit, REWARDS.md)
  let runs = 0, wkts = 0;
  for (let n = 0; n < rb && wkts < rw; n++) {
    C.netsPick = null; C.fieldOver = Math.floor(n / 6) + 1 + ((C.fieldSets && C.fieldSets.pick && C.fieldSets.pick.t20OverOffset) || 0);
    const S = Sim.create(C, (day.seed + n * 7919) >>> 0, R.bowlerAt(day.attack, n, key)), x = bat(S, P);
    runs += x.runs; if (x.out) wkts++; log.push(x);
  }
  return { runs, wkts, balls: log.length, full: log.length === rb, log, attack: day.attack.join('+'), rule: (day.rule && day.rule.id) || 'standard' };
}
const dayKeys = (n, from) => { const out = [], d0 = Date.parse((from || '2026-11-02') + 'T00:00:00Z'); for (let i = 0; i < n; i++) out.push(new Date(d0 + i * 864e5).toISOString().slice(0, 10)); return out; };
// o.rule: only days with that rule (for example 'standard'); the result also splits by rule
function daily(o) {
  const runs = [], wk = [], full = [], contact = [], attacks = {}, byRule = {};
  for (let p = 0; p < o.players; p++) for (const key of dayKeys(o.days, o.from)) {
    const P = L.player(o.skill, 11000 + p * 29), I = innings(key, o.helper, P, o.mods);
    if (o.rule && I.rule !== o.rule) continue;
    runs.push(I.runs); wk.push(I.wkts); full.push(I.full); for (const x of I.log) contact.push(x.contact);
    (attacks[I.attack] = attacks[I.attack] || []).push(I.runs);
    const b = byRule[I.rule] = byRule[I.rule] || { runs: [], wk: [], full: [] }; b.runs.push(I.runs); b.wk.push(I.wkts); b.full.push(I.full);
  }
  return { p10: L.q(runs, 0.1), med: L.q(runs, 0.5), p90: L.q(runs, 0.9), mean: L.avg(runs), wkts: L.avg(wk), full: L.share(full, x => x), contact: L.share(contact, x => x), n: runs.length,
    byAttack: Object.fromEntries(Object.entries(attacks).map(([k, v]) => [k, L.q(v, 0.5)])),
    byRule: Object.fromEntries(Object.entries(byRule).map(([k, v]) => [k, { med: L.q(v.runs, 0.5), wkts: L.avg(v.wk), full: L.share(v.full, x => x), n: v.runs.length }])) };
}
// per ball against one bowler on one ground
function balls(o) {
  const C = cfgFor(o.venue || 'aussie', o.helper), xs = [];
  for (let p = 0; p < o.players; p++) { const P = L.player(o.skill, 13000 + p * 37); for (let i = 0; i < o.balls; i++) { C.netsPick = null; C.fieldOver = 1; xs.push(bat(Sim.create(C, (900 + p * 1009 + i * 7919) >>> 0, o.bowler), P)); } }
  return { contact: L.share(xs, x => x.contact), middled: L.share(xs, x => x.middled), rpb: L.avg(xs.map(x => x.runs)), out: L.share(xs, x => x.out), n: xs.length };
}
// the batting alone (no calls, so no run-outs): bat on ball, middled, out per ball and boundary runs per ball against the Daily attacks' bowlers
function batting(o) {
  const C = cfgFor(o.venue || 'aussie', o.helper); let n = 0, c = 0, m = 0, out = 0, r = 0;
  for (const b of o.bowlers || ['trundler', 'quick', 'offspin', 'express', 'legspin']) for (let p = 0; p < o.players; p++) {
    const P = L.player(o.skill, 13000 + p * 37); P.call = null;
    for (let i = 0; i < o.balls; i++) { C.netsPick = null; C.fieldOver = 1; const x = bat(Sim.create(C, (900 + p * 1009 + i * 7919) >>> 0, b), P); n++; c += x.contact; m += x.middled; out += x.out; r += x.runs; } }
  return { contact: c / n, middled: m / n, out: out / n, rpb: r / n, n };
}
// the read's honesty (RUNNING.md 3 and 11: a player who runs on the green light is run out on at most 3 percent of calls): a player of this
// level calls only on green, on balls from the Daily attacks' bowlers; returns the calls made and the share run out
function greenCalls(o) {
  const C = cfgFor(o.venue || 'aussie', o.helper); let calls = 0, outs = 0, runs = 0, n = 0;
  for (const b of o.bowlers || ['quick', 'offspin', 'trundler', 'express', 'legspin']) for (let p = 0; p < o.players; p++) {
    const P = L.player(o.skill, 17000 + p * 43); P.call = Object.assign({}, P.call, { on: ['yes'], again: false });
    for (let i = 0; i < o.balls; i++) { C.netsPick = null; C.fieldOver = 1; const S = Sim.create(C, (1900 + p * 1013 + i * 7919) >>> 0, b), x = bat(S, P); n++; runs += x.runs;
      if (S.run && S.run.calls && S.run.calls.length) { calls++; if (/RUN OUT/.test(x.how)) outs++; } } }
  return { calls, runOut: calls ? outs / calls : 0, rpb: runs / n, n };
}
// the guided first match: the machine in the nets, the Coach helper and the Flick drag (main.js restart for the guided mode).
// timing = bat on ball; aim = bat on ball into the off side, 30 to 125 degrees (firstmatch.js onResult). A try = one ball.
function guided(o) {
  const out = { timing: { first: [], done: [] }, aim: { first: [], done: [] } }, C = cfgFor('nets', 'Coach'), cap = 20;
  C.batting.model = 1; // the first match runs on model 1 (main.js newBall)
  for (let p = 0; p < o.players; p++) {
    const P = L.player(o.skill, 15000 + p * 41);
    for (const [id, target] of [['timing', 3], ['aim', 3]]) {
      const tries = []; let got = 0;
      while (got < target && tries.length < cap) {
        C.netsPick = id === 'aim' && aimLine ? { bowler: 'machine', line: +aimLine, bounceY: C.stumpsY - 5.5, speed: null } : null; // firstmatch.js netsPick
        const S = Sim.create(C, (2000 + p * 7919 + tries.length * 104729) >>> 0, 'machine');
        const x = bat(S, P, { flick: true, aim: id === 'aim' ? 45 : 0, speed: 0.8 }), ok = id === 'timing' ? x.contact : x.contact && x.dir != null && x.dir > 30 && x.dir < 125;
        tries.push(ok); if (ok) got++;
      }
      out[id].first.push(L.firstAt(tries)); out[id].done.push(got >= target ? tries.length : Infinity);
    }
  }
  return out;
}

module.exports = { HELPERS, bat, innings, daily, balls, batting, guided, greenCalls, caller, dayKeys, cfgFor, C0, Sim };
