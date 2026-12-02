// Scout Swing: the Locker (collectibles.js). Four tabs (Balls, Clubs, Hats, Trails), a grid of every item (locked ones show what
// earns them and how far along you are) and a turntable of the picked item: drag to spin it, Equip to wear it in play. One shared
// studio renderer draws the turntable into a 2D canvas here and the tiles as stills, so the Locker never opens a WebGL context of its
// own; its loop runs only while it is open. Also the "New collectible" card at the end of a hole or round, and the Locker button on the title.
import * as C from '../collectibles.js';
const $ = id => document.getElementById(id), qs = new URLSearchParams(location.search), DPR = Math.min(2, window.devicePixelRatio || 1);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CSS = `
#ssLocker{position:fixed;inset:0;z-index:70;display:none;flex-direction:column;background:radial-gradient(120% 70% at 50% 0%,#2b2420,#0A0805 70%);color:#F2EBE8;padding:max(12px,env(safe-area-inset-top)) 0 0;box-sizing:border-box}
#ssLocker.on{display:flex}#ssLocker *{box-sizing:border-box}
.lk-top{display:flex;align-items:center;gap:10px;padding:0 max(14px,env(safe-area-inset-right)) 8px max(14px,env(safe-area-inset-left))}
.lk-top h2{margin:0;font:800 26px Barlow,system-ui;text-transform:uppercase;letter-spacing:.02em;flex:1}.lk-top small{display:block;font:600 12px Inter,system-ui;color:#B5AAA6;text-transform:none;letter-spacing:0}
.lk-x{width:40px;height:40px;border-radius:12px;border:0;background:#2a2622!important;color:#F2EBE8!important;font:700 20px system-ui!important;padding:0!important;cursor:pointer}
.lk-stage{position:relative;margin:0 14px;border-radius:18px;background:radial-gradient(90% 80% at 50% 35%,rgba(140,128,118,.34),rgba(20,18,16,.2) 70%);height:min(34vh,300px);min-height:190px;touch-action:none;overflow:hidden}
.lk-stage canvas{width:100%;height:100%;display:block;cursor:grab}.lk-stage .lk-floor{position:absolute;left:20%;right:20%;bottom:9%;height:14%;border-radius:50%;background:radial-gradient(closest-side,rgba(0,0,0,.45),rgba(0,0,0,0));pointer-events:none}
.lk-hint{position:absolute;right:10px;bottom:8px;font:600 11px Inter,system-ui;color:rgba(242,235,232,.55);pointer-events:none}
.lk-info{display:flex;align-items:flex-start;gap:10px;padding:10px 16px 6px}.lk-info>div{flex:1;min-width:0}
.lk-name{font:800 22px Barlow,system-ui;text-transform:uppercase;letter-spacing:.02em;line-height:1}.lk-rar{font:800 12px Barlow,system-ui;text-transform:uppercase;letter-spacing:.08em}
.lk-desc{font:600 13px/1.35 Inter,system-ui;color:#CFC6C2;margin-top:4px}.lk-need{margin-top:6px;font:600 12px Inter,system-ui;color:#F2EBE8}
.lk-bar{height:6px;border-radius:3px;background:#3a332e;margin-top:5px;overflow:hidden}.lk-bar i{display:block;height:100%;background:#FF5408;border-radius:3px}
.lk-eq{min-width:108px;height:44px;border-radius:12px;border:0;font:800 16px Barlow,system-ui;text-transform:uppercase;letter-spacing:.03em;cursor:pointer;background:#FF5408!important;color:#0A0805!important;padding:0 14px!important}
.lk-eq[disabled]{background:#2a2622!important;color:#8E837F!important;cursor:default}.lk-eq.on{background:#F2EBE8!important}
.lk-tabs{display:flex;gap:6px;padding:6px 14px 8px;overflow-x:auto}.lk-tab{flex:1;height:38px;border-radius:11px;border:0;background:#1f1b18!important;color:#CFC6C2!important;font:800 14px Barlow,system-ui!important;text-transform:uppercase;letter-spacing:.04em;padding:0 8px!important;cursor:pointer;position:relative}
.lk-tab.on{background:#F2EBE8!important;color:#0A0805!important}.lk-tab b{font:700 11px Inter,system-ui;opacity:.7;margin-left:4px}
.lk-dot{position:absolute;top:5px;right:6px;width:7px;height:7px;border-radius:50%;background:#FF5408}
.lk-grid{flex:1;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(98px,1fr));gap:9px;padding:4px 14px max(18px,env(safe-area-inset-bottom));align-content:start;overscroll-behavior:contain}
.lk-it{position:relative;border-radius:14px;background:#1a1714;border:2px solid transparent;padding:6px 4px 7px;text-align:center;cursor:pointer;color:inherit;font:inherit;min-height:124px}
.lk-it.sel{border-color:#FF5408;background:#26201c}.lk-it img{width:72px;height:72px;display:block;margin:0 auto}.lk-it.lock img{filter:grayscale(.85) brightness(.55)}
.lk-it .n{font:800 12px/1.1 Barlow,system-ui;text-transform:uppercase;letter-spacing:.03em;margin-top:3px}.lk-it .s{font:600 10px/1.2 Inter,system-ui;color:#9E9490;margin-top:2px}
.lk-it .r{position:absolute;left:8px;top:8px;width:8px;height:8px;border-radius:50%}.lk-it .eqd{position:absolute;right:6px;top:6px;font:800 10px Barlow,system-ui;background:#F2EBE8;color:#0A0805;border-radius:6px;padding:2px 5px;text-transform:uppercase}
.lk-it .lk-l{position:absolute;right:7px;top:6px;font-size:13px;opacity:.85}.lk-it .nw{position:absolute;right:6px;top:6px;font:800 10px Barlow,system-ui;background:#FF5408;color:#0A0805;border-radius:6px;padding:2px 5px;text-transform:uppercase}
#ssLockBtn{position:absolute;top:max(10px,env(safe-area-inset-top));right:max(4px,env(safe-area-inset-right));z-index:3;display:flex;align-items:center;gap:6px;height:40px;padding:0 12px 0 8px!important;border-radius:12px;background:rgba(10,8,5,.72)!important;color:#F2EBE8!important;font:800 14px Barlow,system-ui!important;text-transform:uppercase;letter-spacing:.04em;border:1px solid rgba(242,235,232,.14)!important;backdrop-filter:blur(6px)}
#ssLockBtn img{width:26px;height:26px}#ssLockBtn .lk-dot{position:static;display:inline-block}
#s-title{position:relative}
#ssUnlock{position:fixed;left:50%;top:calc(max(10px,env(safe-area-inset-top)) + 6px);transform:translate(-50%,-140%);z-index:90;width:min(360px,calc(100vw - 20px));display:flex;align-items:center;gap:10px;padding:10px 10px 10px 8px;border-radius:16px;
  background:linear-gradient(135deg,rgba(43,36,32,.97),rgba(15,12,10,.97));border:1px solid rgba(244,192,74,.45);box-shadow:0 10px 30px rgba(0,0,0,.5),0 0 0 1px rgba(0,0,0,.4);transition:transform .45s cubic-bezier(.2,1.3,.4,1);color:#F2EBE8}
#ssUnlock.on{transform:translate(-50%,0)}#ssUnlock img{width:64px;height:64px;flex:none;animation:lkspin 2.4s ease-in-out infinite alternate}#ssUnlock .t{flex:1;min-width:0}
#ssUnlock .k{font:800 11px Barlow,system-ui;letter-spacing:.1em;text-transform:uppercase;color:#F4C04A}#ssUnlock .h{font:800 20px/1.05 Barlow,system-ui;text-transform:uppercase}#ssUnlock .w{font:600 11px Inter,system-ui;color:#B5AAA6;margin-top:2px}
#ssUnlock button{height:36px;padding:0 12px!important;border-radius:10px;font:800 14px Barlow,system-ui!important;background:#FF5408!important;color:#0A0805!important;border:0}
@keyframes lkspin{from{transform:rotate(-8deg) scale(.96)}to{transform:rotate(8deg) scale(1.04)}}
`;
let built = false, cat = 'ball', sel = null, raf = 0, yaw = 0, tilt = 0, spin = .55, drag = null, t0 = 0, opened = false;
const lockSvg = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#CFC6C2" stroke-width="2.4"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
function build() { if (built) return; built = true; const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const L = document.createElement('div'); L.id = 'ssLocker'; L.setAttribute('role', 'dialog'); L.setAttribute('aria-label', 'Locker');
  L.innerHTML = `<div class="lk-top"><h2>Locker<small data-count></small></h2><button class="lk-x" data-close aria-label="Close">✕</button></div>
    <div class="lk-stage"><div class="lk-floor"></div><canvas data-cv></canvas><div class="lk-hint">Drag to spin</div></div>
    <div class="lk-info"><div><div class="lk-rar" data-rar></div><div class="lk-name" data-name></div><div class="lk-desc" data-desc></div><div data-need></div></div><button class="lk-eq" data-eq>Equip</button></div>
    <div class="lk-tabs" role="tablist">${C.CATS.map(c => `<button class="lk-tab" role="tab" data-cat="${c.id}">${c.label}<b data-n="${c.id}"></b></button>`).join('')}</div>
    <div class="lk-grid" data-grid></div>`;
  document.body.append(L);
  L.querySelector('[data-close]').onclick = close; L.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { cat = b.dataset.cat; sel = C.equipped(cat).id; fill(); });
  L.querySelector('[data-eq]').onclick = () => { if (sel && C.equip(sel)) { fill(); toast(`${C.BY[sel].name} equipped`); } };
  const cv = L.querySelector('[data-cv]');
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, yaw, tilt, t: performance.now() }; cv.setPointerCapture(e.pointerId); spin = 0; });
  cv.addEventListener('pointermove', e => { if (!drag) return; yaw = drag.yaw + (e.clientX - drag.x) * .012; tilt = Math.max(-.6, Math.min(.6, drag.tilt + (e.clientY - drag.y) * .006)); });
  const up = () => { if (!drag) return; drag = null; t0 = performance.now(); }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  addEventListener('keydown', e => { if (e.key === 'Escape' && opened) close(); }); }
function toast(t) { const U = window.MMStudiosUI; if (U && U.toast) U.toast(t); }
function fill() { const L = $('ssLocker'), s = C.stats(); L.querySelector('[data-count]').textContent = `${s.own} of ${s.of} collected`;
  L.querySelectorAll('[data-cat]').forEach(b => { const on = b.dataset.cat === cat; b.classList.toggle('on', on); b.setAttribute('aria-selected', on);
    const its = C.ITEMS.filter(i => i.cat === b.dataset.cat); b.querySelector('[data-n]').textContent = `${its.filter(i => C.owns(i.id)).length}/${its.length}`;
    const d = b.querySelector('.lk-dot'), fresh = its.some(i => C.isNew(i.id)); if (fresh && !d) b.insertAdjacentHTML('beforeend', '<span class="lk-dot"></span>'); else if (!fresh && d) d.remove(); });
  const g = L.querySelector('[data-grid]'), eq = C.equipped(cat).id; g.innerHTML = '';
  for (const it of C.ITEMS.filter(i => i.cat === cat)) { const own = C.owns(it.id), p = C.progress(it), b = document.createElement('button');
    b.className = 'lk-it' + (own ? '' : ' lock') + (it.id === sel ? ' sel' : ''); b.dataset.item = it.id; b.setAttribute('aria-label', `${it.name}${own ? '' : ', locked: ' + it.unlock.t}`);
    b.innerHTML = `<i class="r" style="background:${C.RARITY[it.rarity]}"></i><img alt="" data-th="${it.id}"><div class="n">${esc(it.name)}</div><div class="s">${own ? (it.id === eq ? 'Equipped' : it.rarity) : `${p.n}/${p.of}`}</div>${it.id === eq ? '<span class="eqd">On</span>' : C.isNew(it.id) ? '<span class="nw">New</span>' : own ? '' : `<span class="lk-l">${lockSvg}</span>`}`;
    b.onclick = () => { sel = it.id; spin = .55; yaw = -.4; if (own) C.markSeen(it.id); fill(); }; g.append(b); }
  thumbs(g); info(); }
// the tiles' stills, a few per frame so opening the Locker never stalls
function thumbs(g) { const imgs = [...g.querySelectorAll('img[data-th]')]; const step = () => { for (let k = 0; k < 3 && imgs.length; k++) { const im = imgs.shift(), u = C.thumb(im.dataset.th); if (u) im.src = u; } if (imgs.length && opened) requestAnimationFrame(step); }; step(); }
function info() { const L = $('ssLocker'), it = C.BY[sel], own = C.owns(sel), eq = C.equipped(it.cat).id === sel, p = C.progress(it);
  L.querySelector('[data-rar]').textContent = it.rarity; L.querySelector('[data-rar]').style.color = C.RARITY[it.rarity]; L.querySelector('[data-name]').textContent = it.name; L.querySelector('[data-desc]').textContent = it.desc;
  L.querySelector('[data-need]').innerHTML = own ? (it.unlock ? `<div class="lk-need" style="color:#9E9490">Earned: ${esc(it.unlock.t)}</div>` : '<div class="lk-need" style="color:#9E9490">Starter item</div>')
    : `<div class="lk-need">🔒 ${esc(it.unlock.t)} · ${p.n}/${p.of}</div><div class="lk-bar"><i style="width:${Math.round(p.n / p.of * 100)}%"></i></div>`;
  const b = L.querySelector('[data-eq]'); b.disabled = !own || eq; b.classList.toggle('on', eq); b.textContent = eq ? 'Equipped' : own ? 'Equip' : 'Locked'; }
function loop(now) { if (!opened) return; const L = $('ssLocker'), cv = L.querySelector('[data-cv]'), w = cv.clientWidth, h = cv.clientHeight;
  if (!drag) { if (!spin && now - t0 > 2200) spin = .55; yaw += spin / 60; tilt *= .96; }
  if (w && h) { const W = Math.round(w * DPR), H = Math.round(h * DPR); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const src = C.render(sel, w, h, DPR, yaw, tilt + (C.BY[sel].cat === 'hat' ? .2 : 0)); const x = cv.getContext('2d'); x.clearRect(0, 0, W, H); if (src) x.drawImage(src, 0, 0, W, H); }
  raf = requestAnimationFrame(loop); }
export function open(id) { build(); if (id && C.BY[id]) { cat = C.BY[id].cat; sel = id; } else sel = C.equipped(cat).id; opened = true; yaw = -.4; tilt = 0; spin = .55;
  $('ssLocker').classList.add('on'); fill(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); const b = $('ssLocker').querySelector('[data-close]'); b && b.focus({ preventScroll: true }); }
export function close() { opened = false; cancelAnimationFrame(raf); const L = $('ssLocker'); if (L) L.classList.remove('on'); titleBtn(); }
// the title's Locker button: in the title screen's own section, so a refill of the title (titleMount) keeps it
function titleBtn() { const s = $('s-title'); if (!s) return; build(); let b = $('ssLockBtn'); if (!b) { b = document.createElement('button'); b.id = 'ssLockBtn'; b.className = 'ghost'; b.setAttribute('aria-label', 'Locker: your collectibles'); b.onclick = () => open(); s.prepend(b); }
  const st = C.stats(), u = C.thumb(C.equipped('hat').id === 'hat-none' ? C.equipped('ball').id : C.equipped('hat').id, 52); b.innerHTML = `${u ? `<img alt="" src="${u}">` : ''}Locker <span style="opacity:.6;font-size:12px">${st.own}/${st.of}</span>${st.fresh ? '<span class="lk-dot"></span>' : ''}`; }
// the "New collectible" card: one at a time, each for a few seconds; Equip puts it on at once
const Q = []; let showing = false;
function unlocked(list) { if (!list || !list.length) return; Q.push(...list); if (!showing) next(); titleBtn(); }
function next() { const it = Q.shift(); if (!it) { showing = false; return; } showing = true; build(); let el = $('ssUnlock'); if (!el) { el = document.createElement('div'); el.id = 'ssUnlock'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); document.body.append(el); }
  const u = C.thumb(it.id, 64); el.innerHTML = `${u ? `<img alt="" src="${u}">` : ''}<div class="t"><div class="k">New collectible unlocked!</div><div class="h">${esc(it.name)}</div><div class="w"><span style="color:${C.RARITY[it.rarity]};text-transform:uppercase;font-weight:800">${it.rarity}</span> · ${esc(it.unlock.t)}</div></div><button data-eq>Equip</button>`;
  el.querySelector('[data-eq]').onclick = () => { C.equip(it.id); el.querySelector('[data-eq]').textContent = 'On'; setTimeout(hide, 700); };
  el.querySelector('.t').onclick = () => { hide(); open(it.id); };
  try { window.GolfAudio && GolfAudio.play && GolfAudio.play('ui'); } catch (e) { /* no sound for it */ }
  requestAnimationFrame(() => el.classList.add('on')); let tm = setTimeout(hide, 5200); function hide() { clearTimeout(tm); el.classList.remove('on'); setTimeout(next, 500); } }
// the round's events: after ui.js's own hole-out and end (they stay exactly as they were)
const UI0 = window.SSUI;
if (UI0) { const ho = UI0.holeOut, en = UI0.end;
  UI0.holeOut = function (h, st, mode) { const r = ho ? ho.apply(this, arguments) : undefined; try { const got = C.noteHole(h, st, mode); if (got.length) setTimeout(() => unlocked(got), 900); } catch (e) { /* never the round's fault */ } return r; };
  UI0.end = function (o) { const r = en ? en.apply(this, arguments) : undefined; try { const got = C.noteRound(o); if (got.length) setTimeout(() => unlocked(got), 1200); } catch (e) { /* */ } return r; }; }
window.SSLocker = { open, close, unlocked, C };
const boot = () => { titleBtn(); if (qs.get('locker')) open(qs.get('locker') === '1' ? null : qs.get('locker')); };
if (document.readyState === 'complete') boot(); else addEventListener('load', boot);
