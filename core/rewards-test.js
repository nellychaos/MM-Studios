// node core/rewards-test.js: the rules of mm-studios-rewards.js (REWARDS.md): experience points and the level curve, the item pool,
// the kit bag roll (odds, no duplicates, thread), the upgrade caps and the ranked equipment check, the device store with no API,
// and the core hooks (stars, achievements, events and the locker grant in mm-studios-progress.js). Same PASS/FAIL style as conformance.js.
const path = require('path'), fs = require('fs');
const RW = require('./mm-studios-rewards.js');
const PG = require('./mm-studios-progress.js');
const M = require('./mm-studios-core.js');
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + msg); };
const mem = () => { const m = new Map(); const fn = (k, v) => { if (v === undefined) return m.has(k) ? m.get(k) : null; if (v === null) m.delete(k); else m.set(k, String(v)); return null; }; fn.map = m; return fn; };
const near = (a, b, e) => Math.abs(a - b) <= e;

(async () => {
  // ---- layer 1: experience points (systems-design 2.2) ----
  ok(RW.dailyXp(0, 'Coach') === 100 && RW.dailyXp(100, 'Coach') === 200 && RW.dailyXp(73, 'Hints') === 190 && RW.dailyXp(100, 'Off') === 300 && RW.dailyXp(50, 'Light') === 188,
    'the Daily: 100 plus up to 100 by percentile, times the level (Beginner 1.0, Amateur 1.1, Pro 1.25, Elite 1.5)');
  ok(RW.levelOf('Coach') === 'beginner' && RW.levelOf('amateur') === 'amateur' && RW.levelOf('intermediate') === 'amateur' && RW.levelOf('Light') === 'pro' && RW.levelOf('OFF') === 'elite' && RW.levelOf(undefined) === 'beginner',
    'the stored helper value (Coach, Hints, Light, Off), the new names and the Smash config keys all read as a level; none is Beginner');
  ok(RW.streakXp(1) === 10 && RW.streakXp(7) === 70 && RW.streakXp(40) === 100, 'the streak: 10 a day, at most 100');
  ok(RW.XP.practice * RW.XP.practicePerDay === 50 && RW.XP.goal === 30 && RW.XP.event === 50 && RW.XP.eventWin === 150 && RW.XP.star === 50 && RW.XP.challengeSent === 25 && RW.XP.challengeBeat === 50
    && RW.XP.ach[1] === 100 && RW.XP.ach[3] === 500, 'the table: practice 5 up to 50 a day, goals 30, events 50 and 150, stars 50, achievements 100 to 500, challenges 25 and 50');
  // the curve: level 2 at about one Daily, level 10 in about a week, level 30 in about two months (a casual day of one game: a Daily at
  // Amateur, a streak, a goal and two practice rounds = about 270)
  const day = RW.dailyXp(50, 'Hints') + 50 + RW.XP.goal + 2 * RW.XP.practice;
  ok(RW.level(RW.dailyXp(50, 'Hints')).level === 2 && near(RW.xpAt(10) / day, 7, 3) && near(RW.xpAt(30) / day, 60, 12),
    `the level curve: level 2 after one Daily, level 10 after ${(RW.xpAt(10) / day).toFixed(1)} casual days, level 30 after ${(RW.xpAt(30) / day).toFixed(0)}`);
  let mono = true; for (let L = 2; L <= RW.MAX_LEVEL; L++) { const a = RW.level(RW.xpAt(L)), b = RW.level(RW.xpAt(L) - 1); if (a.level !== L || b.level !== L - 1 || RW.levelCost(L) < RW.levelCost(L - 1)) mono = false; }
  ok(mono && RW.levelCost(60) === 1000, 'level() and xpAt() agree at every level, and a step never gets cheaper (at most 1000)');

  // ---- the pool: built to grow, every item real ----
  const ids = RW.POOL.map(x => x.id);
  ok(new Set(ids).size === ids.length && RW.POOL.every(x => /^[a-z]+\.[a-z]+\.[a-z0-9_-]+$/.test(x.id) && RW.RARITY.includes(x.rarity)), `${ids.length} items, each id unique and in the form game.slot.name, each with a rarity`);
  const eq = RW.POOL.filter(x => x.cat === 'equipment');
  ok(eq.length >= 10 && eq.every(x => RW.STATS[x.slot] && x.equip) && ['racquet', 'bat', 'clubs'].every(s => eq.some(x => x.slot === s)), 'equipment is a category with racquets, bats and club sets, each with its stats and its sim id');
  const SC = require('../smash/config.js'), SX = require('../sixes/prototype/config.js'), GS = require('../golf-v3/sim.js');
  ok(eq.filter(x => x.game === 'smash').every(x => SC.racquets[x.equip]) && eq.filter(x => x.game === 'sixes').every(x => SX.bats[x.equip]) && eq.filter(x => x.game === 'swing').every(x => GS.SETS[x.equip]),
    'each equipment item is a real racquet (smash/config.js), bat (sixes config.js) or club set (golf-v3/sim.js SETS)');
  ok(Object.keys(SC.racquets).every(id => eq.some(x => x.equip === id && x.start)) && Object.keys(SX.bats).every(id => eq.some(x => x.equip === id && x.start)),
    'every racquet and bat a player can pick today is theirs from the start (nothing that is free today goes into a bag)');
  const SP = require('../smash/progress.js'), sxSrc = fs.readFileSync(path.join(__dirname, '../sixes/prototype/src/progress.js'), 'utf8');
  const sxUnlock = id => new RegExp(`id: '${id}'`).test(sxSrc), smU = id => SP.UNLOCKS.find(u => u.id === id);
  const mapped = RW.POOL.filter(x => x.unlock);
  ok(mapped.filter(x => x.game === 'smash').every(x => smU(x.unlock) && smU(x.unlock).slot === x.slot) && mapped.filter(x => x.game === 'sixes').every(x => sxUnlock(x.unlock)),
    `${mapped.length} kit, colour and celebration items map to a real locker unlock of their game`);
  ok(mapped.filter(x => x.game === 'smash').every(x => { const f = smU(x.unlock).from || {}; return !f.start && !f.titles && !f.ach && !/^ev_/.test(x.unlock); }) && mapped.every(x => !/^ev_|title/.test(x.unlock)),
    'prestige stays out of the bags: no start item, no tour title, no event prize, no achievement reward');
  const bad = /[\u2013\u2014]|loot|pack opening|gambl|\bbet\b|jackpot|odds-on|spin to win/i;
  ok(RW.POOL.every(x => !bad.test(x.name)) && Object.values(RW.BAG_NAMES).every(n => /kit bag/i.test(n) && !bad.test(n)), 'the copy: "kit bag", no dashes, no loot box and no bookmaker words');

  // ---- layer 2: the roll ----
  ok(near(RW.RARITY.reduce((a, r) => a + RW.ODDS[r], 0), 1, 1e-9) && RW.ODDS.common > RW.ODDS.rare && RW.ODDS.rare > RW.ODDS.epic && RW.ODDS.epic > RW.ODDS.legend, 'the odds add up to 1 and fall with each tier');
  const r0 = RW.rng(7), tiers = { common: 0, rare: 0, epic: 0, legend: 0 }; for (let i = 0; i < 40000; i++) tiers[RW.tierOf(r0())]++;
  ok(RW.RARITY.every(t => near(tiers[t] / 40000, RW.ODDS[t], 0.01)), 'the tiers come out at the shown odds: ' + RW.RARITY.map(t => `${t} ${(tiers[t] / 400).toFixed(1)}%`).join(', '));
  let fine = true; const r1 = RW.rng(11);
  for (let i = 0; i < 2000; i++) { const own = RW.bagPool().filter(() => r1() < 0.5).map(x => x.id), b = RW.roll(r1, own), got = b.filter(x => !x.dup).map(x => x.id);
    if (b.length !== RW.BAG_SIZE || got.some(id => own.includes(id) || RW.isStart(id)) || new Set(got).size !== got.length || b.some(x => x.dup && x.thread !== RW.DUP_THREAD[x.rarity])) fine = false; }
  ok(fine, '2000 bags: 3 items each, never an item the player owns or a start item, never the same item twice, a duplicate is thread at its tier');
  const all = RW.bagPool().map(x => x.id), full = RW.roll(RW.rng(3), all);
  ok(full.every(x => x.dup && x.thread > 0), 'a player who owns everything gets thread in every slot');
  // a player who keeps playing gets everything: thread from duplicates buys the rest
  ok(RW.PRICE.legend <= 10 * RW.DUP_THREAD.legend && RW.RARITY.every(t => RW.PRICE[t] > RW.DUP_THREAD[t]), 'thread buys any chosen item; a price is a few duplicates of its tier');

  // ---- layer 3: upgrades, small and capped (systems-design 5b) ----
  let capped = true; for (const x of eq) for (const k in RW.STATS[x.slot]) { const m = RW.mods(x.id, { [k]: 99 }); if (!(m[k] > 0 && m[k] <= 0.05)) capped = false; }
  ok(capped && RW.MAX_STEP === 5 && RW.STEP_COST.length === 5, 'every stat: 5 steps, at most +5 percent (Swing distance at most +3 percent)');
  ok(JSON.stringify(RW.mods('smash.racquet.carrot100', {})) === '{}' && JSON.stringify(RW.mods('smash.racquet.carrot100', { power: 2, nope: 4 })) === '{"power":0.02}',
    'no upgrades give empty mods (an old record replays exactly as before); an unknown stat is dropped');
  const own = { 'swing.clubs.tour-blade': { up: { forg: 2 } }, 'smash.racquet.carrot100': { up: { power: 3 } } };
  const chk = (g, e) => RW.checkEquip(g, e, own).join();
  ok(chk('smash', null) === '' && chk('smash', { id: 'smash.racquet.carrot100', up: { power: 3 } }) === '' && chk('smash', { id: 'smash.racquet.prohop97', up: {} }) === '',
    'the ranked check passes a record with no equipment, an owned upgrade, and a start item at no upgrade');
  ok(/does not own/.test(chk('smash', { id: 'smash.racquet.carrot100', up: { power: 4 } })) && /does not own/.test(chk('swing', { id: 'swing.clubs.tour-blade', up: { forg: 3 } }))
    && /does not own/.test(chk('smash', { id: 'smash.racquet.prohop97', up: { power: 1 } })) && /does not own/.test(RW.checkEquip('swing', { id: 'swing.clubs.tour-blade', up: {} }, {}).join()),
    'it rejects an upgrade above the owned level, and an item the player does not own');
  ok(/unknown/.test(chk('sixes', { id: 'smash.racquet.carrot100' })) && /unknown/.test(chk('smash', { id: 'smash.head.cap' })) && /not for ranked/.test(RW.checkEquip('swing', { id: 'swing.clubs.gold-forged', up: {} }, { 'swing.clubs.gold-forged': {} }).join()),
    "it rejects another game's item, an item that is not equipment, and the Gold Forged set (over the cap) on a ranked round");
  ok(RW.equipLabel({ id: 'sixes.bat.mrb', up: { power: 2, sweet: 1 } }) === 'MRB Big Dig +3' && RW.equipLabel({ id: 'sixes.bat.mrb' }) === 'MRB Big Dig' && RW.equipLabel(null) === '',
    'a board row shows the equipment and its upgrade steps');

  // ---- the device store with no API (a static build) ----
  let t = Date.parse('2026-11-03T10:00:00Z'); const now = () => (t += 1000);
  const be = mem(), R = RW.open({ backend: be, now, rand: RW.rng(5) });
  ok(R.report('practice', { game: 'smash', day: '2026-11-03' }) === 5 && R.view().xp === 5, 'a practice round: 5 points');
  for (let i = 0; i < 12; i++) R.report('practice', { game: 'smash', day: '2026-11-03' });
  ok(R.view().xp === 50 && R.report('practice', { game: 'sixes', day: '2026-11-03' }) === 5, 'practice stops at 50 a day in a game');
  ok(R.report('daily', { game: 'smash', key: '2026-11-03', helper: 'Off', percentile: 80 }) === 270 && R.report('daily', { game: 'smash', key: '2026-11-03', helper: 'Off', percentile: 80 }) === 0,
    'the Daily counts once: 270 at Elite and the 80th percentile');
  ok(R.state().grants['streak:2026-11-03'] > 0, 'the first Daily of the day adds the streak bonus');
  const v = R.view(); ok(v.level >= 2 && v.unopened.some(b => b.id === 'lvl:2') && v.thread === RW.LEVEL_THREAD * (v.level - 1), `level ${v.level}: a level-up kit bag each, and thread with each level-up`);
  const got = await R.openBag('lvl:2'), mine = got.filter(x => !x.dup).map(x => x.id);
  ok(got.length === 3 && mine.every(id => R.owns(id)) && (await R.openBag('lvl:2')) === got && !R.view().unopened.some(b => b.id === 'lvl:2'), 'a bag opens once: 3 items, now owned');
  ok(R.bags().every(b => b.odds === RW.ODDS), 'every bag shows its odds before it opens');
  R.state().thread = 1000; // enough thread for the checks below
  const legend = RW.bagPool().find(x => x.rarity === 'legend' && !R.owns(x.id));
  await R.buy(legend.id); ok(R.owns(legend.id) && R.state().thread === 1000 - RW.PRICE.legend, `thread buys a chosen item: ${legend.name} for ${RW.PRICE.legend}`);
  await R.upgrade('sixes.bat.mrb', 'power'); await R.upgrade('sixes.bat.mrb', 'power');
  ok(R.upOf('sixes.bat.mrb').power === 2 && R.state().thread === 1000 - RW.PRICE.legend - 40 - 60, 'an upgrade step costs thread (40, then 60)');
  let threw = false; try { await R.upgrade('swing.clubs.tour-blade', 'forg'); } catch (e) { threw = !R.owns('swing.clubs.tour-blade'); } ok(threw || R.owns('swing.clubs.tour-blade'), 'no upgrade on an item the player does not have');
  R.equip('sixes', 'bat', 'sixes.bat.mrb');
  const prac = R.loadout('sixes', 'bat'), rank = R.loadout('sixes', 'bat', { ranked: true });
  ok(prac.sim === 'mrb' && prac.mods.power === 0.02 && rank.sim === 'mrb' && JSON.stringify(rank.mods) === '{}' && rank.base && JSON.stringify(rank.equip) === '{"id":"sixes.bat.mrb","up":{}}',
    'before the server keeps the inventory, upgrades play in practice and the tours; a ranked round plays the base item');
  R.state().server = true; R.state().rankedEquip = true; const live = R.loadout('sixes', 'bat', { ranked: true }); R.state().server = false; R.state().rankedEquip = false;
  ok(live.mods.power === 0.02 && live.equip.up.power === 2, 'once the server keeps the inventory, a ranked round carries the upgrades in its record');
  ok(R.loadout('smash', 'racquet').sim === 'carrot100' && R.loadout('swing', 'clubs').sim === 'starter', 'with nothing chosen, the loadout is the start item');
  ok(RW.open({ backend: be, now }).view().xp === R.view().xp, 'the save is read back by a new page (mms.rewards)');

  // ---- the core hooks: the progress module reports stars, achievements and events, and wears what a bag gave ----
  const seen = []; const fake = { report: (type, ctx) => { seen.push(type + ':' + JSON.stringify(ctx)); return 0; }, unlocksFor: g => (g === 'smash' ? ['bucket'] : []) };
  globalThis.MMStudiosRewards = fake;
  const defs = { stops: [{ id: 'a' }, { id: 'b', final: true }], achievements: [{ id: 'six', name: 'Six', text: 'x', on: 'ball', test: c => c.runs === 6 }, { id: 'hid', name: 'Hid', text: 'x', secret: true, on: 'event', test: c => c.won }],
    unlocks: [{ id: 'base', slot: 'head', from: { start: true } }, { id: 'bucket', slot: 'head', from: { stop: 'b' } }] };
  const P = PG.create({ game: 'smash', backend: mem(), defs, now });
  ok(P.unlocked('bucket') && P.wear('head', 'bucket') && P.state().have.bucket.from === 'bag', 'a locker item from a kit bag is unlocked in the game, and worn like any other');
  ok(!P.grant('base') && !P.grant('nope'), 'grant() takes only a defined unlock that is not a start item');
  P.recordStop('a', { won: true, goal: true }); P.recordStop('a', { won: true, goal: true, pro: true });
  ok(seen.filter(s => s.startsWith('star:')).join('|') === 'star:{"game":"smash","stop":"a","season":1,"k":1}|star:{"game":"smash","stop":"a","season":1,"k":2}|star:{"game":"smash","stop":"a","season":1,"k":3}',
    'each new tour star reports once (stars 1 and 2, then the Pro star)');
  P.check('ball', { runs: 6 }); P.check('event', { won: true });
  ok(seen.includes('ach:{"game":"smash","id":"six","tier":1}') && seen.includes('ach:{"game":"smash","id":"hid","tier":2}') && seen.includes('event:{"game":"smash","won":true}'), 'achievements (a secret one at tier 2) and weekly event attempts report');
  delete globalThis.MMStudiosRewards;
  const src = fs.readFileSync(path.join(__dirname, 'mm-studios-progress.js'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  ok(!/\.(start|progress|save|leave)\(|serverStore|mms\.daily|Sim\b/.test(src), 'the progress module still never calls the daily store or a sim');
  const rsrc = fs.readFileSync(path.join(__dirname, 'mm-studios-rewards.js'), 'utf8');
  const code = rsrc.replace(/^\s*\/\/.*$/gm, '').replace(/\/\/ .*$/gm, '');
  ok(!/\b(USD|EUR|currency|purchase|checkout|payment|trade|traded|sell)\b|price.*money|gift\(|transfer\(/i.test(code), 'no money, no purchase and no trading anywhere in the module');

  console.log(`\n${pass} passed, ${fail} failed (mm-studios-rewards ${RW.VERSION})`);
  process.exitCode = fail ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
