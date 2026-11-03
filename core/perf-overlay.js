// MM Studios phone-test overlay: load, frame rate, heat, memory and touch numbers on a real phone, and a plain-text report to
// copy and paste. Loaded only by the one-line hook in each game's index.html when the URL has ?perf=1, so a normal visit never
// downloads it and gets no listeners. It sends nothing anywhere: the only request is a read of /build.json for the build stamp.
// The hook is a synchronous document.write in the head, so this file runs before the game's scripts and can see the first frame,
// the WebGL canvas and the AudioContext. The checklist for Nelson is docs/phone-test.md in ~/MM Studios.
(function () {
  'use strict';
  if (window.__mmsPerf) return;
  const now = () => performance.now();
  const P = window.__mmsPerf = {
    t0: now(), firstDraw: null, loadLongTasks: 0, gl: null, audio: [], frames: [], buckets: [], longTasks: 0, longTaskMs: 0, longFrames: 0, hitches: 0,
    touches: [], firstTouch: null, downs: 0, cancels: 0, drill: null, build: null, hiddenMs: 0
  };
  const r0 = x => x == null || !isFinite(x) ? 'n/a' : String(Math.round(x));
  const r1 = x => x == null || !isFinite(x) ? 'n/a' : (Math.round(x * 10) / 10).toFixed(1);
  const pct = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
  const median = a => pct(a, 0.5);

  // ---------- the WebGL canvas and the first frame ----------
  // getContext is wrapped for the whole session (the games call it a few times at load); the draw calls are wrapped only until
  // the first draw on a canvas that is in the page, then the originals go back, so play pays nothing for it.
  const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type) {
    const c = gc.apply(this, arguments);
    if (c && /webgl/.test(type) && !P.gl) P.gl = c; // the first one may be a throwaway feature check; drawCheck swaps to the one that draws
    return c;
  };
  const DRAWS = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'], saved = [];
  for (const K of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) if (K) for (const n of DRAWS) {
    const f = K.prototype[n]; if (!f) continue;
    saved.push([K, n, f]);
    K.prototype[n] = function () {
      if (P.firstDraw == null && this.canvas && this.canvas.isConnected) { P.firstDraw = now(); P.gl = this; restoreDraws(); }
      return f.apply(this, arguments);
    };
  }
  function restoreDraws() { for (const [K, n, f] of saved) K.prototype[n] = f; }

  // the AudioContext, to see whether sound unlocked after the first tap
  for (const name of ['AudioContext', 'webkitAudioContext']) {
    const AC = window[name]; if (!AC) continue;
    try { window[name] = class extends AC { constructor(...a) { super(...a); P.audio.push(this); } }; } catch (e) { /* leave it */ }
  }

  // long tasks (Chrome and Android only; Safari has no long-task API, so long frames below stand in for it)
  if (window.PerformanceObserver && (PerformanceObserver.supportedEntryTypes || []).includes('longtask')) {
    new PerformanceObserver(l => { for (const e of l.getEntries()) { if (P.firstDraw == null || e.startTime < P.firstDraw) P.loadLongTasks++; else { P.longTasks++; P.longTaskMs += e.duration; } } }).observe({ type: 'longtask', buffered: true });
  } else P.longTasks = null;

  // ---------- frames ----------
  // P.frames holds [time, frame ms] for the last 10 s. A 30 s bucket keeps the session trend (the heat check).
  // A gap over 1 s with the page hidden is a pause, not a frame.
  let prev = 0, hiddenAt = null, bucket = { t: now(), n: 0, ms: 0, d: [] };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = now(); else if (hiddenAt != null) { P.hiddenMs += now() - hiddenAt; hiddenAt = null; prev = 0; }
  });
  function frame(t) {
    const n = now();
    if (prev && !document.hidden) {
      const d = n - prev;
      if (d < 1000) {
        P.frames.push([n, d]); bucket.n++; bucket.ms += d; bucket.d.push(d);
        if (P.firstDraw != null && d > 50) P.longFrames++; // the counts start at the first 3D frame: load stalls are in the Load line
        if (P.firstDraw != null && d > 250) P.hitches++;
      }
    }
    prev = n;
    while (P.frames.length && P.frames[0][0] < n - 10000) P.frames.shift();
    if (n - bucket.t >= 30000) {
      if (bucket.ms > 5000) P.buckets.push({ fps: 1000 * bucket.n / bucket.ms, p95: pct(bucket.d, 0.95) });
      bucket = { t: n, n: 0, ms: 0, d: [] };
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function last10() {
    const d = P.frames.map(f => f[1]), ms = d.reduce((a, b) => a + b, 0);
    return { fps: ms ? 1000 * d.length / ms : null, p95: pct(d, 0.95), worst: d.length ? Math.max(...d) : null, long: d.filter(x => x > 50).length };
  }
  function heat() {
    const b = P.buckets; if (b.length < 4) return null; // needs 2 min: one minute at each end
    const first = (b[0].fps + b[1].fps) / 2, lastm = (b[b.length - 1].fps + b[b.length - 2].fps) / 2, drop = (first - lastm) / first;
    return { first, last: lastm, drop };
  }

  // ---------- touch: pointerdown to the next rendered frame ----------
  // The frame's rAF callbacks run, the game draws, then a MessageChannel task runs after that frame: the time from the touch
  // (event.timeStamp, when the browser got it) to that task is the touch-to-frame delay.
  const afterFrame = cb => requestAnimationFrame(() => { const mc = new MessageChannel(); mc.port1.onmessage = cb; mc.port2.postMessage(0); });
  function touchStart(e) {
    const n = now(), ts = e.timeStamp > 0 && e.timeStamp <= n && e.timeStamp > n - 1000 ? e.timeStamp : n;
    afterFrame(() => { const d = now() - ts; if (P.firstTouch == null) P.firstTouch = d; else P.touches.push(d); if (P.touches.length > 2000) P.touches.shift(); }); // the first touch starts the audio, a one-time cost: kept apart
  }
  window.addEventListener('pointerdown', e => { P.downs++; touchStart(e); }, { capture: true, passive: true });
  window.addEventListener('pointercancel', () => { P.cancels++; }, { capture: true, passive: true });

  // ---------- facts about the device and the page ----------
  function safeArea() {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.appendChild(d); const s = getComputedStyle(d), v = k => parseFloat(s['padding' + k]) || 0;
    const r = { t: v('Top'), r: v('Right'), b: v('Bottom'), l: v('Left') }; d.remove(); return r;
  }
  function gpu() {
    const gl = P.gl; if (!gl) return 'n/a';
    try { const x = gl.getExtension('WEBGL_debug_renderer_info'); return String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch (e) { return 'n/a'; }
  }
  function device() {
    const ua = navigator.userAgent, m = s => (ua.match(s) || [])[1];
    let os = m(/OS (\d+[_.]\d+)/) ? 'iOS ' + m(/OS (\d+[_.]\d+)/).replace('_', '.') : m(/Android (\d+(\.\d+)?)/) ? 'Android ' + m(/Android (\d+(\.\d+)?)/) : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : 'other';
    if (os === 'macOS' && navigator.maxTouchPoints > 1) os = 'iPadOS';
    const model = m(/Android [\d.]+; ([^;)]+)/) || (/iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || os === 'iPadOS' ? 'iPad' : '');
    const br = /CriOS\/(\d+)/.test(ua) ? 'Chrome ' + m(/CriOS\/(\d+)/) : /FxiOS\/(\d+)/.test(ua) ? 'Firefox ' + m(/FxiOS\/(\d+)/) : /SamsungBrowser\/(\d+)/.test(ua) ? 'Samsung ' + m(/SamsungBrowser\/(\d+)/)
      : /Chrome\/(\d+)/.test(ua) ? 'Chrome ' + m(/Chrome\/(\d+)/) : /Version\/([\d.]+).*Safari/.test(ua) ? 'Safari ' + m(/Version\/([\d.]+)/) : 'other';
    return { os, model, br };
  }
  function game() {
    const p = location.pathname;
    return /\/smash\//.test(p) ? 'Scout Smash' : /\/sixes\//.test(p) ? 'Scout Sixes' : /\/(swing|golf-v3)\//.test(p) ? 'Scout Swing' : document.title || p;
  }
  function render() {
    const gl = P.gl; if (!gl || !gl.canvas) return null;
    const c = gl.canvas, cw = c.clientWidth || 0, ch = c.clientHeight || 0;
    let calls = null, tris = null;
    try { const i = window.SmashR3 && window.SmashR3.ready ? window.SmashR3.stats() : window.__r3info ? window.__r3info() : null; if (i) { calls = i.calls; tris = i.tris; } } catch (e) { /* not ready */ }
    return { w: gl.drawingBufferWidth, h: gl.drawingBufferHeight, cw, ch, ratio: cw ? gl.drawingBufferWidth / cw : null, calls, tris };
  }
  function load() {
    const nav = performance.getEntriesByType('navigation')[0] || {}, res = performance.getEntriesByType('resource');
    let net = 0, size = 0, cached = 0; // net: bytes over the network (Chrome); size: the files' encoded size (every browser)
    for (const r of [nav, ...res]) { net += r.transferSize || 0; size += r.encodedBodySize || 0; if (r.transferSize === 0 && r.encodedBodySize > 0) cached++; }
    const netKnown = net > size / 10; // Safari reports transferSize 0 for most files: then the network figure is unknown
    return { first: P.firstDraw, dom: nav.domContentLoadedEventEnd || null, load: nav.loadEventEnd || null, mb: size / 1048576, net: netKnown ? net / 1048576 : null, files: res.length, cached: netKnown ? cached : null };
  }
  function heap() {
    const m = performance.memory; return m ? { used: m.usedJSHeapSize / 1048576, limit: m.jsHeapSizeLimit / 1048576 } : null;
  }
  function audioState() {
    if (!P.audio.length) return 'no context yet (tap once)';
    const s = P.audio.map(a => a.state); return s.includes('running') ? 'running' : s[0];
  }
  async function buildStamp() {
    if (P.build) return P.build;
    try { const r = await fetch('/build.json', { cache: 'no-store' }); if (r.ok) { const j = await r.json(); P.build = j.commit + ' (' + String(j.built || '').slice(0, 16) + ')'; } } catch (e) { /* offline or local */ }
    if (!P.build) try { const k = (await caches.keys()).find(x => /^(smash|sixes)-[0-9a-f]{7}/.test(x)); if (k) P.build = k.split('-')[1] + ' (from the offline cache)'; } catch (e) { /* no caches */ }
    if (!P.build && window.SS_VERSION) P.build = window.SS_VERSION;
    return P.build || 'dev';
  }
  buildStamp();
  P.report = report; // for scripted runs (tools/phone-baseline.mjs)

  // ---------- the report ----------
  function report() {
    const d = device(), l = load(), f = last10(), h = heat(), r = render(), m = heap(), sa = safeArea(), tt = P.touches;
    const mins = (now() - (P.firstDraw || P.t0) - P.hiddenMs) / 60000, sessFrames = P.buckets.length ? P.buckets.reduce((a, b) => a + b.fps, 0) / P.buckets.length : f.fps;
    const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
    const lines = [
      'MM Studios phone test',
      `Game: ${game()} | build ${P.build || 'dev'} | ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`,
      `Device: ${[d.model, d.os].filter(Boolean).join(', ')} | ${d.br} | screen ${screen.width}x${screen.height} @${devicePixelRatio}x | cores ${navigator.hardwareConcurrency || 'n/a'} | memory ${navigator.deviceMemory ? navigator.deviceMemory + ' GB' : 'n/a'} | GPU ${gpu()}`,
      `Page: ${standalone ? 'home-screen app' : 'browser tab'} | ${innerWidth > innerHeight ? 'landscape' : 'portrait'} ${innerWidth}x${innerHeight} | safe area T${sa.t} B${sa.b} L${sa.l} R${sa.r} | offline worker ${navigator.serviceWorker && navigator.serviceWorker.controller ? 'on' : 'off'} | audio ${audioState()}`,
      `Load: first 3D frame ${r0(l.first)} ms | long tasks before it ${P.longTasks == null ? 'n/a' : P.loadLongTasks} | DOM ready ${r0(l.dom)} ms | load ${r0(l.load)} ms | files ${r1(l.mb)} MB in ${l.files} (network ${l.net == null ? 'n/a' : r1(l.net) + ' MB, ' + l.cached + ' from cache'})`,
      `Frames, last 10 s: ${r1(f.fps)} fps | p95 ${r1(f.p95)} ms | worst ${r0(f.worst)} ms | frames over 50 ms ${f.long}`,
      `Since the first 3D frame: ${r1(mins)} min | ${r1(sessFrames)} fps | frames over 50 ms ${P.longFrames} | hitches over 250 ms ${P.hitches} | long tasks ${P.longTasks == null ? 'n/a (Safari)' : P.longTasks + ' (' + r0(P.longTaskMs) + ' ms)'}`,
      `FPS every 30 s: ${P.buckets.length ? P.buckets.map(b => r0(b.fps)).join(' ') : 'n/a (play 30 s)'}`,
      `Heat: ${h ? `first min ${r0(h.first)} fps, last min ${r0(h.last)} fps, ${h.drop >= 0 ? '-' : '+'}${r0(Math.abs(h.drop) * 100)}%${h.drop > 0.15 ? ' (throttling likely)' : ''}` : 'n/a (play 2 min)'}`,
      `Render: pixel ratio ${r ? r1(r.ratio) : 'n/a'} (device ${devicePixelRatio}) | draw ${r ? r.w + 'x' + r.h : 'n/a'} | CSS ${r ? r.cw + 'x' + r.ch : 'n/a'} | draw calls ${r && r.calls != null ? r.calls : 'n/a'} | triangles ${r && r.tris != null ? r1(r.tris / 1000) + 'k' : 'n/a'}`,
      `Memory: JS heap ${m ? r0(m.used) + ' MB of ' + r0(m.limit) + ' MB' : 'n/a (Safari)'}`,
      `Touch: ${P.downs} touches | first touch to frame ${r0(P.firstTouch)} ms | then median ${r0(median(tt))} ms, p95 ${r0(pct(tt, 0.95))} ms, max ${tt.length ? r0(Math.max(...tt)) : 'n/a'} ms | cancelled by the system ${P.cancels}`,
      `Drill: ${P.drill ? drillLine(P.drill) : 'not run'}`
    ];
    return lines.join('\n');
  }

  // ---------- the swipe drill ----------
  // 12 prompts on a full-screen layer that keeps the touches from the game. Each prompt names a direction and a zone; four sit
  // on the bottom edge (the iPhone home bar) and two on the left edge (the browser's back swipe), where the system can take a
  // touch from the game. Per prompt: ok, missed (no swipe in 4 s), wrong (another direction), doubled (two swipes for one
  // prompt), cancelled (pointercancel: the system took the touch).
  const PROMPTS = [['up', 'mid'], ['left', 'mid'], ['right', 'mid'], ['down', 'mid'], ['up', 'bottom'], ['right', 'bottom'], ['up', 'mid'], ['left', 'bottom'],
    ['right', 'left edge'], ['up', 'bottom'], ['right', 'left edge'], ['left', 'mid']];
  function drillLine(D) {
    const c = k => D.res.filter(x => x.r === k).length, edge = D.res.filter(x => x.r !== 'ok' && x.zone !== 'mid').length;
    return `${D.res.length} prompts | ok ${c('ok')} | missed ${c('missed')} | wrong ${c('wrong')} | doubled ${c('doubled')} | cancelled ${c('cancelled')}`
      + ` | faults on the edges ${edge} | moves per swipe ${r0(median(D.moves))} at ${r0(median(D.hz))} Hz`;
  }
  function drill() {
    const L = document.createElement('div'); L.id = 'mms-perf-drill';
    L.style.cssText = 'position:fixed;inset:0;z-index:2147483646;touch-action:none;background:rgba(10,8,5,.92);color:#F2EBE8;font:600 18px/1.3 Inter,system-ui,sans-serif;-webkit-user-select:none;user-select:none;text-transform:none;letter-spacing:normal';
    L.innerHTML = '<div id="mms-pd-zone" style="position:absolute;border:2px dashed rgba(255,84,8,.8);border-radius:12px"></div>'
      + '<div id="mms-pd-t" style="position:absolute;left:16px;right:16px;top:calc(env(safe-area-inset-top) + 16px);text-align:center"></div>'
      + '<button type="button" id="mms-pd-x" style="position:absolute;right:12px;top:calc(env(safe-area-inset-top) + 56px);min-height:44px;padding:0 16px;border-radius:22px;border:1px solid #F2EBE8;background:none;color:#F2EBE8;font:600 14px Inter,system-ui;text-transform:none">Stop</button>';
    document.body.appendChild(L);
    const T = L.querySelector('#mms-pd-t'), Z = L.querySelector('#mms-pd-zone'), D = { res: [], moves: [], hz: [] };
    let i = -1, cur = null, timer = 0, gest = null;
    const zoneBox = z => z === 'bottom' ? 'left:10%;right:10%;bottom:0;height:16%' : z === 'left edge' ? 'left:0;width:22%;top:35%;height:30%' : 'left:15%;right:15%;top:35%;height:30%';
    function next() {
      clearTimeout(timer);
      if (cur) D.res.push(cur);
      if (++i >= PROMPTS.length) return finish();
      const [dir, zone] = PROMPTS[i];
      cur = { dir, zone, r: 'missed', n: 0 };
      Z.style.cssText = 'position:absolute;border:2px dashed rgba(255,84,8,.8);border-radius:12px;' + zoneBox(zone);
      T.dataset.n = i + 1; T.dataset.dir = dir;
      T.innerHTML = `${i + 1} of ${PROMPTS.length}<br><span style="font-size:32px">Swipe ${dir}</span><br><span style="font-size:14px;font-weight:400">${zone === 'mid' ? 'Start in the box' : zone === 'bottom' ? 'Start in the box at the bottom edge' : 'Start at the left edge'}</span>`;
      timer = setTimeout(next, 4000);
    }
    function finish() { P.drill = D; L.remove(); open(); }
    L.addEventListener('pointerdown', e => { if (e.target.id === 'mms-pd-x') return; gest = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, n: 0 }; }, { passive: true });
    L.addEventListener('pointermove', e => { if (gest && e.pointerId === gest.id) gest.n += e.getCoalescedEvents ? Math.max(1, e.getCoalescedEvents().length) : 1; }, { passive: true });
    L.addEventListener('pointercancel', e => { if (gest && e.pointerId === gest.id && cur) { cur.r = 'cancelled'; gest = null; setTimeout(next, 300); } }, { passive: true });
    L.addEventListener('pointerup', e => {
      if (!gest || e.pointerId !== gest.id || !cur) return;
      const dx = e.clientX - gest.x, dy = e.clientY - gest.y, len = Math.hypot(dx, dy), dt = Math.max(1, e.timeStamp - gest.t), g = gest; gest = null;
      if (len < 30) return; // a tap, not a swipe
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      D.moves.push(g.n); D.hz.push(1000 * g.n / dt);
      cur.n++;
      if (cur.n === 1) { cur.r = dir === cur.dir ? 'ok' : 'wrong'; cur.at = now(); clearTimeout(timer); timer = setTimeout(next, 450); } // waits 450 ms to catch a doubled swipe
      else if (now() - cur.at < 450) cur.r = 'doubled';
    }, { passive: true });
    L.querySelector('#mms-pd-x').addEventListener('pointerup', () => { clearTimeout(timer); cur = null; P.drill = D.res.length ? D : P.drill; L.remove(); open(); });
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'click']) L.addEventListener(t, ev => ev.stopPropagation()); // the game never sees the drill
    close(); next();
  }

  // ---------- the panel ----------
  // A small chip on the right edge, 33% down, shows the frame rate: clear of the games' HUD buttons at the top, their pads at the
  // bottom and the Swing green read (at 42% it covered the read label). Drag it to move it (until the page reloads); a tap opens the panel. Only the chip and the panel take touches.
  let chip, panel, spark, txt, updT = 0;
  const css = 'position:fixed;z-index:2147483645;font:12px/1.35 Inter,system-ui,sans-serif;color:#F2EBE8;background:rgba(10,8,5,.88);border:1px solid rgba(242,235,232,.3);-webkit-user-select:none;user-select:none;text-transform:none;letter-spacing:normal';
  function build() {
    // ?perf also starts Sixes's own older perf box (sixes/prototype/src/venues/perf.js, bottom left), which covers the footwork pad:
    // hidden here, and its draw calls and triangles are in this report
    const st = document.createElement('style'); st.textContent = '#ss-perf{display:none!important}'; document.head.appendChild(st);
    chip = document.createElement('button'); chip.type = 'button'; chip.id = 'mms-perf-chip';
    chip.style.cssText = css + ';right:calc(env(safe-area-inset-right) + 4px);top:33%;touch-action:none;min-width:64px;min-height:32px;padding:4px 8px;border-radius:16px;font-weight:600;font-variant-numeric:tabular-nums';
    chip.textContent = 'perf';
    let drag = null;
    chip.addEventListener('pointerdown', e => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY, r: chip.getBoundingClientRect() }; chip.setPointerCapture(e.pointerId); });
    chip.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!chip.moved && Math.hypot(dx, dy) < 8) return;
      chip.moved = true; chip.style.right = 'auto';
      chip.style.left = Math.max(0, Math.min(innerWidth - drag.r.width, drag.r.left + dx)) + 'px'; chip.style.top = Math.max(0, Math.min(innerHeight - drag.r.height, drag.r.top + dy)) + 'px';
    });
    chip.addEventListener('pointerup', () => { drag = null; if (!chip.moved) open(); chip.moved = false; });
    panel = document.createElement('div'); panel.id = 'mms-perf-panel'; panel.hidden = true;
    panel.style.cssText = css + ';left:calc(env(safe-area-inset-left) + 8px);right:calc(env(safe-area-inset-right) + 8px);top:calc(env(safe-area-inset-top) + 8px);max-height:calc(100% - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 16px);overflow:auto;padding:12px;border-radius:12px';
    const btn = (id, label, main) => `<button type="button" id="${id}" style="min-height:44px;padding:0 14px;margin:8px 8px 0 0;border-radius:22px;font:600 14px Inter,system-ui;text-transform:none;letter-spacing:normal;${main ? 'background:#FF5408;color:#0A0805;border:0' : 'background:none;color:#F2EBE8;border:1px solid rgba(242,235,232,.5)'}">${label}</button>`;
    panel.innerHTML = '<div style="font-weight:700;font-size:14px;margin-bottom:6px">Phone test</div>'
      + '<canvas id="mms-perf-spark" width="300" height="48" style="width:100%;height:48px;display:block;margin-bottom:6px"></canvas>'
      + '<pre id="mms-perf-txt" style="margin:0;white-space:pre-wrap;font:11px/1.4 ui-monospace,Menlo,monospace;-webkit-user-select:text;user-select:text"></pre>'
      + btn('mms-perf-copy', 'Copy report', true) + btn('mms-perf-drillb', 'Swipe drill') + btn('mms-perf-close', 'Close');
    document.body.append(chip, panel);
    spark = panel.querySelector('#mms-perf-spark'); txt = panel.querySelector('#mms-perf-txt');
    const onTap = (sel, fn) => panel.querySelector(sel).addEventListener('pointerup', e => fn(e.currentTarget));
    onTap('#mms-perf-close', close); onTap('#mms-perf-drillb', drill); onTap('#mms-perf-copy', copy);
    for (const el of [chip, panel]) for (const t of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'click', 'keydown']) el.addEventListener(t, ev => ev.stopPropagation()); // the game never sees a tap on the overlay
    setInterval(tick, 500);
  }
  function open() { chip.hidden = true; panel.hidden = false; tick(); }
  function close() { panel.hidden = true; chip.hidden = false; }
  // Safari allows a clipboard write only inside the tap itself: no await before writeText (the build stamp is read at load)
  function copy(b) {
    const s = report(); txt.textContent = s;
    const done = ok => { b.textContent = ok ? 'Copied' : 'Select the text above'; setTimeout(() => { b.textContent = 'Copy report'; }, 2500); };
    const legacy = () => {
      const ta = document.createElement('textarea'); ta.value = s; ta.readOnly = true; ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
      document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, s.length);
      let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* no */ } ta.remove(); return ok;
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s).then(() => done(true), () => done(legacy()));
    else done(legacy());
  }
  function tick() {
    const f = last10();
    chip.textContent = f.fps ? r0(f.fps) + ' fps' : 'perf';
    chip.style.borderColor = f.fps && f.fps < 45 ? '#FF5408' : 'rgba(242,235,232,.3)';
    if (panel.hidden) return;
    if (++updT % 2) txt.textContent = report(); // once a second
    drawSpark();
  }
  // the FPS trend: one bar per 30 s of the session, then the last 10 s as a thin line on the right
  function drawSpark() {
    const c = spark.getContext('2d'), W = spark.width, H = spark.height, b = P.buckets;
    c.clearRect(0, 0, W, H);
    c.strokeStyle = 'rgba(242,235,232,.25)'; c.beginPath(); for (const v of [30, 60]) { const y = H - H * v / 66; c.moveTo(0, y); c.lineTo(W, y); } c.stroke();
    const n = Math.max(20, b.length), bw = (W - 64) / n;
    b.forEach((x, i) => { const h = H * Math.min(66, x.fps) / 66; c.fillStyle = x.fps < 45 ? 'rgba(255,84,8,.75)' : 'rgba(242,235,232,.35)'; c.fillRect(i * bw + 2, H - h, Math.max(2, bw - 4), h); });
    const fr = P.frames, x0 = W - 56;
    c.strokeStyle = '#FF5408'; c.beginPath();
    fr.forEach((f, i) => { const x = x0 + 56 * i / Math.max(1, fr.length - 1), y = H - H * Math.min(66, 1000 / f[1]) / 66; if (i) c.lineTo(x, y); else c.moveTo(x, y); });
    c.stroke();
  }
  if (document.body) build(); else document.addEventListener('DOMContentLoaded', build);
})();
