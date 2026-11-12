// In-game performance HUD: ?perf=1 → fps, frame-time p50/p95, draw calls, tris, textures, heap.
// Auto-installs from buildStadium when the query is present; also export installPerfOverlay(renderer).
import { HK } from '../hooks.js'; // the shared __ handles: window on a dev host, private on the live site

let installed = false;

export function installPerfOverlay(renderer) {
  if (installed || typeof document === 'undefined') return null;
  if (typeof location !== 'undefined' && !new URLSearchParams(location.search).has('perf')) return null;
  installed = true;

  const el = document.createElement('div');
  el.id = 'ss-perf';
  el.style.cssText = [
    'position:fixed', 'left:8px', 'bottom:8px', 'z-index:9999',
    'font:11px/1.35 ui-monospace,SFMono-Regular,Menlo,monospace',
    'color:#F2EBE8', 'background:rgba(10,8,5,.82)', 'padding:8px 10px',
    'border-radius:6px', 'border:1px solid rgba(245,197,99,.35)',
    'pointer-events:none', 'white-space:pre', 'min-width:200px'
  ].join(';');
  document.body.appendChild(el);

  const times = [];
  let last = performance.now(), frames = 0, acc = 0;

  function tick(now) {
    const dt = now - last; last = now;
    times.push(dt); if (times.length > 120) times.shift();
    frames++; acc += dt;
    if (acc >= 250) {
      const sorted = times.slice().sort((a, b) => a - b);
      const p = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))] || 0;
      const info = renderer.info;
      const heap = (performance.memory && performance.memory.usedJSHeapSize)
        ? `${(performance.memory.usedJSHeapSize / 1048576).toFixed(1)} MB` : '—';
      const fps = frames / (acc / 1000);
      el.textContent = [
        `FPS  ${fps.toFixed(1)}`,
        `ft   p50 ${p(0.5).toFixed(1)}  p95 ${p(0.95).toFixed(1)}  p99 ${p(0.99).toFixed(1)} ms`,
        `draw ${info.render.calls}   tris ${(info.render.triangles / 1000).toFixed(1)}k`,
        `tex  ${info.memory.textures}   geom ${info.memory.geometries}`,
        `heap ${heap}`
      ].join('\n');
      // expose for capture scripts
      HK.__PERF = {
        fps: +fps.toFixed(1),
        p50: +p(0.5).toFixed(2),
        p95: +p(0.95).toFixed(2),
        p99: +p(0.99).toFixed(2),
        drawCalls: info.render.calls,
        triangles: info.render.triangles,
        textures: info.memory.textures,
        geometries: info.memory.geometries
      };
      frames = 0; acc = 0;
    }
    requestAnimationFrame(tick);
  }
  // reset render info each frame so calls reflect one frame — hook after render via onAfterRender on scene is awkward;
  // instead sample whatever the last render left in info (app resets or accumulates). Force autoReset.
  renderer.info.autoReset = true;
  requestAnimationFrame(tick);
  return el;
}

/** One-shot snapshot after a render (for capture scripts). */
export function readPerf(renderer) {
  const info = renderer.info;
  return {
    drawCalls: info.render.calls,
    triangles: info.render.triangles,
    textures: info.memory.textures,
    geometries: info.memory.geometries
  };
}
