// MM Studios core input: the whole pointer stream, with each sample's own time. Shared by Scout Smash and Scout Sixes.
// Phones deliver touch points in bursts: the digitiser samples at 60 to 240 Hz, the page gets one pointermove per display frame, and
// the handler runs when the frame does. Reading one point per pointermove and stamping it with performance.now() loses the samples
// between frames and moves each kept one to the handler's time (the Scout Swing lesson, golf-v3 CHANGELOG-feel.md: up to 7.7 percent
// spread on a flick from that alone). Here every coalesced sample (getCoalescedEvents) is kept with its own event timeStamp; a browser
// without coalesced events gives the event itself, still with its own time stamp. tools/touch-sim.js simulates both cases and
// tools/touch.test.js measures the shot spread in each game.
// Browser global: window.MMStudiosInput. Node: require('./mm-studios-input.js').
(function (root) {
  const clock = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  // an event's own time on the performance.now() clock. timeStamp is that clock in every current browser; a missing one, or one on
  // another clock (an old browser's epoch milliseconds), falls back to the handler's time
  function evTime(e) { const t = e && e.timeStamp, n = clock(); return t > 0 && Math.abs(t - n) < 1e4 ? t : n; }
  // every sample the browser holds for this event, oldest first: the coalesced ones where they exist (and are not empty), else the event
  function samples(e) { let list = null; try { list = e && e.getCoalescedEvents ? e.getCoalescedEvents() : null; } catch (err) { list = null; } return list && list.length ? list : [e]; }
  // add the samples of e to pts as map(sample, t) and return the newest time. Times never run backwards (a sample stamped before the
  // last kept one takes that one's time). o.at = the index of the time in a mapped point (default 0); o.keepMs = drop points older than
  // this before the newest one (a time limit, so 60 and 120 Hz keep the same stretch of the gesture)
  function append(pts, e, map, o) {
    o = o || {}; const at = o.at || 0; let last = pts.length ? pts[pts.length - 1][at] : -Infinity;
    for (const c of samples(e)) { const t = Math.max(evTime(c), last); pts.push(map(c, t)); last = t; }
    if (o.keepMs) while (pts.length > 2 && last - pts[0][at] > o.keepMs) pts.shift();
    return last;
  }
  // the time of a pointerup or pointerdown, never before the last kept sample
  const upTime = (pts, e, at) => Math.max(evTime(e), pts && pts.length ? pts[pts.length - 1][at || 0] : -Infinity);
  const API = { evTime, samples, append, upTime };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MMStudiosInput = API;
})(typeof window !== 'undefined' ? window : globalThis);
