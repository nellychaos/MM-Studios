// Scout Swing with the platform account and challenge links, end to end in headless Chrome against the dev server and a local Postgres:
// TEST_DATABASE_URL=postgres:///mmstudios_test node --experimental-websocket tools/swing/accounts-e2e.mjs   (OUT=<dir> for the screenshots)
import { launch } from '../mechanics/cdp.mjs';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
if (!process.env.TEST_DATABASE_URL) { console.log('skipped: set TEST_DATABASE_URL to a local Postgres'); process.exit(0); }
Object.assign(process.env, { DATABASE_URL: process.env.TEST_DATABASE_URL, BETTER_AUTH_SECRET: 'e2e-secret-e2e-secret-e2e-secret-e2e', MAIL_DEV_LOG: '1' });
const OUT = process.env.OUT || '/workspace/mm-studios-shots/core-accounts'; fs.mkdirSync(OUT, { recursive: true });
const { server } = require('../../dev.js'), Auth = require('../../api/_lib/auth.js'), Games = require('../../core/games.js'), { playRound } = require('../../api/replay-test.js');
const srv = server(); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const BASE = `http://127.0.0.1:${srv.address().port}`; process.env.BETTER_AUTH_URL = BASE;
const { page, close } = await launch(), sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); c ? pass++ : fail++; };
const until = async (js, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await page.eval(js)) return true; await sleep(150); } return false; };
const shot = n => page.shot(`${OUT}/${n}.png`);
const KEY = Games.today('golf3').key, A = playRound(KEY, 'daily', 1), B = playRound(KEY, 'daily', 3);
try {
  await page.size(390, 844);
  const fresh = async url => { await page.goto(BASE + '/swing/?nosw'); await page.eval('localStorage.clear()'); await page.goto(url); await until(`document.body.dataset.ready==='1'`, 30000); await sleep(800); };
  // ---- player A: a Daily Round becomes a challenge link ----
  await fresh(BASE + '/swing/?nosw&fast');
  const made = await page.eval(`MMStudiosAccount.share.challenge(MMStudios.lastConn, { game: 'golf3', record: ${JSON.stringify(A.rec)}, inputs: ${JSON.stringify(A.inputs)} })`);
  ok(made && /\/swing\/c\/[A-Z0-9]{8}$/.test(made.url) && made.verified, `a Swing round becomes a verified challenge link: ${made && made.url}`);
  const png = await fetch(`${BASE}/api/v1/challenges/${made.id}/og.png`); fs.writeFileSync(`${OUT}/swing-challenge-og.png`, Buffer.from(await png.arrayBuffer()));
  ok(png.status === 200 && png.headers.get('content-type') === 'image/png', 'the challenge has its own preview image');
  const html = await (await fetch(`${BASE}/swing/c/${made.id}`)).text();
  ok(/og:image" content="[^"]*og\.png/.test(html) && /Scout Swing/.test(html), 'the /swing/c/ page carries the preview tags');
  // the results card: Share opens the share sheet with the challenge link
  await page.eval(`SSUI.end({ rec: Object.assign(${JSON.stringify(A.rec)}, { precision: null }), R: { mode: 'daily', key: '${KEY}' }, holes: ${JSON.stringify(A.rec.holes)}.map(id => GolfHoles.hole(id)), share: 'Scout Swing · Daily', link: location.href, daily: ${JSON.stringify(A.rec)}, inputs: ${JSON.stringify(A.inputs)}, conn: MMStudios.lastConn })`);
  await sleep(500); await shot('swing-results'); await page.eval(`document.querySelector('#ssres [data-share]').click()`);
  ok(await until(`[...document.querySelectorAll('.mms-sheet [data-v]')].length >= 4`, 8000), 'Share opens the sheet: WhatsApp, X, Reddit, copy link');
  await sleep(900); await shot('swing-share-sheet');
  const xl = await page.eval(`MMStudiosAccount.share.links({ text: 'a', url: 'https://mmstudios.games/swing/c/ABCDEFGH' }).x`); ok(/^https:\/\/x\.com\/intent\/post\?/.test(xl), 'X is an intent link (nothing posts for the player)');
  // ---- player B: the link plays the same round against A's ghost, no sign-up ----
  await page.goto(BASE + '/swing/?nosw'); await page.eval('localStorage.clear()');
  await page.goto(`${BASE}/swing/c/${made.id}`); await until(`document.body && document.body.dataset.ready==='1'`, 30000);
  ok(await page.eval(`location.search.includes('c=${made.id}')`), 'the challenge page sends the friend to /swing/?c=<id>');
  ok(await until(`document.body.dataset.challenge==='on'`, 10000), 'the game offers the challenge');
  ok(await page.eval(`/sent you a round/.test(document.getElementById('mSub').textContent)`), 'with the sender named');
  await sleep(600); await shot('swing-challenge-title');
  const reply = await page.eval(`MMStudiosAccount.share.replyChallenge(MMStudios.lastConn, '${made.id}', ${JSON.stringify(B.rec)}, ${JSON.stringify(B.inputs)})`);
  ok(reply && typeof reply.beat === 'boolean', `the friend's round counts against the challenge: ${reply.summary} vs ${reply.theirs}`);
  // ---- player B saves the player: email link sign-in, then bests follow ----
  await page.eval(`localStorage.setItem('ss.pb.v1', JSON.stringify({ [SSPB.fp('${A.rec.holes[0]}')]: { b: 3, n: 1 } }))`);
  await page.goto(`${BASE}/swing/?nosw`); await until(`document.body.dataset.ready==='1'`, 30000); await sleep(600);
  await page.eval(`[...document.querySelectorAll('#fam button, #fam [role=tab]')].find(b => /You/.test(b.textContent)).click()`); await sleep(1200);
  ok(await page.eval(`!!document.querySelector('#youMount .mms-signin, #youMount [data-acct] button')`), 'the You tab has the sign-in plate'); await shot('swing-you-signin');
  await page.eval(`MMStudios.lastConn.account.setAge(true)`);
  await page.eval(`MMStudios.lastConn.account.emailLink('golfer@example.com')`); const link = Auth.outbox[Auth.outbox.length - 1];
  ok(link && link.email === 'golfer@example.com', 'the email link is sent (dev outbox)');
  await page.goto(link.url); await until(`document.body && document.body.dataset.ready==='1'`, 30000);
  ok(await until(`MMStudios.lastConn.account.signedIn()`, 10000), 'the link signs the player in and the game finishes it');
  const sv = await until(`MMStudios.lastConn.request('GET', '/bests/golf3').then(r => Object.keys(r.bests).length > 0)`, 10000);
  ok(sv, 'Swing bests sync to the signed-in player');
  await page.eval(`[...document.querySelectorAll('#fam button, #fam [role=tab]')].find(b => /You/.test(b.textContent)).click()`); await sleep(1500); await shot('swing-you-signed-in');
  ok(await page.eval(`/Signed in/.test(document.getElementById('youMount').textContent)`), 'the You tab shows the signed-in state');
  ok(!(await page.eval('window.__errs.length')), 'no page errors: ' + (await page.eval('window.__errs.join(" | ")')));
} catch (e) { ok(false, 'threw: ' + e.message); }
finally { await close(); srv.close(); }
console.log(`${pass} passed, ${fail} failed (Swing accounts end to end)`); process.exit(fail ? 1 : 0);
