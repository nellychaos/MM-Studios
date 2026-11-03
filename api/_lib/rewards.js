// MM Studios rewards (REWARDS.md): experience points, kit bags, thread, items and equipment upgrades, kept on the server against
// the anonymous player id (migration 006_rewards.sql, tables mms_xp, mms_wallet, mms_bags, mms_items). The server is the authority:
// it sets every amount of points, rolls every kit bag with its own random numbers, and checks a ranked record's equipment.
// The tables, pool, odds, roll and prices are core/mm-studios-rewards.js, the same file the games use.
const crypto = require('crypto');
const RW = require('../../core/mm-studios-rewards.js');

module.exports = function rewards({ db, Core, Games, auth, HttpError, bad, today }) {
  const rand = () => crypto.randomInt(0, 0xffffffff) / 0xffffffff;
  // the ranked Daily uses the upgrades once this is live; MMS_RANKED_EQUIP=0 turns it off (records then play the base item)
  const rankedEquip = () => process.env.MMS_RANKED_EQUIP !== '0';
  const COUNTED = `('submitted','verified','abandoned')`;
  const DAYS = 400, BACKFILL = 13; // streak and weekly bags read 400 days; Daily points are given for the last two weeks at most

  // ---- the grants the server works out from its own records: the Daily, the streak and the challenges ----
  async function serverGrants(p, have) {
    const t = today(), add = [];
    const rows = await db.query(`select game, to_char(day, 'YYYY-MM-DD') as day, rank_key, division, record->>'helper' as helper from attempts
      where player_id = $1 and status in ${COUNTED} and day > $2::date - ${DAYS} order by day`, [p.id, t]);
    const from = Core.addDays(t, -BACKFILL);
    for (const r of rows) {
      const id = `daily:${r.game}:${r.day}`; if (have.has(id) || r.day < from) continue;
      const s = await db.one(`select count(*) filter (where rank_key < $4)::int as below, count(*)::int as total from attempts
        where game = $1 and day = $2 and division = $3 and status in ${COUNTED}`, [r.game, r.day, r.division, r.rank_key]);
      const pct = s.total > 1 ? Math.round(100 * s.below / (s.total - 1)) : 100;
      add.push([id, 'daily', RW.dailyXp(pct, r.helper)]);
    }
    const days = [...new Set(rows.map(r => r.day))].sort();
    for (const d of days) { const id = 'streak:' + d; if (have.has(id) || d < from) continue; add.push([id, 'streak', RW.streakXp(Core.streakFromDays(days.filter(x => x <= d), d))]); }
    // a challenge this player sent that someone answered (a ranked go that day, or a practice reply)
    for (const r of await db.query(`select c.code from challenges c where c.player_id = $1 and exists (select 1 from challenge_players cp
        left join attempts a on a.player_id = cp.player_id and a.game = c.game and a.day = c.day
        where cp.code = c.code and cp.player_id <> c.player_id and (a.status in ${COUNTED} or cp.status is not null))`, [p.id])) {
      const id = 'chsent:' + r.code; if (!have.has(id)) add.push([id, 'challenge', RW.XP.challengeSent]); }
    // a challenge this player beat: their ranked go that day, else their practice reply that the replay verified
    for (const r of await db.query(`select c.code from challenge_players cp join challenges c on c.code = cp.code join attempts t on t.id = c.attempt_id
        left join attempts a on a.player_id = cp.player_id and a.game = c.game and a.day = c.day and a.status in ${COUNTED}
        where cp.player_id = $1 and c.player_id <> $1 and ((a.id is not null and a.rank_key > t.rank_key) or (a.id is null and cp.status = 'verified' and cp.rank_key > t.rank_key))`, [p.id])) {
      const id = 'chbeat:' + r.code; if (!have.has(id)) add.push([id, 'challenge', RW.XP.challengeBeat]); }
    return { add, days };
  }
  async function insertGrants(p, add) {
    for (const [id, src, xp] of add) await db.query('insert into mms_xp (player_id, id, src, xp) values ($1, $2, $3, $4) on conflict do nothing', [p.id, id, src, xp]);
  }
  const addThread = (p, n) => db.query(`insert into mms_wallet (player_id, thread, earned) values ($1, $2, $2)
    on conflict (player_id) do update set thread = mms_wallet.thread + $2, earned = mms_wallet.earned + $2, updated_at = now()`, [p.id, n]);

  // every bag earned and not yet listed: each level from 2 (a level-up also gives thread), each week with Dailies on 5 days, each streak milestone
  async function bags(p, days) {
    const xp = (await db.one('select coalesce(sum(xp), 0)::int as xp from mms_xp where player_id = $1', [p.id])).xp;
    for (const b of RW.earnedBags({ xp, days })) {
      const got = await db.one('insert into mms_bags (player_id, id, kind) values ($1, $2, $3) on conflict do nothing returning id', [p.id, b.id, b.kind]);
      if (got && b.kind === 'lvl') await addThread(p, RW.LEVEL_THREAD);
    }
    return xp;
  }
  async function sync(p) {
    const have = new Set((await db.query('select id from mms_xp where player_id = $1', [p.id])).map(r => r.id));
    const { add, days } = await serverGrants(p, have);
    await insertGrants(p, add);
    await bags(p, days);
  }
  async function owned(p) {
    const out = {}; for (const r of await db.query('select item, via, up, got_at from mms_items where player_id = $1', [p.id])) out[r.item] = { via: r.via, up: RW.cleanUp(r.item, r.up), at: r.got_at };
    return out;
  }
  async function state(p) {
    const xp = (await db.one('select coalesce(sum(xp), 0)::int as xp from mms_xp where player_id = $1', [p.id])).xp;
    const w = await db.one('select thread from mms_wallet where player_id = $1', [p.id]);
    const bl = {}; for (const b of await db.query(`select id, kind, earned_at, opened_at, items from mms_bags where player_id = $1 and (opened_at is null or opened_at > now() - interval '30 days')
      order by earned_at desc limit 60`, [p.id])) bl[b.id] = { kind: b.kind, at: b.earned_at, opened: b.opened_at, items: b.items };
    const recent = await db.query('select id, src, xp, at from mms_xp where player_id = $1 order by at desc, id limit 12', [p.id]);
    return Object.assign({ xp, thread: w ? w.thread : 0, items: await owned(p), bags: bl, rankedEquip: rankedEquip(), recent, odds: RW.ODDS }, RW.level(xp));
  }

  // ---- a claim from a device: what only the game sees (practice, goals, events, tour stars, achievements). The server checks the
  // shape, the day and the caps, and sets the points itself ----
  const GAME = id => !!Games.GAMES[id];
  async function countToday(p, src) { return (await db.one(`select count(*)::int as n from mms_xp where player_id = $1 and src = $2 and at > now() - interval '1 day'`, [p.id, src])).n; }
  async function judge(p, g, n0) {
    const used = async src => { if (n0[src] == null) n0[src] = await countToday(p, src); return n0[src]; }; // today's count so far, with this claim's
    const id = typeof g === 'string' ? g : g && g.id; if (typeof id !== 'string' || id.length > 120) return null;
    const t = today(), days = [t, Core.prevKey(t)], weeks = [Core.weekStart(t), Core.weekStart(Core.addDays(Core.weekStart(t), -1))], f = id.split(':'), n = +f[f.length - 1];
    const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
    switch (f[0]) {
      case 'practice': return f.length === 4 && GAME(f[1]) && days.includes(f[2]) && int(n, 1, RW.XP.practicePerDay) ? ['practice', RW.XP.practice] : null;
      case 'goal': return f.length === 3 && days.includes(f[1]) && int(n, 1, RW.XP.goalsPerDay) ? ['goal', RW.XP.goal] : null;
      case 'event': return f.length === 4 && GAME(f[1]) && Games.GAMES[f[1]].events && weeks.includes(f[2]) && int(n, 1, RW.XP.eventsPerWeek) ? ['event', RW.XP.event] : null;
      case 'eventwin': return f.length === 3 && GAME(f[1]) && Games.GAMES[f[1]].events && weeks.includes(f[2]) ? ['event', RW.XP.eventWin] : null;
      case 'star': return f.length === 5 && GAME(f[1]) && /^[a-z0-9_-]{1,24}$/.test(f[2]) && int(+f[3], 1, 99) && int(n, 1, 3) && (await used('star')) < RW.XP.starsPerDay ? ['star', RW.XP.star] : null;
      case 'ach': { const tier = g && int(g.tier, 1, 2) ? g.tier : 1; return f.length === 3 && GAME(f[1]) && /^[a-z0-9_-]{1,32}$/i.test(f[2]) && (await used('ach')) < RW.XP.achPerDay ? ['ach', RW.XP.ach[tier]] : null; }
      default: return null; // the Daily, the streak and challenges: the server's own records decide (serverGrants)
    }
  }
  async function claim(p, body) {
    const list = Array.isArray(body.grants) ? body.grants.slice(0, 100) : [], have = new Set((await db.query('select id from mms_xp where player_id = $1', [p.id])).map(r => r.id)), add = [];
    const n0 = {};
    for (const g of list) { const id = typeof g === 'string' ? g : g && g.id; if (!id || have.has(id)) continue; const j = await judge(p, g, n0); if (j) { add.push([id, j[0], j[1]]); have.add(id); if (n0[j[0]] != null) n0[j[0]]++; } }
    await insertGrants(p, add);
    await sync(p);
    return state(p);
  }

  // ---- kit bags, thread and upgrades ----
  async function openBag(p, id) {
    const b = await db.one('update mms_bags set opened_at = now() where player_id = $1 and id = $2 and opened_at is null returning *', [p.id, id]);
    if (!b) { const old = await db.one('select * from mms_bags where player_id = $1 and id = $2', [p.id, id]); if (!old) throw new HttpError(404, 'unknown_bag', 'No such kit bag'); return { items: old.items || [], state: await state(p) }; }
    const got = RW.roll(rand, Object.keys(await owned(p))), out = [];
    for (const x of got) {
      if (!x.dup) { const ins = await db.one(`insert into mms_items (player_id, item, via) values ($1, $2, 'bag') on conflict do nothing returning item`, [p.id, x.id]); if (ins) { out.push(x); continue; } }
      const th = RW.DUP_THREAD[x.rarity]; await addThread(p, th); out.push({ dup: true, rarity: x.rarity, thread: th, was: x.id || null });
    }
    await db.query('update mms_bags set items = $3 where player_id = $1 and id = $2', [p.id, id, JSON.stringify(out)]);
    return { items: out, state: await state(p) };
  }
  // spend thread, or nothing: one statement, so two taps at once can never take the wallet below zero
  const spend = async (p, n) => !!(await db.one('update mms_wallet set thread = thread - $2, spent = spent + $2, updated_at = now() where player_id = $1 and thread >= $2 returning thread', [p.id, n]));
  async function buy(p, body) {
    const x = RW.item(body.item); if (!x || x.start) throw bad('unknown_item', 'That item is not in the locker');
    if (await db.one('select 1 from mms_items where player_id = $1 and item = $2', [p.id, x.id])) return state(p);
    if (!(await spend(p, RW.PRICE[x.rarity]))) throw new HttpError(409, 'not_enough_thread', 'Not enough thread yet');
    const ins = await db.one(`insert into mms_items (player_id, item, via) values ($1, $2, 'thread') on conflict do nothing returning item`, [p.id, x.id]);
    if (!ins) await addThread(p, RW.PRICE[x.rarity]); // bought at the same moment twice: the second one is paid back
    return state(p);
  }
  async function upgrade(p, body) {
    const x = RW.item(body.item), stat = String(body.stat || ''); if (!x || x.cat !== 'equipment' || !(RW.STATS[x.slot] || {})[stat]) throw bad('unknown_upgrade', 'That item has no such upgrade');
    const row = await db.one('select up from mms_items where player_id = $1 and item = $2', [p.id, x.id]);
    if (!row && !x.start) throw new HttpError(409, 'not_owned', 'You do not have that item yet');
    const n = (RW.cleanUp(x.id, row && row.up)[stat]) || 0, cost = RW.upCost(n);
    if (cost == null) throw new HttpError(409, 'at_max', 'That stat is at its best');
    if (!(await spend(p, cost))) throw new HttpError(409, 'not_enough_thread', 'Not enough thread yet');
    // the step goes in only from the level it was read at, so two taps at once make one step (the other is paid back)
    const done = await db.one(`insert into mms_items (player_id, item, via, up) values ($1, $2, 'start', jsonb_build_object($3::text, 1))
      on conflict (player_id, item) do update set up = mms_items.up || jsonb_build_object($3::text, $4::int + 1)
      where coalesce((mms_items.up->>$3)::int, 0) = $4 returning item`, [p.id, x.id, stat, n]);
    if (!done) await addThread(p, cost);
    return state(p);
  }

  // ---- the ranked check (app.js submit): the record's equipment must be the player's own, at upgrade levels they own ----
  async function checkRecord(p, game, rec) {
    if (!rec || rec.equip == null) return [];
    try { return RW.checkEquip(game, rec.equip, await owned(p)); } catch (e) { console.error('rewards check', e); return []; }
  }

  const routes = [
    ['GET', /^rewards$/, async (q) => { const p = await auth(q.req, true); await sync(p); return state(p); }],
    ['POST', /^rewards\/claim$/, async (q) => claim(await auth(q.req, true), q.body)],
    ['POST', /^rewards\/bags\/([A-Za-z0-9:%-]{3,80})\/open$/, async (q, m) => { let id = ''; try { id = decodeURIComponent(m[1]); } catch (e) { throw bad('bad_bag'); } // the client encodes the colons
      if (!/^[a-z0-9:-]{3,40}$/.test(id)) throw bad('bad_bag'); return openBag(await auth(q.req, true), id); }],
    ['POST', /^rewards\/buy$/, async (q) => buy(await auth(q.req, true), q.body)],
    ['POST', /^rewards\/upgrade$/, async (q) => upgrade(await auth(q.req, true), q.body)],
    ['GET', /^rewards\/pool$/, async () => ({ pool: RW.POOL, odds: RW.ODDS, prices: RW.PRICE, dupThread: RW.DUP_THREAD, steps: RW.STEP_COST, stats: RW.STATS })],
  ];
  return { routes, checkRecord, sync, state, judge, rankedEquip };
};
