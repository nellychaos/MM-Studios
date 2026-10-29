// MM Studios personal bests (DEPTH.md section 8; the Scout Swing pattern, golf-v3/ui/pb.js): one best per challenge, on the device.
// The key is the challenge id plus a fingerprint of the settings that make the challenge (a drill's feed and rule, an opponent's
// numbers, a court's physics, a format, the helper). A changed challenge starts fresh; a renamed one keeps its best, because names,
// labels and other words are left out of the fingerprint. Practice bests (a daily replayed as practice) are kept apart from the
// main best. Looks only: nothing here reaches a sim or the daily store.
// Browser global: window.MMStudiosBests. Node: require('./mm-studios-bests.js').
(function (root) {
  const KEY = game => 'mms.bests.' + game, LIMIT = 400; // the newest 400 bests per game stay (a few KB each game)
  // the words a player reads, not the challenge: a change to these keeps the best
  const WORDS = new Set(['name', 'label', 'note', 'blurb', 'city', 'line', 'style', 'look', 'cast', 'title', 'text', 'how', 'swatch', 'court', 'surround', 'icon', 'region', 'fmtLabel']);
  const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); };
  // a stable text of a spec: object keys sorted, the words and the build caches (a trailing _) left out, a function as its source
  function stable(v) {
    if (typeof v === 'function') return JSON.stringify(String(v));
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    if (v && typeof v === 'object') return '{' + Object.keys(v).filter(k => !WORDS.has(k) && !/_$/.test(k) && v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
    return v === undefined ? 'null' : JSON.stringify(v);
  }
  const fingerprint = (id, spec) => (spec == null ? String(id) : String(id) + '@' + fnv(stable(spec)));
  const browserBackend = () => (k, v) => { try { if (v === undefined) return root.localStorage.getItem(k); if (v === null) root.localStorage.removeItem(k); else root.localStorage.setItem(k, v); } catch (e) { return null; } return null; };

  // o: { game, backend (a get/set function as in the progress store), now }
  function create(o) {
    const game = o.game, be = o.backend || browserBackend(), now = o.now || (() => Date.now());
    let DB; try { DB = JSON.parse(be(KEY(game)) || '{}') || {}; } catch (e) { DB = {}; }
    const save = () => { const ks = Object.keys(DB); if (ks.length > LIMIT) ks.sort((a, b) => (DB[b].at || 0) - (DB[a].at || 0)).slice(LIMIT).forEach(k => { delete DB[k]; }); be(KEY(game), JSON.stringify(DB)); };
    const B = {
      key: fingerprint,
      // a finished go: value is a number (higher is better, or lower with lower: true), meta a short summary for the screen.
      // Returns { status: 'best' (beat the old best), 'first' (the first go at this challenge), or '', prev, best }
      record(id, spec, value, opt) {
        opt = opt || {}; if (!Number.isFinite(value)) return { status: '', prev: null, best: null };
        const k = fingerprint(id, spec), r = DB[k] || (DB[k] = {}), f = opt.practice ? 'p' : 'b', was = r[f], t = now();
        const better = was == null || (opt.lower ? value < was.v : value > was.v);
        if (!opt.practice) r.n = (r.n || 0) + 1; r.at = t;
        if (better) r[f] = { v: value, meta: opt.meta == null ? null : String(opt.meta), at: t };
        save(); return { status: better ? (was == null ? 'first' : 'best') : '', prev: was || null, best: r[f] };
      },
      best: (id, spec, opt) => { const r = DB[fingerprint(id, spec)]; return (r && r[opt && opt.practice ? 'p' : 'b']) || null; },
      count: (id, spec) => { const r = DB[fingerprint(id, spec)]; return (r && r.n) || 0; },
      all: () => DB,
      reset() { DB = {}; save(); }
    };
    return B;
  }
  // the "New best" mark for a result screen: the core chip (mm-studios.css .mms-chip), only when an old best was beaten
  const chip = res => (res && res.status === 'best' ? '<span class="mms-chip mms-chip--warn" style="white-space:nowrap;flex:none">New best</span>' : '');

  const API = { create, fingerprint, stable, chip, KEY, LIMIT };
  root.MMStudiosBests = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
