/* Scout Kick layers: every movement or behaviour layer added after the calm baseline (810d994) sits behind one named switch here.
   Defaults: every layer on except live and botval (opt in, ?layers=botval), so freeze to decide stays the default clock. Simple movement (v2) is on by default.
   Turn a layer off from the URL (?layers=-press) or the small layers panel; ?layers=live (or ?layers=tenth) turns on the hybrid
   clock (frozen to pick the type and line up, then 10% once the aim is held, then full speed on release), and leaves the others as they are;
   ?layers=all turns every switch on, including simple movement; ?layers=calm turns them all off. ?move=v1 (or KICK_MOVE=v1, or ?move=off)
   turns simple movement off and keeps the old model. ?move=v2 (or KICK_MOVE=v2) turns it on. Node (tests): KICK_LAYERS=calm or a comma list; tests may also flip F directly. */
(function (root) {
  const LIST = [
    ['press', 'Press on the pass', 'the man nearest a pass closes the receiver as it arrives, and a second man presses in a pair on a trigger'],
    ['shadow', 'Two cover shadows', 'up to two midfielders hurry into the lanes of the most dangerous men ahead of the ball'],
    ['gap', 'Back line fills gaps', 'the back four re-solves its spacing every tick, pulling holes past 11 m together'],
    ['checkback', 'Early check back', 'unused runners who have gone offside start dropping back during the aim; a man chasing a through ball keeps going'],
    ['coast', 'Receive on the move', 'a receiver keeps a few strides of his arrival speed instead of stopping on the ball'],
    ['steer', 'Aim bends the touch', 'holding the aim bends the receive coast toward the pull'],
    ['preview', 'Mates move as you aim', 'while you hold the aim your mates read it and the runner goes, re-solved as the aim moves'],
    ['shotsel', 'Patient shooting', 'the bot passes instead of taking weak shots from range'],
    ['shoterr', 'Range and pressure on shots', 'shot error grows with range and a close man, first time strikes spread more'],
    ['live', '10% time once you hold the aim', 'the touch starts frozen so you can pick a type and line up the aim; once the aim is held, time runs at a tenth so you can see the press, then at full speed when you release'],
    ['space', 'Players keep their space', 'bodies keep about a metre apart in the sim (Yuka style separation between mates plus a hard gap for everyone); the drawing shows the sim as it is and snaps to it when the clock stops. Off: the old drawn only push'],
    ['phys', 'Contact and touch are physical', 'opponents cannot run through each other, a receiver keeps his run and cushions the ball instead of having it pulled to him, the receiver meets the ball and the passer moves on, and a defender with the ball in reach and time to react wins it or deflects it by its pace. Off: the radius receive and the chance based intercepts'],
    ['clock', 'Clock matches the play', 'the game clock and every timer count real tick time; before, rounding each tick ran the clock 1.2 times faster than the players and ball moved'],
    ['mark', 'Goal side marking', 'defenders pick up the runner in their zone and track him goal side, so a run has to beat a man and not just find space'],
    ['botval', 'Bots value options by the physical game', 'the bot scores passes and shots with the physical lanes, reach and pressure, so it shoots when a chance is real and passes when a lane is open'],
    ['starts', 'Eleven starts vary and the press reacts', 'an Eleven possession starts against a high press, a mid block, a low block or on the counter; the press steps up on a back pass, a poor touch or a man facing his own goal, and drops when it is beaten or the ball is switched'],
    ['shotfit', 'Shots read their range', 'a shot is valued by how far out it is and the angle to the goal, fitted to what the sim does, so a chance in the box is taken and a speculative one from range is not'],
    ['clocktune', 'Timers match the new clock', 'settle, gather and the time before a man can play the ball again are counted in the same seconds as the play, not the old clock that ran fast'],
    ['strike', 'The strike is at his feet', 'the ball is played from just in front of the body, a foot away, not half a metre out'],
    ['follow', 'The view stays with the ball', 'in flight the camera keeps the ball and where it is going on screen and updates often enough that a fast ball does not run off the frame, and drawn men keep up when a frame is slow'],
    ['buildup', 'Build out from the back', 'in an Eleven the side values a ball that beats a man or gains ground in its own half, the keeper plays it instead of dribbling, and the pivot, full backs and third man find pockets the press has left, at an angle to the ball'],
    ['move', 'Simple movement', 'one body and one ball, stepped forward at a fixed tick, never replayed from the start. A new plan only changes the target']
  ];
  const NAMES = LIST.map(x => x[0]), OFF = { live: true, botval: true }, F = {}, ALIAS = { tenth: 'live', v2: 'move' }, TIME = { hold: .1 };
  /* default: frozen until release (rate 0). live/tenth hybrid: frozen while lining up or switching type, 10% once a valid aim is held, 100% on release. No warp: the clock just changes rate from the picture already on screen */
  function rate(o = {}) { if (o.released) return 1; if (!o.live) return 0; if (o.typeLock || !o.aiming || !o.validAim) return 0; return TIME.hold; }
  const defaults = () => { NAMES.forEach(n => { F[n] = !OFF[n]; }); };
  defaults();
  function set(spec) { defaults(); const s = String(spec == null ? '' : spec).toLowerCase().split(/[\s,+]+/).filter(Boolean);
    if (s.includes('none') || s.includes('off') || s.includes('calm')) NAMES.forEach(n => { F[n] = false; });
    if (s.includes('all')) NAMES.forEach(n => { F[n] = true; });
    for (const raw of s) { if (raw === 'all' || raw === 'none' || raw === 'off' || raw === 'calm') continue;
      if (raw.charAt(0) === '-') { const n = ALIAS[raw.slice(1)] || raw.slice(1); if (F[n] !== undefined) F[n] = false; }
      else { const n = ALIAS[raw] || raw; if (F[n] !== undefined) F[n] = true; } }
    return on(); }
  const on = () => NAMES.filter(n => F[n]);
  const spec = () => { if (NAMES.every(n => !F[n])) return 'calm';
    const plus = [], minus = []; NAMES.forEach(n => { const d = !OFF[n]; if (F[n] && !d) plus.push(n); if (!F[n] && d) minus.push('-' + n); });
    return plus.concat(minus).join(','); }; /* defaults plus live is 'live', not 'all'; ?layers=all still turns every switch on */
  const API = { F, LIST, NAMES, set, on, spec, defaults, TIME, ALIAS, rate };
  if (typeof location !== 'undefined' && location.search) { const q = new URLSearchParams(location.search); const ly = q.get('layers'); if (ly) set(ly); const mv = q.get('move'); if (mv === 'v2' || mv === 'on' || mv === '1') F.move = true; if (mv === 'v1' || mv === 'off' || mv === '0') F.move = false; }
  else if (typeof process !== 'undefined' && process.env) { if (process.env.KICK_LAYERS) set(process.env.KICK_LAYERS); if (process.env.KICK_MOVE === 'v2' || process.env.KICK_MOVE === 'on') F.move = true; if (process.env.KICK_MOVE === 'v1' || process.env.KICK_MOVE === 'off') F.move = false; }
  root.KickLayers = API; if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
