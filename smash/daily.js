// Daily Tiebreak: one puzzle per UTC day, the same for every player (the Scout Sixes "Daily Field" pattern).
// Pure helpers plus a small store wrapper; the game owns the screens.
(function (root) {
  const LAUNCH = '2026-10-20'; // Daily #1
  function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return h >>> 0; }
  const dateKey = d => (d || new Date()).toISOString().slice(0, 10);
  const dayNo = key => Math.round((Date.parse(key) - Date.parse(LAUNCH)) / 864e5) + 1;
  const prevKey = key => new Date(Date.parse(key) - 864e5).toISOString().slice(0, 10);

  // today's opponent, surface and seed (everyone gets the same)
  function pick(C, key) {
    // the dated pools (config.js daily.pools): the last pool whose from date is on or before the day; an old config has one pool
    const ps = C.daily.pools || [{ from: LAUNCH, pool: C.daily.pool, surfaces: C.daily.surfaces }]; let d = ps[0]; for (const x of ps) if (x.from <= key) d = x;
    const h = hash('smash-daily-' + key), pool = d.pool, surfs = d.surfaces;
    return { key, no: dayNo(key), opp: pool[h % pool.length], surface: surfs[(h >>> 8) % surfs.length], seed: hash('seed-' + key), firstServer: (h >>> 16) & 1 };
  }

  // results live in one map on the device (until the shared leaderboard exists)
  function load(store) { try { return JSON.parse(store('sm_daily') || '{}'); } catch (e) { return {}; } }
  function record(store, key) { return load(store)[key] || null; }
  // only the first completed attempt of the day counts; it also moves the streak (days in a row with a daily played, as in Sixes)
  function save(store, rec) {
    const all = load(store); if (all[rec.key]) return all[rec.key];
    all[rec.key] = rec; store('sm_daily', JSON.stringify(all));
    const last = store('sm_daily_last'), streak = +(store('sm_daily_streak') || 0);
    store('sm_daily_streak', String(last === prevKey(rec.key) ? streak + 1 : last === rec.key ? streak : 1)); store('sm_daily_last', rec.key);
    return rec;
  }
  function streak(store, today) { const last = store('sm_daily_last'); if (!last) return 0; return last === today || last === prevKey(today) ? +(store('sm_daily_streak') || 0) : 0; }
  function history(store, n) { return Object.values(load(store)).sort((a, b) => (a.key < b.key ? 1 : -1)).slice(0, n || 10); }

  // point strip: a filled square for a point won, an open one for a point lost, grouped by change of ends (every 6 points)
  function strip(log) { let s = ''; log.forEach((w, i) => { if (i && i % 6 === 0) s += ' '; s += w === 0 ? '■' : '□'; }); return s; }
  // share text: no emoji (MagicMarkets copy rule), the same shape as a Scout Sixes share
  function shareText(C, rec) {
    const lines = [`Scout Smash #${rec.no} · Daily Tiebreak`, `${rec.oppName} · ${rec.surfaceLabel}`, `${rec.won ? 'Won' : 'Lost'} ${rec.score[0]}-${rec.score[1]} · helper ${rec.helper}`, strip(rec.log)];
    if (C.daily.shareUrl) lines.push(C.daily.shareUrl);
    return lines.join('\n');
  }

  root.SmashDaily = { LAUNCH, dateKey, dayNo, pick, record, save, streak, history, strip, shareText, hash };
  if (typeof module !== 'undefined') module.exports = root.SmashDaily;
})(typeof window !== 'undefined' ? window : globalThis);
