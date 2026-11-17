// MM Studios social (SOCIAL.md): "beat my score" challenge links, friend leagues, and the share card with its link preview page.
// app.js passes in its helpers and adds these routes; the tables are in migrations/003_social.sql.
const card = require('./card/card.js');

module.exports = function social(x) {
  const { db, Core, Games, words, auth, HttpError, bad, code, gameOf, name, today, scored, standing, week, REPLAY } = x;
  const LEAGUE_MAX = 20, LEAGUES_PER_PLAYER = 5, MAX_INPUT_BYTES = 512 * 1024, REPLIES_SHOWN = 10;
  const raw = (type, body, cache, status) => ({ __raw: { status: status || 200, type, body, cache } });
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const origin = req => `${String(req.headers['x-forwarded-proto'] || (/^(localhost|127\.)/.test(req.headers.host || '') ? 'http' : 'https')).split(',')[0]}://${req.headers['x-forwarded-host'] || req.headers.host || 'mmstudios.games'}`;

  // ---- challenges: the link is /c/<code>. The target is the sender's ranked go (attempt_id: one challenge per go), or a practice or
  // archive round of a daily (round_id, migration 005: one challenge per round), checked by the replay like a ranked go ----
  const TARGET = `select c.*, to_char(c.day, 'YYYY-MM-DD') as dkey, coalesce(a.id, r.id) as aid, coalesce(a.record, r.record) as record, coalesce(a.rank_key, r.rank_key) as rank_key,
      coalesce(a.summary, r.summary) as summary, coalesce(a.status, r.status) as status, coalesce(a.division, r.division) as division, c.player_id as apid, coalesce(a.inputs, r.inputs) as ainputs,
      (c.round_id is not null) as practice, pl.handle, pl.friend_code
    from challenges c left join attempts a on a.id = c.attempt_id left join rounds r on r.id = c.round_id join players pl on pl.id = c.player_id where c.code = $1`;
  const COUNTED = `('submitted','verified','abandoned')`; // a ranked go that is on the board
  // a ranked go answers a challenge, except one sent to this player (challenge_invites) after the go: a same-day Rematch or Send it back.
  // The player then answers it with a Challenge round (a practice round of that day, replay-checked). SQL: true when go <ga> may answer
  // challenge <code> for player <pid>
  const answers = (ga, code, pid) => `not exists (select 1 from challenge_invites ix where ix.code = ${code} and ix.to_id = ${pid} and ix.created_at > coalesce(${ga}.submitted_at, ${ga}.updated_at))`;
  async function find(cd) {
    const c = await db.one(TARGET, [String(cd || '').toUpperCase()]);
    if (!c) throw new HttpError(404, 'unknown_challenge', 'That challenge link does not work. Ask for a new one.');
    return c;
  }
  // one challenge per target: sharing the same go or round twice gives the same link
  async function challengeFor(g, day, pid, col, id) {
    for (let i = 0; i < 5; i++) {
      const old = await db.one(`select code from challenges where ${col} = $1`, [id]);
      if (old) return { code: old.code, path: '/c/' + old.code, game: g.id, day };
      try { const c = await db.one(`insert into challenges (code, game, day, player_id, ${col}) values ($1, $2, $3, $4, $5) returning code`, [code(7), g.id, day, pid, id]); return { code: c.code, path: '/c/' + c.code, game: g.id, day }; }
      catch (e) { if (e.code !== '23505') throw e; }
    }
    throw new HttpError(500, 'busy');
  }
  // a practice or archive round with its input log: the record checks and the replay, as for a ranked go. Kept in rounds (005)
  async function saveRound(p, g, rec, inputs) {
    if (!rec || typeof rec !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(String(rec.key)) || rec.key > today()) throw bad('wrong_day', 'A round needs its day');
    if (!Array.isArray(inputs) || !inputs.length) throw bad('no_inputs', 'A round needs its input log');
    if (JSON.stringify(inputs).length > MAX_INPUT_BYTES) throw bad('inputs_too_large');
    const why = g.check(rec);
    let rp = null; if (REPLAY[g.id]) { try { rp = REPLAY[g.id].replay(rec, inputs); } catch (e) { console.error('replay', e); rp = { matched: false, error: true, problems: ['the replay could not run'] }; } }
    const status = why.length || (rp && !rp.matched) || !rp ? 'flagged' : 'verified', s = scored(g, rec);
    return db.one(`insert into rounds (game, day, player_id, record, inputs, rank_key, summary, division, status, checks) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning *, to_char(day, 'YYYY-MM-DD') as dkey`,
      [g.id, rec.key, p.id, rec, JSON.stringify(inputs), s.rank_key, s.summary, s.division, status, JSON.stringify({ problems: why.concat(rp ? rp.problems || [] : []), replay: rp && { matched: rp.matched, cpuMs: rp.cpuMs } })]);
  }
  // body: { game, day } for the ranked go; { game, round: { record, inputs } } for a practice or archive round; { reply: <code> } to send
  // back this player's own reply to a challenge. With { to: <a rival's code>, kind: 'rematch' | 'back', parent } it also goes to that rival
  async function createChallenge(p, body) {
    let made;
    if (body.round) {
      const g = gameOf(body.game), r = await saveRound(p, g, body.round.record, body.round.inputs);
      if (r.status === 'flagged') throw new HttpError(409, 'under_review', 'This round is under review');
      made = await challengeFor(g, r.dkey, p.id, 'round_id', r.id);
    } else if (body.reply) {
      // the reply that answered the challenge goes back: the ranked go, or the round (a practice reply, or a Challenge round)
      const c = await find(body.reply), g = gameOf(c.game), a = await db.one(`select a.*, ${answers('a', '$4', 'a.player_id')} as ok from attempts a where game = $1 and day = $2 and player_id = $3`, [c.game, c.dkey, p.id, c.code]);
      const cp = await db.one('select round_id, status from challenge_players where code = $1 and player_id = $2', [c.code, p.id]);
      if (a && a.ok && COUNTED.includes(`'${a.status}'`)) made = await challengeFor(g, c.dkey, p.id, 'attempt_id', a.id);
      else if (cp && cp.round_id && cp.status === 'verified') made = await challengeFor(g, c.dkey, p.id, 'round_id', cp.round_id);
      else throw new HttpError(409, 'not_played', 'Play the challenge first');
    } else {
      const g = gameOf(body.game), day = body.day || today();
      const a = await db.one('select * from attempts where game = $1 and day = $2 and player_id = $3', [g.id, day, p.id]);
      if (!a || a.status === 'started') throw new HttpError(409, 'not_played', 'Finish the daily first');
      if (a.status === 'flagged') throw new HttpError(409, 'under_review', 'This result is under review');
      made = await challengeFor(g, day, p.id, 'attempt_id', a.id);
    }
    if (body.to) made.sentTo = (await invite(p, made.code, body)).to;
    return made;
  }
  // a challenge sent to one rival: it waits in their Rivals list (no link needed). Rivals only, so nobody gets challenges from strangers
  async function invite(p, cd, body) {
    const c = await find(cd); if (c.player_id !== p.id) throw new HttpError(403, 'not_yours', 'Only the sender can send this challenge');
    const to = await db.one('select id, handle, friend_code from players where friend_code = $1', [String(body.to || '').toUpperCase()]);
    if (!to || to.id === p.id) throw new HttpError(404, 'unknown_rival', 'No rival with that code');
    if (!(await db.one(`select 1 as x from (${rivalSql(1)}) s where s.x = $2`, [p.id, to.id]))) throw new HttpError(403, 'not_rival', 'You can send a challenge to your rivals only');
    const kind = body.kind === 'back' || body.kind === 'challenge' ? body.kind : 'rematch', parent = body.parent ? String(body.parent).toUpperCase().slice(0, 7) : null;
    await db.query('insert into challenge_invites (code, from_id, to_id, kind, parent) values ($1, $2, $3, $4, $5) on conflict do nothing', [c.code, p.id, to.id, kind, parent]);
    return { code: c.code, to: name(to), kind };
  }
  // a reply against the target, from the replier's side: outcome win | loss | tie | review (flagged), or pending (not played yet)
  const outcome = (rk, st, t) => (st === 'flagged' ? 'review' : rk > t.rank_key ? 'win' : rk < t.rank_key ? 'loss' : 'tie');
  async function view(p, c, o) {
    const g = Games.get(c.game), from = name(c), rows = await db.query(`select cp.player_id, cp.record as cp_record, cp.rank_key as cp_rank, cp.summary as cp_summary, cp.status as cp_status,
        pl.handle, pl.friend_code, a.record as a_record, a.rank_key as a_rank, a.summary as a_summary, a.status as a_status, ${answers('a', 'cp.code', 'cp.player_id')} as a_ok
      from challenge_players cp join players pl on pl.id = cp.player_id
      left join attempts a on a.player_id = cp.player_id and a.game = $2 and a.day = $3 where cp.code = $1`, [c.code, c.game, c.dkey]);
    const reply = r => {
      const daily = r.a_status && r.a_status !== 'started' && r.a_ok, st = daily ? r.a_status : r.cp_status;
      if (!daily && !st) return { name: name(r), me: !!p && r.player_id === p.id, source: null, outcome: 'pending' };
      const rec = daily ? r.a_record : r.cp_record, rk = Number(daily ? r.a_rank : r.cp_rank), o = outcome(rk, st, { rank_key: Number(c.rank_key) });
      return { name: name(r), me: !!p && r.player_id === p.id, source: daily ? 'daily' : 'practice', summary: daily ? r.a_summary : r.cp_summary, verified: st === 'verified', outcome: o, rank_key: rk,
        margin: o === 'win' || o === 'loss' ? Core.challenge.margin(c.game, rec, c.record) : '' };
    };
    const all = rows.map(reply), done = all.filter(r => r.source).sort((a, b) => b.rank_key - a.rank_key), mine = all.find(r => r.me) || null;
    const invite = p ? (await db.one('select kind from challenge_invites where code = $1 and to_id = $2', [c.code, p.id])) || null : null;
    // sent to this reader after their ranked go of that day: the go is not the reply; a Challenge round is (round: true)
    const myRow = p && rows.find(r => r.player_id === p.id), round = !!(myRow && myRow.a_status && myRow.a_status !== 'started' && !myRow.a_ok);
    if (mine) { mine.line = Core.challenge.line({ outcome: mine.outcome, from, margin: mine.margin }); if (round) mine.round = true; }
    if (invite) invite.round = round;
    const isToday = c.dkey === today(), played = mine && (mine.source === 'daily' || (round && !!mine.source));
    // the reader against the sender across all games (SOCIAL.md "Rivals"): shown after a reply, with the next step
    let h2h; if (p && mine && mine.source && p.id !== c.player_id && !(o && o.noH2h)) { const h = (await headToHead(p, [c.player_id]))[c.player_id]; h2h = Object.assign(h, { line: recordLine(from, h) }); }
    return { code: c.code, game: c.game, day: c.dkey, no: Core.daily(c.game).pick(c.dkey).no, today: isToday,
      // what this reader can do: their ranked go today is the reply, else a practice round of that day (checked by a replay). 'round':
      // the challenge came to them after their ranked go today, so a Challenge round (a practice round of today) answers it
      play: !p || p.id !== c.player_id ? (played ? 'done' : round && isToday ? 'round' : isToday ? 'daily' : 'practice') : 'own',
      from: { name: from, me: !!p && p.id === c.player_id, code: c.friend_code },
      invite, h2h,
      target: { practice: !!c.practice, summary: c.summary, headline: g.headline ? g.headline(c.record) : c.summary, context: g.context(c.record), moment: Core.challenge.moment(c.game, c.record), verified: c.status === 'verified', division: c.division,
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
    const a = await db.one(`select a.status, ${answers('a', '$4', 'a.player_id')} as ok from attempts a where game = $1 and day = $2 and player_id = $3`, [c.game, c.dkey, p.id, c.code]);
    const cur = await db.one('select status from challenge_players where code = $1 and player_id = $2', [c.code, p.id]);
    // a ranked go that day is the reply (unless the challenge was sent to this player after it: then this round is); the first practice reply counts
    if ((a && a.status !== 'started' && a.ok) || cur.status) return view(p, c);
    const r = await saveRound(p, g, rec, inputs); // the round keeps the input log, so a win can be sent back (005)
    await db.query(`update challenge_players set record = $3, rank_key = $4, summary = $5, division = $6, status = $7, checks = $8, round_id = $9, replied_at = now() where code = $1 and player_id = $2 and status is null`,
      [c.code, p.id, rec, r.rank_key, r.summary, r.division, r.status, r.checks, r.id]);
    return view(p, c);
  }

  // ---- the share card and the link preview page ----
  async function cardModel(c, host) {
    const g = Games.get(c.game), no = Core.daily(c.game).pick(c.dkey).no;
    let standingLine = `A practice round of No. ${no}`; // a round has no place on the board
    if (!c.practice) {
      const st = await standing({ id: c.aid, game: c.game, day: c.dkey, division: c.division, rank_key: c.rank_key, status: c.status, player_id: c.apid });
      standingLine = st.total > 1 ? `Beat ${st.percentile}% of today's players` : ''; // (no club line since 2026-11-03)
    }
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
    // the friend code in the shared link goes on to the game with the challenge (no club since 2026-11-03)
    const pass = [['f', /^[A-Za-z0-9]{8}$/]].filter(([k, re]) => query && re.test(String(query[k] || ''))).map(([k]) => `&${k}=${encodeURIComponent(query[k])}`).join('');
    const g = Games.get(c.game), host = origin(req), m = await cardModel(c, host), to = `${g.path}?challenge=${c.code}${pass}`;
    const title = `Can you beat ${m.name}? ${g.name} #${Core.daily(g.id).pick(c.dkey).no}`, desc = `${c.summary}${m.moment ? ', ' + m.moment.charAt(0).toLowerCase() + m.moment.slice(1) : ''}. ${g.tagline}. Free in your browser.`;
    const img = `${host}/api/v1/cards/${c.code}.png?n=${encodeURIComponent(m.name)}`; // the sender's name in the address: a new name is a new card (cached an hour)
    return raw('text/html; charset=utf-8', `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="MM Studios"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(host + '/c/' + c.code)}"><meta property="og:image" content="${esc(img)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(`${m.name}: ${m.headline} in ${g.name}`)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(img)}">
<meta http-equiv="refresh" content="0; url=${esc(to)}"><link rel="canonical" href="${esc(host + '/c/' + c.code)}"></head>
<body style="background:#0A0805;color:#F2EBE8;font:16px system-ui;padding:24px"><p><a style="color:#FF5408" href="${esc(to)}">${esc(title)}</a></p><script>location.replace(${JSON.stringify(to)})</script></body></html>`, 'public, max-age=300, s-maxage=300');
  }

  // ---- friends and rivals (SOCIAL.md "Friends and rivals", 2026-11-17): one group, no friend request. A friend (a friend link, either
  // way) is in it at once. A challenge makes two players rivals only when a reply exists (a ranked go of that game and day, or a practice
  // reply): a link that was only opened makes no rival. A challenge sent from inside the game (an invite), either way, counts too ----
  const REPLIED = `(cp.status is not null or exists (select 1 from attempts x where x.player_id = cp.player_id and x.game = c.game and x.day = c.day and x.status in ${COUNTED}))`;
  const rivalSql = n => `select distinct x from (
      select c.player_id as x from challenge_players cp join challenges c on c.code = cp.code where cp.player_id = $${n} and ${REPLIED}
      union select cp.player_id from challenge_players cp join challenges c on c.code = cp.code where c.player_id = $${n} and ${REPLIED}
      union select from_id from challenge_invites where to_id = $${n} union select to_id from challenge_invites where from_id = $${n}
      union select friend_id from friends where player_id = $${n}) rv where x <> $${n}`;
  const rivalIds = async p => (await db.query(rivalSql(1), [p.id])).map(r => r.x);
  // the board filter for scope=rivals (the rival league: you and your rivals)
  function rivalFilter(p, params) {
    if (!p) throw new HttpError(401, 'no_token'); params.push(p.id);
    return ` and a.player_id in (select $${params.length}::uuid union ${rivalSql(params.length)})`;
  }
  // the head-to-head with each rival, across all games: one game for each day you both played a ranked daily of the same game, and one
  // for each challenge between you with a practice or archive round on one side (a reply the replay flagged never counts)
  // Each rival also gets the record per game and the games themselves, newest first (the detail sheet, GET /rivals/<code>)
  async function headToHead(p, ids) {
    const rec = {}; ids.forEach(id => { rec[id] = { won: 0, lost: 0, tied: 0, games: {}, meetings: [] }; });
    const add = (rid, mine, theirs, m) => { const r = rec[rid]; if (!r) return; const o = mine > theirs ? 'win' : mine < theirs ? 'loss' : 'tie', k = { win: 'won', loss: 'lost', tie: 'tied' }[o];
      r[k]++; const gr = r.games[m.game] || (r.games[m.game] = { won: 0, lost: 0, tied: 0 }); gr[k]++;
      r.meetings.push({ game: m.game, day: m.day, no: Core.daily(m.game).pick(m.day).no, mine: m.mine, theirs: m.theirs, outcome: o, how: m.how }); };
    (await db.query(`select b.player_id as rid, a.rank_key as mk, b.rank_key as rk, a.game, to_char(a.day, 'YYYY-MM-DD') as day, a.summary as ms, b.summary as ts from attempts a join attempts b on b.game = a.game and b.day = a.day
        where a.player_id = $1 and b.player_id = any($2) and a.status in ${COUNTED} and b.status in ${COUNTED} and a.day > current_date - 366`, [p.id, ids]))
      .forEach(r => add(r.rid, Number(r.mk), Number(r.rk), { game: r.game, day: r.day, mine: r.ms, theirs: r.ts, how: 'daily' }));
    (await db.query(`select c.player_id as sid, cp.player_id as pid, coalesce(ta.rank_key, tr.rank_key) as t_rank, (c.round_id is not null) as t_round, c.game, to_char(c.day, 'YYYY-MM-DD') as day,
        coalesce(ta.summary, tr.summary) as t_summary, ra.rank_key as ra_rank, ra.status as ra_status, ${answers('ra', 'cp.code', 'cp.player_id')} as ra_ok, ra.summary as ra_summary, cp.rank_key as cp_rank, cp.status as cp_status, cp.summary as cp_summary
      from challenges c join challenge_players cp on cp.code = c.code left join attempts ta on ta.id = c.attempt_id left join rounds tr on tr.id = c.round_id
      left join attempts ra on ra.player_id = cp.player_id and ra.game = c.game and ra.day = c.day
      where (c.player_id = $1 and cp.player_id = any($2)) or (cp.player_id = $1 and c.player_id = any($2))`, [p.id, ids])).forEach(r => {
      // a ranked go made before the challenge was sent to its player is not the reply: their Challenge round is (a game of its own)
      const ranked = !!r.ra_status && COUNTED.includes(`'${r.ra_status}'`) && r.ra_ok, reply = ranked ? Number(r.ra_rank) : r.cp_status === 'verified' ? Number(r.cp_rank) : null;
      if (reply == null || (!r.t_round && ranked)) return; // not answered yet, or the same day as a ranked pair above
      const rs = ranked ? r.ra_summary : r.cp_summary, m = { game: r.game, day: r.day, how: 'challenge' };
      if (r.sid === p.id) add(r.pid, Number(r.t_rank), reply, Object.assign(m, { mine: r.t_summary, theirs: rs })); else add(r.sid, reply, Number(r.t_rank), Object.assign(m, { mine: rs, theirs: r.t_summary }));
    });
    ids.forEach(id => rec[id].meetings.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0)));
    return rec;
  }
  const recordLine = (nm, r) => (r.won > r.lost ? `You lead ${r.won}-${r.lost}` : r.won < r.lost ? `${nm} leads ${r.lost}-${r.won}` : r.won + r.lost + r.tied ? `Level ${r.won}-${r.lost}` : 'No games yet');
  // challenges sent to this player in the last 30 days: waiting ones first (play them), then answered ones with the head-to-head.
  // A ranked go on that day made after the invite answers one by itself, so the sender's challenge is never lost. A go made before
  // the invite (a same-day Rematch or Send it back) does not: the invite waits for a Challenge round (round: true)
  async function invitesFor(p) {
    const ranked = `select 1 from attempts x where x.player_id = $1 and x.game = c.game and x.day = c.day and x.status in ${COUNTED}`;
    await db.query(`insert into challenge_players (code, player_id) select i.code, $1 from challenge_invites i join challenges c on c.code = i.code
        where i.to_id = $1 and exists (${ranked} and ${answers('x', 'i.code', '$1')}) on conflict do nothing`, [p.id]);
    const rows = await db.query(`select i.code, i.kind, c.game, to_char(c.day, 'YYYY-MM-DD') as day, coalesce(a.summary, r.summary) as summary, pl.handle, pl.friend_code,
          (exists (select 1 from challenge_players cp where cp.code = i.code and cp.player_id = $1 and cp.status is not null)
            or exists (${ranked} and ${answers('x', 'i.code', '$1')})) as answered, exists (${ranked} and not ${answers('x', 'i.code', '$1')}) as round
        from challenge_invites i join challenges c on c.code = i.code join players pl on pl.id = i.from_id left join attempts a on a.id = c.attempt_id left join rounds r on r.id = c.round_id
        where i.to_id = $1 and i.created_at > now() - interval '30 days' order by i.created_at desc limit 20`, [p.id]);
    const out = [];
    for (const r of rows) {
      const it = { code: r.code, kind: r.kind, game: r.game, day: r.day, no: Core.daily(r.game).pick(r.day).no, from: name(r), summary: r.summary, status: r.answered ? 'answered' : 'waiting',
        // the words for the Rivals list and the result card: "Bogey_Man sent you a rematch"
        say: `${name(r)} sent you ${r.kind === 'back' ? 'their winning go' : 'a rematch'}` };
      if (r.round) it.round = true;
      if (r.answered) { const v = await view(p, await find(r.code), { noH2h: true }); it.line = v.mine ? v.mine.line : ''; it.outcome = v.mine ? v.mine.outcome : null; }
      out.push(it);
    }
    return out.sort((a, b) => (a.status === b.status ? 0 : a.status === 'waiting' ? -1 : 1));
  }
  async function rivals(p) {
    const ids = await rivalIds(p), invites = await invitesFor(p);
    if (!ids.length) return { rivals: [], invites };
    const people = await db.query('select id, handle, friend_code from players where id = any($1)', [ids]), rec = await headToHead(p, ids);
    const out = people.map(r => { const h = rec[r.id], nm = name(r); return { name: nm, code: r.friend_code, won: h.won, lost: h.lost, tied: h.tied, line: recordLine(nm, h), last: h.meetings.length ? h.meetings[0].day : null }; });
    out.sort((a, b) => (b.won + b.lost + b.tied) - (a.won + a.lost + a.tied) || a.name.localeCompare(b.name));
    return { rivals: out, invites };
  }
  // one friend or rival: the record across all games, the record in each game, and the last 10 games between you (GET /rivals/<code>)
  async function rivalDetail(p, cd) {
    const r = await db.one('select id, handle, friend_code from players where friend_code = $1', [String(cd || '').toUpperCase()]);
    if (!r || r.id === p.id || !(await db.one(`select 1 as x from (${rivalSql(1)}) s where s.x = $2`, [p.id, r.id]))) throw new HttpError(404, 'unknown_rival', 'No friend or rival with that code');
    const h = (await headToHead(p, [r.id]))[r.id], nm = name(r);
    return { name: nm, code: r.friend_code, won: h.won, lost: h.lost, tied: h.tied, line: recordLine(nm, h),
      games: Games.list().map(g => Object.assign({ game: g.id, name: g.name }, h.games[g.id] || { won: 0, lost: 0, tied: 0 }, { line: recordLine(nm, h.games[g.id] || { won: 0, lost: 0, tied: 0 }) })),
      last: h.meetings.slice(0, 10), friend: !!(await db.one('select 1 as x from friends where player_id = $1 and friend_id = $2', [p.id, r.id])) };
  }
  // the replies to my challenges since the device last looked (GET /rivals/activity?since=<ISO time>): the sender's reply moment.
  // A reply is the other player's ranked go of that game and day, else their practice reply. Its time is the later of the go and the
  // moment the challenge reached them (a go played before they opened the link answers it when they open it). At most 30 days back
  async function activity(p, o) {
    const floor = Date.now() - 30 * 864e5, asked = Date.parse(o.since || ''), since = new Date(Math.max(floor, isNaN(asked) ? Date.now() - 7 * 864e5 : asked)).toISOString();
    const rows = await db.query(`with mine as (select c.code, c.game, c.day, coalesce(a.rank_key, r.rank_key) as t_rank, coalesce(a.record, r.record) as t_record, coalesce(a.summary, r.summary) as t_summary
          from challenges c left join attempts a on a.id = c.attempt_id left join rounds r on r.id = c.round_id where c.player_id = $1 and c.day > current_date - 31),
        who as (select code, player_id, min(at) as reached from (select cp.code, cp.player_id, cp.taken_at as at from challenge_players cp join mine m on m.code = cp.code
          union all select i.code, i.to_id, i.created_at from challenge_invites i join mine m on m.code = i.code) w group by code, player_id),
        replies as (select m.code, m.game, to_char(m.day, 'YYYY-MM-DD') as day, m.t_rank, m.t_record, m.t_summary, pl.handle, pl.friend_code,
            ra.rank_key as ra_rank, ra.record as ra_record, ra.summary as ra_summary, cp.rank_key as cp_rank, cp.record as cp_record, cp.summary as cp_summary, cp.status as cp_status,
            case when ra.id is not null then greatest(w.reached, ra.submitted_at) else cp.replied_at end as at
          from who w join mine m on m.code = w.code join players pl on pl.id = w.player_id
          left join attempts ra on ra.player_id = w.player_id and ra.game = m.game and ra.day = m.day and ra.status in ${COUNTED}
            -- a go made before the challenge was sent to that player (a same-day Rematch or Send it back) is no reply (branch social-rematch)
            and not exists (select 1 from challenge_invites ix where ix.code = w.code and ix.to_id = w.player_id and ix.created_at > coalesce(ra.submitted_at, ra.updated_at))
          left join challenge_players cp on cp.code = w.code and cp.player_id = w.player_id and cp.status is not null
          where w.player_id <> $1 and (ra.id is not null or cp.status is not null))
      select * from replies where at > $2 order by at desc limit 20`, [p.id, since]);
    const items = rows.map(r => {
      const daily = r.ra_rank != null, rk = Number(daily ? r.ra_rank : r.cp_rank), rec = daily ? r.ra_record : r.cp_record, nm = name(r), g = Games.get(r.game);
      const o2 = !daily && r.cp_status === 'flagged' ? 'review' : outcome(rk, daily ? 'verified' : r.cp_status, { rank_key: Number(r.t_rank) }); // their side
      const by = o2 === 'win' || o2 === 'loss' ? Core.challenge.margin(r.game, rec, r.t_record) : '';
      const line = o2 === 'win' ? `${nm} beat your ${g.name.replace(/^Scout /, '')} score${by ? ' ' + by : ''}` : o2 === 'loss' ? `You beat ${nm}${by ? ' ' + by : ''}` : o2 === 'tie' ? `${nm} matched your score` : `${nm} answered. The reply is under review`;
      return { code: r.code, game: r.game, day: r.day, no: Core.daily(r.game).pick(r.day).no, name: nm, rival: r.friend_code, outcome: o2, theirs: daily ? r.ra_summary : r.cp_summary,
        mine: r.t_summary, source: daily ? 'daily' : 'practice', at: new Date(r.at).toISOString(), line, detail: `${nm}: ${daily ? r.ra_summary : r.cp_summary} · You: ${r.t_summary}` };
    });
    return { now: new Date().toISOString(), since, items };
  }
  // today in one game against your rivals: "You beat 3 of your 5 rivals today" (the rivals with a ranked go on the board that day)
  async function rivalsToday(p, game, o) {
    const g = gameOf(game), day = o.day || today(), ids = await rivalIds(p);
    const mine = await db.one(`select rank_key from attempts where game = $1 and day = $2 and player_id = $3 and status in ${COUNTED}`, [g.id, day, p.id]);
    const rows = ids.length ? await db.query(`select b.rank_key, b.summary, pl.handle, pl.friend_code from attempts b join players pl on pl.id = b.player_id
        where b.game = $1 and b.day = $2 and b.player_id = any($3) and b.status in ${COUNTED} order by b.rank_key desc`, [g.id, day, ids]) : [];
    const list = rows.map(r => ({ name: name(r), summary: r.summary, outcome: !mine ? null : Number(mine.rank_key) > Number(r.rank_key) ? 'win' : Number(mine.rank_key) < Number(r.rank_key) ? 'loss' : 'tie' }));
    const beaten = list.filter(r => r.outcome === 'win').length, total = list.length;
    return { game: g.id, day, rivals: ids.length, total, beaten, played: !!mine, rows: list,
      line: mine && total ? `You beat ${beaten} of your ${total} ${total === 1 ? 'rival' : 'rivals'} today` : '' };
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
    ['POST', new RegExp(`^challenges/${C7}/invite$`), async (q, m) => invite(await auth(q.req, true), m[1], q.body)],
    ['GET', /^rivals$/, async (q) => rivals(await auth(q.req, true))],
    ['GET', /^rivals\/today\/([a-z]+)$/, async (q, m) => rivalsToday(await auth(q.req, true), m[1], q.query)],
    ['GET', /^rivals\/activity$/, async (q) => activity(await auth(q.req, true), q.query)],
    ['GET', new RegExp(`^rivals/${L8}$`), async (q, m) => rivalDetail(await auth(q.req, true), m[1])],
    ['GET', new RegExp(`^cards/${C7}\\.png$`), async (q, m) => cardPng(q.req, m[1])],
    ['GET', new RegExp(`^(?:c|share)/${C7}$`), async (q, m) => sharePage(q.req, m[1], q.query)], // /c/<code> (vercel.json sends it here as share/<code>)
    ['GET', /^leagues$/, async (q) => myLeagues(await auth(q.req, true))],
    ['POST', /^leagues$/, async (q) => createLeague(await auth(q.req, true), q.body)],
    ['GET', new RegExp(`^leagues/${L8}$`), async (q, m) => getLeague(await auth(q.req, false), m[1])],
    ['POST', new RegExp(`^leagues/${L8}/join$`), async (q, m) => joinLeague(await auth(q.req, true), m[1])],
    ['DELETE', new RegExp(`^leagues/${L8}/members/me$`), async (q, m) => leaveLeague(await auth(q.req, true), m[1])],
    ['GET', new RegExp(`^leagues/${L8}/week$`), async (q, m) => leagueWeek(await auth(q.req, true), m[1], q.query)],
  ];
  return { routes, leagueFilter, rivalFilter, cardModel, find, rivalIds };
};
