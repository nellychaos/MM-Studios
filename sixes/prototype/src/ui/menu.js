import { liveryCanvas, batHeroCanvas } from '../../../../smash/kit3d.js'; // the shared kit's bat art (art/kit/KIT.md section 6), as in the game
import { shotCardsHTML } from './shotcards.js';
import { dual, shotMapHTML, isTouch } from './controls.js';
import { createBallHero, ballFor } from '../ball_hero.js';
const HERO = {}; // cached hero renders (dataURL) per bat id
import { createHUD } from './hud.js';
import { overs } from './innings.js';
import { createFirstMatch } from './firstmatch.js';
import * as SixesStats from './stats.js';
import * as Prog from '../progress.js';
import { bests } from '../bests.js'; // personal bests (core/mm-studios-bests.js), one store for the game // v27.3 The Little Urn Series, achievements and unlocks (PROGRESSION.md section 7) // v27.3 the guided first match (the Smash pattern)
// Scout Sixes menus v2: "the broadcast in your feed" (brief §8, Board D).
// Dark plates over the live venue, cream scorecard paper for lists, orange = Scout + the one primary action.
// Official Scout silhouette only (faceless, unaltered). Publisher credit (v25.1): MM ears mark + 'Published by MM Studios', loading screen and Settings > About only; never the wordmark.
// No money, odds, betting language, or external brand links. Cricket copy only (§7.6).
// Flow: Title (walk out) → Team sheet (mode) → Venue → Bowler (tier) → Bat (willow) → in-game → Innings summary → Leaderboard.

const ASSET = 'assets/ui';
const LOGO = `${ASSET}/logo`;

const TIER_META = {
  beginner:     { pips: 1, blurb: 'Straight and full. Guides on.' },
  intermediate: { pips: 2, blurb: 'Club medium and club off-spin. Some swing, seam and turn.' },
  advanced:     { pips: 3, blurb: 'Swing, off-spin and short balls at the body. Fewer guides.' },
  elite:        { pips: 4, blurb: 'Express pace, leg-spin and a mystery spinner. No guides.' }
};
const KIND_LABEL = { pace: 'Pace', spin: 'Spin' };
const VENUE_BAND = { nets: '#6CBFA0', subcontinent: '#1d3f8f', english: '#3f6b3a', aussie: '#2f7d3b', village: '#7a9a4a', bridgetown: '#e07a3a', wellington: '#4c7f9a', capetown: '#2a5078', dharamsala: '#5f7fae' };
const MODE_META = [
  { id: 'daily', title: 'Daily Field', blurb: "Today's deliveries, the same for every batter.", right: ['12 balls', '3 wkts'], chip: ['Daily', 'daily'] },
  { id: 'nets', title: 'Nets', blurb: 'Practice nets: no fielders, no running. Choose the delivery or a drill; ghost shot map after every ball.', right: ['Unlimited', ''], chip: ['Practice', 'practice'] },
  { id: 'superover', title: 'Super Over', blurb: 'Six balls, two wickets, and a target to chase. Win it with a boundary off the last ball.', right: ['6 balls', '2 wkts'], chip: ['Chase', ''] },
  { id: 'ranked', title: 'Best Innings', blurb: 'Scored on runs, strike rate and wickets in hand. Your best innings are kept on this device.', right: ['12 balls', '3 wkts'], chip: ['Best', ''] }
];

const ears = () => '';
const affil = () => '';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// The MM Studios core (core/CORE.md), loaded by index.html before the bundle: the real daily (one ground and attack per UTC day, the first attempt
// that starts is ranked), its device store, and the title, result and board screens shared with Scout Smash. Without it the old screens run.
const HELPERS = { Coach: 'beginner', Hints: 'intermediate', Light: 'advanced', Off: 'elite' }; // helper levels set the assists and guides, never the bowlers
// the assist levels (docs/systems-design.md 1.1): the keys stay (the stored helper ids); the screens show Beginner, Amateur, Pro, Elite
const LEVEL = h => (window.MMStudiosGames && MMStudiosGames.levelName ? MMStudiosGames.levelName(h) : h);
const HELPER_NOTE = { Coach: 'The game helps you play. Big timing window, the guides, the shot preview and a coach for every ball.', Hints: 'The game shows you and helps a little. A wide timing window, the guides, and the coach names each ball.',
  Light: 'The game shows you; you play it. Close to the real timing window. The guide shows only the contact zone after the bounce.', Off: 'No help. The smallest timing window, no guides, no preview.' };
const VENUE_OF = { kolkata: 'subcontinent', nw8: 'english', mcg: 'aussie' }; // registry ground keys (venue3d) -> the config's ground keys

export function createMenu(opts) {
  const { getC, getG, onStart, onResume, onSettings, onVenuePreview, store } = opts;
  const fmt = vid => (window.__getFormat ? window.__getFormat(vid) : null);
  const punName = (id, vid) => (window.__bowlerPun ? window.__bowlerPun(id, vid) : getC().bowlers[id].name);

  const root = document.createElement('div'); root.id = 'ss-ui'; document.body.appendChild(root);
  const hudb = document.createElement('div'); hudb.id = 'ss-hudb'; hudb.className = 'mms-hudb'; // the core in-game icon buttons
  const fab = document.createElement('button'); fab.id = 'ss-pause-fab'; fab.type = 'button'; fab.setAttribute('aria-label', 'Pause'); hudb.appendChild(fab);
  document.body.appendChild(hudb);
  const hud = window.__scoutHUD || (window.__scoutHUD = createHUD());

  const S0 = k => store && store(k);
  const MM = window.MMStudios, MMG = window.MMStudiosGames, MUI = window.MMStudiosUI, core = !!(MM && MMG && MUI);
  // Matchday (core/MENUS-REDESIGN.md, Nelson 2026-10-23): one tab bar for the title and the tab pages (Practice, Boards, You), the core part
  const TABS = [['title', 'Today', 'today'], ['practice', 'Practice', 'nets'], ['leaderboard', 'Boards', 'boards'], ['you', 'You', 'you']];
  const TB = MUI && MUI.tabbar ? MUI.tabbar({ items: TABS.map(([id, label, icon]) => ({ id, label, icon })), current: 'title', onPick: id => { if (state.screen === 'you') onSettings && onSettings(state.settings); state.settingsBack = 'title'; go(id); } }) : null;
  if (TB) { TB.show(false); document.body.appendChild(TB.el); }
  const conn = core ? MM.connect({ base: window.SIXES_API === undefined ? false : window.SIXES_API }) : null; // a static build has no API: every daily rule runs on the device
  const mstore = core ? MM.serverStore({ game: 'sixes', conn }) : null;
  // a friend or club link opened this page (CLUBS.md: ?club=r-cricket joins that club); with no API it does nothing
  // a friend, club, league or challenge link opened this page (CLUBS.md, SOCIAL.md): a challenge's sheet starts the daily that answers it
  if (core && MUI.acceptLinks && !conn.local) MUI.acceptLinks(conn, { onChange: () => { if (['you', 'leaderboard', 'title'].includes(state.screen)) render(); },
    onChallenge: () => startDaily(), onBoard: () => go('leaderboard') });
  const today = key => { const T = MMG.today('sixes', key); return Object.assign({}, T, { venue: VENUE_OF[T.ground] || 'aussie' }); }; // key: an earlier day (a challenge round)
  const state = {
    screen: 'title', mode: 'daily',
    tier: S0('ss_tier') || 'beginner', venue: S0('ss_venue') || 'aussie', bat: (getC && getC().batId) || S0('ss_bat') || 'hopaburra',
    settings: {
      scheme: ({ classic: 'react' })[S0('ss_scheme')] || S0('ss_scheme') || 'react', /* Classic is gone: React took its place (2026-10-25) */ sensitivity: +S0('ss_sens') || 1, sound: S0('ss_sound') !== '0',
      volMaster: +S0('ss_vol_master') || 0.85, volSfx: +S0('ss_vol_sfx') || 1, volCrowd: +S0('ss_vol_crowd') || 0.55, volCalls: +S0('ss_vol_calls') || 0.45,
      camera: S0('ss_cam') || 'behind', quality: S0('ss_quality') || 'med', reducedMotion: false
    },
    result: null, streak: +S0('ss_streak') || 0, lbTab: 'today', settingsBack: 'title', helper: HELPERS[S0('ss_helper')] ? S0('ss_helper') : 'Hints', coreRec: null
  };
  if (core && state.mode === 'daily') state.mode = 'ranked'; // the team sheet plays free innings; the daily starts from the title
  const FLOW = ['mode', 'venue', 'bowler', 'batpick'];

  function go(name) {
    if (name === 'settings' || name === 'stats') { state.youTab = name; name = 'you'; } // both live under You now
    if (name === 'mode') name = 'practice'; // the team sheet is one sheet now
    // share fix: every route out of play except pause/settings/how-to (which resume) tears the tutorial down
    if (!['play', 'pause', 'settings', 'howto'].includes(name) && window.__tutorial && window.__tutorial.active()) window.__tutorial.close();
    state.screen = name; render(); armBack();
    requestAnimationFrame(() => { const el = root.querySelector('.ss-screen.on .mms-appbar__t, .ss-screen.on .ss-cta, .ss-screen.on .mms-opt[aria-checked="true"], .ss-screen.on .is-sel'); if (el) el.focus({ preventScroll: true }); });
  }
  // accessibility (core MMStudios.access): Reduce motion, Larger text, High-contrast HUD; each follows the device until the player chooses
  const ACC = window.MMStudios && window.MMStudios.access; let acc = ACC ? ACC.init() : null;
  if (ACC && window.matchMedia) for (const q of ['(prefers-reduced-motion: reduce)', '(prefers-contrast: more)', '(forced-colors: active)']) { try { matchMedia(q).addEventListener('change', () => { acc = ACC.init(); if (state.screen === 'you') render(); }); } catch (e) { /* old browsers */ } }
  const FM = createFirstMatch();
  function startFirstMatch(fresh) { if (!FM) return; state.mode = 'guided'; startGame({ mode: 'guided', venue: 'nets', attack: ['machine'], helper: 'Coach', tier: 'beginner' }); FM.start(fresh); }
  if (FM) FM.onFinish(() => { state.mode = 'daily'; if (window.__sixesQuit) window.__sixesQuit(); go('title'); if (!MUI || !MUI.sheet) return;
    MUI.sheet({ title: 'First match done', body: (b, close) => { b.innerHTML = `<p class="mms-p">Footwork, timing, aim, leaving and running.</p>
      <p class="mms-p">The Daily Field: 12 balls, 3 wickets, the same deliveries for everyone. Your first go is ranked.</p>
      <button class="mms-cta" data-fm-daily>${MUI.icon('play')}Play today's Daily Field</button>${MUI.qb('Back to the title', '', 'data-fm-close', 'mms-qb--ghost')}`;
      b.querySelector('[data-fm-daily]').onclick = () => { close(); startDaily(); }; b.querySelector('[data-fm-close]').onclick = () => close(); } }); });
  function startGame(extra = {}) {
    const s = state.settings;
    { const A0 = audioApi(); if (A0) { const a = A0.settings(); s.volMaster = a.volume; s.sound = a.sound; s.volCalls = a.calls ? 1 : 0; } } // the audio engine holds the sound settings; the old fields follow it
    const C = getC(), payload = { mode: state.mode, tier: HELPERS[state.helper], helper: state.helper, attack: C.tiers[state.tier].bowlers, /* v27.2 the nets take the Bowling choice too (Beginner: the machine) */ venue: state.venue, bat: state.bat, scheme: s.scheme, quality: s.quality, camera: s.camera,
      sensitivity: s.sensitivity, sound: s.sound, volMaster: s.volMaster, volSfx: s.volSfx, volCrowd: s.volCrowd, volCalls: s.volCalls, ...extra };
    if (store && payload.mode !== 'guided') { // the first match keeps the player's own choices
      store('ss_tier', state.tier); if (payload.mode !== 'daily') store('ss_venue', payload.venue); store('ss_bat', payload.bat); store('ss_helper', state.helper);
      store('ss_scheme', payload.scheme); store('ss_quality', payload.quality); store('ss_cam', payload.camera); store('ss_sens', String(payload.sensitivity));
      store('ss_sound', payload.sound ? '1' : '0'); store('ss_vol_master', String(payload.volMaster)); store('ss_vol_sfx', String(payload.volSfx));
      store('ss_vol_crowd', String(payload.volCrowd)); store('ss_vol_calls', String(payload.volCalls));
    }
    hud.innings.reset();
    if (!extra.keepTutorial && window.__tutorial && window.__tutorial.active()) window.__tutorial.close(); // share fix: a new innings never inherits tutorial state
    state.screen = 'play'; render(); armBack(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); onStart && onStart(payload); if (window.__veil && window.__sceneReady && !window.__sceneReady()) window.__veil(true); // v24: cover the ground the moment the innings starts
  }
  // today's Daily Field: the store decides ranked (the first attempt that starts) or practice; the date fixes the ground and the bowlers
  async function startDaily(day) {
    if (!core) { state.mode = 'daily'; go('venue'); return; }
    // an earlier day (the archive, docs/systems-design.md 2.4, or a challenge taken from an earlier day, SOCIAL.md) is a practice round
    // of that day; it never touches today's go
    const past = MM.archive.past('sixes', conn, day);
    const T = today(past || undefined), { ranked } = past ? { ranked: false } : await mstore.start(T.key);
    state.mode = 'daily'; state.venue = T.venue; onVenuePreview && onVenuePreview(T.venue);
    startGame({ mode: 'daily', venue: T.venue, attack: T.attack, balls: T.rules.balls, wkts: T.rules.wickets, daily: { key: T.key, no: T.no, seed: T.seed, practice: !ranked } }); // the day's rule (core/games.js ruleOf, DEPTH.md)
  }
  async function showResult(data) {
    state.result = data; state.coreRec = null;
    const G = getG && getG();
    state.prog = null; try { const G0 = getG && getG(), key = today ? today().key : null, max = (getC().ballsPerInnings) || 12, E = state.mode === 'event' ? state.event : null;
      const er = E ? { won: !!(G0 && G0.target && data.runs >= G0.target), runs: data.runs, wkts: data.wkts, balls: (data.log || '').length } : null, g = MMG && MMG.get('sixes');
      state.prog = Prog.endInnings({ runs: data.runs, wkts: data.wkts, target: G0 && G0.target, full: G0 && G0.ball >= max, maxBalls: max, helper: state.helper, pro: state.helper === 'Light' || state.helper === 'Off', streak: mstore && key ? mstore.streak(key) : 0,
        event: E, rank: E && g ? g.eventRank(er, E) : 0 });
      // the best innings at this ground, against this attack, with these limits, this target and this helper (DEPTH.md section 8)
      state.pb = null; const B = bests(); if (B && g && state.mode !== 'nets' && state.mode !== 'guided') { const C1 = getC(), at = (G0 && G0.attack) || [], tgt = (G0 && G0.target) || 0;
        const spec = { venue: (C1.venues || {})[state.venue] || state.venue, attack: at.map(t => C1.bowlers[t] || t), balls: max, wickets: C1.wickets, target: tgt, helper: state.helper };
        const val = tgt ? g.eventRank({ won: data.runs >= tgt, runs: data.runs, wkts: data.wkts, balls: (data.log || '').length }, { balls: max, wickets: C1.wickets }) : g.rankKey({ runs: data.runs, wkts: data.wkts });
        state.pb = B.record('innings:' + state.venue, spec, val, { practice: !!(state.mode === 'daily' && G0 && G0.dailyCur && G0.dailyCur.practice), meta: `${data.runs}/${data.wkts}` }); }
      // the daily goals (docs/systems-design.md 2.4): reported after the innings, never read by the sim; shown with the awards
      if (state.prog && state.prog.facts && state.mode !== 'nets' && state.mode !== 'guided') { const F = state.prog.facts, be = conn.backend, note = (k, n) => MM.goals.asAwards(MM.goals.note(be, 'sixes', k, n));
        state.prog.awards = state.prog.awards.concat(note('six', F.sixes), note('four', F.fours), note('leave', F.leaves), note('innings', F.runs), state.mode === 'daily' && G0 && G0.dailyCur && G0.dailyCur.key === MM.dateKey() ? note('daily') : []); }
      if (E && g && state.prog && state.prog.event) { state.prog.event.summary = g.eventSummary(er, E); if (state.prog.event.best) store && store('ss_event_best', JSON.stringify({ week: E.week, summary: state.prog.event.summary })); } } catch (e) { state.prog = null; }
    try { SixesStats.add({ mode: state.mode === 'daily' && G && G.dailyCur && G.dailyCur.practice ? 'practice' : state.mode, venue: state.venue, attack: (G && G.attack) || [], helper: state.helper, runs: data.runs, wkts: data.wkts, log: data.log }); } catch (e) { /* stats never stop the result */ }
    if (core && state.mode === 'daily' && G && G.dailyCur && G.dailyRecord) { // save the ranked daily with its input log (only at the end of the innings), then the core result card
      const rec = G.dailyRecord(data), practice = !!G.dailyCur.practice;
      if (!practice) { try { await mstore.save(rec, { inputs: G.inputs || [], clientVersion: 'sixes-' + (window.SS_VERSION || 'dev') }); } catch (e) { console.warn('daily save failed', e); } }
      else mstore.reply(rec, { inputs: G.inputs || [] }); // a practice round: the reply to a challenge taken for that day, if any
      state.coreRec = { rec, practice }; if (practice) data = Object.assign({}, data, { practice: true });
    }
    if (data && !data.practice) {
      const day = new Date().toISOString().slice(0, 10), last = S0('ss_streak_day');
      if (last !== day) { const yest = new Date(Date.now() - 864e5).toISOString().slice(0, 10); state.streak = last === yest ? state.streak + 1 : 1; store && store('ss_streak_day', day); store && store('ss_streak', String(state.streak)); }
    }
    if (data && !data.practice && state.mode !== 'superover') { try { const L = JSON.parse(S0('ss_bests') || '[]'); L.push({ runs: data.runs | 0, wkts: data.wkts | 0, balls: data.balls | 0, mode: state.mode, venue: state.venue, day: new Date().toISOString().slice(0, 10) });
      L.sort((a, b) => b.runs - a.runs || a.wkts - b.wkts); store && store('ss_bests', JSON.stringify(L.slice(0, 8))); } catch (e) {} }
    go('result');
    setTimeout(() => { if (state.screen === 'result') render(); }, 80); // pick up the final delivery once the HUD has observed it
  }
  function pause() { if (state.screen === 'play') go('pause'); }
  function resume() { state.quitArm = false; state.screen = 'play'; render(); onResume && onResume(); }

  function top(label, back) {
    const i = FLOW.indexOf(state.screen);
    const steps = i >= 0 ? `<nav class="mms-steps" aria-label="Steps">${FLOW.map((f, k) => `<button type="button" class="${k < i ? 'done' : ''}" ${k === i ? 'aria-current="step"' : ''} ${k > i ? 'disabled' : ''} aria-label="Step ${k + 1}" data-act="step" data-step="${f}"></button>`).join('')}</nav>` : '';
    return `<header class="mms-head ss-head">${back ? `<button class="mms-back" data-act="${back}" aria-label="Back">${MUI && MUI.icon ? MUI.icon('back') : '←'}</button>` : ''}<p class="mms-kicker">${label}</p>${steps}${ears()}</header>`; // the core head (core/CORE.md)
  }
  const chipFor = vid => { const F = fmt(vid); if (!F) return ''; if (F.practice) return `<span class="ss-chip practice">Practice</span>`; return `<span class="ss-chip ${F.format === 'T20' ? 't20' : 'test'}">${F.format}</span>`; };
  const ballChip = vid => { const F = fmt(vid); if (!F) return ''; const red = F.format !== 'T20'; return `<span class="ss-chip ${red ? 'test' : 't20'} ball-${red ? 'red' : 'white'}" style="background:transparent;color:inherit;box-shadow:none;padding-left:0">${esc(F.ballName)}</span>`; };

  // ---------- Matchday pages (core/MENUS-REDESIGN.md): a sheet over the ground, a header, rows ----------
  const page = (name, body, o = {}) => `<div class="ss-screen on mms-stage--${o.look || 'sheet'}" data-s="${name}"><div class="mms-page${o.tall ? ' mms-page--tall' : ''}${o.bare ? ' mms-page--bare' : ''}"><div class="mms mms-col">${body}</div></div></div>`;
  const appbar = (title, o = {}) => `<header class="mms-appbar">${o.back ? `<button class="mms-back" data-act="${o.back}" aria-label="Back">${MUI.icon('back')}</button>` : ''}<h1 class="mms-appbar__t" tabindex="-1">${esc(title)}</h1>${o.right || ''}</header>`;
  const pips = T => (T ? T.bowlers.map(b => `<i class="mms-pip mms-pip--${(getC().bowlers[b] || {}).kind === 'spin' ? 'spin' : 'pace'}" aria-hidden="true"></i>`).join('') : '');
  const MODES = [['ranked', 'Best innings'], ['superover', 'Super Over'], ['nets', 'Nets']];
  function screenPractice() {
    const C = getC(); if (!MODES.some(([m]) => m === state.mode)) state.mode = 'ranked';
    const nets = state.mode === 'nets', F = fmt(state.venue) || {}, T = C.tiers[state.tier], B = (C.bats || {})[state.bat] || {};
    const next = PR ? Prog.STOPS.findIndex(x => PR.stopState(x.id) === 'next') : -1;
    return page('practice', appbar('Practice')
      + MUI.rows([{ icon: 'trophy', title: 'The Little Urn Series', value: next >= 0 ? `Stop ${next + 1} of ${Prog.STOPS.length}` : '', attrs: 'data-act="series"' },
        thisEvent() ? { icon: 'today', title: thisEvent().name, value: eventValue(thisEvent()), attrs: 'data-act="event"' } : null])
      + '<p class="mms-sect">Match</p>'
      + `<div class="mms-tabs" role="radiogroup" aria-label="Mode">${MODES.map(([m, l]) => `<button class="mms-tab" role="radio" aria-checked="${state.mode === m}" tabindex="${state.mode === m ? 0 : -1}" data-act="pmode" data-mode="${m}">${l}</button>`).join('')}</div>`
      + MUI.rows([nets ? null : { icon: 'court', title: F.city || state.venue, value: F.format ? `${F.format}, ${F.format === 'T20' ? 'white' : 'red'} ball` : '', attrs: 'data-act="pick-ground"' },
        { icon: 'ball', title: T ? `${T.label} bowling` : 'Bowling', html: `<span class="ss-att">${MUI.bars((TIER_META[state.tier] || TIER_META.beginner).pips)}${pips(T)}</span>`, attrs: 'data-act="pick-bowling"' },
        { icon: 'bat', title: B.name || 'Bat', attrs: 'data-act="pick-batsheet"' }])
      + `<button class="mms-cta" data-act="bat">${MUI.icon('play')}${MUI.WORDS.play}</button>`
      + MUI.rows([{ icon: 'nets', title: 'Tutorial in the nets', attrs: 'data-act="tutorial"' }]));
  }
  function pickGround() {
    const C = getC();
    MUI.picker({ title: 'Ground', value: state.venue, onPick: id => { state.venue = id; if (store) store('ss_venue', id); onVenuePreview && onVenuePreview(id); render(); },
      items: Object.keys(C.venues).filter(id => id !== 'nets').map(id => { const F = fmt(id) || { city: C.venues[id].label }; return { id, title: F.city, meta: [F.region, F.fmtLabel].filter(Boolean).join(' · '), desc: [C.venues[id].plays, F.blurb].filter(Boolean).join(' ') }; }) }); // the conditions (config.js plays) first
  }
  function pickBowling() {
    const C = getC();
    MUI.picker({ title: 'Bowling', value: state.tier, onPick: id => { state.tier = id; render(); },
      items: Object.keys(C.tiers).map(id => ({ id, title: C.tiers[id].label, meta: C.tiers[id].bowlers.map(b => punName(b, state.venue)).join(', '), desc: (TIER_META[id] || {}).blurb || '', html: MUI.bars((TIER_META[id] || TIER_META.beginner).pips) })) });
  }
  function pickBat() {
    MUI.sheet({ title: 'Bat', body: (b, close) => { b.innerHTML = `<div class="ss-cards--bat">${batCards()}</div>`;
      b.addEventListener('click', e => { const t = e.target.closest('[data-act="pick-bat"]'); if (!t) return; state.bat = t.getAttribute('data-bat'); if (store) store('ss_bat', state.bat); close('pick'); render(); }); } });
  }
  function screenYou() {
    const tab = state.youTab || 'settings', fromPause = state.settingsBack === 'pause';
    const tabs = `<div class="mms-tabs mms-tabs--sm" role="tablist" aria-label="You">${[['stats', 'Stats'], ['settings', 'Settings']].map(([k, l]) => `<button class="mms-tab" role="tab" aria-selected="${tab === k}" data-act="you-tab" data-tab="${k}">${l}</button>`).join('')}</div>`;
    return page('you', appbar('You', { back: fromPause ? 'back-from-settings' : null, right: tabs }) + (tab === 'stats' ? '<div id="ss-stats-mount"></div>' : '<div id="ss-settings-mount" style="width:100%"></div>'), { tall: true, bare: fromPause });
  }
  // the core settings panel (the same order and words in Smash): Play, Sound (these rows as they are), Access, More, the build
  function mountSettings(el) {
    const s = state.settings, cap = w => w[0].toUpperCase() + w.slice(1), aud = audioApi(), A = audioNow();
    const seg = (k, opts, label) => `<div class="mms-tabs mms-tabs--sm" role="radiogroup" aria-label="${label}">${opts.map(([v, l]) => `<button class="mms-tab" role="radio" data-act="setopt" data-key="${k}" data-val="${v}" aria-checked="${String(s[k]) === String(v)}" tabindex="${String(s[k]) === String(v) ? 0 : -1}">${l}</button>`).join('')}</div>`;
    MUI.settings(el, { conn: core ? conn : null, sport: 'cricket', foot: [window.SS_VERSION || 'dev'],
      play: [{ icon: 'star', title: MUI.WORDS.helper, value: LEVEL(state.helper), attrs: 'data-act="pick-helper"' }, { icon: 'hand', title: 'Swing', html: seg('scheme', [['react', 'React'], ['flick', 'Flick']], 'Swing scheme') },
        { icon: 'motion', title: 'Sensitivity', html: `<input type="range" min="0.6" max="1.4" step="0.1" value="${s.sensitivity}" data-set="sensitivity" aria-label="Sensitivity">` },
        { icon: 'camera', title: 'Camera', value: cap(s.camera), attrs: 'data-act="pick-camera"' }, { icon: 'cube', title: 'Detail', html: seg('quality', [['low', 'Low'], ['med', 'Med'], ['high', 'High']], 'Stadium detail') }],
      sound: [{ icon: 'sound', title: 'Volume', html: `<input type="range" min="0" max="1" step="0.05" value="${A.volume}" data-audio="volume" aria-label="Volume">` },
        { icon: 'mix', title: 'Sound', html: MUI.switchHtml(A.sound, 'Sound', 'data-act="aud-sw" data-key="sound"') }, aud ? { icon: 'music', title: 'Music', html: MUI.switchHtml(A.music, 'Music', 'data-act="aud-sw" data-key="music"') } : null,
        { icon: 'voice', title: 'Calls', html: MUI.switchHtml(A.calls, "The umpire's calls", 'data-act="aud-sw" data-key="calls"') }],
      lab: { title: 'Shot Lab', onClick: () => { location.href = 'shotlab.html'; } },
      onHowto: () => act('howto'), onAccess: P => { acc = P; }, onChange: () => render(),
      feedback: () => ({ screen: state.settingsBack === 'pause' ? 'settings in an innings' : 'settings', device: { renderer: '3d', quality: state.settings.quality } }),
      details: () => (window.__ssFeedbackInfo ? window.__ssFeedbackInfo() : 'Scout Sixes ' + (window.SS_VERSION || '')) });
  }
  // the helper for practice innings (the daily card sets it too): the same picker as Smash, with the board it gives
  function pickHelper() {
    MUI.picker({ title: MUI.WORDS.helper, value: state.helper, onPick: h => { state.helper = h; if (store) store('ss_helper', h); render(); },
      items: Object.keys(HELPERS).map(h => ({ id: h, title: LEVEL(h), meta: h === 'Light' || h === 'Off' ? 'Pro and Elite board' : '', desc: HELPER_NOTE[h] })) });
  }
  function pickCamera() {
    MUI.picker({ title: 'Camera', value: state.settings.camera, onPick: v => { setOpt('camera', v); render(); },
      items: [['behind', 'Behind'], ['high', 'High'], ['side', 'Side'], ['broadcast', 'Broadcast'], ['top', 'Top']].map(([id, title]) => ({ id, title })) });
  }
  // the sound settings (the shared MM Studios rule, Nelson 2026-10-23): one volume, plus Sound, Music and Calls switches. They live in the
  // audio engine (window.__scoutAudio, the key mms.audio); the old payload fields mirror them, so a new innings never sets them back
  const audioApi = () => (window.__scoutAudio && window.__scoutAudio.settings && window.__scoutAudio.setSettings ? window.__scoutAudio : null);
  const audioNow = () => { const a = audioApi(), s = state.settings; return a ? a.settings() : { volume: s.volMaster, sound: s.sound, music: false, calls: s.volCalls > 0 }; };
  function setAudio(patch) {
    const a = audioApi(); if (a) a.setSettings(patch);
    if (patch.volume != null) setOpt('volMaster', patch.volume);
    if (patch.sound != null) setOpt('sound', patch.sound);
    if (patch.calls != null) setOpt('volCalls', patch.calls ? 1 : 0);
  }


  // ---------- screens ----------
  function screenTitle() {
    if (!core) return screenTitleOld();
    return `<div class="ss-screen on ss-title-screen mms-stage--title" data-s="title" role="dialog" aria-label="Scout Sixes"><div class="ss-col mms-scale">
      <div id="ss-core-title"></div>
    </div></div>`;
  }
  function helperHTML() { // the helper picker, in the daily card (the core title's inCard slot); the board it gives under the label
    const pro = state.helper === 'Light' || state.helper === 'Off';
    return `<div class="mms-inrow"><span class="mms-kicker">${MUI.WORDS.helper}</span><div class="mms-tabs mms-tabs--sm" role="radiogroup" aria-label="Assist for the daily${pro ? ': on the Pro and Elite board too' : ''}">${Object.keys(HELPERS).map(h => `<button class="mms-tab" role="radio" data-act="helper" data-helper="${h}" aria-checked="${h === state.helper}" tabindex="${h === state.helper ? 0 : -1}">${LEVEL(h)}</button>`).join('')}</div></div>`;
  }
  // today's ground, ball, length and bowlers, as icons on the daily card
  function dailyFacts(T) {
    const C = getC(), v = VENUE_OF[T.ground] || 'aussie', F = fmt(v) || {}, red = F.format !== 'T20';
    const R = T.rule || { id: 'standard', balls: C.ballsPerInnings, wickets: C.wickets }; // the day's rule: its name when it is not the standard one
    return [{ swatch: red ? '#9b1d1d' : '#F4F1EA', ball: true, text: `${F.format ? F.format + ', ' : ''}${red ? 'red' : 'white'} ball` }, { icon: 'ball', text: `${R.id === 'standard' ? '' : R.name + ', '}${R.balls} balls` }, { icon: 'wkt', text: `${R.wickets} ${R.wickets === 1 ? 'wicket' : 'wickets'}` }]
      .concat((T.attack || []).map(b => ({ pip: (C.bowlers[b] || {}).kind === 'spin' ? 'spin' : 'pace', text: punName(b, v) })));
  }
  // the ground's conditions in one line, the last of the Daily card's facts (config.js venues plays)
  const groundLine = T => { const V = getC().venues[VENUE_OF[T.ground] || 'aussie']; return V && V.plays ? [{ icon: 'court', text: V.plays }] : []; };
  function mountTitle() {
    const el = root.querySelector('#ss-core-title'); if (!el) return;
    const fm = FM ? FM.titleCard(mstore && mstore.history ? mstore.history(30).length : 0) : null;
    const newTo = fm ? { title: fm.title ? 'Carry on your first match' : 'Your first match', text: fm.title ? fm.text.replace(/\.$/, '') : '2 min, guided', onClick: () => startFirstMatch(false) }
      : (!FM && !S0('ss_tut_prompt') && !S0('ss_tutorial')) ? { title: 'New to Scout Sixes?', text: 'The Tutorial in the nets', onClick: () => act('tut-prompt-yes') } : null;
    MUI.title(el, { game: 'sixes', store: mstore, conn, logo: { src: `${LOGO}/logo-a-transparent-light.svg`, alt: 'Scout Sixes' }, cta: MUI.WORDS.play,
      headline: T => (fmt(VENUE_OF[T.ground] || 'aussie') || {}).city || T.context, facts: T => dailyFacts(T).concat(groundLine(T)),
      onPlay: () => startDaily(), onReplay: () => startDaily(), onBoard: () => go('leaderboard'), onArchive: day => startDaily(day), // the archive: an earlier Daily as practice
      inCard: (slot, d) => { if (!d.live && !d.record) slot.innerHTML = helperHTML(); }, newTo });
  }
  function screenTitleOld() {
    const C = getC(), F = fmt(state.venue), V = C.venues[state.venue];
    const city = F ? F.city : (V ? V.label : '');
    return `<div class="mms-scale ss-screen on ss-title-screen" data-s="title" role="dialog" aria-label="Scout Sixes"><div class="ss-col">
      ${top('')}
      <div class="ss-logo-plate"><img class="ss-logo" src="${LOGO}/logo-a-transparent-light.svg" alt="Scout Sixes." decoding="async"/></div>
      <div class="ss-fixture">
        <span class="k">Daily Field · ${esc(city)}</span>
        <span class="v">${C.ballsPerInnings} balls · ${C.wickets} wickets</span>
        <span class="s">Same deliveries for every batter today${F ? ' · ' + esc(F.fmtLabel) : ''}</span>
        <span class="streak">${state.streak}<small>day streak</small></span>
      </div>
      ${(!S0('ss_tut_prompt') && !S0('ss_tutorial')) ? `<div class="ss-firstrun" role="note"><b>New to Scout Sixes?</b><span>The Tutorial walks you through every major shot in the nets.</span>
        <div class="ss-pair"><button class="ss-btn" data-act="tut-prompt-yes">Start the Tutorial</button><button class="ss-btn quiet" data-act="tut-prompt-no">Not now</button></div></div>` : ''}
      <div class="ss-actions" style="margin-top:12px;padding-top:0">
        <button class="ss-cta" data-act="play-daily">Walk out to bat</button>
        <div class="ss-trio">
          <button class="ss-btn" data-act="mode-nets">Nets</button>
          <button class="ss-btn" data-act="mode-ranked">Best innings</button>
          <button class="ss-btn" data-act="modes">Team sheet</button>
        </div>
        <div class="ss-trio">
          <button class="ss-btn quiet" data-act="howto">How to play</button>
          <button class="ss-btn quiet" data-act="tutorial">Tutorial</button>
          <button class="ss-btn quiet" data-act="settings">Settings</button>
        </div>
      </div>
    </div></div>`;
  }

  function screenModes() {
    const rows = MODE_META.filter(m => !core || m.id !== 'daily').map(m => `<button type="button" class="mms-opt" role="radio" aria-checked="${state.mode === m.id}" tabindex="${(state.mode === m.id) ? 0 : -1}" data-act="mode" data-mode="${m.id}">
        <span class="ss-opt-body">
          <span class="mms-opt__t">${m.title}${m.chip ? ` <span class="ss-chip ${m.chip[1]}">${m.chip[0]}</span>` : ''}</span>
          <p class="mms-opt__d">${m.blurb}</p>
        </span>
        <span class="mms-opt__r ss-opt-r"><b>${m.right[0]}</b>${m.right[1]}</span>
      </button>`).join('');
    return `<div class="mms-scale ss-screen on" data-s="mode"><div class="ss-col">
      ${top('Step 1 of 4', 'title')}
      <h1 class="ss-h1">Mode</h1>
      <div class="mms-list" role="radiogroup" aria-label="Mode">${rows}</div>
      <div class="ss-actions"><button class="ss-cta" data-act="to-venue">Next: ground</button>
        <button class="ss-btn quiet" data-act="leaderboard">Your bests</button></div>
      ${affil()}
    </div></div>`;
  }

  function screenVenue() {
    const C = getC();
    const rows = Object.keys(C.venues).map(id => {
      const F = fmt(id) || { city: C.venues[id].label, region: '', fmtLabel: '', blurb: '' };
      return `<button type="button" class="mms-opt" role="radio" aria-checked="${state.venue === id}" tabindex="${(state.venue === id) ? 0 : -1}" data-act="pick-venue" data-venue="${id}">
        <span class="ss-opt-body">
          <span class="mms-opt__t">${esc(F.city)} ${chipFor(id)}</span>
          <p class="mms-opt__m">${esc(F.region)} · ${esc(F.fmtLabel)}</p>
          <p class="mms-opt__d">${esc([C.venues[id].plays, F.blurb].filter(Boolean).join(' '))}</p>
          <span class="ss-venue-band" style="background:${VENUE_BAND[id] || '#3d6b3a'}"></span>
        </span>
        <span class="mms-opt__r"><span class="mms-radio" aria-hidden="true"></span></span>
      </button>`;
    }).join('');
    return `<div class="mms-scale ss-screen on" data-s="venue"><div class="ss-col">
      ${top('Step 2 of 4', 'modes')}
      <h1 class="ss-h1">Ground</h1>
      <div class="mms-list" role="radiogroup" aria-label="Ground">${rows}</div>
      <div class="ss-actions"><button class="ss-cta" data-act="bowler">Next: bowling</button></div>
    </div></div>`;
  }

  // Hero ball for the chosen ground/format: own small WebGL canvas, kept across re-renders of this screen, disposed on leave.
  let ballHero = null;
  function ballPlate(vid) {
    const B = ballFor(vid, fmt(vid));
    return `<div class="ss-ball-plate" style="display:flex;align-items:center;gap:14px;margin:4px 0 12px">
      <div id="ss-ball-mount" style="width:150px;height:150px;flex:0 0 150px;border-radius:50%;background:radial-gradient(circle at 50% 45%,rgba(255,255,255,.10),rgba(0,0,0,0) 70%)"></div>
      <div><p class="mms-kicker">Match ball</p><div class="ss-card-title" style="margin-top:2px">${esc(B.label)}</div></div></div>`;
  }
  function syncBallHero() {
    const el = state.screen === 'bowler' ? root.querySelector('#ss-ball-mount') : null;
    if (!el) { if (ballHero) { ballHero.dispose(); ballHero = null; } return; }
    const B = ballFor(state.venue, fmt(state.venue));
    if (ballHero && (ballHero.style !== B.style || ballHero.colour !== B.colour)) { ballHero.dispose(); ballHero = null; }
    try { if (ballHero) ballHero.attach(el); else ballHero = createBallHero(el, { style: B.style, colour: B.colour, size: 150 }); } catch (e) { ballHero = null; }
  }

  function screenBowler() {
    const C = getC(), vid = state.venue;
    const rows = Object.keys(C.tiers).map(id => {
      const T = C.tiers[id], M = TIER_META[id] || TIER_META.beginner;
      const bowlers = T.bowlers.map(b => { const B = C.bowlers[b]; return `<li>${esc(punName(b, vid))} <span>${esc(B.name)}</span> <span class="ss-chip ${B.kind}">${KIND_LABEL[B.kind] || B.kind}</span></li>`; }).join('');
      const pips = `<span class="ss-pips" aria-label="Difficulty ${M.pips} of 4">${[1, 2, 3, 4].map(k => `<i class="${k <= M.pips ? 'on' : ''}"></i>`).join('')}</span>`;
      return `<button type="button" class="mms-opt" role="radio" aria-checked="${state.tier === id}" tabindex="${(state.tier === id) ? 0 : -1}" data-act="pick-tier" data-tier="${id}">
        <span class="ss-opt-body">
          <span class="mms-opt__t">${esc(T.label)} ${pips}</span>
          <ul class="ss-bowlers">${bowlers}</ul>
          <p class="mms-opt__d" style="margin-top:6px">${M.blurb}</p>
        </span>
        <span class="mms-opt__r"><span class="mms-radio" aria-hidden="true"></span></span>
      </button>`;
    }).join('');
    return `<div class="mms-scale ss-screen on" data-s="bowler"><div class="ss-col">
      ${top('Step 3 of 4', 'to-venue')}
      <h1 class="ss-h1">Bowling</h1>
      ${ballPlate(vid)}
      <div class="mms-list" role="radiogroup" aria-label="Bowling">${rows}</div>
      <div class="ss-actions"><button class="ss-cta" data-act="batpick">Next: bat</button></div>
    </div></div>`;
  }

  // Bat picker (from the bat-picker worker): cards + livery from bats.js, stats from C.bats. Restyled only; data/behaviour unchanged.
  function batCards() {
    const C = getC(), bars = (v, lo, hi) => { const k = Math.max(0, Math.min(1, (v - lo) / (hi - lo))); return `<span class="ss-batbar"><i style="width:${Math.round(12 + 88 * k)}%"></i></span>`; };
    const cards = Object.keys(C.bats || {}).map(id => { const B = C.bats[id], sel = state.bat === id ? ' is-sel' : '';
      let img = HERO[id] || ''; if (!img) try { img = HERO[id] = batHeroCanvas(id, 240, 380).toDataURL(); } catch (e) {}
      return `<button class="ss-card ss-card--bat${sel}" data-act="pick-bat" data-bat="${id}">
        <div class="ss-bat-art"><img class="ss-bat-hero" src="${img}" alt="${esc(B.name)}: face and edge" width="120" height="190"></div>
        <div><div class="ss-card-title">${esc(B.name)}</div><div class="ss-card-blurb">${esc(B.blurb)}</div></div>
        <div class="ss-batstats"><label>Sweet spot</label>${bars(B.sweetSize, 0.85, 1.2)}<label>Pick-up</label>${bars(0.6 - B.balance, 0.03, 0.11)}<label>Mass</label>${bars(B.mass, 1.08, 1.3)}<label>Edges</label>${bars(B.edgeMm, 36, 45)}</div><div class="ss-card-blurb ss-batspec" style="opacity:.75">${B.mass.toFixed(2)} kg · balance ${Math.round(B.balance * 100)} cm · middle ${Math.round(B.sweetPos * 100)} cm up · ${B.edgeMm} mm edges · COR ${B.cor.toFixed(2)}</div>
      </button>`; }).join('');
    return cards;
  }
  function screenBat() {
    const cards = batCards(), F = fmt(state.venue), T = getC().tiers[state.tier];
    return `<div class="mms-scale ss-screen on" data-s="batpick"><div class="ss-col">
      ${top('Step 4 of 4', 'venue-back')}
      <h1 class="ss-h1">Bat</h1>
      <p class="ss-lede">${esc(F ? F.city : '')}${F ? ' · ' + esc(F.format) : ''} · ${esc(T ? T.label : '')} bowling</p>
      <div class="ss-cards--bat">${cards}</div>
      <div class="ss-actions"><button class="ss-cta" data-act="bat">Walk out to bat</button></div>
    </div></div>`;
  }

  // ---- The Little Urn Series (src/progress.js, the core MMStudiosProgress and its UI parts) ----
  const PR = Prog.openProgress({ types: (() => { try { return Object.keys(getC().bowlers || {}); } catch (e) { return []; } })() }); // the planned bowlers' souvenirs, once their types are in config.js
  // ---- the weekly event (core/games.js events, DEPTH.md): one chase a week, as often as you like; the best chase counts ----
  function thisEvent() { return MMG && MMG.event ? MMG.event('sixes') : null; }
  const evBest = E => (PR ? PR.count('ev' + E.week.slice(0, 4), E.week) : 0);
  const evBestText = E => { if (!evBest(E)) return ''; try { const b = JSON.parse(S0('ss_event_best') || 'null'); return b && b.week === E.week ? b.summary : 'Played'; } catch (e) { return 'Played'; } };
  const evDaysLeft = E => Math.max(0, Math.round((Date.parse(E.ends) - Date.parse(MM.dateKey())) / 864e5));
  function eventValue(E) { return evBestText(E) || (evDaysLeft(E) ? `${evDaysLeft(E) + 1} days left` : 'Last day'); }
  function startEvent(E) {
    state.mode = 'event'; state.event = E; state.stop = null; state.venue = E.ground; onVenuePreview && onVenuePreview(E.ground);
    startGame({ mode: 'event', venue: E.ground, attack: E.attack, target: E.target, balls: E.balls, wkts: E.wickets, daily: { key: E.week, seed: E.seed, practice: true } }); // the week's seeds, never ranked
  }
  function eventSheet() {
    const E = thisEvent(); if (!E || !MUI.sheet) return; const U = Prog.unlockOf(E.reward), have = U && PR && PR.unlocked(U.id);
    MUI.sheet({ title: E.name, body: (b, close) => {
      b.innerHTML = `<p class="mms-kicker" style="color:var(--mms-ink-2)">This week · ${evDaysLeft(E) ? (evDaysLeft(E) + 1) + ' days left' : 'last day'}</p>
        ${MUI.rows([{ icon: 'court', title: MMG.get('sixes').groundLabel[E.ground] || E.ground }, (getC().venues[E.ground] || {}).plays ? { icon: 'court', title: getC().venues[E.ground].plays } : null, { icon: 'ball', title: E.attack.map(t => punName(t, E.ground)).join(' and ') },
          { icon: 'flag', title: E.text }, { icon: 'star', title: 'Your best', value: evBestText(E) || 'Not played' }, U ? { icon: 'trophy', title: U.name, value: have ? 'Yours' : 'Win it' } : null])}
        <button class="mms-cta" data-ev-go>${MUI.icon('play')}Walk out to bat</button>`;
      b.querySelector('[data-ev-go]').onclick = () => { close('nav'); startEvent(E); };
    } });
  }
  window.__sixesProg = { begin: Prog.beginInnings, ball: Prog.ball };
  function startStop(id) {
    const s = Prog.stopById(id); if (!s || !PR) return; state.mode = 'tour'; state.stop = id; state.venue = s.venue;
    startGame({ mode: 'tour', stop: id, venue: s.venue, attack: s.attack, target: Prog.targetFor(s, PR.season()), balls: s.balls, wkts: s.wkts });
  }
  // where this innings leaves the player, for the core result card (the same places as a Smash result): the status under the score (a new
  // best, the series stop and its stars, the week's best) and the new awards under the buttons
  function progParts() {
    const p = state.prog, out = []; if (!MUI) return { status: '', earned: null };
    if (state.pb && state.pb.status === 'best') out.push(`<p class="mms-kicker" style="display:flex;gap:8px;align-items:center;margin:0">${window.MMStudiosBests.chip(state.pb)}<span>Your best innings here</span></p>`); // beat the old best
    if (p && p.stop && state.stop) { const s = Prog.stopById(state.stop);
      out.push(`<section class="mms-plate"><p class="mms-kicker">${esc(s.title)}</p><div class="mms-spread"><p class="mms-p">${p.won ? (s.final ? 'The Little Urn is yours.' : 'Fixture won.') : 'Not this time. Try again.'} ${p.stop.gained > 0 ? `+${p.stop.gained} star${p.stop.gained === 1 ? '' : 's'}.` : ''}</p>${MUI.stars(p.stop.stars.reduce((a, x) => a + x, 0)).outerHTML}</div><p class="mms-hint">Stars: win, ${esc(s.goal.toLowerCase())}, and win at Pro or Elite.</p></section>`); }
    if (p && p.event) { const X = p.event, E = X.e; // the weekly event: the result and the week's best
      out.push(`<section class="mms-plate"><p class="mms-kicker">This week · ${esc(E.name)}</p><p class="mms-p">${esc(X.summary || '')}. ${X.best ? (X.prev ? 'A new best this week.' : 'Your first go this week.') : `Your best this week: ${esc(evBestText(E))}.`}</p></section>`); }
    return { status: out.length ? `<div style="display:flex;flex-direction:column;gap:12px">${out.join('')}</div>` : '', earned: p && p.awards && p.awards.length ? { list: p.awards.map(a => ({ unlock: !!a.unlock, name: a.name, text: a.text })), label: 'New from this innings' } : null };
  }
  function screenTour() {
    const tab = state.tourTab || 'tour', tabs = [['tour', 'Series'], ['ach', 'Achievements'], ['locker', 'Locker']];
    return page('tour', appbar('The Little Urn Series', { back: 'practice' })
      + `<div class="mms-tabs" role="tablist">${tabs.map(([k, l]) => `<button class="mms-tab" role="tab" data-act="tour-tab" data-tab="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>
      <div id="ss-tour-mount" class="mms"></div>`, { look: 'full', tall: true, bare: true });
  }
  function mountTour() {
    const m = root.querySelector('#ss-tour-mount'); if (!m || !PR || !MUI || !MUI.ladder) return; const tab = state.tourTab || 'tour'; m.innerHTML = '';
    if (tab === 'tour') {
      const se = PR.season(), won = PR.state().tour.titles.length, title = PR.wearing('title'), T = title && Prog.UNLOCKS.find(u => u.id === title);
      m.append(MUI.el(`<section class="mms-plate" style="margin-bottom:12px"><p class="mms-kicker">Season ${se}${T ? ' · ' + esc(T.name) : ''}</p><p class="mms-p">${PR.seasonStars(se)} of ${Prog.STOPS.length * 3} stars${won ? `${' · '}won ${won} time${won === 1 ? '' : 's'}` : ''}</p>${PR.champion() ? '<button class="mms-btn mms-btn--sm" data-act="new-season" style="margin-top:8px">Start the next season</button>' : ''}</section>`));
      const rows = Prog.STOPS.map(s => ({ id: s.id, no: s.no, title: s.title, state: PR.stopState(s.id), stars: PR.stars(s.id),
        meta: `${(fmt(s.venue) || {}).city || s.venue} · ${s.attack.map(b => punName(b, s.venue)).join(' and ')}`, desc: `${Prog.targetFor(s, se)} off ${s.balls}${s.superover ? ' (a Super Over)' : ''}. Second star: ${s.goal.toLowerCase()}.`, lock: 'Win the fixture before it.', chip: s.final ? 'Final' : '' }));
      m.append(MUI.ladder(rows, { label: 'Fixtures', onPick: r => startStop(r.id), onLocked: () => MUI.toast && MUI.toast('Win the fixture before it first.') }));
    } else if (tab === 'ach') m.append(MUI.achievements(PR.list()));
    else m.append(MUI.locker(Prog.SLOTS.map(([slot, label, none]) => ({ slot, label, none, items: PR.locker([slot])[0].items })), { onWear: (slot, id) => { PR.wear(slot, id); if (window.__sixesWear) window.__sixesWear(); mountTour(); }, onLocked: it => MUI.toast && MUI.toast(it.how || 'Locked') }));
  }
  // How to play: four drawings with the touch or keys words, the shot map behind one row
  const HOW = {
    foot: '<svg viewBox="0 0 140 92" aria-hidden="true"><circle class="mms-draw mms-draw--mid" cx="70" cy="46" r="32"/><path class="mms-draw mms-draw--hot" d="M70 27V16M64 21l6-6 6 6M70 65v11M64 71l6 6 6-6M51 46H40M45 40l-6 6 6 6M89 46h11M95 40l6 6-6 6"/><text class="mms-draw-t" x="80" y="11">Front</text><text class="mms-draw-t" x="80" y="90">Back</text></svg>',
    shot: '<svg viewBox="0 0 140 92" aria-hidden="true"><ellipse cx="70" cy="48" rx="62" ry="42" fill="rgba(108,191,160,.12)" stroke="rgba(108,191,160,.45)"/><rect class="mms-draw mms-draw--mid" x="64" y="30" width="12" height="38"/><path class="mms-draw mms-draw--hot" d="M70 49L30 24M70 49L112 28M70 49V9"/><text class="mms-draw-t" x="8" y="88">Off</text><text class="mms-draw-t" x="112" y="88">Leg</text></svg>',
    leave: '<svg viewBox="0 0 140 92" aria-hidden="true"><path class="mms-draw mms-draw--mid" d="M62 40v44M70 40v44M78 40v44M60 40h20"/><path class="mms-draw mms-draw--hot mms-draw--dash" d="M86 6Q94 40 100 86"/><circle cx="100" cy="86" r="4" fill="#E65C3B"/><path class="mms-draw" d="M38 32L50 12" style="stroke-width:5"/><text class="mms-draw-t" x="98" y="30">Off</text></svg>',
    run: '<svg viewBox="0 0 140 92" aria-hidden="true"><rect x="16" y="30" width="48" height="34" rx="17" fill="#F2EBE8"/><text x="27" y="52" style="font:800 14px var(--mms-font-hud);fill:#0A0805">RUN</text><rect x="76" y="30" width="48" height="34" rx="17" fill="none" stroke="#C2BAB8" stroke-width="1.5"/><text x="83" y="52" style="font:800 14px var(--mms-font-hud);fill:#C2BAB8">BACK</text></svg>' };
  function screenHowto() {
    const hm = state.howMode || (isTouch() ? 'touch' : 'keys');
    return `<div class="ss-screen on mms-stage--full ss-howmode" data-s="howto" data-mode="${hm}"><div class="mms-page mms-page--tall mms-page--bare"><div class="mms mms-col" id="ss-howto-mount"></div></div></div>`;
  }
  // the core How to play layout (the same in Smash): the header, Touch or Desktop, the cards, then the shot map and the first match
  function mountHowto(el) {
    const scr = el.closest('.ss-screen');
    MUI.howto(el, { mode: state.howMode || (isTouch() ? 'touch' : 'keys'), onBack: () => act('back-howto'), onMode: m => { state.howMode = m; if (scr) scr.dataset.mode = m; },
      after: box => { box.innerHTML = MUI.rows([{ icon: 'wkt', title: 'Shot map', attrs: 'data-act="shotmap"' }, FM ? { icon: 'practice', title: FM.status() === 'part' ? 'Carry on the first match' : 'Play the first match', value: '2 min', attrs: 'data-act="fm-again"' } : null]); },
      cards: hm => { const t = hm === 'touch'; return [
        { svg: HOW.foot, title: 'Footwork', text: t ? 'Footwork pad, bottom left. Up front foot, down back foot. Left open, right closed.' : 'W: Front foot. S: back foot. A: open. D: closed.' },
        state.settings.scheme === 'react' ? { svg: HOW.shot, title: 'Draw or flick', text: t ? 'Draw a line to set a shot, let go to play it. Or hold still and flick when you read the ball: up to drive, across to cut or pull, down and left to hook.' : 'Drag to set a shot, let go to play it. Or hold the button still and flick when you read the ball: up to drive, across to cut or pull, down and left to hook.' }
          : { svg: HOW.shot, title: 'Drag to hit', text: t ? 'Direction, then length for power. Flick up to loft.' : 'Drag the mouse. Hold Shift to loft.' },
        { svg: HOW.leave, title: 'Leave', text: t ? 'Two-finger tap. Leave a straight one and it is LBW.' : 'Right-click or Space. Leave a straight one and it is LBW.' },
        { svg: HOW.run, title: 'Run', text: t ? 'RUN to go, again for another. NO stops you both. The light is your partner: green yes, amber wait, red no.' : 'R to run, R again for another. B for no. The light is your partner: green yes, amber wait, red no.' }]; } });
  }
  function shotMapSheet() {
    const hm = state.howMode || (isTouch() ? 'touch' : 'keys');
    MUI.sheet({ title: 'Shot map', body: b => { b.innerHTML = `<div class="ss-howmode" data-mode="${hm}"><div class="ss-howto">${shotMapHTML()}</div><div class="ss-shotcards" style="margin-top:12px">${shotCardsHTML()}</div></div>`; } });
  }

  // the core pause sheet (the same in Smash) over the paused ground: Resume, Settings, How to play, Leave
  let PS = null;
  function screenPause() { return '<div class="ss-screen on" data-s="pause" aria-hidden="true"></div>'; }
  function openPause() {
    if (PS) return;
    const g = window.__G, live = g && !g.attract, b = live ? g.ball | 0 : 0, ranked = !!(state.mode === 'daily' && g && g.ranked), score = live ? `${g.runs | 0}/${g.wkts | 0}` : '';
    const where = live ? `${ranked ? 'Ranked' : state.mode === 'daily' ? 'Practice' : (MODES.find(([m]) => m === state.mode) || ['', 'Innings'])[1]} · ${score} · ${Math.floor(b / 6)}.${b % 6} ov` : '';
    PS = MUI.pause({ where, ranked, standing: score,
      onClose: v => { PS = null; if (v !== 'nav' && v !== 'quit' && state.screen === 'pause') resume(); },
      onSettings: () => act('settings-from-pause'), onHelp: () => act('howto-from-pause'), onLeave: () => act('quit') });
  }
  function closePause() { if (!PS) return; const s = PS; PS = null; s.close('nav'); }

  function screenResult() {
    const C = getC(), vid = state.venue, F = fmt(vid);
    const r = state.result || { runs: 0, wkts: 0, balls: 0, log: '' };
    const log = (r.log || '').split('');
    const I = hud.innings;
    // backfill any delivery the HUD didn't see (e.g. fast-forward)
    { const BL = C.tiers[state.tier].bowlers; I.backfill(r.log, i => BL[i % BL.length]); } // v25: placeholders, replaced when the HUD observes the ball (no double count)
    const balls = log.length, f4 = log.filter(c => c === '4').length, f6 = log.filter(c => c === '6').length, dots = log.filter(c => c === '·').length;
    const sr = balls ? Math.round((r.runs / balls) * 100) : 0;
    const allOut = r.wkts >= (C.wickets || 1);
    const scout = I.batters(C, vid)[0];
    const verdict = scout.r >= 100 ? 'A ton.' : scout.r >= 50 ? (scout.out ? 'Fifty.' : 'Fifty, not out.') : (scout.out && scout.r === 0 ? (scout.b === 1 ? 'Golden duck.' : 'Out for a duck.') : allOut ? 'All out.' : 'Innings complete.');
    const G9 = getG && getG(); const chase = (state.mode === 'superover' || state.mode === 'tour' || state.mode === 'event') && G9 && G9.target > 0 ? G9.target : 0; // the Super Over: won or lost
    const spare = (C.ballsPerInnings || 6) - balls, verdictC = chase ? (r.runs >= chase ? (spare > 0 ? `Won with ${spare} ball${spare === 1 ? '' : 's'} to spare.` : 'Won off the last ball.') : `Lost by ${chase - 1 - r.runs} run${chase - 1 - r.runs === 1 ? '' : 's'}.`) : ''; 
    // the scorecard panel: the total, ball by ball, the batters and the bowlers (the score once)
    const panel = `<div class="ss-sc"><div class="ss-sc__tot">${r.runs}/${r.wkts}<small>${overs(balls)} ov${sr ? ` · SR ${sr}` : ''}</small></div>
      <div class="ss-sc__balls" aria-hidden="true">${log.map(c => `<i class="${c === 'W' ? 'w' : c === '4' ? 'f' : c === '6' ? 's' : ''}">${c === '·' ? '•' : c}</i>`).join('')}</div>
      <table class="ss-sc__t">${I.batters(C, vid).filter(b => b.b > 0 || b.id < 2).map(b => `<tr><td>${esc(b.name)}${b.out ? '' : '*'}</td><td class="m">${b.out ? esc(b.out) : 'not out'}</td><td class="n">${b.r}</td><td class="n m">${b.b}</td></tr>`).join('')}
        ${I.bowlers(C, vid).map(b => `<tr class="bw"><td>${esc(b.name)}</td><td class="m">${overs(b.b)} ov</td><td class="n">${b.w}-${b.r}</td><td></td></tr>`).join('')}</table></div>`;
    state.panel = panel; state.verdict = (verdictC || verdict).replace(/\.$/, '');
    const label = state.mode === 'daily' ? 'Daily Field' : state.mode === 'ranked' ? 'Best innings' : state.mode === 'superover' ? 'Super Over' : state.mode === 'tour' ? 'The Little Urn Series' : state.mode === 'event' && state.event ? state.event.name : 'Nets';
    state.resKicker = label + (F ? ' · ' + F.city : ''); state.resChase = chase ? `Target ${chase} off ${C.ballsPerInnings || 6}` : '';
    return `<div class="mms-scale ss-screen on mms-stage--full" data-s="result"><div class="ss-col"><div id="ss-core-result"></div></div></div>`;
  }
  // an innings that is not the daily: the core result card (the same as a Smash match), Play again, then Practice and Stats
  function mountResultCard(el) {
    const W = MUI.WORDS, B = (getC().bats || {})[state.bat] || {}, P = progParts();
    MUI.resultCard(el, { game: 'sixes', kicker: state.resKicker, head: state.verdict, panel: state.panel + (state.resChase ? `<p class="mms-kicker" style="color:var(--mms-ink-2)">${esc(state.resChase)}</p>` : ''),
      status: P.status, earned: P.earned, meta: [MUI.assistText(state.helper), B.name || ''],
      cta: { label: W.again, icon: 'again', attrs: 'data-again', onClick: () => act('play-again') },
      quiet: [{ label: W.practice, icon: 'practice', attrs: 'data-practice', onClick: () => go('practice') }, { label: W.stats, icon: 'you', attrs: 'data-stats', onClick: () => act('stats') }],
      onHome: () => go('title') });
  }

  function screenLeaderboard() {
    let L = []; try { L = JSON.parse(S0('ss_bests') || '[]'); } catch (e) {}
    const day = d => { const x = new Date((d || '') + 'T00:00:00Z'); return isNaN(x) ? d || '' : x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }); };
    return page('leaderboard', appbar('Boards') + (core ? '<div id="ss-core-board"></div>' : '')
      + '<p class="mms-sect">Your best innings</p>'
      + (L.length ? MUI.rows(L.map((r, i) => ({ title: `${r.runs | 0}/${r.wkts | 0}`, sub: `${day(r.day)} · ${r.mode === 'ranked' ? 'Best innings' : 'Daily Field'}`, value: `#${i + 1}` }))) : MUI.rows([{ title: 'No innings yet', sub: 'Saved on this device' }])));
  }

  function render() {
    const playing = state.screen === 'play';
    if (window.__sixesAttract) window.__sixesAttract(!playing && state.screen !== 'pause'); // a demo innings plays behind the menus (main.js), never over a paused one
    hudb.classList.toggle('on', playing);
    if (TB) { TB.show(!playing && ['title', 'practice', 'leaderboard', 'you'].includes(state.screen) && !(state.screen === 'you' && state.settingsBack === 'pause')); TB.set(state.screen); }
    if (state.screen !== 'pause') closePause(); // a route away from the pause (Back, the first match) closes its sheet
    if (playing) { syncBallHero(); root.innerHTML = ''; root.style.pointerEvents = 'none'; return; }
    root.style.pointerEvents = 'auto';
    const map = { title: screenTitle, mode: screenModes, bowler: screenBowler, venue: screenVenue, batpick: screenBat,
      practice: screenPractice, you: screenYou, tour: screenTour, howto: screenHowto, pause: screenPause, result: screenResult, leaderboard: screenLeaderboard };
    const keep = ballHero && ballHero.canvas; if (keep) keep.remove(); // survive innerHTML swap, re-attached below
    const was = root.querySelector('.ss-screen'), same = !!(was && was.getAttribute('data-s') === (map[state.screen] ? state.screen : 'title'));
    root.innerHTML = (map[state.screen] || screenTitle)();
    if (same) { const now = root.querySelector('.ss-screen'); if (now) now.classList.add('still'); } // the same screen again (its tab pressed again): no fade (assets/ui.css)
    syncBallHero();
    if (core && state.screen === 'title') mountTitle();
    if (state.screen === 'tour') mountTour();
    if (state.screen === 'you') { const m = root.querySelector('#ss-stats-mount'); if (m && MUI && MUI.statTiles) SixesStats.render(m, { store: mstore, today: today ? today().key : null, attackName: k => k.split('+').map(b => punName(b, state.venue)).join(' and ') }); }
    if (state.screen === 'you') { const m = root.querySelector('#ss-settings-mount'); if (m) mountSettings(m); }
    if (state.screen === 'howto') { const m = root.querySelector('#ss-howto-mount'); if (m) mountHowto(m); }
    if (state.screen === 'pause') openPause();
    if (state.screen === 'result' && window.MMStudiosTelemetry) setTimeout(() => window.MMStudiosTelemetry.resultLink(root.querySelector('[data-s="result"] .mms-res'), { screen: state.mode === 'daily' ? 'daily result' : 'innings result' }), 0); // Send feedback under the actions
    if (state.screen === 'result' && !(core && state.coreRec)) { const el = root.querySelector('#ss-core-result'); if (el) mountResultCard(el); }
    if (core && state.screen === 'result' && state.coreRec) { const el = root.querySelector('#ss-core-result'); if (el) MUI.result(el, { game: 'sixes', rec: state.coreRec.rec, store: mstore, conn, practice: state.coreRec.practice, metaRight: MUI.assistText(state.helper), head: state.verdict, panel: p => p.insertAdjacentHTML('beforeend', state.panel || ''), status: progParts().status, earned: progParts().earned, onBoard: () => go('leaderboard'), onAgain: () => startDaily(state.coreRec.rec.key < MM.dateKey() ? state.coreRec.rec.key : undefined), /* an earlier day plays again as practice */ onHome: () => go('title') }); }
    if (core && state.screen === 'leaderboard') { const el = root.querySelector('#ss-core-board'); if (el) MUI.board(el, { conn, game: 'sixes' }); }
  }

  const BACK = { practice: 'title', tour: 'practice', mode: 'title', venue: 'practice', bowler: 'venue', batpick: 'bowler', leaderboard: 'title', result: 'title' };
  function act(a, t) {
    if (a === 'play-daily') startDaily();
    else if (a === 'fm-again') startFirstMatch(FM.status() !== 'part');
    else if (a === 'step') { if (FLOW.indexOf(t.dataset.step) < FLOW.indexOf(state.screen)) go(t.dataset.step); }
    else if (a === 'helper') { state.helper = t.getAttribute('data-helper'); store && store('ss_helper', state.helper); render(); refocus(`[data-act="helper"][data-helper="${state.helper}"]`); }
    else if (a === 'mode-nets') { state.mode = 'nets'; state.venue = 'nets'; onVenuePreview && onVenuePreview('nets'); go('practice'); }
    else if (a === 'practice') go('practice');
    else if (a === 'series') go('tour');
    else if (a === 'event') eventSheet();
    else if (a === 'pmode') { state.mode = t.dataset.mode; if (state.mode === 'nets') state.venue = 'nets'; else if (state.venue === 'nets') { const v = S0('ss_venue'); state.venue = v && v !== 'nets' && getC().venues[v] ? v : 'aussie'; } onVenuePreview && onVenuePreview(state.venue); render(); refocus(`[data-act="pmode"][data-mode="${state.mode}"]`); }
    else if (a === 'pick-ground') pickGround();
    else if (a === 'pick-bowling') pickBowling();
    else if (a === 'pick-batsheet') pickBat();
    else if (a === 'pick-camera') pickCamera();
    else if (a === 'pick-helper') pickHelper();
    else if (a === 'shotmap') shotMapSheet();
    else if (a === 'shotlab') location.href = 'shotlab.html';
    else if (a === 'you-tab') { state.youTab = t.dataset.tab; render(); refocus(`[data-act="you-tab"][data-tab="${state.youTab}"]`); }
    else if (a === 'aud-sw') { const k = t.dataset.key; setAudio({ [k]: !audioNow()[k] }); render(); refocus(`[data-act="aud-sw"][data-key="${k}"]`); }
    else if (a === 'tut-prompt-no') { store && store('ss_tut_prompt', '1'); render(); }
    else if (a === 'tutorial' || a === 'tut-prompt-yes') { store && store('ss_tut_prompt', '1'); state.mode = 'nets'; state.venue = 'nets'; onVenuePreview && onVenuePreview('nets'); startGame({ keepTutorial: true }); setTimeout(() => window.__tutorial && window.__tutorial.open(), 0); }
    else if (a === 'mode-ranked') { state.mode = 'ranked'; go('venue'); }
    else if (a === 'modes') { if (core && state.mode === 'daily') state.mode = 'ranked'; go('practice'); }
    else if (a === 'title') go('title');
    else if (a === 'howto') { if (state.settingsBack !== 'pause' || state.screen !== 'you') state.settingsBack = state.screen === 'you' ? 'you' : 'title'; go('howto'); }
    else if (a === 'howto-from-pause') { state.settingsBack = 'pause'; go('howto'); }
    else if (a === 'back-howto') { const to = state.settingsBack === 'pause' ? 'pause' : state.settingsBack === 'you' ? 'you' : 'title'; if (to === 'you') state.settingsBack = 'title'; go(to); }
    else if (a === 'settings') { state.settingsBack = 'title'; go('settings'); }
    else if (a === 'settings-from-pause') { state.settingsBack = 'pause'; go('settings'); }
    else if (a === 'stats') { state.settingsBack = 'title'; go('stats'); }
    else if (a === 'leaderboard') go('leaderboard');
    else if (a === 'mode') { state.mode = t.getAttribute('data-mode'); if (state.mode === 'nets' && getC().venues.nets) { state.venue = 'nets'; onVenuePreview && onVenuePreview('nets'); } render(); }
    else if (a === 'to-venue') go('venue');
    else if (a === 'pick-venue') { state.venue = t.getAttribute('data-venue'); if (state.venue === 'nets') state.mode = 'nets'; onVenuePreview && onVenuePreview(state.venue); render(); }
    else if (a === 'bowler') go('bowler');
    else if (a === 'pick-tier') { state.tier = t.getAttribute('data-tier'); render(); }
    else if (a === 'batpick') go('batpick');
    else if (a === 'venue-back') go('bowler');
    else if (a === 'pick-bat') { state.bat = t.getAttribute('data-bat'); if (store) store('ss_bat', state.bat); render(); }
    else if (a === 'bat') startGame();
    else if (a === 'resume') resume();
    else if (a === 'setopt') { setOpt(t.dataset.key, t.dataset.val); render(); requestAnimationFrame(() => { const b = root.querySelector(`[data-act="setopt"][data-key="${t.dataset.key}"][data-val="${t.dataset.val}"]`); if (b) b.focus(); }); } // a redraw keeps the focus on the same control
    else if (a === 'quit') { state.quitArm = false; if (window.__tutorial && window.__tutorial.active()) window.__tutorial.close(); if (window.__sixesQuit) window.__sixesQuit(); go('title'); }
    else if (a === 'play-again') { if (core && state.mode === 'daily') startDaily(state.coreRec && state.coreRec.rec.key < MM.dateKey() ? state.coreRec.rec.key : undefined); else if (state.mode === 'tour' && state.stop) startStop(state.stop); else if (state.mode === 'event' && state.event) startEvent(state.event); else startGame(); }
    else if (a === 'new-season') { if (PR && PR.newSeason()) render(); }
    else if (a === 'tour-tab') { state.tourTab = t.dataset.tab; render(); }
    else if (a === 'back-from-settings') { onSettings && onSettings(state.settings); go(state.settingsBack === 'pause' ? 'pause' : 'title'); }
    else if (a === 'lb-tab') { state.lbTab = t.getAttribute('data-tab'); render(); }
  }
  const refocus = sel => requestAnimationFrame(() => { const b = root.querySelector(sel); if (b) b.focus({ preventScroll: true }); });
  root.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (t) act(t.getAttribute('data-act'), t); });
  // the core radio list behaviour (MMStudiosUI.options): arrow keys move and choose, as in a native radio group
  root.addEventListener('keydown', e => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key], opt = e.target.closest && e.target.closest('.mms-list .mms-opt'); if (!step || !opt) return;
    e.preventDefault(); const L = [...opt.parentElement.querySelectorAll('.mms-opt:not(:disabled)')], nx = L[(L.indexOf(opt) + step + L.length) % L.length];
    const sel = nx.getAttribute('data-act') + '|' + [...nx.attributes].filter(a => a.name.startsWith('data-') && a.name !== 'data-act').map(a => a.name + '=' + a.value).join(',');
    nx.click(); requestAnimationFrame(() => { const again = [...root.querySelectorAll('.mms-list .mms-opt')].find(b => b.getAttribute('data-act') + '|' + [...b.attributes].filter(a => a.name.startsWith('data-') && a.name !== 'data-act').map(a => a.name + '=' + a.value).join(',') === sel); if (again) again.focus(); });
  });
  root.addEventListener('input', e => { const el = e.target.closest('[data-audio="volume"]'); if (el) setAudio({ volume: +el.value }); });
  root.addEventListener('change', e => {
    const el = e.target.closest('[data-set]'); if (!el) return;
    setOpt(el.getAttribute('data-set'), el.value);
  });
  function setOpt(key, val) {
    if (['sensitivity', 'volMaster', 'volSfx', 'volCrowd', 'volCalls'].includes(key)) val = +val;
    if (key === 'sound') val = val === true || val === '1' || val === 'true';
    state.settings[key] = val; onSettings && onSettings({ ...state.settings });
  }
  fab.addEventListener('click', pause);
  // v24: phone/browser Back acts like Escape (pause in play, step back in menus) instead of leaving the game
  function backAct() { const s = state.screen;
    if (s === 'play') pause(); else if (s === 'pause') resume();
    else if (s === 'you') { onSettings && onSettings(state.settings); go(state.settingsBack === 'pause' ? 'pause' : 'title'); }
    else if (s === 'howto') act('back-howto');
    else if (BACK[s]) go(BACK[s]); }
  const armBack = () => { try { if (state.screen !== 'title' && !(history.state && history.state.ss)) history.pushState({ ss: 1 }, ''); } catch (e) {} };
  addEventListener('popstate', () => { if (state.screen === 'title') return; backAct(); armBack(); });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const s = state.screen; e.preventDefault();
    if (s === 'play') pause(); else if (s === 'pause') resume();
    else if (s === 'you') { onSettings && onSettings(state.settings); go(state.settingsBack === 'pause' ? 'pause' : 'title'); }
    else if (s === 'howto') act('back-howto');
    else if (BACK[s]) go(BACK[s]);
  });

  const api = { go, startGame, startDaily, showResult, pause, resume, state, hud, store: mstore, today: core ? today : null,
    isPlaying: () => state.screen === 'play', isBlocking: () => state.screen !== 'play',
    getSettings: () => ({ ...state.settings }), setScreen: go };

  const url = new URLSearchParams(location.search);
  if (url.has('play') || url.has('demo') || url.has('viewer') || url.has('ff') || url.has('nomenu')) {
    state.screen = 'play';
    if (url.get('tier')) state.tier = url.get('tier');
    if (url.get('venue')) state.venue = url.get('venue');
    render();
    queueMicrotask(() => onStart && onStart({ mode: 'nets', tier: state.tier, venue: state.venue, bat: state.bat, scheme: state.settings.scheme, quality: state.settings.quality,
      camera: state.settings.camera, sensitivity: state.settings.sensitivity, sound: state.settings.sound, skipMenu: true }));
  } else if (url.get('screen')) { go(url.get('screen')); }
  else go('title');
  return api;
}
