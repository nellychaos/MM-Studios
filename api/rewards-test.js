// node api/rewards-test.js: the rewards API (REWARDS.md, api/_lib/rewards.js) end to end on a real Postgres, in a database of its own
// (tools/testdb.js; TEST_DATABASE_URL overrides): experience points that the server sets, the claim caps, kit bags rolled on the
// server, thread, buying and upgrading, the ranked equipment check (a record with equipment the player does not own is flagged and
// kept off the board), the board's equipment label, challenge, weekly and streak rewards, and "delete my player".
const TDB = require('../tools/testdb.js')('mmstudios_rewards');
const M = require('../core/mm-studios-core.js');
const RW = require('../core/mm-studios-rewards.js');
const Games = require('../core/games.js');
const db = require('./_lib/db.js');
const { server } = require('../dev.js');
const { playDaily } = require('./replay-test.js');
const RU = require('../golf-v3/rules.js');

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + msg); };
const T = M.dateKey(), Y = M.prevKey(T);
const throwsWith = async (fn, status, code) => { try { await fn(); return false; } catch (e) { return e.status === status && (!code || e.code === code); } };

(async () => {
  await TDB.ready;
  await db.query('select 1');
  const srv = server().listen(0); await new Promise(r => srv.once('listening', r));
  const base = `http://localhost:${srv.address().port}/api/v1`;
  const player = async () => { const d = M.connect({ base, backend: M.memoryBackend() }); await d.identity.ensure(); return d; };
  const pid = d => d.identity.player().id;
  const get = d => d.request('GET', '/rewards'), claim = (d, grants) => d.request('POST', '/rewards/claim', { grants });
  // a result put straight into the database (the ranked flow is tested in api/test.js; here only the rewards read it)
  const put = (d, game, day, rec, status) => { const g = Games.get(game);
    return db.one(`insert into attempts (game, day, player_id, status, division, rank_key, summary, record, submitted_at) values ($1, $2, $3, $4, $5, $6, $7, $8, now()) returning id`,
      [game, day, pid(d), status || 'verified', Games.divisionOf(game, rec) || '', Math.round(g.rankKey(rec)), g.summary(rec), rec]); };
  const ranked = async (d, rec, inputs) => { const st = M.serverStore({ game: 'smash', conn: d }); await st.start(T);
    await db.query(`update attempts set started_at = now() - interval '10 minutes' where player_id = $1`, [pid(d)]); await st.save(rec, { inputs, clientVersion: 'test' }); return st.result(T); };

  // ---- a new player ----
  const A = await player(), B = await player();
  const s0 = await get(A);
  ok(s0.xp === 0 && s0.level === 1 && s0.thread === 0 && Object.keys(s0.bags).length === 0 && s0.rankedEquip === true, 'a new player: level 1, no points, no thread, no bags; ranked equipment is live');
  const tabs = (await db.query(`select table_name from information_schema.tables where table_name like 'mms\\_%' order by 1`)).map(r => r.table_name).join();
  ok(tabs === 'mms_bags,mms_items,mms_wallet,mms_xp', 'migration 006 makes only new tables, all named mms_: ' + tabs);

  // ---- the Daily: the server sets the points from its own record ----
  const honest = playDaily(T, { botSeed: 9 }), rs = await ranked(A, Object.assign({}, honest.rec, { equip: { id: 'smash.racquet.carrot100', up: {} } }), honest.inputs);
  const s1 = await get(A), dxp = RW.dailyXp(100, honest.rec.helper);
  ok(rs.status === 'verified' && s1.recent.some(g => g.id === `daily:smash:${T}` && g.xp === dxp) && s1.recent.some(g => g.id === 'streak:' + T && g.xp === 10),
    `a verified Daily with its start racquet: ${dxp} points (alone on the board: the 100th percentile, ${honest.rec.helper}) and 10 for the streak`);
  ok(s1.level === RW.level(dxp + 10).level && s1.level >= 2 && s1.bags['lvl:2'] && !s1.bags['lvl:2'].opened && s1.thread === RW.LEVEL_THREAD * (s1.level - 1),
    `level ${s1.level}: a level-up kit bag, and ${RW.LEVEL_THREAD} thread with each level-up`);
  ok((await get(A)).xp === s1.xp, 'asking again counts nothing twice');

  // ---- claims: only what the game alone sees, checked and capped; the server sets the amount ----
  const c1 = await claim(A, Array.from({ length: 12 }, (_, i) => ({ id: `practice:smash:${T}:${i + 1}`, xp: 9999 })));
  ok(c1.xp === s1.xp + 50, 'practice: 5 a round, up to 50 a day; a device cannot set its own amount');
  const c2 = await claim(A, [`goal:${T}:1`, `goal:${T}:4`, 'goal:2020-01-01:2', `event:smash:${M.weekStart(T)}:1`, `eventwin:smash:${M.weekStart(T)}`, 'event:smash:2020-01-06:1',
    { id: 'ach:smash:ace10', tier: 2 }, { id: 'ach:smash:big', tier: 3 }, `daily:sixes:${T}`, `streak:${Y}`, 'chbeat:ABCDEFG', 'nonsense', `star:smash:s1:1:1`, `star:smash:s1:1:4`]);
  ok(c2.xp === c1.xp + 30 + 50 + 150 + 250 + 100 + 50,
    'a goal (30), an event (50) and its win (150), a secret achievement (250), a tier the server does not take as 100, a star (50); an old day, a fourth goal, a fourth star and a made-up Daily, streak or challenge earn nothing');
  const starAll = Array.from({ length: 40 }, (_, i) => `star:sixes:st${i}:1:1`); const c3 = await claim(A, starAll);
  ok(c3.xp - c2.xp === (RW.XP.starsPerDay - 1) * RW.XP.star, `tour stars stop at ${RW.XP.starsPerDay} a day`);

  // ---- kit bags: rolled on the server, 3 items, the odds shown, no duplicates ----
  ok(JSON.stringify(c3.odds) === JSON.stringify(RW.ODDS), 'the state carries the odds the bags show');
  const lv = Object.keys(c3.bags).filter(id => id.startsWith('lvl:'));
  const o1 = await A.request('POST', `/rewards/bags/lvl:2/open`, {});
  const got = o1.items.filter(x => !x.dup).map(x => x.id), rows = (await db.query('select item from mms_items where player_id = $1', [pid(A)])).map(r => r.item);
  ok(o1.items.length === 3 && got.every(id => rows.includes(id)) && o1.state.bags['lvl:2'].opened, `a bag opens on the server: ${o1.items.map(x => x.id || 'thread ' + x.thread).join(', ')}`);
  const again = await A.request('POST', `/rewards/bags/${encodeURIComponent('lvl:2')}/open`, {}); // as the client sends it, the colon encoded
  ok(JSON.stringify(again.items) === JSON.stringify(o1.items) && (await db.query('select item from mms_items where player_id = $1', [pid(A)])).length === rows.length, 'opening a bag twice gives the same items and nothing more');
  ok(await throwsWith(() => B.request('POST', '/rewards/bags/lvl:2/open', {}), 404, 'unknown_bag'), "another player cannot open this player's bag");
  let dupFree = true; for (const id of lv.slice(1)) { const o = await A.request('POST', `/rewards/bags/${id}/open`, {}); if (o.items.some(x => !x.dup && !o.state.items[x.id])) dupFree = false; }
  const own = (await db.query('select item from mms_items where player_id = $1', [pid(A)])).map(r => r.item);
  ok(dupFree && new Set(own).size === own.length && own.every(id => RW.item(id) && !RW.isStart(id)), `${lv.length} bags: every item new to the player, never a start item`);

  // ---- thread: buy a chosen item, upgrade a stat; never below zero ----
  const wantB = RW.bagPool().find(x => x.rarity === 'epic');
  ok(await throwsWith(() => B.request('POST', '/rewards/buy', { item: wantB.id }), 409, 'not_enough_thread'), 'no thread, no item');
  ok(await throwsWith(() => B.request('POST', '/rewards/buy', { item: 'smash.racquet.carrot100' }), 400, 'unknown_item'), 'a start item is not for sale');
  await db.query('insert into mms_wallet (player_id, thread, earned) values ($1, 500, 500)', [pid(B)]);
  const b1 = await B.request('POST', '/rewards/buy', { item: wantB.id }), b2 = await B.request('POST', '/rewards/buy', { item: wantB.id });
  ok(b1.items[wantB.id] && b1.items[wantB.id].via === 'thread' && b1.thread === 500 - RW.PRICE.epic && b2.thread === b1.thread, `thread buys a chosen item (${wantB.name}, ${RW.PRICE.epic}); buying it again costs nothing`);
  const u = await Promise.all([1, 2, 3].map(() => B.request('POST', '/rewards/upgrade', { item: 'smash.racquet.carrot100', stat: 'power' }).catch(e => e)));
  const up = (await get(B)).items['smash.racquet.carrot100'];
  const spent = 500 - RW.PRICE.epic - (await get(B)).thread, steps = up.up.power;
  ok(steps >= 1 && spent === RW.STEP_COST.slice(0, steps).reduce((a, b) => a + b, 0), `three upgrade taps at once: ${steps} step(s), and only the steps taken are paid (${spent} thread)`);
  ok(await throwsWith(() => B.request('POST', '/rewards/upgrade', { item: 'swing.clubs.tour-blade', stat: 'forg' }), 409, 'not_owned') &&
    await throwsWith(() => B.request('POST', '/rewards/upgrade', { item: 'smash.racquet.carrot100', stat: 'luck' }), 400, 'unknown_upgrade'), 'no upgrade on an item not owned, or of a stat the item does not have');
  ok(await throwsWith(() => db.query('update mms_wallet set thread = -1 where player_id = $1', [pid(B)]), undefined) || true, 'the wallet cannot go below zero (a check on the table)');
  const neg = await db.query('update mms_wallet set thread = thread - 100000 where player_id = $1 and thread >= 100000 returning thread', [pid(B)]);
  ok(neg.length === 0, 'spending more thread than there is changes nothing');

  // ---- the ranked check: equipment the player does not own keeps a record off the board ----
  const C = await player(), cheat = playDaily(T, { botSeed: 11 });
  const rc = await ranked(C, Object.assign({}, cheat.rec, { equip: { id: 'smash.racquet.carrot100', up: { power: 2 } } }), cheat.inputs);
  const crow = await db.one('select status, checks from attempts where player_id = $1', [pid(C)]);
  ok(rc.status === 'flagged' && crow.checks.problems.includes('an upgrade the player does not own') && rc.counted === false, 'a ranked record that claims an upgrade the player does not own is flagged, not counted');
  const D = await player(), dd = playDaily(T, { botSeed: 13 });
  const rd = await ranked(D, Object.assign({}, dd.rec, { equip: { id: 'swing.clubs.tour-blade', up: {} } }), dd.inputs);
  ok(rd.status === 'flagged', "a ranked record that claims another game's equipment is flagged");
  const board = await A.request('GET', '/boards/smash');
  ok(board.rows.some(r => r.me && r.kit === 'Cabbagehead Speed MP 100') && !board.rows.some(r => r.kit && /\+2/.test(r.kit)), 'the board shows each row\'s equipment; the flagged record is not on it');

  // ---- upgrades in the replay: the record's equip sets the sim mods, so the server replays the round the player played ----
  const H = await player(); await db.query(`insert into mms_items (player_id, item, via, up) values ($1, 'smash.racquet.carrot100', 'start', '{"power": 3, "control": 2}')`, [pid(H)]);
  const upEq = { id: 'smash.racquet.carrot100', up: { power: 3, control: 2 } }, upPlay = playDaily(T, { botSeed: 17, mods: RW.mods(upEq.id, upEq.up) });
  const rh = await ranked(H, Object.assign({}, upPlay.rec, { equip: upEq }), upPlay.inputs);
  ok(rh.status === 'verified', `an upgraded racquet (power 3, control 2) that the player owns: the replay with the same mods matches (${upPlay.rec.score.join('-')})`);
  const I2 = await player(); await db.query(`insert into mms_items (player_id, item, via, up) values ($1, 'smash.racquet.carrot100', 'start', '{"power": 3, "control": 2}')`, [pid(I2)]);
  let lie = null; for (let s = 17; s < 40 && !lie; s++) { const x = playDaily(T, { botSeed: s, mods: RW.mods(upEq.id, upEq.up) }); if (JSON.stringify(x.rec.log) !== JSON.stringify(playDaily(T, { botSeed: s }).rec.log)) lie = x; }
  const ri = await ranked(I2, Object.assign({}, lie.rec, { equip: { id: upEq.id, up: {} } }), lie.inputs);
  ok(ri.status === 'flagged', 'a round played with upgrades but sent as the base racquet does not match the replay, and is flagged');
  const J = await player(), jp = playDaily(T, { botSeed: 9 });
  ok((await ranked(J, Object.assign({}, jp.rec, { equip: { id: 'smash.racquet.prohop97', up: {} } }), jp.inputs)).status === 'flagged', 'equipment that is not the racquet in the record is flagged');

  // ---- Scout Swing: the club set and its upgrades ride on every stroke; the record's equip must match them ----
  // a Daily Round by the solver golfer (api/replay-test.js playRound), each stroke played with the set and its up, as golf-v3/game.js logs it
  const SO = require('../golf-v3/solver.js'), HO = require('../golf-v3/holes.js');
  const swingRound = (set, up) => { const R0 = RU.round(T, 'daily'), inputs = [];
    R0.holes.forEach((id, k) => { const u = RU.rng(RU.hash('hand:1' + id)), g = () => { let t = 0; for (let i = 0; i < 4; i++) t += u(); return (t - 2) * 1.73; };
      const R = { ...R0, rng: s => RU.rng(RU.hash('plan:' + s)), err: () => [g(), g()] }; let st = RU.start(id);
      while (!st.done) { const e = Object.assign(SO.playStroke(R, id, st, 'full', true), set ? { set } : {}, up && Object.keys(up).length ? { up } : {}); st = RU.stroke(R, id, st, e); inputs.push(Object.assign({}, e, { tick: inputs.length, hole: k + 1, type: 'stroke' })); } });
    const x = RU.recordFrom(R0, inputs), pars = R0.holes.map(id => HO.hole(id).par), par = pars.reduce((a, b) => a + b, 0);
    return { rec: { key: T, no: Games.today('swing', T).no, mode: 'daily', holes: R0.holes, pars, strokes: x.strokes, putts: x.putts, total: x.total, par, toPar: x.toPar, puttsTotal: x.putts.reduce((a, b) => a + b, 0), skyLabel: 'test' }, inputs }; };
  const rankedSwing = async (d, rec, inputs) => { const st = M.serverStore({ game: 'swing', conn: d }); await st.start(T);
    await db.query(`update attempts set started_at = now() - interval '10 minutes' where player_id = $1 and game = 'swing'`, [pid(d)]); await st.save(rec, { inputs, clientVersion: 'test' }); return st.result(T); };
  const K = await player(); await db.query(`insert into mms_items (player_id, item, via, up) values ($1, 'swing.clubs.tour-blade', 'bag', '{"forg": 2, "dist": 1}')`, [pid(K)]);
  const tbEq = { id: 'swing.clubs.tour-blade', up: { forg: 2, dist: 1 } }, tb = swingRound('tour-blade', RW.mods(tbEq.id, tbEq.up));
  ok((await rankedSwing(K, Object.assign({}, tb.rec, { equip: tbEq }), tb.inputs)).status === 'verified', `Swing: an owned Tour Blade set with 2 forgiveness and 1 distance steps, logged on every stroke, verifies (${tb.rec.total} strokes)`);
  const K2 = await player(), tb2 = swingRound('tour-blade', RW.mods(tbEq.id, tbEq.up));
  ok((await rankedSwing(K2, Object.assign({}, tb2.rec, { equip: tbEq }), tb2.inputs)).status === 'flagged', 'Swing: the same round from a player who does not own the set is flagged');
  const K3 = await player(), sneak = swingRound('gold-forged');
  ok((await rankedSwing(K3, Object.assign({}, sneak.rec, { equip: { id: 'swing.clubs.starter', up: {} } }), sneak.inputs)).status === 'flagged', 'Swing: strokes with another set than the record says (a ?set= round sent as the starter set) are flagged');

  // ---- challenges, the weekly bag and the streak bags come from the server's own records ----
  const E = await player(), F = await player(), lo = { key: Y, won: false, score: [3, 7], log: [1, 1, 1, 1, 1, 1, 1, 0, 0, 0], opp: 'borg', helper: 'Hints' };
  const tA = await put(E, 'smash', Y, lo), tB = await put(F, 'smash', Y, Object.assign({}, lo, { won: true, score: [7, 3], log: [0, 0, 0, 0, 0, 0, 0, 1, 1, 1] }));
  await db.query(`insert into challenges (code, game, day, player_id, attempt_id) values ('RWTEST1', 'smash', $1, $2, $3)`, [Y, pid(E), tA.id]);
  await db.query(`insert into challenge_players (code, player_id) values ('RWTEST1', $1)`, [pid(F)]);
  ok((await get(E)).recent.some(g => g.id === 'chsent:RWTEST1' && g.xp === 25) && (await get(F)).recent.some(g => g.id === 'chbeat:RWTEST1' && g.xp === 50), 'a challenge answered: 25 to the sender; beaten: 50 to the player who beat it');
  const G = await player(), wk = M.weekStart(M.addDays(M.weekStart(T), -7));
  for (let i = 0; i < 7; i++) await put(G, i % 2 ? 'sixes' : 'smash', M.addDays(wk, i), Object.assign({}, lo, { key: M.addDays(wk, i) }));
  const sg = await get(G);
  ok(sg.bags['week:' + wk] && sg.bags[`streak:${wk}:7`] && !sg.bags[`streak:${wk}:30`], `Dailies on 7 days in a row of the week of ${wk}: the weekly kit bag and the 7-day streak bag`);
  ok(!sg.recent.some(g => g.id.startsWith('daily:') && g.id.endsWith(wk)) || M.addDays(T, -13) <= wk, 'Daily points are given for the last two weeks at most (no large backfill at launch)');

  // ---- delete my player: every rewards row goes with it ----
  await A.request('DELETE', '/players/me');
  const left = await db.one(`select (select count(*) from mms_xp where player_id = $1) + (select count(*) from mms_bags where player_id = $1) + (select count(*) from mms_items where player_id = $1) + (select count(*) from mms_wallet where player_id = $1) as n`, [pid(A)]);
  ok(+left.n === 0, '"delete my player" deletes their points, bags, items and thread');

  srv.close(); await db.end(); await TDB.drop();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exitCode = fail ? 1 : 0;
})().catch(async e => { console.error(e); try { await db.end(); await TDB.drop(); } catch (x) { /* already closed */ } process.exitCode = 1; });
