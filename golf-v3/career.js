// Scout Swing macro and social (Nelson 2026-12-02, "fix up the macro/social game elements"): pure logic, no DOM, so node tests it
// (test.js 'career') and the browser uses it as window.GolfCareer. Three parts:
//  1. "Beat my score" links for any course round (9, 18, Amen Corner...): ?beat=<code>, a compact, self-contained code (no server, works
//     offline and on a fresh device). The Daily keeps the server challenge links (SOCIAL.md, /c/<code>); this covers every other round.
//  2. The live stroke-play standing against the challenger, hole by hole ("2 UP", "EVEN", "1 DOWN").
//  3. The career: rounds, a rolling handicap and its tier, a play streak, milestone badges. localStorage only; the sim never reads it.
(function (root) {
  const V = 1, MAXN = 16;
  // base64url of UTF-8 text, in node and the browser
  const b64e = t => { const s = typeof Buffer !== 'undefined' ? Buffer.from(t, 'utf8').toString('base64') : btoa(unescape(encodeURIComponent(t))); return s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const b64d = s => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return typeof Buffer !== 'undefined' ? Buffer.from(s, 'base64').toString('utf8') : decodeURIComponent(escape(atob(s))); };
  const fnv = t => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36).slice(0, 4); };
  const cleanName = n => String(n || '').replace(/[^\w .\-]/g, '').trim().slice(0, MAXN) || 'A friend';
  const S36 = '123456789abcdefghijklmnopqrstuvwxyz'; // strokes 1..35, one character a hole (0 = picked up / not played never appears)
  // c: { holes: [hole ids], strokes: [n per hole], name, title? }  ->  a URL-safe code of about 40-70 characters
  function encode(c) {
    const ids = (c.holes || []).map(String), st = (c.strokes || []).map(n => S36[Math.max(1, Math.min(35, n | 0)) - 1] || 'z').join('');
    if (!ids.length || ids.length !== st.length) throw new Error('challenge: holes and strokes must match');
    const body = [V, cleanName(c.name), ids.join('.'), st, String(c.title || '').replace(/[|~]/g, '').slice(0, 32)].join('~');
    return b64e(body + '|' + fnv(body));
  }
  // -> { holes, strokes, name, title, total } or null for anything mangled or from a newer version
  function decode(code) {
    try { const raw = b64d(code), at = raw.lastIndexOf('|'); if (at < 0) return null; const body = raw.slice(0, at); if (fnv(body) !== raw.slice(at + 1)) return null;
      const [v, name, ids, st, title] = body.split('~'); if (+v !== V || !ids || !st) return null;
      const holes = ids.split('.'), strokes = [...st].map(ch => S36.indexOf(ch) + 1);
      if (holes.length !== strokes.length || strokes.some(n => n < 1) || holes.length > 36) return null;
      return { holes, strokes, name: cleanName(name), title: title || '', total: strokes.reduce((a, b) => a + b, 0) };
    } catch (e) { return null; } }
  const link = (base, code) => base.replace(/[?#].*$/, '') + '?beat=' + code;
  // the standing after `mine.length` holes: diff = their strokes - mine (positive: you are ahead). Stroke play, so the words are UP / DOWN / EVEN
  function vs(mine, theirs) {
    const n = Math.min(mine.length, theirs.length); let a = 0, b = 0; for (let i = 0; i < n; i++) { a += mine[i]; b += theirs[i]; }
    const diff = b - a, done = mine.length >= theirs.length;
    return { through: n, diff, done, text: diff === 0 ? 'EVEN' : `${Math.abs(diff)} ${diff > 0 ? 'UP' : 'DOWN'}`,
      result: !done ? '' : diff > 0 ? 'win' : diff < 0 ? 'loss' : 'tie' };
  }
  // the head-to-head words at the end
  const verdict = (s, name) => s.result === 'win' ? `You beat ${name} by ${s.diff} stroke${s.diff === 1 ? '' : 's'}` : s.result === 'loss' ? `${name} wins by ${-s.diff} stroke${s.diff === -1 ? '' : 's'}` : `All square with ${name}`;

  // ---------------- career ----------------
  // the round's to-par scaled to 18 holes; the handicap is the average of the best 40% of the last 20 rounds (at least 3 rounds),
  // rounded to a tenth. Lower is better, and it can go below zero (a plus handicap)
  const TIERS = [[-8, 'Legend'], [-4, 'Tour'], [-1, 'Club Pro'], [3, 'Scratch'], [9, 'Single figures'], [18, 'Club golfer'], [Infinity, 'Rookie']];
  const tierOf = h => h == null ? { name: 'Unranked', next: null } : (() => { for (let i = 0; i < TIERS.length; i++) if (h <= TIERS[i][0]) return { name: TIERS[i][1], next: i ? { name: TIERS[i - 1][1], at: TIERS[i - 1][0] } : null }; })();
  function handicap(rounds) {
    const r = (rounds || []).filter(x => x.n >= 3).slice(-20); if (r.length < 3) return null;
    const d = r.map(x => (x.total - x.par) * 18 / x.n).sort((a, b) => a - b), k = Math.max(1, Math.round(d.length * .4));
    return Math.round(d.slice(0, k).reduce((a, b) => a + b, 0) / k * 10) / 10; }
  const hcpText = h => h == null ? '—' : h < 0 ? '+' + (-h).toFixed(1) : h.toFixed(1);
  const BADGES = [
    { id: 'birdie', name: 'First birdie', desc: 'One under par on a hole' },
    { id: 'eagle', name: 'First eagle', desc: 'Two under par on a hole' },
    { id: 'ace', name: 'Hole in one', desc: 'In from the tee' },
    { id: 'bogeyfree', name: 'Bogey-free', desc: 'A round of 9 or more with nothing over par' },
    { id: 'under9', name: 'Under par 9', desc: 'Nine holes under par' },
    { id: 'sub18', name: 'Sub-par 18', desc: 'Eighteen holes under par' },
    { id: 'amen', name: 'Amen Corner', desc: 'Augusta 11, 12 and 13 under par in one round' },
    { id: 'collector', name: 'Course collector', desc: 'A full round on every course' },
    { id: 'streak7', name: 'Week streak', desc: 'Played seven days in a row' },
    { id: 'giant', name: 'Giant killer', desc: 'Won a Beat my score challenge' }];
  const AMEN = ['au2', 'au3', 'au4'];
  const blank = () => ({ v: 1, rounds: [], badges: {}, holes: 0, birdies: 0, eagles: 0, aces: 0, courses: {}, streak: { last: '', cur: 0, best: 0 }, wins: 0, losses: 0 });
  const dayDiff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
  // c: the career; o: { day: 'YYYY-MM-DD', mode, course, title, holes: [{ id, par }], strokes: [n], picked?: [bool], allCourses: [ids],
  // vs?: 'win' | 'loss' | 'tie' }. Returns { career, fresh: [new badges], hcp: { before, after }, tier: { before, after }, streak }
  function record(c, o) {
    c = c && c.v === 1 ? c : blank(); const n = o.holes.length, par = o.holes.reduce((a, h) => a + h.par, 0), total = o.strokes.reduce((a, b) => a + b, 0);
    const before = handicap(c.rounds), tb = tierOf(before).name, fresh = [], give = id => { if (!c.badges[id]) { c.badges[id] = o.day; fresh.push(BADGES.find(b => b.id === id)); } };
    o.holes.forEach((h, i) => { if (o.picked && o.picked[i]) return; const s = o.strokes[i], d = s - h.par; c.holes++;
      if (s === 1) { c.aces++; give('ace'); } if (d <= -2) { c.eagles++; give('eagle'); } else if (d === -1) { c.birdies++; give('birdie'); } });
    if (!(o.picked || []).some(Boolean) && n >= 9 && o.holes.every((h, i) => o.strokes[i] <= h.par)) give('bogeyfree');
    if (n >= 9 && n < 18 && total < par) give('under9'); if (n >= 18 && total < par) give('sub18');
    const ai = AMEN.map(id => o.holes.findIndex(h => String(h.id).split('@')[0] === id)); if (ai.every(i => i >= 0) && ai.reduce((a, i) => a + o.strokes[i] - o.holes[i].par, 0) < 0) give('amen');
    if (o.course && n >= 9) c.courses[o.course] = Math.min(c.courses[o.course] == null ? 1e9 : c.courses[o.course], total - par);
    if (o.allCourses && o.allCourses.length && o.allCourses.every(id => c.courses[id] != null)) give('collector');
    if (o.vs === 'win') { c.wins++; give('giant'); } else if (o.vs === 'loss') c.losses++;
    const S = c.streak; if (S.last !== o.day) { S.cur = S.last && dayDiff(S.last, o.day) === 1 ? S.cur + 1 : 1; S.last = o.day; S.best = Math.max(S.best, S.cur); } if (S.cur >= 7) give('streak7');
    c.rounds.push({ d: o.day, m: o.mode, c: o.course || '', n, par, total }); if (c.rounds.length > 60) c.rounds.splice(0, c.rounds.length - 60);
    const after = handicap(c.rounds);
    return { career: c, fresh, hcp: { before, after }, tier: { before: tb, after: tierOf(after).name, up: before != null && after != null && tierRank(tierOf(after).name) < tierRank(tb) }, streak: S.cur };
  }
  const tierRank = name => TIERS.findIndex(t => t[1] === name);
  // the streak as it stands today (a streak whose last day is before yesterday is over)
  const streakNow = (c, day) => c && c.streak && c.streak.last && dayDiff(c.streak.last, day) <= 1 ? c.streak.cur : 0;
  const API = { encode, decode, link, vs, verdict, handicap, hcpText, tierOf, TIERS, BADGES, record, blank, streakNow, cleanName, AMEN };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.GolfCareer = API;
})(typeof window !== 'undefined' ? window : globalThis);
