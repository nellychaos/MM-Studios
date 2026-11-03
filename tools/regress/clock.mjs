// The fixed clock and the seeded random for the regression net, put into the page before any game script
// (Page.addScriptToEvaluateOnNewDocument). Nothing in the games changes: they read performance.now, Date and Math.random,
// and ask for frames with requestAnimationFrame, and here all four are the tool's.
//   - Time stands still. A frame runs only when the tool calls __rn.step(n, ms): each queued frame callback runs with the clock
//     moved on by exactly `ms`. So the same steps from the same state give the same frame on every run.
//   - The date is fixed (DAY, noon UTC), so today's daily, its opponent and its ground do not change from day to day.
//   - Math.random is a seeded generator, one stream for each place in the code that calls it (keyed by the caller's file, line and
//     column, without the server's address, which changes each run), so the order in which models finish loading cannot change what a
//     later caller gets. __rn.seed(n) restarts every stream.
//   - CSS animations and transitions jump to their end, and the text caret is hidden.
// Real timers (setTimeout, setInterval) still run on the real clock: the tool waits for them where a screen needs one, and can stop an
// interval from window.__rnIntervals.
export const DAY = '2026-10-27T12:00:00Z';
// clock(day): the same script for another fixed date (Swing launched 2026-10-30, so its frames use a later day)
export const clock = (day = DAY) => `(() => {
  const realRaf = window.requestAnimationFrame.bind(window), RealDate = Date, T0 = RealDate.parse(${JSON.stringify(day)});
  let vt = 1000, q = [], id = 0, seed = 1; const streams = new Map();
  const mul = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  Math.random = function () { const st = (new Error().stack || '').split('\\n')[2] || '', key = st.replace(/https?:\\/\\/[^/]+/, '').replace(/\\?[^:)]*/, '').trim(); let r = streams.get(key); if (!r) streams.set(key, r = mul(hash(key) ^ seed)); return r(); };
  performance.now = () => vt;
  function FakeDate(...a) { if (!(this instanceof FakeDate)) return new RealDate(T0 + vt).toString(); return a.length ? new RealDate(...a) : new RealDate(T0 + vt); }
  FakeDate.prototype = RealDate.prototype; FakeDate.now = () => T0 + Math.floor(vt); FakeDate.parse = RealDate.parse; FakeDate.UTC = RealDate.UTC; window.Date = FakeDate;
  // real-time intervals are kept in a list, so a tool can stop one that moves the game on the real clock (Sixes ?demo bowls the next
  // ball from a 1.5 s interval)
  const realSI = window.setInterval.bind(window); window.__rnIntervals = [];
  window.setInterval = (f, ms, ...a) => { const n = realSI(f, ms, ...a); window.__rnIntervals.push({ id: n, ms, src: String(f).slice(0, 120) }); return n; };
  window.requestAnimationFrame = cb => { q.push([++id, cb]); return id; };
  window.cancelAnimationFrame = n => { q = q.filter(e => e[0] !== n); };
  window.__rn = {
    step(n = 1, ms = 1000 / 60) { for (let i = 0; i < n; i++) { vt += ms; const b = q; q = []; for (const [, cb] of b) { try { cb(vt); } catch (e) { setTimeout(() => { throw e; }); } } if (window.__rnAfter) window.__rnAfter(); } return vt; }, // __rnAfter: a tool's own code after each frame (checks.mjs --fault)
    seed(n) { seed = n >>> 0; streams.clear(); },
    // step frames until fn() is true (at most max frames); returns the frames stepped, or -1 when fn() never came true
    until(fn, max = 600, ms = 1000 / 60) { for (let i = 0; i <= max; i++) { if (fn()) return i; if (i < max) window.__rn.step(1, ms); } return -1; },
    now: () => vt, pending: () => q.length,
    paint: () => new Promise(r => realRaf(() => realRaf(r))) // two real frames, so the last drawn WebGL frame is on screen
  };
  const css = () => { const s = document.createElement('style'); s.textContent = '*, *::before, *::after { animation-duration: 0s !important; animation-delay: 0s !important; transition-duration: 0s !important; transition-delay: 0s !important; caret-color: transparent !important; scroll-behavior: auto !important; }'; (document.head || document.documentElement).appendChild(s); };
  if (document.documentElement) css(); else document.addEventListener('DOMContentLoaded', css);
})();`;
export const CLOCK = clock(DAY);
