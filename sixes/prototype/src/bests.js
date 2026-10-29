// Scout Sixes personal bests (core/mm-studios-bests.js, DEPTH.md section 8): one store for the game, and the specs that key a best.
// No DOM imports, so the Node tests can load it.
export const bests = () => (typeof window !== 'undefined' && window.MMStudiosBests ? (window.__ssBests || (window.__ssBests = window.MMStudiosBests.create({ game: 'sixes' }))) : null);
// a nets drill: its feed (bowler and balls), its rule for a good ball, 10 balls a run, and the assist setting
export const drillSpec = (D, assist, rule) => ({ drill: D, rule, balls: 10, assist: assist == null ? -1 : assist });
