// Scout Swing matchplay against a ghost (Nelson, 2026-11-13; the swing-social design, item 2). Presentation only: it reads two scorecards
// (the golfer's strokes and the ghost's, hole by hole) and says how the match stands. The sim, the rules and the ranked replay never
// read it. Hole by hole: fewer strokes wins the hole, the same is a half. The match is decided when one side is up by more holes than
// are left ("2 and 1"); the round still plays on for the Daily score. Words as golf says them: "1 up", "All square", "2 up with 1 to play",
// "Beat Alba_Tross 2 and 1", "Lost to Alba_Tross 1 down", "Halved with Alba_Tross".
(function (root) {
  // mine, theirs: strokes per hole (the holes played so far: the shorter list counts); n: the holes in the round
  function state(mine, theirs, n) {
    const holes = [], m = mine || [], t = theirs || [], k = Math.min(m.length, t.length);
    let up = 0, decided = null;
    for (let i = 0; i < k; i++) {
      const r = m[i] < t[i] ? 'won' : m[i] > t[i] ? 'lost' : 'halved'; holes.push(r);
      if (decided) continue; // a decided match does not change; the holes after it still show their own result
      up += r === 'won' ? 1 : r === 'lost' ? -1 : 0;
      const left = n - (i + 1); if (Math.abs(up) > left || left === 0) decided = { up, left, after: i + 1 };
    }
    const left = n - k, d = decided || null;
    return { holes, played: k, n, up: d ? d.up : up, left: d ? d.left : left, done: !!d, decided: d,
      won: !!d && d.up > 0, lost: !!d && d.up < 0, halved: !!d && d.up === 0 };
  }
  // the state now, for the card between holes: "1 up", "All square", "2 down", "1 up with 1 to play" (dormie or decided)
  function standText(s) {
    if (!s.played) return 'All square';
    const a = Math.abs(s.up), side = s.up > 0 ? `${a} up` : s.up < 0 ? `${a} down` : 'All square';
    return s.left > 0 && a > 0 && a >= s.left ? `${side} with ${s.left} to play` : side;
  }
  // the result of a decided match from the golfer's side: "Beat X 2 and 1", "Beat X 1 up", "Lost to X 2 and 1", "Lost to X 1 down", "Halved with X"
  function resultText(s, name) {
    const nm = name || 'the ghost'; if (!s.done) return '';
    const a = Math.abs(s.up), margin = s.left > 0 ? `${a} and ${s.left}` : null;
    if (s.up > 0) return `Beat ${nm} ${margin || a + ' up'}`;
    if (s.up < 0) return `Lost to ${nm} ${margin || a + ' down'}`;
    return `Halved with ${nm}`;
  }
  // one hole's line for the card: "You won the hole", "Hole halved", "Alba_Tross won the hole"
  const holeText = (r, name) => (r === 'won' ? 'You won the hole' : r === 'lost' ? `${name || 'The ghost'} won the hole` : 'Hole halved');
  // the line on the card between holes: the hole, then the match (decided: who won it, and that the round plays on)
  function cardLine(s, name) {
    if (!s.played) return '';
    const last = s.holes[s.holes.length - 1];
    if (s.done && s.decided.after < s.played) return `${holeText(last, name)}. The match ended after hole ${s.decided.after}: ${resultText(s, name)}.`;
    if (s.done) return `${holeText(last, name)}. ${resultText(s, name)}.`;
    return `${holeText(last, name)}. ${standText(s)}.`;
  }
  const API = { state, standText, resultText, holeText, cardLine };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.GolfMatch = API;
})(typeof window !== 'undefined' ? window : globalThis);
