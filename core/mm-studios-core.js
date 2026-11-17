// mm-studios-core: the shared platform code for MM Studios games (Scout Sixes, Scout Smash). See core/CORE.md.
// Daily challenges, device and server storage, accounts, social boards, clubs and friends, share text.
// Plain JS, no DOM, no dependencies. Browser global: window.MMStudios. Node: require('./mm-studios-core.js').
// Needs core/games.js loaded first (browser) or next to it (Node).
(function (root) {
  const VERSION = '0.6.0';
  const Games = typeof module !== 'undefined' ? require('./games.js') : root.MMStudiosGames;

  // ---- hashing and randomness (bit-identical to the Smash daily and sim) ----
  function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return h >>> 0; }
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gauss(r) { const u = Math.max(1e-9, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  // ---- UTC days ----
  const dateKey = d => (d || new Date()).toISOString().slice(0, 10);
  const addDays = (key, n) => new Date(Date.parse(key) + n * 864e5).toISOString().slice(0, 10);
  const prevKey = key => addDays(key, -1);
  const dayNo = (launch, key) => Math.round((Date.parse(key) - Date.parse(launch)) / 864e5) + 1;
  const weekStart = key => addDays(key, -((new Date(Date.parse(key)).getUTCDay() + 6) % 7)); // Monday, UTC

  // days in a row with a daily played, ending today or yesterday (a streak survives until a full day is missed). covered: days a
  // streak freeze kept (they join the run but do not add to it)
  function streakFromDays(days, today, carry, covered) {
    const set = new Set(days), cov = new Set(covered || []); let d = set.has(today) ? today : prevKey(today), n = 0;
    while (set.has(d) || cov.has(d)) { if (set.has(d)) n++; d = prevKey(d); }
    // a streak from before the platform (carry: { count, last }) joins on when its last day touches this run
    if (carry && carry.count) { if (n && carry.last === d) n += carry.count; else if (!n && (carry.last === today || carry.last === prevKey(today))) n = carry.count; }
    return n;
  }

  // a game's daily numbers from its saved records: days played, wins (for a game with a winner), the best go by the registry
  // rankKey, the current and longest streak, and the last `days` days for a calendar (oldest first)
  function dailyStats(recs, today, gameId, o) {
    o = o || {}; const g = Games.get(gameId), n = o.days || 30, by = {};
    (recs || []).forEach(r => { if (r && r.key) by[r.key] = r; });
    const keys = Object.keys(by).sort(), wins = g.hasWins ? keys.filter(k => g.dayState(by[k]) === 'won').length : null;
    let longest = 0, run = 0, prev = null; for (const k of keys) { run = prev && addDays(prev, 1) === k ? run + 1 : 1; longest = Math.max(longest, run); prev = k; }
    let best = null; keys.forEach(k => { const r = by[k], v = g.rankKey(r); if (v > 0 && (!best || v > g.rankKey(best))) best = r; });
    const current = streakFromDays(keys, today, o.carry, o.covered);
    const cal = []; for (let i = n - 1; i >= 0; i--) { const k = addDays(today, -i), r = by[k]; cal.push({ key: k, state: r ? g.dayState(r) : 'none', rec: r || null }); }
    return { played: keys.length, wins, rate: g.hasWins && keys.length ? Math.round(100 * wins / keys.length) : null, best, current, longest: Math.max(longest, current), cal };
  }

  // one puzzle per UTC day per game, the same for every player. The game maps h onto its own pools.
  function daily(o) {
    const g = typeof o === 'string' ? Games.get(o) : o.game && Games.GAMES[o.game] ? Object.assign({}, Games.GAMES[o.game], o) : o;
    if (!g || !g.id && !g.game || !g.launch) throw new Error('daily() needs a game id or { game, launch }');
    const id = g.id || g.game, pickSalt = g.pickSalt || id + '-daily-', seedSalt = g.seedSalt || id + '-seed-';
    return {
      game: id, launch: g.launch,
      today: now => dateKey(now ? new Date(now) : undefined),
      dayNo: key => dayNo(g.launch, key),
      pick: key => ({ game: id, key, no: dayNo(g.launch, key), h: hash(pickSalt + key), seed: hash(seedSalt + key) }),
    };
  }

  // ---- storage backends: a (key, value?) function. get when value is undefined, set otherwise, remove when value is null ----
  function browserBackend() {
    return (k, v) => { try { if (v === undefined) return root.localStorage.getItem(k); if (v === null) root.localStorage.removeItem(k); else root.localStorage.setItem(k, v); } catch (e) { return null; } return null; };
  }
  function memoryBackend() { const m = new Map(); const fn = (k, v) => { if (v === undefined) return m.has(k) ? m.get(k) : null; if (v === null) m.delete(k); else m.set(k, String(v)); return null; }; fn.map = m; return fn; }
  const readJSON = (be, k, dflt) => { try { const v = be(k); return v == null ? dflt : JSON.parse(v); } catch (e) { return dflt; } };
  const writeJSON = (be, k, v) => be(k, v == null ? null : JSON.stringify(v));
  const KEY = { freeze: g => 'mms.freeze.' + g, goals: 'mms.goals', xp: 'mms.xp', player: 'mms.player', outbox: 'mms.outbox', daily: g => 'mms.daily.' + g, live: g => 'mms.live.' + g, carry: g => 'mms.carry.' + g, migrated: g => 'mms.migrated.' + g, clubs: 'mms.clubs', challenge: 'mms.challenge', challenges: 'mms.challenges', leagues: 'mms.leagues', rematch: 'mms.rematch', rivals: 'mms.rivals' };

  // ---- one-time import of the keys each game used before the platform (old keys are left in place) ----
  const LEGACY = { smash: { daily: 'sm_daily' }, sixes: { streak: 'ss_streak', streakDay: 'ss_streak_day' } };
  function migrate(be, game, legacy) {
    const L = legacy === undefined ? LEGACY[game] : legacy; if (!L || be(KEY.migrated(game))) return false;
    if (L.daily) { const old = readJSON(be, L.daily, {}) || {}, cur = readJSON(be, KEY.daily(game), {}) || {}; for (const k in old) if (!cur[k]) cur[k] = old[k]; writeJSON(be, KEY.daily(game), cur); }
    if (L.streak) { const count = +(be(L.streak) || 0), last = be(L.streakDay); if (count && last) writeJSON(be, KEY.carry(game), { count, last }); }
    be(KEY.migrated(game), dateKey());
    return true;
  }

  // ---- streak freeze (docs/systems-design.md 2.4): one is earned on each 7th day of a streak (played days only), at most 2 are held.
  // The next time the streak is read, a freeze covers a missed run of days ending yesterday when there are enough (one a day) and a
  // streak to keep; otherwise nothing is spent. Nothing else happens: no warning, no screen. Saved as mms.freeze.<game> ----
  const FREEZE = { every: 7, max: 2 };
  function settleFreeze(be, game, played, today) {
    const F = Object.assign({ have: 0, covered: [], earned: [] }, readJSON(be, KEY.freeze(game), null) || {}), set = new Set(played), cov = new Set(F.covered), got = new Set(F.earned);
    const before = JSON.stringify(F), yest = prevKey(today);
    // earn: walk every run (played days, joined by covered ones); each 7th played day of a run earns one, once, kept up to the max
    const earn = () => { let n = 0, prev = null; for (const k of [...new Set([...set, ...cov])].filter(k => k <= today).sort()) { if (!(prev && addDays(prev, 1) === k)) n = 0; prev = k;
      if (set.has(k) && ++n % FREEZE.every === 0 && !got.has(k)) { got.add(k); F.have = Math.min(FREEZE.max, F.have + 1); } } };
    earn();
    if (!set.has(yest) && !cov.has(yest) && F.have > 0) { // spend: the missed days up to yesterday, if a run is there to keep
      const gap = []; let d = yest; while (!set.has(d) && !cov.has(d) && gap.length <= F.have) { gap.push(d); d = prevKey(d); }
      if (gap.length <= F.have && set.has(d)) { gap.forEach(x => cov.add(x)); F.have -= gap.length; F.used = gap[0]; earn(); }
    }
    F.covered = [...cov].sort().slice(-400); F.earned = [...got].sort().slice(-400);
    if (JSON.stringify(F) !== before) writeJSON(be, KEY.freeze(game), F);
    return F;
  }
  const freezeOf = (be, game) => Object.assign({ have: 0, covered: [], earned: [] }, readJSON(be, KEY.freeze(game), null) || {});

  // ---- LocalStore: the device copy of a game's dailies ----
  // rule 'first-started' (decided 2026-10-21): the first attempt that starts is the ranked one. An attempt left open
  // for abandonMin minutes closes as it stood (its last progress() record, marked abandoned).
  function localStore(o) {
    const game = o.game, be = o.backend || browserBackend(), rule = o.rule || 'first-started', abandonMs = (o.abandonMin || 30) * 6e4, now = o.now || Date.now;
    migrate(be, game, o.legacy);
    const all = () => readJSON(be, KEY.daily(game), {}) || {};
    const live = () => readJSON(be, KEY.live(game), null);
    function put(rec) {
      const a = all(); if (a[rec.key]) return a[rec.key];
      a[rec.key] = rec; writeJSON(be, KEY.daily(game), a); return rec;
    }
    function closeStale() { const L = live(); if (!L || now() - L.at < abandonMs) return; writeJSON(be, KEY.live(game), null); put(Object.assign({}, L.rec || {}, { key: L.key, abandoned: true })); }
    const S = {
      game, rule, backend: be,
      record(key) { closeStale(); return all()[key] || null; },
      state(key) { closeStale(); const L = live(); return all()[key] ? 'done' : L && L.key === key ? 'live' : 'open'; },
      live() { closeStale(); return live(); },
      start(key, extra) {
        const ranked = rule === 'first-started' ? S.state(key) === 'open' : !S.record(key);
        if (ranked && rule === 'first-started') writeJSON(be, KEY.live(game), Object.assign({ key, at: now(), rec: null }, extra || {}));
        return Promise.resolve({ ranked });
      },
      progress(rec) { const L = live(); if (L && L.key === rec.key) { L.rec = rec; writeJSON(be, KEY.live(game), L); } },
      // the player left a ranked go (quit, reload, closed the page): it ends now and counts as it stood
      leave(key) { const L = live(); if (!L || L.key !== key) return S.record(key); writeJSON(be, KEY.live(game), null); return put(Object.assign({}, L.rec || {}, { key, abandoned: true })); },
      save(rec) { closeStale(); const L = live(); if (L && L.key === rec.key) writeJSON(be, KEY.live(game), null); return Promise.resolve(put(rec)); },
      adopt(rec) { const L = live(); if (L && L.key === rec.key) writeJSON(be, KEY.live(game), null); return put(rec); }, // a record the server already holds
      streak(today) { closeStale(); const days = Object.keys(all()); return streakFromDays(days, today, readJSON(be, KEY.carry(game), null), settleFreeze(be, game, days, today).covered); },
      freeze(today) { closeStale(); return settleFreeze(be, game, Object.keys(all()), today || dateKey()); }, // { have, covered, used }
      history(n) { closeStale(); return Object.values(all()).sort((a, b) => (a.key < b.key ? 1 : -1)).slice(0, n || 10); },
      stats(today, o) { closeStale(); return dailyStats(Object.values(all()), today, game, Object.assign({ carry: readJSON(be, KEY.carry(game), null), covered: settleFreeze(be, game, Object.keys(all()), today).covered }, o || {})); },
    };
    return S;
  }
  // days in a row with any MM Studios daily played on this device (a day a game's freeze kept counts as kept)
  function studioStreak(be, today) {
    const days = [], cov = []; Games.list().forEach(g => { migrate(be, g.id); days.push(...Object.keys(readJSON(be, KEY.daily(g.id), {}) || {})); cov.push(...freezeOf(be, g.id).covered); });
    return streakFromDays(days, today, null, cov);
  }

  // ---- daily goals (docs/systems-design.md 2.4): one small goal from each game a day, the same for every player, new at 00:00 UTC.
  // The games report what happened (note); a goal done gives 30 experience points (the player level, systems-design 2.2), once.
  // Nothing here reaches a sim or the daily store. Saved as mms.goals (today only) and mms.xp (the points) ----
  const GOAL_XP = 30;
  const goalsFor = day => Games.list().filter(g => g.goals && g.goals.length).map(g => Object.assign({ game: g.id, gameName: g.name }, g.goals[hash('goals-' + day + '-' + g.id) % g.goals.length]));
  function goalState(be, day) { const s = readJSON(be, KEY.goals, null); return s && s.day === day ? s : { day, n: {}, done: {} }; }
  const xp = {
    total: be => (readJSON(be, KEY.xp, null) || { total: 0 }).total,
    add(be, pts, src) { const X = readJSON(be, KEY.xp, null) || { total: 0, log: [] }; X.total += pts; X.log = (X.log || []).concat([{ at: new Date().toISOString(), pts, src }]).slice(-50); writeJSON(be, KEY.xp, X); return X.total; },
  };
  const goals = {
    XP: GOAL_XP,
    // today's three goals with where each stands: [{ id, game, gameName, text, kind, need, n, done }]
    today(be, day) { day = day || dateKey(); const st = goalState(be, day); return goalsFor(day).map(g => Object.assign({}, g, { n: Math.min(g.need, st.n[g.id] || 0), done: !!st.done[g.id] })); },
    // the game reports: note(be, 'sixes', 'six', 1). Returns the goals this finished: [{ id, text, game, pts }]
    note(be, game, kind, v, day) {
      day = day || dateKey(); const st = goalState(be, day), out = []; v = v == null ? 1 : +v; if (!(v > 0)) return out;
      for (const g of goalsFor(day)) {
        if (g.game !== game || g.kind !== kind || st.done[g.id]) continue;
        st.n[g.id] = g.max ? Math.max(st.n[g.id] || 0, v) : (st.n[g.id] || 0) + v;
        if (st.n[g.id] >= g.need) { st.done[g.id] = new Date().toISOString(); xp.add(be, GOAL_XP, 'goal:' + g.id); out.push({ id: g.id, text: g.text, game: g.game, pts: GOAL_XP }); }
      }
      writeJSON(be, KEY.goals, st); return out;
    },
    // as awards for a result card (UI.earned): a "Goal" row each
    asAwards: done => (done || []).map(d => ({ chip: 'Goal', name: d.text, text: `${d.pts} experience points` })),
  };

  // ---- the Daily archive (docs/systems-design.md 2.4): every past day of a game, played as practice, never ranked ----
  const archive = {
    // the past days, newest first: [{ key, no }] from yesterday back to the launch, at most n
    days(game, today, n) { const g = Games.get(game), out = []; let k = prevKey(today || dateKey()); while (k >= g.launch && out.length < (n || 30)) { out.push({ key: k, no: dayNo(g.launch, k) }); k = prevKey(k); } return out; },
    // a past day a game may play as practice: a real day from the launch to yesterday, else null
    valid(game, day, today) { const g = Games.get(game); return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= g.launch && day < (today || dateKey()) ? day : null; },
    // ?day=YYYY-MM-DD on the game's address (an archive link): the day, if it is a past day of this game
    fromLink(game, loc) { try { return archive.valid(game, new URLSearchParams((loc || root.location || {}).search || '').get('day')); } catch (e) { return null; } },
    // the past day to play: the one asked for (the archive or a link), else a challenge taken for an earlier day (SOCIAL.md)
    past(game, conn, day) { const a = archive.valid(game, day); if (a) return a; const ch = conn && conn.social && conn.social.activeChallenge(game); return ch && archive.valid(game, ch.day) ? ch.day : null; },
  };
  // where a game lives for a link from another page: a path on the MM Studios site (and locally), else its own address
  const onSite = () => { const h = (root.location && root.location.hostname) || ''; return !h || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(h) || /(^|\.)mmstudios\.games$/.test(h); };
  const gameHref = g => (onSite() ? g.path : g.liveUrl);
  // today's dailies not yet played on this device (the hub and every daily result card: one place for the day)
  const openToday = (be, today) => Games.list().filter(g => { migrate(be, g.id); const a = readJSON(be, KEY.daily(g.id), {}) || {}; return !a[today || dateKey()]; });

  // ---- connection to the MM Studios API: requests, the player identity, social calls ----
  // base: false (or { local: true }) = no API at all, for a static build: every rule runs on the device.
  // A static host that answers the API path with a non-JSON 404 or 405 counts as "no API" too (conn.noApi).
  function connect(o) {
    o = o || {};
    const local = o.base === false || !!o.local;
    const base = local ? '' : (o.base || '/api/v1').replace(/\/$/, ''), be = o.backend || browserBackend(), timeoutMs = o.timeoutMs || 8000;
    const doFetch = o.fetch || (typeof fetch !== 'undefined' ? fetch.bind(root) : null);
    const conn = { base, backend: be, local, noApi: local };
    const noApi = () => { conn.noApi = true; return Object.assign(new Error('no API in this build'), { status: 0, code: 'no_api' }); };
    conn.request = async function (method, path, body, opt) {
      if (conn.local || conn.noApi) throw noApi(); // no API in this page: one probe, then no more requests
      if (!doFetch || (root.MMStudiosInfra && root.MMStudiosInfra.noApi)) throw Object.assign(new Error('offline'), { status: 0, code: 'offline' }); // the API was down a moment ago (core/mm-studios-infra.js): act as offline, so results wait in the outbox
      const p = readJSON(be, KEY.player, null), headers = { 'content-type': 'application/json' };
      if (p && p.token && !(opt && opt.anon)) headers.authorization = 'Bearer ' + p.token;
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, timer = ctl && setTimeout(() => ctl.abort(), timeoutMs);
      let res; try { res = await doFetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl && ctl.signal }); }
      catch (e) { throw Object.assign(new Error('offline'), { status: 0, code: 'offline' }); } finally { if (timer) clearTimeout(timer); }
      let data = null; try { data = await res.json(); } catch (e) { /* empty body */ }
      if (!res.ok && !data && [404, 405, 501].includes(res.status)) throw noApi(); // a static host has no API
      if (!res.ok) throw Object.assign(new Error((data && data.message) || 'request failed'), { status: res.status, code: data && data.error });
      conn.noApi = false;
      return data;
    };
    conn.identity = identity(conn);
    conn.social = social(conn);
    return conn;
  }

  // ---- identity: an anonymous player per device, a handle, a recovery code. No email, no personal data beyond the handle ----
  function identity(conn) {
    const be = conn.backend; let pending = null;
    const save = p => { writeJSON(be, KEY.player, p); return p; };
    const I = {
      player: () => readJSON(be, KEY.player, null),
      name: p => (p = p || I.player()) ? p.handle || 'Guest ' + String(p.friendCode || '').slice(0, 4) : 'Guest',
      // a player id for this device; null when the API is out of reach (the games still work)
      ensure() {
        if (I.player()) return Promise.resolve(I.player());
        if (!pending) pending = conn.request('POST', '/players', {}, { anon: true }).then(save).catch(() => null).finally(() => { pending = null; });
        return pending;
      },
      async refresh() { // re-reads the player; a token the server no longer knows starts a new player
        if (!I.player()) return I.ensure();
        try { const me = await conn.request('GET', '/players/me'); return save(Object.assign(I.player(), me)); }
        catch (e) { if (e.status === 401) { be(KEY.player, null); return I.ensure(); } return I.player(); }
      },
      async setHandle(handle) { await I.ensure(); const me = await conn.request('PATCH', '/players/me', { handle }); return save(Object.assign(I.player(), me)); },
      async recoveryCode() { await I.ensure(); return (await conn.request('POST', '/players/me/recovery', {})).code; },
      async recover(code) { const p = await conn.request('POST', '/recover', { code }, { anon: true }); return save(p); },
      async remove() { if (I.player()) await conn.request('DELETE', '/players/me'); be(KEY.player, null); },
      forget() { be(KEY.player, null); },
    };
    return I;
  }

  // ---- ServerStore: the LocalStore calls, with the server as the judge of the ranked attempt ----
  // Offline, the game keeps working on the device; finished results wait in an outbox and go up later.
  function serverStore(o) {
    const conn = o.conn, game = o.game, be = conn.backend, local = localStore(Object.assign({}, o, { backend: be })), results = {}, rounds = {};
    // the cross-game rewards (core/mm-studios-rewards.js, REWARDS.md), when the page loads them: one store for the page, synced once
    if (root.MMStudiosRewards && root.MMStudiosRewards.get && !root.MMStudiosRewards.shared()) Promise.resolve().then(() => root.MMStudiosRewards.get({ conn }).sync()).catch(() => {});
    let attempt = null, sending = null, queued = null;
    const outbox = () => readJSON(be, KEY.outbox, []) || [];
    async function flush() {
      const box = outbox(); if (!box.length) return;
      const keep = [];
      for (const item of box) {
        try { results[item.game + item.body.key] = await conn.request('POST', `/daily/${item.game}/submit`, item.body); }
        catch (e) { if (e.status === 0 || e.status >= 500) keep.push(item); }
      }
      writeJSON(be, KEY.outbox, keep);
    }
    const S = {
      game, local, conn,
      record: local.record, state: local.state, streak: local.streak, freeze: local.freeze, history: local.history, stats: local.stats,
      // today's daily as the server sees it; brings down a result played on another device
      async sync(key) {
        await conn.identity.ensure(); flush().catch(() => {});
        try { const d = await conn.request('GET', `/daily/${game}?key=${key}`); if (d.attempt && d.attempt.record && d.attempt.status !== 'started' && !local.record(key)) local.adopt(d.attempt.record); return d; }
        catch (e) { return null; }
      },
      async start(key) {
        await conn.identity.ensure();
        try {
          const r = await conn.request('POST', `/daily/${game}/start`, { key });
          if (r.ranked) { attempt = { key, id: r.attemptId }; await local.start(key, { attemptId: r.attemptId }); return { ranked: true, online: true, attemptId: r.attemptId }; }
          if (r.attempt && r.attempt.record && r.attempt.status !== 'started') local.adopt(r.attempt.record);
          attempt = null; return { ranked: false, online: true, reason: r.reason };
        } catch (e) {
          const r = await local.start(key); attempt = r.ranked ? { key, id: null } : null; return Object.assign(r, { online: false });
        }
      },
      progress(rec) {
        local.progress(rec);
        if (!attempt || !attempt.id || attempt.key !== rec.key) return;
        queued = rec; if (sending) return;
        const send = () => { const body = { attemptId: attempt.id, record: queued }; queued = null;
          sending = conn.request('POST', `/daily/${game}/progress`, body).catch(() => {}).then(() => { sending = null; if (queued && attempt) send(); }); };
        send();
      },
      // is a ranked go for this day running in this page? (a reload or a new page cannot resume one)
      running: key => !!attempt && attempt.key === key,
      // the player left the ranked go: it ends now, as it stood, on the device and on the server
      leave(key) {
        const L = local.live(), id = (attempt && attempt.key === key && attempt.id) || (L && L.key === key && L.attemptId) || null;
        const wasLive = local.state(key) === 'live', rec = local.leave(key); if (attempt && attempt.key === key) attempt = null;
        if (wasLive && !conn.local) results[game + key] = conn.request('POST', `/daily/${game}/leave`, { key, attemptId: id }).catch(() => null);
        return rec;
      },
      // the record goes up with the input log for the replay check (offline, both wait in the outbox); practice results stay on the device
      async save(rec, extra) {
        const ranked = attempt && attempt.key === rec.key;
        const RW = root.MMStudiosRewards; // the cross-game rewards (core/mm-studios-rewards.js), when the page loads it
        if (!ranked) { const saved = await local.save(rec); if (RW && RW.report) RW.report('practice', { game }); return saved; }
        const body = { key: rec.key, attemptId: attempt.id, record: rec, inputs: extra && extra.inputs, clientVersion: extra && extra.clientVersion }; attempt = null;
        // the server's answer is in results before the first await: a game that draws its result in the same tick as save (Swing)
        // reads it through result(key). The record is on the device first, then it goes up (as before)
        const stored = Promise.resolve(local.save(rec)); // on the device in this tick, as before
        results[game + rec.key] = stored.then(() => conn.local ? null : conn.request('POST', `/daily/${game}/submit`, body).catch(e => { if (e.code !== 'no_api' && (e.status === 0 || e.status >= 500)) writeJSON(be, KEY.outbox, outbox().concat([{ game, body }])); return null; }), () => null);
        // experience points for the Daily: the server works them out from its own record; with no API the device does
        if (RW && RW.report) results[game + rec.key].then(res => { if (res && res.status && RW.sync) RW.sync(); else if (!res) RW.report('daily', { game, key: rec.key, helper: rec.helper, percentile: null }); }).catch(() => {});
        return stored;
      },
      // the server's answer for a submitted day: { status, rank, total, percentile, division } or null offline
      result(key) { return Promise.resolve(results[game + key] || null); },
      // a practice round of a daily: never touches the device record. When the player took a challenge for this game and day
      // (SOCIAL.md), it goes to the server with its input log as the reply, for the replay check; challengeResult(key) is the answer
      reply(rec, extra) {
        const inputs = extra && extra.inputs;
        if (Array.isArray(inputs) && inputs.length) rounds[rec.key] = { rec, inputs }; // any round can be a challenge (lastRound, SOCIAL.md)
        if (conn.local || !conn.social) return Promise.resolve(null);
        // a rematch the player asked for on this day: the round becomes a challenge sent to that rival
        const rm = conn.social.rematchFor(game, rec.key);
        if (rm) { results['rm' + game + rec.key] = conn.social.createChallenge(game, null, { round: { record: rec, inputs }, to: rm.to, kind: 'rematch', parent: rm.parent })
          .then(r => { conn.social.dropRematch(); return Object.assign(r, { toName: rm.toName }); }).catch(() => null); return results['rm' + game + rec.key]; }
        const ch = conn.social.activeChallenge(game, rec.key);
        if (!ch) return Promise.resolve(null);
        results['ch' + game + rec.key] = conn.social.replyChallenge(ch.code, rec, inputs).catch(() => null);
        return results['ch' + game + rec.key];
      },
      challengeResult(key) { return Promise.resolve(results['ch' + game + key] || null); },
      rematchResult(key) { return Promise.resolve(results['rm' + game + key] || null); },
      // the last practice round of a day in this page, with its input log: a challenge can be made from it
      lastRound: key => rounds[key] || null,
      flush,
    };
    return S;
  }

  // ---- open clubs: a daily board for each community on a short list that Nelson approves (CLUBS.md). No free text, so no
  // moderation queue. A player is in up to MAX of them; only verified results count on a club board ----
  // sport: the game whose picker lists the club first ('cricket' Sixes, 'tennis' Smash, 'games' both)
  const CLUB_LIST = [
    // the subreddits in launch/CHECKLIST.md
    { slug: 'r-cricket', name: 'r/Cricket', sport: 'cricket' }, { slug: 'r-cricketgames', name: 'r/CricketGames', sport: 'cricket' },
    { slug: 'r-tennis', name: 'r/tennis', sport: 'tennis' }, { slug: 'r-10s', name: 'r/10s', sport: 'tennis' },
    { slug: 'r-webgames', name: 'r/WebGames', sport: 'games' }, { slug: 'r-playmygame', name: 'r/playmygame', sport: 'games' },
    { slug: 'r-indiegaming', name: 'r/IndieGaming', sport: 'games' }, { slug: 'r-indiedev', name: 'r/IndieDev', sport: 'games' },
    // more cricket communities, approved by Nelson 2026-10-26 and checked on search sites (Reddit is blocked from the build
    // machine): r/ipl about 760k members, r/IndiaCricket about 1.4M ("IndianCricket" could not be found), r/EnglandCricket about 31k.
    // r/WTA was proposed but could not be confirmed, so it is not on the list
    { slug: 'r-ipl', name: 'r/ipl', sport: 'cricket' }, { slug: 'r-indiacricket', name: 'r/IndiaCricket', sport: 'cricket' },
    { slug: 'r-englandcricket', name: 'r/EnglandCricket', sport: 'cricket' },
  ];
  const ordinal = n => { const t = n % 100, u = n % 10; return n + (t > 10 && t < 14 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th'); };
  const clubs = {
    LIST: CLUB_LIST, MAX: 3, SLUG: /^r-[a-z0-9_]{3,21}$/,
    get: slug => CLUB_LIST.find(c => c.slug === String(slug || '').toLowerCase()) || null,
    // the picker list: a search on the name, the game's sport first, then the rest in list order
    find(text, sport) {
      const s = String(text || '').toLowerCase().replace(/^\/?r\//, '').replace(/[^a-z0-9_]/g, '');
      const hits = CLUB_LIST.filter(c => !s || c.slug.slice(2).includes(s));
      return sport ? hits.filter(c => c.sport === sport).concat(hits.filter(c => c.sport !== sport)) : hits;
    },
    ordinal,
    // the best club standing in a server answer ({ clubs: [{ slug, rank, total }] }): the best rank, then the bigger club.
    // A club board of one player is no news, so it needs at least 2 players
    best(res) { const cs = ((res && res.clubs) || []).filter(c => c.total > 1 && clubs.get(c.slug)); cs.sort((a, b) => a.rank - b.rank || b.total - a.total); return cs[0] || null; },
    line: c => (c && clubs.get(c.slug) ? `${ordinal(c.rank)} in ${clubs.get(c.slug).name} today` : ''),
  };

  // ---- challenges (SOCIAL.md): "beat my score" links. The key moment of a result, and the head-to-head in words ----
  const nWord = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
  const challenge = {
    // one short line about the best part of a go, for the share card: the sport's own words, no hype
    moment(gameId, r) {
      if (!r) return '';
      if (gameId === 'sixes') {
        const log = (r.log || []).map(b => (/^W/.test(String(b)) ? 'W' : +b || 0)), sixes = log.filter(b => b === 6).length, fours = log.filter(b => b === 4).length, last = log[log.length - 1];
        if (sixes >= 2) return `${nWord(sixes, 'six', 'sixes')}${last === 6 ? ', one off the last ball' : ''}`;
        if (last === 6 || last === 4) return `A ${last === 6 ? 'six' : 'four'} off the last ball`;
        if (sixes) return `A six off ball ${log.indexOf(6) + 1}`;
        if (fours >= 2) return nWord(fours, 'four');
        if (fours) return `A four off ball ${log.indexOf(4) + 1}`;
        if (!(r.wkts | 0) && log.length) return `Not out after ${nWord(log.length, 'ball')}`;
        return log.length ? `${nWord(r.runs | 0, 'run')} off ${nWord(log.length, 'ball')}` : '';
      }
      if (gameId === 'smash') {
        const log = r.log || []; let a = 0, b = 0, worst = 0, at = null, run = 0, best = 0;
        for (const x of log) { if (x === 0) { a++; run++; best = Math.max(best, run); } else { b++; run = 0; } if (b - a > worst) { worst = b - a; at = [a, b]; } }
        const st = r.stats || {};
        if (r.won && worst >= 2) return `Came back from ${at[0]}-${at[1]} down`;
        if (r.won && b === 0 && a) return 'Won without dropping a point';
        if (best >= 4) return `${best} points in a row`;
        if ((st.aces | 0) >= 2) return nWord(st.aces, 'ace');
        if ((st.winners | 0) >= 1) return nWord(st.winners, 'winner');
        return log.length ? `${a} of ${nWord(log.length, 'point')} won` : '';
      }
      if (gameId === 'swing') {
        const st = r.strokes || [], pars = r.pars || [], d = st.map((s, i) => s - (pars[i] || s)), best = d.length ? Math.min(...d) : 0, at = d.indexOf(best);
        if (st.some(s => s === 1)) return `A hole in one on hole ${st.indexOf(1) + 1}`;
        if (best <= -2) return `An eagle on hole ${at + 1}`;
        if (d.filter(x => x === -1).length >= 2) return nWord(d.filter(x => x === -1).length, 'birdie');
        if (best === -1) return `A birdie on hole ${at + 1}`;
        if (st.length && d.every(x => x <= 0)) return `No dropped shots in ${nWord(st.length, 'hole')}`;
        return st.length ? `${nWord(r.puttsTotal | 0, 'putt')} in ${nWord(st.length, 'hole')}` : '';
      }
      return '';
    },
    // the gap between two results of one game, in the sport's words ('by 3 runs', 'on wickets', 'on the margin', 'on errors')
    margin(gameId, a, b) {
      if (!a || !b) return '';
      if (gameId === 'sixes') { const d = Math.abs((a.runs | 0) - (b.runs | 0)); return d ? `by ${nWord(d, 'run')}` : (a.wkts | 0) !== (b.wkts | 0) ? 'on wickets' : ''; }
      if (gameId === 'smash') { if (!!a.won !== !!b.won) return ''; const m = r => (r.score ? r.score[0] - r.score[1] : 0); return m(a) !== m(b) ? 'on the margin' : (a.stats && b.stats && (a.stats.errors | 0) !== (b.stats.errors | 0)) ? 'on errors' : ''; }
      if (gameId === 'swing') { const d = Math.abs((a.total | 0) - (b.total | 0)); return d ? `by ${nWord(d, 'stroke')}` : (a.puttsTotal | 0) !== (b.puttsTotal | 0) ? 'on putts' : ''; }
      return '';
    },
    // the head-to-head line from the reader's side. outcome: 'win' | 'loss' | 'tie' | 'review' (a reply the replay check flagged)
    line(v) {
      if (!v) return '';
      const by = v.margin ? ' ' + v.margin : '';
      return v.outcome === 'win' ? `You beat ${v.from}${by}` : v.outcome === 'loss' ? `${v.from} wins this one${by}` : v.outcome === 'tie' ? `Level with ${v.from}` : 'Your reply is under review';
    },
  };

  // ---- social: boards, the week, clubs, friends, links ----
  function social(conn) {
    const q = o => Object.entries(o).filter(([, v]) => v != null && v !== '').map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
    const be = conn.backend, keep = r => { if (r && r.mine) writeJSON(be, KEY.clubs, r.mine.filter(s => clubs.get(s))); return r; };
    // the challenges taken on this device (activeChallenge). Until 2026-11-17 the device kept one challenge for all games
    // (mms.challenge); a player who has one keeps it: it is read once and moved into the list
    const MAX_TAKEN = 12, takenChallenges = () => {
      let l = readJSON(be, KEY.challenges, null); if (!Array.isArray(l)) l = [];
      const old = readJSON(be, KEY.challenge, null);
      if (old && old.code && old.game) { if (!l.some(c => c.game === old.game && c.day === old.day)) l = [old].concat(l).slice(-MAX_TAKEN); writeJSON(be, KEY.challenges, l); be(KEY.challenge, null); }
      return l.filter(c => c && c.code && c.game);
    };
    const X = {
      // open clubs: the list with member counts ({ clubs, mine, max }). The player's slugs are kept on the device too (myClubs)
      openClubs: () => conn.request('GET', '/open-clubs').then(keep),
      myClubs: () => (readJSON(be, KEY.clubs, []) || []).filter(s => clubs.get(s)),
      joinOpen: async (slug, via) => { await conn.identity.ensure(); return keep(await conn.request('POST', `/open-clubs/${encodeURIComponent(String(slug).toLowerCase())}`, { via: via || 'picker' })); },
      leaveOpen: slug => conn.request('DELETE', `/open-clubs/${encodeURIComponent(String(slug).toLowerCase())}`).then(keep),
      // today in each of the player's open clubs: { clubs: [{ slug, name, members, total, division, me, rows (the top 3) }] }
      clubBoards: game => conn.request('GET', `/boards/${game}/clubs`),
      // ---- challenges (SOCIAL.md): one per result; the link is /c/<code>. The challenge the player took is kept on the device ----
      // more: { round: { record, inputs } } a practice or archive round; { reply: code } send back your reply; { to, kind, parent } to a rival
      createChallenge: (game, day, more) => conn.request('POST', '/challenges', Object.assign({ game, day: day || undefined }, more || {})),
      invite: (code, body) => conn.request('POST', `/challenges/${encodeURIComponent(code)}/invite`, body),
      // ---- rivals (SOCIAL.md): { rivals: [{ name, code, won, lost, tied, line }], invites: [challenges sent to you, not answered] } ----
      rivals: () => conn.request('GET', '/rivals').then(r => { writeJSON(be, KEY.rivals, { rivals: r.rivals.length, waiting: r.invites.filter(i => i.status === 'waiting').length }); return r; }),
      rivalsSeen: () => readJSON(be, KEY.rivals, null), // the counts from the last look, for the You row
      rivalsToday: (game, day) => conn.request('GET', `/rivals/today/${game}?` + q({ day })),
      // a rematch: the next practice round of that day (Play again) becomes a challenge sent to that rival
      startRematch: v => { X.keepChallenge(v); writeJSON(be, KEY.rematch, { game: v.game, day: v.day, parent: v.code, to: v.from.code, toName: v.from.name }); },
      rematchFor: (game, day) => { const r = readJSON(be, KEY.rematch, null); return r && r.game === game && r.day === day ? r : null; },
      dropRematch: () => be(KEY.rematch, null),
      challenge: code => conn.request('GET', `/challenges/${encodeURIComponent(code)}`),
      takeChallenge: async code => { await conn.identity.ensure(); const v = await conn.request('POST', `/challenges/${encodeURIComponent(code)}/take`, {}); X.keepChallenge(v); return v; },
      replyChallenge: (code, record, inputs) => conn.request('POST', `/challenges/${encodeURIComponent(code)}/reply`, { record, inputs }),
      // the challenges this player took: one for each game and day, the newest last, so a challenge in one game never removes the
      // head-to-head of another game's. A taken challenge stays until the player drops it or takes another for the same game and day
      keepChallenge: v => { if (v && v.code && !v.from.me) writeJSON(be, KEY.challenges, takenChallenges().filter(c => !(c.game === v.game && c.day === v.day))
        .concat([{ code: v.code, game: v.game, day: v.day, no: v.no, from: v.from.name, target: v.target.summary, headline: v.target.headline, round: v.play === 'round' || undefined }]) /* round: a Challenge round (social-rematch) */.slice(-MAX_TAKEN)); return v; },
      // the challenge this player took for a game and day (no day: the newest for the game; no game: the newest of all), while its
      // day can still be played (its own day, or a practice round after it)
      activeChallenge: (game, day) => { const l = takenChallenges(); for (let i = l.length - 1; i >= 0; i--) if ((!game || l[i].game === game) && (!day || l[i].day === day)) return l[i]; return null; },
      // drops the challenge for a game and day (no day: every one for the game; no game: all of them)
      dropChallenge: (game, day) => writeJSON(be, KEY.challenges, takenChallenges().filter(c => !((!game || c.game === game) && (!day || c.day === day)))),
      // ---- friend leagues (SOCIAL.md): a small private week board, made from a link ----
      leagues: () => conn.request('GET', '/leagues').then(r => { writeJSON(be, KEY.leagues, (r.leagues || []).map(l => ({ code: l.code, name: l.name }))); return r; }),
      myLeagues: () => readJSON(be, KEY.leagues, []) || [],
      createLeague: async name => { await conn.identity.ensure(); const r = await conn.request('POST', '/leagues', { name }); await X.leagues().catch(() => {}); return r; },
      league: code => conn.request('GET', `/leagues/${encodeURIComponent(code.toUpperCase())}`),
      joinLeague: async code => { await conn.identity.ensure(); const r = await conn.request('POST', `/leagues/${encodeURIComponent(code.toUpperCase())}/join`, {}); await X.leagues().catch(() => {}); return r; },
      leaveLeague: async code => { const r = await conn.request('DELETE', `/leagues/${encodeURIComponent(code.toUpperCase())}/members/me`); await X.leagues().catch(() => {}); return r; },
      leagueWeek: (code, o) => conn.request('GET', `/leagues/${encodeURIComponent(code.toUpperCase())}/week?` + q(o || {})),
      // scope: 'today' | 'friends' | 'club' (with a group club code) | 'open' (with an open club slug: the top ten, verified only).
      // division: Smash 'pro' | 'assisted' (default: your own)
      board: (game, o) => conn.request('GET', `/boards/${game}?` + q(Object.assign({ scope: 'today' }, o || {}))),
      week: o => conn.request('GET', '/week?' + q(o || {})),
      month: o => conn.request('GET', '/month?' + q(o || {})),  // { game, scope, club, league, month: 'YYYY-MM' }: the best 3 weeks  // { game: 'smash' | 'sixes' | 'all', scope, club, week }
      me: () => conn.request('GET', '/me'),
      // ---- friends and rivals where players look (SOCIAL.md "Friends and rivals", 2026-11-17): the title, the hub and the tab badge ----
      // the replies to my challenges since this device last looked: { now, since, items: [{ name, rival, game, day, outcome, line, detail }] }
      activity: since => conn.request('GET', '/rivals/activity?' + q({ since: since === undefined ? X.seenAt() : since })),
      seenAt: () => be('mms.rivals.seen') || undefined, // the last look (the server's time), kept on the device
      markSeen: at => be('mms.rivals.seen', at || new Date().toISOString()),
      // one friend or rival: the record in each game and the last 10 games between you
      rival: code => conn.request('GET', `/rivals/${encodeURIComponent(code)}`),
      // Challenge, from the list: today's ranked go goes to that friend or rival and waits in their list. With no go yet, the device keeps
      // the wish and the result sends the go when the server has it (sendLater, sendLaterFor)
      sendGo: (game, day, to) => conn.request('POST', '/challenges', { game, day: day || undefined, to, kind: 'challenge' }),
      sendLater: (game, day, to, toName) => writeJSON(be, 'mms.sendto', { game, day, to, toName }),
      sendLaterFor: (game, day) => { const s = readJSON(be, 'mms.sendto', null); return s && s.game === game && (!day || s.day === day) ? s : null; },
      dropSendLater: () => be('mms.sendto', null),
      // a rematch the player asked for and has not played yet, for a game (any day)
      rematchOpen: game => { const r = readJSON(be, KEY.rematch, null); return r && (!game || r.game === game) ? r : null; },
      clubs: () => conn.request('GET', '/clubs'),
      createClub: name => conn.request('POST', '/clubs', { name }),
      joinClub: code => conn.request('POST', `/clubs/${encodeURIComponent(code.toUpperCase())}/join`, {}),
      leaveClub: code => conn.request('DELETE', `/clubs/${encodeURIComponent(code.toUpperCase())}/members/me`),
      friends: () => conn.request('GET', '/friends'),
      addFriend: code => conn.request('POST', '/friends', { code }),
      removeFriend: code => conn.request('DELETE', `/friends/${encodeURIComponent(code)}`),
      // a link that makes the reader your friend (and optionally joins your club) when they open it
      link(url, o) { const p = conn.identity.player(), u = new URL(url, 'https://x.invalid'); if (p && p.friendCode) u.searchParams.set('f', p.friendCode); if (o && o.club) u.searchParams.set('club', o.club); if (o && o.league) u.searchParams.set('league', o.league); return u.host === 'x.invalid' ? u.pathname + u.search : u.toString(); },
      // reads ?f=, ?challenge= and ?league= from the page address, acts on them once, then removes them from the address bar.
      // ?club= (a community or group club link) does nothing since 2026-11-03 (Nelson: the clubs are off the menus; rivals replace them).
      // It is still removed from the address bar; the club calls above and the API stay, unused, for later (CLUBS.md)
      async acceptLinks(loc, hist) {
        loc = loc || root.location; if (!loc) return {}; const u = new URL(loc.href), f = u.searchParams.get('f'), club = u.searchParams.get('club'), done = {};
        const ch = u.searchParams.get('challenge'), lg = u.searchParams.get('league'), clean = () => { u.searchParams.delete('f'); u.searchParams.delete('club'); u.searchParams.delete('challenge'); u.searchParams.delete('league'); hist = hist || root.history; if (hist && hist.replaceState) hist.replaceState(null, '', u.pathname + u.search + u.hash); };
        if (!f && !ch && !lg) { if (club) clean(); return done; }
        await conn.identity.ensure();
        // a friend link makes a friend (and so a rival). The friend code in a challenge link does not: the reply makes the rival (2026-11-17)
        if (f && !ch && conn.identity.player() && f !== conn.identity.player().friendCode) { try { done.friend = await X.addFriend(f); } catch (e) { done.friendError = e.message; } }
        // ?challenge=ABC2345 (a "beat my score" link, SOCIAL.md): take it, so this player's go on that day is the reply
        if (ch && /^[A-Za-z0-9]{7}$/.test(ch)) { try { done.challenge = await X.takeChallenge(ch); } catch (e) { done.challengeError = e.message; } }
        // ?league=ABCD2345 (a friend league): join it
        if (lg && /^[A-Za-z0-9]{8}$/.test(lg)) { try { done.league = await X.joinLeague(lg); } catch (e) { done.leagueError = e.message; } }
        clean();
        return done;
      },
    };
    return X;
  }

  // ---- access settings, shared by every game and the hub: reduce motion, larger text, high contrast ----
  // Each follows the device (prefers-reduced-motion, a browser text size of 19 px or more, prefers-contrast) until the player
  // picks On or Off. The page sets data-mms-motion, data-mms-text and data-mms-contrast on <html>; mm-studios.css keys on them.
  // Presentation only: nothing here reaches a sim, so the daily is the same for every player. (From the Smash a11y work.)
  const ACCESS = { motion: ['reduce', 'full'], text: ['large', 'normal'], contrast: ['high', 'normal'] };
  const ACCESS_LEGACY = { motion: 'sm_motion', text: 'sm_text', contrast: 'sm_contrast' };
  const access = {
    keys: { motion: 'mms.access.motion', text: 'mms.access.text', contrast: 'mms.access.contrast' }, TEXT_SCALE: 1.25,
    device(win) {
      win = win || root; const mq = q => { try { return !!(win.matchMedia && win.matchMedia(q).matches); } catch (e) { return false; } };
      let fs = 16; try { fs = parseFloat(win.getComputedStyle(win.document.documentElement).fontSize) || 16; } catch (e) { /* no DOM */ }
      return { motion: mq('(prefers-reduced-motion: reduce)'), text: fs >= 19, contrast: mq('(prefers-contrast: more)') || mq('(forced-colors: active)') };
    },
    // the settings: the player's choice where there is one (the old Smash keys count once), else the device
    read(be, dev) {
      be = be || browserBackend(); const out = { chosen: {} };
      for (const k of Object.keys(ACCESS)) {
        let v = be(access.keys[k]); if (v == null && be(ACCESS_LEGACY[k]) != null) { v = be(ACCESS_LEGACY[k]); if (ACCESS[k].includes(v)) be(access.keys[k], v); }
        out.chosen[k] = ACCESS[k].includes(v); out[k] = out.chosen[k] ? v === ACCESS[k][0] : !!(dev && dev[k]);
      }
      return { reduceMotion: out.motion, largeText: out.text, highContrast: out.contrast, chosen: out.chosen, textScale: out.text ? access.TEXT_SCALE : 1 };
    },
    // set(be, 'motion', true | false | null): null goes back to following the device
    set(be, k, on) { be = be || browserBackend(); be(access.keys[k], on == null ? null : ACCESS[k][on ? 0 : 1]); },
    apply(doc, P) {
      const h = (doc || root.document).documentElement;
      [['data-mms-motion', P.reduceMotion, 'reduce'], ['data-mms-text', P.largeText, 'large'], ['data-mms-contrast', P.highContrast, 'high']].forEach(([a, on, v]) => (on ? h.setAttribute(a, v) : h.removeAttribute(a)));
      return P;
    },
    // read and apply in one call; a page calls it at load and after a change in its settings
    init(o) { o = o || {}; return access.apply(o.doc, access.read(o.backend, access.device(o.win))); },
    // WCAG 2.2 contrast, for tests and for checking a colour choice
    hex: h => { const s = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16)); },
    ratio(a, b) {
      const lin = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, lum = x => { const c = typeof x === 'string' ? access.hex(x) : x; return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]); };
      const p = lum(a), q = lum(b); return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05);
    },
    over: (fg, alpha, bg) => (typeof fg === 'string' ? access.hex(fg) : fg).map((v, i) => Math.round(v * alpha + (typeof bg === 'string' ? access.hex(bg) : bg)[i] * (1 - alpha))),
  };

  // ---- hand-over: move a player's device data from a game's old address to its new one (once, in the link's #fragment) ----
  // The old address calls handover.go('https://mmstudios.games/smash/'); the new page calls handover.receive() at load.
  // It moves the dailies, streaks and settings (mms.daily.*, mms.live.*, mms.carry.*, mms.access.* and the old sm_/ss_ keys),
  // never the player id or the outbox, never overwrites a key the new address already has, and accepts a move only from a
  // known old address. The #fragment never reaches a server.
  const MOVE = 'mms-move=', MOVE_KEYS = /^(mms\.(daily|live|carry|access|guide|progress)\.|mms\.audio$|sm_|ss_)/, MERGE_KEYS = /^(mms\.daily\.|sm_daily$)/;
  // (mms.migrated.* never moves: the new address runs its own one-time import of the old sm_/ss_ keys)
  const OLD_ADDRESSES = ['https://scout-smash.vercel.app', 'https://scout-sixes.vercel.app'];
  const b64 = s => (typeof btoa !== 'undefined' ? btoa(unescape(encodeURIComponent(s))) : Buffer.from(s, 'utf8').toString('base64')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); return typeof atob !== 'undefined' ? decodeURIComponent(escape(atob(s))) : Buffer.from(s, 'base64').toString('utf8'); };
  const handover = {
    OLD_ADDRESSES,
    pack(keys, get) { const out = {}; keys.filter(k => MOVE_KEYS.test(k)).forEach(k => { const v = get(k); if (v != null) out[k] = v; }); return out; },
    link(target, data) { return target.split('#')[0] + '#' + MOVE + b64(JSON.stringify({ v: 1, data })); },
    // on the old address: send the player on, with their data
    go(target, o) {
      o = o || {}; const ls = o.storage || root.localStorage, keys = []; try { for (let i = 0; i < ls.length; i++) keys.push(ls.key(i)); } catch (e) { /* no storage: move without data */ }
      const url = handover.link(target, handover.pack(keys, k => { try { return ls.getItem(k); } catch (e) { return null; } }));
      if (o.dryRun) return url; (o.location || root.location).replace(url); return url;
    },
    // on the new address: take the data once, keep what is already here, clean the address bar; returns { moved, kept } or null
    receive(o) {
      o = o || {}; const loc = o.location || root.location, be = o.backend || browserBackend(), from = o.referrer != null ? o.referrer : (root.document && root.document.referrer) || '';
      const i = loc && loc.hash ? loc.hash.indexOf(MOVE) : -1; if (i < 0) return null;
      const hist = o.history || root.history, clean = () => { if (hist && hist.replaceState) hist.replaceState(null, '', loc.pathname + loc.search); };
      const devHost = /^(localhost|127\.0\.0\.1)$/.test((loc && loc.hostname) || ''), senders = (o.from || OLD_ADDRESSES).concat(devHost ? ['http://localhost:', 'http://127.0.0.1:'] : []);
      const known = senders.some(a => from.indexOf(a) === 0);
      if (!known) { clean(); return { moved: 0, kept: 0, refused: 'unknown sender' }; }
      let msg; try { msg = JSON.parse(unb64(loc.hash.slice(i + MOVE.length))); } catch (e) { clean(); return { moved: 0, kept: 0, refused: 'unreadable' }; }
      let moved = 0, kept = 0;
      for (const [k, v] of Object.entries((msg && msg.data) || {})) {
        if (!MOVE_KEYS.test(k) || typeof v !== 'string') continue;
        const here = be(k);
        if (here == null) { be(k, v); moved++; continue; }
        // a map of dailies by day merges: the days played here stay as they are, the older days come in
        if (MERGE_KEYS.test(k)) { try { const a = JSON.parse(here) || {}, b = JSON.parse(v) || {}; let n = 0; for (const d in b) if (!a[d]) { a[d] = b[d]; n++; } if (n) { be(k, JSON.stringify(a)); moved++; } else kept++; continue; } catch (e) { /* keep what is here */ } }
        // a progress save merges with the progress module's own merge(); before that module has loaded, the old save waits in
        // mms.pending.progress.<game> and the module merges it when it starts
        if (/^mms\.progress\./.test(k)) {
          const P = root.MMStudiosProgress;
          if (P && P.merge) { try { be(k, JSON.stringify(P.merge(JSON.parse(here), JSON.parse(v)))); moved++; continue; } catch (e) { /* keep what is here */ } }
          else { be('mms.pending.' + k.slice(4), v); moved++; continue; }
        }
        kept++;
      }
      clean(); return { moved, kept };
    },
  };

  // ---- share text: MagicMarkets copy rules are checked, not just written down ----
  const PROBLEMS = [[/\p{Extended_Pictographic}/u, 'emoji'], [/\u2014|&mdash;/, 'em dash'], [/\u2013|&ndash;/, 'en dash'], [/magic\s+markets/i, 'brand must be one word: MagicMarkets']];
  const check = text => PROBLEMS.filter(([re]) => re.test(text)).map(([, why]) => why);
  function strip(log, group, winner) { const g = group || 6, w = winner === undefined ? 0 : winner; let s = ''; log.forEach((x, i) => { if (i && i % g === 0) s += ' '; s += x === w ? '\u25A0' : '\u25A1'; }); return s; }
  function shareText(o) {
    const lines = [`${o.title} #${o.no} \u00B7 Daily ${o.mode}`, o.context, o.result, o.club, o.strip].filter(x => x != null && x !== '');
    if (o.url) lines.push(o.url);
    const text = lines.join('\n'), bad = check(text);
    if (bad.length) throw new Error('share text breaks the copy rules: ' + bad.join(', '));
    return text;
  }
  // the share text for any game's daily record, from the registry; adds the board line when the server answered. (The club line,
  // "3rd in r/Cricket today", left with the clubs on 2026-11-03.) o.line: one more line of the game's own under the result, in the
  // club line's old place (Scout Swing's matchplay against a ghost: "Beat Alba_Tross 2 and 1"); the copy rules check it too
  function shareFor(gameId, rec, o) {
    const g = Games.get(gameId), res = o && o.result;
    const result = g.result(rec) + (res && res.total > 1 ? ` \u00B7 beat ${res.percentile}%` : '');
    return shareText({ title: g.name, no: rec.no, mode: g.mode, context: g.context(rec), result, club: o && o.line ? String(o.line) : null, strip: g.strip(rec), url: o && o.url });
  }
  function percentileLine(res, conn) {
    if (!res && conn && conn.noApi) return 'Saved on this device. Boards are not in this build yet.';
    if (!res) return 'Saved on this device. It goes on the board when you are back online.';
    if (res.status === 'flagged') return 'Saved. This result is under review before it goes on the board.';
    if (res.total <= 1) return 'First on the board today.';
    return `You beat ${res.percentile}% of today's players. Rank ${res.rank} of ${res.total}.`;
  }

  const API = {
    VERSION, Games, hash, rng, gauss, dateKey, addDays, prevKey, dayNo, weekStart, streakFromDays, dailyStats, daily, settleFreeze, freezeOf, FREEZE, goals, xp, archive, gameHref, openToday,
    browserBackend, memoryBackend, migrate, localStore, studioStreak, connect, serverStore, access, handover, clubs, challenge,
    share: { check, strip, text: shareText, forGame: shareFor, percentileLine },
  };
  root.MMStudios = API;
  // a page reached from a game's old address takes the player's data now, before any game reads its storage
  if (root.location && root.document) { try { API.handover.lastMove = handover.receive(); } catch (e) { API.handover.lastMove = null; } }
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
