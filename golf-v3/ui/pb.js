// Scout Swing personal bests, local only (social and server bests are on hold).
// Key: the hole id (and pin) plus a fingerprint of its layout (holes.js spec without name, note and the build caches ending in _), so a redesigned hole starts fresh
// while a rename keeps its best. Main bests come from Daily and Free play; Practice (Range) hole-outs are kept apart in their own field.
(function () {
  const KEY = 'ss.pb.v1', ls = localStorage;
  const load = () => { try { return JSON.parse(ls.getItem(KEY)) || {}; } catch (e) { return {}; } };
  let DB = load(); const save = () => { try { ls.setItem(KEY, JSON.stringify(DB)); } catch (e) {} };
  const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); };
  const fpCache = {};
  const spec = id => (window.GolfHoles && GolfHoles.SPECS.find(s => s.id === id)) || null;
  // v5d: a pinned hole ('sm1@B') keeps its own best per pin, and the green contour version is part of the fingerprint, so bests restart on the new greens
  const fp = id => { const at = String(id).indexOf('@'), b = at < 0 ? id : id.slice(0, at), pin = at < 0 ? '' : id.slice(at + 1), s = spec(b); if (!s) return id;
    const raw = JSON.stringify(s, (k, v) => k === 'name' || k === 'note' || /_$/.test(k) ? undefined : v) + (GolfHoles.GREENS || ''); const f = fpCache[raw] || (fpCache[raw] = b + '@' + fnv(raw)); return pin ? f + '#' + pin : f; };
  const COURSEKEY = ids => 'course:' + ids.map(fp).join(',');
  const API = {
    // a hole-out: returns 'pb' for a new best, 'first' for the first card on it, '' otherwise. Picked-up holes do not count.
    hole(id, strokes, mode) { if (!(strokes > 0)) return ''; const k = fp(id), r = DB[k] || (DB[k] = {}), f = mode === 'practice' ? 'p' : 'b', was = r[f];
      r.n = (r.n || 0) + (mode === 'practice' ? 0 : 1); if (was == null || strokes < was) { r[f] = strokes; r.at = Date.now(); save(); return was == null ? 'first' : 'pb'; } save(); return ''; },
    best: id => { const r = DB[fp(id)]; return r && r.b != null ? r.b : null; },
    range: id => { const r = DB[fp(id)]; return r && r.p != null ? r.p : null; },
    // a full nine on one course: the best round total for that exact set of holes
    round(ids, total) { const k = COURSEKEY(ids), was = DB[k]; if (was == null || total < was) { DB[k] = total; save(); return was == null ? 'first' : 'pb'; } return ''; },
    roundBest: ids => { const v = DB[COURSEKEY(ids)]; return v == null ? null : v; },
    reset() { DB = {}; save(); }, fp,
    // the platform account sync (core/mm-studios-account.js sync): every best as { key, best, low }, a range best under '<key>#p'; absorb() takes the server's merged set back
    list() { const out = []; for (const [k, v] of Object.entries(DB)) { if (typeof v === 'number') out.push({ key: k, best: v, low: true }); else if (v) { if (v.b != null) out.push({ key: k, best: v.b, low: true }); if (v.p != null) out.push({ key: k + '#p', best: v.p, low: true }); } } return out.filter(b => b.key.length <= 160); },
    absorb(map) { if (!map) return; let n = 0; for (const [k, o] of Object.entries(map)) { const v = o && o.best; if (!Number.isInteger(v)) continue;
        if (k.startsWith('course:')) { if (DB[k] == null || v < DB[k]) { DB[k] = v; n++; } continue; }
        const pr = k.endsWith('#p'), id = pr ? k.slice(0, -2) : k, f = pr ? 'p' : 'b', r = DB[id] || (DB[id] = {}); if (r[f] == null || v < r[f]) { r[f] = v; r.at = Date.now(); n++; } }
      if (n) save(); return n; } };
  window.SSPB = API;
})();
