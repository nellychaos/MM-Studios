// Tennis scoring: points -> games -> sets, deuce/advantage, tiebreaks. Pure JS, no DOM.
// Players are indices 0 (Scout) and 1 (opponent).
(function (root) {
  const CALL = ['0', '15', '30', '40'];

  function newMatch(fmt, firstServer) {
    return { fmt, sets: [], games: [0, 0], points: [0, 0], setsWon: [0, 0], tiebreak: !!fmt.tiebreakOnly, tbFirst: firstServer || 0,
      server: firstServer || 0, setFirstServer: firstServer || 0, winner: null, log: [], ends: 0 };
  }

  // who serves the next point, and from which side
  function serverOf(M) {
    if (!M.tiebreak) return M.server;
    const n = M.points[0] + M.points[1]; // tiebreak: first point by tbFirst, then two each
    return n === 0 ? M.tbFirst : (Math.floor((n - 1) / 2) % 2 === 0 ? 1 - M.tbFirst : M.tbFirst);
  }
  function sideOf(M) { return (M.points[0] + M.points[1]) % 2 === 0 ? 'deuce' : 'ad'; }

  function winGame(M, w) {
    M.games[w]++; M.points = [0, 0];
    const F = M.fmt, g = M.games, setOver = M.tiebreak || (g[w] >= F.games && g[w] - g[1 - w] >= 2);
    if (setOver) return winSet(M, w);
    if ((g[0] + g[1]) % 2 === 1) M.ends ^= 1; // change ends after the 1st, 3rd, 5th... game of a set
    M.server = 1 - M.server;
    if (!F.tiebreakOnly && g[0] === F.tiebreakAt && g[1] === F.tiebreakAt) { M.tiebreak = true; M.tbFirst = M.server; }
    return 'game';
  }
  function winSet(M, w) {
    M.sets.push([...M.games]); M.setsWon[w]++;
    if (!M.fmt.tiebreakOnly && (M.games[0] + M.games[1]) % 2 === 1) M.ends ^= 1; // a set with an odd number of games ends with a change
    const F = M.fmt, need = F.tiebreakOnly ? 1 : Math.ceil((F.bestOf || 1) / 2);
    if (M.setsWon[w] >= need) { M.winner = w; return 'match'; }
    // next set: after a tiebreak, the player who received first in it serves first; otherwise service simply alternates
    M.server = M.tiebreak ? 1 - M.tbFirst : 1 - M.server;
    M.tiebreak = false; M.games = [0, 0];
    return 'set';
  }

  // record a point won by w; returns 'point' | 'game' | 'set' | 'match'
  function point(M, w) {
    if (M.winner != null) return 'match';
    M.points[w]++; M.log.push(w);
    const p = M.points, F = M.fmt;
    if (M.tiebreak) { const to = F.tbTo || 7; if (p[w] >= to && p[w] - p[1 - w] >= 2) { M.games[w]++; return winSet(M, w); } if ((p[0] + p[1]) % 6 === 0) M.ends ^= 1; return 'point'; } // tiebreak: change every 6 points
    if (F.noAd && p[0] >= 3 && p[1] >= 3) { if (p[w] >= 4) return winGame(M, w); return 'point'; }
    if (p[w] >= 4 && p[w] - p[1 - w] >= 2) return winGame(M, w);
    return 'point';
  }

  // scoreboard text: { pts: ['30','40'], call: 'Deuce' | 'Advantage Scout' | 'Set point' ..., games, sets }
  function label(M, names) {
    names = names || ['Scout', 'Opponent'];
    const p = M.points; let pts, call = '';
    if (M.tiebreak) { pts = [String(p[0]), String(p[1])]; call = M.fmt.tiebreakOnly ? 'Tiebreak' : 'Tiebreak'; }
    else if (p[0] >= 3 && p[1] >= 3) {
      if (p[0] === p[1]) { pts = ['40', '40']; call = 'Deuce'; }
      else { const a = p[0] > p[1] ? 0 : 1; pts = a === 0 ? ['AD', ''] : ['', 'AD']; call = 'Advantage ' + names[a]; }
    } else pts = [CALL[Math.min(3, p[0])], CALL[Math.min(3, p[1])]];
    if (M.winner != null) call = 'Game, set and match ' + names[M.winner];
    else { const bp = bigPoint(M); if (bp) call = (call ? call + ' · ' : '') + bp; }
    return { pts, call, games: [...M.games], sets: M.sets.map(s => [...s]) };
  }

  // 'Break point' / 'Set point' / 'Match point' for whoever would win it with the next point
  function bigPoint(M) {
    for (const w of [0, 1]) {
      const T = JSON.parse(JSON.stringify(M)); const r = point(T, w);
      if (r === 'match') return 'Match point';
      if (r === 'set') return 'Set point';
      if (r === 'game' && !M.tiebreak && w !== serverOf(M)) return 'Break point';
    }
    return '';
  }

  const API = { newMatch, point, serverOf, sideOf, label, bigPoint };
  if (typeof module !== 'undefined') module.exports = API; else root.SmashScore = API;
})(this);
