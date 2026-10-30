// MM Studios infra: the device and network safety net. A classic script that every game loads first, before its own code and
// before the rest of the core. From Scout Swing (golf-v3/infra.js), shared since 2026-10-29. Global MMStudiosInfra.
//
// 1. Lite graphics: weak devices get lighter effects (MMStudiosInfra.lite, and the class mms-lite on <html>). Low memory, two
//    cores or fewer, Save-Data, no WebGL, a software or old GPU, or a slow-frame watchdog from an earlier visit (over half of the
//    frames over 45 ms in the first 8 s of play: the next load is lite, for 14 days). ?lowfx=1 forces lite, ?lowfx=0 forces full.
// 2. API health: /api/v1/health is probed once per load. After a 5xx or no answer, the next loads in this tab for 10 minutes
//    act as offline (MMStudiosInfra.noApi): core connect() sends no requests, and a ranked result waits in the outbox as it does
//    offline, so it reaches the board later. ?noapi forces it, ?noapi=0 forces the API.
// 3. WebGL context loss: a calm "Graphics paused" screen instead of a frozen black canvas; tap to reload.
// 4. The loader: a full-screen loading screen with a progress bar, until the game says it is ready (or the cap). ?noloader skips it.
// 5. MMStudiosInfra.warm(renderer, scene, camera): compile every shader in a scene before it is needed, hidden objects too.
//
// The game sets window.MMS_INFRA before this script, for example:
//   window.MMS_INFRA = { game: 'smash', loader: { title: 'Scout Smash', tip: 'Stringing the racquets', assets: { 'three.module.min.js': 170 }, ready: () => ... } };
// assets: file name -> its weight (KB over the wire) for the bar. ready: polled every 100 ms; or the game calls MMStudiosInfra.loaded().
// A game with its own boot screen gives loader: { el: 'its-id', bar: 'css selector of its bar' } and the core drives that one.
// api: false (a static build with no API) skips the probe. contextLoss: false keeps the game's own context-loss handling.
(function (root) {
  'use strict';
  var I = root.MMStudiosInfra = { version: '1.0.0', lite: false, liteReason: '', noApi: false, apiDown: false, webgl: null, gpu: '', loadMs: null,
    loaded: function () {}, warm: warm };
  if (typeof document === 'undefined') return;
  var cfg = root.MMS_INFRA || {}, q, nav = root.navigator || {};
  try { q = new URLSearchParams(location.search); } catch (e) { q = { get: function () { return null; }, has: function () { return false; } }; }
  var store = function (k) { try { return root[k]; } catch (e) { return null; } }, ls = store('localStorage'), ss = store('sessionStorage');
  var get = function (s, k) { try { return s ? s.getItem(k) : null; } catch (e) { return null; } };
  var set = function (s, k, v) { try { if (v == null) s.removeItem(k); else s.setItem(k, v); } catch (e) {} };
  var game = cfg.game || 'game', SLOW = 'mms.slowframes.' + game, DOWN = 'mms.apiDown';

  // ---- 1. lite graphics. The GPU probe also tells the game whether WebGL works and what the GPU is (one test context, released)
  try { var c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
    I.webgl = !!gl;
    if (gl) { var dbg = gl.getExtension('WEBGL_debug_renderer_info'); I.gpu = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
      var lc = gl.getExtension('WEBGL_lose_context'); if (lc) lc.loseContext(); }
  } catch (e) { I.webgl = false; }
  var lq = q.get('lowfx'), reason = '', mem = nav.deviceMemory || 8, cores = nav.hardwareConcurrency || 8, slow = +get(ls, SLOW) || 0;
  if (lq === '0') set(ls, SLOW, null);
  else if (lq !== null) reason = 'url';
  else if (mem <= 2) reason = 'memory';
  else if (cores <= 2) reason = 'cores';
  else if (nav.connection && nav.connection.saveData) reason = 'savedata';
  else if (!I.webgl) reason = 'nogl';
  else if (/swiftshader|llvmpipe|softpipe|software|mali-4|mali-t[67]|adreno \(tm\) [34]\d\d|powervr sgx/i.test(I.gpu)) reason = 'gpu';
  else if (slow && Date.now() - slow < 14 * 864e5) reason = 'slowframes';
  I.lite = !!reason; I.liteReason = reason;
  if (I.lite) document.documentElement.classList.add('mms-lite');
  // the watchdog: only on full graphics, only in a visible tab, never under automation (a test's slow first load must not
  // change the graphics of its next pages). Lite starts with the next load, never mid-game
  if (!I.lite && lq !== '0' && !nav.webdriver) {
    var n = 0, long = 0, t0 = 0, last = 0;
    var tick = function (t) { if (document.hidden) return; if (!t0) t0 = last = t; else { if (t - last > 45) long++; n++; last = t; }
      if (t - t0 < 8000 || n < 30) { if (n < 2000) requestAnimationFrame(tick); return; }
      if (long / n > 0.5) set(ls, SLOW, String(Date.now())); };
    addEventListener('load', function () { setTimeout(function () { requestAnimationFrame(tick); }, 3000); });
  }

  // ---- 2. API health
  var api = cfg.api === undefined ? '/api/v1' : cfg.api, nq = q.get('noapi'), down = +get(ss, DOWN) || 0;
  if (nq === '0') set(ss, DOWN, null);
  else if (nq !== null) I.noApi = true;
  else if (down && Date.now() - down < 600000) I.noApi = I.apiDown = true;
  if (api && !I.noApi && root.fetch) {
    var ctl = root.AbortController ? new AbortController() : null; setTimeout(function () { if (ctl) ctl.abort(); }, 8000); // core connect()'s own timeout
    fetch(String(api).replace(/\/$/, '') + '/health', { cache: 'no-store', signal: ctl && ctl.signal })
      .then(function (r) { set(ss, DOWN, r.status >= 500 ? String(Date.now()) : null); }, function () { set(ss, DOWN, String(Date.now())); });
  }

  // ---- 3. WebGL context loss (capture: the event does not bubble from the canvas)
  if (cfg.contextLoss !== false) {
    var lost = null;
    document.addEventListener('webglcontextlost', function (e) { e.preventDefault(); if (lost) return;
      lost = document.createElement('div'); lost.id = 'mms-ctxlost'; lost.setAttribute('role', 'button'); lost.tabIndex = 0;
      lost.setAttribute('style', 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:12px;background:rgba(10,8,5,.92);color:#F2EBE8;font:600 18px Inter,system-ui,sans-serif;text-align:center;padding:24px;cursor:pointer');
      lost.innerHTML = '<div>Graphics paused</div><div style="font-weight:400;font-size:14px;opacity:.75">Tap to reload the game.</div>';
      var go = function () { location.reload(); }; lost.addEventListener('click', go); lost.addEventListener('keydown', function (k) { if (k.key === 'Enter' || k.key === ' ') go(); });
      (document.body || document.documentElement).appendChild(lost); lost.focus();
    }, true);
    document.addEventListener('webglcontextrestored', function () { location.reload(); }, true);
  }

  // ---- 4. the loader
  var L = cfg.loader;
  if (L && L.el && /[?&]noloader/.test(location.search)) { // the game's own boot screen goes too
    var drop = function () { var b = document.getElementById(L.el); if (b && b.parentNode) b.parentNode.removeChild(b); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', drop); else drop();
  }
  if (!L || /[?&]noloader/.test(location.search)) return;
  var here = (document.currentScript && document.currentScript.src) || location.href, asset = function (p) { try { return new URL(p, here).href; } catch (e) { return p; } };
  var el = null, own = !L.el, seen = false, done = false, got = {}, tot = 0, k, EXP = L.assets || {}, cap = L.cap || (own ? 20000 : Infinity); // a game's own boot screen stays until the game ends it
  for (k in EXP) tot += EXP[k];
  if (own) {
    var esc = function (s) { return String(s || '').replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; }); };
    var still = root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    el = document.createElement('div'); el.id = 'mms-load'; el.setAttribute('role', 'status'); el.setAttribute('aria-label', 'Loading ' + (L.title || 'the game'));
    el.setAttribute('style', 'position:fixed;inset:0;z-index:9999;background:#0A0805;color:#F2EBE8;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;font:400 14px Inter,system-ui,sans-serif;' + (still ? '' : 'transition:opacity .35s'));
    // the title is one colour (cream): never part of it in orange
    el.innerHTML = '<img src="' + asset('brand/scout-silhouette.svg') + '" alt="" width="48" height="72">'
      + (L.title ? '<div style="font:400 40px/1 \'MMS Display\',\'Instrument Serif\',Georgia,serif;color:#F2EBE8">' + esc(L.title) + '</div>' : '')
      + '<div style="width:180px;height:4px;border-radius:2px;background:rgba(242,235,232,.15);overflow:hidden"><i data-bar style="display:block;height:100%;width:4%;background:#FF5408;' + (still ? '' : 'transition:width .2s') + '"></i></div>'
      + (L.tip ? '<div style="opacity:.6">' + esc(L.tip) + '</div>' : '')
      + '<p style="position:absolute;bottom:calc(22px + env(safe-area-inset-bottom));left:0;right:0;margin:0;display:flex;align-items:center;justify-content:center;gap:7px;font:500 11px Inter,system-ui,sans-serif;letter-spacing:.03em;color:rgba(242,235,232,.55)"><img src="' + asset('brand/mm-ears-cream.png') + '" alt="" width="9" height="12">Published by MM Studios</p>';
    (document.body || document.documentElement).appendChild(el); // at once, from the head: DOMContentLoaded waits for every game script
  }
  var node = function () { return own ? el : document.getElementById(L.el); };
  var bar = function () { var e = node(); return e && (own ? e.querySelector('[data-bar]') : document.querySelector(L.bar)); };
  var pct = function () { var s = 0; for (var f in got) s += got[f]; return tot ? Math.min(0.97, s / tot) : 0; };
  var finish = I.loaded = function () { if (done) return; done = true; clearInterval(poll); I.loadMs = Math.round(performance.now());
    var e = node(); if (!e) return; e.style.pointerEvents = 'none'; // at once: a tap right after the ready signal reaches the game
    var b = bar(); if (b) b.style.width = '100%';
    if (!own) e.classList.add('done');
    setTimeout(function () { e.style.opacity = '0'; setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, 400); }, 120); };
  var poll = setInterval(function () {
    try { performance.getEntriesByType('resource').forEach(function (r) { var f = r.name.split('?')[0].split('/').pop(); if (EXP[f] && !got[f]) got[f] = EXP[f]; }); } catch (e) {}
    var b = bar(); if (b) b.style.width = Math.max(4, pct() * 100) + '%';
    var ok = false; try { ok = !!(L.ready && L.ready()); } catch (e) {}
    if (!own) { if (node()) seen = true; else if (seen) { done = true; clearInterval(poll); return; } } // the game removed its own screen (a failure card)
    if (ok || performance.now() > cap) finish();
  }, 100);

  // ---- 5. shader warm-up. renderer.compile() links every program in the scene; three.js then waits for them on the next render.
  // Here the link runs in parallel (KHR_parallel_shader_compile) and is polled, so it costs no frame. Hidden objects are shown for the
  // compile, so an effect that first appears in play is ready too. Programs that are disposed during the poll (a quick venue change)
  // are skipped, not thrown (three r170 compileAsync threw on them). Resolves with the ms it took. ?nowarm skips it.
  function warm(renderer, scene, camera, o) {
    if (!renderer || !renderer.compile || (typeof location !== 'undefined' && /[?&]nowarm/.test(location.search))) return Promise.resolve(0);
    var t0 = performance.now(), hid = [], mats;
    if (!o || o.hidden !== false) scene.traverse(function (x) { if (x.visible === false) { hid.push(x); x.visible = true; } });
    try { mats = renderer.compile(scene, camera); } catch (e) { mats = null; }
    for (var i = 0; i < hid.length; i++) hid[i].visible = false;
    if (!mats || !mats.forEach || !renderer.properties) return Promise.resolve(Math.round(performance.now() - t0));
    return new Promise(function (res) {
      var tick = function () {
        try { mats.forEach(function (m) { var p = renderer.properties.get(m), cp = p && p.currentProgram; if (!cp || !cp.isReady || cp.isReady()) mats.delete(m); }); } catch (e) { mats.clear(); }
        if (mats.size && performance.now() - t0 < 8000) setTimeout(tick, 10); else res(Math.round(performance.now() - t0));
      };
      tick();
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
