// node api/account-test.js: the platform account, sync, challenges, shares and preview images against a real Postgres.
// Sign-in runs through Better Auth with the email link kept in memory (MAIL_DEV_LOG=1); Apple and Google are checked as far
// as the redirect to the provider, with dummy client ids. TEST_DATABASE_URL overrides the database.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://localhost/mmstudios_test';
process.env.BETTER_AUTH_SECRET = 'test-secret-test-secret-test-secret-1234';
process.env.MAIL_DEV_LOG = '1';
process.env.GOOGLE_CLIENT_ID = 'dummy-google'; process.env.GOOGLE_CLIENT_SECRET = 'dummy';
delete process.env.RESEND_API_KEY; delete process.env.APPLE_CLIENT_ID;
const M = require('../core/mm-studios-core.js');
const Acc = require('../core/mm-studios-account.js');
const Auth = require('./_lib/auth.js');
const db = require('./_lib/db.js');
const { server } = require('../dev.js');

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + msg); };
const T = M.dateKey(), GAME = M.Games.GAMES.golf3 ? 'golf3' : 'smash'; // bests and progress: Swing when it is in the registry
const throwsWith = async (fn, status) => { try { await fn(); return false; } catch (e) { return e.status === status || e.code === status; } };

(async () => {
  await db.query('select 1');
  await db.query('truncate players, attempts, clubs, club_members, friends, club_picks, club_joins, challenges, shares, merges cascade');
  await db.query('truncate auth_user, auth_verification cascade');
  const srv = server().listen(0); await new Promise(r => srv.once('listening', r));
  const origin = `http://localhost:${srv.address().port}`, base = origin + '/api/v1';
  process.env.BETTER_AUTH_URL = origin;
  // a device: its own storage and its own cookie jar (the browser's, for Better Auth)
  const device = () => { const jar = {}; const d = M.connect({ base, backend: M.memoryBackend(), headers: () => ({ cookie: Object.entries(jar).map(([k, v]) => k + '=' + v).join('; '), origin }) }); d.jar = jar; return d; };
  const keep = (d, res) => { (res.headers.getSetCookie ? res.headers.getSetCookie() : []).forEach(c => { const [kv] = c.split(';'), i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (v) d.jar[k] = v; else delete d.jar[k]; }); };
  // the email link, end to end: ask, read the mail, open the link (as the browser would), come back with mms_signin=1
  async function emailSignIn(d, email) {
    await d.account.emailLink(email, { returnTo: origin + '/swing/' });
    const mail = Auth.outbox[Auth.outbox.length - 1]; ok(mail && mail.email === email, 'the email link goes to ' + email);
    const r = await fetch(mail.url, { redirect: 'manual', headers: { origin } }); keep(d, r);
    ok(r.status === 302 && /mms_signin=1/.test(r.headers.get('location') || ''), 'opening the link signs in and goes back to the game: ' + r.status + ' ' + r.headers.get('location'));
    return d.account.resume({ force: true });
  }

  // ---- config and the disabled state ----
  const cfg = await (await fetch(base + '/account/config')).json();
  ok(cfg.enabled && cfg.providers.email && cfg.providers.google && !cfg.providers.apple, 'config: email and Google on, Apple off without its keys: ' + JSON.stringify(cfg.providers));
  const saved = process.env.BETTER_AUTH_SECRET; delete process.env.BETTER_AUTH_SECRET;
  const off = await (await fetch(base + '/account/config')).json(); const offSign = await fetch(base + '/auth/sign-in/magic-link', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"email":"a@b.co"}' });
  ok(!off.enabled && offSign.status === 503, 'no BETTER_AUTH_SECRET: sign-in reports off and the auth routes answer 503');
  process.env.BETTER_AUTH_SECRET = saved;

  // ---- play first, then sign in: the guest player keeps its id ----
  const A = device(), pA = await A.identity.ensure(); await A.identity.setHandle('Fairway_Fox');
  await db.query(`insert into attempts (game, day, player_id, status, rank_key, summary) values ('smash', $1, $2, 'submitted', 900, 'Won 7-4')`, [T, pA.id]);
  ok(!A.account.signedIn(), 'a new player is a guest');
  ok(await throwsWith(() => A.account.emailLink('not-an-email'), 400), 'a bad email address is stopped on the device');
  const rA = await emailSignIn(A, 'fox@example.com');
  ok(rA && rA.status === 'linked' && rA.id === pA.id && A.account.signedIn(), 'the email link attaches to the guest: the player id stays ' + (rA && rA.status));
  const stA = await A.account.status(); ok(stA.signedIn && stA.logins.length === 1 && stA.logins[0].provider === 'email' && stA.logins[0].email === 'fo***@example.com', 'the You tab shows the way in, masked: ' + JSON.stringify(stA.logins));
  ok((await A.account.status()).handle === 'Fairway_Fox', 'the handle stays');

  // ---- bests and progress sync ----
  let local = [{ key: 'sm1@abc#A', best: 4, low: true }, { key: 'sm2@def#B', best: 5, low: true }], got = null;
  await A.account.sync(GAME, { bests: () => local, setBests: m => { got = m; } }).catch(async e => { ok(false, 'sync failed: ' + e.message); });
  ok(got && got['sm1@abc#A'].best === 4, 'bests go up and come back');
  local = [{ key: 'sm1@abc#A', best: 6, low: true }, { key: 'sm1@abc#A', best: 3, low: true }];
  await A.account.sync(GAME, { bests: () => local, setBests: m => { got = m; } });
  ok(got['sm1@abc#A'].best === 3 && got['sm2@def#B'].best === 5, 'a worse best never replaces a better one; a better one does');
  const doc = { v: 1, achievements: {}, stars: {}, counters: {} };
  const pr = await A.request('PUT', `/progress/${GAME}`, { doc }); ok(pr && pr.doc, 'progress goes up');
  ok(await throwsWith(() => A.request('PUT', '/bests/nosuchgame', { bests: [] }), 404), 'bests for an unknown game: 404');

  // ---- a second device: its guest merges into the signed-in player after a preview ----
  const B = device(), pB = await B.identity.ensure();
  await B.request('PUT', `/bests/${GAME}`, { bests: [{ key: 'sm1@abc#A', best: 2 }, { key: 'hp1@x#C', best: 3 }] });
  await db.query(`insert into attempts (game, day, player_id, status, rank_key, summary) values ('smash', $1, $2, 'submitted', 500, 'Lost 3-7')`, [M.prevKey(T), pB.id]);
  const rB = await emailSignIn(B, 'fox@example.com');
  ok(rB.status === 'merge' && rB.preview.into.name === 'Fairway_Fox' && rB.preview.moves.results === 1 && rB.preview.moves.bests === 2, 'a guest with results gets a preview first: ' + JSON.stringify(rB.preview && rB.preview.moves));
  const mB = await B.account.merge();
  ok(mB.status === 'merged' && mB.id === pA.id && B.identity.player().id === pA.id && B.account.signedIn(), 'after the merge this device plays as Fairway_Fox');
  const bb = await B.request('GET', `/bests/${GAME}`);
  ok(bb.bests['sm1@abc#A'].best === 2 && bb.bests['hp1@x#C'].best === 3 && bb.bests['sm2@def#B'].best === 5, 'bests merge, the better one kept');
  const me = await A.request('GET', '/me'); ok(me.id === pA.id, 'device A still works after the merge');
  const oldB = M.connect({ base, backend: M.memoryBackend() }); oldB.backend('mms.player', JSON.stringify(pB));
  const viaOld = await oldB.request('GET', '/players/me'); ok(viaOld.id === pA.id, "the guest's old token now opens the signed-in player (other tabs follow)");
  const mrow = await db.one('select * from merges where from_player = $1', [pB.id]); ok(mrow && mrow.summary.attempts === 1, 'the merge is logged');
  const C = device(); await C.identity.ensure(); const rC = await emailSignIn(C, 'fox@example.com');
  ok(rC.status === 'merged' && C.identity.player().id === pA.id, 'an empty guest merges without asking');

  // ---- Google: as far as the provider ----
  const D = device(); await D.identity.ensure();
  const g = await D.account.signIn('google', { returnTo: origin + '/swing/', noRedirect: true });
  ok(g && /^https:\/\/accounts\.google\.com\//.test(g.url) && /dummy-google/.test(g.url), 'Sign in with Google sends the player to Google with our client id');
  ok(await throwsWith(() => D.account.signIn('apple', { noRedirect: true }), 404) || await throwsWith(() => D.account.signIn('apple', { noRedirect: true }), 400), 'Sign in with Apple is refused while Apple is not set up');
  ok(await throwsWith(() => A.account.unlink('email'), 400), 'the email way in cannot be removed');
  ok(await throwsWith(() => A.account.unlink('google'), 404), 'a way in the player does not have cannot be removed');

  // ---- under 13 ----
  const K = device(); await K.identity.ensure(); await K.account.setAge(false);
  const rK = await emailSignIn(K, 'kid@example.com'); ok(rK.status === 'error' && rK.code === 'under_13', 'a player who said under 13 cannot sign in');

  // ---- challenges ----
  const rec = { key: T, no: M.daily('smash').pick(T).no, opp: 'steffi', oppName: 'Steffi Grass', surface: 'grass', surfaceLabel: 'Grass', won: true, score: [7, 4], helper: 'Off', stats: { errors: 3 }, log: [0,1,0,1,0,1,0,1,0,0,0] };
  const ch = await Acc.share.challenge(A, { game: 'smash', record: rec });
  ok(ch.id && ch.id.length === 8 && /\/smash\/c\/[A-Z0-9]{8}$/.test(ch.url), 'a finished round becomes a challenge link: ' + ch.url);
  const E = device(); const got2 = await Acc.share.loadChallenge(E, ch.id);
  ok(got2.from === 'Fairway_Fox' && got2.key === T && got2.record.score.join('-') === '7-4' && !got2.mine, 'anyone can open it with no sign-up: the same round and the sender');
  const rep = await Acc.share.replyChallenge(E, ch.id, Object.assign({}, rec, { score: [7, 2], log: [0,1,0,1,0,0,0,0,0] }));
  ok(rep.beat && rep.from === 'Fairway_Fox', 'a better reply beats the challenge: ' + rep.summary + ' vs ' + rep.theirs);
  const after = await Acc.share.loadChallenge(A, ch.id); ok(after.mine && after.replies.length === 1 && after.replies[0].beat, 'the sender sees the reply on the challenge');
  ok(await throwsWith(() => Acc.share.replyChallenge(A, ch.id, rec), 400), 'you cannot answer your own challenge');
  ok(await throwsWith(() => Acc.share.replyChallenge(E, ch.id, Object.assign({}, rec, { key: M.prevKey(T) })), 400), 'a reply from a different round is refused');
  ok(await throwsWith(() => Acc.share.challenge(A, { game: 'smash', record: Object.assign({}, rec, { score: [7, 1], log: [0] }) }), 400), 'a result that does not add up cannot become a challenge');
  ok(await throwsWith(() => Acc.share.loadChallenge(E, 'ZZZZZZZZ'), 404), 'an unknown challenge: 404');
  const page = await fetch(origin + '/smash/c/' + ch.id), html = await page.text();
  ok(page.status === 200 && html.includes('og:image') && html.includes(`/api/v1/challenges/${ch.id}/og.png`) && html.includes('Fairway_Fox challenges you') && html.includes(`/smash/?c=${ch.id}`), 'the link has its own preview tags and opens the game with ?c=');
  const img = await fetch(base + `/challenges/${ch.id}/og.png`), buf = Buffer.from(await img.arrayBuffer());
  ok(img.status === 200 && img.headers.get('content-type') === 'image/png' && buf.readUInt32BE(16) === 1200 && buf.readUInt32BE(20) === 630, 'the preview image is a 1200x630 PNG');
  require('fs').mkdirSync('/tmp/mms-og', { recursive: true }); require('fs').writeFileSync('/tmp/mms-og/challenge.png', buf);

  // ---- share links and counts ----
  const L = Acc.share.links({ text: 'Beat my 7-4', url: ch.url, title: 'Beat my 7-4' });
  ok(L.x.startsWith('https://x.com/intent/post?text=Beat%20my%207-4&url=') && L.reddit.startsWith('https://www.reddit.com/submit?url=') && L.whatsapp.startsWith('https://wa.me/?text='), 'X, Reddit and WhatsApp links are prefilled');
  ok(Acc.share.challengeFromUrl('https://mmstudios.games/swing/?c=ab12cd34') === 'AB12CD34' && Acc.share.challengeFromUrl('https://x/?c=bad') === null, 'a game page reads ?c=');
  await E.request('POST', '/shares', { game: 'smash', kind: 'challenge', via: 'x_intent', challengeId: ch.id });
  ok((await db.one('select count(*)::int as n from shares where via = $1', ['x_intent'])).n === 1, 'a share is counted (the path, not the content)');
  ok(await throwsWith(() => E.request('POST', '/shares', { game: 'smash', kind: 'challenge', via: 'api_post' }), 400), 'unknown share paths are refused');

  // ---- export, sign out, delete ----
  const ex = await A.account.exportData(); ok(ex.player.id === pA.id && ex.bests.length === 3 && ex.challenges.length === 1, 'export has the player, bests and challenges');
  await C.account.signOut(); ok(C.identity.player().id !== pA.id && !C.account.signedIn(), 'signing out on one device makes it a new guest');
  ok((await A.request('GET', '/me')).id === pA.id, 'the other devices stay signed in');
  await A.identity.remove();
  ok(!(await db.one('select 1 from players where id = $1 or merged_into = $1', [pA.id])) && !(await db.one(`select 1 from auth_user where email = 'fox@example.com'`)), 'deleting the player removes it, the merged guests and the sign-in');

  srv.close(); await db.end();
  console.log(`\n${pass} passed, ${fail} failed (accounts and sharing, account ${Acc.VERSION})`);
  process.exit(fail ? 1 : 0);
})().catch(async e => { console.error(e); await db.end().catch(() => {}); process.exit(1); });
