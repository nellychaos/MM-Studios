// The ghost of a chosen golfer (Nelson, 2026-11-13; the swing-social design, items 1 and 2): any finished ranked round of a Daily, replayed
// as ghost ball flights next to the golfer's own, and the opponent of a matchplay against it. The challenge ghost (social.js) for anyone.
//   GET /daily/:game/ghosts?key=YYYY-MM-DD[&through=k&toPar=n]   the choices: the leader, the golfer just above me, my friends, my rivals
//   GET /daily/:game/ghost?key=YYYY-MM-DD&player=<ref | handle | friend code>   one ghost with its input log
//   GET /daily/:game/ghost?key=YYYY-MM-DD&pick=leader|above[&through=k&toPar=n] the same, by choice
// - Only finished rounds: a ranked go on the board that was submitted or verified, not left early, with its input log (migration 001).
//   A flagged go (the replay disagreed) is never a ghost. Practice rounds (rounds, 005) are not on the board, so they are not ghosts.
// - Names as the boards show them (app.js name()). The ref of a choice is the round's attempt id: it is not a sign-in secret, and it
//   gives away no friend code (a stranger's friend code would let anyone add them).
// - "Just above me": with through and toPar (the field panel between holes), the golfer whose score after hole k is the nearest one
//   better than the asking golfer's; else the round just above the asking player's own finished go of that day on the board.
// - The input log holds every hole. The game shows a hole's ghost only after the golfer's own tee shot on it (golf-v3/game.js), as the
//   challenge ghost does. Reads only: no new table, no migration, and nothing here touches a ranked result, record or replay.
const KEY_RE = /^\d{4}-\d{2}-\d{2}$/, UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, HANDLE_RE = /^[A-Za-z0-9_]{3,16}$/;
const FRIENDS_MAX = 20, RIVALS_MAX = 20, FIELD_MAX = 5000;

module.exports = function ghost({ db, Games, auth, HttpError, bad, today, name, rivalIds }) {
  // a finished round: on the board (submitted or verified), not left early, with an input log
  const DONE = `a.status in ('submitted', 'verified') and coalesce((a.record ->> 'abandoned')::boolean, false) = false
    and jsonb_typeof(a.inputs) = 'array' and jsonb_array_length(a.inputs) > 0`;
  const COLS = `a.id, a.player_id, a.record, a.status, a.rank_key, a.submitted_at, pl.handle, pl.friend_code`;
  function gameDay(game, q) {
    const g = Games.GAMES[game]; if (!g) throw new HttpError(404, 'unknown_game', 'No game called ' + game);
    if (!g.ghost) throw new HttpError(404, 'no_ghost', 'This game has no ghosts');
    const day = q.key || today(); if (!KEY_RE.test(day) || day > today()) throw bad('bad_key', 'key is a day: YYYY-MM-DD, today or before');
    return { g, day };
  }
  // through and toPar: both or neither
  function at(g, q) {
    if ((q.through == null || q.through === '') && (q.toPar == null || q.toPar === '')) return null;
    const most = (g.rules && g.rules.holes) || 18, k = Number(q.through), mine = Number(q.toPar);
    if (!Number.isInteger(k) || k < 1 || k > most) throw bad('bad_through', `through is a hole from 1 to ${most}`);
    if (!Number.isInteger(mine) || Math.abs(mine) > 99) throw bad('bad_to_par', 'toPar is a whole number');
    if (typeof g.splitAt !== 'function') throw bad('bad_through', 'This game has no score by hole');
    return { k, mine };
  }
  const card = (g, r) => { const rec = r.record || {}; return { ref: r.id, name: name(r), toPar: Number.isInteger(rec.toPar) ? rec.toPar : null, total: Number.isInteger(rec.total) ? rec.total : null,
    summary: g.summary(rec), verified: r.status === 'verified', level: rec.level || null }; };
  const order = 'order by a.rank_key desc, a.submitted_at asc';
  const leaderOf = (g, day) => db.one(`select ${COLS} from attempts a join players pl on pl.id = a.player_id where a.game = $1 and a.day = $2 and ${DONE} ${order} limit 1`, [g.id, day]);
  async function aboveOf(g, day, p, pos) {
    if (pos) { // the field panel: the nearest score after hole k that is better than mine (ties: the better round on the board)
      const rows = await db.query(`select ${COLS} from attempts a join players pl on pl.id = a.player_id where a.game = $1 and a.day = $2 and ${DONE} ${order} limit ${FIELD_MAX}`, [g.id, day]);
      let best = null, bestTp = null;
      for (const r of rows) { if (p && r.player_id === p.id) continue; const s = g.splitAt(r.record, pos.k); if (!s || s.toPar >= pos.mine) continue;
        if (bestTp == null || s.toPar > bestTp) { best = r; bestTp = s.toPar; } }
      return best;
    }
    if (!p) return null; // the board: the round just above this player's own finished go of that day
    const mine = await db.one(`select a.rank_key from attempts a where a.game = $1 and a.day = $2 and a.player_id = $3 and a.status in ('submitted', 'verified', 'abandoned')`, [g.id, day, p.id]);
    if (!mine) return null;
    return db.one(`select ${COLS} from attempts a join players pl on pl.id = a.player_id where a.game = $1 and a.day = $2 and ${DONE} and a.player_id <> $3 and a.rank_key > $4
      order by a.rank_key asc, a.submitted_at desc limit 1`, [g.id, day, p.id, mine.rank_key]);
  }
  async function among(g, day, ids, max) {
    if (!ids.length) return [];
    return db.query(`select ${COLS} from attempts a join players pl on pl.id = a.player_id where a.game = $1 and a.day = $2 and ${DONE} and a.player_id = any($3) ${order} limit ${max}`, [g.id, day, ids]);
  }
  async function choices(p, game, q) {
    const { g, day } = gameDay(game, q), pos = at(g, q);
    const n = await db.one(`select count(*)::int as n from attempts a where a.game = $1 and a.day = $2 and ${DONE}`, [g.id, day]);
    const out = [], seen = new Set(), add = (kind, r) => { if (!r || seen.has(kind + r.id)) return; seen.add(kind + r.id); out.push(Object.assign({ kind, me: !!p && r.player_id === p.id }, card(g, r))); };
    add('leader', await leaderOf(g, day));
    add('above', await aboveOf(g, day, p, pos));
    if (p) {
      const fr = (await db.query('select friend_id from friends where player_id = $1', [p.id])).map(r => r.friend_id);
      (await among(g, day, fr, FRIENDS_MAX)).forEach(r => add('friend', r));
      const rv = (rivalIds ? await rivalIds(p) : []).filter(id => !fr.includes(id));
      (await among(g, day, rv, RIVALS_MAX)).forEach(r => add('rival', r));
    }
    return { game: g.id, key: day, n: n.n, choices: out };
  }
  async function one(p, game, q) {
    const { g, day } = gameDay(game, q); let r = null;
    if (q.pick) {
      if (q.pick === 'leader') r = await leaderOf(g, day);
      else if (q.pick === 'above') r = await aboveOf(g, day, p, at(g, q));
      else throw bad('bad_pick', 'pick is leader or above');
    } else {
      const who = String(q.player || '').trim(); if (!who) throw bad('no_player', 'Name the golfer: player=<name or code>');
      // a name first, then a friend code (a name of 8 letters can look like a code)
      const where = UUID_RE.test(who) ? 'a.id = $3::uuid' : HANDLE_RE.test(who) ? '(pl.handle_lc = lower($3) or pl.friend_code = upper($3))' : null;
      if (!where) throw bad('bad_player', 'player is a name, a friend code or a round from the choices');
      r = await db.one(`select ${COLS}, a.inputs from attempts a join players pl on pl.id = a.player_id where a.game = $1 and a.day = $2 and ${where} and ${DONE}
        ${UUID_RE.test(who) ? '' : 'order by (pl.handle_lc is not distinct from lower($3::text)) desc'} limit 1`, [g.id, day, who]);
    }
    if (r && !r.inputs) r = await db.one(`select ${COLS}, a.inputs from attempts a join players pl on pl.id = a.player_id where a.id = $1`, [r.id]);
    if (!r) throw new HttpError(404, 'no_round', 'No finished round for that golfer on that day');
    const rec = r.record || {};
    return Object.assign({ game: g.id, key: day, me: !!p && r.player_id === p.id }, card(g, r), { strokes: Array.isArray(rec.strokes) ? rec.strokes : [], inputs: r.inputs });
  }
  return { routes: [
    ['GET', /^daily\/([a-z]+)\/ghosts$/, async (q, m) => choices(await auth(q.req, false), m[1], q.query)],
    ['GET', /^daily\/([a-z]+)\/ghost$/, async (q, m) => one(await auth(q.req, false), m[1], q.query)],
  ], choices, one };
};
