// node api/rivals-test.js: rivals, rematch, send it back, challenges from any round, the rival league, and the week and month boards
// (SOCIAL.md "Rivals"; docs/systems-design.md 3.2 and 5a). End to end on a real Postgres, a database of its own for each run
// (tools/testdb.js; TEST_DATABASE_URL overrides). Rounds are real Daily Tiebreaks with their input logs, so the replay check runs on them.
const TDB = require('../tools/testdb.js')('mmstudios_rivals');
const M = require('../core/mm-studios-core.js');
const Games = require('../core/games.js');
const db = require('./_lib/db.js');
const { server } = require('../dev.js');
const { playDaily } = require('./replay-test.js');

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + msg); };
const T = M.dateKey(), Y = M.prevKey(T), Y2 = M.prevKey(Y), clone = x => JSON.parse(JSON.stringify(x));
const throwsWith = async (fn, status, code) => { try { await fn(); return false; } catch (e) { return e.status === status && (!code || e.code === code); } };

(async () => {
  await TDB.ready;
  await db.query('select 1');
  const srv = server().listen(0); await new Promise(r => srv.once('listening', r));
  const host = `http://localhost:${srv.address().port}`, base = host + '/api/v1';
  const device = () => M.connect({ base, backend: M.memoryBackend() });
  const player = async h => { const d = device(); await d.identity.ensure(); if (h) await d.identity.setHandle(h); return d; };
  const pid = d => d.identity.player().id, fc = d => d.identity.player().friendCode;
  // a result put straight into the database (the ranked flow itself is tested in api/test.js)
  const put = (d, game, day, rec, status) => { const g = Games.get(game);
    return db.one(`insert into attempts (game, day, player_id, status, division, rank_key, summary, record, submitted_at) values ($1, $2, $3, $4, $5, $6, $7, $8, now()) returning id`,
      [game, day, pid(d), status || 'verified', Games.divisionOf(game, rec) || '', Math.round(g.rankKey(rec)), g.summary(rec), rec]); };
  const tb = (a, b, key) => { const w = a > b ? 0 : 1, log = []; let x = a - (w === 0 ? 1 : 0), y = b - (w === 1 ? 1 : 0); while (x || y) { if (x && (log.length % 2 === 0 || !y)) { log.push(0); x--; } else { log.push(1); y--; } } log.push(w);
    return { key, no: M.daily('smash').pick(key).no, won: a > b, score: [a, b], log, helper: 'Off', stats: { errors: 2 }, oppName: 'X', surfaceLabel: 'Grass' }; };

  // ---- the migration: 005 on top of 001-004 ----
  const mig = (await db.query('select id from schema_migrations order by id')).map(r => r.id);
  ok(mig.join() === '001_init,002_open_clubs,003_social,004_reports,005_rivals,006_rewards', 'migrations in order: ' + mig.join(', '));
  const cols = (await db.query(`select table_name, column_name, is_nullable from information_schema.columns where (table_name = 'challenges' and column_name in ('attempt_id', 'round_id')) or (table_name = 'challenge_players' and column_name = 'round_id') order by 1, 2`));
  ok(cols.map(c => `${c.table_name}.${c.column_name}:${c.is_nullable}`).join() === 'challenge_players.round_id:YES,challenges.attempt_id:YES,challenges.round_id:YES', '005 adds round_id columns and lets a challenge have no ranked attempt');
  ok(await db.query(`insert into challenges (code, game, day, player_id) values ('ZZZZZZZ', 'smash', $1, (select id from players limit 1))`, [T]).then(() => false, e => e.code === '23514' || e.code === '23502'), 'a challenge needs exactly one target (the check constraint)');

  // ---- rivals: a challenge makes them, both ways ----
  const A = await player('Ace_Rabbit'), B = await player('Baseliner'), C = await player('Cover_Drive'), N = await player('Not_A_Rival');
  await put(A, 'smash', T, tb(7, 3, T)); await put(B, 'smash', T, tb(7, 5, T)); await put(C, 'smash', T, tb(7, 1, T)); await put(N, 'smash', T, tb(7, 0, T));
  ok((await A.social.rivals()).rivals.length === 0, 'a new player has no rivals');
  const chA = await A.social.createChallenge('smash');
  await B.social.takeChallenge(chA.code); await C.social.takeChallenge(chA.code);
  const ra = await A.social.rivals(), rb = await B.social.rivals();
  ok(ra.rivals.map(r => r.name).sort().join() === 'Baseliner,Cover_Drive' && rb.rivals.map(r => r.name).join() === 'Ace_Rabbit', 'taking a challenge makes rivals both ways, no friend request: ' + ra.rivals.map(r => r.name).join(', '));
  const vsB = ra.rivals.find(r => r.name === 'Baseliner'), vsC = ra.rivals.find(r => r.name === 'Cover_Drive');
  ok(vsB.won === 1 && vsB.lost === 0 && vsB.line === 'You lead 1-0' && vsC.lost === 1 && vsC.line === 'Cover_Drive leads 1-0', `the head-to-head counts a day both played: ${vsB.name} ${vsB.line}, ${vsC.name} ${vsC.line}`);
  ok(rb.rivals[0].line === 'Ace_Rabbit leads 1-0' && rb.rivals[0].code === fc(A), 'the record reads the same from the other side, with the rival code');

  // ---- today against your rivals ----
  const td = await A.social.rivalsToday('smash');
  ok(td.total === 2 && td.beaten === 1 && td.line === 'You beat 1 of your 2 rivals today' && !td.rows.some(r => r.name === 'Not_A_Rival'), 'the result line: ' + td.line);
  ok((await A.social.rivalsToday('sixes')).line === '', 'no line in a game the player has not played today');

  // ---- a challenge from a practice round, and from an archive round ----
  const P = await player('Practice_Pro'), round = playDaily(Y, { botSeed: 5 });
  const pc = await P.social.createChallenge('smash', null, { round: { record: round.rec, inputs: round.inputs } });
  const pv = await device().request('GET', `/challenges/${pc.code}`, undefined, { anon: true });
  ok(/^[A-Z2-9]{7}$/.test(pc.code) && pc.day === Y && pv.target.practice && pv.target.verified && pv.from.name === 'Practice_Pro', `a practice round of yesterday is a challenge, checked by the replay (${round.rec.score.join('-')})`);
  ok((await P.social.createChallenge('smash', null, { round: { record: round.rec, inputs: round.inputs } })).code !== pc.code, 'each round is its own challenge');
  const page = await (await fetch(`${host}/c/${pc.code}`)).text();
  ok(page.includes('og:image') && page.includes(`/smash/?challenge=${pc.code}`), 'a round challenge has the same link page');
  const model = await (await fetch(`${base}/cards/${pc.code}.png`)); ok(model.status === 200 && model.headers.get('content-type') === 'image/png', 'a round challenge has a card');
  const arc = playDaily(Y2, { botSeed: 6 }), ac = await P.social.createChallenge('smash', null, { round: { record: arc.rec, inputs: arc.inputs } });
  ok(ac.day === Y2, 'an archive round (two days ago) is a challenge too');
  const forged = clone(round.rec); forged.won = true; forged.score = [7, 0]; forged.log = [0, 0, 0, 0, 0, 0, 0];
  ok(await throwsWith(() => P.social.createChallenge('smash', null, { round: { record: forged, inputs: round.inputs } }), 409, 'under_review'), 'an edited round is flagged by the replay and is no challenge');
  ok(await throwsWith(() => P.social.createChallenge('smash', null, { round: { record: round.rec, inputs: [] } }), 400, 'no_inputs'), 'a round needs its input log');
  const fut = clone(round.rec); fut.key = M.addDays(T, 1); ok(await throwsWith(() => P.social.createChallenge('smash', null, { round: { record: fut, inputs: round.inputs } }), 400, 'wrong_day'), 'a round of a future day is refused');
  const flaggedRows = await db.one(`select count(*)::int as n from rounds where status = 'flagged'`); ok(flaggedRows.n === 1, 'the flagged round is kept with its reason, for review');

  // ---- a practice reply, then a rematch, then send it back ----
  const yA = playDaily(Y, { botSeed: 7 }); await put(A, 'smash', Y, yA.rec, 'verified'); const chY = await A.social.createChallenge('smash', Y);
  await B.social.takeChallenge(chY.code); const SB = M.serverStore({ game: 'smash', conn: B }), yB = playDaily(Y, { botSeed: 8 });
  await SB.reply(yB.rec, { inputs: yB.inputs }); const vb = await SB.challengeResult(Y);
  ok(vb && vb.mine.source === 'practice' && vb.mine.verified && SB.lastRound(Y).inputs.length === yB.inputs.length, `B answers with a practice round (${vb && vb.mine.line}); the round stays in the page for a challenge`);
  const kept = await db.one('select round_id from challenge_players where code = $1 and player_id = $2', [chY.code, pid(B)]); ok(!!kept.round_id, 'the practice reply keeps its round (input log), so it can be sent back');
  // the rematch: the next round of that day goes to A as a challenge
  B.social.startRematch(vb); ok(B.social.rematchFor('smash', Y).to === fc(A) && B.social.activeChallenge('smash').code === chY.code, 'Rematch keeps the challenge day and names the rival');
  const yB2 = playDaily(Y, { botSeed: 9 }); await SB.reply(yB2.rec, { inputs: yB2.inputs }); const rm = await SB.rematchResult(Y);
  ok(rm && rm.code && rm.sentTo === 'Ace_Rabbit' && rm.toName === 'Ace_Rabbit' && B.social.rematchFor('smash', Y) === null, `the rematch round is a challenge sent to Ace_Rabbit (${rm && rm.code})`);
  const inv = await A.social.rivals();
  const waiting = inv.invites.find(i => i.code === rm.code);
  ok(waiting && waiting.kind === 'rematch' && waiting.from === 'Baseliner' && waiting.game === 'smash' && waiting.day === Y && waiting.status === 'waiting' && waiting.round && waiting.say === 'Baseliner sent you a rematch',
    `the rematch is in A's Rivals list, no link needed. A's ranked go that day came before it, so it waits for a challenge round: "${waiting && waiting.say}"`);
  ok((await A.social.challenge(rm.code)).invite.kind === 'rematch', 'the challenge view says it was sent to the reader as a rematch');
  // A plays the round (a practice round of that day, replay-checked): it answers the rematch
  const SA = M.serverStore({ game: 'smash', conn: A }), tk = await A.social.takeChallenge(rm.code), yA2 = playDaily(Y, { botSeed: 10 });
  ok(tk.play === 'practice' && tk.invite.round && !tk.mine.source, 'an earlier day: the rematch is played as a practice round of that day, not answered by the ranked go');
  await SA.reply(yA2.rec, { inputs: yA2.inputs }); const va = await SA.challengeResult(Y);
  ok(va && va.mine.source === 'practice' && va.mine.round && va.mine.verified && va.play === 'done' && va.h2h && /Baseliner|You lead|Level/.test(va.h2h.line), `A's round answers the rematch, with the head-to-head: ${va && va.mine.line}; ${va && va.h2h && va.h2h.line}`);
  ok((await A.social.rivals()).invites.find(i => i.code === rm.code).status === 'answered', 'then the rematch is answered in the Rivals list');
  // a challenge that still waits: A sends yesterday's challenge to C, who has not played yesterday
  const sent = await A.social.invite(chY.code, { to: fc(C), kind: 'rematch' }), wc = (await C.social.rivals()).invites.find(i => i.code === chY.code);
  ok(sent.to === 'Cover_Drive' && wc && wc.status === 'waiting' && wc.from === 'Ace_Rabbit', 'a challenge sent to a rival who has not played that day waits for them');
  const SC = M.serverStore({ game: 'smash', conn: C }), yC = playDaily(Y, { botSeed: 12 }); await C.social.takeChallenge(chY.code); await SC.reply(yC.rec, { inputs: yC.inputs });
  const wc2 = (await C.social.rivals()).invites.find(i => i.code === chY.code);
  ok(wc2 && wc2.status === 'answered' && wc2.line.length > 0, 'after the round it is answered, with the head-to-head: ' + (wc2 && wc2.line));
  // send it back: B beat? make sure of a win by sending back from C, who beat A today
  const vC = await C.social.challenge(chA.code); ok(vC.mine.outcome === 'win', 'C beat A today (7-1 against 7-3)');
  const back = await C.social.createChallenge(null, null, { reply: chA.code, to: vC.from.code, kind: 'back', parent: chA.code });
  ok(back.sentTo === 'Ace_Rabbit' && (await A.social.rivals()).invites.some(i => i.code === back.code && i.kind === 'back' && i.status === 'waiting' && i.round && i.say === 'Cover_Drive sent you their winning go'),
    'Send it back: C\'s winning go goes to A as a challenge. A played today before it, so it waits for A\'s challenge round');
  ok((await A.social.takeChallenge(back.code)).play === 'round', 'today, the reader of a challenge sent after their ranked go gets a challenge round (play: round)');
  ok((await C.social.createChallenge('smash')).code === back.code, 'sending back a ranked go uses the go\'s own challenge (one per go)');
  const backP = await B.social.createChallenge(null, null, { reply: chY.code, to: fc(A), kind: 'back', parent: chY.code });
  ok((await A.social.challenge(backP.code)).target.practice, 'a practice reply is sent back as a round challenge');
  ok(await throwsWith(() => N.social.createChallenge(null, null, { reply: chY.code }), 409, 'not_played'), 'no send back without a reply');

  // ---- a same-day Send it back and Rematch (SOCIAL.md "Rivals"): a ranked go made before the invite never answers it ----
  const F = await player('Bogey_Man'), H = await player('Hazard_Henry'), SF = M.serverStore({ game: 'smash', conn: F }), SH = M.serverStore({ game: 'smash', conn: H });
  await put(F, 'smash', T, tb(7, 3, T)); const chF = await F.social.createChallenge('smash');
  await H.social.takeChallenge(chF.code); await put(H, 'smash', T, tb(7, 1, T));
  const vH = await H.social.challenge(chF.code);
  ok(vH.mine.source === 'daily' && vH.mine.outcome === 'win' && vH.play === 'done', 'the old rule: H took the link, then played; H\'s ranked go answers it');
  const hb = await H.social.createChallenge(null, null, { reply: chF.code, to: fc(F), kind: 'back', parent: chF.code });
  const fw = (await F.social.rivals()).invites.find(i => i.code === hb.code);
  ok(fw && fw.status === 'waiting' && fw.round && fw.say === 'Hazard_Henry sent you their winning go', `F's ranked go came first, so H's send-back waits in F's Rivals list: "${fw && fw.say}"`);
  const fv = await F.social.takeChallenge(hb.code);
  ok(fv.play === 'round' && fv.invite.kind === 'back' && fv.invite.round && !fv.mine.source && F.social.activeChallenge('smash').round === true, 'F opens it: play a challenge round (no answer yet; the device keeps the round flag)');
  const fr = playDaily(T, { botSeed: 21 }); await SF.reply(fr.rec, { inputs: fr.inputs }); const fres = await SF.challengeResult(T);
  ok(fres && fres.mine.source === 'practice' && fres.mine.round && fres.mine.verified && fres.play === 'done' && fres.h2h && fres.h2h.won + fres.h2h.lost + fres.h2h.tied === 2,
    `F's challenge round answers it (${fres && fres.mine.line}); the head-to-head counts it as a game of its own: ${fres && fres.h2h && fres.h2h.line}`);
  const fr2 = playDaily(T, { botSeed: 22 }); await SF.reply(fr2.rec, { inputs: fr2.inputs });
  ok((await F.social.challenge(hb.code)).mine.summary === fres.mine.summary, 'the first challenge round counts; a second round does not change the answer');
  const fa = (await F.social.rivals()).invites.find(i => i.code === hb.code);
  ok(fa.status === 'answered' && fa.line === fres.mine.line, 'then it is answered in F\'s Rivals list: ' + fa.line);
  // the next step: F sends the round back (not F's ranked go, which is chF itself), and it waits for H's challenge round
  const fb = await F.social.createChallenge(null, null, { reply: hb.code, to: fc(H), kind: 'back', parent: hb.code });
  const fbv = await H.social.takeChallenge(fb.code);
  ok(fb.code !== chF.code && fbv.target.practice && fbv.play === 'round' && fbv.invite.kind === 'back', 'Send it back after a challenge round sends that round, and H plays a challenge round too');
  // Rematch again: H's next round of today goes to F, and waits for F
  H.social.startRematch(fbv); const hr = playDaily(T, { botSeed: 23 }); await SH.reply(hr.rec, { inputs: hr.inputs }); const hrm = await SH.rematchResult(T);
  const fw2 = (await F.social.rivals()).invites.find(i => i.code === hrm.code);
  ok(hrm && hrm.sentTo === 'Bogey_Man' && fw2 && fw2.status === 'waiting' && fw2.round && fw2.say === 'Hazard_Henry sent you a rematch', `Rematch again: "${fw2 && fw2.say}", waiting`);
  // a ranked go made after the invite still answers it (the old rule)
  const K = await player('Kick_Serve'); await put(K, 'smash', T, tb(7, 4, T)); const chK = await K.social.createChallenge('smash'); await F.social.takeChallenge(chK.code);
  const L = await player('Late_Lob'); await L.social.takeChallenge(chK.code);
  await K.social.addFriend(fc(L)); // friends are rivals (social-rivals-visible); an opened link alone no longer makes a rival
  await K.social.invite(chK.code, { to: fc(L), kind: 'rematch' });
  ok((await L.social.rivals()).invites.find(i => i.code === chK.code).status === 'waiting', 'a challenge sent before the ranked go waits');
  await put(L, 'smash', T, tb(7, 6, T));
  const lw = (await L.social.rivals()).invites.find(i => i.code === chK.code), lv = await L.social.challenge(chK.code);
  ok(lw.status === 'answered' && !lw.round && lv.mine.source === 'daily' && lv.play === 'done', 'a ranked go made after the invite answers it, as before: ' + lw.line);
  const lr = playDaily(T, { botSeed: 24 }); await L.social.replyChallenge(chK.code, lr.rec, lr.inputs);
  ok((await L.social.challenge(chK.code)).mine.source === 'daily', 'and a later practice round does not replace that answer');
  const kl = (await K.social.rivals()).rivals.find(r => r.name === 'Late_Lob');
  ok(kl.won + kl.lost + kl.tied === 1, 'the head-to-head counts that day once (the ranked pair): ' + kl.line);
  // a reader with no invite (an open link) is answered by their ranked go, also one made before they took it
  ok((await F.social.challenge(chK.code)).mine.source === 'daily', 'an open challenge link is answered by the ranked go of that day, as before');

  // ---- guards on sending ----
  const nOwn = await N.social.createChallenge('smash');
  ok(await throwsWith(() => N.social.invite(nOwn.code, { to: fc(A), kind: 'rematch' }), 403, 'not_rival'), 'a challenge goes to rivals only');
  ok(await throwsWith(() => B.social.invite(chA.code, { to: fc(C) }), 403, 'not_yours'), 'only the sender sends a challenge');
  ok(await throwsWith(() => A.social.invite(chA.code, { to: 'ZZZZZZZZ' }), 404, 'unknown_rival'), 'an unknown rival code is a 404');

  // ---- the head-to-head across games: days both played, plus the challenges with a round on one side ----
  const ab = (await A.social.rivals()).rivals.find(r => r.name === 'Baseliner'), ba = (await B.social.rivals()).rivals.find(r => r.name === 'Ace_Rabbit');
  ok(ab.won === ba.lost && ab.lost === ba.won && ab.tied === ba.tied, `the record is the same from both sides: A ${ab.line}, B ${ba.line}`);
  ok(ab.won + ab.lost + ab.tied === 3, `A and B: 3 games (today ranked, B's practice reply, A's round against B's rematch; B's send-back waits for A): ${ab.won}-${ab.lost}-${ab.tied}`);
  const S6 = { key: T, no: M.daily('sixes').pick(T).no, runs: 20, wkts: 1, balls: 12, log: [4, 4, 4, 4, 4, 0, 0, 0, 0, 0, 0, 'W'], venueLabel: 'X', helper: 'Off' };
  await put(A, 'sixes', T, Object.assign({}, S6, { runs: 30 })); await put(B, 'sixes', T, S6);
  const ab2 = (await A.social.rivals()).rivals.find(r => r.name === 'Baseliner'); ok(ab2.won + ab2.lost + ab2.tied === 4 && ab2.won === ab.won + 1, 'a Sixes day both played adds a game: the record is across all games');

  // ---- the rival league: you and your rivals, on the week and month boards ----
  const rl = await A.social.week({ scope: 'rivals', game: 'smash' });
  ok(rl.rows.map(r => r.name).sort().join() === 'Ace_Rabbit,Baseliner,Cover_Drive' && !rl.rows.some(r => r.name === 'Not_A_Rival'), 'the rival league is you and your rivals: ' + rl.rows.map(r => `${r.name} ${r.points}`).join(', '));
  ok(await throwsWith(() => device().request('GET', '/week?scope=rivals', undefined, { anon: true }), 401), 'the rival league needs a player');
  ok((await A.social.month({ scope: 'rivals', game: 'smash' })).rows.length === 3, 'the month board has the rival league too');

  // ---- the week: the best 5 Dailies of 7 ----
  const ws = M.weekStart(T), W7 = await player('Seven_Days'), W3 = await player('Three_Days');
  for (let i = 0; i < 7; i++) await put(W7, 'swing', M.addDays(ws, i), { key: M.addDays(ws, i), strokes: [3, 3, 3], total: 9, par: 9 });
  for (let i = 0; i < 3; i++) await put(W3, 'swing', M.addDays(ws, i), { key: M.addDays(ws, i), strokes: [4, 4, 4], total: 12, par: 9 });
  const wk = await W7.social.week({ game: 'swing' }), r7 = wk.rows.find(r => r.name === 'Seven_Days'), r3 = wk.rows.find(r => r.name === 'Three_Days');
  ok(wk.max === 500 && wk.best === 5 && r7.points === 500 && r7.days === 7, `seven days played: the best 5 count (${r7.points} of ${wk.max}, ${r7.days} days)`);
  ok(r3.days === 3 && r3.points === 0, 'three days, each beaten by Seven_Days: 0 points (each day earns the % you beat)');
  ok((await W7.social.week({ game: 'all' })).max === Games.list().length * 500, `MM Studios overall: the best 5 in each game, max ${Games.list().length * 500}`);

  // ---- the month: the best 3 weeks whose Monday falls in it ----
  const m = T.slice(0, 7), mm = await W7.social.month({ game: 'sixes' });
  ok(mm.month === m && mm.weeks.length >= 4 && mm.weeks.length <= 5 && mm.weeks.every(w => w.slice(0, 7) === m && new Date(w).getUTCDay() === 1) && mm.max === 1500 && mm.best === 3,
    `the month ${m}: ${mm.weeks.length} weeks (Mondays ${mm.weeks.join(', ')}), max 1500 per game`);
  const MO = await player('Month_Long'), MS = await player('Month_Short');
  for (const w of mm.weeks) for (let i = 0; i < 4; i++) { const d = M.addDays(w, i); await put(MO, 'sixes', d, Object.assign({}, S6, { key: d, runs: 50 })); await put(MS, 'sixes', d, Object.assign({}, S6, { key: d, runs: 10 })); }
  const mb = await MO.social.month({ game: 'sixes' }), rmo = mb.rows.find(r => r.name === 'Month_Long');
  ok(rmo.points === 1200 && rmo.weeks === mm.weeks.length, `four days in each week, best 3 weeks count: ${rmo.points} points over ${rmo.weeks} weeks (4 days x 100 x 3)`);
  ok(mb.rows.findIndex(r => r.name === 'Month_Long') < mb.rows.findIndex(r => r.name === 'Month_Short'), 'the month board ranks by those points');
  const prev = (() => { const d = new Date(Date.parse(m + '-01') - 864e5); return d.toISOString().slice(0, 7); })();
  ok((await W7.social.month({ game: 'sixes', month: prev })).month === prev, 'any month can be asked for');

  { // friends and rivals (2026-11-17): a block of its own, so its names never meet other sections'
  // ---- friends and rivals, one group (SOCIAL.md "Friends and rivals", 2026-11-17) ----
  const S1 = await player('Sender_One'), R1 = await player('Replier_One'), O1 = await player('Only_Opened'), F1 = await player('Friend_One');
  const names = async d => (await d.social.rivals()).rivals.map(r => r.name).sort().join();
  await put(S1, 'smash', T, tb(7, 3, T)); const c1 = await S1.social.createChallenge('smash');
  await O1.social.takeChallenge(c1.code);
  ok(await names(S1) === '' && await names(O1) === '', 'a challenge link that was only opened makes no rival');
  const t0 = new Date(Date.now() - 1000).toISOString();
  await R1.social.takeChallenge(c1.code); await put(R1, 'smash', T, tb(7, 1, T)); // R1 beats S1 on the margin
  await new Promise(r => setTimeout(r, 20)); await put(O1, 'smash', T, tb(5, 7, T)); // O1 answers later, with a loss
  ok(await names(S1) === 'Only_Opened,Replier_One' && await names(O1) === 'Sender_One', 'a reply makes the rival, both ways: ' + await names(S1));
  await F1.social.addFriend(fc(S1));
  const sf = (await S1.social.rivals()).rivals.find(r => r.name === 'Friend_One');
  ok(sf && sf.line === 'No games yet' && await names(F1) === 'Sender_One', 'a friend link makes a friend and a rival at once, with no games yet');
  const fgb = await S1.social.board('smash', { scope: 'friends' });
  ok(fgb.rows.map(r => r.name).sort().join() === 'Only_Opened,Replier_One,Sender_One', 'the Friends board is the one group: friends and rivals who played today: ' + fgb.rows.map(r => r.name).join(', '));
  ok((await S1.social.rivalsToday('smash')).line === 'You beat 1 of your 2 rivals today', 'today against your friends and rivals counts the same group');

  // ---- the sender learns of the replies: GET /rivals/activity ----
  const act = await S1.social.activity(t0);
  ok(act.items.length === 2 && act.items[0].name === 'Only_Opened' && act.items[1].name === 'Replier_One', 'activity lists the replies to my challenges, newest first: ' + act.items.map(i => i.name).join(', '));
  const iR = act.items[1], iO = act.items[0];
  ok(iR.outcome === 'win' && iR.line === 'Replier_One beat your Smash score on the margin' && iR.detail === 'Replier_One: Won 7-1 · You: Won 7-3' && iR.rival === fc(R1) && iR.game === 'smash' && iR.day === T && iR.source === 'daily',
    `a reply that beat me: "${iR.line}", "${iR.detail}"`);
  ok(iO.outcome === 'loss' && iO.line === 'You beat Only_Opened' && iO.detail === 'Only_Opened: Lost 5-7 · You: Won 7-3', `a reply I beat: "${iO.line}"`);
  ok(!M.share.check(act.items.map(i => i.line + ' ' + i.detail).join(' ')).length, 'the activity lines pass the copy check');
  ok((await S1.social.activity(act.now)).items.length === 0, 'nothing new since the last look');
  S1.social.markSeen(act.now); ok((await S1.social.activity()).items.length === 0 && S1.social.seenAt() === act.now, 'the device keeps the last look and asks from it');
  ok((await R1.social.activity(t0)).items.length === 0, 'a player with no challenges of their own has no activity');
  ok((await S1.social.activity('2001-01-01T00:00:00Z')).since > new Date(Date.now() - 31 * 864e5).toISOString(), 'activity looks back 30 days at most');
  ok(await throwsWith(() => device().request('GET', '/rivals/activity', undefined, { anon: true }), 401), 'activity needs a player');

  // ---- Challenge from the list: today's go goes to a friend, and waits in their list ----
  const sent1 = await S1.social.sendGo('smash', T, fc(F1));
  const fw = (await F1.social.rivals()).invites.find(i => i.code === c1.code);
  ok(sent1.code === c1.code && sent1.sentTo === 'Friend_One' && fw && fw.kind === 'challenge' && fw.status === 'waiting' && fw.from === 'Sender_One', 'Challenge sends today\'s go to a friend: it waits in their list');
  await new Promise(r => setTimeout(r, 20)); const t1 = new Date().toISOString(); await put(F1, 'smash', T, tb(7, 2, T));
  const a2 = await S1.social.activity(t1);
  ok(a2.items.length === 1 && a2.items[0].name === 'Friend_One' && a2.items[0].outcome === 'win', 'the friend\'s ranked go answers it, and the sender sees it: ' + (a2.items[0] && a2.items[0].line));
  ok(await throwsWith(() => S1.social.sendGo('sixes', T, fc(F1)), 409, 'not_played'), 'no go today in that game: nothing to send (the device keeps the wish)');

  // ---- a practice reply to an earlier day shows in activity too ----
  const yS = playDaily(Y, { botSeed: 21 }); await put(S1, 'smash', Y, yS.rec); const cY1 = await S1.social.createChallenge('smash', Y);
  const t2 = new Date().toISOString(); await R1.social.takeChallenge(cY1.code);
  const SR1 = M.serverStore({ game: 'smash', conn: R1 }), yR = playDaily(Y, { botSeed: 22 }); await SR1.reply(yR.rec, { inputs: yR.inputs }); await SR1.challengeResult(Y);
  const a3 = await S1.social.activity(t2);
  ok(a3.items.length === 1 && a3.items[0].source === 'practice' && a3.items[0].day === Y && a3.items[0].name === 'Replier_One', 'a practice reply is in activity: ' + (a3.items[0] && a3.items[0].line));

  // ---- one friend or rival: the record per game and the last games ----
  const d1 = await S1.social.rival(fc(R1));
  const sm = d1.games.find(g => g.game === 'smash');
  ok(d1.name === 'Replier_One' && d1.games.length === Games.list().length && sm.lost >= 1 && d1.last.length === sm.won + sm.lost + sm.tied && d1.last[0].day >= d1.last[d1.last.length - 1].day,
    `the detail: ${d1.line}; Smash ${sm.line}; last ${d1.last.map(m => `${m.day} ${m.outcome}`).join(', ')}`);
  ok(d1.last.some(m => m.day === T && m.mine === 'Won 7-3' && m.theirs === 'Won 7-1' && m.outcome === 'loss' && m.how === 'daily') && !d1.friend, 'each game names both results; a rival who is not a friend says so');
  ok((await S1.social.rival(fc(F1))).friend === true, 'a friend says so');
  ok(await throwsWith(() => S1.social.rival(fc(N)), 404, 'unknown_rival') && await throwsWith(() => S1.social.rival('ZZZZZZZZ'), 404), 'only your own friends and rivals have a detail');

  }

  // ---- delete my player: rounds and challenges sent go with it ----
  const pId = pid(P); await P.identity.remove();
  const left = await db.one(`select (select count(*) from rounds where player_id = $1)::int as r, (select count(*) from challenges where player_id = $1)::int as c`, [pId]);
  ok(left.r === 0 && left.c === 0, 'deleting a player removes their rounds and challenges');
  const bId = pid(B); await B.identity.remove();
  ok((await db.one('select count(*)::int as n from challenge_invites where from_id = $1 or to_id = $1', [bId])).n === 0, 'and the challenges they sent to rivals');

  srv.close(); await db.end(); await TDB.drop();
  console.log(`\n${pass} passed, ${fail} failed (rivals, rematch, send it back, rounds, week and month)`);
  process.exitCode = fail ? 1 : 0;
})().catch(async e => { console.error(e); process.exitCode = 1; await db.end(); await TDB.drop(); process.exit(1); });
