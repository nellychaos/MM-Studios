// MM Studios social (SOCIAL.md): "beat my score" challenge links, friend leagues, and the share card with its link preview page.
// app.js passes in its helpers and adds these routes; the tables are in migrations/003_social.sql.
const card = require('./card/card.js');

module.exports = function social(x) {
  const { db, Core, Games, words, auth, HttpError, bad, code, gameOf, name, today, scored, standing, week, REPLAY } = x;
  const LEAGUE_MAX = 20, LEAGUES_PER_PLAYER = 5, MAX_INPUT_BYTES = 512 * 1024, REPLIES_SHOWN = 10;
  const raw = (type, body, cache, status) => ({ __raw: { status: status || 200, type, body, cache } });
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const origin = req => `${String(req.headers['x-forwarded-proto'] || (/^(localhost|127\.)/.test(req.headers.host || '') ? 'http' : 'https')).split(',')[0]}://${req.headers['x-forwarded-host'] || req.headers.host || 'mmstudios.games'}`;

  // ---- challenges: one per ranked result; the link is /c/<code> ----
  const TARGET = `select c.*, to_char(c.day, 'YYYY-MM-DD') as dkey, a.id as aid, a.record, a.rank_key, a.summary, a.status, a.division, a.game as agame, a.day as aday, a.player_id as apid, a.inputs as ainputs,
      pl.handle, pl.friend_code from challenges c join attempts a on a.id = c.attempt_id join players pl on pl.id = c.player_id where c.code = $1`;
  async function find(cd) {
    const c = await db.one(TARGET, [String(cd || '').toUpperCase()]);
    if (!c) throw new HttpError(404, 'unknown_challenge', 'That challenge link does not work. Ask for a new one.');
    return c;
  }
  async function createChallenge(p, body) {
    const g = gameOf(body.game), day = body.day || today();
    const a = await db.one('select * from attempts where game = $1 and day = $2 and player_id = $3', [g.id, day, p.id]);
    if (!a || a.status === 'started') throw new HttpError(409, 'not_played', 'Finish the daily first');
    if (a.status === 'flagged') throw new HttpError(409, 'under_review', 'This result is under review');
    for (let i = 0; i < 5; i++) {
      const old = await db.one('select code from challenges where attempt_id = $1', [a.id]); // sharing twice gives the same link
      if (old) return { code: old.code, path: '/c/' + old.code, game: g.id, day };
      try { const c = await db.one('insert into challenges (code, game, day, player_id, attempt_id) values ($1, $2, $3, $4, $5) returning code', [code(7), g.id, day, p.id, a.id]); return { code: c.code, path: '/c/' + c.code, game: g.id, day }; }
      catch (e) { if (e.code !== '23505') throw e; }
    }
    throw new HttpError(500, 'busy');
  }
  // a reply against the target, from the replier's side: outcome win | loss | tie | review (flagged), or pending (not played yet)
  const outcome = (rk, st, t) => (st === 'flagged' ? 'review' : rk > t.rank_key ? 'win' : rk < t.rank_key ? 'loss' : 'tie');
  async function view(p, c) {
    const g = Games.get(c.game), from = name(c), rows = await db.query(`select cp.player_id, cp.record as cp_record, cp.rank_key as cp_rank, cp.summary as cp_summary, cp.status as cp_status,
        pl.handle, pl.friend_code, a.record as a_record, a.rank_key as a_rank, a.summary as a_summary, a.status as a_status
      from challenge_players cp join players pl on pl.id = cp.player_id
      left join attempts a on a.player_id = cp.player_id and a.game = $2 and a.day = $3 where cp.code = $1`, [c.code, c.game, c.dkey]);
    const reply = r => {
      const daily = r.a_status && r.a_status !== 'started', st = daily ? r.a_status : r.cp_status;
      if (!daily && !st) return { name: name(r), me: !!p && r.player_id === p.id, source: null, outcome: 'pending' };
      const rec = daily ? r.a_record : r.cp_record, rk = Number(daily ? r.a_rank : r.cp_rank), o = outcome(rk, st, { rank_key: Number(c.rank_key) });
      return { name: name(r), me: !!p && r.player_id === p.id, source: daily ? 'daily' : 'practice', summary: daily ? r.a_summary : r.cp_summary, verified: st === 'verified', outcome: o, rank_key: rk,
        margin: o === 'win' || o === 'loss' ? Core.challenge.margin(c.game, rec, c.record) : '' };
    };
    const all = rows.map(reply), done = all.filter(r => r.source).sort((a, b) => b.rank_key - a.rank_key), mine = all.find(r => r.me) || null;
    if (mine) mine.line = Core.challenge.line({ outcome: mine.outcome, from, margin: mine.margin });
    const isToday = c.dkey === today(), played = mine && mine.source === 'daily';
    return { code: c.code, game: c.game, day: c.dkey, no: Core.daily(c.game).pick(c.dkey).no, today: isToday,
      // what this reader can do: their ranked go today is the reply, else a practice round of that day (checked by a replay)
      play: !p || p.id !== c.player_id ? (played ? 'done' : isToday ? 'daily' : 'practice') : 'own',
      from: { name: from, me: !!p && p.id === c.player_id },
      target: { summary: c.summary, headline: g.headline ? g.headline(c.record) : c.summary, context: g.context(c.record), moment: Core.challenge.moment(c.game, c.record), verified: c.status === 'verified', division: c.division,
        // a game with a ghost (core/games.js ghost: Scout Swing) gets the target's input log, so the reader's round replays the sender's real shots
        ghost: g.ghost && Array.isArray(c.ainputs) && c.ainputs.length ? c.ainputs : undefined, ghostLevel: g.ghost && c.record && c.record.level ? c.record.level : undefined },
      mine, taken: all.length, replies: done.slice(0, REPLIES_SHOWN).map(({ rank_key, ...r }) => r), beaten: done.filter(r => r.outcome === 'win').length };
  }
  async function takeChallenge(p, cd) {
    const c = await find(cd);
    if (p.id !== c.player_id) await db.query('insert into challenge_players (code, player_id) values ($1, $2) on conflict do nothing', [c.code, p.id]);
    return view(p, c);
  }
  // a practice round of the challenge's day, from a player with no ranked go that day: re-run from its input log, like a ranked go
  async function replyChallenge(p, cd, body) {
    const c = await find(cd), g = gameOf(c.game), rec = body.record, inputs = body.inputs;
    if (p.id === c.player_id) throw bad('own_challenge', 'This is your own challenge');
    if (!rec || typeof rec !== 'object' || rec.key !== c.dkey) throw bad('wrong_day', `This challenge is for ${g.name} #${Core.daily(g.id).pick(c.dkey).no}`);
    if (!Array.isArray(inputs) || !inputs.length) throw bad('no_inputs', 'A practice reply needs its input log');
    if (JSON.stringify(inputs).length > MAX_INPUT_BYTES) throw bad('inputs_too_large');
    await db.query('insert into challenge_players (code, player_id) values ($1, $2) on conflict do nothing', [c.code, p.id]);
    const a = await db.one('select status from attempts where game = $1 and day = $2 and player_id = $3', [c.game, c.dkey, p.id]);
    const cur = await db.one('select status from challenge_players where code = $1 and player_id = $2', [c.code, p.id]);
    if ((a && a.status !== 'started') || cur.status) return view(p, c); // a ranked go that day is the reply; the first practice reply counts
    const why = g.check(rec);
    let rp = null; if (REPLAY[g.id]) { try { rp = REPLAY[g.id].replay(rec, inputs); } catch (e) { console.error('replay', e); rp = { matched: false, error: true, problems: ['the replay could not run'] }; } }
    const status = why.length || (rp && !rp.matched) || !rp ? 'flagged' : 'verified', s = scored(g, rec);
    await db.query(`update challenge_players set record = $3, rank_key = $4, summary = $5, division = $6, status = $7, checks = $8, replied_at = now() where code = $1 and player_id = $2 and status is null`,
      [c.code, p.id, rec, s.rank_key, s.summary, s.division, status, JSON.stringify({ problems: why.concat(rp ? rp.problems || [] : []), replay: rp && { matched: rp.matched, cpuMs: rp.cpuMs } })]);
    return view(p, c);
  }

  // ---- the share card and the link preview page ----
  async function cardModel(c, host) {
    const g = Games.get(c.game), st = await standing({ id: c.aid, game: c.game, day: c.dkey, division: c.division, rank_key: c.rank_key, status: c.status, player_id: c.apid });
    const best = c.status === 'verified' ? Core.clubs.best(st) : null;
    const standingLine = [st.total > 1 ? `Beat ${st.percentile}% of today's players` : '', best ? Core.clubs.line(best) : ''].filter(Boolean).join(' · ');
    return { kicker: `${g.name} #${Core.daily(g.id).pick(c.dkey).no} · Daily ${g.mode}`, headline: g.headline ? g.headline(c.record) : c.summary,
      subline: [g.subline ? g.subline(c.record) : '', g.context(c.record)].filter(Boolean).join(' · '), moment: Core.challenge.moment(c.game, c.record), standing: standingLine,
      name: name(c), link: `${host.replace(/^https?:\/\//, '')}/c/${c.code}` };
  }
  async function cardPng(req, cd) {
    const c = await find(cd), m = await cardModel(c, origin(req));
    return raw('image/png', card.png(m), 'public, max-age=3600, s-maxage=3600');
  }
  // the page a shared link opens: the preview tags for Reddit, X and chat apps, then on to the game with the challenge
  async function sharePage(req, cd, query) {
    let c; try { c = await find(cd); } catch (e) { return raw('text/html; charset=utf-8', `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>MM Studios</title><p style="font:16px system-ui;padding:24px">That challenge link does not work. <a href="/">Play today's dailies</a>.</p>`, 'no-store', 404); }
    // the friend code and the club in the shared link go on to the game with the challenge (CLUBS.md)
    const pass = [['f', /^[A-Za-z0-9]{8}$/], ['club', /^(r-[a-z0-9_]{3,21}|[A-Za-z0-9]{6})$/]].filter(([k, re]) => query && re.test(String(query[k] || ''))).map(([k]) => `&${k}=${encodeURIComponent(query[k])}`).join('');
    const g = Games.get(c.game), host = origin(req), m = await cardModel(c, host), to = `${g.path}?challenge=${c.code}${pass}`;
    const title = `Can you beat ${m.name}? ${g.name} #${Core.daily(g.id).pick(c.dkey).no}`, desc = `${c.summary}${m.moment ? ', ' + m.moment.charAt(0).toLowerCase() + m.moment.slice(1) : ''}. ${g.tagline}. Free in your browser.`;
    const img = `${host}/api/v1/cards/${c.code}.png`;
    return raw('text/html; charset=utf-8', `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="MM Studios"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(host + '/c/' + c.code)}"><meta property="og:image" content="${esc(img)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(`${m.name}: ${m.headline} in ${g.name}`)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(img)}">
<meta http-equiv="refresh" content="0; url=${esc(to)}"><link rel="canonical" href="${esc(host + '/c/' + c.code)}"></head>
<body style="background:#0A0805;color:#F2EBE8;font:16px system-ui;padding:24px"><p><a style="color:#FF5408" href="${esc(to)}">${esc(title)}</a></p><script>location.replace(${JSON.stringify(to)})</script></body></html>`, 'public, max-age=300, s-maxage=300');
  }

  // ---- friend leagues: a private week board for up to LEAGUE_MAX players, made from a link ----
  async function leagueOf(cd) { const l = await db.one('select * from leagues where code = $1', [String(cd || '').toUpperCase()]); if (!l) throw new HttpError(404, 'unknown_league', 'No league with that link'); return l; }
  const isMember = async (l, p) => !!p && !!(await db.one('select 1 as x from league_members where league_id = $1 and player_id = $2', [l.id, p.id]));
  async function myLeagues(p) {
    return { max: LEAGUES_PER_PLAYER, size: LEAGUE_MAX, leagues: await db.query(`select l.code, l.name, (l.owner_id = $1) as owner, (select count(*)::int from league_members x where x.league_id = l.id) as members
      from league_members m join leagues l on l.id = m.league_id where m.player_id = $1 order by m.joined_at`, [p.id]) };
  }
  async function createLeague(p, body) {
    const nm = String(body.name || '').trim().replace(/\s+/g, ' ');
    if (nm.length < 3 || nm.length > 24) throw bad('bad_name', 'A league name has 3-24 characters');
    const why = words.textProblem(nm); if (why) throw bad('bad_name', why);
    const n = await db.one('select count(*)::int as n from league_members where player_id = $1', [p.id]);
    if (n.n >= LEAGUES_PER_PLAYER) throw bad('too_many_leagues', `You can be in ${LEAGUES_PER_PLAYER} leagues`);
    for (let i = 0; i < 5; i++) {
      try { const l = await db.one('insert into leagues (code, name, owner_id) values ($1, $2, $3) returning *', [code(8), nm, p.id]);
        await db.query('insert into league_members (league_id, player_id) values ($1, $2)', [l.id, p.id]); return { code: l.code, name: l.name, owner: true, members: 1 }; }
      catch (e) { if (e.code !== '23505') throw e; }
    }
    throw new HttpError(500, 'busy');
  }
  // members see the league; anyone with the link sees its name and size, to decide to join
  async function getLeague(p, cd) {
    const l = await leagueOf(cd), members = await db.query('select pl.handle, pl.friend_code, pl.id from league_members m join players pl on pl.id = m.player_id where m.league_id = $1 order by m.joined_at', [l.id]);
    const member = !!p && members.some(m => m.id === p.id);
    return { code: l.code, name: l.name, member, owner: !!p && l.owner_id === p.id, size: LEAGUE_MAX, count: members.length, members: member ? members.map(m => name(m)) : null };
  }
  async function joinLeague(p, cd) {
    const l = await leagueOf(cd);
    if (await isMember(l, p)) return getLeague(p, cd);
    const n = await db.one('select (select count(*)::int from league_members where player_id = $1) as mine, (select count(*)::int from league_members where league_id = $2) as members', [p.id, l.id]);
    if (n.mine >= LEAGUES_PER_PLAYER) throw bad('too_many_leagues', `You can be in ${LEAGUES_PER_PLAYER} leagues`);
    if (n.members >= LEAGUE_MAX) throw bad('league_full', `This league is full (${LEAGUE_MAX} players)`);
    await db.query('insert into league_members (league_id, player_id) values ($1, $2) on conflict do nothing', [l.id, p.id]);
    return getLeague(p, cd);
  }
  async function leaveLeague(p, cd) {
    const l = await leagueOf(cd);
    await db.query('delete from league_members where league_id = $1 and player_id = $2', [l.id, p.id]);
    await db.query('delete from leagues x where x.id = $1 and not exists (select 1 from league_members m where m.league_id = x.id)', [l.id]);
    return { ok: true };
  }
  // the board filter for scope=league (week and daily boards): members only
  async function leagueFilter(p, o, params) {
    if (!p) throw new HttpError(401, 'no_token');
    const l = await leagueOf(o.league); if (!(await isMember(l, p))) throw new HttpError(403, 'not_member', 'Join the league to see its board');
    params.push(l.id); return ` and a.player_id in (select player_id from league_members where league_id = $${params.length})`;
  }
  // the league's week (it starts again each Monday, 00:00 UTC), and who won last week
  async function leagueWeek(p, cd, o) {
    const l = await leagueOf(cd), w = await week(p, { scope: 'league', league: l.code, game: o.game || 'all', week: o.week });
    const last = await week(p, { scope: 'league', league: l.code, game: o.game || 'all', week: Core.addDays(w.week, -7) });
    return Object.assign(w, { league: { code: l.code, name: l.name }, lastWeek: last.rows[0] ? { name: last.rows[0].name, points: last.rows[0].points, me: last.rows[0].me } : null });
  }

  const C7 = '([A-Za-z0-9]{7})', L8 = '([A-Za-z0-9]{8})';
  const routes = [
    ['POST', /^challenges$/, async (q) => createChallenge(await auth(q.req, true), q.body)],
    ['GET', new RegExp(`^challenges/${C7}$`), async (q, m) => view(await auth(q.req, false), await find(m[1]))],
    ['POST', new RegExp(`^challenges/${C7}/take$`), async (q, m) => takeChallenge(await auth(q.req, true), m[1])],
    ['POST', new RegExp(`^challenges/${C7}/reply$`), async (q, m) => replyChallenge(await auth(q.req, true), m[1], q.body)],
    ['GET', new RegExp(`^cards/${C7}\\.png$`), async (q, m) => cardPng(q.req, m[1])],
    ['GET', new RegExp(`^(?:c|share)/${C7}$`), async (q, m) => sharePage(q.req, m[1], q.query)], // /c/<code> (vercel.json sends it here as share/<code>)
    ['GET', /^leagues$/, async (q) => myLeagues(await auth(q.req, true))],
    ['POST', /^leagues$/, async (q) => createLeague(await auth(q.req, true), q.body)],
    ['GET', new RegExp(`^leagues/${L8}$`), async (q, m) => getLeague(await auth(q.req, false), m[1])],
    ['POST', new RegExp(`^leagues/${L8}/join$`), async (q, m) => joinLeague(await auth(q.req, true), m[1])],
    ['DELETE', new RegExp(`^leagues/${L8}/members/me$`), async (q, m) => leaveLeague(await auth(q.req, true), m[1])],
    ['GET', new RegExp(`^leagues/${L8}/week$`), async (q, m) => leagueWeek(await auth(q.req, true), m[1], q.query)],
  ];
  return { routes, leagueFilter, cardModel, find };
};
