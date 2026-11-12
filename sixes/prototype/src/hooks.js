// The game's cross-script handles: the sim state (__G), the renderer, the menu and the other __ names main.js and the bundles share.
// On a dev host (localhost, 127.0.0.1, a .localhost or .local name, a LAN address, file:) HK is window, so every tool reads and drives them
// as before (tools/batting, tools/mechanics, the qa_ scripts, the gate, the nightly). On any other host (the live site) HK is one private
// object, so a page script cannot read the ball (__G.S) and time a touch on a ranked Daily (docs/flicco-teardown.md, Avoid item 8).
// main.js (a plain script) takes the same object with window.__ssHooks() and then removes that taker. Two names stay on window everywhere:
// __sceneReady (a yes/no; the phone baseline waits for it on the live site) and __r3info (draw counts for the ?perf=1 overlay).
export const devHost = h => /^(localhost|127(\.\d+){3}|\[::1\]|::1|[\w.-]+\.localhost|[\w.-]+\.local|10(\.\d+){3}|192\.168(\.\d+){2}|172\.(1[6-9]|2\d|3[01])(\.\d+){2})$/.test(h || '');
const W = typeof window !== 'undefined' && typeof location !== 'undefined' ? window : null;
export const DEV = !W || location.protocol === 'file:' || devHost(location.hostname);
// in Node (the unit tests) a test can set globalThis.window after the imports, so HK follows whatever window is when it is read
const live = () => (typeof window !== 'undefined' ? window : globalThis);
export const HK = !W ? new Proxy({}, { get: (_, k) => live()[k], set: (_, k, v) => { live()[k] = v; return true; }, has: (_, k) => k in live(), deleteProperty: (_, k) => delete live()[k] })
  : W.__ssHooks ? W.__ssHooks() : DEV ? W : {};
if (W && !W.__ssHooks) W.__ssHooks = () => HK;
