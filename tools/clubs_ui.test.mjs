#!/usr/bin/env node
// The community clubs are off the menus (Nelson 2026-11-03: rivals and the rival league are the social layer; CLUBS.md). The club code,
// the API routes and the tables stay, unused, for later. This test locks that, in Smash, Sixes, Swing and the hub, in a throwaway
// headless Chrome against the real API and a local Postgres:
//   - a club link (?club=r-cricket or a 6-character group code) joins nothing and leaves the address clean;
//   - Boards has no Clubs tab and no "Your clubs"; You has no Clubs row (and has Rivals);
//   - the result card has no club line, even for a result that ranks in a club;
//   - no console errors.
// node tools/clubs_ui.test.mjs [--shots <dir>]      (a database of its own for each run, tools/testdb.js; TEST_DATABASE_URL overrides)
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { launch, openPage } from './smoke.mjs';

const TDB = createRequire(import.meta.url)('./testdb.js')('mmstudios_uitest');
await TDB.ready;
const require = createRequire(import.meta.url), db = require('../api/_lib/db.js'), { server } = require('../dev.js');
const argv = process.argv.slice(2), SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null;
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const PHONE = { name: 'phone', width: 375, height: 812, dpr: 2, mobile: true, cpu: 1, ua: UA }, DESK = { name: 'desktop', width: 1280, height: 800, dpr: 1, mobile: false, cpu: 1 };

let fails = 0;
const check = (name, ok, info = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !info ? '' : ': ' + info}`); };
const shot = async (P, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); const { data } = await P.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64')); };
const errsOf = P => P.errors.filter(e => !e.startsWith('network:'));
const gap = () => new Promise(r => setTimeout(r, 400)); // Swing drops a second tap on a button within 350 ms (its double-tap zoom guard)

await db.query('select 1');
const srv = server().listen(0); await new Promise(r => srv.once('listening', r));
const base = `http://localhost:${srv.address().port}`;
const { cdp, kill } = await launch();
const open = async (prof, url, ready) => {
  const P = await openPage(cdp, prof);
  await P.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('ss_help', 'seen'); localStorage.setItem('ss.tut', '1'); localStorage.setItem('g3.guided', '1'); } catch (e) {} window.SIXES_API = '/api/v1';` });
  await P.goto(base + url); await P.until(ready, 120000, url + ' ready'); return P;
};
const GAMES = [
  { id: 'smash', url: '/smash/?club=r-tennis', path: '/smash/', ready: 'window.__smash && document.querySelector(".mms-tabbar")', tab: '.mms-tabbar', board: 'board' },
  { id: 'sixes', url: '/sixes/prototype/index.html?club=ABC234', path: '/sixes/prototype/index.html', ready: 'window.__scoutMenu && document.querySelector(".mms-tabbar")', tab: '.mms-tabbar', board: 'leaderboard' },
  { id: 'swing', url: '/swing/?club=r-webgames', path: '/swing/', ready: 'window.V3 && document.body.dataset.ready === "1" && document.querySelector("#fam .mms-tabbar") && !document.getElementById("mms-load")', tab: '#fam .mms-tabbar', board: 'board' },
];
try {
  for (const g of GAMES) {
    const tag = `${g.id} phone`, P = await open(PHONE, g.url, g.ready);
    await new Promise(r => setTimeout(r, 1500)); // the link handler has run
    const st = await P.ev(`({ at: location.pathname + location.search, clubs: localStorage.getItem('mms.clubs') })`);
    check(`${tag}: a club link joins nothing and the address is clean`, st.at === g.path && (!st.clubs || st.clubs === '[]'), JSON.stringify(st));
    await gap(); await P.tap(`${g.tab} [data-tab="${g.board}"]`); await P.until(`document.querySelector('[data-scope="today"]')`, 15000, g.id + ' boards');
    const tabs = await P.ev(`[...document.querySelectorAll('[data-scope]')].map(b => b.dataset.scope).join()`);
    check(`${tag}: Boards has no Clubs tab (${tabs})`, tabs === 'today,friends,week' && !(await P.ev(`!!document.querySelector('[data-yours]')`)), tabs);
    await shot(P, `${g.id}-phone-boards`);
    await gap(); await P.tap(`${g.tab} [data-tab="you"]`);
    if (await P.ev(`!document.querySelector('[data-core="settings"]') && !!document.querySelector('[data-you="settings"]')`)) await P.tap('[data-you="settings"]');
    await P.until(`document.querySelector('[data-core="settings"] [data-go="rivals"]')`, 10000, g.id + ' settings');
    check(`${tag}: You has no Clubs row, and has Rivals`, !(await P.ev(`!!document.querySelector('[data-core="settings"] [data-go="clubs"]')`)));
    check(`${tag}: no console errors`, !errsOf(P).length, errsOf(P).slice(0, 3).join(' | '));
    await P.close();
  }
  // the result card: no club line, even for a verified result that ranks in a club
  { const P = await open(PHONE, '/smash/', GAMES[0].ready);
    const t = await P.ev(`(async () => { const d = document.createElement('div'); d.className = 'mms'; d.style.cssText = 'position:fixed;inset:0;z-index:9999;background:#0A0805'; document.body.append(d);
      const T = MMStudios.dateKey(), rec = { key: T, no: MMStudios.daily('smash').pick(T).no, won: true, score: [7, 3], log: [0, 1, 0, 1, 0, 1, 0, 0, 0, 0], helper: 'Off', oppName: 'X', surfaceLabel: 'Grass' };
      const res = { status: 'verified', rank: 3, total: 41, percentile: 95, clubs: [{ slug: 'r-tennis', rank: 1, total: 9 }] };
      MMStudiosUI.result(d, { game: 'smash', rec, conn: MMStudios.connect({ base: '/api/v1' }), store: { streak: () => 1, record: () => rec, result: () => Promise.resolve(res) } });
      await new Promise(r => setTimeout(r, 400)); const x = d.textContent; d.remove(); return x; })()`);
    check('smash phone: the result card has no club line', !/ in r\//.test(t) && /95%/.test(t), t.slice(0, 160));
    await P.close(); }
  // the hub: a club link opens the board on Today, with no Clubs tab
  { const P = await open(DESK, '/?club=r-cricket', 'document.querySelector("#board .mms-tabs")');
    const tabs = await P.ev(`[...document.querySelectorAll('#board [data-scope]')].map(b => b.dataset.scope).join()`);
    check(`hub desktop: no Clubs tab, and a club link opens Today (${tabs})`, tabs === 'today,friends,week' && (await P.ev(`document.querySelector('#board [data-scope="today"]').getAttribute('aria-selected')`)) === 'true', tabs);
    check('hub desktop: no console errors', !errsOf(P).length, errsOf(P).slice(0, 3).join(' | '));
    await P.close(); }
  const picks = await db.one('select count(*)::int as n from club_picks'); check('no club joins reached the database', picks.n === 0, picks.n + ' picks');
} catch (e) { fails++; console.log('FAIL ' + e.message); }
finally { cdp.close(); kill(); srv.close(); await db.end(); await TDB.drop(); }
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
