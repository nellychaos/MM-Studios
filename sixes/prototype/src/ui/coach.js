// The coach's read of a delivery from the release (Smash's helper table): Coach names the ball and says the shot, Hints only names the
// ball, Light and Off say nothing. main.js drawCoach() draws it; it reads only the delivery and the line at the front-foot plane.
export function readBall(C, S, line, touch) {
  const L = C.stumpsY - S.d.bounceY, k = (key, pad) => (touch ? pad : key);
  if (L < 1.5) return { name: 'YORKER', tip: `Bat down early and straight. ${k('Front foot (W).', 'Pad up: front foot.')}` };
  if (L > 6.5) return { name: 'SHORT BALL', tip: line > 0.15 ? `${k('Back foot (S), open hips (A)', 'Pad down and left')} and cut.` : `${k('Back foot (S), closed hips (D)', 'Pad down and right')} and pull.` };
  if (line > 0.32) return { name: 'WIDE OF OFF', tip: `Leave it: ${k('right-click or Space', 'a two-finger tap')}.` };
  if (L < 3.6) return { name: 'FULL BALL', tip: line > 0.12 ? `${k('Front foot (W), open hips (A)', 'Pad up and left')}: cover drive.` : line < -0.1 ? `${k('Front foot (W), closed hips (D)', 'Pad up and right')}: on drive or flick.` : `${k('Front foot (W)', 'Pad up')}: straight drive.` };
  return { name: S.d.kind === 'spin' ? 'FLIGHTED' : 'GOOD LENGTH', tip: S.d.kind === 'spin' ? `Get to the pitch ${k('(W)', '(pad up)')} or go right back ${k('(S)', '(pad down)')}.` : `${k('Front foot (W)', 'Pad up')} and a soft block, or a short drag.` };
}
window.SixesCoach = { readBall };
