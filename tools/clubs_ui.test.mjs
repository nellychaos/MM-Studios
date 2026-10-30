#!/usr/bin/env node
// Club boards in the browser (CLUBS.md): Sixes, Smash, Swing and the hub against the real API and a local Postgres, in a throwaway
// headless Chrome, at phone size (375x812, touch) and desktop size (1280x800). Locks:
//   - a club link (?club=r-cricket) makes the player, joins the club "via link", says so, and leaves the address clean;
//   - Boards, Today: "Your clubs" with the club; a tap opens the club board: the heading keeps the subreddit's case, the top ten,
//     verified results only;
//   - You, Clubs: the picker joins and leaves, and the game's sport comes first (cricket in Sixes, tennis in Smash);
//   - a club link when the player is in 3 clubs offers a swap, and the swap works;
//   - the result screen says "3rd in r/Cricket today" for a verified result;
//   - the hub opens its board on the club of the link;
//   - no screen scrolls sideways on a phone, and the console has no errors.
// node tools/clubs_ui.test.mjs [--shots <dir>]      (a database of its own for each run, tools/testdb.js; TEST_DATABASE_URL overrides)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { launch, openPage, sleep } from './smoke.mjs';

const TDB = createRequire(import.meta.url)('./testdb.js')('mmstudios_uitest'); // a database of its own for this run (TEST_DATABASE_URL overrides)
await TDB.ready;
const require = createRequire(import.meta.url), M = require('../core/mm-studios-core.js'), db = require('../api/_lib/db.js'), { server } = require('../dev.js');
const argv = process.argv.slice(2), SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null;
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const PHONE = { name: 'phone', width: 375, height: 812, dpr: 2, mobile: true, cpu: 1, ua: UA }, DESK = { name: 'desktop', width: 1280, height: 800, dpr: 1, mobile: false, cpu: 1 };
const T = M.dateKey();

let fails = 0;
const check = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !info ? '' : ': ' + info}`); };
const shot = async (P, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); const { data } = await P.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); };
const q = s => JSON.stringify(s);
const clubsOf = P => P.ev(`JSON.parse(localStorage.getItem('mms.clubs') || '[]').join()`);
const sideways = P => P.ev(`(() => { const w = innerWidth, over = [...document.querySelectorAll('.mms-sheet, .mms-page, .mms-paper, .mms-row')].filter(e => e.offsetParent && e.getBoundingClientRect().right > w + 1); return document.scrollingElement.scrollWidth > w + 1 || over.length ? (document.scrollingElement.scrollWidth + ' ' + over.map(e => e.className).join(',')) : ''; })()`);
// a sheet slides up: tap or measure it only when its animation has ended
const sheetStill = P => P.until(`(() => { const w = document.querySelector('.mms-sheet-wrap'); return !!w && w.getAnimations({ subtree: true }).every(a => a.playState !== 'running'); })()`, 10000, 'the sheet stops moving');
const playerId = P => P.ev(`(JSON.parse(localStorage.getItem('mms.player') || 'null') || {}).id || ''`);

await db.query('select 1');
await db.query('truncate players, attempts, clubs, club_members, friends, club_picks, club_joins cascade');
const srv = server().listen(0); await new Promise(r => srv.once('listening', r));
const base = `http://localhost:${srv.address().port}`, api = (p, o = {}) => fetch(base + '/api/v1' + p, { method: o.method || 'GET', headers: Object.assign({ 'content-type': 'application/json' }, o.token ? { authorization: 'Bearer ' + o.token } : {}), body: o.body ? JSON.stringify(o.body) : undefined }).then(r => r.json());

// the r/Cricket crowd: 12 verified Sixes results today, plus one unverified result that must stay off the club board
async function crowd(n, status, prefix, club = 'r-cricket', game = 'sixes') {
  for (let i = 0; i < n; i++) {
    const p = await api('/players', { method: 'POST' }); await api('/players/me', { method: 'PATCH', token: p.token, body: { handle: `${prefix}${i}` } });
    await api('/open-clubs/' + club, { method: 'POST', token: p.token, body: { via: 'picker' } });
    await db.query(`insert into attempts (game, day, player_id, status, division, rank_key, summary, submitted_at) values ($1, $2, $3, $4, $5, $6, $7, now())`, [game, T, p.id, status, game === 'swing' ? '' : 'pro', 50000 - i * 1000, game === 'swing' ? `${12 + i} strokes, ${i} over par` : `${40 - i}/1 off 12 balls`]); // Swing has no divisions
  }
}
await crowd(12, 'verified', 'Batter_'); await crowd(1, 'submitted', 'Unchecked_');
await crowd(4, 'verified', 'Golfer_', 'r-webgames', 'swing'); // Swing results on the r/WebGames club board (there are no golf clubs on the list yet)

const { cdp, kill } = await launch();
const open = async (prof, url, ready, extra = '') => {
  const P = await openPage(cdp, prof);
  await P.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('ss_help', 'seen'); } catch (e) {} window.SIXES_API = '/api/v1'; ${extra}` });
  await P.goto(base + url); await P.until(ready, 120000, url + ' ready'); return P;
};
const SIXES = 'window.__scoutMenu && document.querySelector(".mms-tabbar")', SMASH = 'window.__smash && document.querySelector(".mms-tabbar")';
const SWING = 'window.V3 && document.body.dataset.ready === "1" && document.querySelector("#fam .mms-tabbar") && !document.getElementById("mms-load")';
try {
  for (const prof of [PHONE, DESK]) {
    const tag = `sixes ${prof.name}`;
    // ---- a club link ----
    const P = await open(prof, '/sixes/prototype/index.html?club=r-cricket', SIXES);
    await P.until(`JSON.parse(localStorage.getItem('mms.clubs') || '[]').includes('r-cricket')`, 20000, 'the link joins');
    const toast = await P.until(`(() => { const t = document.querySelector('.mms-toast'); return t && t.textContent; })()`, 5000, 'toast');
    const pid = await playerId(P), via = await db.one('select via from club_picks where player_id = $1', [pid]);
    check(`${tag}: a club link joins r/Cricket via link and says so`, via && via.via === 'link' && /You joined r\/Cricket/.test(toast), toast);
    check(`${tag}: the address loses ?club=`, !(await P.ev('location.search')), await P.ev('location.search'));
    // ---- Boards: Your clubs, then the club board ----
    await P.tap('.mms-tabbar [data-tab="leaderboard"]');
    await P.until(`(() => { const y = document.querySelector('[data-yours]'); return y && !y.hidden && /r\\/Cricket/.test(y.textContent); })()`, 20000, 'Your clubs');
    check(`${tag}: Boards, Today shows Your clubs with r/Cricket`, true); await shot(P, `${tag.replace(' ', '-')}-boards-today`);
    check(`${tag}: Boards, Today does not scroll sideways`, !(await sideways(P)), await sideways(P));
    await P.tap('[data-goclub="r-cricket"]');
    const cb = await P.until(`(() => { const h = document.querySelector('.mms-paper .mms-board__head b'); const rows = [...document.querySelectorAll('.mms-board__row .mms-board__name')].map(e => e.textContent); return h && rows.length ? { h: h.textContent, rows } : null; })()`, 20000, 'club board');
    check(`${tag}: the club board: heading r/Cricket, the top ten, verified only`, cb.h === 'r/Cricket' && cb.rows.length === 10 && cb.rows[0] === 'Batter_0' && !cb.rows.some(r => /Unchecked/.test(r)), JSON.stringify(cb));
    check(`${tag}: the club chip keeps its case`, await P.ev(`[...document.querySelectorAll('[data-club]')].some(b => b.textContent === 'r/Cricket' && getComputedStyle(b).textTransform === 'none')`));
    check(`${tag}: the club board does not scroll sideways`, !(await sideways(P)), await sideways(P)); await shot(P, `${tag.replace(' ', '-')}-boards-club`);
    // ---- You: the picker ----
    await P.tap('.mms-tabbar [data-tab="you"]');
    await P.until(`document.querySelector('[data-core="settings"] [data-go="clubs"]')`, 10000, 'You, Clubs row');
    check(`${tag}: You has a Clubs row that names r/Cricket`, /r\/Cricket/.test(await P.ev(`document.querySelector('[data-core="settings"] [data-go="clubs"]').textContent`)));
    await P.tap('[data-core="settings"] [data-go="clubs"]');
    await P.until(`document.querySelector('.mms-sheet [data-loaded] [data-join]')`, 10000, 'picker'); await sheetStill(P);
    const first = await P.ev(`[...document.querySelectorAll('.mms-sheet [data-join]')].slice(0, 3).map(b => b.dataset.join).join()`);
    check(`${tag}: the picker lists cricket clubs first`, first.split(',').every(s => M.clubs.get(s).sport === 'cricket'), first);
    check(`${tag}: the picker does not scroll sideways`, !(await sideways(P)), await sideways(P)); await shot(P, `${tag.replace(' ', '-')}-picker`);
    await P.tap('.mms-sheet [data-join="r-ipl"]'); await P.until(`JSON.parse(localStorage.getItem('mms.clubs') || '[]').includes('r-ipl')`, 10000, 'join r/ipl');
    await P.tap('.mms-sheet [data-leave="r-cricket"]'); await P.until(`!JSON.parse(localStorage.getItem('mms.clubs') || '[]').includes('r-cricket')`, 10000, 'leave r/Cricket');
    const rows = (await db.query('select slug from club_picks where player_id = $1 order by slug', [pid])).map(r => r.slug).join();
    check(`${tag}: the picker joins r/ipl and leaves r/Cricket, on the server too`, rows === 'r-ipl', rows);
    await P.tap('.mms-sheet [data-x]');
    // ---- a link when the player is in 3 clubs: the swap ----
    await P.ev(`(async () => { for (const s of ['r-10s', 'r-cricket']) await MMStudios.connect({ base: '/api/v1' }).social.joinOpen(s); })()`);
    await P.goto(base + '/sixes/prototype/index.html?club=r-webgames'); await P.until(SIXES, 60000, 'reload');
    await P.until(`(() => { const h = document.querySelector('.mms-sheet h2'); return h && h.textContent === 'Swap a club'; })()`, 20000, 'swap sheet');
    await sheetStill(P); await shot(P, `${tag.replace(' ', '-')}-swap`);
    await P.tap('.mms-sheet [data-swap="r-10s"]'); await P.until(`JSON.parse(localStorage.getItem('mms.clubs') || '[]').includes('r-webgames')`, 10000, 'swap');
    check(`${tag}: a link with 3 clubs offers a swap; swapping r/10s for r/WebGames works`, (await clubsOf(P)).split(',').sort().join() === 'r-cricket,r-ipl,r-webgames', await clubsOf(P));
    // ---- the result line ----
    const line = await P.ev(`(async () => { const d = document.createElement('div'); document.body.append(d); const T = MMStudios.dateKey();
      const rec = { key: T, no: 5, runs: 40, wkts: 1, balls: 12, venueLabel: 'Kolkata', log: [4, 6, 1, 0, 6, 4, 'W', 6, 1, 4, 2, 6] };
      const res = { status: 'verified', rank: 14, total: 486, percentile: 97, division: 'pro', clubs: [{ slug: 'r-cricket', rank: 3, total: 41 }] };
      MMStudiosUI.result(d, { game: 'sixes', rec, store: { streak: () => 1, record: () => rec, result: () => Promise.resolve(res) }, conn: MMStudios.connect({ base: '/api/v1' }) });
      await new Promise(r => setTimeout(r, 50)); const n = d.querySelector('[data-club]'), t = n && !n.hidden ? n.textContent : ''; d.remove(); return t; })()`);
    check(`${tag}: the result screen says 3rd in r/Cricket today`, /3rd in r\/Cricket today/.test(line), line);
    const errs = P.errors.filter(e => !e.startsWith('network:'));
    check(`${tag}: no console errors`, !errs.length, errs.slice(0, 3).join(' | '));
    await P.close();
  }
  // ---- Smash: a tennis link, the You row, tennis first in the picker ----
  { const P = await open(PHONE, '/smash/index.html?club=r-tennis', SMASH);
    await P.until(`JSON.parse(localStorage.getItem('mms.clubs') || '[]').join() === 'r-tennis'`, 20000, 'smash link joins');
    check('smash phone: a club link joins r/tennis', true);
    await P.tap('.mms-tabbar [data-tab="you"]');
    if (await P.ev(`!document.querySelector('[data-core="settings"] [data-go="clubs"]') && !!document.querySelector('[data-you="settings"]')`)) await P.tap('[data-you="settings"]');
    await P.until(`document.querySelector('[data-core="settings"] [data-go="clubs"]')`, 10000, 'smash Clubs row');
    check('smash phone: You, Settings has a Clubs row that names r/tennis', /r\/tennis/.test(await P.ev(`document.querySelector('[data-core="settings"] [data-go="clubs"]').textContent`)));
    await P.tap('[data-core="settings"] [data-go="clubs"]'); await P.until(`document.querySelector('.mms-sheet [data-loaded] [data-join]')`, 10000, 'smash picker'); await sheetStill(P);
    const first = await P.ev(`document.querySelector('.mms-sheet [data-join]').dataset.join`);
    check('smash phone: the picker lists tennis clubs first', M.clubs.get(first).sport === 'tennis', first);
    check('smash phone: the picker does not scroll sideways', !(await sideways(P)), await sideways(P)); await shot(P, 'smash-phone-picker');
    const errs = P.errors.filter(e => !e.startsWith('network:')); check('smash phone: no console errors', !errs.length, errs.slice(0, 3).join(' | '));
    await P.close(); }
  // ---- Swing (core/GAME-CONTRACT.md): a club link, Boards with Your clubs and the club board, You with the Clubs row ----
  { const gap = () => new Promise(r => setTimeout(r, 400)); // Swing drops a second tap on a button within 350 ms (its double-tap zoom guard, game.js)
    const tag = 'swing phone', P = await open(PHONE, '/swing/?club=r-webgames', SWING, `localStorage.setItem('ss.tut', '1'); localStorage.setItem('g3.guided', '1');`);
    await P.until(`JSON.parse(localStorage.getItem('mms.clubs') || '[]').includes('r-webgames')`, 20000, 'swing link joins');
    check(`${tag}: a club link joins r/WebGames`, true);
    await gap(); await P.tap('#fam .mms-tabbar [data-tab="board"]'); 
    await P.until(`(() => { const y = document.querySelector('#boardMount [data-yours]'); return y && !y.hidden && /r\\/WebGames/.test(y.textContent); })()`, 20000, 'swing Your clubs');
    check(`${tag}: Boards, Today shows Your clubs with r/WebGames`, true);
    await gap(); await P.tap('#boardMount [data-goclub="r-webgames"]');
    const cb = await P.until(`(() => { const h = document.querySelector('#boardMount .mms-paper .mms-board__head b'); const rows = [...document.querySelectorAll('#boardMount .mms-board__row .mms-board__name')].map(e => e.textContent); return h && rows.length ? { h: h.textContent, rows } : null; })()`, 20000, 'swing club board');
    check(`${tag}: the club board shows the Swing results of r/WebGames`, cb.h === 'r/WebGames' && cb.rows.length === 4 && cb.rows[0] === 'Golfer_0', JSON.stringify(cb));
    check(`${tag}: the club board does not scroll sideways`, !(await sideways(P)), await sideways(P)); await shot(P, 'swing-phone-boards-club');
    await gap(); await P.tap('#fam .mms-tabbar [data-tab="you"]'); await P.until(`document.querySelector('#youMount [data-core="settings"] [data-go="clubs"]')`, 10000, 'swing Clubs row');
    check(`${tag}: You has a Clubs row that names r/WebGames`, /r\/WebGames/.test(await P.ev(`document.querySelector('#youMount [data-core="settings"] [data-go="clubs"]').textContent`)));
    const errs = P.errors.filter(e => !e.startsWith('network:')); check(`${tag}: no console errors`, !errs.length, errs.slice(0, 3).join(' | '));
    await P.close(); }
  // ---- the iOS home-screen app (html.mms-app, main 3bfc2d3): the Clubs row is not under the tab bar, the picker reaches the bottom ----
  for (const g of [{ id: 'sixes', url: '/sixes/prototype/index.html', ready: SIXES, row: '[data-core="settings"] [data-go="clubs"]' }, { id: 'smash', url: '/smash/index.html', ready: SMASH, row: '[data-core="settings"] [data-go="clubs"]' }]) {
    const P = await openPage(cdp, PHONE);
    await P.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('ss_help', 'seen'); } catch (e) {} window.SIXES_API = '/api/v1'; Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true });` });
    await P.goto(base + g.url); await P.until(g.ready, 120000, g.id + ' app ready');
    await P.tap('.mms-tabbar [data-tab="you"]');
    if (await P.ev(`!document.querySelector(${q(g.row)}) && !!document.querySelector('[data-you="settings"]')`)) await P.tap('[data-you="settings"]');
    await P.until(`document.querySelector(${q(g.row)})`, 10000, g.id + ' Clubs row');
    let tapped = true; try { await P.tap(g.row); } catch (e) { tapped = e.message; }
    check(`${g.id} home-screen app: the Clubs row can be tapped (nothing covers it)`, tapped === true, tapped);
    await sheetStill(P);
    const s = await P.until(`(() => { const sh = document.querySelector('.mms-sheet'); return sh && { app: document.documentElement.classList.contains('mms-app'), bottom: Math.round(sh.getBoundingClientRect().bottom), ih: innerHeight }; })()`, 10000, 'app picker');
    check(`${g.id} home-screen app: the picker sheet reaches the bottom of the screen`, s.app && Math.abs(s.bottom - s.ih) <= 1, JSON.stringify(s));
    await P.close();
  }
  // ---- the hub: a club link opens its board on the club ----
  for (const prof of [PHONE, DESK]) {
    const P = await open(prof, '/?club=r-cricket', 'document.querySelector("#board .mms-tabs")');
    const hub = await P.until(`(() => { const c = document.querySelector('#board [data-club][aria-pressed="true"]'), h = document.querySelector('#board .mms-board__head b'); return c && h ? c.textContent + ' | ' + h.textContent : null; })()`, 20000, 'hub club board');
    check(`hub ${prof.name}: a club link opens the board on r/Cricket`, hub === 'r/Cricket | r/Cricket', hub);
    check(`hub ${prof.name}: no sideways scroll`, !(await sideways(P)), await sideways(P)); await shot(P, `hub-${prof.name}`);
    const errs = P.errors.filter(e => !e.startsWith('network:')); check(`hub ${prof.name}: no console errors`, !errs.length, errs.slice(0, 3).join(' | '));
    await P.close();
  }
} catch (e) { fails++; console.log('FAIL ' + e.message); }
finally { cdp.close(); kill(); srv.close(); await db.end(); await TDB.drop(); }
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
