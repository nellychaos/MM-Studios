// Between overs the two batters meet in the middle for a word while the field changes (Nelson 2026-11-01). Presentation only: the sim
// holds at tick 0 in the over's hold (main.js newBall: window.__preRoll { hold, holdTotal, chat }). The camera (main.js chatCam) cuts to
// them as they walk the last few metres together; when the talk ends it cuts to the overview of the new field, and they are at their creases.
export const CHAT = { walkS: 1.5, walkM: 2.2, gap: 0.6, x: 0.35, gloves: 0.3, pads: 0.9 }; // the walk-in (s, m), half the gap between them, off the middle stump line (m), when each moves his kit (s into the talk)
// the talk on ball S now, or null: where each batter stands (sim metres; the striker on the striker's side of the middle), walking or talking
export function overChat(S) {
  const pr = typeof window !== 'undefined' && window.__preRoll; if (!pr || pr.S !== S || !pr.chat || !(pr.hold > 0) || S.phase !== 'runup') return null;
  const el = (pr.holdTotal || 0) - pr.hold; if (el >= pr.chat) return null;
  const w = Math.min(1, el / CHAT.walkS), d = CHAT.walkM * (1 - w);
  return { el, walking: w < 1, speed: w < 1 ? CHAT.walkM / CHAT.walkS : 0, tTalk: el - CHAT.walkS, s: { x: CHAT.x, y: CHAT.gap + d }, n: { x: CHAT.x, y: -CHAT.gap - d } };
}
