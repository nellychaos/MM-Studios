/* Scout Kick layers: every movement or behaviour layer added after the calm baseline (810d994) sits behind one named switch here.
   All off is the calm game. Turn layers on from the URL (?layers=checkback,shadow or ?layers=all) or the small layers panel.
   Node (tests): KICK_LAYERS=all or a comma list in the environment; tests may also flip F directly. */
(function (root) {
  const LIST = [
    ['press', 'Press on the pass', 'the man nearest a pass closes the receiver as it arrives, and a second man presses in a pair on a trigger'],
    ['shadow', 'Two cover shadows', 'up to two midfielders hurry into the lanes of the most dangerous men ahead of the ball'],
    ['gap', 'Back line fills gaps', 'the back four re-solves its spacing every tick, pulling holes past 11 m together'],
    ['checkback', 'Early check back', 'unused deep runners start dropping back onside during the aim, not only once their run ends'],
    ['coast', 'Receive on the move', 'a receiver keeps a few strides of his arrival speed instead of stopping on the ball'],
    ['steer', 'Aim bends the touch', 'holding the aim bends the receive coast toward the pull'],
    ['preview', 'Mates move as you aim', 'while you hold the aim your mates read it and the runner goes, re-solved as the aim moves'],
    ['shotsel', 'Patient shooting', 'the bot passes instead of taking weak shots from range'],
    ['shoterr', 'Range and pressure on shots', 'shot error grows with range and a close man, first time strikes spread more'],
    ['live', 'Clock runs while you aim', 'no freeze to decide: the clock keeps running, slowed while you pull, and a presser can close you down']
  ];
  const NAMES = LIST.map(x => x[0]), F = {}; NAMES.forEach(n => { F[n] = false; });
  function set(spec) { NAMES.forEach(n => { F[n] = false; }); const s = String(spec || '').toLowerCase().split(/[\s,+]+/).filter(Boolean);
    if (s.includes('all')) NAMES.forEach(n => { F[n] = true; }); for (const n of s) if (F[n] !== undefined) F[n] = true; return on(); }
  const on = () => NAMES.filter(n => F[n]);
  const spec = () => { const o = on(); return o.length === NAMES.length ? 'all' : o.join(','); };
  const API = { F, LIST, NAMES, set, on, spec };
  if (typeof location !== 'undefined' && location.search) { const q = new URLSearchParams(location.search).get('layers'); if (q) set(q); }
  else if (typeof process !== 'undefined' && process.env && process.env.KICK_LAYERS) set(process.env.KICK_LAYERS);
  root.KickLayers = API; if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
