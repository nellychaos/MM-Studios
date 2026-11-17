// MM Studios API v1: players, daily attempts, boards, the week, clubs and friends.
// One handler for every route. Vercel calls it through api/v1.js; dev.js calls it locally.
const crypto = require('crypto');
const db = require('./db.js');
const Core = require('../../core/mm-studios-core.js');
const Games = require('../../core/games.js');
const words = require('./words.js');
const RWC = require('../../core/mm-studios-rewards.js');
// replay checks: a game listed here has its ranked dailies re-run from the input log (PLATFORM.md section 4)
const REPLAY = { smash: require('./replay/smash.js'), sixes: require('./replay/sixes.js'), swing: require('./replay/swing.js') };

const ABANDON_MIN = 30, GRACE_MIN = 15, MAX_INPUT_BYTES = 512 * 1024, MAX_CLUBS = 10, MAX_MEMBERS = 200, BOARD_TOP = 100;
// the week and the month (Nelson 2026-11-03, docs/systems-design.md 5a): a week counts each player's best 5 Dailies of 7 in each game, and a
// month counts the best 3 weeks whose Monday falls in it. Casual players can miss days and still finish high
const WEEK_BEST = 5, MONTH_BEST = 3;
// open clubs (CLUBS.md): the top ten on a club board, and the joins one player may make in 24 hours
const CLUB_TOP = 10, CLUB_JOINS_PER_DAY = 6;
const CODE_ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

// ---- small helpers ----
class HttpError extends Error { constructor(status, code, message) { super(message || code); this.status = status; this.code = code; } }
const bad = (code, message) => new HttpError(400, code, message);
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const code = n => { const b = crypto.randomBytes(n); let s = ''; for (let i = 0; i < n; i++) s += CODE_ABC[b[i] % CODE_ABC.length]; return s; };
const today = () => Core.dateKey();
const gameOf = id => { if (!Games.GAMES[id]) throw new HttpError(404, 'unknown_game', 'No game called ' + id); return Games.GAMES[id]; };
const name = r => r.handle || 'Guest ' + String(r.friend_code || '').slice(0, 4);

async function auth(req, required) {
  const h = req.headers.authorization || '', m = /^Bearer ([0-9a-f-]{36})\.([A-Za-z0-9_-]{20,})$/.exec(h);
  if (!m) { if (required) throw new HttpError(401, 'no_token', 'Sign-in token missing'); return null; }
  const p = await db.one('update players set seen_at = now() where id = $1 and token_hash = $2 returning *', [m[1], sha(m[2])]);
  if (!p && required) throw new HttpError(401, 'bad_token', 'This device is not known. Start again.');
  if (p && p.flags.includes('banned')) throw new HttpError(403, 'banned', 'This player is blocked');
  return p;
}
const meOut = p => ({ id: p.id, handle: p.handle, friendCode: p.friend_code, createdAt: p.created_at });
// attempts left open past the limit close as they stood (decided 2026-10-21)
const closeStale = () => db.query(`update attempts set status = 'abandoned', submitted_at = now(),
    record = coalesce(record, '{}'::jsonb) || jsonb_build_object('abandoned', true, 'key', to_char(day, 'YYYY-MM-DD')),
    summary = case when summary = '' then 'Left before the start' else summary end
  where status = 'started' and started_at < now() - interval '${ABANDON_MIN} minutes'`);
// which day a request may play: today, or yesterday in the first minutes after 00:00 UTC (a daily that started just before midnight)
function playableDay(key) {
  const t = today(); if (!key || key === t) return t;
  if (key === Core.prevKey(t) && new Date().getUTCHours() === 0 && new Date().getUTCMinutes() < GRACE_MIN) return key;
  throw new HttpError(409, 'wrong_day', `Today's daily is ${t}`);
}
const scored = (g, rec) => ({ rank_key: Math.max(0, Math.round(g.rankKey(rec))), summary: g.summary(rec).slice(0, 80), division: Games.divisionOf(g.id, rec) || '' });

// ---- players ----
async function newPlayer() {
  const secret = crypto.randomBytes(24).toString('base64url');
  for (let i = 0; i < 5; i++) {
    try { const p = await db.one('insert into players (friend_code, token_hash) values ($1, $2) returning *', [code(8), sha(secret)]); return Object.assign(meOut(p), { token: p.id + '.' + secret }); }
    catch (e) { if (e.code !== '23505') throw e; }
  }
  throw new HttpError(500, 'busy', 'Try again');
}
function checkHandle(h) {
  if (typeof h !== 'string' || !/^[A-Za-z0-9_]{3,16}$/.test(h)) throw bad('bad_handle', 'Use 3-16 letters, numbers or _');
  const why = words.handleProblem(h); if (why) throw bad('bad_handle', why);
  return h;
}
async function recoveryCode(p) {
  const c = code(12); await db.query('update players set recovery_hash = $2 where id = $1', [p.id, sha(c)]);
  return { code: c.match(/.{4}/g).join('-') };
}
async function recover(body) {
  const c = String(body.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.length !== 12) throw bad('bad_code', 'A recovery code has 12 letters and numbers');
  const secret = crypto.randomBytes(24).toString('base64url');
  const p = await db.one('update players set token_hash = $2, seen_at = now() where recovery_hash = $1 returning *', [sha(c), sha(secret)]);
  if (!p) throw new HttpError(404, 'unknown_code', 'That code does not match a player');
  return Object.assign(meOut(p), { token: p.id + '.' + secret });
}

// ---- daily attempts ----
const attemptOut = a => a && ({ id: a.id, status: a.status, record: a.record, summary: a.summary, division: a.division, offline: a.offline });
async function dailyInfo(p, game, key) {
  const g = gameOf(game), day = key || today(), pick = Core.daily(g.id).pick(day);
  await closeStale();
  const a = p ? await db.one('select * from attempts where game = $1 and day = $2 and player_id = $3', [g.id, day, p.id]) : null;
  return { game: g.id, key: day, no: pick.no, seed: pick.seed, today: today(), attempt: attemptOut(a) };
}
async function start(p, game, body) {
  const g = gameOf(game), day = playableDay(body.key);
  await closeStale();
  const a = await db.one(`insert into attempts (game, day, player_id, status) values ($1, $2, $3, 'started')
    on conflict (game, day, player_id) do nothing returning *`, [g.id, day, p.id]);
  if (a) return { ranked: true, attemptId: a.id, key: day };
  const old = await db.one('select * from attempts where game = $1 and day = $2 and player_id = $3', [g.id, day, p.id]);
  return { ranked: false, key: day, reason: old.status === 'started' ? 'already_started' : 'already_played', attempt: attemptOut(old) };
}
async function progress(p, game, body) {
  const g = gameOf(game), rec = body.record;
  if (!rec || typeof rec !== 'object') throw bad('no_record');
  const now = Object.assign({}, rec, { abandoned: true }), why = g.check(now); // how it stands if the player leaves now
  if (why.length) return { ok: false, problems: why }; // a progress record that does not add up is ignored
  const s = scored(g, now);
  await db.query(`update attempts set record = $3, rank_key = $4, summary = $5, division = $6, updated_at = now() where id = $1 and player_id = $2 and status = 'started'`,
    [body.attemptId, p.id, rec, s.rank_key, s.summary, s.division]);
  return { ok: true };
}
// the player left the ranked go: it ends now and counts as it stood (the 30-minute close is the backstop)
async function leave(p, game, body) {
  const g = gameOf(game), day = playableDay(body.key);
  const a = await db.one(`update attempts set status = 'abandoned', submitted_at = now(), updated_at = now(),
      record = coalesce(record, '{}'::jsonb) || jsonb_build_object('abandoned', true, 'key', to_char(day, 'YYYY-MM-DD')),
      summary = case when summary = '' then 'Left before the start' else summary end
    where game = $1 and day = $2 and player_id = $3 and status = 'started' returning *`, [g.id, day, p.id]);
  if (a) return Object.assign({ status: 'abandoned' }, await standing(a));
  const old = await db.one('select * from attempts where game = $1 and day = $2 and player_id = $3', [g.id, day, p.id]);
  return old ? Object.assign({ status: old.status, reason: 'not_live' }, await standing(old)) : { status: 'none' };
}
async function submit(p, game, body) {
  const g = gameOf(game), rec = body.record;
  if (!rec || typeof rec !== 'object' || !rec.key) throw bad('no_record', 'The result is missing');
  const inputs = body.inputs == null ? null : body.inputs;
  if (inputs && JSON.stringify(inputs).length > MAX_INPUT_BYTES) throw bad('inputs_too_large');
  await closeStale();
  let a = body.attemptId ? await db.one('select * from attempts where id = $1 and player_id = $2', [body.attemptId, p.id]) : null;
  if (body.attemptId && !a) throw new HttpError(404, 'unknown_attempt');
  if (!a) { // played offline: it counts only when this player has no attempt for that day yet
    const day = rec.key; if (day !== today() && day !== Core.prevKey(today())) throw new HttpError(409, 'too_late', 'Offline results count for one day');
    a = await db.one(`insert into attempts (game, day, player_id, status, offline, started_at) values ($1, $2, $3, 'started', true, now())
      on conflict (game, day, player_id) do nothing returning *`, [g.id, day, p.id]);
    if (!a) return { status: 'practice', reason: 'already_played' };
  }
  if (a.status !== 'started') return { status: a.status, reason: 'already_submitted', ...(await standing(a)) };
  if (a.day !== rec.key) throw bad('wrong_day', 'The result is for a different day');
  const why = g.check(rec).concat(await REWARDS.checkRecord(p, g.id, rec)), secs = (Date.now() - new Date(a.started_at).getTime()) / 1000; // equipment: the player's own (rewards.js)
  if (!a.offline && secs < g.minSeconds(rec)) why.push(`finished in ${Math.round(secs)} s`);
  // the replay: verified when it matches, flagged when it disagrees; a log-less result stays unverified, and a crash in our
  // own replay code never counts against the player
  let rp = null;
  if (REPLAY[g.id] && Array.isArray(inputs) && inputs.length && !rec.abandoned) {
    try { rp = REPLAY[g.id].replay(rec, inputs); } catch (e) { console.error('replay', e); rp = { matched: false, error: true, problems: ['the replay could not run'] }; }
  }
  const replayBad = rp && !rp.matched && !rp.error;
  const s = scored(g, rec), status = why.length || replayBad ? 'flagged' : rp && rp.matched ? 'verified' : 'submitted';
  const done = await db.one(`update attempts set status = $3, record = $4, rank_key = $5, summary = $6, division = $7, checks = $8, inputs = $9,
    client_ver = $10, submitted_at = now(), updated_at = now() where id = $1 and player_id = $2 returning *`,
    [a.id, p.id, status, rec, s.rank_key, s.summary, s.division, JSON.stringify({ problems: why.concat(replayBad ? rp.problems : []), seconds: Math.round(secs),
      replay: rp && { matched: rp.matched, error: !!rp.error, points: rp.points, simSeconds: rp.simSeconds, cpuMs: rp.cpuMs, pace: rp.pace, problems: rp.problems } }), inputs == null ? null : JSON.stringify(inputs), String(body.clientVersion || '').slice(0, 40)]);
  return Object.assign({ status }, await standing(done));
}
// rank, total and percentile of one attempt among today's results in its division ("you beat N% of today's players")
async function standing(a) {
  const r = await db.one(`select count(*) filter (where rank_key > $4)::int as above, count(*) filter (where rank_key < $4)::int as below, count(*)::int as total
    from attempts where game = $1 and day = $2 and division = $3 and status in ('submitted','verified','abandoned')`, [a.game, a.day, a.division, a.rank_key]);
  const counted = a.status !== 'flagged';
  return { rank: r.above + 1, total: r.total, percentile: r.total > 1 ? Math.round(100 * r.below / (r.total - 1)) : 100, division: a.division, counted,
    clubs: a.status === 'verified' ? await clubStanding(a) : [] };
}
// the rank of a verified attempt on each of its player's open club boards (verified results only, the same division)
async function clubStanding(a) {
  const rows = await db.query(`select p.slug, (count(*) filter (where x.rank_key > $4) + 1)::int as rank, count(*)::int as total
    from club_picks p join club_picks q on q.slug = p.slug
    join attempts x on x.player_id = q.player_id and x.game = $1 and x.day = $2 and x.division = $3 and x.status = 'verified'
    where p.player_id = $5 group by p.slug`, [a.game, a.day, a.division, a.rank_key, a.player_id]);
  return rows.filter(r => Core.clubs.get(r.slug)).map(r => ({ slug: r.slug, name: Core.clubs.get(r.slug).name, rank: r.rank, total: r.total }));
}

// ---- boards ----
async function scopeFilter(p, o, params) {
  if (o.scope === 'friends') { if (!p) throw new HttpError(401, 'no_token'); params.push(p.id); return ` and a.player_id in (select friend_id from friends where player_id = $${params.length} union select $${params.length}::uuid)`; }
  if (o.scope === 'club') {
    const c = await db.one('select * from clubs where code = $1', [String(o.club || '').toUpperCase()]);
    if (!c) throw new HttpError(404, 'unknown_club', 'No club with that code');
    params.push(c.id); return ` and a.player_id in (select player_id from club_members where club_id = $${params.length})`;
  }
  if (o.scope === 'open') { params.push(openClub(o.club).slug); return ` and a.player_id in (select player_id from club_picks where slug = $${params.length})`; }
  if (o.scope === 'league') return SOCIAL.leagueFilter(p, o, params); // a friend league: members only (social.js)
  if (o.scope === 'rivals') return SOCIAL.rivalFilter(p, params); // the rival league: you and your rivals (social.js)
  return '';
}
async function board(p, game, o) {
  const g = gameOf(game), day = o.day || today(); await closeStale();
  let division = o.division || '';
  if (g.divisions && !division) { const mine = p && await db.one('select division from attempts where game = $1 and day = $2 and player_id = $3', [g.id, day, p.id]); division = (mine && mine.division) || g.divisions[0].id; }
  const params = [g.id, day, division], filter = await scopeFilter(p, o, params), open = o.scope === 'open', top = open ? CLUB_TOP : BOARD_TOP;
  // an open club board counts verified results only: the replay check matched (CLUBS.md)
  const counts = open ? `('verified')` : `('submitted','verified','abandoned')`;
  // division 'all' is the Everyone chip (docs/systems-design.md 1.2): one list across the levels; each row carries its level for the badge
  const rows = await db.query(`select a.player_id, a.rank_key, a.summary, a.status, a.offline, a.record->>'helper' as helper, a.record->'equip' as equip, pl.handle, pl.friend_code,
      rank() over (order by a.rank_key desc)::int as rank, (rank() over (order by a.rank_key asc) - 1)::int as below, count(*) over ()::int as total
    from attempts a join players pl on pl.id = a.player_id
    where a.game = $1 and a.day = $2 and ($3::text = 'all' or a.division = $3::text) and a.status in ${counts}${filter}
    order by a.rank_key desc, a.submitted_at asc`, params);
  const out = r => ({ rank: r.rank, name: name(r), summary: r.summary, verified: r.status === 'verified', me: !!p && r.player_id === p.id, percentile: r.total > 1 ? Math.round(100 * r.below / (r.total - 1)) : 100,
    ...(Games.levelOf(r.helper) ? { level: Games.levelName(r.helper) } : {}), kit: RWC.equipLabel(r.equip) || undefined }); // the equipment and its upgrade steps, so a score's context is visible (systems-design 5b)
  const meIdx = p ? rows.findIndex(r => r.player_id === p.id) : -1;
  const near = meIdx >= top ? rows.slice(Math.max(top, meIdx - 3), meIdx + 4).map(out) : [];
  const members = open ? (await db.one('select count(*)::int as n from club_picks where slug = $1', [openClub(o.club).slug])).n : undefined;
  return { game: g.id, day, no: Core.daily(g.id).pick(day).no, scope: o.scope || 'today', club: o.club || null, division: division || null,
    divisions: g.divisions ? g.divisions.map(d => ({ id: d.id, label: d.label })) : null, chips: g.divisions ? Games.BOARD_CHIPS : null, total: rows.length, rows: rows.slice(0, top).map(out), near, me: meIdx >= 0 ? out(rows[meIdx]) : null,
    ...(open ? { name: openClub(o.club).name, members } : {}) };
}
// today in each of the player's open clubs, for the "Your clubs" rows under the global board: the top three, your row, the counts
async function clubBoards(p, game) {
  const out = [];
  for (const slug of await mySlugs(p)) { const b = await board(p, game, { scope: 'open', club: slug, division: undefined });
    out.push({ slug, name: b.name, members: b.members, total: b.total, division: b.division, me: b.me, rows: b.rows.slice(0, 3) }); }
  return { game: gameOf(game).id, clubs: out };
}
// each ranked daily earns the percentile it beat that day (0-100) in its board; the SQL for those days between $1 and $2
const DAY_PCT = gf => `select a.player_id, a.game, a.day, case when count(*) over w = 1 then 100 else round(100.0 * (rank() over (w order by a.rank_key asc) - 1) / (count(*) over w - 1)) end as pct
      from attempts a where a.day between $1 and $2 and a.status in ('submitted','verified','abandoned')${gf}
      window w as (partition by a.game, a.day, a.division)`;
// the week: in each game a player's best WEEK_BEST days count, so a week is worth up to 500 per game
async function week(p, o) {
  const ws = Core.weekStart(o.week || today()), we = Core.addDays(ws, 6), game = o.game && o.game !== 'all' ? gameOf(o.game).id : null;
  await closeStale();
  const params = [ws, we]; let gf = ''; if (game) { params.push(game); gf = ` and a.game = $${params.length}`; }
  const filter = await scopeFilter(p, o, params);
  const rows = await db.query(`with d as (${DAY_PCT(gf)}),
      b as (select d.*, row_number() over (partition by d.player_id, d.game order by d.pct desc, d.day) as rn from d)
    select b.player_id, pl.handle, pl.friend_code, (sum(b.pct) filter (where b.rn <= ${WEEK_BEST}))::int as points, count(*)::int as days
    from b join players pl on pl.id = b.player_id where true${filter.replace(/a\.player_id/g, 'b.player_id')}
    group by b.player_id, pl.handle, pl.friend_code order by points desc, days desc`, params);
  const out = (r, i) => ({ rank: i + 1, name: name(r), points: r.points, days: r.days, me: !!p && r.player_id === p.id });
  const meIdx = p ? rows.findIndex(r => r.player_id === p.id) : -1;
  return { week: ws, to: we, game: game || 'all', best: WEEK_BEST, max: (game ? 1 : Games.list().length) * WEEK_BEST * 100, total: rows.length, rows: rows.slice(0, BOARD_TOP).map(out), me: meIdx >= 0 ? out(rows[meIdx], meIdx) : null };
}
// the month: the weeks whose Monday falls in it (4 or 5); in each game a player's best MONTH_BEST weeks count, so up to 1,500 per game
function monthWeeks(m) {
  let mon = Core.weekStart(m + '-01'); if (mon < m + '-01') mon = Core.addDays(mon, 7);
  const weeks = []; for (let d = mon; d.slice(0, 7) === m; d = Core.addDays(d, 7)) weeks.push(d);
  return weeks;
}
async function month(p, o) {
  const m = /^\d{4}-\d{2}$/.test(String(o.month || '')) ? o.month : today().slice(0, 7), weeks = monthWeeks(m), from = weeks[0], to = Core.addDays(weeks[weeks.length - 1], 6);
  const game = o.game && o.game !== 'all' ? gameOf(o.game).id : null;
  await closeStale();
  const params = [from, to]; let gf = ''; if (game) { params.push(game); gf = ` and a.game = $${params.length}`; }
  const filter = await scopeFilter(p, o, params);
  const rows = await db.query(`with d as (${DAY_PCT(gf)}),
      b as (select d.*, date_trunc('week', d.day)::date as wk, row_number() over (partition by d.player_id, d.game, date_trunc('week', d.day) order by d.pct desc, d.day) as rn from d),
      w as (select b.player_id, b.game, b.wk, (sum(b.pct) filter (where b.rn <= ${WEEK_BEST})) as pts from b group by b.player_id, b.game, b.wk),
      mw as (select w.*, row_number() over (partition by w.player_id, w.game order by w.pts desc, w.wk) as rk from w)
    select mw.player_id, pl.handle, pl.friend_code, (sum(mw.pts) filter (where mw.rk <= ${MONTH_BEST}))::int as points, count(distinct mw.wk)::int as weeks
    from mw join players pl on pl.id = mw.player_id where true${filter.replace(/a\.player_id/g, 'mw.player_id')}
    group by mw.player_id, pl.handle, pl.friend_code order by points desc, weeks desc`, params);
  const out = (r, i) => ({ rank: i + 1, name: name(r), points: r.points, weeks: r.weeks, me: !!p && r.player_id === p.id });
  const meIdx = p ? rows.findIndex(r => r.player_id === p.id) : -1;
  return { month: m, weeks, from, to, game: game || 'all', best: MONTH_BEST, max: (game ? 1 : Games.list().length) * MONTH_BEST * WEEK_BEST * 100,
    total: rows.length, rows: rows.slice(0, BOARD_TOP).map(out), me: meIdx >= 0 ? out(rows[meIdx], meIdx) : null };
}

// ---- the player's overview: streaks, today per game ----
async function me(p) {
  await closeStale();
  const t = today(), rows = await db.query(`select game, to_char(day, 'YYYY-MM-DD') as day, status, summary from attempts where player_id = $1 and day > $2::date - 400 order by day desc`, [p.id, t]);
  const games = {}, all = [];
  for (const g of Games.list()) {
    const mine = rows.filter(r => r.game === g.id && r.status !== 'started'); mine.forEach(r => all.push(r.day));
    const now = rows.find(r => r.game === g.id && r.day === t);
    games[g.id] = { no: Core.daily(g.id).pick(t).no, streak: Core.streakFromDays(mine.map(r => r.day), t), played: mine.length, today: now ? { status: now.status, summary: now.summary } : null };
  }
  const clubs = await db.query('select c.code, c.name from club_members m join clubs c on c.id = m.club_id where m.player_id = $1 order by m.joined_at', [p.id]);
  const nf = await db.one('select count(*)::int as n from friends where player_id = $1', [p.id]);
  return Object.assign(meOut(p), { today: t, studioStreak: Core.streakFromDays(all, t), games, clubs, openClubs: await mySlugs(p), friends: nf.n });
}

// ---- clubs and friends ----
async function clubs(p) {
  return { clubs: await db.query(`select c.code, c.name, (c.owner_id = $1) as owner, (select count(*)::int from club_members x where x.club_id = c.id) as members
    from club_members m join clubs c on c.id = m.club_id where m.player_id = $1 order by m.joined_at`, [p.id]) };
}
async function createClub(p, body) {
  const nm = String(body.name || '').trim().replace(/\s+/g, ' ');
  if (nm.length < 3 || nm.length > 30) throw bad('bad_name', 'A club name has 3-30 characters');
  const why = words.textProblem(nm); if (why) throw bad('bad_name', why);
  const n = await db.one('select count(*)::int as n from club_members where player_id = $1', [p.id]); if (n.n >= MAX_CLUBS) throw bad('too_many_clubs', `You can be in ${MAX_CLUBS} clubs`);
  for (let i = 0; i < 5; i++) {
    try { const c = await db.one('insert into clubs (code, name, owner_id) values ($1, $2, $3) returning *', [code(6), nm, p.id]);
      await db.query('insert into club_members (club_id, player_id) values ($1, $2)', [c.id, p.id]); return { code: c.code, name: c.name, owner: true, members: 1 }; }
    catch (e) { if (e.code !== '23505') throw e; }
  }
  throw new HttpError(500, 'busy');
}
async function joinClub(p, cd) {
  const c = await db.one('select * from clubs where code = $1', [cd.toUpperCase()]); if (!c) throw new HttpError(404, 'unknown_club', 'No club with that code');
  const n = await db.one('select (select count(*)::int from club_members where player_id = $1) as mine, (select count(*)::int from club_members where club_id = $2) as members', [p.id, c.id]);
  if (n.mine >= MAX_CLUBS) throw bad('too_many_clubs', `You can be in ${MAX_CLUBS} clubs`);
  if (n.members >= MAX_MEMBERS) throw bad('club_full', 'This club is full');
  await db.query('insert into club_members (club_id, player_id) values ($1, $2) on conflict do nothing', [c.id, p.id]);
  return { code: c.code, name: c.name, owner: c.owner_id === p.id, members: n.members + 1 };
}
async function leaveClub(p, cd) {
  await db.query('delete from club_members where player_id = $1 and club_id = (select id from clubs where code = $2)', [p.id, cd.toUpperCase()]);
  await db.query('delete from clubs c where code = $1 and not exists (select 1 from club_members m where m.club_id = c.id)', [cd.toUpperCase()]);
  return { ok: true };
}
// ---- open clubs: communities on the approved list (Core.clubs.LIST), up to Core.clubs.MAX each, joins rate limited ----
function openClub(slug) {
  const c = Core.clubs.get(slug); if (!c) throw new HttpError(404, 'unknown_club', 'That club is not on the list'); return c;
}
// the player's open clubs in the order they joined; a slug taken off the list no longer counts
const mySlugs = async p => (p ? await db.query('select slug from club_picks where player_id = $1 order by joined_at, slug', [p.id]) : []).map(r => r.slug).filter(s => Core.clubs.get(s));
async function openClubList(p) {
  const n = {}; (await db.query('select slug, count(*)::int as n from club_picks group by slug')).forEach(r => { n[r.slug] = r.n; });
  return { max: Core.clubs.MAX, clubs: Core.clubs.LIST.map(c => ({ slug: c.slug, name: c.name, sport: c.sport, members: n[c.slug] || 0 })), mine: p ? await mySlugs(p) : null };
}
async function joinOpenClub(p, slug, body) {
  const c = openClub(slug), mine = await mySlugs(p), via = body.via === 'link' ? 'link' : 'picker';
  const done = async () => ({ slug: c.slug, name: c.name, members: (await db.one('select count(*)::int as n from club_picks where slug = $1', [c.slug])).n, mine: await mySlugs(p) });
  if (mine.includes(c.slug)) return done(); // already in: no change, and not a join for the limit
  if (mine.length >= Core.clubs.MAX) throw new HttpError(409, 'too_many_clubs', `You can be in ${Core.clubs.MAX} clubs. Leave one first.`);
  const n = await db.one(`select count(*)::int as n from club_joins where player_id = $1 and at > now() - interval '24 hours'`, [p.id]);
  if (n.n >= CLUB_JOINS_PER_DAY) throw new HttpError(429, 'slow_down', 'You changed clubs a lot today. Try again tomorrow.');
  // the count check is in the insert, so two joins at the same moment cannot take a player past the limit
  const added = await db.one(`insert into club_picks (player_id, slug, via) select $1, $2, $3
    where (select count(*) from club_picks where player_id = $1 and slug = any($4)) < $5 on conflict do nothing returning slug`, [p.id, c.slug, via, mine, Core.clubs.MAX]);
  if (!added) throw new HttpError(409, 'too_many_clubs', `You can be in ${Core.clubs.MAX} clubs. Leave one first.`);
  await db.query('insert into club_joins (player_id, slug) values ($1, $2)', [p.id, c.slug]);
  await db.query(`delete from club_joins where player_id = $1 and at < now() - interval '2 days'`, [p.id]);
  return done();
}
async function leaveOpenClub(p, slug) {
  await db.query('delete from club_picks where player_id = $1 and slug = $2', [p.id, String(slug).toLowerCase()]);
  return { ok: true, mine: await mySlugs(p) };
}

async function friendsList(p) {
  return { friendCode: p.friend_code, friends: (await db.query('select pl.handle, pl.friend_code from friends f join players pl on pl.id = f.friend_id where f.player_id = $1 order by f.created_at', [p.id])).map(r => ({ name: name(r), code: r.friend_code })) };
}
async function addFriend(p, body) {
  const f = await db.one('select * from players where friend_code = $1', [String(body.code || '').toUpperCase()]);
  if (!f) throw new HttpError(404, 'unknown_friend', 'No player with that code'); if (f.id === p.id) throw bad('self', 'That is your own code');
  await db.query('insert into friends (player_id, friend_id) values ($1, $2), ($2, $1) on conflict do nothing', [p.id, f.id]); // friends both ways
  return { name: name(f), code: f.friend_code };
}
async function removeFriend(p, cd) {
  await db.query('delete from friends where (player_id = $1 and friend_id = (select id from players where friend_code = $2)) or (friend_id = $1 and player_id = (select id from players where friend_code = $2))', [p.id, cd.toUpperCase()]);
  return { ok: true };
}

// health asks the database too (select 1, 2 s at most): a database outage is a 503, which core/mm-studios-infra.js's probe sees
const dbAnswers = () => { let t; return Promise.race([db.query('select 1'), new Promise((_, no) => { t = setTimeout(() => no(new HttpError(503, 'database_down', 'The database did not answer')), 2000); })]).finally(() => clearTimeout(t)); };

// ---- routing ----
const ROUTES = [
  ['GET', /^health$/, async () => { await dbAnswers(); return { ok: true, today: today(), version: Core.VERSION, games: Games.list().map(g => g.id) }; }],
  ['POST', /^players$/, () => newPlayer()],
  ['GET', /^players\/me$/, async (q) => meOut(await auth(q.req, true))],
  ['PATCH', /^players\/me$/, async (q) => { const p = await auth(q.req, true), h = checkHandle(q.body.handle);
    try { return meOut(await db.one('update players set handle = $2, handle_lc = $3 where id = $1 returning *', [p.id, h, h.toLowerCase()])); }
    catch (e) { if (e.code === '23505') throw new HttpError(409, 'handle_taken', 'That name is taken'); throw e; } }],
  ['POST', /^players\/me\/recovery$/, async (q) => recoveryCode(await auth(q.req, true))],
  ['DELETE', /^players\/me$/, async (q) => { const p = await auth(q.req, true); await db.query('delete from players where id = $1', [p.id]); return { ok: true }; }],
  ['POST', /^recover$/, (q) => recover(q.body)],
  ['GET', /^me$/, async (q) => me(await auth(q.req, true))],
  ['GET', /^daily\/([a-z]+)$/, async (q, m) => dailyInfo(await auth(q.req, false), m[1], q.query.key)],
  ['POST', /^daily\/([a-z]+)\/start$/, async (q, m) => start(await auth(q.req, true), m[1], q.body)],
  ['POST', /^daily\/([a-z]+)\/progress$/, async (q, m) => progress(await auth(q.req, true), m[1], q.body)],
  ['POST', /^daily\/([a-z]+)\/submit$/, async (q, m) => submit(await auth(q.req, true), m[1], q.body)],
  ['POST', /^daily\/([a-z]+)\/leave$/, async (q, m) => leave(await auth(q.req, true), m[1], q.body)],
  ['GET', /^boards\/([a-z]+)$/, async (q, m) => board(await auth(q.req, false), m[1], q.query)],
  ['GET', /^boards\/([a-z]+)\/clubs$/, async (q, m) => clubBoards(await auth(q.req, true), m[1])],
  ['GET', /^week$/, async (q) => week(await auth(q.req, false), q.query)],
  ['GET', /^month$/, async (q) => month(await auth(q.req, false), q.query)],
  ['GET', /^clubs$/, async (q) => clubs(await auth(q.req, true))],
  ['POST', /^clubs$/, async (q) => createClub(await auth(q.req, true), q.body)],
  ['POST', /^clubs\/([A-Za-z0-9]{6})\/join$/, async (q, m) => joinClub(await auth(q.req, true), m[1])],
  ['DELETE', /^clubs\/([A-Za-z0-9]{6})\/members\/me$/, async (q, m) => leaveClub(await auth(q.req, true), m[1])],
  ['GET', /^open-clubs$/, async (q) => openClubList(await auth(q.req, false))],
  ['POST', /^open-clubs\/([A-Za-z0-9_-]{1,40})$/, async (q, m) => joinOpenClub(await auth(q.req, true), m[1], q.body)],
  ['DELETE', /^open-clubs\/([A-Za-z0-9_-]{1,40})$/, async (q, m) => leaveOpenClub(await auth(q.req, true), m[1])],
  ['GET', /^friends$/, async (q) => friendsList(await auth(q.req, true))],
  ['POST', /^friends$/, async (q) => addFriend(await auth(q.req, true), q.body)],
  ['DELETE', /^friends\/([A-Za-z0-9]{8})$/, async (q, m) => removeFriend(await auth(q.req, true), m[1])],
];

// experience points, kit bags, thread and equipment upgrades (REWARDS.md, rewards.js)
const REWARDS = require('./rewards.js')({ db, Core, Games, auth, HttpError, bad, today });
ROUTES.push(...REWARDS.routes);

// challenge links, friend leagues and the share card (SOCIAL.md, social.js)
const SOCIAL = require('./social.js')({ db, Core, Games, words, auth, HttpError, bad, code, gameOf, name, today, scored, standing, week, REPLAY });
ROUTES.push(...SOCIAL.routes);

// the field at the same point: today's golfers after the same hole, for the card between holes (field.js)
ROUTES.push(...require('./field.js')({ db, Games, auth, HttpError, bad, today, name }).routes);
// the ghost of a chosen golfer: a finished round's input log, for the ghost flights and the matchplay in Scout Swing (ghost.js)
ROUTES.push(...require('./ghost.js')({ db, Games, auth, HttpError, bad, today, name, rivalIds: SOCIAL.rivalIds }).routes);

function cors(req, res) {
  const origin = req.headers.origin, allow = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (origin && allow.includes(origin)) {
    res.setHeader('access-control-allow-origin', origin); res.setHeader('vary', 'origin');
    res.setHeader('access-control-allow-headers', 'content-type, authorization'); res.setHeader('access-control-allow-methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  }
}
async function readBody(req) {
  if (req.body !== undefined && req.body !== null && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
  let raw = typeof req.body === 'string' || Buffer.isBuffer(req.body) ? String(req.body) : '';
  if (!raw && req.readable !== false && typeof req.on === 'function' && req.body === undefined) raw = await new Promise((ok, no) => { let s = ''; req.on('data', c => { s += c; if (s.length > 2 * MAX_INPUT_BYTES) no(bad('too_large')); }); req.on('end', () => ok(s)); req.on('error', no); });
  if (!raw) return {};
  try { return JSON.parse(raw); } catch (e) { throw bad('bad_json', 'The request body is not JSON'); }
}
function send(res, status, data) { res.statusCode = status; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(data)); }

async function handle(req, res) {
  cors(req, res);
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  const url = new URL(req.url, 'http://x'), query = Object.assign(Object.fromEntries(url.searchParams), req.query || {});
  let path = query.path != null ? [].concat(query.path).join('/') : url.pathname.replace(/^\/api\/v1\/?/, ''); path = path.replace(/^\/+|\/+$/g, ''); delete query.path;
  try {
    const verb = req.method === 'HEAD' ? 'GET' : req.method; // a link preview robot may ask for the card or the share page with HEAD
    for (const [method, re, fn] of ROUTES) {
      const m = re.exec(path); if (!m || method !== verb) continue;
      const out = await fn({ req, query, body: method === 'GET' ? {} : await readBody(req) }, m);
      if (out && out.__raw) { const r = out.__raw; res.statusCode = r.status; res.setHeader('content-type', r.type); res.setHeader('cache-control', r.cache || 'no-store'); return res.end(req.method === 'HEAD' ? undefined : r.body); }
      return send(res, 200, out);
    }
    throw new HttpError(404, 'not_found', 'No such route: ' + req.method + ' /' + path);
  } catch (e) {
    if (e instanceof HttpError || e.status) return send(res, e.status || 500, { error: e.code || 'error', message: e.message });
    console.error(e); return send(res, 500, { error: 'server_error', message: 'Something went wrong' });
  }
}

// player feedback and browser error reports (core/TELEMETRY.md, reports.js)
ROUTES.push(...require('./reports.js')({ db, Games, auth, HttpError, bad }).routes);

module.exports = { handle, HttpError };
