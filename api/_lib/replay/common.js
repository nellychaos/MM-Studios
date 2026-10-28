// Checks every game's replay shares: the shape of an input log, and its pace (slow motion).
// unit = the field that numbers the point or ball ('point' in Smash, from 1; 'ball' in Sixes, from 0).

// a log that cannot be real: bad shapes, ticks that run backwards, points or balls out of order
function shape(inputs, unit, first, max) {
  if (!Array.isArray(inputs) || !inputs.length) return 'no input log';
  let lastU = first - 1, lastT = -1;
  for (const e of inputs) {
    if (!e || typeof e !== 'object' || !Number.isInteger(e.tick) || e.tick < 0 || !Number.isInteger(e[unit]) || e[unit] < first || e[unit] > max) return `a log entry is not { tick, ${unit}, type }`;
    if (e[unit] < lastU) return `${unit}s run backwards in the log`;
    if (e[unit] === lastU && e.tick < lastT) return `ticks run backwards inside a ${unit}`;
    lastU = e[unit]; lastT = e.tick;
  }
  return null;
}

// slow motion: with wall-clock stamps (ms), the real time between inputs must match the sim time. At 0.25x speed it is 4x.
function pace(inputs, unit, hz) {
  const ratios = [];
  for (let i = 1; i < inputs.length; i++) {
    const a = inputs[i - 1], b = inputs[i];
    if (a[unit] !== b[unit] || !Number.isFinite(a.ms) || !Number.isFinite(b.ms)) continue;
    const simS = (b.tick - a.tick) / hz; if (simS < 0.5) continue; // short gaps are frame jitter
    ratios.push((b.ms - a.ms) / 1000 / simS);
  }
  if (ratios.length < 5) return { checked: false };
  ratios.sort((x, y) => x - y); const median = ratios[ratios.length >> 1];
  return { checked: true, median: Math.round(median * 100) / 100, samples: ratios.length, ok: median >= 0.7 && median <= 1.5 };
}
const paceProblem = sp => (sp.checked && !sp.ok ? `the real time between inputs is ${sp.median}x the game time (slow motion or a sped-up clock)` : null);

module.exports = { shape, pace, paceProblem };
