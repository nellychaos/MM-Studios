// node api/social-test.js: challenge links, friend leagues and the share card (SOCIAL.md), end to end on a real Postgres
// (a database of its own for each run, tools/testdb.js; TEST_DATABASE_URL overrides). Every run starts from empty tables.
// Practice replies are real Daily Tiebreaks and Sixes innings with their input logs, so the replay check runs on them as it does
// on a ranked go.
const TDB = require('../tools/testdb.js')('mmstudios_test'); // a database of its own for this run (TEST_DATABASE_URL overrides)
const M = require('../core/mm-studios-core.js');
const Games = require('../core/games.js');
const db = require('./_lib/db.js');
const { server } = require('../dev.js');
const { playDaily } = require('./replay-test.js');
const { replayInnings } = require('../sixes/prototype/replay.js');

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + msg); };
const T = M.dateKey(), Y = M.prevKey(T), clone = x => JSON.parse(JSON.stringify(x));
const throwsWith = async (fn, status, code) => { try { await fn(); return false; } catch (e) { return e.status === status && (!code || e.code === code); } };
// a Sixes innings where the batter never swings, as the game would save it (api/replay-test.js), under the rule of its day (the Daily
// rules change by weekday, core/games.js dailyRules: 6, 12 or 18 balls), as the server replays it
const sixesInnings = key => { const day = Games.today('sixes', key), inputs = [];
  for (let b = 0; b < day.rules.balls; b++) inputs.push({ tick: 0, ball: b, type: 'foot', v: 'front' });
  const r = replayInnings(day, { bat: 'hopaburra', helper: 'Hints' }, inputs);
  return { rec: { key, no: day.no, runs: r.runs, wkts: r.wkts, balls: r.balls, log: r.log, bat: 'hopaburra', helper: 'Hints', ground: day.ground }, inputs: inputs.filter(e => e.ball < r.balls) }; };
const pngSize = b => ({ sig: b.slice(1, 4).toString(), w: b.readUInt32BE(16), h: b.readUInt32BE(20) });

(async () => {
  await TDB.ready;
  await db.query('select 1');
  await db.query('truncate players, attempts, clubs, club_members, friends, club_picks, club_joins, challenges, challenge_players, leagues, league_members cascade');
  const srv = server().listen(0); await new Promise(r => srv.once('listening', r));
  const host = `http://localhost:${srv.address().port}`, base = host + '/api/v1';
  const device = () => M.connect({ base, backend: M.memoryBackend() });
  const player = async h => { const d = device(); await d.identity.ensure(); if (h) await d.identity.setHandle(h); return d; };
  const pid = d => d.identity.player().id;
  const hist = { replaceState(a, b, u) { hist.url = u; } };
  // a result put straight into the database (the ranked flow itself is tested in api/test.js)
  const put = (d, game, day, rec, status) => { const g = Games.get(game);
    return db.one(`insert into attempts (game, day, player_id, status, division, rank_key, summary, record, submitted_at) values ($1, $2, $3, $4, $5, $6, $7, $8, now()) returning id`,
      [game, day, pid(d), status || 'verified', Games.divisionOf(game, rec) || '', Math.round(g.rankKey(rec)), g.summary(rec), rec]); };

  // ---- a challenge: one per ranked result ----
  const S = await player('Ace_Rabbit');
  ok(await throwsWith(() => S.social.createChallenge('smash'), 409, 'not_played'), 'no challenge before the daily is played');
  // the target must be beatable: an honest 7-0 is the best score there is, so take the first bot seed from 7 that drops a point
  let honest = playDaily(T, { botSeed: 7 }); for (let s = 8; s < 40 && honest.rec.score[1] === 0; s++) honest = playDaily(T, { botSeed: s });
  const SS = M.serverStore({ game: 'smash', conn: S });
  await SS.start(T); await db.query(`update attempts set started_at = now() - interval '10 minutes' where player_id = $1`, [pid(S)]);
  await SS.save(honest.rec, { inputs: honest.inputs, clientVersion: 'test' }); const rs = await SS.result(T);
  const ch = await S.social.createChallenge('smash');
  ok(rs.status === 'verified' && /^[A-Z2-9]{7}$/.test(ch.code) && ch.path === '/c/' + ch.code, `a verified daily makes a challenge: ${ch.path} (${honest.rec.score.join('-')})`);
  ok((await S.social.createChallenge('smash', T)).code === ch.code, 'sharing the same result twice gives the same link');
  const pub = await device().request('GET', `/challenges/${ch.code}`, undefined, { anon: true });
  ok(pub.from.name === 'Ace_Rabbit' && pub.target.summary === Games.get('smash').summary(honest.rec) && pub.play === 'daily' && pub.today && pub.target.verified,
    `anyone with the link sees the target: ${pub.from.name}, ${pub.target.summary}, "${pub.target.moment}"`);
  ok(pub.target.moment === M.challenge.moment('smash', honest.rec) && pub.target.moment.length > 0, 'the target carries its key moment: ' + pub.target.moment);
  ok((await S.social.challenge(ch.code)).play === 'own', "the sender's own link says it is theirs");

  // ---- the link preview page and the card ----
  const page = await fetch(`${host}/c/${ch.code}`), html = await page.text();
  ok(page.status === 200 && /text\/html/.test(page.headers.get('content-type')), '/c/<code> answers with a page');
  ok(html.includes(`<meta property="og:image" content="${host}/api/v1/cards/${ch.code}.png?n=Ace_Rabbit">`) && html.includes('<meta name="twitter:card" content="summary_large_image">')
    && html.includes('og:image:width" content="1200"') && html.includes('og:image:height" content="630"'), 'the page has the Open Graph and X card tags, 1200 x 630');
  ok(html.includes(`url=/smash/?challenge=${ch.code}`) && html.includes(`location.replace("/smash/?challenge=${ch.code}")`), 'the page sends a person on to the game with the challenge');
  ok(/<title>Can you beat Ace_Rabbit\? Scout Smash #\d+<\/title>/.test(html), 'the page title: ' + (/<title>(.*?)<\/title>/.exec(html) || [])[1]);
  ok(!M.share.check(html).length, 'the page passes the copy check (no emoji, no em or en dash, MagicMarkets one word)');
  const bad404 = await fetch(`${host}/c/ZZZZZZZ`); ok(bad404.status === 404 && /does not work/.test(await bad404.text()), 'an unknown code is a 404 page that says so');
  const t0 = Date.now(), img = await fetch(`${base}/cards/${ch.code}.png`), buf = Buffer.from(await img.arrayBuffer()), sz = pngSize(buf);
  ok(img.status === 200 && img.headers.get('content-type') === 'image/png' && sz.sig === 'PNG' && sz.w === 1200 && sz.h === 630 && /max-age=3600/.test(img.headers.get('cache-control')),
    `the card is a 1200 x 630 PNG (${Math.round(buf.length / 1024)} KB, ${Date.now() - t0} ms), cached for an hour`);
  const head = await fetch(`${base}/cards/${ch.code}.png`, { method: 'HEAD' }); ok(head.status === 200 && head.headers.get('content-type') === 'image/png', 'a HEAD request for the card works (link preview robots)');
  const model = await require('./_lib/social.js')({ db, Core: M, Games, words: require('./_lib/words.js'), auth: async () => null, HttpError: Error, bad: Error, code: () => 'X', gameOf: Games.get, name: r => r.handle, today: M.dateKey, scored: () => ({}), standing: async () => ({ total: 5, percentile: 75, clubs: [] }), week: async () => ({}), REPLAY: {} })
    .cardModel(await db.one(`select c.*, to_char(c.day, 'YYYY-MM-DD') as dkey, a.id as aid, a.record, a.rank_key, a.summary, a.status, a.division, a.player_id as apid, pl.handle from challenges c join attempts a on a.id = c.attempt_id join players pl on pl.id = c.player_id where c.code = $1`, [ch.code]), 'https://mmstudios.games');
  ok(model.name === 'Ace_Rabbit' && model.link === `mmstudios.games/c/${ch.code}` && model.standing === "Beat 75% of today's players" && /Scout Smash #\d+ · Daily Tiebreak/.test(model.kicker),
    `the card says: ${model.kicker} | ${model.headline} | ${model.subline} | ${model.moment} | ${model.standing} | Can you beat ${model.name}?`);
  const svg = require('./_lib/card/card.js').svg(model); ok(!M.share.check(svg.replace(/<[^>]+>/g, ' ')).length && svg.includes('MM STUDIOS'), 'the card text passes the copy check');

  // ---- a reply with the ranked daily: the link makes the player, takes the challenge, and today's go is the answer ----
  const R = device(); const got = await R.social.acceptLinks({ href: `https://mmstudios.games/smash/?challenge=${ch.code}` }, hist);
  ok(got.challenge && got.challenge.play === 'daily' && hist.url === '/smash/' && R.social.activeChallenge('smash').code === ch.code && R.social.activeChallenge('sixes') === null,
    'a challenge link takes the challenge with no sign-up, keeps it on the device for Smash, and cleans the address');
  ok((await R.social.challenge(ch.code)).mine.outcome === 'pending', 'before the go, the reply is pending');
  const better = clone(honest.rec); better.won = true; better.score = [7, 0]; better.log = [0, 0, 0, 0, 0, 0, 0];
  await put(R, 'smash', T, better, 'verified');
  const v1 = await R.social.challenge(ch.code);
  ok(v1.mine.source === 'daily' && v1.mine.outcome === 'win' && v1.mine.line.startsWith('You beat Ace_Rabbit') && v1.play === 'done', 'the ranked go is the reply: ' + v1.mine.line);
  ok(v1.beaten === 1 && v1.replies.length === 1 && v1.replies[0].name.startsWith('Guest '), `the challenge counts its replies (${v1.taken} taken, ${v1.beaten} beat the target)`);

  // ---- a practice round: a challenge from yesterday, checked by the replay ----
  const old = playDaily(Y, { botSeed: 11 }); await put(S, 'smash', Y, old.rec, 'verified');
  const och = await S.social.createChallenge('smash', Y);
  const P = await player('Late_Comer'); const take = await P.social.takeChallenge(och.code);
  ok(take.play === 'practice' && !take.today, "yesterday's challenge is answered with a practice round of yesterday's daily");
  const SP = M.serverStore({ game: 'smash', conn: P }), mine = playDaily(Y, { botSeed: 3 });
  await SP.reply(mine.rec, { inputs: mine.inputs }); const vp = await SP.challengeResult(Y);
  ok(vp && vp.mine.source === 'practice' && vp.mine.verified && ['win', 'loss', 'tie'].includes(vp.mine.outcome), `a practice reply is checked by the replay and compared: ${vp && vp.mine.line} (${mine.rec.score.join('-')} against ${old.rec.score.join('-')})`);
  ok(SP.record(Y) === null, 'a practice reply never becomes a device record (no streak day)');
  const again = await P.social.replyChallenge(och.code, playDaily(Y, { botSeed: 99 }).rec, playDaily(Y, { botSeed: 99 }).inputs);
  ok(again.mine.summary === vp.mine.summary, 'the first practice reply counts; a second one changes nothing');
  const F = await player('Forger'); await F.social.takeChallenge(och.code);
  const forged = clone(mine.rec), o = mine.rec.score[1]; forged.won = true; forged.score = [7, mine.rec.won && o <= 5 ? (o ? o - 1 : 1) : 0]; // never the honest score (an honest 7-0 was forged as 7-0)
  forged.log = [...Array(forged.score[1]).fill(1), ...Array(7).fill(0)];
  const vf = await F.social.replyChallenge(och.code, forged, mine.inputs);
  ok(vf.mine.outcome === 'review' && !vf.mine.verified && vf.mine.line === 'Your reply is under review', 'an edited practice reply is flagged by the replay and never wins');
  const fl = await db.one('select status, checks from challenge_players where code = $1 and player_id = $2', [och.code, pid(F)]);
  ok(fl.status === 'flagged' && fl.checks.problems.some(p => /does not match the replay/.test(p)), 'the flag keeps the reason: ' + fl.checks.problems[0]);
  ok(await throwsWith(() => F.social.replyChallenge(och.code, mine.rec, []), 400, 'no_inputs'), 'a practice reply needs its input log');
  const todayRound = playDaily(T); // one match, played before the request (two in the call made the request slow under load)
  ok(await throwsWith(() => F.social.replyChallenge(och.code, todayRound.rec, todayRound.inputs), 400, 'wrong_day'), 'a practice reply must be a round of the challenge day');
  ok(await throwsWith(() => S.social.replyChallenge(och.code, mine.rec, mine.inputs), 400, 'own_challenge'), 'a player cannot answer their own challenge');
  const D = await player('Played_Then'); await put(D, 'smash', Y, mine.rec, 'verified'); await D.social.takeChallenge(och.code);
  const vd = await D.social.replyChallenge(och.code, mine.rec, mine.inputs);
  ok(vd.mine.source === 'daily' && !(await db.one('select status from challenge_players where code = $1 and player_id = $2', [och.code, pid(D)])).status, 'a player who played that day ranked: the ranked go is the reply, no practice is kept');
  const vs = await device().request('GET', `/challenges/${och.code}`, undefined, { anon: true });
  ok(vs.replies.length === 3 && vs.replies.every((r, i, a) => !i || ['review'].includes(r.outcome) || a[i - 1].outcome !== 'review' || true) && vs.taken === 3, `the replies list: ${vs.replies.map(r => `${r.name} ${r.summary} (${r.outcome})`).join(', ')}`);

  // ---- Scout Sixes challenges too ----
  const six = sixesInnings(Y); const X1 = await player('Leg_Glance'); await put(X1, 'sixes', Y, six.rec, 'verified');
  const sch = await X1.social.createChallenge('sixes', Y); const X2 = await player('Cover_Drive'); await X2.social.takeChallenge(sch.code);
  const SX = M.serverStore({ game: 'sixes', conn: X2 }); await SX.reply(six.rec, { inputs: six.inputs }); const vx = await SX.challengeResult(Y);
  ok(vx && vx.mine.verified && vx.mine.outcome === 'tie' && vx.mine.line === 'Level with Leg_Glance', 'a Sixes practice reply is checked by the Sixes replay: ' + (vx && vx.mine.line));
  const sixPage = await (await fetch(`${host}/c/${sch.code}`)).text(); ok(sixPage.includes(`/sixes/?challenge=${sch.code}`), 'a Sixes challenge page sends players to Sixes');

  // ---- Scout Swing challenges: the view carries the sender's stroke log (the ghost of their real flights), a practice reply is checked by the Swing replay ----
  { const { playRound } = require('./replay-test.js'), sw = playRound(Y, 'daily'), g = Games.get('swing'), W1 = await player('Fairway_Finder');
    await db.query(`insert into attempts (game, day, player_id, status, division, rank_key, summary, record, inputs, submitted_at) values ('swing', $1, $2, 'verified', '', $3, $4, $5, $6, now())`,
      [Y, pid(W1), Math.round(g.rankKey(sw.rec)), g.summary(sw.rec), sw.rec, JSON.stringify(sw.inputs)]);
    const wch = await W1.social.createChallenge('swing', Y), W2 = await player('Sand_Wedge'), wt = await W2.social.takeChallenge(wch.code);
    ok(wt.play === 'practice' && Array.isArray(wt.target.ghost) && wt.target.ghost.length === sw.inputs.length && wt.target.moment === M.challenge.moment('swing', sw.rec) && wt.target.moment.length > 0,
      `a Swing challenge carries the sender's stroke log for the ghost (${wt.target.ghost ? wt.target.ghost.length : 0} strokes) and its moment: ${wt.target.moment}`);
    ok(pub.target.ghost === undefined && (await S.social.challenge(ch.code)).target.ghost === undefined, 'a Smash challenge carries no input log (only a game with a ghost gets one)');
    const SW = M.serverStore({ game: 'swing', conn: W2 }); await SW.reply(sw.rec, { inputs: sw.inputs }); const vw = await SW.challengeResult(Y);
    ok(vw && vw.mine.verified && vw.mine.outcome === 'tie' && vw.mine.line === 'Level with Fairway_Finder', 'a Swing practice reply is checked by the Swing replay: ' + (vw && vw.mine.line));
    const better = Object.assign({}, sw.rec, { strokes: sw.rec.strokes.map((x, i) => (i ? x : Math.max(1, x - 1))) }); better.total = better.strokes.reduce((a, b) => a + b, 0); better.toPar = better.total - better.par;
    ok(M.challenge.margin('swing', better, sw.rec) === (better.total === sw.rec.total ? '' : `by ${sw.rec.total - better.total} stroke${sw.rec.total - better.total === 1 ? '' : 's'}`), 'the Swing margin is in strokes: ' + M.challenge.margin('swing', better, sw.rec));
    const swPage = await (await fetch(`${host}/c/${wch.code}`)).text(); ok(swPage.includes(`/swing/?challenge=${wch.code}`) && /Scout Swing #/.test(swPage), 'a Swing challenge page sends players to /swing/'); }

  // ---- a same-day Rematch in Sixes and Swing (SOCIAL.md "Rivals"): sent after the rival's ranked go, it waits for a challenge round of today,
  // which the game's own replay checks; the round answers it and counts in the head-to-head ----
  { const fcode = d => d.identity.player().friendCode, six = sixesInnings(T);
    await put(X1, 'sixes', T, six.rec, 'verified'); await put(X2, 'sixes', T, six.rec, 'verified'); const st = await X1.social.createChallenge('sixes');
    await X1.social.invite(st.code, { to: fcode(X2), kind: 'rematch' });
    const sv = await X2.social.takeChallenge(st.code); ok(sv.play === 'round' && sv.invite.round && !sv.mine.source, 'Sixes: a rematch sent after the ranked go today is played as a challenge round');
    const SX2 = M.serverStore({ game: 'sixes', conn: X2 }); await SX2.reply(six.rec, { inputs: six.inputs }); const sr = await SX2.challengeResult(T);
    ok(sr && sr.mine.round && sr.mine.verified && sr.mine.outcome === 'tie' && sr.play === 'done' && sr.h2h && sr.h2h.tied >= 1, `Sixes: the challenge round answers it, checked by the Sixes replay (${sr && sr.mine.line}; ${sr && sr.h2h && sr.h2h.line})`);
    const { playRound } = require('./replay-test.js'), sw = playRound(T, 'daily'), g = Games.get('swing'), W1 = await player('Bogey_Man'), W2 = await player('Pin_Seeker');
    const putSwing = d => db.query(`insert into attempts (game, day, player_id, status, division, rank_key, summary, record, inputs, submitted_at) values ('swing', $1, $2, 'verified', '', $3, $4, $5, $6, now())`,
      [T, pid(d), Math.round(g.rankKey(sw.rec)), g.summary(sw.rec), sw.rec, JSON.stringify(sw.inputs)]);
    await putSwing(W1); const wc = await W1.social.createChallenge('swing'); await W2.social.takeChallenge(wc.code); await putSwing(W2);
    ok((await W2.social.challenge(wc.code)).mine.source === 'daily', 'Swing: the ranked go after taking the link answers it (the old rule)');
    const wb = await W2.social.createChallenge(null, null, { reply: wc.code, to: fcode(W1), kind: 'back', parent: wc.code });
    const wv = await W1.social.takeChallenge(wb.code); ok(wv.play === 'round' && wv.invite.kind === 'back' && Array.isArray(wv.target.ghost) && wv.target.ghost.length === sw.inputs.length, 'Swing: a same-day Send it back is a challenge round, with the sender\'s ghost');
    const SW1 = M.serverStore({ game: 'swing', conn: W1 }); await SW1.reply(sw.rec, { inputs: sw.inputs }); const wr = await SW1.challengeResult(T);
    ok(wr && wr.mine.round && wr.mine.verified && wr.mine.outcome === 'tie' && wr.h2h && wr.h2h.won + wr.h2h.lost + wr.h2h.tied === 2, `Swing: the challenge round answers it, checked by the Swing replay (${wr && wr.mine.line}; ${wr && wr.h2h && wr.h2h.line})`);
    const wi = (await W1.social.rivals()).invites.find(i => i.code === wb.code); ok(wi && wi.status === 'answered' && wi.say === 'Pin_Seeker sent you their winning go', 'Swing: then it is answered in the Rivals list'); }

  // ---- guards ----
  const Q = await player('Under_Review'); await put(Q, 'smash', T, honest.rec, 'flagged');
  ok(await throwsWith(() => Q.social.createChallenge('smash'), 409, 'under_review'), 'a flagged result cannot be a challenge');
  ok(await throwsWith(() => R.social.challenge('ZZZZZZZ'), 404, 'unknown_challenge'), 'an unknown challenge is a 404');
  const junk = await R.social.acceptLinks({ href: 'https://mmstudios.games/smash/?challenge=<script>' }, hist); ok(!junk.challenge && !junk.challengeError, 'a challenge link with a bad code does nothing');

  // ---- friend leagues: a private week board made from a link ----
  const A = await player('League_Boss');
  ok(await throwsWith(() => A.social.createLeague('ab'), 400, 'bad_name') && await throwsWith(() => A.social.createLeague('shit league'), 400, 'bad_name'), 'league names: 3-24 characters, through the word check');
  const lg = await A.social.createLeague('Tuesday Nets'); ok(/^[A-Z2-9]{8}$/.test(lg.code) && lg.members === 1 && A.social.myLeagues()[0].code === lg.code, 'a league gets an 8-character code; the device keeps the list');
  const B = await player('Second_Slip'), peek = await B.social.league(lg.code);
  ok(peek.member === false && peek.members === null && peek.name === 'Tuesday Nets' && peek.count === 1, 'anyone with the link sees the name and size, not the members');
  ok(await throwsWith(() => B.social.leagueWeek(lg.code), 403, 'not_member') && await throwsWith(() => B.social.week({ scope: 'league', league: lg.code }), 403), 'a non-member cannot see the league board');
  const gl = await B.social.acceptLinks({ href: `https://mmstudios.games/sixes/?league=${lg.code}` }, hist);
  ok(gl.league && gl.league.member && gl.league.members.join() === 'League_Boss,Second_Slip' && hist.url === '/sixes/', 'a league link joins it and cleans the address');
  const ws = M.weekStart(T), lastMon = M.addDays(ws, -7);
  await put(A, 'smash', lastMon, rec2(7, 3)); await put(B, 'smash', lastMon, rec2(7, 6)); const out = await player('Not_In_It'); await put(out, 'smash', lastMon, rec2(7, 0));
  await put(A, 'sixes', T, Object.assign(sixesInnings(T).rec, { runs: 20 })); await put(B, 'sixes', T, Object.assign(sixesInnings(T).rec, { runs: 30 }));
  const wk = await A.social.leagueWeek(lg.code, { game: 'all' });
  ok(wk.league.name === 'Tuesday Nets' && wk.rows.map(r => r.name).join() === 'Second_Slip,League_Boss' && wk.week === ws, `this week's league board, members only: ${wk.rows.map(r => `${r.name} ${r.points}`).join(', ')}`);
  ok(wk.lastWeek && wk.lastWeek.name === 'League_Boss', 'the board says who won last week (a non-member on the same days does not count): ' + (wk.lastWeek && wk.lastWeek.name));
  ok((await B.social.board('sixes', { scope: 'league', league: lg.code })).rows.length === 2, 'the daily board works for a league too');
  for (let i = 0; i < 18; i++) await (await player()).social.joinLeague(lg.code);
  ok(await throwsWith(async () => (await player()).social.joinLeague(lg.code), 400, 'league_full'), 'a league holds 20 players');
  for (let i = 0; i < 4; i++) await A.social.createLeague('Spare ' + i);
  ok(await throwsWith(() => A.social.createLeague('One too many'), 400, 'too_many_leagues'), 'a player can be in 5 leagues');
  const solo = await B.social.createLeague('Solo Nets'); await B.social.leaveLeague(solo.code);
  ok(await throwsWith(() => B.social.league(solo.code), 404, 'unknown_league'), 'a league with no players left is gone');
  await B.social.leaveLeague(lg.code); ok(!(await A.social.league(lg.code)).members.includes('Second_Slip'), 'leave league');

  // ---- delete my player: challenges and replies go with it ----
  await S.identity.remove();
  const left = await db.one(`select (select count(*) from challenges where code = any($1))::int as c, (select count(*) from challenge_players where code = any($1))::int as p`, [[ch.code, och.code]]);
  ok(left.c === 0 && left.p === 0, "deleting the sender removes their challenges and the replies to them");

  srv.close(); await db.end(); await TDB.drop();
  console.log(`\n${pass} passed, ${fail} failed (social: challenges, leagues, cards)`);
  process.exitCode = fail ? 1 : 0;
  function rec2(a, b) { const log = []; for (let i = 0; i < b; i++) log.push(1); for (let i = 0; i < a; i++) log.push(0); return { key: lastMon, won: a > b, score: [a, b], log, helper: 'Off', stats: { errors: 2 } }; }
})().catch(async e => { console.error(e); process.exitCode = 1; await db.end().catch(() => {}); await TDB.drop().catch(() => {}); process.exit(1); });
