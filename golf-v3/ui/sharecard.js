// Scout Swing share card (sprint track 2, 2026-12-02): the end of any round (Daily 3, Amen Corner, Free play 9, Weekend 9, Full 18) as a
// 1200 x 630 PNG drawn on a canvas at 2x (2400 x 1260, crisp on phones and in an X or iMessage preview). Deep Masters green ground (or the
// course's own swatch), the Scout Swing wordmark, the course or mode and the date, a printed scorecard row per nine (hole, par, score with the
// golf marks: eagle or better two rings, birdie a ring, par plain, bogey a box, double bogey or worse two boxes), the total and to-par badge,
// the landing precision when it was recorded, and the mmstudios.games/swing footer. Presentation only: nothing here touches the sim.
// mount(panel, o) puts the inline thumbnail with Share card and Save image on the round-complete card; render()/blob() are the bare drawing.
const W = 1200, H = 630, DOT = ' \u00b7 ';
const toPar = d => (d === 0 ? 'E' : d > 0 ? '+' + d : String(d));
const DEF = { base: '#0B3D2C', accent: '#F2C230' }; // Masters green and a pin-flag yellow
const CREAM = '#F4EEDC', MUTE = 'rgba(244,238,220,.62)', FAINT = 'rgba(244,238,220,.16)';
const FD = '"MMS Display", Georgia, serif', FI = '"MMS Inter", "Helvetica Neue", Arial, sans-serif';
const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, n >> 8 & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f))));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); };
const lum = hex => { const n = parseInt(hex.slice(1), 16); return (.299 * (n >> 16) + .587 * (n >> 8 & 255) + .114 * (n & 255)) / 255; };
let fontsP = null, scoutP = null;
const fonts = () => fontsP || (fontsP = (async () => { try { await Promise.all([document.fonts.load(`400 80px ${FD}`), document.fonts.load(`800 30px ${FI}`), document.fonts.load(`600 20px ${FI}`)]); } catch (e) {} })());
const scoutImg = () => scoutP || (scoutP = new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = new URL('../../core/brand/scout-silhouette-cream.svg', import.meta.url).href; }));
const fit = (x, txt, px, weight, fam, max) => { let s = px; do { x.font = `${weight} ${s}px ${fam}`; s -= 1; } while (x.measureText(txt).width > max && s > 10); };
const rrect = (x, a, b, w, h, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };

// the golf mark round a score: d = strokes - par
function markAt(x, cx, cy, r, d, col) { x.strokeStyle = col; x.lineWidth = 2.2;
  const ring = k => { x.beginPath(); x.arc(cx, cy, r - k, 0, Math.PI * 2); x.stroke(); }, box = k => x.strokeRect(cx - r + k, cy - r + k, 2 * (r - k), 2 * (r - k));
  if (d <= -2) { ring(0); ring(5); } else if (d === -1) ring(0); else if (d === 1) box(1); else if (d >= 2) { box(1); box(6); } }

// o: { holes: [{ name, par, length }], strokes: [n] (null for a hole not played), title, sub (date line), accent, base, precision: { avg },
// dist: metres -> text, scale (2) }. Returns the canvas.
export async function render(o) {
  await fonts(); const scout = await scoutImg();
  const S = o.scale || 2, c = document.createElement('canvas'); c.width = W * S; c.height = H * S; const x = c.getContext('2d'); x.scale(S, S);
  const base = o.base || DEF.base, acc = o.accent || DEF.accent, accInk = lum(acc) > .55 ? '#10140F' : CREAM;
  const hs = o.holes, N = hs.length, st = (o.strokes || []).slice(0, N), par = hs.reduce((a, h) => a + h.par, 0);
  const played = st.filter(s => s != null).length, total = st.reduce((a, s) => a + (s || 0), 0), tp = st.reduce((a, s, i) => a + (s == null ? 0 : s - hs[i].par), 0);
  // ground: the base swatch, darker at the foot, with faint mowing stripes
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, shade(base, .06)); g.addColorStop(1, shade(base, -.38)); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.save(); x.globalAlpha = .045; x.fillStyle = '#FFFFFF'; for (let k = -H; k < W; k += 72) { x.beginPath(); x.moveTo(k, H); x.lineTo(k + 36, H); x.lineTo(k + 36 + H * .45, 0); x.lineTo(k + H * .45, 0); x.fill(); } x.restore();
  x.fillStyle = acc; x.fillRect(0, 0, W, 8);
  // the wordmark
  if (scout) { const ar = (scout.width / scout.height) || .5, hh = 64; x.drawImage(scout, 58 + (52 - hh * ar) / 2, 38, hh * ar, hh); }
  x.fillStyle = CREAM; x.textBaseline = 'alphabetic'; x.font = `400 50px ${FD}`; x.fillText('Scout Swing', scout ? 120 : 60, 86);
  x.fillStyle = MUTE; x.font = `700 13px ${FI}`; if (x.letterSpacing !== undefined) x.letterSpacing = '3px'; x.fillText('MM STUDIOS', scout ? 123 : 63, 108); if (x.letterSpacing !== undefined) x.letterSpacing = '0px';
  // the course or mode and the date
  x.fillStyle = CREAM; fit(x, o.title || 'Round', 34, 800, FI, 760); x.fillText(o.title || 'Round', 60, 172);
  x.fillStyle = MUTE; x.font = `600 20px ${FI}`; x.fillText([o.sub, `${N} hole${N === 1 ? '' : 's'}`, `par ${par}`].filter(Boolean).join(DOT), 60, 204);
  // the to-par badge and the total
  const bx = 1052, by = 128, br = 74; x.fillStyle = acc; x.beginPath(); x.arc(bx, by, br, 0, Math.PI * 2); x.fill();
  x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 2; x.beginPath(); x.arc(bx, by, br - 7, 0, Math.PI * 2); x.stroke();
  x.fillStyle = accInk; x.textAlign = 'center'; fit(x, played ? toPar(tp) : '-', 64, 800, FI, br * 1.6); x.fillText(played ? toPar(tp) : '-', bx, by + 22);
  x.fillStyle = CREAM; x.font = `800 22px ${FI}`; x.fillText(`${total} stroke${total === 1 ? '' : 's'}`, bx, by + br + 34); x.textAlign = 'left';
  // the scorecard: one block per nine (Out / In, plus Total on the last); 3 holes or a partial nine gets one block with Total
  const blocks = []; for (let i = 0; i < N; i += 9) blocks.push([i, Math.min(N, i + 9)]);
  const two = blocks.length > 1, L = 60, R = 1140, LW = 92, rowH = [30, 28, two ? 58 : 66], bh = rowH[0] + rowH[1] + rowH[2], gap = 16;
  const sums = (bi) => (two ? (bi === blocks.length - 1 ? [bi === 0 ? 'Out' : 'In', 'Tot'] : ['Out']) : ['Tot']);
  const maxCols = Math.max(...blocks.map(([a, b], bi) => b - a + sums(bi).length));
  const cw = Math.min(118, (R - L - LW) / Math.max(maxCols, two ? 11 : 1)), gy0 = two ? 246 : 286;
  let parRun = 0;
  blocks.forEach(([a, b], bi) => {
    const sc = sums(bi), cols = b - a + sc.length, gw = LW + cw * cols, y0 = gy0 + bi * (bh + gap), L = two ? 60 : Math.round((W - (LW + cw * cols)) / 2);
    x.fillStyle = 'rgba(0,0,0,.22)'; rrect(x, L, y0, gw, bh, 12); x.fill(); x.strokeStyle = FAINT; x.lineWidth = 1; x.stroke();
    x.fillStyle = 'rgba(255,255,255,.07)'; x.fillRect(L + 1, y0 + 1, gw - 2, rowH[0] - 1);
    const labs = ['Hole', 'Par', 'Score'], rowY = k => y0 + rowH.slice(0, k).reduce((p, q) => p + q, 0);
    labs.forEach((t, k) => { x.fillStyle = k === 2 ? CREAM : MUTE; x.font = `${k === 2 ? 800 : 700} ${k === 2 ? 16 : 13}px ${FI}`; x.fillText(t.toUpperCase(), L + 16, rowY(k) + rowH[k] / 2 + 5); });
    x.strokeStyle = FAINT; for (let k = 1; k < 3; k++) { x.beginPath(); x.moveTo(L, rowY(k)); x.lineTo(L + gw, rowY(k)); x.stroke(); }
    x.textAlign = 'center';
    let bPar = 0, bSt = 0, bAny = false;
    for (let i = a; i < b; i++) { const cx = L + LW + cw * (i - a) + cw / 2, s = st[i], h = hs[i]; bPar += h.par;
      x.strokeStyle = FAINT; x.beginPath(); x.moveTo(cx - cw / 2, y0); x.lineTo(cx - cw / 2, y0 + bh); x.stroke();
      x.fillStyle = MUTE; x.font = `700 14px ${FI}`; x.fillText(String(h.no || i + 1), cx, rowY(0) + rowH[0] / 2 + 5);
      x.fillStyle = CREAM; x.font = `600 15px ${FI}`; x.fillText(String(h.par), cx, rowY(1) + rowH[1] / 2 + 5);
      if (s != null) { bSt += s; bAny = true; const cy = rowY(2) + rowH[2] / 2, d = s - h.par, r = Math.min(cw * .36, rowH[2] * .36);
        if (d < 0) { x.fillStyle = acc; x.globalAlpha = .22; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1; }
        markAt(x, cx, cy, r, d, d < 0 ? acc : CREAM); x.fillStyle = CREAM; x.font = `800 ${Math.round(r * .95)}px ${FI}`; x.fillText(String(s), cx, cy + r * .34); } }
    parRun += bPar;
    sc.forEach((t, k) => { const cx = L + LW + cw * (b - a + k) + cw / 2, tot = t === 'Tot';
      x.fillStyle = 'rgba(255,255,255,.06)'; x.fillRect(cx - cw / 2, y0 + 1, cw - (k === sc.length - 1 ? 1 : 0), bh - 2);
      x.strokeStyle = FAINT; x.beginPath(); x.moveTo(cx - cw / 2, y0); x.lineTo(cx - cw / 2, y0 + bh); x.stroke();
      x.fillStyle = MUTE; x.font = `800 13px ${FI}`; x.fillText(t.toUpperCase(), cx, rowY(0) + rowH[0] / 2 + 5);
      x.fillStyle = CREAM; x.font = `700 15px ${FI}`; x.fillText(String(tot ? par : bPar), cx, rowY(1) + rowH[1] / 2 + 5);
      x.font = `800 ${two ? 22 : 24}px ${FI}`; x.fillText(tot ? (played ? String(total) : '') : (bAny ? String(bSt) : ''), cx, rowY(2) + rowH[2] / 2 + 8); });
    x.textAlign = 'left'; });
  // the key, the landing precision and the footer
  const fy = 590; x.font = `600 15px ${FI}`; let kx = 60;
  if (o.precision && o.precision.avg != null) { const t = `Landing ${o.dist ? o.dist(o.precision.avg) : Math.round(o.precision.avg) + ' m'} from target, on average`;
    x.fillStyle = acc; x.beginPath(); x.arc(kx + 7, fy - 5, 7, 0, Math.PI * 2); x.lineWidth = 2; x.strokeStyle = acc; x.stroke(); x.beginPath(); x.arc(kx + 7, fy - 5, 2.5, 0, Math.PI * 2); x.fill();
    x.fillStyle = CREAM; x.fillText(t, kx + 22, fy); kx += 22 + x.measureText(t).width + 28; }
  if (kx < 560) { const key = [[-2, 'Eagle'], [-1, 'Birdie'], [1, 'Bogey'], [2, 'Double+']]; x.font = `600 13px ${FI}`;
    for (const [d, t] of key) { markAt(x, kx + 8, fy - 5, 8, d, d < 0 ? acc : MUTE); x.fillStyle = MUTE; x.fillText(t, kx + 22, fy); kx += 34 + x.measureText(t).width; } }
  x.textAlign = 'right'; x.fillStyle = CREAM; x.font = `800 18px ${FI}`; x.fillText('mmstudios.games/swing', 1140, fy); x.textAlign = 'left';
  return c; }

export const blob = async o => { const c = await render(o); return new Promise(r => c.toBlob(r, 'image/png')); };
const FILE = 'scout-swing-scorecard.png';
const save = b => { const a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = FILE; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); };
// share the PNG with the text (the phone share sheet), else download it and copy the text. toast(msg) reports. Returns how it went.
export async function share(b, text, toast = () => {}) {
  try { const f = new File([b], FILE, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], text }); return 'shared'; } }
  catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  save(b); let copied = false; try { if (text && navigator.clipboard) { await navigator.clipboard.writeText(text); copied = true; } } catch (e) {}
  toast(copied ? 'Image saved, text copied' : 'Image saved'); return 'saved'; }

let styled = false;
const style = () => { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = `
.ss-sc2{display:flex;gap:12px;align-items:center;padding:10px;border-radius:14px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1)}
.ss-sc2 img{width:132px;aspect-ratio:1200/630;border-radius:8px;display:block;box-shadow:0 4px 14px rgba(0,0,0,.35);cursor:zoom-in;background:#0B3D2C;flex:none}
.ss-sc2 .b{display:flex;flex-direction:column;gap:6px;flex:1;min-width:0}.ss-sc2 .b small{opacity:.7;font-size:12px}
.ss-sc2 button{font:800 13px "MMS Inter",sans-serif;padding:8px 12px;border-radius:999px;border:0;cursor:pointer;background:#F2EBE8;color:#0A0805;text-align:center}
.ss-sc2 button.q{background:transparent;color:inherit;border:1px solid rgba(255,255,255,.25)}
.ss-sc2-big{position:fixed;inset:0;z-index:60;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:16px;cursor:zoom-out}
.ss-sc2-big img{max-width:100%;max-height:100%;border-radius:10px;box-shadow:0 10px 40px rgba(0,0,0,.6)}`; document.head.append(s); };
// the thumbnail with Share card and Save image, appended to the round-complete panel. o: render options plus text (the share text) and toast.
export function mount(panel, o) { style();
  const w = document.createElement('div'); w.className = 'ss-sc2'; w.dataset.sharecard = '';
  w.innerHTML = `<img alt="Scorecard image" hidden><div class="b"><small>Share card</small><button type="button" data-sc2-share>Share card</button><button type="button" class="q" data-sc2-save>Save image</button></div>`;
  panel.append(w); const img = w.querySelector('img'); let b = null;
  const ready = blob(o).then(x => { b = x; img.src = URL.createObjectURL(x); img.hidden = false; return x; }).catch(() => null);
  img.onclick = () => { const z = document.createElement('div'); z.className = 'ss-sc2-big'; z.innerHTML = `<img alt="Scorecard image" src="${img.src}">`; z.onclick = () => z.remove(); document.body.append(z); };
  w.querySelector('[data-sc2-share]').onclick = async () => { const x = b || await ready; if (x) share(x, o.text, o.toast); };
  w.querySelector('[data-sc2-save]').onclick = async () => { const x = b || await ready; if (x) { save(x); o.toast && o.toast('Image saved'); } };
  return { el: w, ready }; }
