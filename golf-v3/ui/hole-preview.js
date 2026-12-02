// Scout Swing tee preview (sprint track 2, 2026-12-02): a yardage-book mini-map of the hole in the top-left corner at address, and an
// elevation badge next to par and length in the HUD. Both are read from the live hole (holes.js build: h.surf, h.h, tee, cup, bounds), so
// every hole in the game gets them with no per-hole data: the map is the hole's own ground types sampled on a grid turned so the tee is at the
// foot and the green at the top, lit by its own heights; the badge is the ground height at the cup less the height at the tee (Camellia
// about 27 m down, Holly about 13 m up). Over it, live: Scout's ball, the line to the pin and the wind arrow. Compact by default (it never
// reaches the swing zone, the club panel or Scout, who stand in the middle and lower half); a tap opens the larger yardage book with the
// distance and the plays-up/down from the ball, a second tap folds it. Presentation only: it reads window.V3 and never writes to it.
const G = window.V3, $ = id => document.getElementById(id), ls = localStorage;
const COL = { tee: [118, 176, 86], fairway: [118, 186, 82], semi: [70, 124, 50], rough: [44, 86, 36], fescue: [150, 150, 92], fringe: [120, 186, 90], green: [150, 226, 112],
  bunker: [236, 222, 178], pot: [222, 206, 160], waste: [198, 180, 136], path: [176, 168, 150], water: [52, 118, 170], ob: [30, 46, 30] };
const SW = 72, SH = 112; // samples across and along (the bitmap); the canvas draws it smoothed at its CSS size times the device ratio
const imperial = () => ls.getItem('ss.units') === 'yd', elevTxt = m => { const v = imperial() ? m * 3.28084 : m, u = imperial() ? ' ft' : ' m';
  return Math.abs(m) < 1 ? 'Level' : (m > 0 ? '\u2191 ' : '\u2193 ') + Math.round(Math.abs(v)) + u; };
// the ground height at the cup less the tee (m): + plays uphill
export const elevation = h => { try { return h.h(h.cup[0], h.cup[1]) - h.h(h.tee[0], h.tee[1]); } catch (e) { return 0; } };

let box = null, cv = null, info = null, big = ls.getItem('ss.map.big') === '1', cur = null, job = 0, last = '';
function ensure() { if (box) return; const s = document.createElement('style'); s.textContent = `
#ssMap{position:fixed;left:max(8px,env(safe-area-inset-left));top:calc(max(8px,env(safe-area-inset-top)) + 58px);z-index:3;display:none;padding:4px;border-radius:12px;background:var(--plate,rgba(10,8,5,.55));backdrop-filter:blur(6px);pointer-events:auto;cursor:pointer;-webkit-user-select:none;user-select:none;touch-action:manipulation;border:0;color:#F2EBE8;text-align:left}
body.play[data-mode=aim] #ssMap.ok,body.play[data-mode=putt] #ssMap.ok.big{display:block}body[data-card] #ssMap,body.flying #ssMap{display:none!important}
#ssMap canvas{display:block;width:62px;height:96px;border-radius:8px}#ssMap.big canvas{width:150px;height:233px}
#ssMap .e{display:block;text-align:center;font:800 11px Barlow,sans-serif;padding:3px 0 0;white-space:nowrap}#ssMap.big .e{display:none}#ssMap .i{display:none;font:700 11px Barlow,"MMS Inter",sans-serif;line-height:1.25;padding:4px 2px 1px;max-width:150px}#ssMap.big .i{display:block}#ssMap .i b{font-size:13px}
@media (max-height:520px){#ssMap canvas{width:48px;height:74px}#ssMap.big canvas{width:110px;height:171px}#ssMap.big .i{max-width:110px}}
.ss-elev{display:inline-block;margin-left:6px;padding:0 5px;border-radius:6px;background:rgba(255,255,255,.14);color:#F2EBE8;font:800 11px Barlow,sans-serif;vertical-align:1px;white-space:nowrap}
@media (max-width:599px){#hElev{display:none!important}}
.ss-elev.up{background:rgba(255,84,8,.28)}.ss-elev.dn{background:rgba(95,168,255,.28)}`; document.head.append(s);
  box = document.createElement('button'); box.id = 'ssMap'; box.type = 'button'; box.setAttribute('aria-label', 'Hole map: tap for the yardage book');
  box.innerHTML = '<canvas width="10" height="10" aria-hidden="true"></canvas><span class="e"></span><div class="i" aria-live="polite"></div>'; document.body.append(box);
  cv = box.querySelector('canvas'); info = box.querySelector('.i'); box.classList.toggle('big', big);
  const stop = e => e.stopPropagation(); ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup'].forEach(t => box.addEventListener(t, stop));
  box.addEventListener('click', e => { e.stopPropagation(); big = !big; ls.setItem('ss.map.big', big ? '1' : '0'); box.classList.toggle('big', big); last = ''; draw(true); });
  requestAnimationFrame(loop); }

// the frame: v along the tee-to-cup line (+ toward the green), u across (+ right); the box fits the fairway, the green and both ends
function frame(h) { const S = h.spec || {}, t = h.tee, c = h.cup, L = Math.hypot(c[0] - t[0], c[1] - t[1]) || 1, ay = [(c[0] - t[0]) / L, (c[1] - t[1]) / L], ax = [ay[1], -ay[0]];
  const pts = [t, c]; (S.fair || []).forEach(f => (f.pts || []).forEach(p => pts.push(p))); if (S.green) pts.push([S.green.x, S.green.y]);
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const p of pts) { const dx = p[0] - t[0], dy = p[1] - t[1], u = dx * ax[0] + dy * ax[1], v = dx * ay[0] + dy * ay[1]; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  v0 -= 14; v1 += 26; const len = v1 - v0, wide = Math.max(u1 - u0 + 50, len * SW / SH), uc = (u0 + u1) / 2, sc = Math.max(len / SH, wide / SW);
  const vc = (v0 + v1) / 2; return { t, ax, ay, sc, uc, vc,
    toW: (i, j) => { const u = uc + (i + .5 - SW / 2) * sc, v = vc + (SH / 2 - j - .5) * sc; return [t[0] + u * ax[0] + v * ay[0], t[1] + u * ax[1] + v * ay[1]]; },
    toS: p => { const dx = p[0] - t[0], dy = p[1] - t[1], u = dx * ax[0] + dy * ax[1], v = dx * ay[0] + dy * ay[1]; return [(u - uc) / sc + SW / 2, SH / 2 - (v - vc) / sc]; } }; }

// the bitmap, sampled in slices between frames so a new hole never costs a long task
function build(h) { const my = ++job, F = frame(h), surf = new Array(SW * SH), z = new Float32Array(SW * SH); let j = 0;
  cur = { h, F, bmp: null }; box.classList.remove('ok');
  const step = () => { if (my !== job) return; const t0 = performance.now();
    for (; j < SH && performance.now() - t0 < 6; j++) for (let i = 0; i < SW; i++) { const p = F.toW(i, j), k = j * SW + i; let s = 'ob', hz = 0;
      try { s = h.inBounds && !h.inBounds(p[0], p[1]) ? 'ob' : h.surf(p[0], p[1]); hz = h.h(p[0], p[1]); } catch (e) {} surf[k] = s; z[k] = hz; }
    if (j < SH) return void (window.requestIdleCallback ? requestIdleCallback(step, { timeout: 120 }) : setTimeout(step, 16));
    const off = document.createElement('canvas'); off.width = SW; off.height = SH; const x = off.getContext('2d'), im = x.createImageData(SW, SH);
    for (let jj = 0; jj < SH; jj++) for (let i = 0; i < SW; i++) { const k = jj * SW + i, c = COL[surf[k]] || COL.rough;
      const zx = z[jj * SW + Math.min(SW - 1, i + 1)] - z[jj * SW + Math.max(0, i - 1)], zy = z[Math.max(0, jj - 1) * SW + i] - z[Math.min(SH - 1, jj + 1) * SW + i];
      const lit = surf[k] === 'water' ? 1 : Math.max(.72, Math.min(1.25, 1 + (-zx * .7 + zy * .7) / (2 * F.sc) * 1.4)); // light from the top left
      im.data.set([c[0] * lit, c[1] * lit, c[2] * lit, 255].map(v => Math.max(0, Math.min(255, v))), k * 4); }
    x.putImageData(im, 0, 0); cur.bmp = off; box.classList.add('ok'); last = ''; draw(true); };
  step(); }

function arrowAt(x, cx, cy, ang, r, col) { x.save(); x.translate(cx, cy); x.rotate(ang); x.fillStyle = col; x.beginPath(); x.moveTo(0, -r); x.lineTo(r * .62, r * .2); x.lineTo(r * .2, r * .2);
  x.lineTo(r * .2, r); x.lineTo(-r * .2, r); x.lineTo(-r * .2, r * .2); x.lineTo(-r * .62, r * .2); x.closePath(); x.fill(); x.restore(); }
function draw(force) { if (!cur || !cur.bmp || !G.st) return; const h = cur.h, F = cur.F, b = G.st.ball || h.tee, w = G.windInfo || { v: [0, 0], mph: 0 };
  const key = [h.id, b[0].toFixed(1), b[1].toFixed(1), w.mph, big, G.aim | 0].join('|'); if (!force && key === last) return; last = key;
  const r = cv.getBoundingClientRect(); if (!r.width) return; const dpr = Math.min(3, window.devicePixelRatio || 1), Wp = Math.round(r.width * dpr), Hp = Math.round(r.height * dpr);
  if (cv.width !== Wp || cv.height !== Hp) { cv.width = Wp; cv.height = Hp; } const x = cv.getContext('2d'), k = Wp / SW; x.setTransform(1, 0, 0, 1, 0, 0);
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(cur.bmp, 0, 0, Wp, Hp); x.setTransform(k, 0, 0, k, 0, 0);
  const P = p => F.toS(p), bp = P(b), cp = P(h.cup), tp = P(h.tee), lw = 1 / k;
  x.fillStyle = '#F2EBE8'; x.fillRect(tp[0] - 1.6, tp[1] - .9, 3.2, 1.8); // the tee
  x.setLineDash([2.2, 1.6]); x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.6 * lw * (big ? 1.4 : 1.1); x.beginPath(); x.moveTo(bp[0], bp[1]); x.lineTo(cp[0], cp[1]); x.stroke(); x.setLineDash([]);
  x.strokeStyle = '#111'; x.lineWidth = 2 * lw; x.beginPath(); x.moveTo(cp[0], cp[1]); x.lineTo(cp[0], cp[1] - 6); x.stroke(); // the flag
  x.fillStyle = h.spec && /augusta/.test(h.spec.course || '') ? '#F2C230' : '#FF5408'; x.beginPath(); x.moveTo(cp[0], cp[1] - 6); x.lineTo(cp[0] + 4, cp[1] - 4.8); x.lineTo(cp[0], cp[1] - 3.6); x.fill();
  x.fillStyle = '#111'; x.beginPath(); x.arc(cp[0], cp[1], .9, 0, 7); x.fill();
  x.fillStyle = '#FFFFFF'; x.strokeStyle = '#0A0805'; x.lineWidth = 1.4 * lw * 1.6; x.beginPath(); x.arc(bp[0], bp[1], big ? 1.7 : 2.2, 0, 7); x.fill(); x.stroke(); // Scout's ball
  // the wind, turned into the map's frame (v.x east, v.y north in the hole's coordinates, the same as the sim)
  if (w.mph > 0 && Math.hypot(w.v[0], w.v[1]) > 1e-6) { const vu = w.v[0] * F.ax[0] + w.v[1] * F.ax[1], vv = w.v[0] * F.ay[0] + w.v[1] * F.ay[1], ang = Math.atan2(vu, vv);
    x.fillStyle = 'rgba(10,8,5,.6)'; x.beginPath(); x.arc(SW - 8, SH - 8, 6.5, 0, 7); x.fill(); arrowAt(x, SW - 8, SH - 8, ang, 4.6, '#FF5408'); }
  if (big) { const d = Math.hypot(h.cup[0] - b[0], h.cup[1] - b[1]), e = (() => { try { return h.h(h.cup[0], h.cup[1]) - h.h(b[0], b[1]); } catch (er) { return 0; } })(), fD = window.SSfD || (m => Math.round(m) + ' m');
    info.innerHTML = `<b>${fD(d)}</b> to the pin<br>${Math.abs(e) < 1 ? 'Plays level' : 'Plays ' + elevTxt(e)}${w.mph ? ` \u00b7 ${w.mph} mph` : ''}<br><span style="opacity:.7">Par ${h.par} \u00b7 tap to fold</span>`; } }
let tk = 0, topY = -1; function loop(t) { requestAnimationFrame(loop); if (t - tk < 200) return; tk = t; if (!box || box.offsetParent === null) return;
  const hb = $('hud'), y = hb ? Math.round(hb.getBoundingClientRect().bottom + 6) : 0; if (y > 20 && y !== topY) { topY = y; box.style.top = y + 'px'; } draw(false); } // under the HUD, however tall it wraps

// the HUD badge: after #hSub (game.js rewrites #hSub on each hole, so the badge is its own element)
let bH = null, mo = null; // the badge rides inside #hSub; game.js hud() rewrites its text, so an observer puts it back before the paint
function badge(h) { const sub = $('hSub'); if (!sub) return; bH = h; let e = $('hElev'); if (!e) { e = document.createElement('span'); e.id = 'hElev'; e.className = 'ss-elev'; }
  const d = elevation(h); e.textContent = elevTxt(d); e.className = 'ss-elev' + (d >= 1 ? ' up' : d <= -1 ? ' dn' : '');
  e.title = Math.abs(d) < 1 ? 'Tee and green at the same height' : `The green is ${Math.round(Math.abs(d))} m ${d > 0 ? 'above' : 'below'} the tee`;
  if (e.parentNode !== sub) sub.append(e); const me = box && box.querySelector('.e'); if (me) { me.textContent = e.textContent; me.title = e.title; }
  if (!mo) { mo = new MutationObserver(() => { const s2 = $('hSub'), b2 = $('hElev') || e; if (s2 && bH && b2.parentNode !== s2) s2.append(b2); }); mo.observe(sub, { childList: true }); } }

// game.js -> ui.js SSUI.holeStart(h) calls this on every new hole (and every re-tee on the range)
export function holeStart(h) { if (!h || !h.surf || !h.h) return; ensure(); badge(h); if (!cur || cur.h !== h) build(h); else { last = ''; draw(true); } }
