// The field at the same point (Nelson, 2026-11-13): how today's golfers stood after the same hole of the Daily, for the card between
// holes. GET /daily/:game/field?through=k[&toPar=n][&key=YYYY-MM-DD][&division=id]
// - through: the hole just finished (1-based). Only holes 1..k of anyone's round are sent, so no later hole is given away.
// - toPar: the asking golfer's score after hole k. With it the answer has a place in the field (it works for a practice go too,
//   and with no token).
// - Who counts: every attempt of the day and division whose record has reached hole k: finished rounds, rounds left early, and
//   ranked rounds in progress (their progress record). The asking player's own attempt is left out of the field.
// A game takes part when its registry entry has splitAt(record, k) (core/games.js: Scout Swing). No new table: the records are
// the attempts' own (migration 001), so this needs no migration.
const FIELD_MAX = 5000, FRIENDS_MAX = 20, KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

module.exports = function field({ db, Games, auth, HttpError, bad, today, name }) {
  async function fieldAt(p, game, q) {
    const g = Games.GAMES[game]; if (!g) throw new HttpError(404, 'unknown_game', 'No game called ' + game);
    if (typeof g.splitAt !== 'function') throw new HttpError(404, 'no_field', 'This game has no field by hole');
    const day = q.key || today(); if (!KEY_RE.test(day)) throw bad('bad_key', 'key is a day: YYYY-MM-DD');
    const most = (g.rules && g.rules.holes) || 18, k = Number(q.through);
    if (!Number.isInteger(k) || k < 1 || k > most) throw bad('bad_through', `through is a hole from 1 to ${most}`);
    const mine = q.toPar == null || q.toPar === '' ? null : Number(q.toPar);
    if (mine != null && (!Number.isInteger(mine) || Math.abs(mine) > 99)) throw bad('bad_to_par', 'toPar is a whole number');
    // the division: as asked, else the asking player's own for the day, else everyone
    // (a game with no divisions, such as Scout Swing, has one board for every level: everyone)
    let division = g.divisions ? q.division || '' : 'all';
    const ids = (g.divisions || []).map(d => d.id);
    if (q.division && q.division !== 'all' && !ids.includes(q.division)) throw bad('bad_division');
    if (!division && p) { const a = await db.one('select division from attempts where game = $1 and day = $2 and player_id = $3', [g.id, day, p.id]); division = (a && a.division) || ''; }
    if (!division) division = 'all';
    const rows = await db.query(`select a.player_id, a.record, a.status, pl.handle, pl.friend_code
      from attempts a join players pl on pl.id = a.player_id
      where a.game = $1 and a.day = $2 and ($3::text = 'all' or a.division = $3::text)
        and a.status in ('started', 'submitted', 'verified', 'abandoned')
        and jsonb_typeof(a.record -> 'strokes') = 'array' and jsonb_array_length(a.record -> 'strokes') >= $4
      order by a.started_at asc limit ${FIELD_MAX}`, [g.id, day, division, k]);
    const friends = new Set();
    if (p) for (const r of await db.query('select friend_id from friends where player_id = $1', [p.id])) friends.add(r.friend_id);
    const at = [], hist = new Map(), sums = new Array(k).fill(0);
    let leader = null;
    for (const r of rows) {
      if (p && r.player_id === p.id) continue;
      const s = g.splitAt(r.record, k); if (!s) continue;
      at.push({ r, s }); hist.set(s.toPar, (hist.get(s.toPar) || 0) + 1); s.strokes.forEach((v, i) => { sums[i] += v; });
      if (!leader || s.toPar < leader.s.toPar) leader = { r, s };
    }
    const n = at.length, out = {
      game: g.id, key: day, through: k, division, n,
      hist: [...hist.entries()].sort((a, b) => a[0] - b[0]).map(([toPar, c]) => ({ toPar, n: c })),
      avg: n ? sums.map(v => Math.round((v / n) * 10) / 10) : [],
      leader: leader ? { name: name(leader.r), toPar: leader.s.toPar, done: leader.r.status !== 'started' } : null,
      friends: at.filter(x => friends.has(x.r.player_id)).sort((a, b) => a.s.toPar - b.s.toPar).slice(0, FRIENDS_MAX)
        .map(x => ({ name: name(x.r), toPar: x.s.toPar, strokes: x.s.strokes, done: x.r.status !== 'started' }))
    };
    if (mine != null) { // the place: 1 + the golfers ahead; ties share it
      const ahead = at.filter(x => x.s.toPar < mine).length, tied = at.filter(x => x.s.toPar === mine).length;
      out.me = { toPar: mine, place: ahead + 1, tied, behind: n - ahead - tied, percentile: n ? Math.round(100 * (n - ahead - tied) / n) : 100 };
    }
    return out;
  }
  return { routes: [['GET', /^daily\/([a-z]+)\/field$/, async (q, m) => fieldAt(await auth(q.req, false), m[1], q.query)]], fieldAt };
};
