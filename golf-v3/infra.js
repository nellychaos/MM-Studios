// Scout Swing infra (QA/perf stream). Classic script, runs before the game modules.
// 1) lowfx auto-detect for weak devices (software GL, low memory, or a slow first session), via the URL flag the engine already reads.
// 2) API reachability: if the API answered 5xx/unreachable recently, boot with ?noapi so the game skips network calls silently.
// 3) WebGL context loss: a calm "tap to resume" overlay instead of a frozen black canvas.
// Overrides: ?lowfx=0 forces full effects; ?noapi=0 forces the API.
(function () { try {
  var q = new URLSearchParams(location.search), ls = window.localStorage, ss = window.sessionStorage, ch = false;
  var get = function (s, k) { try { return s.getItem(k); } catch (e) { return null; } }, set = function (s, k, v) { try { s.setItem(k, v); } catch (e) {} };
  // ---- lowfx auto-detect
  var reason = '';
  if (!q.has('lowfx')) {
    var nav = navigator, mem = nav.deviceMemory || 8, cores = nav.hardwareConcurrency || 8;
    if (mem <= 2) reason = 'memory';
    else if (cores <= 2) reason = 'cores';
    else if (nav.connection && nav.connection.saveData) reason = 'savedata';
    else if (get(ls, 'ss.autolowfx') === '1') reason = 'slowframes';
    else { try {
      var c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) reason = 'nogl'; else {
        var ext = gl.getExtension('WEBGL_debug_renderer_info'), r = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
        if (/swiftshader|llvmpipe|softpipe|software|mali-4|mali-t[67]|adreno \(tm\) [34]\d\d|powervr sgx/i.test(r)) reason = 'gpu';
        var lc = gl.getExtension('WEBGL_lose_context'); if (lc) lc.loseContext();
      }
    } catch (e) {} }
    if (reason) { q.set('lowfx', '1'); ch = true; }
  }
  window.__ssLowfxAuto = reason;
  // ---- API fallback: remembered for 10 minutes per tab session
  var bad = +get(ss, 'ss.apiDown') || 0;
  if (!q.has('noapi') && bad && Date.now() - bad < 600000) { q.set('noapi', '1'); ch = true; window.__ssApiDown = true; }
  if (q.get('noapi') === '0') { q.delete('noapi'); ch = true; }
  if (q.get('lowfx') === '0') { /* explicit full fx: engine's /lowfx=1/ test fails, leave it */ }
  if (ch) history.replaceState(history.state, '', location.pathname + (q.toString() ? '?' + q.toString() : '') + location.hash);
  if (!q.has('noapi')) {
    var ctl = window.AbortController ? new AbortController() : null; setTimeout(function () { if (ctl) ctl.abort(); }, 4000);
    fetch('/api/v1/health', { cache: 'no-store', signal: ctl && ctl.signal }).then(function (r) { if (r.status >= 500) set(ss, 'ss.apiDown', String(Date.now())); else ss.removeItem('ss.apiDown'); })
      .catch(function () { set(ss, 'ss.apiDown', String(Date.now())); });
  }
  // ---- slow-frame watchdog: if the first 8s of rendering run under ~22 fps, use lite graphics next time (not mid-round)
  if (!q.has('lowfx')) {
    var n = 0, t0 = 0, long = 0, last = 0;
    var tick = function (t) { if (!t0) { t0 = last = t; } else { if (t - last > 45) long++; n++; last = t; }
      if (t - t0 < 8000 || n < 30) { if (n < 2000) requestAnimationFrame(tick); return; }
      if (long / n > 0.5) set(ls, 'ss.autolowfx', '1'); };
    addEventListener('load', function () { setTimeout(function () { requestAnimationFrame(tick); }, 3000); });
  }
  // ---- WebGL context loss
  var shown = null;
  document.addEventListener('webglcontextlost', function (e) { e.preventDefault(); if (shown) return;
    shown = document.createElement('div'); shown.id = 'ss-ctxlost';
    shown.setAttribute('style', 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:12px;background:rgba(10,8,5,.92);color:#F3EAD8;font:600 18px Inter,system-ui,sans-serif;text-align:center;padding:24px');
    shown.innerHTML = '<div>Graphics paused</div><div style="font-weight:400;font-size:14px;opacity:.75">Tap to reload the game.</div>';
    shown.addEventListener('click', function () { location.reload(); });
    document.body.appendChild(shown);
  }, true);
  document.addEventListener('webglcontextrestored', function () { location.reload(); }, true);
} catch (e) {} })();
// ---- loading screen with progress (removed once the 3D stage has drawn and the swing clips are in, or after 20s)
(function () { try {
  if (/[?&]noloader/.test(location.search)) return;
  var EXP = { 'three.module.min.js': 173, 'game.js': 26, 'world.js': 25, 'decor.js': 14, 'GLTFLoader.js': 25, 'scout_lod1.glb': 95, 'scout_clips.mo.glb': 330, 'meshopt_decoder.module.js': 8, 'holes.js': 16, 'sim.js': 13 }, tot = 0, k;
  for (k in EXP) tot += EXP[k];
  var el = document.createElement('div'); el.id = 'ss-load';
  el.setAttribute('style', 'position:fixed;inset:0;z-index:9999;background:#0A0805;color:#F3EAD8;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;transition:opacity .35s;font:600 14px Inter,system-ui,sans-serif');
  el.innerHTML = '<div style="font:400 44px \'Instrument Serif\',Georgia,serif">Scout <em style="color:#FF5408">Swing</em></div><div style="width:180px;height:4px;border-radius:2px;background:rgba(243,234,216,.15);overflow:hidden"><div id="ss-load-bar" style="height:100%;width:4%;background:#FF5408;transition:width .2s"></div></div><div id="ss-load-tip" style="opacity:.6;font-weight:400">Mowing the fairways…</div>';
  var mount = function () { (document.body || document.documentElement).appendChild(el); };
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
  var got = {}, done = false, t0 = Date.now();
  var pct = function () { var s = 0; for (var n in got) s += got[n]; return Math.min(0.97, s / tot); };
  var finish = function () { if (done) return; done = true; var b = document.getElementById('ss-load-bar'); if (b) b.style.width = '100%';
    setTimeout(function () { el.style.opacity = '0'; el.style.pointerEvents = 'none'; setTimeout(function () { el.remove(); }, 400); }, 120);
    window.__ssLoadMs = Date.now() - t0; };
  window.__ssLoaded = finish;
  var poll = setInterval(function () {
    try { performance.getEntriesByType('resource').forEach(function (e) { var n = e.name.split('/').pop().split('?')[0]; if (EXP[n] && !got[n]) got[n] = EXP[n]; }); } catch (e) {}
    var b = document.getElementById('ss-load-bar'); if (b) b.style.width = Math.max(4, pct() * 100) + '%';
    var cv = document.querySelector('#stage canvas');
    if ((cv && (got['scout_clips.mo.glb'] || window.__scoutClips) && document.readyState === 'complete') || Date.now() - t0 > 20000) { clearInterval(poll); requestAnimationFrame(function () { requestAnimationFrame(finish); }); }
  }, 100);
} catch (e) {} })();
