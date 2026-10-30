// mm-studios-telemetry: play events for both games (PostHog, only when a project key is set), browser error reports and player
// feedback (both to the MM Studios API, stored in Neon). The event list, the rules and the hooks are in core/TELEMETRY.md.
// Browser global: window.MMStudiosTelemetry. Node: require('./mm-studios-telemetry.js') for the pure parts (tests).
// Load it after mm-studios-guide.js and before the game's own scripts: it wraps MMStudiosGuide.runner to see the tutorial steps.
(function (root) {
  // tools/build_site.sh stamps these on the site build: the key and host from the Vercel env vars MMS_POSTHOG_KEY and
  // MMS_POSTHOG_HOST, and the commit. An empty key sends no analytics at all.
  const CONFIG = { posthogKey: '', posthogHost: 'https://us.i.posthog.com', build: 'dev' };
  // the one event list for both games (TELEMETRY.md); track() refuses any other name
  const EVENTS = ['session_start', 'game_loaded', 'tutorial_step', 'tutorial_end', 'play_start', 'play_end', 'play_quit', 'play_hidden',
    'daily_start', 'daily_finish', 'daily_leave', 'setting_change', 'share_click', 'feedback_sent'];
  const LIMITS = { feedback: 1000, errorsPerSession: 10, batch: 20, flushMs: 15000, queue: 200, settingMs: 1500 };
  const OPT_OUT = 'mms.analytics', TID = 'mms.tid';
  const doc = root.document, nav = root.navigator || {}, hiddenAtStart = !!doc && doc.visibilityState === 'hidden'; // a tab opened in the background draws no frames

  // ---------- pure helpers (Node tests use these) ----------
  const hex = n => { const b = new Uint8Array(n); if (root.crypto && root.crypto.getRandomValues) root.crypto.getRandomValues(b); else for (let i = 0; i < n; i++) b[i] = Math.random() * 256 | 0; return [...b].map(x => x.toString(16).padStart(2, '0')).join(''); };
  const fmtId = h => `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
  const uuid = () => { const h = hex(16).split(''); h[12] = '4'; h[16] = '89ab'[parseInt(h[16], 16) & 3]; return fmtId(h.join('')); };
  // a UUIDv7 (time first): PostHog groups events into sessions by $session_id in this form
  const uuidv7 = (ms) => { const t = Math.floor(ms == null ? Date.now() : ms).toString(16).padStart(12, '0').slice(-12), h = (t + hex(10)).split(''); h[12] = '7'; h[16] = '89ab'[parseInt(h[16], 16) & 3]; return fmtId(h.join('').slice(0, 32)); };
  // a link or path keeps its path, never its query string or hash (a page address can carry ?club= or a challenge code)
  const noQuery = s => String(s == null ? '' : s).replace(/(https?:\/\/[^\s?#)]*|\/[^\s?#)]*)[?#][^\s:)]*/g, '$1');
  // the browser, system and device class, in PostHog's own property names, so its web views work without its script
  function agent(ua, touchPoints) {
    ua = String(ua || '');
    const browser = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Edg\//.test(ua) ? 'Microsoft Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox'
      : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) && /Version\//.test(ua) ? 'Safari' : /Safari\//.test(ua) ? 'Mobile Safari' : 'Other';
    const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
    const os = /iPhone|iPod/.test(ua) || ipad ? 'iOS' : /Android/.test(ua) ? 'Android' : /CrOS/.test(ua) ? 'Chrome OS' : /Mac OS X|Macintosh/.test(ua) ? 'Mac OS X' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Other';
    const device = ipad || (/Android/.test(ua) && !/Mobile/.test(ua)) ? 'Tablet' : /Mobi|iPhone|Android/.test(ua) ? 'Mobile' : 'Desktop';
    return { $browser: browser === 'Safari' && os === 'iOS' ? 'Mobile Safari' : browser, $os: os, $device_type: device };
  }
  // Do Not Track and Global Privacy Control both mean no analytics
  const dnt = (n, w) => { n = n || {}; w = w || {}; return n.doNotTrack === '1' || n.doNotTrack === 'yes' || w.doNotTrack === '1' || n.msDoNotTrack === '1' || n.globalPrivacyControl === true; };
  // an error event or a rejection reason as a report; null for noise we cannot act on
  function errorReport(kind, e) {
    let message = '', stack = '', source = '';
    if (kind === 'resource') { const t = e && e.target; message = 'failed to load ' + ((t && (t.src || t.href)) || (t && t.tagName) || 'a file'); source = (t && t.tagName ? t.tagName.toLowerCase() : ''); }
    else if (kind === 'rejection') { const r = e && 'reason' in e ? e.reason : e; message = r && r.message ? r.name + ': ' + r.message : typeof r === 'string' ? r : (() => { try { return JSON.stringify(r); } catch (x) { return String(r); } })(); stack = (r && r.stack) || ''; }
    else { const er = e && e.error; message = (e && e.message) || (er && er.message) || 'error'; stack = (er && er.stack) || ''; source = e && e.filename ? `${e.filename}:${e.lineno || 0}:${e.colno || 0}` : ''; }
    message = noQuery(message).slice(0, 500); stack = noQuery(stack).slice(0, 4000); source = noQuery(source).slice(0, 300);
    if (/^Script error\.?$/.test(message) && !stack) return null; // a cross-origin script: the browser hides the details
    if (/ResizeObserver loop/.test(message)) return null;           // a browser warning, not a fault
    if (/(chrome|moz|safari(-web)?)-extension:\/\//.test(stack + source)) return null; // a browser extension, not the game
    return { kind, message, stack, source };
  }
  const errorKey = r => [r.kind, r.message, (r.stack.split('\n').find(l => /:\d+:\d+/.test(l)) || r.source).trim()].join('|');
  const short = v => (typeof v === 'boolean' || typeof v === 'number' ? v : v == null ? null : String(v).slice(0, 24));

  // ---------- state ----------
  const T = { game: null, version: '', base: null, conn: null, ready: false, analytics: false, sid: uuidv7(), tid: null, t0: 0 };
  let queue = [], early = [], timer = null, play = null, firstFrameAt = null, loadedSent = false;
  const errs = { seen: new Set(), sent: 0, pending: [] };
  const now = () => (root.performance && root.performance.now ? root.performance.now() : Date.now());
  const store = (k, v) => { try { const L = root.localStorage; if (!L) return null; if (v === undefined) return L.getItem(k); if (v === null) L.removeItem(k); else L.setItem(k, v); } catch (e) { /* private mode */ } return null; };
  const optedOut = () => store(OPT_OUT) === 'off';

  // the API base for reports and feedback: the game's connection when it has one; before init, the site itself (mmstudios.games,
  // or a local dev server), so a crash while loading still reaches us. Static builds with no API send nothing
  function apiBase() {
    if (T.conn) return T.conn.local || T.conn.noApi ? null : T.conn.base;
    const h = root.location ? root.location.hostname : '';
    return /^(www\.)?mmstudios\.games$|^localhost$|^127\.0\.0\.1$/.test(h) ? '/api/v1' : null;
  }
  // send without waiting and without a preflight: sendBeacon, else a keepalive fetch
  function beacon(url, body) {
    const data = JSON.stringify(body);
    try { if (nav.sendBeacon && nav.sendBeacon(url, new Blob([data], { type: 'text/plain' }))) return true; } catch (e) { /* fall through */ }
    try { if (root.fetch) { root.fetch(url, { method: 'POST', body: data, keepalive: data.length < 60000, mode: 'no-cors', headers: { 'content-type': 'text/plain' } }).catch(() => {}); return true; } } catch (e) { /* nothing more to try */ }
    return false;
  }

  // ---------- analytics ----------
  function base() {
    const loc = root.location || {}, scr = root.screen || {};
    return Object.assign({ game: T.game, build: CONFIG.build, version: T.version, $session_id: T.sid, $lib: 'mms-telemetry', $process_person_profile: false,
      $current_url: loc.origin ? loc.origin + loc.pathname : '', $host: loc.host || '', $pathname: loc.pathname || '',
      $screen_width: scr.width, $screen_height: scr.height, $viewport_width: root.innerWidth, $viewport_height: root.innerHeight,
      touch: (nav.maxTouchPoints || 0) > 0 }, agent(nav.userAgent, nav.maxTouchPoints || 0));
  }
  function track(event, props) {
    if (!EVENTS.includes(event)) { if (root.console) console.warn('telemetry: not on the event list', event); return; }
    if (!T.ready) { if (early.length < 50) early.push([event, props, Date.now()]); return; }
    push(event, props, Date.now());
  }
  function push(event, props, at) {
    if (T.debug && root.console) console.log('[telemetry]', event, props || {}, T.analytics ? '' : '(not sent: analytics is off)');
    if (!T.analytics) return;
    const p = Object.assign(base(), props || {}, { distinct_id: T.tid });
    queue.push({ event, properties: p, timestamp: new Date(at).toISOString() });
    if (queue.length > LIMITS.queue) queue.splice(0, queue.length - LIMITS.queue);
    if (queue.length >= LIMITS.batch) flush(); else if (!timer) timer = setTimeout(flush, LIMITS.flushMs);
  }
  function flush() {
    clearTimeout(timer); timer = null;
    flushSettings();
    if (!queue.length || !T.analytics) return;
    const url = CONFIG.posthogHost.replace(/\/$/, '') + '/batch/';
    while (queue.length) { const part = queue.splice(0, LIMITS.batch); beacon(url, { api_key: CONFIG.posthogKey, sent_at: new Date().toISOString(), batch: part }); } // sent_at: PostHog corrects a wrong device clock
  }

  // ---------- play: start, end, quit points ----------
  const secs = () => (play ? Math.round((now() - play.t) / 100) / 10 : 0);
  const playProps = () => { let at = {}; try { at = play.progress ? play.progress() || {} : {}; } catch (e) { at = {}; } return Object.assign({ mode: play.mode, duration_s: secs() }, play.props, at); };
  // o: { progress() } returns the score so far, read at a quit; every other key goes on the event
  function playStart(mode, o) {
    if (play) playQuit('switched');
    o = Object.assign({}, o); const progress = typeof o.progress === 'function' ? o.progress : null; delete o.progress;
    play = { mode, t: now(), props: o, progress };
    track('play_start', Object.assign({ mode }, o));
  }
  function playEnd(result, props) { if (!play) return; track('play_end', Object.assign(playProps(), { result }, props || {})); play = null; }
  function playQuit(how, props) { if (!play) return; track('play_quit', Object.assign(playProps(), { how }, props || {})); play = null; }

  // ---------- the daily, through the game's server store (one call, no edits to the store) ----------
  function watchStore(s) {
    if (!s || s.__telemetry) return s; s.__telemetry = true;
    const G = root.MMStudiosGames, game = s.game || T.game, no = key => { try { return root.MMStudios.daily(game).pick(key).no; } catch (e) { return null; } };
    const start = s.start, save = s.save, leave = s.leave;
    s.start = function (key) { return Promise.resolve(start.apply(s, arguments)).then(r => { track('daily_start', { no: no(key), ranked: !!(r && r.ranked), online: !!(r && r.online) }); return r; }); };
    s.save = function (rec) {
      try { const g = G && G.GAMES[game]; track('daily_finish', Object.assign({ no: rec.no, summary: g ? g.summary(rec) : '', rank_key: g ? Math.round(g.rankKey(rec)) : null, left_early: !!rec.abandoned },
        game === 'smash' ? { won: !!rec.won, score: (rec.score || []).join('-'), helper: rec.helper } : game === 'swing' ? { total: rec.total, to_par: rec.toPar, putts: rec.puttsTotal, holes: (rec.holes || []).join(' ') } : { runs: rec.runs, wkts: rec.wkts, balls: rec.balls, helper: rec.helper, ground: rec.ground })); } catch (e) { /* never in the way of a save */ }
      return save.apply(s, arguments);
    };
    if (leave) s.leave = function (key) { if (s.state && s.state(key) === 'live') track('daily_leave', { no: no(key) }); return leave.apply(s, arguments); };
    return s;
  }

  // ---------- the guided first match: every MMStudiosGuide runner reports its steps ----------
  function watchGuide() {
    const MG = root.MMStudiosGuide; if (!MG || !MG.runner || MG.runner.__telemetry) return;
    const orig = MG.runner;
    MG.runner = function (o) {
      const R = orig.apply(this, arguments), guide = String((o && o.key) || '').replace(/^mms\.guide\./, '');
      let last = -1, tries = 0;
      R.on((ev, r) => {
        const steps = r.steps, i = r.index();
        if (ev === 'try') tries++;
        else if (ev === 'begin') { last = i; tries = 0; track('tutorial_step', { guide, step: steps[i] && steps[i].id, index: i, of: steps.length, action: 'begin' }); }
        else if (ev === 'step') { const p = last >= 0 ? last : i - 1, s = steps[p]; track('tutorial_step', { guide, step: s && s.id, index: p, of: steps.length, action: s && r.state.skipped.includes(s.id) ? 'skip' : 'done', tries }); last = i; tries = 0; }
        else if (ev === 'done') { track('tutorial_end', { guide, result: 'done', skipped: r.state.skipped.length, of: steps.length }); if (play && play.mode === 'guided') playEnd('done'); }
      });
      return R;
    };
    MG.runner.__telemetry = true;
  }

  // ---------- settings: the game names its keys; a change is sent once the player stops moving it ----------
  let watched = {}, pendingSet = {}, setTimer = null;
  const SHARED = { 'mms.access.motion': ['reduce_motion'], 'mms.access.text': ['larger_text'], 'mms.access.contrast': ['high_contrast'], 'mms.audio': ['audio', 'json'] };
  function setting(name, value) { pendingSet[name] = short(value); clearTimeout(setTimer); setTimer = setTimeout(flushSettings, LIMITS.settingMs); }
  function flushSettings() { clearTimeout(setTimer); setTimer = null; const p = pendingSet; pendingSet = {}; for (const k in p) track('setting_change', { setting: k, value: p[k] }); }
  function onStore(k, old, v) {
    const w = watched[k] || SHARED[k]; if (!w || old === v) return;
    const [name, dflt] = w;
    if (dflt === 'json') { if (old == null) return; let a = {}, b = {}; try { a = JSON.parse(old) || {}; b = JSON.parse(v) || {}; } catch (e) { return; } for (const f in b) if (a[f] !== b[f]) setting(name + '.' + f, b[f]); return; }
    if (old == null && dflt !== undefined && String(v) === String(dflt)) return; // a game saving its default for the first time is not a choice
    setting(name, v);
  }
  function watchStorage() {
    const P = root.Storage && root.Storage.prototype; if (!P || P.setItem.__telemetry) return;
    const set = P.setItem;
    let ls = null; try { ls = root.localStorage; } catch (e) { return; } // storage blocked: nothing to watch
    P.setItem = function (k, v) { let old = null; const mine = this === ls && (watched[k] || SHARED[k]); if (mine) try { old = this.getItem(k); } catch (e) { old = null; }
      const out = set.apply(this, arguments); if (mine && T.ready) onStore(k, old, String(v)); return out; };
    P.setItem.__telemetry = true;
  }

  // ---------- share and challenge buttons, anywhere in the page ----------
  function watchClicks() {
    if (!doc || watchClicks.on) return; watchClicks.on = true;
    doc.addEventListener('click', e => {
      const b = e.target && e.target.closest && e.target.closest('[data-share], [data-challenge], [data-invite], [data-link]'); if (!b) return;
      const kind = b.hasAttribute('data-challenge') ? 'challenge' : b.hasAttribute('data-invite') ? 'invite' : b.hasAttribute('data-link') ? 'club_link' : 'share';
      track('share_click', { kind, screen: T.screen ? T.screen() : '' });
    }, true);
  }

  // ---------- error reports: deduped, at most 10 a page, to POST /reports/error ----------
  function report(kind, e) {
    const r = errorReport(kind, e); if (!r) return;
    const k = errorKey(r); if (errs.seen.has(k)) return; errs.seen.add(k);
    if (errs.sent + errs.pending.length >= LIMITS.errorsPerSession) return;
    const body = Object.assign(r, { game: T.game || guessGame(), page: root.location ? noQuery(root.location.pathname) : '', build: CONFIG.build, version: T.version });
    if (!T.ready && !apiBase()) { errs.pending.push(body); return; } // wait for init to learn where the API is
    sendError(body);
  }
  function sendError(body) { const b = apiBase(); if (!b) return; errs.sent++; beacon(b + '/reports/error', body); }
  const guessGame = () => { const p = root.location ? root.location.pathname : ''; return /\/sixes\//.test(p) ? 'sixes' : /\/smash\//.test(p) ? 'smash' : /\/(swing|golf-v3)\//.test(p) ? 'swing' : 'hub'; };
  function watchErrors() {
    if (!root.addEventListener || watchErrors.on) return; watchErrors.on = true;
    root.addEventListener('error', e => { if (e && e.target && e.target !== root && e.target.tagName) report('resource', e); else report('error', e); }, true);
    root.addEventListener('unhandledrejection', e => report('rejection', e));
  }

  // ---------- page life: the quit points and the last send ----------
  function watchPage() {
    if (!doc || watchPage.on) return; watchPage.on = true;
    doc.addEventListener('visibilitychange', () => { if (doc.visibilityState !== 'hidden') return; if (play) track('play_hidden', playProps()); flush(); });
    root.addEventListener('pagehide', () => { if (play) playQuit('closed'); flush(); });
  }

  // ---------- load time ----------
  // the game calls this from its first drawn frame; the event waits for the page's own load timings
  function firstFrame(props) {
    if (firstFrameAt != null) return; firstFrameAt = Math.round(now());
    const send = () => { if (loadedSent) return; loadedSent = true; const n = root.performance && root.performance.getEntriesByType ? root.performance.getEntriesByType('navigation')[0] : null;
      track('game_loaded', Object.assign({ first_frame_ms: firstFrameAt, dom_ms: n ? Math.round(n.domContentLoadedEventEnd) : null, load_ms: n && n.loadEventEnd ? Math.round(n.loadEventEnd) : null,
        transfer_kb: n && n.transferSize ? Math.round(n.transferSize / 1024) : null, hidden_at_start: hiddenAtStart }, props || {})); };
    if (!doc || doc.readyState === 'complete') send(); else { root.addEventListener('load', () => setTimeout(send, 0)); setTimeout(send, 20000); }
  }

  // ---------- init: once per page, from the game ----------
  // o: { game, conn, version, store, settings: { storageKey: [name, default] }, screen() }
  function init(o) {
    if (T.ready) return T;
    o = o || {}; T.game = o.game; T.version = String(o.version || '').slice(0, 40); T.conn = o.conn || null; T.screen = o.screen || null;
    watched = Object.assign({}, o.settings || {});
    T.analytics = !!CONFIG.posthogKey && !dnt(nav, root) && !optedOut();
    T.debug = store('mms.telemetry.debug') === '1'; // logs every event to the console, with or without a key
    if (T.analytics) { T.tid = store(TID); if (!T.tid) { T.tid = uuid(); store(TID, T.tid); } }
    T.ready = true;
    if (o.store) watchStore(o.store);
    watchGuide(); // in case the guide script loaded after this one
    const ru = doc && doc.referrer ? (() => { try { return new URL(doc.referrer); } catch (e) { return null; } })() : null, ref = ru ? ru.hostname : '';
    const q = root.location ? new URLSearchParams(root.location.search) : new URLSearchParams(), navType = (() => { try { return root.performance.getEntriesByType('navigation')[0].type; } catch (e) { return ''; } })();
    const entry = navType === 'reload' ? 'reload' : q.has('c') || q.has('challenge') ? 'challenge' : q.has('club') ? 'club' : q.has('friend') ? 'friend'
      : ru && root.location && ref === root.location.hostname ? (ru.pathname === '/' ? 'hub' : 'same_site') : ref ? 'link' : 'direct';
    push('session_start', { $referring_domain: ref || '$direct', entry,
      returning: !!store('mms.player') || !!store('mms.daily.' + T.game), standalone: !!(nav.standalone || (root.matchMedia && root.matchMedia('(display-mode: standalone)').matches)),
      dpr: root.devicePixelRatio || 1, reduced_motion: !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches), lang: String(nav.language || '').slice(0, 5) }, Date.now());
    early.forEach(([ev, p, at]) => push(ev, p, at)); early = [];
    errs.pending.forEach(sendError); errs.pending = [];
    return T;
  }

  // ---------- feedback: POST /feedback through the game's connection (the player's token links it, so delete removes it) ----------
  function device(extra) { return Object.assign({ w: root.innerWidth, h: root.innerHeight, dpr: root.devicePixelRatio || 1, touch: (nav.maxTouchPoints || 0) > 0 }, extra || {}); }
  async function sendFeedback(o) {
    const conn = o.conn || T.conn; if (!conn || conn.local || conn.noApi) throw Object.assign(new Error('Feedback needs the online version at mmstudios.games.'), { code: 'no_api' });
    const body = { game: o.game || T.game, text: String(o.text || '').slice(0, LIMITS.feedback), screen: String(o.screen || '').slice(0, 40), version: o.version || T.version, build: CONFIG.build, device: device(o.device) };
    const r = await conn.request('POST', '/feedback', body);
    track('feedback_sent', { screen: body.screen, chars: body.text.length });
    return r;
  }
  // the sheet: a text box, what else is sent, Send, then Copy details (when o.details). o: { screen, device: { renderer }, details() }
  function openFeedback(o) {
    o = o || {}; const UI = root.MMStudiosUI; if (!UI || !UI.sheet) return null;
    const esc = UI.esc, live = T.conn && !T.conn.local && !T.conn.noApi;
    return UI.sheet({ title: 'Send feedback', body: (b, close) => {
      if (!live) { // a static build: no API to send to, so copy the details as before
        b.innerHTML = `<p class="mms-p">Feedback goes through the online version at mmstudios.games. You can copy this device's details for a message instead.</p><button class="mms-cta" data-copy>Copy details</button>`;
        b.querySelector('[data-copy]').onclick = async () => { UI.copy(o.details ? await o.details() : `${T.game} ${T.version}`, UI.WORDS ? UI.WORDS.copied : 'Copied.'); close(); }; // the same words as the online sheet
        return;
      }
      b.innerHTML = `<div class="mms-field"><label for="mms-fb">What happened, or what would you change?</label>
          <textarea class="mms-input" id="mms-fb" maxlength="${LIMITS.feedback}" rows="5" style="min-height:120px;padding:12px;font-weight:400;line-height:1.4;resize:vertical"></textarea>
          <p class="mms-error" data-err></p></div>
        <p class="mms-hint">We also send the game, the version, this screen (${esc(o.screen || 'menu')}) and your screen size and browser. <a href="https://mmstudios.games/privacy/" target="_blank" rel="noopener" style="color:inherit">Privacy</a></p>
        <button class="mms-cta" data-send>Send</button>${o.details ? `<button class="mms-qb mms-qb--ghost" data-copy>${UI.icon ? UI.icon('report') : ''}Copy details</button>` : ''}`;
      const ta = b.querySelector('textarea'), err = b.querySelector('[data-err]'), btn = b.querySelector('[data-send]'), cp = b.querySelector('[data-copy]');
      if (cp) cp.onclick = async () => UI.copy(await o.details(), UI.WORDS ? UI.WORDS.copied : 'Copied.'); // the device's details, for a message elsewhere
      setTimeout(() => ta.focus(), 0);
      btn.onclick = async () => {
        const text = ta.value.trim(); if (text.length < 3) { err.textContent = 'Write a few words first.'; ta.focus(); return; }
        btn.disabled = true; err.textContent = '';
        try { await sendFeedback({ text, screen: o.screen, device: o.device }); close('sent'); UI.toast('Sent. Thank you.'); }
        catch (e) { btn.disabled = false; err.textContent = e.code === 'offline' ? 'No connection. Try again when you are online.' : e.message || 'That did not send. Try again.'; }
      };
    } });
  }
  // a quiet "Send feedback" button for a result screen, after its actions
  function resultLink(col, o) {
    const UI = root.MMStudiosUI; if (!col || !UI || col.querySelector('[data-mms-fb]')) return;
    const b = UI.el(`<button class="mms-qb mms-qb--ghost" data-mms-fb>${UI.icon ? UI.icon('report') : ''}Send feedback</button>`);
    b.onclick = () => openFeedback(Object.assign({ screen: 'result' }, o));
    const acts = col.querySelector('.mms-res__acts'); if (acts) acts.after(b); else col.append(b);
  }

  // ---------- start listening at once: errors while loading, the tutorial runner, settings, share buttons, page life ----------
  if (doc) { watchErrors(); watchGuide(); watchStorage(); watchClicks(); watchPage(); }

  const API = { CONFIG, EVENTS, LIMITS, OPT_OUT, init, track, flush, playStart, playEnd, playQuit, playing: () => (play ? play.mode : null), firstFrame, setting, watchStore, watchGuide,
    report, sendFeedback, openFeedback, resultLink, enabled: () => T.analytics, configured: () => !!CONFIG.posthogKey,
    optOut(off) { store(OPT_OUT, off ? 'off' : null); if (off) { T.analytics = false; queue = []; } },
    // pure parts, for tests
    _: { uuid, uuidv7, noQuery, agent, dnt, errorReport, errorKey } };
  root.MMStudiosTelemetry = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
