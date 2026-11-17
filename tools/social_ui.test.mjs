#!/usr/bin/env node
// Challenge links, friend leagues and the share card in the browser (SOCIAL.md): Smash, Sixes, Swing and the hub against the real API and a
// local Postgres, in a throwaway headless Chrome, at phone size (375x812, touch) and desktop size (1280x800). Locks:
//   - /c/<code> sends a person to the game with the challenge; the sheet names the sender and the target; "Take it on" starts the
//     ranked daily; the daily card shows the target; the address is clean;
//   - a challenge from an earlier day starts a practice round of that day ("Challenge round"), never today's ranked go;
//   - the result card shows the head-to-head;
//   - a league link joins the league; Boards, Week has the league chip and its board; You, Leagues starts a league;
//   - the share is prepared before the tap: a challenge link and the API's 1200 x 630 card;
//   - no screen scrolls sideways on a phone, and the console has no errors.
// node tools/social_ui.test.mjs [--shots <dir>]      (a database of its own for each run, tools/testdb.js; TEST_DATABASE_URL overrides)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { launch, openPage } from './smoke.mjs';

const TDB = createRequire(import.meta.url)('./testdb.js')('mmstudios_uitest'); // a database of its own for this run (TEST_DATABASE_URL overrides)
await TDB.ready;
const require = createRequire(import.meta.url), M = require('../core/mm-studios-core.js'), Games = require('../core/games.js'), db = require('../api/_lib/db.js'), { server } = require('../dev.js');
const { playDaily, playRound } = require('../api/replay-test.js');
const argv = process.argv.slice(2), SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null;
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const PHONE = { name: 'phone', width: 375, height: 812, dpr: 2, mobile: true, cpu: 1, ua: UA }, DESK = { name: 'desktop', width: 1280, height: 800, dpr: 1, mobile: false, cpu: 1 };
const T = M.dateKey(), Y = M.prevKey(T);

let fails = 0;
const check = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !info ? '' : ': ' + info}`); };
const shot = async (P, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); const { data } = await P.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); };
const q = s => JSON.stringify(s);
const sideways = P => P.ev(`(() => { const w = innerWidth, over = [...document.querySelectorAll('.mms-sheet, .mms-page, .mms-paper, .mms-row, .mms-l3')].filter(e => e.offsetParent && e.getBoundingClientRect().right > w + 1); return document.scrollingElement.scrollWidth > w + 1 || over.length ? (document.scrollingElement.scrollWidth + ' ' + over.map(e => e.className).join(',')) : ''; })()`);
const sheetStill = P => P.until(`(() => { const w = document.querySelector('.mms-sheet-wrap'); return !!w && w.getAnimations({ subtree: true }).every(a => a.playState !== 'running'); })()`, 10000, 'the sheet stops moving');
const errsOf = P => P.errors.filter(e => !e.startsWith('network:'));

await db.query('select 1');
await db.query('truncate players, attempts, clubs, club_members, friends, club_picks, club_joins, challenges, challenge_players, leagues, league_members cascade');
const srv = server().listen(0); await new Promise(r => srv.once('listening', r));
const base = `http://localhost:${srv.address().port}`, api = (p, o = {}) => fetch(base + '/api/v1' + p, { method: o.method || 'GET', headers: Object.assign({ 'content-type': 'application/json' }, o.token ? { authorization: 'Bearer ' + o.token } : {}), body: o.body ? JSON.stringify(o.body) : undefined }).then(r => r.json());
const newPlayer = async h => { const p = await api('/players', { method: 'POST' }); if (h) await api('/players/me', { method: 'PATCH', token: p.token, body: { handle: h } }); return p; };
const putRec = (p, game, day, rec, status = 'verified') => { const g = Games.get(game); return db.query(`insert into attempts (game, day, player_id, status, division, rank_key, summary, record, submitted_at) values ($1, $2, $3, $4, $5, $6, $7, $8, now())`,
  [game, day, p.id, status, Games.divisionOf(game, rec) || '', Math.round(g.rankKey(rec)), g.summary(rec), rec]); };

// the sender: a verified Smash daily today and yesterday, each with a challenge; a Sixes result today with a challenge; a league
const S = await newPlayer('Ace_Rabbit');
await putRec(S, 'smash', T, playDaily(T, { botSeed: 7 }).rec); await putRec(S, 'smash', Y, playDaily(Y, { botSeed: 7 }).rec);
const sixRec = { key: T, no: Games.today('sixes', T).no, runs: 31, wkts: 1, balls: 12, log: [4, 6, 1, 0, 6, 4, 'W', 1, 1, 4, 0, 4], venueLabel: Games.today('sixes', T).context, helper: 'Off', bat: 'hopaburra' };
await putRec(S, 'sixes', T, sixRec);
const chT = await api('/challenges', { method: 'POST', token: S.token, body: { game: 'smash' } }), chY = await api('/challenges', { method: 'POST', token: S.token, body: { game: 'smash', day: Y } });
const chX = await api('/challenges', { method: 'POST', token: S.token, body: { game: 'sixes' } });
// a Swing Daily Round today with its stroke log, so its challenge carries the ghost of the sender's real flights
const swR = playRound(T, 'daily'); { const g = Games.get('swing'); await db.query(`insert into attempts (game, day, player_id, status, division, rank_key, summary, record, inputs, submitted_at) values ('swing', $1, $2, 'verified', '', $3, $4, $5, $6, now())`, [T, S.id, Math.round(g.rankKey(swR.rec)), g.summary(swR.rec), swR.rec, JSON.stringify(swR.inputs)]); }
const chW = await api('/challenges', { method: 'POST', token: S.token, body: { game: 'swing' } });
const lg = await api('/leagues', { method: 'POST', token: S.token, body: { name: 'Tuesday Nets' } });
const lastMon = M.addDays(M.weekStart(T), -7); await putRec(S, 'smash', lastMon, { key: lastMon, won: true, score: [7, 2], log: [1, 1, 0, 0, 0, 0, 0, 0, 0], helper: 'Off', stats: { errors: 1 } });
await putRec(S, 'sixes', lastMon, Object.assign({}, sixRec, { key: lastMon })); // the Sixes Week board counts Sixes only

const { cdp, kill } = await launch();
const open = async (prof, url, ready, extra = '') => {
  const P = await openPage(cdp, prof);
  await P.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('ss_help', 'seen'); } catch (e) {} window.SIXES_API = '/api/v1'; ${extra}` });
  await P.goto(base + url); await P.until(ready, 120000, url + ' ready'); return P;
};
const SWING = 'window.V3 && document.body.dataset.ready === "1" && document.querySelector("#fam .mms-tabbar") && !document.getElementById("mms-load")', SIXES = 'window.__scoutMenu && document.querySelector(".mms-tabbar")', SMASH = 'window.__smash && document.querySelector(".mms-tabbar") && document.querySelector(".mms-l3")';
try {
  for (const prof of [PHONE, DESK]) {
    const tag = `smash ${prof.name}`;
    // ---- a challenge link for today: the sheet, the target on the card, Take it on starts the ranked daily ----
    const P = await open(prof, `/c/${chT.code}`, SMASH);
    const sh = await P.until(`(() => { const h = document.querySelector('.mms-sheet h2'); return h && document.querySelector('.mms-sheet [data-go]') ? { h: h.textContent, t: document.querySelector('.mms-sheet').textContent } : null; })()`, 20000, 'challenge sheet');
    check(`${tag}: /c/<code> opens Smash with the challenge sheet: ${sh.h}`, sh.h === 'Beat Ace_Rabbit' && /Your ranked go today is your answer/.test(sh.t), sh.t.slice(0, 200));
    check(`${tag}: the address is clean`, (await P.ev('location.pathname + location.search')) === '/smash/', await P.ev('location.pathname + location.search'));
    check(`${tag}: the challenge is kept on the device`, (await P.ev(`JSON.parse(localStorage.getItem('mms.challenges')).find(c => c.game === 'smash').code`)) === chT.code);
    await sheetStill(P); await shot(P, `${tag.replace(' ', '-')}-challenge-sheet`);
    check(`${tag}: the sheet does not scroll sideways`, !(await sideways(P)), await sideways(P));
    await P.tap('.mms-sheet [data-x]');
    const strip = await P.until(`(() => { const s = document.querySelector('.mms-l3__ch'); return s && s.textContent; })()`, 10000, 'target strip');
    check(`${tag}: the daily card shows the target: ${strip}`, /^Beat Ace_Rabbit/.test(strip) && !/practice round/.test(strip));
    check(`${tag}: the daily card does not scroll sideways`, !(await sideways(P)), await sideways(P)); await shot(P, `${tag.replace(' ', '-')}-title-target`);
    // ---- Take it on: the ranked daily (then leave it, which ends it as it stood) ----
    await P.ev(`window.__smash.api.startMatch && 0`); // the game is loaded
    await P.ev(`(async () => { const v = await MMStudios.connect({ base: '/api/v1' }).social.challenge(${q(chT.code)}); MMStudiosUI.challengeSheet(MMStudios.connect({ base: '/api/v1' }), v, { onPlay: () => document.querySelector('.mms-l3 [data-play]').click() }); })()`);
    await P.until(`document.querySelector('.mms-sheet [data-go]')`, 10000, 'sheet again'); await sheetStill(P); await P.tap('.mms-sheet [data-go]');
    const go = await P.until(`(() => { const G = window.__smash; return G.cur && G.cur.mode === 'daily' && G.cur.daily ? { key: G.cur.daily.key, practice: !!G.cur.daily.practice } : null; })()`, 20000, 'daily started');
    check(`${tag}: Take it on starts today's ranked daily`, go.key === T && !go.practice, JSON.stringify(go));
    check(`${tag}: no console errors`, !errsOf(P).length, errsOf(P).slice(0, 3).join(' | '));
    await P.close();
  }
  // ---- a challenge from yesterday: a practice round of yesterday, not today's ranked go ----
  { const P = await open(PHONE, `/smash/?challenge=${chY.code}`, SMASH);
    const t = await P.until(`(() => { const s = document.querySelector('.mms-sheet'); return s && s.querySelector('[data-go]') ? s.textContent : null; })()`, 20000, 'past sheet');
    check('smash phone: a challenge from yesterday offers a practice round of that day', /Play that day in a practice round/.test(t) && /Play the round/.test(t), t.slice(0, 160));
    await sheetStill(P); await P.tap('.mms-sheet [data-go]');
    const go = await P.until(`(() => { const G = window.__smash; return G.cur && G.cur.mode === 'daily' && G.cur.daily ? { key: G.cur.daily.key, practice: !!G.cur.daily.practice, banner: G.banner && G.banner.text } : null; })()`, 20000, 'round started');
    check('smash phone: Play the round starts a practice round of yesterday ("Challenge round")', go.key === Y && go.practice && go.banner === 'Challenge round', JSON.stringify(go));
    const me = await P.ev(`JSON.parse(localStorage.getItem('mms.player')).id`), live = await db.one(`select count(*)::int as n from attempts where player_id = $1`, [me]);
    check("smash phone: the round never starts a ranked go on the server", live.n === 0, live.n + ' attempts');
    // the head-to-head on a result card (the card the game shows after the round)
    const vs = await P.ev(`(async () => { const conn = MMStudios.connect({ base: '/api/v1' }), v = await conn.social.challenge(${q(chY.code)}); v.mine = { source: 'practice', summary: 'Won 7-3', outcome: 'win', line: 'You beat Ace_Rabbit on the margin' };
      const d = document.createElement('div'); document.body.append(d); const rec = { key: ${q(Y)}, no: v.no, won: true, score: [7, 3], log: [0, 0, 1, 0, 1, 0, 1, 0, 0, 0], oppName: 'X', surfaceLabel: 'Grass', helper: 'Off' };
      MMStudiosUI.result(d, { game: 'smash', rec, practice: true, conn, store: { streak: () => 0, record: () => null, result: () => Promise.resolve(null), challengeResult: () => Promise.resolve(v) } });
      await new Promise(r => setTimeout(r, 80)); const n = d.querySelector('[data-vs]'), t = n && !n.hidden ? n.textContent : ''; d.remove(); return t; })()`);
    check('smash phone: the result card shows the head-to-head', /You beat Ace_Rabbit on the margin/.test(vs) && /Won 7-3/.test(vs), vs);
    check('smash phone: no console errors', !errsOf(P).length, errsOf(P).slice(0, 3).join(' | '));
    await P.close(); }
  // ---- Sixes: a challenge link and a league link; Boards, Week; You, Leagues ----
  for (const prof of [PHONE, DESK]) {
    const tag = `sixes ${prof.name}`;
    const P = await open(prof, `/sixes/prototype/index.html?challenge=${chX.code}&league=${lg.code}`, SIXES);
    const sh = await P.until(`(() => { const h = document.querySelector('.mms-sheet h2'); return h && h.textContent; })()`, 20000, 'sixes challenge sheet');
    check(`${tag}: a challenge link opens Sixes with the sheet`, sh === 'Beat Ace_Rabbit', sh);
    const joined = await P.until(`(() => { const t = document.querySelector('.mms-toast'); return t && /Tuesday Nets/.test(t.textContent) && t.textContent; })()`, 10000, 'league toast');
    check(`${tag}: the league link joins Tuesday Nets and says so`, /You joined Tuesday Nets/.test(joined), joined);
    await sheetStill(P); await shot(P, `${tag.replace(' ', '-')}-challenge-sheet`); await P.tap('.mms-sheet [data-x]');
    await P.tap('.mms-tabbar [data-tab="leaderboard"]'); await P.until(`document.querySelector('[data-scope="week"]')`, 10000, 'boards');
    await P.tap('[data-scope="week"]'); await P.until(`document.querySelector('[data-league]:not([data-league=""])')`, 10000, 'league chip');
    await P.tap(`[data-league=${q(lg.code)}]`);
    const head = await P.until(`(() => { const h = document.querySelector('.mms-paper .mms-board__head b'); return h && h.parentElement.textContent; })()`, 10000, 'league board');
    check(`${tag}: Boards, Week shows the league board with last week's winner`, /Tuesday Nets/.test(head) && /Last week: Ace_Rabbit won/.test(head), head);
    check(`${tag}: the league board does not scroll sideways`, !(await sideways(P)), await sideways(P)); await shot(P, `${tag.replace(' ', '-')}-league-week`);
    await P.tap('.mms-tabbar [data-tab="you"]'); await P.until(`document.querySelector('[data-core="settings"] [data-go="leagues"]')`, 10000, 'Leagues row');
    check(`${tag}: You has a Leagues row that names Tuesday Nets`, /Tuesday Nets/.test(await P.ev(`document.querySelector('[data-core="settings"] [data-go="leagues"]').textContent`)));
    await P.tap('[data-core="settings"] [data-go="leagues"]'); await P.until(`document.querySelector('.mms-sheet #mms-ln')`, 10000, 'league sheet'); await sheetStill(P);
    await P.ev(`document.querySelector('#mms-ln').value = ${q('Nets ' + prof.name)}`); await P.tap('.mms-sheet [data-lnew]');
    await P.until(`JSON.parse(localStorage.getItem('mms.leagues') || '[]').some(l => l.name === ${q('Nets ' + prof.name)})`, 10000, 'league made');
    check(`${tag}: You, Leagues starts a league`, true);
    check(`${tag}: the league sheet does not scroll sideways`, !(await sideways(P)), await sideways(P)); await shot(P, `${tag.replace(' ', '-')}-league-sheet`);
    check(`${tag}: no console errors`, !errsOf(P).length, errsOf(P).slice(0, 3).join(' | '));
    await P.close();
  }
  // ---- Swing (core/GAME-CONTRACT.md): the challenge link and sheet, Take it on with the sender's ghost, Boards with the league, You with Leagues ----
  { const gap = () => new Promise(r => setTimeout(r, 400)); // Swing drops a second tap on a button within 350 ms (its double-tap zoom guard, game.js)
    const tag = 'swing phone', P = await open(PHONE, `/c/${chW.code}`, SWING, `localStorage.setItem('ss.tut', '1'); localStorage.setItem('g3.guided', '1');`);
    const sh = await P.until(`(() => { const h = document.querySelector('.mms-sheet h2'); return h && document.querySelector('.mms-sheet [data-go]') ? { h: h.textContent, t: document.querySelector('.mms-sheet').textContent } : null; })()`, 30000, 'swing challenge sheet');
    check(`${tag}: /c/<code> opens Swing with the challenge sheet in golf words`, sh.h === 'Beat Ace_Rabbit' && /The same holes and wind for everyone/.test(sh.t), sh.t.slice(0, 200));
    check(`${tag}: the address is clean`, (await P.ev('location.pathname + location.search')) === '/swing/', await P.ev('location.pathname + location.search'));
    await sheetStill(P); await shot(P, 'swing-phone-challenge-sheet'); check(`${tag}: the sheet does not scroll sideways`, !(await sideways(P)), await sideways(P));
    await gap(); await P.tap('.mms-sheet [data-go]');
    const go = await P.until(`(() => window.V3.R && window.V3.ghost ? { key: V3.R.key, mode: V3.R.mode, ghost: V3.ghost.name, gholes: V3.ghost.holes.length } : null)()`, 20000, 'round with the ghost');
    check(`${tag}: Take it on starts today's Daily Round with the sender's ghost`, go.key === T && go.mode === 'daily' && go.ghost === 'Ace_Rabbit' && go.gholes === 3, JSON.stringify(go));
    const live = await P.until(`(() => window.V3.ranked)()`, 15000, 'ranked'); check(`${tag}: the round is the ranked go`, !!live);
    await P.ev(`V3.api.toMenu()`); await P.until(`document.querySelector('#fam .mms-tabbar [data-tab="board"]')`, 10000, 'tab bar');
    const tabs = await P.ev(`[...document.querySelectorAll('#fam .mms-tabbar [data-tab]')].map(b => b.dataset.tab).join(',')`);
    check(`${tag}: the tab bar is Today, Practice, Boards, You`, tabs === 'title,practice,board,you', tabs);
    await gap(); await P.tap('#fam .mms-tabbar [data-tab="board"]'); await P.until(`document.querySelector('#boardMount [data-scope="week"]')`, 10000, 'swing boards');
    await gap(); await P.tap('#boardMount [data-scope="week"]'); await P.until(`document.querySelector('#boardMount [data-league]')`, 10000, 'league chips');
    check(`${tag}: Boards has the core scopes and the Week league chips`, (await P.ev(`[...document.querySelectorAll('#boardMount [data-scope]')].map(b => b.dataset.scope).join(',')`)).includes('week'));
    check(`${tag}: the board does not scroll sideways`, !(await sideways(P)), await sideways(P)); await shot(P, 'swing-phone-boards');
    await gap(); await P.tap('#fam .mms-tabbar [data-tab="you"]'); await P.until(`document.querySelector('#youMount [data-core="settings"] [data-go="leagues"]')`, 10000, 'Leagues row');
    check(`${tag}: You has the core settings with Leagues, Rivals, Send feedback and Privacy, and the bag (no Clubs since 2026-11-03)`, await P.ev(`['leagues', 'rivals', 'feedback', 'privacy'].every(k => document.querySelector('#youMount [data-go="' + k + '"]')) && !document.querySelector('#youMount [data-go="clubs"]') && !!document.querySelector('#youMount [data-bag]')`));
    await shot(P, 'swing-phone-you');
    check(`${tag}: no console errors`, !errsOf(P).length, errsOf(P).slice(0, 3).join(' | '));
    await P.close(); }
  // ---- the share is ready before the tap: the challenge link and the API card ----
  { const P = await open(PHONE, '/smash/', SMASH, `localStorage.setItem('mms.player', ${q(JSON.stringify({ id: S.id, token: S.token, handle: 'Ace_Rabbit', friendCode: S.friendCode }))});`);
    const pre = await P.ev(`(async () => { const r = await MMStudiosUI.prepareShare(MMStudios.connect({ base: '/api/v1' }), 'smash', ${q(T)}, 'https://mmstudios.games/smash/'); return { code: r.code, page: r.page, type: r.blob && r.blob.type, size: r.blob && r.blob.size }; })()`);
    check('smash phone: the share is prepared: the same challenge link and a PNG card from the API', pre.code === chT.code && pre.page === `https://mmstudios.games/c/${chT.code}` && pre.type === 'image/png' && pre.size > 20000, JSON.stringify(pre));
    await P.close(); }
  // ---- the hub: a league link ----
  { const P = await open(DESK, `/?league=${lg.code}`, 'document.querySelector("#board .mms-tabs")');
    check('hub desktop: a league link says the player joined', /You joined Tuesday Nets/.test(await P.until(`(() => { const t = document.querySelector('.mms-toast'); return t && t.textContent; })()`, 10000, 'hub toast')));
    check('hub desktop: no console errors', !errsOf(P).length, errsOf(P).slice(0, 3).join(' | ')); await P.close(); }
  // ---- the card in link previews at their real sizes: X (summary_large_image, 506 wide in the timeline), Reddit (a feed card and the
  // 140 x 140 thumbnail of the old layout). These are screenshots to look at; the checks are only that each preview loads ----
  { const P = await openPage(cdp, DESK), img = `${base}/api/v1/cards/${chX.code}.png`;
    await P.goto(`${base}/core/brand/mm-ears-cream.png`); // a page on the same origin as the card
    await P.ev(`document.body.style.cssText = 'margin:0;padding:24px;background:#fff;font:14px system-ui;display:flex;flex-direction:column;gap:24px';
      document.body.innerHTML = '<div><p>X, timeline, 506 x 265</p><div style="width:506px;height:265px;border-radius:16px;overflow:hidden;border:1px solid #cfd9de"><img src="${img}" style="width:506px;height:265px;object-fit:cover"></div></div>'
        + '<div><p>Reddit, feed card, 568 wide</p><div style="width:568px;border-radius:12px;overflow:hidden;border:1px solid #ccc"><img src="${img}" style="width:568px;display:block"></div></div>'
        + '<div><p>Reddit, old layout thumbnail, 140 x 140</p><img src="${img}" style="width:140px;height:140px;object-fit:cover"></div>';
      0`);
    const loaded = await P.until(`[...document.images].every(i => i.complete && i.naturalWidth === 1200 && i.naturalHeight === 630)`, 15000, 'preview images');
    check('the card loads at 1200 x 630 in the X and Reddit preview sizes', !!loaded);
    await shot(P, 'previews-x-reddit'); await P.close(); }
} catch (e) { fails++; console.log('FAIL ' + e.message); }
finally { cdp.close(); kill(); srv.close(); await db.end(); await TDB.drop(); }
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
