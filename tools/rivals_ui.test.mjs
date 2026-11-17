#!/usr/bin/env node
// Rivals in the browser (SOCIAL.md "Rivals"; docs/systems-design.md 3.2 and 5a): Smash, Sixes and Swing against the real API and a local
// Postgres, in a throwaway headless Chrome. Locks:
//   - Boards, Week: "This week" and "This month" (the best 5 days, the best 3 weeks), and the Rivals chip (the rival league);
//   - Friends and rivals (2026-11-17): the strip on each title and on the hub (a challenge waiting, a reply that beat my score, Reply),
//     the badge on the Boards tab, the Friends and rivals tab in Boards (the list, the records, Challenge), the detail sheet, the name
//     asked before the first share or challenge taken, and no Rivals row in You, Settings;
//   - the result card: "You beat 1 of your 2 rivals today"; on a challenge result, Send it back (to the sender, as a challenge) and Rematch;
//   - a practice round: "Make a challenge", then "Share the challenge";
//   - the strip and the badge in all three games; no sideways scroll on a phone; no console errors.
// node tools/rivals_ui.test.mjs [--shots <dir>]      (a database of its own for each run, tools/testdb.js; TEST_DATABASE_URL overrides)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { launch, openPage } from './smoke.mjs';
import { heavyLock } from './regress/lock.mjs';

const TDB = createRequire(import.meta.url)('./testdb.js')('mmstudios_rivalsui');
await TDB.ready;
const require = createRequire(import.meta.url), M = require('../core/mm-studios-core.js'), Games = require('../core/games.js'), db = require('../api/_lib/db.js'), { server } = require('../dev.js');
const { playDaily } = require('../api/replay-test.js');
const argv = process.argv.slice(2), SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null;
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const PHONE = { name: 'phone', width: 375, height: 812, dpr: 2, mobile: true, cpu: 1, ua: UA }, DESK = { name: 'desktop', width: 1280, height: 800, dpr: 1, mobile: false, cpu: 1 };
const T = M.dateKey(), Y = M.prevKey(T);

let fails = 0;
const check = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !info ? '' : ': ' + info}`); };
const shot = async (P, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); const { data } = await P.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); };
const q = s => JSON.stringify(s);
const sideways = P => P.ev(`(() => { const w = innerWidth, over = [...document.querySelectorAll('.mms-sheet, .mms-page, .mms-paper, .mms-row, .mms-res')].filter(e => e.offsetParent && e.getBoundingClientRect().right > w + 1); return document.scrollingElement.scrollWidth > w + 1 || over.length ? (document.scrollingElement.scrollWidth + ' ' + over.map(e => e.className).join(',')) : ''; })()`);
const sheetStill = P => P.until(`(() => { const w = document.querySelector('.mms-sheet-wrap'); return !!w && w.getAnimations({ subtree: true }).every(a => a.playState !== 'running'); })()`, 10000, 'the sheet stops moving');
const errsOf = P => P.errors.filter(e => !e.startsWith('network:'));

await db.query('select 1');
const srv = server().listen(0); await new Promise(r => srv.once('listening', r));
const base = `http://localhost:${srv.address().port}`, api = (p, o = {}) => fetch(base + '/api/v1' + p, { method: o.method || 'GET', headers: Object.assign({ 'content-type': 'application/json' }, o.token ? { authorization: 'Bearer ' + o.token } : {}), body: o.body ? JSON.stringify(o.body) : undefined }).then(r => r.json());
const newPlayer = async h => { const p = await api('/players', { method: 'POST' }); await api('/players/me', { method: 'PATCH', token: p.token, body: { handle: h } }); return p; };
const tb = (a, b) => { const w = a > b ? 0 : 1, log = []; let x = a - (w === 0 ? 1 : 0), y = b - (w === 1 ? 1 : 0); while (x || y) { if (x && (log.length % 2 === 0 || !y)) { log.push(0); x--; } else { log.push(1); y--; } } log.push(w);
  return { key: T, no: M.daily('smash').pick(T).no, won: a > b, score: [a, b], log, helper: 'Off', stats: { errors: 2 }, oppName: 'X', surfaceLabel: 'Grass' }; };
const putRec = (p, game, day, rec) => { const g = Games.get(game); return db.query(`insert into attempts (game, day, player_id, status, division, rank_key, summary, record, submitted_at) values ($1, $2, $3, 'verified', $4, $5, $6, $7, now())`,
  [game, day, p.id, Games.divisionOf(game, rec) || '', Math.round(g.rankKey(rec)), g.summary(rec), rec]); };

// A, B (the player in the browser) and C play today's Smash; B beats A (7-2 against 7-3) and loses to C (7-1). B took A's and C's
// challenges, so B's rivals are A and C. A sends B a rematch from a practice round of yesterday, which B has not played
const A = await newPlayer('Ace_Rabbit'), B = await newPlayer('Baseliner'), C = await newPlayer('Cover_Drive');
await putRec(A, 'smash', T, tb(7, 3)); await putRec(B, 'smash', T, tb(7, 2)); await putRec(C, 'smash', T, tb(7, 1));
const chA = await api('/challenges', { method: 'POST', token: A.token, body: { game: 'smash' } }), chC = await api('/challenges', { method: 'POST', token: C.token, body: { game: 'smash' } });
await api(`/challenges/${chA.code}/take`, { method: 'POST', token: B.token }); await api(`/challenges/${chC.code}/take`, { method: 'POST', token: B.token });
const yA = playDaily(Y, { botSeed: 4 }), rmA = await api('/challenges', { method: 'POST', token: A.token, body: { game: 'smash', round: { record: yA.rec, inputs: yA.inputs }, to: B.friendCode, kind: 'rematch', parent: chA.code } });
const yB = playDaily(Y, { botSeed: 9 }); // a practice round of yesterday for B, for "Make a challenge"
const asB = `localStorage.setItem('mms.player', ${q(JSON.stringify({ id: B.id, token: B.token, handle: 'Baseliner', friendCode: B.friendCode }))});`;
const asA = `localStorage.setItem('mms.player', ${q(JSON.stringify({ id: A.id, token: A.token, handle: 'Ace_Rabbit', friendCode: A.friendCode }))});`;

const release = await heavyLock('rivals-ui'); // one headless Chrome job at a time on this machine
const { cdp, kill } = await launch();
const open = async (prof, url, ready, extra = '') => {
  const P = await openPage(cdp, prof);
  await P.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('ss_help', 'seen'); localStorage.setItem('ss.tut', '1'); localStorage.setItem('g3.guided', '1'); } catch (e) {} window.SIXES_API = '/api/v1'; ${extra}` });
  await P.goto(base + url); await P.until(ready, 120000, url + ' ready'); return P;
};
const SIXES = 'window.__scoutMenu && document.querySelector(".mms-tabbar")', SMASH = 'window.__smash && document.querySelector(".mms-tabbar")';
const SWING = 'window.V3 && document.body.dataset.ready === "1" && document.querySelector("#fam .mms-tabbar") && !document.getElementById("mms-load")';
try {
  check(`setup: the rematch went to Baseliner (${rmA.code})`, rmA.sentTo === 'Baseliner', JSON.stringify(rmA));
  // ---- Boards, Week: this week and this month, Everyone and Rivals ----
  for (const prof of [PHONE, DESK]) {
    const tag = `smash ${prof.name}`, P = await open(prof, '/smash/', SMASH, asB);
    await P.tap('.mms-tabbar [data-tab="board"]'); await P.until(`document.querySelector('[data-scope="week"]') && document.querySelector('.mms-board__head')`, 15000, 'boards'); // the first board has drawn
    await P.tap('[data-scope="week"]');
    const wk = await P.until(`(() => { const h = [...document.querySelectorAll('.mms-board__head')].map(e => e.textContent).join(' | '); return /best 5 days count/.test(h) && h; })()`, 20000, 'week head');
    check(`${tag}: Boards, Week counts the best 5 days: ${wk.replace(/\s+/g, ' ').slice(0, 90)}`, /Max 500/.test(wk));
    await P.tap('[data-league="@rivals"]');
    const rv = await P.until(`(() => { const b = document.querySelector('.mms-paper .mms-board__head b'); const rows = [...document.querySelectorAll('.mms-board__row .mms-board__name')].map(e => e.textContent); return b && b.textContent === 'Friends and rivals' && rows.length ? rows : null; })()`, 10000, 'rival league');
    check(`${tag}: the Friends and rivals chip shows the group's league: ${rv.join(', ')}`, rv.length === 3 && rv.some(n => /Ace_Rabbit/.test(n)) && rv.some(n => /Cover_Drive/.test(n)));
    await P.tap('[data-period="month"]');
    const mo = await P.until(`(() => { const h = [...document.querySelectorAll('.mms-board__head')].map(e => e.textContent).join(' | '); return /best 3 weeks count/.test(h) && h; })()`, 10000, 'month head');
    check(`${tag}: This month counts the best 3 weeks: ${mo.replace(/\s+/g, ' ').slice(0, 110)}`, /Max 1500/.test(mo) && /weeks/.test(mo));
    check(`${tag}: no sideways scroll`, !(await sideways(P)), await sideways(P)); await shot(P, `${tag.replace(' ', '-')}-rivals-month`);
    check(`${tag}: no console errors`, !errsOf(P).length, errsOf(P).slice(0, 3).join(' | '));
    await P.close();
  }
  // ---- Friends and rivals (2026-11-17): the hub strip, as A: Baseliner beat A's Smash score, with Reply ----
  const HUB = `document.querySelector('#tiles .mms-tile')`, badgeOf = (P, tab) => P.ev(`(() => { const b = document.querySelector('.mms-tabbar [data-tab="${tab}"] [data-badge]'); return b && !b.hidden ? b.textContent : ''; })()`);
  for (const prof of [PHONE, DESK]) {
    const tag = `hub ${prof.name}`, P = await open(prof, '/', HUB, asA);
    const t = await P.until(`(() => { const s = document.querySelector('#rivals .mms-rv'); return s && !document.getElementById('rivals').hidden && s.textContent; })()`, 20000, 'hub strip');
    check(`${tag}: the hub strip says Baseliner beat A's Smash score, with Reply`, /Baseliner beat your Smash score/.test(t) && /Baseliner: Won 7-2/.test(t) && /Reply/.test(t), t.slice(0, 200));
    const pos = await P.ev(`document.getElementById('rivals').getBoundingClientRect().top < document.getElementById('tiles').getBoundingClientRect().top`);
    check(`${tag}: the strip sits above the games`, pos);
    check(`${tag}: no sideways scroll`, !(await sideways(P)), await sideways(P)); await shot(P, `${tag.replace(' ', '-')}-strip`);
    check(`${tag}: no console errors`, !errsOf(P).length, errsOf(P).slice(0, 3).join(' | '));
    await P.close();
  }
  // ---- the Smash title as A: the reply moment, the badge, Reply plays a rematch round that goes to Baseliner ----
  for (const prof of [PHONE, DESK]) {
    const tag = `smash ${prof.name} (A)`, P = await open(prof, '/smash/', SMASH, asA);
    const t = await P.until(`(() => { const s = document.querySelector('#titleMount .mms-rv'); return s && s.textContent; })()`, 20000, 'title strip');
    check(`${tag}: the title strip says Baseliner beat A's score on the margin, with Reply`, /Baseliner beat your Smash score on the margin/.test(t) && /Reply/.test(t), t.slice(0, 200));
    check(`${tag}: the Boards tab has a badge: 1`, (await badgeOf(P, 'board')) === '1', await badgeOf(P, 'board'));
    const fit = await P.ev(`(() => { const s = document.querySelector('#titleMount .mms-rv').getBoundingClientRect(), c = document.querySelector('#titleMount .mms-l3').getBoundingClientRect(); return s.bottom <= c.top + 1 && s.top >= 0; })()`);
    check(`${tag}: the strip sits above the daily card, on the screen`, fit);
    await shot(P, `smash-${prof.name}-title-strip-A`);
    if (prof === PHONE) {
      await P.tap('#titleMount [data-rvreply="0"]');
      const rm = await P.until(`(() => { const r = JSON.parse(localStorage.getItem('mms.rematch') || 'null'); return r && document.getElementById('menu').classList.contains('hide') && r; })()`, 20000, 'rematch round');
      check(`${tag}: Reply starts a rematch round of today that goes to Baseliner`, rm.toName === 'Baseliner' && rm.day === T && rm.to === B.friendCode, JSON.stringify(rm));
      await P.goto(base + '/smash/'); await P.until(SMASH, 60000, 'reload');
      const t2 = await P.until(`(() => { const s = document.querySelector('#titleMount .mms-rv'); return s && /Rematch Baseliner/.test(s.textContent) && s.textContent; })()`, 20000, 'rematch row');
      check(`${tag}: after Reply the reply is seen, and the title keeps the rematch to play`, !/beat your Smash score/.test(t2) && (await badgeOf(P, 'board')) === '', t2.slice(0, 160));
      await shot(P, 'smash-phone-title-rematch-A');
    }
    check(`${tag}: no console errors`, !errsOf(P).length, errsOf(P).slice(0, 3).join(' | '));
    await P.close();
  }
  // ---- the Smash title as B: a challenge waits (strip, badge), See all opens Boards, Friends and rivals: the list, records, Challenge ----
  for (const prof of [PHONE, DESK]) {
    const tag = `smash ${prof.name} (B)`, P = await open(prof, '/smash/', SMASH, asB);
    const t = await P.until(`(() => { const s = document.querySelector('#titleMount .mms-rv'); return s && /(wants|sent you) a rematch/.test(s.textContent) && s.textContent; })()`, 20000, 'title strip');
    check(`${tag}: the title strip says Ace_Rabbit wants a rematch, with Play`, /Ace_Rabbit (wants|sent you) a rematch/.test(t) && /Play/.test(t), t.slice(0, 200));
    check(`${tag}: the Boards tab has a badge: 1`, (await badgeOf(P, 'board')) === '1', await badgeOf(P, 'board'));
    await shot(P, `smash-${prof.name}-title-strip-B`);
    await P.tap('#titleMount [data-rvall]');
    const c = await P.until(`(() => { const n = document.querySelector('[data-circle]'); return n && n.querySelector('.mms-rv__who') && document.querySelector('.mms-board__row') && n.textContent; })()`, 20000, 'Friends and rivals tab');
    const tabOn = await P.ev(`document.querySelector('[data-scope="friends"]').getAttribute('aria-selected') + ' ' + document.querySelector('[data-scope="friends"]').textContent`);
    check(`${tag}: See all opens Boards on the Friends and rivals tab`, tabOn === 'true Friends and rivals', tabOn);
    check(`${tag}: the tab lists the waiting challenge, each friend and rival with the record and Challenge`, /Ace_Rabbit (wants|sent you) a rematch/.test(c) && /You lead 1-0/.test(c) && /Cover_Drive leads 1-0/.test(c) && /Challenge/.test(c) && /Copy my link/.test(c), c.slice(0, 300));
    const brd = await P.ev(`[...document.querySelectorAll('.mms-board__row .mms-board__name')].map(e => e.textContent).join(', ')`);
    check(`${tag}: under it, today's board for the group: ${brd}`, /Ace_Rabbit/.test(brd) && /Cover_Drive/.test(brd) && /Baseliner/.test(brd));
    const tw = await P.ev(`(() => { const t = document.querySelector('[data-scope="friends"]'); return t.scrollWidth <= t.clientWidth + 1; })()`);
    check(`${tag}: the tab name fits`, tw);
    check(`${tag}: no sideways scroll`, !(await sideways(P)), await sideways(P)); await shot(P, `smash-${prof.name}-boards-friends`);
    if (prof === PHONE) {
      await P.ev(`document.querySelector('[data-rvwho="${A.friendCode}"]').scrollIntoView({ block: 'center' })`); await P.tap(`[data-rvwho="${A.friendCode}"]`);
      const d = await P.until(`(() => { const s = document.querySelector('.mms-sheet'); return s && s.querySelector('.mms-ch__vs') && s.textContent; })()`, 15000, 'detail sheet');
      check(`${tag}: the detail sheet has the record per game, the last games and Challenge`, /Ace_Rabbit/.test(d) && /You lead 1-0/.test(d) && /Scout Smash/.test(d) && /Won 7-2/.test(d) && /Challenge in Smash/.test(d), d.slice(0, 300));
      await sheetStill(P); check(`${tag}: the detail sheet does not scroll sideways`, !(await sideways(P)), await sideways(P)); await shot(P, 'smash-phone-rival-detail');
      await P.tap('.mms-sheet [data-x]');
      await P.ev(`document.querySelector('[data-rvch="${C.friendCode}"]').scrollIntoView({ block: 'center' })`); await P.tap(`[data-rvch="${C.friendCode}"]`);
      const sent = await (async () => { for (let i = 0; i < 40; i++) { const r = await db.one(`select kind from challenge_invites where from_id = $1 and to_id = $2 and kind = 'challenge'`, [B.id, C.id]); if (r) return r; await new Promise(x => setTimeout(x, 150)); } return null; })();
      check(`${tag}: Challenge sends today's go to Cover_Drive, where it waits`, !!sent);
      await shot(P, 'smash-phone-challenge-sent');
      // no Rivals row in You, Settings any more
      await P.tap('.mms-tabbar [data-tab="you"]');
      if (await P.ev(`!!document.querySelector('[data-you="settings"]')`)) await P.tap('[data-you="settings"]');
      await P.until(`document.querySelector('[data-core="settings"]')`, 10000, 'settings');
      check(`${tag}: Rivals left You, Settings`, await P.ev(`!document.querySelector('[data-core="settings"] [data-go="rivals"]')`));
      // Play on the strip opens the challenge sheet in this game
      await P.tap('.mms-tabbar [data-tab="title"]'); await P.until(`document.querySelector('#titleMount [data-rvplay]')`, 15000, 'strip Play');
      await P.tap(`#titleMount [data-rvplay="${rmA.code}"]`);
      const sh = await P.until(`(() => { const s = document.querySelector('.mms-sheet'); return s && s.querySelector('[data-go]') && s.textContent; })()`, 20000, 'challenge sheet');
      check(`${tag}: Play opens the challenge: a practice round of yesterday`, /Beat Ace_Rabbit/.test(sh) && /Play the round/.test(sh), sh.slice(0, 160));
    }
    check(`${tag}: no console errors`, !errsOf(P).length, errsOf(P).slice(0, 3).join(' | '));
    await P.close();
  }
  // ---- a name before the first challenge taken, and before the first share ----
  { const tag = 'smash phone (guest)', P = await open(PHONE, `/smash/?challenge=${chA.code}`, SMASH);
    await P.until(`(() => { const b = document.querySelector('.mms-sheet [data-go]'); return b && /Take it on/.test(b.textContent); })()`, 20000, 'challenge sheet');
    await sheetStill(P); await P.tap('.mms-sheet [data-go]');
    const nm = await P.until(`(() => { const s = document.querySelector('.mms-sheet'); return s && s.querySelector('#mms-hn') && s.textContent; })()`, 10000, 'name sheet');
    check(`${tag}: taking a challenge asks for a name first`, /Ace_Rabbit sees you as Guest [A-Z0-9]{4}\. Pick a name\?/.test(nm), nm.slice(0, 160));
    await sheetStill(P); await shot(P, 'smash-phone-name-take');
    await P.ev(`document.querySelector('#mms-hn').value = 'New_Rival'; document.querySelector('.mms-sheet [data-save]').click()`);
    const saved = await (async () => { for (let i = 0; i < 40; i++) { const r = await db.one(`select 1 as x from players where handle = 'New_Rival'`); if (r) return true; await new Promise(x => setTimeout(x, 150)); } return false; })();
    const started = await P.until(`document.getElementById('menu').classList.contains('hide') || null`, 20000, 'the daily starts').catch(() => false);
    check(`${tag}: the name is saved, then the daily starts`, saved && !!started);
    check(`${tag}: no console errors`, !errsOf(P).length, errsOf(P).slice(0, 3).join(' | '));
    await P.close(); }
  { const tag = 'smash phone (guest share)', P = await open(PHONE, '/smash/', SMASH);
    await P.until(`localStorage.getItem('mms.player')`, 20000, 'a player');
    await P.ev(`(() => { const conn = MMStudios.connect({ base: '/api/v1' }); const d = document.createElement('div'); d.id = 'rt'; d.className = 'mms'; d.style.cssText = 'position:fixed;inset:0;z-index:30;overflow:auto;background:#0A0805;padding:16px'; document.body.append(d);
      MMStudiosUI.result(d, { game: 'smash', rec: ${q(tb(6, 7))}, conn, store: { conn, streak: () => 1, record: () => null, result: () => Promise.resolve(null) } }); })()`);
    await P.until(`document.querySelector('#rt [data-share]')`, 5000, 'Share'); await P.ev(`document.querySelector('#rt [data-share]').scrollIntoView({ block: 'center' })`); await new Promise(r => setTimeout(r, 300));
    await P.tap('#rt [data-share]');
    const nm = await P.until(`(() => { const s = document.querySelector('.mms-sheet'); return s && s.querySelector('#mms-hn') && s.textContent; })()`, 10000, 'name sheet');
    check(`${tag}: the first share asks for a name first, and offers to share as the guest`, /Your friend sees Guest [A-Z0-9]{4}\. Pick a name/.test(nm) && /Share as Guest/.test(nm), nm.slice(0, 200));
    await sheetStill(P); await shot(P, 'smash-phone-name-share');
    await P.tap('.mms-sheet [data-skip]');
    const gone = await P.until(`!document.querySelector('#mms-hn') || null`, 5000, 'sheet closed').catch(() => false);
    await P.tap('#rt [data-share]'); await new Promise(r => setTimeout(r, 600));
    check(`${tag}: asked once: Not now shares, and the next Share asks nothing`, !!gone && await P.ev(`localStorage.getItem('mms.nameAsked') === '1' && !document.querySelector('#mms-hn')`));
    check(`${tag}: no console errors`, !errsOf(P).length, errsOf(P).slice(0, 3).join(' | '));
    await P.close(); }
  // ---- the result card: the rivals line, Send it back, Rematch; a practice round: Make a challenge ----
  { const tag = 'smash phone', P = await open(PHONE, '/smash/', SMASH, asB);
    const line = await P.ev(`(async () => { const d = document.createElement('div'); document.body.append(d); const conn = MMStudios.connect({ base: '/api/v1' });
      MMStudiosUI.result(d, { game: 'smash', rec: ${q(tb(7, 2))}, conn, store: { conn, streak: () => 1, record: () => null, result: () => Promise.resolve({ status: 'verified', rank: 2, total: 3, percentile: 50 }) } });
      for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 100)); const n = d.querySelector('[data-rivals]'), w = d.querySelector('[data-waiting]');
        if (n && !n.hidden && w && !w.hidden) { const t = [n.textContent, w.textContent, !!w.querySelector('[data-playch]')]; d.remove(); return t; } } d.remove(); return ['', '', false]; })()`);
    check(`${tag}: the result card says: ${line[0]}`, line[0] === 'You beat 1 of your 2 rivals today');
    check(`${tag}: and lists the challenge that waits, with Play: ${line[1].replace(/\s+/g, ' ').trim()}`, /Ace_Rabbit sent you a rematch/.test(line[1]) && line[2]);
    // B's ranked go beat A's challenge: the head-to-head with Send it back and Rematch
    await P.ev(`(async () => { const conn = MMStudios.connect({ base: '/api/v1' }); conn.social.keepChallenge(await conn.social.challenge(${q(chA.code)})); window.__again = 0;
      const d = document.createElement('div'); d.id = 'rt'; d.className = 'mms'; d.style.cssText = 'position:fixed;inset:0;z-index:9999;overflow:auto;background:#0A0805;padding:16px'; document.body.append(d); // on top of the game's screens
      MMStudiosUI.result(d, { game: 'smash', rec: ${q(tb(7, 2))}, conn, onAgain: () => { window.__again = 1; }, store: { conn, streak: () => 1, record: () => null, result: () => Promise.resolve({ status: 'verified', rank: 2, total: 3, percentile: 50 }) } }); })()`);
    await P.until(`(() => { const b = document.querySelector('#rt [data-back]'); return b && b.offsetParent; })()`, 15000, 'Send it back');
    const vs = await P.ev(`document.querySelector('#rt [data-vs]').textContent`);
    check(`${tag}: a won challenge shows Send it back and Rematch`, /You beat Ace_Rabbit/.test(vs) && /Send it back/.test(vs) && /Rematch/.test(vs), vs.slice(0, 160));
    await P.ev(`document.querySelector('#rt [data-back]').scrollIntoView({ block: 'center' })`); await new Promise(r => setTimeout(r, 1500));
    await P.tap('#rt [data-back]');
    const inv = await (async () => { for (let i = 0; i < 40; i++) { const r = await db.one(`select kind from challenge_invites where from_id = $1 and to_id = $2 and kind = 'back'`, [B.id, A.id]); if (r) return r; await new Promise(x => setTimeout(x, 150)); } return null; })();
    check(`${tag}: Send it back sends B's go to Ace_Rabbit as a challenge`, !!inv);
    await P.tap('#rt [data-rematch]');
    const rm = await P.ev(`({ again: window.__again, rm: JSON.parse(localStorage.getItem('mms.rematch') || 'null') })`);
    check(`${tag}: Rematch keeps the rival and plays the same day's round again`, rm.again === 1 && rm.rm && rm.rm.toName === 'Ace_Rabbit' && rm.rm.day === T, JSON.stringify(rm));
    await P.ev(`localStorage.removeItem('mms.rematch'); document.getElementById('rt').remove()`);
    // a practice round of yesterday: Make a challenge, then Share the challenge
    await P.ev(`(() => { const conn = MMStudios.connect({ base: '/api/v1' }), round = ${q({ rec: yB.rec, inputs: yB.inputs })}; const d = document.createElement('div'); d.id = 'rp'; d.className = 'mms'; d.style.cssText = 'position:fixed;inset:0;z-index:9999;overflow:auto;background:#0A0805;padding:16px'; document.body.append(d); // on top of the game's screens
      MMStudiosUI.result(d, { game: 'smash', rec: round.rec, conn, practice: true, store: { conn, streak: () => 1, record: () => null, result: () => Promise.resolve(null), lastRound: () => round, rematchResult: () => Promise.resolve(null), challengeResult: () => Promise.resolve(null) } }); })()`);
    const cta0 = await P.until(`(() => { const b = document.querySelector('#rp [data-share]'); return b && b.textContent; })()`, 5000, 'practice CTA');
    check(`${tag}: a practice round offers Make a challenge`, cta0 === 'Make a challenge', cta0);
    await P.ev(`document.querySelector('#rp [data-share]').scrollIntoView({ block: 'center' })`); await new Promise(r => setTimeout(r, 300)); await P.tap('#rp [data-share]');
    const cta1 = await P.until(`(() => { const b = document.querySelector('#rp [data-share]'); return b && /Share the challenge/.test(b.textContent) && b.textContent; })()`, 20000, 'challenge made');
    const made = await db.one(`select count(*)::int as n from challenges c join rounds r on r.id = c.round_id where c.player_id = $1`, [B.id]);
    check(`${tag}: the round becomes a challenge (checked by the replay), then the button shares it`, cta1 === 'Share the challenge' && made.n === 1, `${cta1}, ${made.n} round challenges`);
    check(`${tag}: no console errors`, !errsOf(P).length, errsOf(P).slice(0, 3).join(' | '));
    await P.close(); }
  // ---- the strip and the badge in Sixes and Swing (as B), phone and desktop; no Rivals row in You, Settings ----
  for (const prof of [PHONE, DESK]) {
    const P = await open(prof, '/sixes/prototype/index.html', SIXES, asB), tag = `sixes ${prof.name}`;
    const t = await P.until(`(() => { const s = document.querySelector('#ss-core-title .mms-rv'); return s && /(wants|sent you) a rematch/.test(s.textContent) && s.textContent; })()`, 20000, 'sixes strip');
    check(`${tag}: the title strip says Ace_Rabbit wants a rematch`, /Ace_Rabbit (wants|sent you) a rematch/.test(t), t.slice(0, 160));
    check(`${tag}: the Boards tab has a badge: 1`, (await badgeOf(P, 'leaderboard')) === '1', await badgeOf(P, 'leaderboard'));
    check(`${tag}: no sideways scroll`, !(await sideways(P)), await sideways(P)); await shot(P, `sixes-${prof.name}-title-strip`);
    if (prof === PHONE) { await P.tap('.mms-tabbar [data-tab="you"]'); await P.until(`document.querySelector('[data-core="settings"]')`, 10000, 'sixes settings');
      check(`${tag}: Rivals left You, Settings`, await P.ev(`!document.querySelector('[data-core="settings"] [data-go="rivals"]')`)); }
    check(`${tag}: no console errors`, !errsOf(P).length, errsOf(P).slice(0, 3).join(' | ')); await P.close();
  }
  for (const prof of [PHONE, DESK]) {
    const gap = () => new Promise(r => setTimeout(r, 400)), P = await open(prof, '/swing/', SWING, asB), tag = `swing ${prof.name}`;
    const t = await P.until(`(() => { const s = document.querySelector('#titleMount .mms-rv'); return s && /(wants|sent you) a rematch/.test(s.textContent) && s.textContent; })()`, 20000, 'swing strip');
    check(`${tag}: the title strip says Ace_Rabbit wants a rematch`, /Ace_Rabbit (wants|sent you) a rematch/.test(t), t.slice(0, 160));
    check(`${tag}: the Boards tab has a badge: 1`, (await badgeOf(P, 'board')) === '1', await badgeOf(P, 'board'));
    check(`${tag}: no sideways scroll`, !(await sideways(P)), await sideways(P)); await shot(P, `swing-${prof.name}-title-strip`);
    if (prof === PHONE) { await gap(); await P.tap('#fam .mms-tabbar [data-tab="you"]'); await P.until(`document.querySelector('#youMount [data-core="settings"]')`, 10000, 'swing settings');
      check(`${tag}: Rivals left You, Settings`, await P.ev(`!document.querySelector('#youMount [data-core="settings"] [data-go="rivals"]')`)); }
    check(`${tag}: no console errors`, !errsOf(P).length, errsOf(P).slice(0, 3).join(' | ')); await P.close();
  }
} catch (e) { fails++; console.log('FAIL ' + e.message); }
finally { cdp.close(); kill(); srv.close(); await db.end(); await TDB.drop(); release(); }
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
