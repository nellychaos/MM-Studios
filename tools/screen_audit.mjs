#!/usr/bin/env node
// The phone screen audit (CONSISTENCY.md): every menu screen, sheet and result in Smash, Sixes and Swing at 375x667 and 390x844,
// in a throwaway headless Chrome against the real API and a local Postgres (mmstudios_audit by default). On each screen it lists:
//   - overflow: text cut off inside its box, or anything wider than the screen;
//   - clipped: a button or link outside the screen at the sides, or covered at its centre by something else;
//   - target: a button, link, tab, switch or field smaller than 44 x 44 px (a chip's invisible margin counts);
//   - focus: a positive tabindex, or a focusable control that is not visible;
//   - contrast: text under 4.5:1 (3:1 for large text) on its own background, laid over white where the stack is see-through
//     (the worst case: the 3D ground behind a plate can be bright);
//   - heading: part of a heading in the accent orange (a duotone heading);
//   - fold: a result whose orange action is below the first screen;
//   - edge: a fixed or sticky bar at the top or the bottom with no safe-area padding (the notch and the home bar).
// The UI never covers the bowler or the server: the menus are checked in the menus; play is not.
//   node tools/screen_audit.mjs [--root <checkout>] [--shots <dir>] [--sizes 375x667,390x844] [--game smash|sixes|swing] [--only title,pause] [--strict] [--selftest]
// --strict exits 1 when any screen has a finding (the lock for npm run test:screens). --root serves another checkout (a before set).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, openPage, sleep } from './smoke.mjs';

const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), ROOT = path.resolve(opt('root') || HERE);
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://localhost/mmstudios_audit';
const require = createRequire(path.join(ROOT, 'package.json'));
const M = require(path.join(ROOT, 'core/mm-studios-core.js')), Games = require(path.join(ROOT, 'core/games.js')), db = require(path.join(ROOT, 'api/_lib/db.js')), { server } = require(path.join(ROOT, 'dev.js'));
const { playDaily } = require(path.join(ROOT, 'api/replay-test.js'));
const SHOTS = opt('shots'), GAME = opt('game'), ONLY = opt('only') ? opt('only').split(',') : null, STRICT = argv.includes('--strict');
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const SIZES = (opt('sizes') || '375x667,390x844').split(',').map(s => { const [w, h] = s.split('x').map(Number); return { name: s, width: w, height: h, dpr: 2, mobile: true, cpu: 1, ua: UA }; });
const T = M.dateKey(), EVENT_DAY = '2026-11-02'; // the first weekly event (core/games.js events)

// ---- the test data: a sender with ranked dailies and challenges, and a league ----
await db.query('select 1');
await db.query('truncate players, attempts, clubs, club_members, friends, club_picks, club_joins, challenges, challenge_players, leagues, league_members cascade').catch(() => {});
const srv = server().listen(0); await new Promise(r => srv.once('listening', r));
const base = `http://localhost:${srv.address().port}`, api = (p, o = {}) => fetch(base + '/api/v1' + p, { method: o.method || 'GET', headers: Object.assign({ 'content-type': 'application/json' }, o.token ? { authorization: 'Bearer ' + o.token } : {}), body: o.body ? JSON.stringify(o.body) : undefined }).then(r => r.json());
const newPlayer = async h => { const p = await api('/players', { method: 'POST' }); if (h) await api('/players/me', { method: 'PATCH', token: p.token, body: { handle: h } }); return p; };
const putRec = (p, game, day, rec) => { const g = Games.get(game); return db.query(`insert into attempts (game, day, player_id, status, division, rank_key, summary, record, submitted_at) values ($1, $2, $3, 'verified', $4, $5, $6, $7, now())`,
  [game, day, p.id, Games.divisionOf(game, rec) || '', Math.round(g.rankKey(rec)), g.summary(rec), rec]); };
const S = await newPlayer('Ace_Rabbit');
await putRec(S, 'smash', T, playDaily(T, { botSeed: 7 }).rec);
await putRec(S, 'sixes', T, { key: T, no: Games.today('sixes', T).no, runs: 31, wkts: 1, balls: 12, log: [4, 6, 1, 0, 6, 4, 'W', 1, 1, 4, 0, 4], venueLabel: Games.today('sixes', T).context, helper: 'Off', bat: 'hopaburra' });
const CH = { smash: (await api('/challenges', { method: 'POST', token: S.token, body: { game: 'smash' } })).code, sixes: (await api('/challenges', { method: 'POST', token: S.token, body: { game: 'sixes' } })).code };
const LG = (await api('/leagues', { method: 'POST', token: S.token, body: { name: 'Tuesday Nets' } })).code;

// ---- the audit, in the page: the findings on the top layer (an open sheet, else the menus) ----
const AUDIT = `(() => {
  const W = innerWidth, H = innerHeight, out = [], seen = new Set(), add = (kind, e, what) => { const k = kind + what; if (seen.has(k)) return; seen.add(k); out.push({ kind, what }); };
  const name = e => ((e.getAttribute('aria-label') || e.textContent || e.value || e.className || e.tagName) + '').replace(/\\s+/g, ' ').trim().slice(0, 40);
  const vis = e => e.getClientRects().length > 0 && (e.checkVisibility ? e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : getComputedStyle(e).visibility !== 'hidden'); // a parent at opacity 0 hides it too
  const sheets = [...document.querySelectorAll('.mms-sheet-wrap')].filter(vis), layer = sheets.length ? sheets[sheets.length - 1] : document.body;
  const all = [...layer.querySelectorAll('*')].filter(vis);
  if (document.scrollingElement.scrollWidth > W + 1) add('overflow', null, 'the page scrolls sideways (' + document.scrollingElement.scrollWidth + ' px)');
  const rgb = c => { const m = c.match(/[\\d.]+/g) || [0, 0, 0, 0]; return [+m[0], +m[1], +m[2], m[3] == null ? 1 : +m[3]]; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const p = lum(a), q = lum(b); return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05); };
  const over = (top, bot) => [0, 1, 2].map(i => top[i] * top[3] + bot[i] * (1 - top[3])).concat(1);
  // the background under an element: its ancestors' colours, laid over white where the stack never gets solid (the bright 3D ground)
  const bgOf = e => { const st = []; for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c[3] > 0) { st.push(c); if (c[3] >= 1) break; } }
    let b = [255, 255, 255, 1]; for (let i = st.length - 1; i >= 0; i--) b = over(st[i], b); return b; };
  // a control behind a fixed bar (the tab bar) is fine while its page can still scroll it clear
  const scrollsClear = (e, at) => { let f = at; while (f && f.nodeType === 1 && getComputedStyle(f).position !== 'fixed') f = f.parentElement; if (!f || f.nodeType !== 1) return false;
    for (let n = e.parentElement; n; n = n.parentElement) { const o = getComputedStyle(n).overflowY; if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight + 1) return n.scrollTop + n.clientHeight < n.scrollHeight - 1; }
    return document.scrollingElement.scrollTop + innerHeight < document.scrollingElement.scrollHeight - 1; };
  for (const e of all) {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e), tag = e.tagName;
    const interactive = e.matches('button, a[href], input, select, textarea, summary, [role=button], [role=tab], [role=radio], [role=switch], [tabindex]:not([tabindex="-1"])');
    // overflow: text cut off in its own box (ellipsis or hidden overflow), or wider than the screen
    const ownText = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (ownText && (s.overflowX === 'hidden' || s.overflowX === 'clip' || s.textOverflow === 'ellipsis') && e.scrollWidth > e.clientWidth + 1 && !e.closest('.mms-sr')) add('overflow', e, 'text cut off: ' + name(e));
    if (r.width && (r.right > W + 1 || r.left < -1) && !e.closest('.mms-sr, [aria-hidden=true], .mms-tabs, .mms-cards, .mms-scroll') && s.position !== 'fixed') add('overflow', e, 'wider than the screen: ' + name(e) + ' (' + Math.round(r.left) + '-' + Math.round(r.right) + ')');
    if (interactive) {
      // clipped at the sides, or covered at its centre (only when it is on the screen: a scrolled-off control is fine)
      const sideScroll = (() => { for (let n = e.parentElement; n; n = n.parentElement) { const o = getComputedStyle(n).overflowX; if ((o === 'auto' || o === 'scroll') && n.scrollWidth > n.clientWidth + 1 && n.scrollHeight <= n.clientHeight + 1) return true; } return false; })(); // a row that scrolls sideways (and not down) on purpose
      if ((r.left < -1 || r.right > W + 1) && !sideScroll) add('clipped', e, name(e) + ' runs off the side');
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (cy > 0 && cy < H && cx > 0 && cx < W && r.width > 2) { const at = document.elementFromPoint(cx, cy); if (at && at !== e && !e.contains(at) && !at.contains(e) && !(at.closest('label') && at.closest('label').control === e) && !scrollsClear(e, at)) add('clipped', e, name(e) + ' is covered by ' + name(at)); }
      // the tap target, with a ::before or ::after hit area that sticks out
      let w = r.width, h = r.height;
      for (const ps of ['::before', '::after']) { const p = getComputedStyle(e, ps); if (p.content !== 'none' && p.position === 'absolute') { const px = v => (v.endsWith('px') ? -parseFloat(v) : 0); w = Math.max(w, r.width + Math.max(0, px(p.left)) + Math.max(0, px(p.right))); h = Math.max(h, r.height + Math.max(0, px(p.top)) + Math.max(0, px(p.bottom))); } }
      if ((w < 44 || h < 44) && !(tag === 'INPUT' && e.type === 'range' && w >= 44) && !(tag === 'A' && s.display === 'inline' && e.closest('p'))) add('target', e, name(e) + ' is ' + Math.round(w) + ' x ' + Math.round(h));
      if (+e.getAttribute('tabindex') > 0) add('focus', e, name(e) + ' has tabindex ' + e.getAttribute('tabindex'));
    }
    // contrast of text that is on this element itself
    if (ownText && !e.closest('[aria-hidden=true], .mms-sr, svg, canvas') && r.width && r.height) {
      const fg = rgb(s.color); if (fg[3] === 0) continue; const bg = bgOf(e), fs = parseFloat(s.fontSize), big = fs >= 24 || (fs >= 18.66 && +s.fontWeight >= 700);
      const k = ratio(over(fg.map((v, i) => (i < 3 ? v : v * (+s.opacity || 1))), bg), bg);
      if (k < (big ? 3 : 4.5) && !e.closest('[disabled], [aria-disabled=true]')) add('contrast', e, name(e) + ' ' + k.toFixed(1) + ':1');
    }
  }
  // a result keeps its one orange action on the first screen (the result card is the screen; nothing to scroll for)
  const res = [...document.querySelectorAll('[data-core="result"]')].find(vis), cta = res && res.querySelector('.mms-res__acts .mms-cta');
  if (cta && !sheets.length) { const top = res.getBoundingClientRect().top, b = cta.getBoundingClientRect(); if (b.bottom - Math.min(0, top) > H + 1) add('fold', cta, name(cta) + ' is below the first screen (' + Math.round(b.bottom - Math.min(0, top)) + ' of ' + H + ' px)'); }
  // one colour per heading: every piece of text in a heading has the heading's colour (no duotone headings)
  for (const h of layer.querySelectorAll('h1, h2, h3, .mms-l3__title, .mms-appbar__t')) { if (!vis(h)) continue; const c = getComputedStyle(h).color;
    const orange = v => /^rgba?\\(255, 84, 8/.test(v); // the accent (Carrot Orange): never on part of a heading
    if ([...h.querySelectorAll('*')].some(x => vis(x) && [...x.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && orange(getComputedStyle(x).color) !== orange(c))) add('heading', h, name(h) + ' has part of it in orange'); }
  // focusable but not visible (behind the top layer: a sheet traps the focus, so only the menus are checked when no sheet is open)
  if (!sheets.length) for (const e of document.querySelectorAll('#menu button, #ss-ui button, #menu a[href], #ss-ui a[href]')) { if (e.tabIndex >= 0 && !e.disabled && e.getClientRects().length && getComputedStyle(e).visibility === 'hidden') add('focus', e, name(e) + ' can take the focus while hidden'); }
  // a bar fixed to the top or the bottom with no safe-area padding in any of its rules (or its first child's)
  const rules = [], walk = list => { for (const ru of list) { if (ru.selectorText) rules.push(ru); else if (ru.cssRules) walk(ru.cssRules); } }; // @media and @supports blocks too
  for (const ss of document.styleSheets) { try { walk(ss.cssRules); } catch (x) { /* a sheet from another origin */ } }
  const safe = e => rules.some(ru => { try { return e.matches(ru.selectorText) && /safe-area-inset|--mms-safe-[tb]/.test(ru.cssText); } catch (x) { return false; } });
  for (const e of all) { const s = getComputedStyle(e); if (s.position !== 'fixed' && s.position !== 'sticky') continue; const r = e.getBoundingClientRect(); if (r.height < 20 || r.height > H * 0.6 || r.width < W * 0.5 || !e.textContent.trim()) continue; // a bar, not a full-screen layer (the 3D stage)
    const top = r.top <= 2, bot = r.bottom >= H - 2; if (!top && !bot) continue; if (!(safe(e) || [...e.children].some(safe))) add('edge', e, name(e) + ' sits on the ' + (top ? 'top' : 'bottom') + ' edge with no safe-area padding'); }
  return out;
})()`;

// ---- the screens: how a player reaches each one (the games' own debug hooks; real taps where they matter) ----
const FINISH_SMASH = `(() => { const G = window.__smash; for (let i = 0; i < 400 && G.match && G.match.winner == null; i++) { G.S.result = Object.assign({}, G.S.result, { winner: i % 3 ? 'H' : 'O', how: 'winner' }); G.api.onResult(); } })()`;
// play a Swing round to its end with the test hook, as golf-v3/playtest.mjs does: aim at the target, a sensible power, next hole
const FINISH_SWING = `(async () => { const sl = ms => new Promise(r => setTimeout(r, ms)), V = window.V3; for (let k = 0; k < 120 && V.mode !== 'end'; k++) { const m = V.mode;
  if (m === 'card') { document.getElementById('nx').click(); await sl(450); continue; } if (m === 'overview') { document.getElementById('skip').click(); await sl(450); continue; }
  if ((m === 'aim' || m === 'putt') && !V.busy) { const h = V.api.H(), d = Math.hypot(h.cup[0] - V.st.ball[0], h.cup[1] - V.st.ball[1]), c = GolfSim.CLUBS.find(c => c.id === V.club), l = GolfSim.SURF[h.surf(...V.st.ball)].pow || 1;
    V.api.play(0, c.id === 'P' ? Math.min(1, Math.sqrt(d * 1.12 / GolfRules.puttMax(d))) : Math.min(1, Math.min(d, V.target) / (c.carry * l) * .97)); for (let w = 0; w < 75 && V.busy && V.mode !== 'card' && V.mode !== 'end'; w++) await sl(200); continue; }
  await sl(200); } return V.mode; })()`;
const INNINGS = `({ runs: 23, wkts: 1, balls: 12, log: '14\\u00B762W1\\u00B7\\u00B741' })`;
const GAMES = {
  smash: { url: '/smash/', ready: `!!(window.__smash && document.querySelector('.mms-tabbar') && document.querySelector('.mms-l3'))`,
    tab: t => `document.querySelector('.mms-tabbar [data-tab="${t}"]').click()`,
    screens: [
      ['title', ''], ['practice', `TAB:practice`], ['boards', `TAB:board`], ['boards-week', `TAB:board|document.querySelector('[data-scope="week"]').click()`],
      ['you-stats', `TAB:you|document.querySelector('[data-you="stats"]').click()`], ['settings', `TAB:you|document.querySelector('[data-you="settings"]').click()`],
      ['settings-end', `TAB:you|document.querySelector('[data-you="settings"]').click()|(() => { const p = document.querySelector('#menu .screen.on .mms-page'); if (p) p.scrollTop = 1e6; })()`],
      ['howto', `TAB:you|document.querySelector('[data-you="settings"]').click()|document.querySelector('[data-core="settings"] [data-go="howto"]').click()`],
      ['account', `TAB:you|document.querySelector('[data-you="settings"]').click()|document.querySelector('[data-go="me"]').click()`],
      ['clubs', `TAB:you|document.querySelector('[data-you="settings"]').click()|document.querySelector('[data-go="clubs"]').click()`],
      ['leagues', `TAB:you|document.querySelector('[data-you="settings"]').click()|document.querySelector('[data-go="leagues"]').click()`],
      ['feedback', `TAB:you|document.querySelector('[data-you="settings"]').click()|document.querySelector('[data-go="feedback"]').click()`],
      ['kit', `TAB:practice|document.querySelector('[data-pick="kit"]').click()`], ['tour', `TAB:practice|document.querySelector('[data-tour]').click()`],
      ['pause', `window.__smash.api.startMatch()|WAIT:2000|document.getElementById('bMenu').click()`],
      ['result', `window.__smash.api.startMatch()|WAIT:800|${FINISH_SMASH}|WAIT:2600`],
      ['daily-result', `(() => { const T = MMStudiosGames.today('smash'); window.__smash.api.startMatch({ mode: 'daily', opp: T.opp, surface: T.surface, daily: { key: T.key, no: T.no, seed: T.seed, firstServer: T.firstServer, practice: true } }); })()|WAIT:800|${FINISH_SMASH}|WAIT:2600`],
      ['tour-result', `TAB:practice|document.querySelector('[data-tour]').click()|WAIT:400|document.querySelector('[data-stop]').click()|WAIT:400|document.querySelector('.mms-sheet [data-go]').click()|WAIT:1200|${FINISH_SMASH}|WAIT:2600`],
      ['event-result', `(() => { const E = MMStudiosGames.event('smash', '${EVENT_DAY}'); window.__smash.api.startMatch({ mode: 'match', opp: E.opp, surface: E.surface, format: E.format, start: E.start, event: E }); })()|WAIT:1200|${FINISH_SMASH}|WAIT:2600`],
      ['drill-result', `window.__smash.api.startMatch({ mode: 'practice', drill: 'rally' })|WAIT:1200|(() => { const G = window.__smash; for (let i = 0; i < 40 && !G.drillDone; i++) { G.S.result = Object.assign({}, G.S.result, { winner: i % 2 ? 'H' : 'O' }); G.api.onResult(); } })()|WAIT:2000`],
      ['challenge', `NAV:/c/${'${CH.smash}'}|WAIT:2500`], ['league-link', `NAV:/smash/?league=${'${LG}'}|WAIT:2500`],
    ] },
  swing: { url: '/golf-v3/', gap: 450, ready: `!!(window.V3 && window.V3.api && document.querySelector('#fam .mms-tabbar') && document.querySelector('#fam .mms-l3'))`,
    tab: t => `document.querySelector('#fam .mms-tabbar [data-tab="${t}"]').click()`,
    screens: [
      ['title', ''], ['practice', `TAB:practice`], ['range', `TAB:practice|document.querySelector('#fam [data-seg="range"]').click()`], ['bag', `TAB:practice|document.querySelector('#fam [data-bag]').click()`],
      ['boards', `TAB:board`], ['boards-week', `TAB:board|WAIT:800|document.querySelector('#fam [data-scope="week"]').click()`],
      ['you', `TAB:you`], ['settings-end', `TAB:you|(() => { for (const p of document.querySelectorAll('#fam, #fam .screen.on .mms-page')) p.scrollTop = 1e6; })()`],
      ['howto', `TAB:you|document.querySelector('[data-core="settings"] [data-go="howto"]').click()`],
      ['account', `TAB:you|document.querySelector('[data-go="me"]').click()`], ['clubs', `TAB:you|document.querySelector('[data-go="clubs"]').click()`],
      ['leagues', `TAB:you|document.querySelector('[data-go="leagues"]').click()`], ['feedback', `TAB:you|document.querySelector('[data-go="feedback"]').click()`],
      ['pause-range', `TAB:practice|document.querySelector('#fam [data-seg="range"]').click()|document.querySelector('#fam [data-h]').click()|WAIT:3500|document.getElementById('bPause').click()`],
      ['pause-daily', `document.querySelector('#fam .mms-l3 [data-play]').click()|WAIT:4000|document.getElementById('bPause').click()`],
      ['daily-result', `document.querySelector('#fam .mms-l3 [data-play]').click()|WAIT:3000|${'${FINISH_SWING}'}|WAIT:1500`],
    ] },
  sixes: { url: '/sixes/prototype/index.html', ready: `!!(window.__scoutMenu && document.querySelector('.mms-tabbar') && document.querySelector('#ss-core-title .mms-l3'))`,
    tab: t => `document.querySelector('.mms-tabbar [data-tab="${t}"]').click()`,
    screens: [
      ['title', ''], ['practice', `TAB:practice`], ['boards', `TAB:leaderboard`], ['boards-week', `TAB:leaderboard|WAIT:800|document.querySelector('[data-scope="week"]').click()`],
      ['you-stats', `window.__scoutMenu.go('stats')`], ['settings', `window.__scoutMenu.go('settings')`],
      ['settings-end', `window.__scoutMenu.go('settings')|(() => { const p = document.querySelector('#ss-ui .mms-page'); if (p) p.scrollTop = 1e6; })()`],
      ['howto', `window.__scoutMenu.go('settings')|document.querySelector('[data-core="settings"] [data-go="howto"]').click()`],
      ['account', `window.__scoutMenu.go('settings')|document.querySelector('[data-go="me"]').click()`],
      ['clubs', `window.__scoutMenu.go('settings')|document.querySelector('[data-go="clubs"]').click()`],
      ['leagues', `window.__scoutMenu.go('settings')|document.querySelector('[data-go="leagues"]').click()`],
      ['feedback', `window.__scoutMenu.go('settings')|document.querySelector('[data-go="feedback"]').click()`],
      ['bat', `TAB:practice|document.querySelector('[data-act="pick-batsheet"]').click()`], ['tour', `TAB:practice|document.querySelector('[data-act="series"]').click()`],
      ['pause', `(() => { const M = window.__scoutMenu; M.state.mode = 'ranked'; M.startGame(); })()|WAIT:2500|window.__scoutMenu.pause()`],
      ['result', `(() => { const M = window.__scoutMenu; M.state.mode = 'ranked'; M.startGame(); })()|WAIT:2000|window.__scoutMenu.showResult(${INNINGS})|WAIT:800`],
      ['daily-result', `window.__scoutMenu.startDaily()|WAIT:2500|window.__scoutMenu.showResult(${INNINGS})|WAIT:1200`],
      ['tour-result', `TAB:practice|document.querySelector('[data-act="series"]').click()|WAIT:400|document.querySelector('[data-stop]').click()|WAIT:2500|window.__scoutMenu.showResult(${INNINGS})|WAIT:1200`],
      ['event-result', `(() => { const M = window.__scoutMenu, E = MMStudiosGames.event('sixes', '${EVENT_DAY}'); M.state.mode = 'event'; M.state.event = E; M.startGame({ mode: 'event', venue: E.ground, attack: E.attack, target: E.target, balls: E.balls, wkts: E.wickets, daily: { key: E.week, seed: E.seed, practice: true } }); })()|WAIT:2500|window.__scoutMenu.showResult(${INNINGS})|WAIT:1200`],
      ['challenge', `NAV:/sixes/prototype/index.html?challenge=${'${CH.sixes}'}|WAIT:2500`], ['league-link', `NAV:/sixes/prototype/index.html?league=${'${LG}'}|WAIT:2500`],
    ] },
};

// --selftest: plant one fault of each kind on the Smash title and check the audit finds every one (proof that a clean run means clean)
const SELF = argv.includes('--selftest'), PLANT = `(() => { const m = document.querySelector('.mms-l3');
  m.insertAdjacentHTML('beforeend', '<button id="t1" style="width:30px;height:20px;padding:0;font-size:10px">x</button><p id="t2" style="color:#3a3330;background:#2a2421">dim</p>'
    + '<button id="t3" style="position:relative;left:300px;width:200px;height:48px">off</button><p id="t4" style="width:60px;overflow:hidden;white-space:nowrap">cut off text here</p>');
  m.querySelector('.mms-l3__title').insertAdjacentHTML('beforeend', '<span style="color:#FF5408"> orange</span>'); })()`;
if (SELF) { for (const g of Object.values(GAMES)) g.screens = []; GAMES.smash.screens = [['selftest', PLANT]]; }
const { cdp, kill } = await launch();
const report = {}; let total = 0, broke = 0;
try {
  for (const [id, g] of Object.entries(GAMES)) {
    if (GAME && GAME !== id) continue;
    for (const v of SIZES) {
      for (const [sname, steps] of g.screens) {
        if (ONLY && !ONLY.includes(sname)) continue;
        const key = `${id} ${v.name} ${sname}`, P = await openPage(cdp, v);
        try {
          await P.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('ss_help', 'seen'); } catch (e) {} window.SIXES_API = '/api/v1';` });
          await P.goto(base + g.url); await P.until(g.ready, 120000, key + ': the title'); await sleep(900);
          for (const st of steps.split('|').filter(Boolean)) {
            if (st.startsWith('WAIT:')) await sleep(+st.slice(5));
            else if (st.startsWith('TAB:')) { await P.ev(g.tab(st.slice(4))); await sleep(500); }
            else if (st.startsWith('NAV:')) { const u = st.slice(4).replace('${CH.smash}', CH.smash).replace('${CH.sixes}', CH.sixes).replace('${LG}', LG); await P.goto(base + u); await P.until(g.ready, 120000, key + ': the link'); }
            else { await P.ev(st.replace('${FINISH_SWING}', FINISH_SWING), 120000); await sleep(g.gap || 350); } // Swing drops a second tap within 350 ms (its double-tap guard): it waits 450
          }
          await sleep(900); // past the fade-in of a screen or a sheet
          const found = await P.ev(AUDIT); report[key] = found; total += found.length;
          if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); const { data } = await P.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOTS, `${id}-${sname}-${v.name}.png`), Buffer.from(data, 'base64')); }
          console.log(`${found.length ? 'FIND' : 'ok  '} ${key}${found.length ? '\n' + found.map(f => `       ${f.kind.padEnd(8)} ${f.what}`).join('\n') : ''}`);
        } catch (e) { broke++; console.log(`FAIL ${key}: ${e.message.slice(0, 200)}`); }
        await cdp.send('Target.disposeBrowserContext', { browserContextId: P.browserContextId }).catch(() => {});
      }
    }
  }
} finally { kill(); srv.close(); }
if (SELF) { const got = new Set(Object.values(report).flat().map(f => f.kind)), want = ['target', 'contrast', 'clipped', 'overflow', 'heading'], miss = want.filter(k => !got.has(k));
  console.log(miss.length ? `FAIL the self-test missed: ${miss.join(', ')}` : `ok   the self-test found every planted fault (${want.join(', ')})`); process.exit(miss.length ? 1 : 0); }
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify(report, null, 1));
const kinds = {}; for (const f of Object.values(report).flat()) kinds[f.kind] = (kinds[f.kind] || 0) + 1;
console.log(`\n${Object.keys(report).length} screens, ${total} findings ${JSON.stringify(kinds)}, ${broke} screens did not open`);
process.exit((STRICT && total) || broke ? 1 : 0);
