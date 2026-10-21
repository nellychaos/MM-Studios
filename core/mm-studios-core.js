// mm-studios-core: the parts Scout Sixes and Scout Smash share (see core/CORE.md and PLATFORM.md section 5).
// Plain JS, no DOM, no dependencies. Works as a browser global (window.MMStudios) and as a Node module.
(function (root) {
  const VERSION = '0.1.0';

  // ---- hashing and randomness (bit-identical to Smash daily.js and sim.js) ----
  function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return h >>> 0; }
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function gauss(r) { const u = Math.max(1e-9, r()), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  // ---- UTC days ----
  const dateKey = d => (d || new Date()).toISOString().slice(0, 10);
  const prevKey = key => new Date(Date.parse(key) - 864e5).toISOString().slice(0, 10);
  const dayNo = (launch, key) => Math.round((Date.parse(key) - Date.parse(launch)) / 864e5) + 1;

  // one puzzle per UTC day, the same for every player. The game maps h onto its own pools
  // (Smash: opp = pool[h % n], surface = surfaces[(h >>> 8) % n], firstServer = (h >>> 16) & 1).
  function daily(o) {
    if (!o || !o.game || !o.launch) throw new Error('daily() needs { game, launch }');
    const pickSalt = o.pickSalt || o.game + '-daily-', seedSalt = o.seedSalt || o.game + '-seed-';
    return {
      game: o.game, launch: o.launch,
      today: () => dateKey(o.now ? new Date(o.now()) : undefined),
      dayNo: key => dayNo(o.launch, key),
      pick: key => ({ game: o.game, key, no: dayNo(o.launch, key), h: hash(pickSalt + key), seed: hash(seedSalt + key) }),
    };
  }

  // ---- storage adapter: LocalStore (device). ServerStore (core 0.2) keeps this interface. ----
  // backend is a (key, value?) function like Smash's store(): get when value is undefined, set otherwise.
  // rule 'first-started' (decided 2026-10-21): the first attempt that starts is the ranked one; an attempt
  // left open for abandonMin minutes closes as it stood (its last progress() record, marked abandoned).
  // rule 'first-completed': the first finished attempt counts (the rule before 2026-10-21).
  function localStore(o) {
    const p = o.prefix, rule = o.rule || 'first-started', abandonMs = (o.abandonMin || 30) * 6e4, now = o.now || Date.now, be = o.backend;
    const K = Object.assign({ daily: p + '_daily', streak: p + '_daily_streak', last: p + '_daily_last', live: p + '_daily_live' }, o.keys || {});
    const read = (k, dflt) => { try { const v = be(k); return v == null ? dflt : JSON.parse(v); } catch (e) { return dflt; } };
    const all = () => read(K.daily, {}) || {};
    const live = () => read(K.live, null);
    const record = key => all()[key] || null;

    function put(rec) { // store the ranked record and move the streak (days in a row with a daily played)
      const a = all(); if (a[rec.key]) return a[rec.key];
      a[rec.key] = rec; be(K.daily, JSON.stringify(a));
      const last = be(K.last), streak = +(be(K.streak) || 0);
      be(K.streak, String(last === prevKey(rec.key) ? streak + 1 : last === rec.key ? streak : 1)); be(K.last, rec.key);
      return rec;
    }
    function closeStale() {
      const L = live(); if (!L || now() - L.at < abandonMs) return;
      be(K.live, 'null'); put(Object.assign({ key: L.key }, L.rec || {}, { key: L.key, abandoned: true }));
    }
    function state(key) { closeStale(); const L = live(); return record(key) ? 'done' : L && L.key === key ? 'live' : 'open'; }

    return {
      rule, keys: K, state,
      record(key) { closeStale(); return record(key); },
      start(key) {
        const s = state(key), ranked = s === 'open';
        if (ranked && rule === 'first-started') be(K.live, JSON.stringify({ key, at: now(), rec: null }));
        return Promise.resolve({ ranked: rule === 'first-started' ? ranked : !record(key) });
      },
      progress(rec) { const L = live(); if (L && L.key === rec.key) { L.rec = rec; be(K.live, JSON.stringify(L)); } },
      save(rec) {
        closeStale(); const L = live();
        if (L && L.key === rec.key) be(K.live, 'null');
        return Promise.resolve(put(rec)); // a practice replay finds the day already saved and gets the saved record back
      },
      streak(today) { closeStale(); const last = be(K.last); if (!last) return 0; return last === today || last === prevKey(today) ? +(be(K.streak) || 0) : 0; },
      history(n) { return Object.values(all()).sort((a, b) => (a.key < b.key ? 1 : -1)).slice(0, n || 10); },
    };
  }

  // ---- share text: MagicMarkets copy rules are checked, not just written down ----
  const PROBLEMS = [[/\p{Extended_Pictographic}/u, 'emoji'], [/\u2014|&mdash;/, 'em dash'], [/\u2013|&ndash;/, 'en dash'], [/magic\s+markets/i, 'brand must be one word: MagicMarkets']];
  const check = text => PROBLEMS.filter(([re]) => re.test(text)).map(([, why]) => why);
  // point or ball strip: a filled square for a win, an open one for a loss, a space every `group` entries
  function strip(log, group, winner) { const g = group || 6, w = winner === undefined ? 0 : winner; let s = ''; log.forEach((x, i) => { if (i && i % g === 0) s += ' '; s += x === w ? '\u25A0' : '\u25A1'; }); return s; }
  // four lines: "Scout <Game> #<n> \u00B7 Daily <Mode>", context, result, strip; then the link if there is one
  function shareText(o) {
    const lines = [`${o.title} #${o.no} \u00B7 Daily ${o.mode}`, o.context, o.result, o.strip].filter(x => x != null && x !== '');
    if (o.url) lines.push(o.url);
    const text = lines.join('\n'), bad = check(text);
    if (bad.length) throw new Error('share text breaks the copy rules: ' + bad.join(', '));
    return text;
  }

  const API = { VERSION, hash, rng, gauss, dateKey, prevKey, dayNo, daily, localStore, share: { check, strip, text: shareText } };
  root.MMStudios = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
