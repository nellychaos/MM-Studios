// node api/test.js: the client core against the real API and a real Postgres (mmstudios_test), end to end.
// TEST_DATABASE_URL overrides the database. Every run starts from empty tables.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://localhost/mmstudios_test';
process.env.ALLOWED_ORIGINS = 'https://scout-sixes.vercel.app';
const M = require('../core/mm-studios-core.js');
const db = require('./_lib/db.js');
const { server } = require('../dev.js');

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + msg); };
const T = M.dateKey(), Y = M.prevKey(T);
const throwsWith = async (fn, status) => { try { await fn(); return false; } catch (e) { return e.status === status; } };

(async () => {
  await db.query('select 1'); // creates the schema
  await db.query('truncate players, attempts, clubs, club_members, friends cascade');
  const srv = server().listen(0); await new Promise(r => srv.once('listening', r));
  const base = `http://localhost:${srv.address().port}/api/v1`;
  const device = (be) => M.connect({ base, backend: be || M.memoryBackend() });
  const back = (id, mins) => db.query(`update attempts set started_at = now() - interval '${mins} minutes' where player_id = $1`, [id]);
  const smash = (score, o) => Object.assign({ key: T, no: M.daily('smash').pick(T).no, opp: 'steffi', oppName: 'Steffi Grass', surface: 'grass', surfaceLabel: 'Grass',
    won: score[0] > score[1], score, helper: 'Off', stats: { errors: 3 } }, o || {});
  // a point log (0 = your point) with the right counts that ends with the winner's point
  const tb = (a, b) => { const w = a > b ? 0 : 1, log = []; let x = a - (w === 0 ? 1 : 0), y = b - (w === 1 ? 1 : 0); while (x || y) { if (x && (log.length % 2 === 0 || !y)) { log.push(0); x--; } else { log.push(1); y--; } } log.push(w); return log; };
  const rec = (a, b, o) => smash([a, b], Object.assign({ log: tb(a, b) }, o || {}));

  // ---- health and identity ----
  const h = await (await fetch(base + '/health')).json();
  ok(h.ok && h.today === T && h.games.join() === 'sixes,smash', `health: today ${h.today}, games ${h.games.join(', ')}`);
  const A = device(), pA = await A.identity.ensure();
  ok(pA && pA.id && pA.token && pA.friendCode.length === 8 && !pA.handle, 'a new device gets an anonymous player with a friend code and no handle');
  ok(A.identity.name().startsWith('Guest '), 'a player with no handle shows as Guest: ' + A.identity.name());
  ok((await A.identity.setHandle('Ace_Rabbit')).handle === 'Ace_Rabbit', 'a player sets a handle');
  const B = device(); await B.identity.ensure();
  ok(await throwsWith(() => B.identity.setHandle('ace_rabbit'), 409), 'handles are unique ignoring case');
  ok(await throwsWith(() => B.identity.setHandle('MagicMarkets_Fan'), 400), 'brand names are reserved');
  ok(await throwsWith(() => B.identity.setHandle('Steffi_Grass'), 400), 'game cast names are reserved');
  ok(await throwsWith(() => B.identity.setHandle('no spaces!'), 400), 'handles take letters, numbers and _ only');
  await B.identity.setHandle('Baseliner');

  // ---- the ranked daily: first started counts ----
  const SA = M.serverStore({ game: 'smash', conn: A });
  const s1 = await SA.start(T), s2 = await A.request('POST', '/daily/smash/start', { key: T }); // a second start (another tab) is practice
  ok(s1.ranked && s1.online && !s2.ranked && s2.reason === 'already_started', 'the first start is ranked; a second start is practice (already_started)');
  SA.progress(rec(3, 2, { won: false, score: [3, 2] })); await new Promise(r => setTimeout(r, 150));
  const live = await db.one(`select summary, status from attempts where player_id = $1`, [pA.id]);
  ok(live.status === 'started' && /Left early at 3-2/.test(live.summary), 'progress keeps the result as it stands if the player leaves: ' + live.summary);
  await back(pA.id, 3);
  await SA.save(rec(7, 4)); const rA = await SA.result(T);
  ok(rA && rA.status === 'submitted' && rA.rank === 1 && rA.total === 1, `A's 7-4 goes on the board: rank ${rA && rA.rank} of ${rA && rA.total}`);
  ok(M.share.percentileLine(rA) === 'First on the board today.', 'percentile line for the first player: ' + M.share.percentileLine(rA));
  await SA.save(rec(7, 0)); ok(SA.record(T).score.join('-') === '7-4', 'a practice replay never replaces the ranked result');

  const SB = M.serverStore({ game: 'smash', conn: B }); await SB.start(T); await back((B.identity.player()).id, 3);
  await SB.save(rec(7, 5)); const rB = await SB.result(T);
  ok(rB.rank === 2 && rB.total === 2 && rB.percentile === 0, `B's 7-5 ranks 2 of 2 and beats 0%`);
  const C = device(); await C.identity.ensure(); await C.identity.setHandle('Coached'); const SC = M.serverStore({ game: 'smash', conn: C });
  await SC.start(T); await back(C.identity.player().id, 3); await SC.save(rec(9, 7, { helper: 'Coach' })); const rC = await SC.result(T);
  ok(rC.division === 'assisted' && rC.rank === 1 && rC.total === 1, 'a Coach-helper result ranks on the Assisted board, not the Pro board');
  const D = device(); await D.identity.ensure(); const SD = M.serverStore({ game: 'smash', conn: D });
  await SD.start(T); await SD.save(rec(7, 1, { log: [0, 0, 0] })); const rD = await SD.result(T);
  ok(rD.status === 'flagged' && rD.counted === false, 'a score that does not match its point log, finished too fast, is flagged and kept off the board');
  ok(M.share.percentileLine(rD).includes('under review'), 'the flagged player sees: ' + M.share.percentileLine(rD));

  // ---- abandon after 30 minutes ----
  const E = device(); await E.identity.ensure(); await E.identity.setHandle('Leaver'); const SE = M.serverStore({ game: 'smash', conn: E });
  await SE.start(T); SE.progress(rec(2, 5, { won: false, score: [2, 5] })); await new Promise(r => setTimeout(r, 150)); await back(E.identity.player().id, 31);
  const bPro = await A.social.board('smash');
  ok(bPro.division === 'pro' && bPro.rows.map(r => r.name).join() === 'Ace_Rabbit,Baseliner,Leaver', 'Today (Pro): ' + bPro.rows.map(r => `${r.rank}. ${r.name} ${r.summary}`).join(' | '));
  ok(bPro.rows[2].summary === 'Left early at 2-5', 'an attempt left open 30 minutes closes as it stood');
  ok(bPro.me && bPro.me.name === 'Ace_Rabbit' && bPro.me.percentile === 100, 'the board marks your own row and your percentile');
  const bAs = await A.social.board('smash', { division: 'assisted' }); ok(bAs.rows.length === 1 && bAs.rows[0].name === 'Coached', 'Today (Assisted) shows only assisted results');

  // ---- leaving a ranked go ends it at once (decided 2026-10-22) ----
  const L = device(); await L.identity.ensure(); await L.identity.setHandle('Reloader');
  const SL = M.serverStore({ game: 'smash', conn: L }); await SL.start(T); SL.progress(rec(1, 3, { won: false, score: [1, 3] })); await new Promise(r => setTimeout(r, 150));
  const SL2 = M.serverStore({ game: 'smash', conn: L }); // a new page after a reload
  SL2.leave(T); const rL = await SL2.result(T);
  ok(rL && rL.status === 'abandoned' && rL.total >= 4, `leaving ends the go at once on the server: ${rL && rL.status}, rank ${rL && rL.rank} of ${rL && rL.total}`);
  const bL = await A.social.board('smash'); ok(bL.rows.some(r => r.name === 'Reloader' && r.summary === 'Left early at 1-3'), 'the board shows the left go right away: Left early at 1-3');
  ok((await L.request('POST', '/daily/smash/leave', { key: T })).reason === 'not_live', 'leaving twice changes nothing');

  // ---- offline play, then the outbox ----
  const beF = M.memoryBackend(), Fdown = M.connect({ base: 'http://localhost:9/api/v1', backend: beF, timeoutMs: 500 });
  const Fp = await M.connect({ base, backend: beF }).identity.ensure();
  const SF = M.serverStore({ game: 'smash', conn: Fdown }); const sf = await SF.start(T);
  ok(sf.ranked && !sf.online, 'offline: the daily still starts as ranked on the device');
  await SF.save(rec(7, 3)); ok((await SF.result(T)) === null && JSON.parse(beF('mms.outbox')).length === 1, 'offline: the result waits in the outbox');
  const SF2 = M.serverStore({ game: 'smash', conn: M.connect({ base, backend: beF }) }); await SF2.flush();
  const rowF = await db.one('select status, offline from attempts where player_id = $1', [Fp.id]);
  ok(rowF.status === 'submitted' && rowF.offline && JSON.parse(beF('mms.outbox')).length === 0, 'back online: the outbox sends the result, marked offline');

  // ---- friends and clubs ----
  const hist = { replaceState(a, b, u) { hist.url = u; } };
  const got = await B.social.acceptLinks({ href: 'https://x.test' + A.social.link('/smash/') }, hist);
  ok(got.friend && got.friend.name === 'Ace_Rabbit' && hist.url === '/smash/', 'opening a friend link adds the friend and cleans the address');
  const fr = await A.social.friends(); ok(fr.friends.map(f => f.name).join() === 'Baseliner', 'friends work both ways: A sees B');
  const bF = await A.social.board('smash', { scope: 'friends' }); ok(bF.rows.map(r => r.name).join() === 'Ace_Rabbit,Baseliner', 'the Friends board shows you and your friends');
  const club = await A.social.createClub('Tuesday Hitters'); ok(/^[A-Z2-9]{6}$/.test(club.code), 'a club gets a 6-character code: ' + club.code);
  await E.social.joinClub(club.code.toLowerCase());
  const bClub = await A.social.board('smash', { scope: 'club', club: club.code }); ok(bClub.rows.map(r => r.name).join() === 'Ace_Rabbit,Leaver', 'the Club board shows its members');
  ok(await throwsWith(() => A.social.createClub('fuck this'), 400), 'club names go through the word check');
  const viaLink = await C.social.acceptLinks({ href: 'https://x.test/?club=' + club.code }, hist); ok(viaLink.club && viaLink.club.members === 3, 'a club link joins the club');

  // ---- Sixes uses the same platform ----
  const XA = M.serverStore({ game: 'sixes', conn: A }); await XA.start(T); await back(pA.id, 3);
  const six = { key: T, no: M.daily('sixes').pick(T).no, runs: 23, wkts: 1, balls: 12, venueLabel: 'Lords', log: [4, 6, 0, 1, 'W', 6, 0, 2, 0, 4, 0, 0] };
  await XA.save(six); const rX = await XA.result(T); ok(rX.status === 'submitted', 'a Sixes Daily Field result goes on the Sixes board');
  ok(M.share.forGame('sixes', six, { result: rX }).split('\n')[2] === '23 for 1 off 12 balls', 'Sixes share text:\n' + M.share.forGame('sixes', six, { result: rX }));
  ok(M.share.forGame('smash', rec(7, 4), { result: rB }).includes('Won 7-4 \u00B7 helper Off'), 'Smash share text:\n' + M.share.forGame('smash', rec(7, 4), { result: { total: 3, percentile: 50 } }));

  // ---- the replay check: a real Daily Tiebreak and its input log (api/replay-test.js plays it like smash/game.js) ----
  { const { playDaily } = require('./replay-test.js'), honest = playDaily(T);
    const V = device(); await V.identity.ensure(); await V.identity.setHandle('Replayed');
    const SV = M.serverStore({ game: 'smash', conn: V }); await SV.start(T); await back(V.identity.player().id, 10);
    await SV.save(honest.rec, { inputs: honest.inputs, clientVersion: 'test' }); const rv = await SV.result(T);
    const row = await db.one('select status, checks from attempts where player_id = $1', [V.identity.player().id]);
    ok(rv.status === 'verified' && row.checks.replay.matched, `an honest daily is verified by the replay (${honest.rec.score.join('-')}, ${row.checks.replay.cpuMs} ms of CPU)`);
    const bv = await V.social.board('smash', { division: rv.division }); ok(bv.rows.some(r => r.name === 'Replayed' && r.verified), 'the board marks the verified row');
    const X = device(); await X.identity.ensure(); await X.identity.setHandle('Edited');
    const SX = M.serverStore({ game: 'smash', conn: X }); await SX.start(T); await back(X.identity.player().id, 10);
    const forged = JSON.parse(JSON.stringify(honest.rec)); forged.won = true; forged.score = [7, Math.min(5, honest.rec.score[1])]; forged.log = forged.score[0] === 7 ? [...Array(forged.score[1]).fill(1), ...Array(7).fill(0)] : forged.log;
    await SX.save(forged, { inputs: honest.inputs }); const rx = await SX.result(T);
    const rowX = await db.one('select status, checks from attempts where player_id = $1', [X.identity.player().id]);
    ok(rx.status === 'flagged' && rowX.checks.problems.some(p => /does not match the replay/.test(p)), 'an edited score with a real log is flagged: ' + rowX.checks.problems.find(p => /replay/.test(p)));
    const bx = await V.social.board('smash', { division: rx.division }); ok(!bx.rows.some(r => r.name === 'Edited'), 'a flagged result stays off the board'); }

  // ---- the week and the player's overview ----
  const wk = await A.social.week({ game: 'all' }); ok(wk.rows[0].name === 'Ace_Rabbit' && wk.rows[0].points > 100 && wk.rows[0].points <= 200 && wk.max === 1400, `MM Studios week: ${wk.rows.map(r => `${r.name} ${r.points}`).join(', ')} (max ${wk.max})`);
  await db.query(`insert into attempts (game, day, player_id, status, rank_key, summary) values ('smash', $2, $1, 'submitted', 1, 'x'), ('sixes', $3, $1, 'submitted', 1, 'x')`, [pA.id, Y, M.prevKey(Y)]);
  const ov = await A.social.me();
  ok(ov.games.smash.streak === 2 && ov.games.sixes.streak === 1 && ov.studioStreak === 3, `streaks from the server: Smash ${ov.games.smash.streak}, Sixes ${ov.games.sixes.streak}, MM Studios ${ov.studioStreak}`);
  ok(ov.clubs.length === 1 && ov.friends === 1 && ov.games.smash.today.status === 'submitted', 'the overview lists clubs, friends and today per game');

  // ---- recovery, another device, delete ----
  const code = await A.identity.recoveryCode(); ok(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(code), 'a recovery code looks like ' + code.replace(/[A-Z2-9]/g, 'X'));
  const A2 = device(), p2 = await A2.identity.recover(code.toLowerCase());
  ok(p2.id === pA.id && p2.handle === 'Ace_Rabbit', 'the code moves the player to a new device');
  ok(await throwsWith(() => A.social.me(), 401), 'the old device token stops working');
  const SA2 = M.serverStore({ game: 'smash', conn: A2 }); await SA2.sync(T); ok(SA2.record(T) && SA2.record(T).score.join('-') === '7-4', "the new device brings down today's result");
  await D.identity.remove(); ok((await db.query('select 1 from players where id = $1', [pA.id])).length === 1 && D.identity.player() === null, 'a player deletes themself (and only themself)');

  // ---- guards ----
  ok(await throwsWith(() => A2.request('POST', '/daily/smash/start', { key: M.prevKey(Y) }), 409), 'a daily from two days ago cannot start');
  ok(await throwsWith(() => A2.request('GET', '/boards/golf'), 404), 'an unknown game is a 404');
  const pre = await fetch(base + '/health', { method: 'OPTIONS', headers: { origin: 'https://scout-sixes.vercel.app' } });
  ok(pre.status === 204 && pre.headers.get('access-control-allow-origin') === 'https://scout-sixes.vercel.app', 'CORS allows the listed Sixes origin');
  const pre2 = await fetch(base + '/health', { method: 'OPTIONS', headers: { origin: 'https://evil.example' } }); ok(!pre2.headers.get('access-control-allow-origin'), 'CORS refuses other origins');

  srv.close(); await db.end();
  console.log(`\n${pass} passed, ${fail} failed (API, core ${M.VERSION})`);
  process.exitCode = fail ? 1 : 0;
})().catch(async e => { console.error(e); process.exitCode = 1; await db.end(); process.exit(1); });
