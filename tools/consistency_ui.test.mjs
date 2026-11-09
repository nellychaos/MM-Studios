#!/usr/bin/env node
// The shared surfaces in the browser (CONSISTENCY.md): Smash and Sixes against the real API and a local Postgres, in a throwaway
// headless Chrome, at phone size (375x812, touch) and desktop size (1280x800). Locks, for each game:
//   - the settings are the core panel: the sections Play, Sound, Access, More, and the More rows How to play, the lab, Your player,
//     Clubs, Leagues, Send feedback (the feedback sheet, with Copy details in it), Privacy;
//   - How to play is the core layout: the header "How to play", the Touch and Desktop choice (it redraws the cards), drawn cards;
//   - the pause is the core sheet: "Paused", Resume, Settings, How to play, Leave;
//   - a match or an innings ends on the core result card: Play again, then Practice and Stats, and "Helper <level>" in the meta line;
//   - the daily ends on the core result card: Share (Make a challenge after a practice round), then Boards and Play again;
//   - both games show the same words on each of these surfaces, no heading mixes two colours, no screen scrolls sideways on a phone,
//     and the console has no errors.
// node tools/consistency_ui.test.mjs [--shots <dir>] [--only phone|desktop] [--game smash|sixes]
//   (a database of its own for each run, tools/testdb.js; TEST_DATABASE_URL overrides)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { launch, openPage, sleep } from './smoke.mjs';

const TDB = createRequire(import.meta.url)('./testdb.js')('mmstudios_uitest'); // a database of its own for this run (TEST_DATABASE_URL overrides)
await TDB.ready;
const require = createRequire(import.meta.url), { server } = require('../dev.js');
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const SHOTS = opt('shots'), ONLY = opt('only'), GAME = opt('game');
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const VIEWS = [{ name: 'phone', width: 375, height: 812, dpr: 2, mobile: true, cpu: 1, ua: UA }, { name: 'desktop', width: 1280, height: 800, dpr: 1, mobile: false, cpu: 1 }].filter(v => !ONLY || v.name === ONLY);

let fails = 0;
const check = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !info ? '' : ': ' + info}`); };
const shot = async (P, name) => { if (!SHOTS) return; await sleep(900); /* past the fade-in of a screen or a sheet */ fs.mkdirSync(SHOTS, { recursive: true }); const { data } = await P.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); };
const text = sel => `[...document.querySelectorAll(${JSON.stringify(sel)})].filter(e => e.offsetParent || e.getClientRects().length).map(e => e.textContent.replace(/\\s+/g, ' ').trim())`;
// console errors, less the Sixes home-screen icons: index.html links apple-touch-icon*.png, which are not in the repo yet (a known gap, not a surface)
const errs = P => P.errors.filter(e => !/apple-touch-icon[-\d]*\.png/.test(e));
const sideways = `(() => { const w = innerWidth; return document.scrollingElement.scrollWidth > w + 1 ? 'page ' + document.scrollingElement.scrollWidth : [...document.querySelectorAll('[data-core], [data-core] *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > w + 1).slice(0, 3).map(e => e.className).join(','); })()`;
// a heading in one colour: every piece of text inside it has the heading's colour
const duotone = `[...document.querySelectorAll('[data-core] h1, [data-core] h2, .mms-sheet h2')].filter(h => h.offsetParent).map(h => { const c = getComputedStyle(h).color; return [...h.querySelectorAll('*')].some(x => x.textContent.trim() && getComputedStyle(x).color !== c) ? h.textContent : ''; }).filter(Boolean)`;

// how to reach each surface in each game (the same routes a player takes, through the game's own debug hooks)
const GAMES = {
  smash: { url: '/smash/', lab: 'Rally Lab', ready: `!!(window.__smash && document.querySelector('#titleMount .mms-l3'))`,
    boards: `document.querySelector('.mms-tabbar [data-tab="board"]').click()`,
    settings: `(() => { document.querySelector('[data-tab="you"]').click(); const b = document.querySelector('[data-you="settings"]'); if (b) b.click(); })()`,
    howto: `document.querySelector('[data-core="settings"] [data-go="howto"]').click()`,
    play: `window.__smash.api.startMatch()`, pause: `document.getElementById('bMenu').click()`,
    finish: `(() => { const G = window.__smash; for (let i = 0; i < 400 && G.match && G.match.winner == null; i++) { G.S.result = Object.assign({}, G.S.result || {}, { winner: i % 3 ? 'H' : 'O', how: 'winner' }); G.api.onResult(); } return G.match && G.match.winner != null; })()`,
    daily: `(() => { const T = MMStudiosGames.today('smash'); window.__smash.api.startMatch({ mode: 'daily', opp: T.opp, surface: T.surface, daily: { key: T.key, no: T.no, seed: T.seed, firstServer: T.firstServer, practice: true } }); })()` },
  sixes: { url: '/sixes/prototype/index.html', lab: 'Shot Lab', ready: `!!(window.__scoutMenu && document.querySelector('#ss-core-title .mms-l3'))`,
    boards: `window.__scoutMenu.go('leaderboard')`, settings: `window.__scoutMenu.go('settings')`, howto: `document.querySelector('[data-core="settings"] [data-go="howto"]').click()`,
    play: `(() => { const M = window.__scoutMenu; M.state.mode = 'ranked'; M.startGame(); })()`, pause: `window.__scoutMenu.pause()`,
    finish: `(window.__scoutMenu.showResult({ runs: 23, wkts: 1, balls: 12, log: '14·62W1··41' }), true)`,
    daily: `window.__scoutMenu.startDaily()`, dailyFinish: `(window.__scoutMenu.showResult({ runs: 17, wkts: 2, balls: 12, log: '1·4·W26·W··4' }), true)` },
};

const srv = server(); await new Promise(r => srv.listen(0, '127.0.0.1', r)); const BASE = `http://127.0.0.1:${srv.address().port}`;
const { cdp, kill } = await launch();
const seen = {}; // the words each game shows on each surface, compared at the end
try {
  for (const [id, g] of Object.entries(GAMES)) {
    if (GAME && GAME !== id) continue;
    for (const v of VIEWS) {
      // fresh(): a new player in a new browser context; Sixes gets the API, as on the site (tools/build_site.sh)
      const tag = `${id} ${v.name}`, fresh = async () => { const P = await openPage(cdp, v); await P.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('ss_help', 'seen'); } catch (e) {} window.SIXES_API = '/api/v1';` }); await P.goto(BASE + g.url); await P.until(g.ready, 90000, 'the title'); await sleep(800); return P; };
      const close = P => cdp.send('Target.disposeBrowserContext', { browserContextId: P.browserContextId }).catch(() => {});
      const common = async (P, what) => { check(`${tag} ${what}: no sideways scroll`, !(await P.ev(sideways)), await P.ev(sideways)); const d = await P.ev(duotone); check(`${tag} ${what}: one colour per heading`, !d.length, d.join(' | ')); };
      let P = await fresh();

      // settings
      await P.ev(g.settings); await P.until(`!!document.querySelector('[data-core="settings"]')`, 10000, 'the settings panel');
      const sects = await P.ev(text('[data-core="settings"] .mms-sect')), more = await P.ev(`[...document.querySelectorAll('[data-core="settings"] .mms-rows')].pop() ? [...[...document.querySelectorAll('[data-core="settings"] .mms-rows')].pop().querySelectorAll('.mms-r__t')].map(e => e.childNodes[0].textContent.trim()) : []`);
      check(`${tag} settings: the core panel with Play, Sound, Access, More`, sects.join() === 'Play,Sound,Access,More', sects.join());
      check(`${tag} settings: More is How to play, the lab, Kit and upgrades, Your player, Leagues, Rivals, Send feedback, Privacy`, more.join() === ['How to play', g.lab, 'Kit and upgrades', 'Your player', 'Leagues', 'Rivals', 'Send feedback', 'Privacy'].join(), more.join()); // release-6: the rewards kit row and Rivals; clubs left the More list // one feedback row: the sheet has Copy details
      const access = await P.ev(text('[data-core="settings"] [data-acc]').replace('textContent', 'getAttribute("aria-label")'));
      check(`${tag} settings: the three access switches`, access.join() === 'Reduce motion,Larger text,High-contrast HUD', access.join());
      await sleep(600); const pub = await P.ev(`(document.querySelector('[data-core="settings"] .mms-publisher') || {}).textContent || ''`);
      check(`${tag} settings: the foot keeps "Published by MM Studios" under the build`, /Published by MM Studios/.test(pub), pub);
      (seen.settings = seen.settings || {})[id] = sects.concat(more.map(t => t === g.lab ? 'LAB' : t), access).join('|');
      await common(P, 'settings'); await shot(P, `${id}-settings-${v.name}`);
      // Send feedback opens the telemetry sheet, with Copy details as its second action (the one feedback row, 2026-10-29)
      await P.tap('[data-core="settings"] [data-go="feedback"]'); await P.until(`!!document.querySelector('.mms-sheet [data-send]')`, 10000, 'the feedback sheet');
      const fb = await P.ev(`(() => { const h = document.querySelector('.mms-sheet h2'); return [h && h.textContent, !!document.querySelector('.mms-sheet [data-send]'), (document.querySelector('.mms-sheet [data-copy]') || {}).textContent || ''].join('|'); })()`);
      check(`${tag} settings: Send feedback opens the feedback sheet with Send and Copy details`, fb === 'Send feedback|true|Copy details', fb);
      await shot(P, `${id}-feedback-${v.name}`); await P.tap('.mms-sheet [data-x]'); await sleep(400);

      // How to play, from the settings
      await P.ev(g.howto); await P.until(`!!document.querySelector('[data-core="howto"]')`, 10000, 'How to play');
      const h = await P.ev(`(() => { const r = document.querySelector('[data-core="howto"]'); return { t: r.querySelector('h1').textContent, seg: [...r.querySelectorAll('[role=radiogroup] [role=radio]')].map(b => b.textContent), cards: r.querySelectorAll('.mms-howc').length, first: r.querySelector('.mms-howc span') && r.querySelector('.mms-howc span').textContent }; })()`);
      check(`${tag} How to play: the core layout`, h.t === 'How to play' && h.seg.join() === 'Touch,Desktop' && h.cards >= 4, JSON.stringify(h));
      const other = v.mobile ? 'keys' : 'touch';
      await P.ev(`document.querySelector('[data-core="howto"] [data-seg="${other}"]').click()`); await sleep(150);
      const h2 = await P.ev(`(() => { const r = document.querySelector('[data-core="howto"]'); return { on: r.querySelector('[aria-checked=true]').dataset.seg, all: [...r.querySelectorAll('.mms-howc span')].map(e => e.textContent).join('|') }; })()`);
      check(`${tag} How to play: ${other === 'keys' ? 'Desktop' : 'Touch'} redraws the cards in place`, h2.on === other && h2.all.length > 0, JSON.stringify(h2).slice(0, 160));
      (seen.howto = seen.howto || {})[id] = [h.t, h.seg.join()].join('|');
      await common(P, 'How to play'); await shot(P, `${id}-howto-${v.name}`);
      await close(P);

      // the pause
      P = await fresh(); await P.ev(g.play); await sleep(2500); await P.ev(g.pause);
      await P.until(`!!document.querySelector('[data-core="pause"]')`, 10000, 'the pause sheet');
      const pz = await P.ev(`(() => { const s = document.querySelector('[data-core="pause"]'); return { t: s.querySelector('h2').textContent, b: [...s.querySelectorAll('.mms-col button')].map(b => b.textContent.trim()), where: (s.querySelector('[data-where]') || {}).textContent || '' }; })()`);
      check(`${tag} pause: the core sheet with Resume, Settings, How to play, Leave`, pz.t === 'Paused' && pz.b.join() === 'Resume,Settings,How to play,Leave', JSON.stringify(pz));
      check(`${tag} pause: says where the match stands`, pz.where.length > 0, pz.where);
      (seen.pause = seen.pause || {})[id] = [pz.t].concat(pz.b).join('|');
      await common(P, 'pause'); await shot(P, `${id}-pause-${v.name}`);
      await P.tap('[data-core="pause"] [data-resume]'); await sleep(300);
      check(`${tag} pause: Resume closes the sheet`, !(await P.ev(`!!document.querySelector('[data-core="pause"]')`)));
      // the match or innings result
      await P.ev(g.finish); await P.until(`!!document.querySelector('[data-core="result"] [data-again]')`, 15000, 'the result card');
      const rs = await P.ev(`(() => { const r = [...document.querySelectorAll('[data-core="result"]')].find(e => e.offsetParent); return { k: r.querySelector('.mms-res__hd .mms-kicker').textContent, h: r.querySelector('h1').textContent, cta: r.querySelector('.mms-cta').textContent.trim(), q: [...r.querySelectorAll('.mms-duo .mms-qb')].map(b => b.textContent.trim()), meta: r.querySelector('[data-meta] .mms-kicker').textContent }; })()`);
      check(`${tag} result: the core card with Play again, then Practice and Stats`, rs.cta === 'Play again' && rs.q.join() === 'Practice,Stats' && rs.k && rs.h, JSON.stringify(rs));
      check(`${tag} result: the meta line names the assist as "Assist: <setting>" (Beginner, Amateur, Pro or Elite)`, /^Assist: (Beginner|Amateur|Pro|Elite)/.test(rs.meta), rs.meta);
      (seen.result = seen.result || {})[id] = [rs.cta].concat(rs.q).join('|');
      await common(P, 'result'); await shot(P, `${id}-result-${v.name}`);
      check(`${tag}: no console errors`, !errs(P).length, errs(P).slice(0, 3).join(' | '));
      await close(P);

      // the board: one list per Daily with two chips, Everyone (chosen first) and Pro and Elite (docs/systems-design.md 1.2)
      P = await fresh(); await P.ev(g.boards);
      const bd = await P.until(`(() => { const c = [...document.querySelectorAll('[role=group][aria-label="Who to rank"] .mms-chip')]; return c.length ? c.map(b => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')).join(',') : null; })()`, 15000, 'the board chips');
      check(`${tag} boards: the chips Everyone (chosen) and Pro and Elite, no division tabs`, bd === 'Everyone*,Pro and Elite' && !(await P.ev(`[...document.querySelectorAll('.mms-tab')].some(t => / board$/.test(t.textContent))`)), bd);
      (seen.boards = seen.boards || {})[id] = bd;
      await common(P, 'boards'); await shot(P, `${id}-boards-${v.name}`);
      await close(P);

      // the daily result
      P = await fresh(); await P.ev(g.daily); await sleep(2500); await P.ev(g.dailyFinish || g.finish);
      await P.until(`!!document.querySelector('[data-core="result"] [data-share]')`, 15000, 'the daily result card');
      const dr = await P.ev(`(() => { const r = [...document.querySelectorAll('[data-core="result"]')].find(e => e.offsetParent); return { cta: r.querySelector('.mms-cta').textContent.trim(), q: [...r.querySelectorAll('.mms-duo .mms-qb')].map(b => b.textContent.trim()), pl: !!r.querySelector('.mms-pline') }; })()`);
      check(`${tag} daily result: the core card with Share (Make a challenge after a practice round), then Boards and Play again`, /^(Share|Make a challenge)/.test(dr.cta) && dr.q.join() === 'Boards,Play again' && dr.pl, JSON.stringify(dr));
      (seen.daily = seen.daily || {})[id] = dr.q.join('|');
      await common(P, 'daily result'); await shot(P, `${id}-daily-${v.name}`);
      check(`${tag} daily: no console errors`, !errs(P).length, errs(P).slice(0, 3).join(' | '));
      await close(P);
    }
  }
  if (!GAME) for (const [surface, by] of Object.entries(seen)) check(`${surface}: the same words in Smash and Sixes`, by.smash === by.sixes, `smash ${by.smash} / sixes ${by.sixes}`);
} catch (e) { fails++; console.log('FAIL ' + e.message); }
finally { kill(); srv.close(); await require('../api/_lib/db.js').end(); await TDB.drop(); }
console.log(`\n${fails ? fails + ' failed' : 'all passed'} (shared surfaces in the browser)`);
process.exit(fails ? 1 : 0);
