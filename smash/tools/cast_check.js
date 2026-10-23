// Scripted cast checks (smash/CAST.md) in the browser, on a local server: await import('./tools/cast_check.js') from /smash/.
// window.cast.hold(opp, surface)  starts a match and pauses it at the first point, so the opponent stands still
// window.cast.face(dist, h)        a close camera on the opponent's face; window.cast.off() gives the game camera back
// window.cast.react(kind)          plays a reaction: 'win', 'error' or 'winner' (as after a point), then you take screenshots
// window.cast.info()               the opponent's item (kind, triangles, draw calls) and the frame's draw calls and triangles
const wait = ms => new Promise(r => setTimeout(r, ms));
const C = window.SMASH_CFG;
async function ready() { await window.SmashLoad3D(); for (let i = 0; i < 100 && !window.SmashR3.ready; i++) await wait(100); }
const cast = {
  async hold(opp, surface = 'hard') {
    await ready(); const G = window.__smash;
    window.SmashR3.noLook = true; // a server looks down at the ball it bounces; for a face check the head stays level
    G.api.startMatch({ mode: 'match', opp, surface, format: 'set' }); await wait(150); G.paused = true;
  },
  face(dist = 1.5, h = 1.62, side = 0, lookH = 1.52, fov = 35) {
    window.SmashR3.camHook = (cam, P) => { const pl = P.O, p = pl.holder.position, fx = 0, fz = p.z < 0 ? 1 : -1; // from the net side: the opponent faces the net between points
      cam.position.set(p.x + fx * dist + fz * side, h, p.z + fz * dist - fx * side); cam.up.set(0, 1, 0); cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(p.x, lookH, p.z); };
  },
  off() { window.SmashR3.camHook = null; window.SmashR3.noLook = false; },
  react(kind = 'win') { // the sim is paused, so the reaction plays on the real clock (the renderer times reactions on it)
    const G = window.__smash, how = kind === 'win' ? 'winner' : kind === 'error' ? 'out' : 'winner';
    G.vis.mood.O = { v: kind === 'win' ? 1 : -1, t0: performance.now(), how };
    G.vis.mood.H = { v: kind === 'win' ? -1 : 1, t0: performance.now(), how };
  },
  info() { const R = window.SmashR3, s = R.stats(); return { opp: window.__smash.cur.opp, calls: s.calls, tris: s.tris, item: s.item }; },
  opps: Object.keys(C.opponents).filter(k => !C.opponents[k].machine)
};
window.cast = cast;
export default cast;
