// mm-studios-progress: the progression layer for MM Studios games (PROGRESSION.md): a tour of stops with stars and seasons,
// achievements, and unlocks for looks. Plain JS, no DOM, no dependencies. Browser global: window.MMStudiosProgress.
// Node: require('./mm-studios-progress.js').
// The rule that keeps the daily fair: nothing here reaches a sim, and nothing here calls the daily store
// (no start, progress, save or leave). It only reads what the game tells it after the fact.
// The save is one JSON blob per game (mms.progress.<game>). Every entry has a date, so merge() joins two copies
// (two devices now, the device and the server later) with no conflict.
(function (root) {
  const VERSION = '0.2.0', KEY = g => 'mms.progress.' + g, PENDING = g => 'mms.pending.progress.' + g;
  const iso = t => new Date(t).toISOString();
  // the earlier of two dated entries; a tie goes to the smaller JSON, so the answer never depends on which copy came first
  const earlier = (a, b) => { if (!a) return b; if (!b) return a; const x = a.at || '', y = b.at || ''; if (x !== y) return x < y ? a : b; return JSON.stringify(a) <= JSON.stringify(b) ? a : b; };
  // the size limit per game: the stop records of the last 20 seasons, 100 titles, 100 achievements, 100 unlocks, 20 counters of
  // 100 keys. With these a save stays well under 64 KB (core/progress-test.js checks a full one). limit() is deterministic.
  const LIMITS = { seasons: 20, titles: 100, ach: 100, have: 100, counters: 20, keys: 100, bytes: 65536 };
  const firstN = (obj, n, order) => { const ks = Object.keys(obj); if (ks.length <= n) return obj; const out = {}; ks.sort(order).slice(0, n).forEach(k => { out[k] = obj[k]; }); return out; };
  function limit(o) {
    const byAt = m => (a, b) => { const x = (m[a] && m[a].at) || '', y = (m[b] && m[b].at) || ''; return x < y ? -1 : x > y ? 1 : a < b ? -1 : a > b ? 1 : 0; };
    o.ach = firstN(o.ach, LIMITS.ach, byAt(o.ach)); o.have = firstN(o.have, LIMITS.have, byAt(o.have));
    const keep = new Set([...new Set(Object.values(o.tour.stops).flatMap(r => Object.keys(r)).map(Number))].sort((a, b) => b - a).slice(0, LIMITS.seasons).map(String)); // each season once
    for (const id in o.tour.stops) for (const se in o.tour.stops[id]) if (!keep.has(se)) delete o.tour.stops[id][se];
    o.tour.titles = o.tour.titles.slice(-LIMITS.titles);
    const abc = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
    o.seen = firstN(o.seen, LIMITS.counters, abc); for (const c in o.seen) o.seen[c] = firstN(o.seen[c], LIMITS.keys, abc);
    return o;
  }
  function browserBackend() {
    return (k, v) => { try { if (v === undefined) return root.localStorage.getItem(k); if (v === null) root.localStorage.removeItem(k); else root.localStorage.setItem(k, v); } catch (e) { return null; } return null; };
  }
  const blank = game => ({ v: 1, game, updated: null, tour: { season: 1, stops: {}, titles: [] }, ach: {}, have: {}, wear: { at: null }, seen: {} });
  // a save from storage or the server, made safe to use (unknown fields stay, missing ones are filled)
  function clean(s, game) {
    const b = blank(game); if (!s || typeof s !== 'object') return b;
    s = JSON.parse(JSON.stringify(s)); // a copy: clean() and merge() never change what they are given
    const o = Object.assign(b, s); o.tour = Object.assign(blank(game).tour, s.tour || {});
    ['ach', 'have', 'seen'].forEach(k => { if (!o[k] || typeof o[k] !== 'object') o[k] = {}; });
    if (!o.wear || typeof o.wear !== 'object') o.wear = { at: null };
    if (!Array.isArray(o.tour.titles)) o.tour.titles = []; if (!o.tour.stops || typeof o.tour.stops !== 'object') o.tour.stops = {};
    o.tour.season = Math.max(1, o.tour.season | 0);
    return limit(o);
  }

  // ---- merge: achievements and unlocks join (the earlier date wins), stars and counters take the higher value,
  // the season the higher one, titles join by season, and the worn items come from the newer copy.
  // Pure, and the same whichever copy comes first: merge(a, b) equals merge(b, a), and merge(a, a) equals a.
  // The server will use this function unchanged. The result keeps the size limit (LIMITS). ----
  function merge(a, b) {
    const game = (a && a.game) || (b && b.game); a = clean(a, game); b = clean(b, game);
    const out = blank(game);
    out.updated = [a.updated, b.updated].filter(Boolean).sort().pop() || null;
    for (const k of ['ach', 'have']) { out[k] = Object.assign({}, a[k]); for (const id in b[k]) out[k][id] = earlier(out[k][id], b[k][id]); }
    out.tour.season = Math.max(a.tour.season, b.tour.season);
    const tb = {}; [...a.tour.titles, ...b.tour.titles].forEach(t => { if (t && t.season) tb[t.season] = earlier(tb[t.season], t); });
    out.tour.titles = Object.values(tb).sort((x, y) => x.season - y.season);
    const ids = new Set([...Object.keys(a.tour.stops), ...Object.keys(b.tour.stops)]);
    for (const id of ids) {
      const A = a.tour.stops[id] || {}, B = b.tour.stops[id] || {}, S = {};
      for (const se of new Set([...Object.keys(A), ...Object.keys(B)])) {
        const x = A[se], y = B[se]; if (!x || !y) { S[se] = JSON.parse(JSON.stringify(x || y)); continue; }
        const stars = [0, 1, 2].map(i => ((x.stars || [])[i] || (y.stars || [])[i]) ? 1 : 0), first = earlier(x, y), other = first === x ? y : x;
        S[se] = { stars, best: first.best || other.best || null, at: first.at };
      }
      out.tour.stops[id] = S;
    }
    for (const c of new Set([...Object.keys(a.seen), ...Object.keys(b.seen)])) {
      const x = a.seen[c] || {}, y = b.seen[c] || {}, m = {};
      for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) m[k] = Math.max(+x[k] || 0, +y[k] || 0);
      out.seen[c] = m;
    }
    const wa = a.wear.at || '', wb = b.wear.at || '';
    out.wear = Object.assign({}, wa !== wb ? (wa > wb ? a.wear : b.wear) : JSON.stringify(a.wear) >= JSON.stringify(b.wear) ? a.wear : b.wear);
    return limit(out);
  }

  // ---- the progress of one game ----
  // defs: { stops: [{ id, final? }], achievements: [{ id, name, text, secret, on: 'match' | ['match', 'daily'] | 'any', test(ctx, P) }],
  //         unlocks: [{ id, slot, name, text, from }] }
  // from: { start: true } | { ach: id } | { stop: id } | { stars: n } (tour stars in one season) | { drillStars: n } | { streak: n } | { titles: n }
  function create(o) {
    const game = o.game, be = o.backend || browserBackend(), now = o.now || Date.now, defs = Object.assign({ stops: [], achievements: [], unlocks: [] }, o.defs || {});
    const read = () => { try { const v = be(KEY(game)); return clean(v == null ? null : JSON.parse(v), game); } catch (e) { return blank(game); } };
    let S = read();
    // a save that came from an old address before this module loaded waits in mms.pending.progress.<game> (the core hand-over,
    // MMStudios.handover): join it into this save once with merge(), then remove it. An unreadable copy is dropped.
    const waiting = be(PENDING(game));
    if (waiting != null) { try { S = merge(S, JSON.parse(waiting)); be(KEY(game), JSON.stringify(S)); } catch (e) { /* keep this save as it is */ } be(PENDING(game), null); }
    const write = () => { S.updated = iso(now()); be(KEY(game), JSON.stringify(S)); };
    // the cross-game rewards (core/mm-studios-rewards.js, when the page loads it): stars and achievements earn experience points
    const rewards = (type, ctx) => { const RW = root.MMStudiosRewards; if (RW && RW.report) RW.report(type, Object.assign({ game }, ctx)); };
    const stopIx = id => defs.stops.findIndex(s => s.id === id);
    // the locker items this player has from kit bags or thread, in every game page that loads the rewards module
    const bagged = () => { const RW = root.MMStudiosRewards; let n = 0; if (RW && RW.unlocksFor) for (const id of RW.unlocksFor(game)) if (P.grant(id, 'bag')) n++; return n; };
    const P = {
      game, defs, VERSION,
      state: () => S,
      reload() { S = read(); return S; },
      // a copy from another device or the server: join it into this one and save
      absorb(other) { S = merge(S, other); write(); return S; },
      has: id => !!S.ach[id],
      unlocked: id => !!S.have[id] || !!(defs.unlocks.find(u => u.id === id && u.from && u.from.start)),
      season: () => S.tour.season,
      titles: () => S.tour.titles.length,
      // a counter that some achievements need: bump('won', 'grass') = one more win on grass
      bump(counter, key, by) { const c = S.seen[counter] || (S.seen[counter] = {}); c[key] = (+c[key] || 0) + (by == null ? 1 : by); write(); return c[key]; },
      count: (counter, key) => (S.seen[counter] ? key == null ? Object.keys(S.seen[counter]).filter(k => S.seen[counter][k] > 0).length : +S.seen[counter][key] || 0 : 0),

      // ---- the tour ----
      stopRec: (id, season) => (S.tour.stops[id] || {})[season || S.tour.season] || null,
      stars(id, season) { const r = P.stopRec(id, season); return r ? r.stars.reduce((a, x) => a + x, 0) : 0; },
      seasonStars: season => defs.stops.reduce((a, s) => a + P.stars(s.id, season), 0),
      bestSeasonStars() { let m = 0; for (let se = 1; se <= S.tour.season; se++) m = Math.max(m, P.seasonStars(se)); return m; },
      // 'won' | 'next' (the first open stop not yet won) | 'open' (won earlier, replay for stars) | 'locked'
      stopState(id, season) {
        season = season || S.tour.season; const i = stopIx(id); if (i < 0) return 'locked';
        if (P.stopRec(id, season) && P.stopRec(id, season).stars[0]) return 'won';
        const prevWon = i === 0 || !!(P.stopRec(defs.stops[i - 1].id, season) || { stars: [] }).stars[0];
        return prevWon ? 'next' : 'locked';
      },
      next(season) { const s = defs.stops.find(x => P.stopState(x.id, season) === 'next'); return s || null; },
      champion: season => S.tour.titles.some(t => t.season === (season || S.tour.season)),
      // a finished tour match: { won, goal (met the stop's goal), pro (won at a Pro helper), best (a score to show) }.
      // Returns { stars, gained, opened (the next stop), champion }. Stars only go up.
      recordStop(id, r) {
        const se = S.tour.season, i = stopIx(id); if (i < 0 || P.stopState(id, se) === 'locked') return { stars: [0, 0, 0], gained: 0 };
        const stops = S.tour.stops[id] || (S.tour.stops[id] = {}), old = stops[se] || null;
        const got = [r.won ? 1 : 0, r.won && r.goal ? 1 : 0, r.won && r.pro ? 1 : 0], prev = old ? old.stars : [0, 0, 0];
        const stars = got.map((x, k) => (x || prev[k] ? 1 : 0)), gained = stars.reduce((a, x) => a + x, 0) - prev.reduce((a, x) => a + x, 0);
        if (r.won || old) stops[se] = { stars, best: r.won && (!old || !old.stars[0]) ? (r.best || null) : (old ? old.best : null), at: old ? old.at : iso(now()) };
        let champion = false;
        if (r.won && defs.stops[i].final && !P.champion(se)) { S.tour.titles.push({ season: se, at: iso(now()) }); champion = true; }
        write();
        stars.forEach((x, k) => { if (x && !prev[k]) rewards('star', { stop: id, season: se, k: k + 1 }); });
        const nx = defs.stops[i + 1];
        return { stars, gained, opened: r.won && !old && nx ? nx : null, champion };
      },
      // after the final: the next season, the same stops (the game makes each one longer)
      newSeason() { if (!P.champion()) return false; S.tour.season++; write(); return S.tour.season; },

      // ---- achievements: the game calls check(event, ctx) at its own moments; each unearned achievement for that event runs once ----
      check(event, ctx) {
        const out = [];
        for (const A of defs.achievements) {
          if (S.ach[A.id]) continue;
          const on = A.on || 'any'; if (on !== 'any' && !(Array.isArray(on) ? on : [on]).includes(event)) continue;
          let ok = false; try { ok = !!A.test(ctx || {}, P, event); } catch (e) { ok = false; }
          if (ok) { S.ach[A.id] = { at: iso(now()), on: event }; out.push(A); }
        }
        if (out.length) write();
        out.forEach(A => rewards('ach', { id: A.id, tier: A.secret ? 2 : 1 }));
        if (event === 'event') rewards('event', { won: !!(ctx && ctx.won) }); // a weekly event attempt
        return out.concat(P.refresh(ctx));
      },
      award(id) { if (S.ach[id]) return []; const A = defs.achievements.find(a => a.id === id); if (!A) return []; S.ach[id] = { at: iso(now()), on: 'award' }; write(); rewards('ach', { id, tier: A.secret ? 2 : 1 }); return [A].concat(P.refresh()); },
      // an unlock that a kit bag or thread gave (core/mm-studios-rewards.js): the game wears it as any other. Only a defined unlock
      grant(id, from) { const U = defs.unlocks.find(u => u.id === id); if (!U || S.have[id] || (U.from && U.from.start)) return false; S.have[id] = { at: iso(now()), from: from || 'bag' }; write(); return true; },

      // ---- unlocks: refresh() earns every unlock whose rule is now true; ctx may carry drillStars and streak ----
      refresh(ctx) {
        ctx = ctx || {}; const out = [];
        for (const U of defs.unlocks) {
          if (S.have[U.id] || !U.from || U.from.start) continue;
          const f = U.from, ok = f.ach ? !!S.ach[f.ach] : f.stop ? Object.values(S.tour.stops[f.stop] || {}).some(r => r.stars && r.stars[0])
            : f.stars ? P.bestSeasonStars() >= f.stars : f.drillStars ? (ctx.drillStars || 0) >= f.drillStars : f.streak ? (ctx.streak || 0) >= f.streak
            : f.titles ? S.tour.titles.length >= f.titles : f.test ? !!f.test(ctx, P) : false;
          if (ok) { S.have[U.id] = { at: iso(now()), from: Object.keys(f)[0] + ':' + (f.ach || f.stop || f.stars || f.drillStars || f.streak || f.titles || '') }; out.push(Object.assign({ unlock: true }, U)); }
        }
        if (out.length) write();
        return out;
      },
      // what the player wears: wear('head', 'bucket') (null takes it off). Only an unlocked item can be worn.
      wear(slot, id) {
        if (id != null) { const U = defs.unlocks.find(u => u.slot === slot && u.id === id); if (!U || !P.unlocked(id)) return false; }
        S.wear[slot] = id == null ? null : id; S.wear.at = iso(now()); write(); return true;
      },
      wearing: slot => { const id = S.wear[slot]; return id && P.unlocked(id) ? id : null; },
      // every slot with its items, for a locker screen: [{ slot, items: [{ ...unlock, have, worn }] }]
      locker(slots) {
        return slots.map(sl => ({ slot: sl, items: defs.unlocks.filter(u => u.slot === sl).map(u => Object.assign({}, u, { have: P.unlocked(u.id), at: S.have[u.id] ? S.have[u.id].at : null, worn: P.wearing(sl) === u.id })) }));
      },
      // every achievement for a list screen: earned first in the order they are defined; a secret one hides until earned
      list() { return defs.achievements.map(A => ({ id: A.id, name: A.name, text: A.text, secret: !!A.secret, at: S.ach[A.id] ? S.ach[A.id].at : null })); },
    };
    P.bagged = bagged; bagged(); LIVE.add(P);
    return P;
  }

  // every progress store in this page, so a kit bag opened anywhere reaches the game's locker at once
  const LIVE = new Set(), rebag = () => { let n = 0; LIVE.forEach(P => { n += P.bagged(); }); return n; };
  const API = { VERSION, KEY, PENDING, LIMITS, blank, clean, limit, merge, create, browserBackend, rebag };
  root.MMStudiosProgress = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
