// The platform account, sync, challenges and share counts (core design page, 2026-10-29). Routes for api/_lib/app.js.
// Sign-in attaches a person (Better Auth user) to the device player; a second device with its own guest merges into
// the signed-in player after a preview. Bests, progress and inventory live here once a player wants them on the server.
const crypto = require('crypto');
const db = require('./db.js');
const Auth = require('./auth.js');
const Core = require('../../core/mm-studios-core.js');
const Games = require('../../core/games.js');
const Progress = require('../../core/mm-studios-progress.js');
const og = require('./og.js');

module.exports = function accounts(h) {
  const { HttpError, bad, sha, code, gameOf, meOut, replay } = h;
  const MAX_BESTS = 600, MAX_DOC = 64 * 1024, MAX_CHALLENGES_DAY = 60, VIAS = ['x_intent', 'reddit_submit', 'whatsapp', 'sheet', 'copy', 'download'], KINDS = ['challenge', 'clip', 'image', 'text'];

  // ---- who is signed in on this player ----
  const logins = async p => (await db.query('select provider, email, linked_at from login_identities where player_id = $1 order by linked_at', [p.id]))
    .map(r => ({ provider: r.provider, email: r.email ? maskEmail(r.email) : null, linkedAt: r.linked_at }));
  const maskEmail = e => { const [u, d] = String(e).split('@'); return (u.length <= 2 ? u[0] + '*' : u.slice(0, 2) + '***') + '@' + d; };
  async function accountOut(p) {
    const c = Auth.config();
    return { signedIn: !!p.auth_user_id, logins: await logins(p), ageOk: p.age_ok, signin: c };
  }
  // copy Better Auth's accounts for a person into login_identities on a player
  async function mirror(playerId, s) {
    const acc = await db.query('select "providerId" as provider, "accountId" as subject from auth_account where "userId" = $1', [s.user.id]);
    const rows = acc.filter(a => a.provider === 'apple' || a.provider === 'google').map(a => [a.provider, a.subject]);
    // the email link has no provider account: the verified address is the way in (Apple private relay addresses are not)
    if (s.user.email && s.user.emailVerified && !/@privaterelay\.appleid\.com$/i.test(s.user.email) && !rows.some(r => r[0] === 'google')) rows.push(['email', s.user.email.toLowerCase()]);
    for (const [provider, subject] of rows) await db.query(`insert into login_identities (player_id, provider, subject, email) values ($1, $2, $3, $4)
      on conflict (provider, subject) do update set player_id = excluded.player_id`, [playerId, provider, subject, provider === 'google' || provider === 'email' ? s.user.email : null]);
  }
  // what moves when "from" joins "into": shown before the player says yes
  async function preview(from, into) {
    const n = await db.one(`select (select count(*)::int from attempts where player_id = $1 and status <> 'started') as results,
      (select count(*)::int from bests where player_id = $1) as bests, (select count(*)::int from inventory where player_id = $1) as items,
      (select count(*)::int from progress where player_id = $1) as games, (select count(*)::int from club_members where player_id = $1) + (select count(*)::int from club_picks where player_id = $1) as clubs`, [from.id]);
    return { into: { name: h.name(into), id: into.id }, from: { name: h.name(from) }, moves: n, empty: !n.results && !n.bests && !n.items && !n.games && !n.clubs };
  }

  // POST /account/link: after a Better Auth sign-in on this device, attach the person to this player
  async function link(req, p) {
    const s = await Auth.person(req); if (!s) throw new HttpError(401, 'not_signed_in', 'The sign-in did not finish. Try again.');
    if (p.age_ok === false) throw new HttpError(403, 'under_13', 'Sign-in is for players 13 and over');
    const owner = await db.one('select * from players where auth_user_id = $1 and merged_into is null', [s.user.id]);
    if (!owner) {
      if (p.auth_user_id && p.auth_user_id !== s.user.id) throw new HttpError(409, 'other_account', 'This player is signed in with another account. Sign out first.');
      await db.query('update players set auth_user_id = $2 where id = $1', [p.id, s.user.id]); await mirror(p.id, s);
      return Object.assign({ status: 'linked' }, meOut(p), await accountOut(await db.one('select * from players where id = $1', [p.id])));
    }
    if (owner.id === p.id) { await mirror(p.id, s); return Object.assign({ status: 'linked' }, meOut(p), await accountOut(p)); }
    return { status: 'merge', preview: await preview(p, owner) };
  }

  // POST /account/merge: this device's guest joins the signed-in player. Returns a token for the signed-in player.
  async function merge(req, p) {
    const s = await Auth.person(req); if (!s) throw new HttpError(401, 'not_signed_in', 'The sign-in did not finish. Try again.');
    const into = await db.one('select * from players where auth_user_id = $1 and merged_into is null', [s.user.id]);
    if (!into) return link(req, p);
    if (into.id === p.id) return Object.assign({ status: 'linked' }, meOut(p));
    const summary = await mergePlayers(p, into);
    const secret = crypto.randomBytes(24).toString('base64url');
    await db.query('insert into sessions (player_id, token_hash, device) values ($1, $2, $3)', [into.id, sha(secret), String(req.headers['user-agent'] || '').slice(0, 120)]);
    await mirror(into.id, s);
    const fresh = await db.one('select * from players where id = $1', [into.id]);
    return Object.assign({ status: 'merged', summary }, meOut(fresh), { token: fresh.id + '.' + secret }, await accountOut(fresh));
  }

  // the merge rules (core design page): the earlier ranked attempt per game and day stays; bests keep the better;
  // progress joins with the PROGRESSION.md merge; inventory, clubs and friends join; the old id signs in to the new player
  async function mergePlayers(from, into) {
    const c = await db.getPool().connect(), S = { attempts: 0, dropped: 0, bests: 0, items: 0, games: 0 };
    try {
      await c.query('begin');
      const q = (t, v) => c.query(t, v).then(r => r.rows);
      // attempts: the one started first keeps the day; a later duplicate is dropped (logged in merges)
      const dup = await q(`select a.id as a_id, b.id as b_id, a.started_at as a_at, b.started_at as b_at from attempts a join attempts b on a.game = b.game and a.day = b.day where a.player_id = $1 and b.player_id = $2`, [from.id, into.id]);
      for (const d of dup) { if (new Date(d.a_at) < new Date(d.b_at)) { await q('delete from attempts where id = $1', [d.b_id]); } else { await q('delete from attempts where id = $1', [d.a_id]); } S.dropped++; }
      S.attempts = (await q('update attempts set player_id = $2 where player_id = $1 returning id', [from.id, into.id])).length;
      for (const b of await q('select * from bests where player_id = $1', [from.id])) {
        await q(`insert into bests (player_id, game, level_key, best, low, attempt_ref, at) values ($1, $2, $3, $4, $5, $6, $7)
          on conflict (player_id, game, level_key) do update set best = case when bests.low then least(bests.best, excluded.best) else greatest(bests.best, excluded.best) end`, [into.id, b.game, b.level_key, b.best, b.low, b.attempt_ref, b.at]); S.bests++;
      }
      for (const g of await q('select * from progress where player_id = $1', [from.id])) {
        const mine = (await q('select doc from progress where player_id = $1 and game = $2', [into.id, g.game]))[0];
        const doc = mine ? Progress.merge(mine.doc, g.doc) : g.doc;
        await q(`insert into progress (player_id, game, doc) values ($1, $2, $3) on conflict (player_id, game) do update set doc = excluded.doc, updated_at = now()`, [into.id, g.game, doc]); S.games++;
      }
      S.items = (await q('insert into inventory (player_id, item_id, source, acquired_at) select $2, item_id, source, acquired_at from inventory where player_id = $1 on conflict do nothing returning item_id', [from.id, into.id])).length;
      await q('insert into club_members (club_id, player_id, joined_at) select club_id, $2, joined_at from club_members where player_id = $1 on conflict do nothing', [from.id, into.id]);
      const have = (await q('select slug from club_picks where player_id = $1', [into.id])).map(r => r.slug);
      for (const r of await q('select slug, via, joined_at from club_picks where player_id = $1 order by joined_at', [from.id])) if (!have.includes(r.slug) && have.length < Core.clubs.MAX) { await q('insert into club_picks (player_id, slug, via, joined_at) values ($1, $2, $3, $4) on conflict do nothing', [into.id, r.slug, r.via, r.joined_at]); have.push(r.slug); }
      await q('insert into friends (player_id, friend_id, created_at) select $2, friend_id, created_at from friends where player_id = $1 and friend_id <> $2 on conflict do nothing', [from.id, into.id]);
      await q('insert into friends (player_id, friend_id, created_at) select player_id, $2, created_at from friends where friend_id = $1 and player_id <> $2 on conflict do nothing', [from.id, into.id]);
      await q('update challenges set player_id = $2 where player_id = $1', [from.id, into.id]);
      await q('update login_identities set player_id = $2 where player_id = $1', [from.id, into.id]);
      await q('update sessions set player_id = $2 where player_id = $1', [from.id, into.id]);
      // the guest's own device token keeps working, now as a session of the signed-in player (its other tabs and devices follow)
      await q('insert into sessions (player_id, token_hash, device) values ($1, $2, $3) on conflict (token_hash) do nothing', [into.id, from.token_hash, 'merged guest']);
      const rec = from.recovery_hash, hd = from.handle;
      await q(`update players set merged_into = $2, token_hash = $3, recovery_hash = null, handle = null, handle_lc = null where id = $1`, [from.id, into.id, sha(crypto.randomBytes(24).toString('hex'))]);
      if (rec && !into.recovery_hash) await q('update players set recovery_hash = $2 where id = $1', [into.id, rec]);
      if (hd && !into.handle) await q('update players set handle = $2, handle_lc = $3 where id = $1', [into.id, hd, hd.toLowerCase()]);
      await q('insert into merges (from_player, into_player, summary) values ($1, $2, $3)', [from.id, into.id, S]);
      await q('commit');
      return S;
    } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
  }

  // POST /account/sign-out: this device stops being the signed-in player (it starts again as a guest)
  async function signOut(req, p, tokenHash) {
    if (!p.auth_user_id) throw new HttpError(409, 'not_signed_in', 'A guest player cannot sign out. Use a recovery code to move it.');
    const s = await db.one('update sessions set revoked_at = now() where token_hash = $1 and player_id = $2 returning id', [tokenHash, p.id]);
    if (!s) await db.query('update players set token_hash = $2 where id = $1 and token_hash = $3', [p.id, sha(crypto.randomBytes(24).toString('hex')), tokenHash]);
    return { ok: true };
  }
  async function unlink(p, provider) {
    if (!['apple', 'google'].includes(provider)) throw bad('bad_provider', 'Only Apple and Google can be removed');
    const all = await db.query('select provider from login_identities where player_id = $1', [p.id]);
    if (!all.some(r => r.provider === provider)) throw new HttpError(404, 'not_linked', 'That way in is not on this player');
    if (all.filter(r => r.provider !== provider).length === 0) throw new HttpError(409, 'last_login', 'Add another way to sign in first');
    await db.query('delete from login_identities where player_id = $1 and provider = $2', [p.id, provider]);
    if (p.auth_user_id) await db.query('delete from auth_account where "userId" = $1 and "providerId" = $2', [p.auth_user_id, provider]);
    return { ok: true, logins: await logins(p) };
  }
  async function age(p, body) {
    if (typeof body.ok !== 'boolean') throw bad('bad_age');
    await db.query('update players set age_ok = $2 where id = $1', [p.id, body.ok]); return { ageOk: body.ok };
  }
  async function exportAll(p) {
    const t = (sql) => db.query(sql, [p.id]);
    return { exportedAt: new Date().toISOString(), player: meOut(p), logins: await logins(p),
      attempts: await t(`select game, to_char(day, 'YYYY-MM-DD') as day, status, summary, record from attempts where player_id = $1 order by day`),
      bests: await t('select game, level_key, best, at from bests where player_id = $1'), progress: await t('select game, doc, updated_at from progress where player_id = $1'),
      inventory: await t('select item_id, source, acquired_at from inventory where player_id = $1'), challenges: await t('select id, game, key, summary, created_at from challenges where player_id = $1'),
      clubs: await t('select c.name, c.code from club_members m join clubs c on c.id = m.club_id where m.player_id = $1'), openClubs: (await t('select slug from club_picks where player_id = $1')).map(r => r.slug) };
  }
  async function removeAll(p) {
    const ids = (await db.query('select id from players where id = $1 or merged_into = $1', [p.id])).map(r => r.id);
    if (p.auth_user_id) await db.query('delete from auth_user where id = $1', [p.auth_user_id]);
    await db.query('delete from players where id = any($1)', [ids]); return { ok: true };
  }

  // ---- bests and progress ----
  const keyOk = k => typeof k === 'string' && k.length > 0 && k.length <= 160;
  async function bestsGet(p, game) {
    const g = gameOf(game), out = {};
    for (const r of await db.query('select level_key, best, low, at from bests where player_id = $1 and game = $2', [p.id, g.id])) out[r.level_key] = { best: r.best, low: r.low, at: r.at };
    return { game: g.id, bests: out };
  }
  async function bestsPut(p, game, body) {
    const g = gameOf(game), list = Array.isArray(body.bests) ? body.bests : [];
    if (list.length > MAX_BESTS) throw bad('too_many', 'Too many bests in one go');
    for (const b of list) {
      if (!keyOk(b.key) || !Number.isInteger(b.best) || b.best < 0 || b.best > 100000) continue;
      const low = b.low !== false;
      await db.query(`insert into bests (player_id, game, level_key, best, low, attempt_ref) values ($1, $2, $3, $4, $5, $6)
        on conflict (player_id, game, level_key) do update set best = case when bests.low then least(bests.best, excluded.best) else greatest(bests.best, excluded.best) end,
        at = case when (bests.low and excluded.best < bests.best) or (not bests.low and excluded.best > bests.best) then now() else bests.at end`, [p.id, g.id, b.key, b.best, low, b.ref ? String(b.ref).slice(0, 60) : null]);
    }
    return bestsGet(p, game);
  }
  async function progressGet(p, game) { const g = gameOf(game), r = await db.one('select doc, updated_at from progress where player_id = $1 and game = $2', [p.id, g.id]); return { game: g.id, doc: r ? r.doc : null, updatedAt: r ? r.updated_at : null }; }
  async function progressPut(p, game, body) {
    const g = gameOf(game); if (!body.doc || typeof body.doc !== 'object') throw bad('no_doc');
    if (JSON.stringify(body.doc).length > MAX_DOC) throw bad('too_large');
    const r = await db.one('select doc from progress where player_id = $1 and game = $2', [p.id, g.id]);
    const doc = r ? Progress.merge(r.doc, body.doc) : Progress.clean ? Progress.clean(body.doc) : body.doc;
    await db.query(`insert into progress (player_id, game, doc) values ($1, $2, $3) on conflict (player_id, game) do update set doc = excluded.doc, updated_at = now()`, [p.id, g.id, doc]);
    return { game: g.id, doc };
  }
  const inventory = async p => ({ items: await db.query('select item_id as id, source, acquired_at as "acquiredAt" from inventory where player_id = $1 order by acquired_at', [p.id]) });

  // ---- challenges: a finished round as a link; the friend plays the same holes and pins against the sender's ghost ----
  const cOut = (c, from) => ({ id: c.id, game: c.game, key: c.key, summary: c.summary, rankKey: Number(c.rank_key), verified: c.verified, from: from, createdAt: c.created_at });
  function checkRecord(g, rec, inputs) {
    if (!rec || typeof rec !== 'object' || !rec.key) throw bad('no_record', 'The result is missing');
    if (inputs != null && JSON.stringify(inputs).length > 512 * 1024) throw bad('inputs_too_large');
    const why = g.check(rec); if (why.length) throw bad('bad_record', 'That result does not add up');
    let verified = false;
    if (replay[g.id] && Array.isArray(inputs) && inputs.length) { try { const r = replay[g.id].replay(rec, inputs); if (r && !r.matched && !r.error) throw bad('bad_record', 'The replay does not match'); verified = !!(r && r.matched); } catch (e) { if (e.status) throw e; } }
    return { verified, rank_key: Math.max(0, Math.round(g.rankKey(rec))), summary: g.summary(rec).slice(0, 80) };
  }
  async function challengeCreate(p, body) {
    const g = gameOf(body.game);
    const n = await db.one(`select count(*)::int as n from challenges where player_id = $1 and created_at > now() - interval '24 hours'`, [p.id]);
    if (n.n >= MAX_CHALLENGES_DAY) throw new HttpError(429, 'slow_down', 'That is a lot of challenges today. Try again tomorrow.');
    let rec, inputs, s, attemptId = null;
    if (body.attemptId) {
      const a = await db.one(`select * from attempts where id = $1 and player_id = $2 and status in ('submitted','verified')`, [body.attemptId, p.id]);
      if (!a) throw new HttpError(404, 'unknown_attempt', 'That round is not on the server yet');
      const old = await db.one('select * from challenges where attempt_id = $1', [a.id]); if (old) return cOut(old, h.name(p));
      rec = a.record; inputs = a.inputs; attemptId = a.id; s = { verified: a.status === 'verified', rank_key: Number(a.rank_key), summary: a.summary };
    } else { rec = body.record; inputs = body.inputs == null ? null : body.inputs; s = checkRecord(g, rec, inputs); }
    for (let i = 0; i < 5; i++) {
      try { const c = await db.one(`insert into challenges (id, player_id, game, key, attempt_id, record, inputs, rank_key, summary, verified) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning *`,
        [code(8), p.id, g.id, String(rec.key).slice(0, 40), attemptId, rec, inputs == null ? null : JSON.stringify(inputs), s.rank_key, s.summary, s.verified]); return cOut(c, h.name(p)); }
      catch (e) { if (e.code !== '23505') throw e; }
    }
    throw new HttpError(500, 'busy');
  }
  async function challengeLoad(id) {
    const c = await db.one('select c.*, p.handle, p.friend_code from challenges c join players p on p.id = c.player_id where c.id = $1', [String(id).toUpperCase()]);
    if (!c) throw new HttpError(404, 'unknown_challenge', 'That challenge link has expired or never existed');
    return c;
  }
  async function challengeGet(p, id) {
    const c = await challengeLoad(id), g = Games.GAMES[c.game];
    const rows = await db.query(`select r.rank_key, r.summary, r.verified, r.player_id, pl.handle, pl.friend_code from challenge_results r join players pl on pl.id = r.player_id
      where r.challenge_id = $1 order by r.rank_key desc, r.at limit 20`, [c.id]);
    return Object.assign(cOut(c, h.name(c)), { record: c.record, inputs: c.inputs, gameName: g ? g.name : c.game, path: g ? g.path : '/',
      mine: !!p && p.id === c.player_id, replies: rows.map(r => ({ name: h.name(r), summary: r.summary, beat: Number(r.rank_key) > Number(c.rank_key), tied: Number(r.rank_key) === Number(c.rank_key), verified: r.verified, me: !!p && r.player_id === p.id })) });
  }
  async function challengeReply(p, id, body) {
    const c = await challengeLoad(id), g = gameOf(c.game);
    if (p.id === c.player_id) throw bad('own_challenge', 'This is your own challenge');
    const rec = body.record; if (!rec || String(rec.key) !== c.key) throw bad('wrong_round', 'That result is for a different round');
    const s = checkRecord(g, rec, body.inputs);
    await db.query(`insert into challenge_results (challenge_id, player_id, rank_key, summary, verified) values ($1, $2, $3, $4, $5)
      on conflict (challenge_id, player_id) do update set rank_key = greatest(challenge_results.rank_key, excluded.rank_key),
      summary = case when excluded.rank_key > challenge_results.rank_key then excluded.summary else challenge_results.summary end, verified = challenge_results.verified or excluded.verified, at = now()`, [c.id, p.id, s.rank_key, s.summary, s.verified]);
    return { beat: s.rank_key > Number(c.rank_key), tied: s.rank_key === Number(c.rank_key), summary: s.summary, theirs: c.summary, from: h.name(c) };
  }
  async function share(p, body) {
    const g = gameOf(body.game); if (!VIAS.includes(body.via) || !KINDS.includes(body.kind)) throw bad('bad_share');
    await db.query('insert into shares (player_id, game, kind, via, challenge_id) values ($1, $2, $3, $4, $5)', [p ? p.id : null, g.id, body.kind, body.via, body.challengeId ? String(body.challengeId).slice(0, 12) : null]);
    return { ok: true };
  }
  // the page a link preview reads: Open Graph tags per challenge, then the game itself
  async function challengePage(req, id) {
    let c = null; try { c = await challengeLoad(id); } catch (e) { /* unknown: a plain page that still opens the game */ }
    const origin = process.env.SITE_URL || Auth.originOf(req), g = c && Games.GAMES[c.game];
    const esc = s => String(s).replace(/[&<>"']/g, x => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));
    const title = c ? `${h.name(c)} challenges you: ${c.summary}` : 'MM Studios', gameName = g ? g.name : 'MM Studios';
    const desc = c ? `Play the same round in ${gameName} and try to beat it. No sign-up.` : 'Daily sports games from MM Studios.';
    const to = c && g ? `${g.path}?c=${c.id}` : '/', url = `${origin}${g ? g.path : '/'}c/${c ? c.id : ''}`, img = c ? `${origin}/api/v1/challenges/${c.id}/og.png` : `${origin}/og.png`;
    return { html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><meta name="viewport" content="width=device-width,initial-scale=1">
<meta property="og:type" content="website"><meta property="og:site_name" content="MM Studios"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(img)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(img)}">
<link rel="canonical" href="${esc(url)}"><meta http-equiv="refresh" content="0; url=${esc(to)}"></head>
<body style="background:#2a1f1a;color:#f3e9d8;font:16px system-ui,sans-serif;padding:24px"><p><a style="color:#e8772e" href="${esc(to)}">Open ${esc(gameName)}</a></p><script>location.replace(${JSON.stringify(to)})</script></body></html>` };
  }
  async function challengeImage(id) { const c = await challengeLoad(id), g = Games.GAMES[c.game]; return og.challenge({ from: h.name(c), summary: c.summary, game: g ? g.name : c.game, color: og.color(c.game), verified: c.verified, key: c.key }); }

  return { mergePlayers, challengePage, challengeImage, routes: [
    ['GET', /^account$/, async (q) => { const p = await h.auth(q.req, true); return Object.assign(meOut(p), await accountOut(p)); }],
    ['GET', /^account\/config$/, async () => Auth.config()],
    ['POST', /^account\/age$/, async (q) => age(await h.auth(q.req, true), q.body)],
    ['POST', /^account\/link$/, async (q) => link(q.req, await h.auth(q.req, true))],
    ['POST', /^account\/merge$/, async (q) => merge(q.req, await h.auth(q.req, true))],
    ['POST', /^account\/sign-out$/, async (q) => signOut(q.req, await h.auth(q.req, true), h.tokenHash(q.req))],
    ['DELETE', /^account\/logins\/([a-z]+)$/, async (q, m) => unlink(await h.auth(q.req, true), m[1])],
    ['GET', /^players\/me\/export$/, async (q) => exportAll(await h.auth(q.req, true))],
    ['DELETE', /^players\/me$/, async (q) => removeAll(await h.auth(q.req, true))],
    ['GET', /^bests\/([a-z0-9]+)$/, async (q, m) => bestsGet(await h.auth(q.req, true), m[1])],
    ['PUT', /^bests\/([a-z0-9]+)$/, async (q, m) => bestsPut(await h.auth(q.req, true), m[1], q.body)],
    ['GET', /^progress\/([a-z0-9]+)$/, async (q, m) => progressGet(await h.auth(q.req, true), m[1])],
    ['PUT', /^progress\/([a-z0-9]+)$/, async (q, m) => progressPut(await h.auth(q.req, true), m[1], q.body)],
    ['GET', /^inventory$/, async (q) => inventory(await h.auth(q.req, true))],
    ['POST', /^challenges$/, async (q) => challengeCreate(await h.auth(q.req, true), q.body)],
    ['GET', /^challenges\/([A-Za-z0-9]{8})$/, async (q, m) => challengeGet(await h.auth(q.req, false), m[1])],
    ['POST', /^challenges\/([A-Za-z0-9]{8})\/result$/, async (q, m) => challengeReply(await h.auth(q.req, true), m[1], q.body)],
    ['POST', /^shares$/, async (q) => share(await h.auth(q.req, false), q.body)],
  ] };
};
