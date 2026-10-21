// v16 parody bat brands. Original marks drawn in code (no real trademarks/logos). Feel numbers live in config.bats (sim).
export const BAT_LIVERY = {
  hopaburra:   { brand: 'KOOKALAUGHA', model: 'Kahuna Carrot', bg: '#0f5a3a', fg: '#f2c230', ac: '#ff5408', mark: 'leap' },
  greynibbles: { brand: 'GRAY-NUZZLES', model: 'Scoop Thump', bg: '#dcdcd6', fg: '#c8202f', ac: '#1d1d1d', mark: 'nibble' },
  mrb:         { brand: 'MRB', model: 'Big Dig', bg: '#ffffff', fg: '#d4141c', ac: '#1b3a8a', mark: 'flex' }
};
// Draw a vertical sticker (w x h, portrait) for a bat id onto a 2D context.
export function drawLivery(g, w, h, id) {
  const L = BAT_LIVERY[id] || BAT_LIVERY.hopaburra; g.save(); g.fillStyle = L.bg; g.fillRect(0, 0, w, h);
  g.fillStyle = L.fg; g.strokeStyle = L.ac; g.lineWidth = w * 0.03;
  const cx = w / 2;
  if (L.mark === 'leap') { // leaping rabbit over a carrot swoosh
    g.beginPath(); g.ellipse(cx, h * 0.3, w * 0.28, h * 0.08, -0.4, 0, 7); g.fill();
    g.beginPath(); g.ellipse(cx + w * 0.2, h * 0.2, w * 0.05, h * 0.09, 0.5, 0, 7); g.ellipse(cx + w * 0.3, h * 0.21, w * 0.04, h * 0.08, 0.8, 0, 7); g.fill();
    g.fillStyle = L.ac; g.beginPath(); g.moveTo(w * 0.12, h * 0.44); g.quadraticCurveTo(cx, h * 0.5, w * 0.9, h * 0.4); g.lineTo(w * 0.85, h * 0.45); g.quadraticCurveTo(cx, h * 0.55, w * 0.12, h * 0.44); g.fill();
  } else if (L.mark === 'nibble') { // stacked chevrons with a bite taken out
    for (let i = 0; i < 3; i++) { g.fillStyle = i === 1 ? L.ac : L.fg; g.beginPath(); const y = h * (0.14 + i * 0.1); g.moveTo(w * 0.15, y); g.lineTo(cx, y + h * 0.07); g.lineTo(w * 0.85, y); g.lineTo(w * 0.85, y + h * 0.05); g.lineTo(cx, y + h * 0.12); g.lineTo(w * 0.15, y + h * 0.05); g.fill(); }
    g.fillStyle = L.bg; for (const [x, y] of [[0.82, 0.2], [0.86, 0.26], [0.8, 0.31]]) { g.beginPath(); g.arc(w * x, h * y, w * 0.07, 0, 7); g.fill(); }
  } else { // flexing carrot-arm
    g.fillStyle = L.ac; g.beginPath(); g.ellipse(cx - w * 0.12, h * 0.3, w * 0.14, h * 0.06, -0.3, 0, 7); g.fill();
    g.fillStyle = '#ff7a1a'; g.beginPath(); g.moveTo(cx + w * 0.02, h * 0.28); g.lineTo(cx + w * 0.3, h * 0.12); g.lineTo(cx + w * 0.12, h * 0.36); g.fill();
    g.fillStyle = '#2f9a3a'; g.fillRect(cx + w * 0.27, h * 0.08, w * 0.06, h * 0.05);
  }
  g.fillStyle = L.mark === 'flex' ? L.fg : L.mark === 'leap' ? L.fg : L.ac; g.textAlign = 'center'; g.textBaseline = 'middle';
  const fs = L.brand.length > 6 ? w * 0.15 : w * 0.34; g.font = `900 ${fs}px Inter, system-ui, sans-serif`;
  g.save(); g.translate(cx, h * 0.72); if (L.brand.length > 6) { g.rotate(-Math.PI / 2); } g.fillText(L.brand, 0, 0); g.restore();
  g.font = `600 ${w * 0.09}px Inter, system-ui, sans-serif`; g.fillStyle = L.mark === 'nibble' ? L.fg : L.ac; g.fillText(L.model.toUpperCase(), cx, h * 0.95);
  g.restore();
}
export function liveryCanvas(id, w = 128, h = 256) { const c = document.createElement('canvas'); c.width = w; c.height = h; drawLivery(c.getContext('2d'), w, h, id); return c; }

// ======================= v2 premium bat art (original marks only — no real-maker logos/trade dress) =======================
// Visual shape per bat (mirrors config.bats for the LOOK only; the sim reads its own physics from config).
export const BAT_SHAPE = {
  hopaburra:   { peak: 0.20, depth: 0.064, edge: 0.040, grip: ['#17251d', '#2f5a42'], willow: '#ead3a3' },
  greynibbles: { peak: 0.26, depth: 0.060, edge: 0.038, grip: ['#1c1c1e', '#8f1a24'], willow: '#eed9ad' },
  mrb:         { peak: 0.15, depth: 0.070, edge: 0.044, grip: ['#202a44', '#c8d0de'], willow: '#e6cc98' }
};
const PAL = {
  hopaburra:   { a: '#0f5a3a', b: '#f2c230', c: '#f08a1c', d: '#0a3b26', ink: '#0a2a1b' },
  greynibbles: { a: '#c9ccd0', b: '#c8202f', c: '#1d1d1f', d: '#9ea3a9', ink: '#1d1d1f' },
  mrb:         { a: '#ffffff', b: '#d4141c', c: '#1b3a8a', d: '#e9edf5', ink: '#1b3a8a' }
};
// atlas layout (u across the unwrapped cross-section): front face | edge(+x) | back | edge(-x)
export const BAT_UV = { face: [0, 0.42], edgeA: [0.42, 0.5], back: [0.5, 0.92], edgeB: [0.92, 1] };
export const BLADE_MM = { w: 108, len: 560 };
const FONT = 'Inter, "Helvetica Neue", Arial, system-ui, sans-serif';
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function vtext(g, txt, x, y, size, weight, color, opts = {}) { // text reading bottom-to-top along the blade, centred at (x,y), fit to maxLen
  g.save(); g.translate(x, y); g.rotate(-Math.PI / 2); g.font = `${opts.italic ? 'italic ' : ''}${weight} ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (opts.spacing) g.letterSpacing = opts.spacing + 'px';
  const w = g.measureText(txt).width; if (opts.max && w > opts.max) g.scale(opts.max / w, 1);
  if (opts.stroke) { g.lineJoin = 'round'; g.lineWidth = opts.strokeW || size * 0.16; g.strokeStyle = opts.stroke; g.strokeText(txt, 0, 0); }
  g.fillStyle = color; g.fillText(txt, 0, 0); g.restore(); }
function htext(g, txt, x, y, size, weight, color, max, italic) { g.save(); g.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(txt).width; g.translate(x, y); if (max && w > max) g.scale(max / w, 1); g.fillStyle = color; g.fillText(txt, 0, 0); g.restore(); }
// --- original marks ---
function markHop(g, cx, cy, s, col) { // leaping hare in a roundel (Kookalaugha)
  g.save(); g.translate(cx, cy); g.scale(s, s); g.fillStyle = col;
  g.beginPath(); g.ellipse(0, 2, 13, 7, -0.35, 0, 7); g.fill();                        // body
  g.beginPath(); g.ellipse(11, -6, 5.5, 4.6, -0.2, 0, 7); g.fill();                    // head
  g.beginPath(); g.ellipse(12, -16, 2.2, 8, 0.25, 0, 7); g.fill(); g.beginPath(); g.ellipse(16.5, -14.5, 2, 7.5, 0.7, 0, 7); g.fill(); // ears
  g.beginPath(); g.moveTo(-9, 6); g.quadraticCurveTo(-22, 12, -27, 5); g.lineTo(-24, 3); g.quadraticCurveTo(-18, 8, -10, 2); g.fill();   // hind leg stretch
  g.beginPath(); g.arc(-13, -1, 3.2, 0, 7); g.fill();                                   // tail
  g.restore(); }
function markBite(g, cx, cy, s, cols, bg) { // stacked chevrons with a nibble out (Gray-Nuzzles)
  g.save(); g.translate(cx, cy); g.scale(s, s);
  for (let i = 0; i < 3; i++) { g.fillStyle = cols[i % cols.length]; const y = -14 + i * 11; g.beginPath(); g.moveTo(-20, y); g.lineTo(0, y + 9); g.lineTo(20, y); g.lineTo(20, y + 6); g.lineTo(0, y + 15); g.lineTo(-20, y + 6); g.closePath(); g.fill(); }
  g.fillStyle = bg; for (const [x, y, r] of [[19, -8, 5], [21, -1, 4.2], [18, 5, 3.6]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  g.restore(); }
function markBurrow(g, cx, cy, s, c1, c2) { // burrow arch with two ears (MRB)
  g.save(); g.translate(cx, cy); g.scale(s, s); g.fillStyle = c1;
  g.beginPath(); g.moveTo(-20, 12); g.lineTo(-20, 2); g.arc(0, 2, 20, Math.PI, 0); g.lineTo(20, 12); g.lineTo(11, 12); g.lineTo(11, 3); g.arc(0, 3, 11, 0, Math.PI, true); g.lineTo(-11, 12); g.closePath(); g.fill();
  g.fillStyle = c2; g.beginPath(); g.ellipse(-4, -22, 3, 9, -0.2, 0, 7); g.fill(); g.beginPath(); g.ellipse(5, -21, 3, 9, 0.3, 0, 7); g.fill();
  g.restore(); }
// face livery in blade millimetres: x 0..108 (left->right seen from the front), y 0 (shoulder) .. 560 (toe)
export function drawFace(g, id) {
  const P = PAL[id] || PAL.hopaburra, L = BAT_LIVERY[id] || BAT_LIVERY.hopaburra, W = 108;
  if (id === 'greynibbles') {
    // main: silver panel with a scooped top, red/black chevron stack, vertical wordmark
    g.fillStyle = P.a; g.beginPath(); g.moveTo(6, 170); g.quadraticCurveTo(54, 140, 102, 170); g.lineTo(102, 440); g.lineTo(54, 462); g.lineTo(6, 440); g.closePath(); g.fill();
    g.strokeStyle = P.b; g.lineWidth = 2.2; g.stroke();
    markBite(g, 54, 205, 1.75, [P.b, P.c, P.b], P.a);
    vtext(g, 'GRAY-NUZZLES', 54, 340, 30, 900, P.c, { max: 180, spacing: 1 });
    g.fillStyle = P.b; g.fillRect(16, 255, 6, 170); g.fillRect(86, 255, 6, 170);
    htext(g, 'SCOOP HOP', 54, 446, 10, 800, P.b, 70);
    // toe sticker
    g.fillStyle = P.c; rr(g, 14, 510, 80, 26, 4); g.fill(); markBite(g, 30, 523, 0.45, [P.b, P.a, P.b], P.c); htext(g, 'GRAY-NUZZLES', 62, 523, 9, 900, P.a, 52);
  } else if (id === 'mrb') {
    // main: white panel, blue diagonal sash, huge italic MRB stacked, red/blue keylines
    g.fillStyle = P.a; g.beginPath(); g.moveTo(5, 150); g.lineTo(103, 130); g.lineTo(103, 450); g.lineTo(5, 470); g.closePath(); g.fill();
    g.fillStyle = P.c; g.beginPath(); g.moveTo(5, 395); g.lineTo(103, 360); g.lineTo(103, 384); g.lineTo(5, 419); g.closePath(); g.fill();
    g.fillStyle = P.b; g.beginPath(); g.moveTo(5, 425); g.lineTo(103, 390); g.lineTo(103, 398); g.lineTo(5, 433); g.closePath(); g.fill();
    for (const [ch, y] of [['M', 200], ['R', 262], ['B', 324]]) htext(g, ch, 56, y, 62, 900, P.b, 84, true);
    for (const [ch, y] of [['M', 200], ['R', 262], ['B', 324]]) { g.save(); g.globalCompositeOperation = 'destination-over'; htext(g, ch, 60, y + 3, 62, 900, P.c, 84, true); g.restore(); }
    markBurrow(g, 54, 452, 0.55, P.c, P.b);
    htext(g, 'BURROW FORCE', 54, 140 + 18, 9.5, 800, P.c, 80);
    g.fillStyle = P.b; rr(g, 16, 508, 76, 28, 3); g.fill(); htext(g, 'MRB', 54, 522, 20, 900, P.a, 60, true);
  } else {
    // Kookalaugha: green angular wing panel with gold keylines, roundel mark, vertical gold wordmark, amber carrot flash
    g.fillStyle = P.a; g.beginPath(); g.moveTo(4, 190); g.lineTo(54, 150); g.lineTo(104, 190); g.lineTo(104, 430); g.lineTo(54, 470); g.lineTo(4, 430); g.closePath(); g.fill();
    g.strokeStyle = P.b; g.lineWidth = 2; g.beginPath(); g.moveTo(10, 194); g.lineTo(54, 159); g.lineTo(98, 194); g.lineTo(98, 426); g.lineTo(54, 461); g.lineTo(10, 426); g.closePath(); g.stroke();
    g.fillStyle = P.c; g.beginPath(); g.moveTo(10, 395); g.quadraticCurveTo(54, 372, 98, 352); g.lineTo(98, 366); g.quadraticCurveTo(54, 388, 10, 410); g.closePath(); g.fill();
    g.fillStyle = P.b; g.beginPath(); g.arc(54, 210, 24, 0, 7); g.fill(); g.fillStyle = P.a; g.beginPath(); g.arc(54, 210, 21, 0, 7); g.fill(); markHop(g, 56, 213, 0.72, P.b);
    vtext(g, 'KOOKALAUGHA', 54, 312, 31, 900, P.b, { max: 128, spacing: 1.5, italic: true });
    htext(g, 'KAHUNA CARROT', 54, 440, 9.5, 800, P.b, 70);
    g.fillStyle = P.a; rr(g, 14, 508, 80, 28, 5); g.fill(); g.strokeStyle = P.b; g.lineWidth = 1.4; rr(g, 17, 511, 74, 22, 4); g.stroke(); markHop(g, 30, 523, 0.33, P.b); htext(g, 'KOOKALAUGHA', 62, 522, 9, 900, P.b, 48, true);
  }
  // fine print common to all
  htext(g, 'ENGLISH WILLOW · GRADE 1', 54, 482, 5.2, 700, 'rgba(60,40,20,.55)', 90);
}
// back (spine side) in mm: x 0..108 seen from behind, y 0 (shoulder) .. 560 (toe)
export function drawBack(g, id) {
  const P = PAL[id] || PAL.hopaburra, L = BAT_LIVERY[id] || BAT_LIVERY.hopaburra;
  g.fillStyle = P.a; rr(g, 26, 40, 56, 150, 8); g.fill(); g.strokeStyle = P.b; g.lineWidth = 2; rr(g, 30, 44, 48, 142, 6); g.stroke();
  if (id === 'greynibbles') markBite(g, 54, 70, 0.9, [P.b, P.c, P.b], P.a); else if (id === 'mrb') markBurrow(g, 54, 74, 0.8, P.c, P.b); else markHop(g, 56, 70, 0.62, P.b);
  vtext(g, L.model.toUpperCase(), 54, 140, 14, 900, id === 'mrb' ? P.b : id === 'greynibbles' ? P.c : P.b, { max: 80 });
  htext(g, 'PLAYERS', 54, 178, 6, 800, id === 'mrb' ? P.c : P.b, 40);
  // lower spine band
  g.fillStyle = P.b; g.fillRect(36, 300, 36, 5); g.fillStyle = P.a; g.fillRect(36, 307, 36, 3);
}
export function drawEdge(g, id, lenMm, thickMm) { // edge strip: x 0..thick, y 0..len; vertical wordmark
  const P = PAL[id] || PAL.hopaburra, L = BAT_LIVERY[id] || BAT_LIVERY.hopaburra;
  g.fillStyle = P.a; rr(g, 6, 210, thickMm - 12, 210, 4); g.fill();
  vtext(g, L.brand, thickMm / 2, 315, thickMm * 0.5, 900, id === 'mrb' ? P.b : P.b, { max: 190 });
}
function grain(g, x0, w, h, base, seed, density = 1) { // soft straight willow grain (vertical lines) + faint butterfly marks
  g.fillStyle = base; g.fillRect(x0, 0, w, h);
  let r = seed * 9301 + 49297; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
  const gr = g.createLinearGradient(x0, 0, x0 + w, 0); gr.addColorStop(0, 'rgba(255,255,255,0.08)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(120,80,30,0.06)'); g.fillStyle = gr; g.fillRect(x0, 0, w, h);
  const n = Math.round(w / 6 * density);
  for (let i = 0; i < n; i++) { const x = x0 + rnd() * w, a = 0.05 + rnd() * 0.12, lw = 0.4 + rnd() * 1.2; g.strokeStyle = `rgba(140,96,48,${a})`; g.lineWidth = lw; g.beginPath(); g.moveTo(x, 0);
    for (let y = 0; y <= h; y += h / 16) g.lineTo(x + Math.sin(y * 0.01 + i) * 1.4 + (rnd() - 0.5) * 0.6, y); g.stroke(); }
  for (let i = 0; i < 4; i++) { g.fillStyle = `rgba(150,105,55,${0.05 + rnd() * 0.05})`; g.beginPath(); g.ellipse(x0 + rnd() * w, rnd() * h, 2 + rnd() * 3, 6 + rnd() * 10, 0, 0, 7); g.fill(); }
}
// Unwrapped blade atlas (1 texture per bat): front | edge | back | edge. W x H px; v=1 (canvas top) = shoulders, v=0 = toe.
export function batAtlasCanvas(id, W = 256, H = 1024) {
  const S = BAT_SHAPE[id] || BAT_SHAPE.hopaburra, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const reg = (k, fn, mmW) => { const [u0, u1] = BAT_UV[k]; const px0 = u0 * W, pw = (u1 - u0) * W; g.save(); g.beginPath(); g.rect(px0, 0, pw, H); g.clip(); g.translate(px0, 0); g.scale(pw / mmW, H / BLADE_MM.len); fn(); g.restore(); };
  const edgeMm = S.edge * 1000;
  reg('face', () => { grain(g, 0, 108, 560, S.willow, 3); drawFace(g, id); }, 108);
  reg('back', () => { grain(g, 0, 108, 560, S.willow, 7, 1.3); drawBack(g, id); }, 108);
  for (const k of ['edgeA', 'edgeB']) reg(k, () => { grain(g, 0, edgeMm, 560, '#cdae74', 11, 2); g.fillStyle = 'rgba(90,60,20,0.18)'; g.fillRect(0, 0, edgeMm, 560); drawEdge(g, id, 560, edgeMm); }, edgeMm);
  return c;
}
// Ribbed rubber grip (tileable): diagonal raised ribs with light/shade
export function gripCanvas(id, W = 64, H = 128) {
  const S = BAT_SHAPE[id] || BAT_SHAPE.hopaburra, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = S.grip[0]; g.fillRect(0, 0, W, H);
  const n = 8, step = H / n;
  for (let k = -1; k <= n + 1; k++) { const y = k * step; // diagonal rib: wraps once across u (tileable)
    g.lineWidth = step * 0.42; g.strokeStyle = 'rgba(255,255,255,0.10)'; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + step); g.stroke();
    g.lineWidth = step * 0.12; g.strokeStyle = 'rgba(255,255,255,0.22)'; g.beginPath(); g.moveTo(0, y - step * 0.12); g.lineTo(W, y + step * 0.88); g.stroke();
    g.lineWidth = step * 0.1; g.strokeStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.moveTo(0, y + step * 0.26); g.lineTo(W, y + step * 1.26); g.stroke(); }
  g.fillStyle = S.grip[1]; g.globalAlpha = 0.85; g.fillRect(0, H * 0.46, W, H * 0.06); g.globalAlpha = 1; // brand colour band
  return c;
}
// side-profile depth (mm) along the blade at t (0 toe .. 1 shoulder) — shared by the mesh and the edge-view illustration
export function spineDepth(S, t) { const pk = S.peak; const d = t < pk ? Math.pow(t / pk, 0.55) : Math.pow(Math.cos((t - pk) / (1 - pk) * Math.PI / 2), 0.9);
  const toeRoll = Math.min(1, t / 0.035); return S.edge * (0.92 + 0.08 * toeRoll) + (S.depth - S.edge) * d * toeRoll; }
// ---------- menu hero illustration: front + edge views, vector-crisp at any size ----------
export function batHeroCanvas(id, W = 240, H = 380) {
  const S = BAT_SHAPE[id] || BAT_SHAPE.hopaburra, P = PAL[id] || PAL.hopaburra, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const atlas = batAtlasCanvas(id, 256, 1024), grip = gripCanvas(id);
  const k = H / 880, bladeL = 560 * k, handleL = 300 * k, bw = 108 * k, top = 14;           // mm -> px
  const fx = W * 0.36, bladeTop = top + handleL + 16 * k;
  const shadow = (fn) => { g.save(); g.shadowColor = 'rgba(40,25,10,0.28)'; g.shadowBlur = 10; g.shadowOffsetY = 5; fn(); g.restore(); };
  // --- front view ---
  const front = () => { g.beginPath(); const x0 = fx - bw / 2, x1 = fx + bw / 2, y1 = bladeTop + bladeL, r = 14 * k;
    g.moveTo(fx - 16 * k, bladeTop - 18 * k); g.quadraticCurveTo(x0 + 6 * k, bladeTop - 8 * k, x0, bladeTop + 22 * k); g.lineTo(x0, y1 - r); g.quadraticCurveTo(x0, y1, x0 + r, y1); g.lineTo(x1 - r, y1); g.quadraticCurveTo(x1, y1, x1, y1 - r); g.lineTo(x1, bladeTop + 22 * k); g.quadraticCurveTo(x1 - 6 * k, bladeTop - 8 * k, fx + 16 * k, bladeTop - 18 * k); g.closePath(); };
  shadow(() => { front(); g.fillStyle = S.willow; g.fill(); });
  g.save(); front(); g.clip(); g.drawImage(atlas, 0, 0, BAT_UV.face[1] * 256, 1024, fx - bw / 2, bladeTop, bw, bladeL);
  const sh = g.createLinearGradient(fx - bw / 2, 0, fx + bw / 2, 0); sh.addColorStop(0, 'rgba(80,50,20,.30)'); sh.addColorStop(0.12, 'rgba(80,50,20,0)'); sh.addColorStop(0.62, 'rgba(255,255,255,.16)'); sh.addColorStop(0.72, 'rgba(255,255,255,0)'); sh.addColorStop(0.9, 'rgba(80,50,20,.08)'); sh.addColorStop(1, 'rgba(80,50,20,.35)');
  g.fillStyle = sh; g.fillRect(fx - bw / 2, bladeTop - 30, bw, bladeL + 40);
  g.fillStyle = 'rgba(120,80,30,.25)'; g.beginPath(); g.moveTo(fx - 7 * k, bladeTop - 18 * k); g.lineTo(fx, bladeTop + 70 * k); g.lineTo(fx + 7 * k, bladeTop - 18 * k); g.fill(); // V-splice
  g.restore(); front(); g.strokeStyle = 'rgba(70,45,15,.55)'; g.lineWidth = 1.2; g.stroke();
  const handle = (cx) => { const hw = 34 * k; shadow(() => { rr(g, cx - hw / 2, top, hw, handleL + 12 * k, hw / 2.4); g.fillStyle = S.grip[0]; g.fill(); });
    g.save(); rr(g, cx - hw / 2, top, hw, handleL + 12 * k, hw / 2.4); g.clip(); const pat = g.createPattern(grip, 'repeat'); g.fillStyle = pat; g.setTransform(hw / 64, 0, 0, hw / 64, cx - hw / 2, top); g.fillRect(0, 0, 64, (handleL + 12 * k) * 64 / hw); g.setTransform(1, 0, 0, 1, 0, 0);
    const hg = g.createLinearGradient(cx - hw / 2, 0, cx + hw / 2, 0); hg.addColorStop(0, 'rgba(0,0,0,.45)'); hg.addColorStop(0.4, 'rgba(255,255,255,.14)'); hg.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = hg; g.fillRect(cx - hw / 2, top, hw, handleL + 12 * k); g.restore(); };
  handle(fx);
  // --- edge view (spine profile, bow, toe) ---
  const ex = W * 0.78, prof = t => spineDepth(S, t) * 1000 * k, edgeW = S.edge * 1000 * k;
  const edgeShape = () => { g.beginPath(); const N = 40; g.moveTo(ex - edgeW / 2, bladeTop - 10 * k);
    for (let i = 0; i <= N; i++) { const t = 1 - i / N, y = bladeTop + bladeL * (1 - t); const bow = Math.sin(Math.PI * t) * 4 * k; g.lineTo(ex - edgeW / 2 + bow, y); }
    for (let i = 0; i <= N; i++) { const t = i / N, y = bladeTop + bladeL * (1 - t); const bow = Math.sin(Math.PI * t) * 4 * k; g.lineTo(ex - edgeW / 2 + bow + prof(t), y); }
    const hc = ex - edgeW / 2 + S.depth * 500 * k; g.quadraticCurveTo(hc + 14 * k, bladeTop - 4 * k, hc + 9 * k, bladeTop - 22 * k); g.lineTo(hc - 9 * k, bladeTop - 22 * k); g.quadraticCurveTo(hc - 14 * k, bladeTop - 4 * k, ex - edgeW / 2, bladeTop - 10 * k); g.closePath(); };
  shadow(() => { edgeShape(); g.fillStyle = '#d9bb84'; g.fill(); });
  g.save(); edgeShape(); g.clip(); g.drawImage(atlas, BAT_UV.edgeA[0] * 256, 0, (BAT_UV.edgeA[1] - BAT_UV.edgeA[0]) * 256, 1024, ex - edgeW / 2, bladeTop, edgeW, bladeL);
  const eg = g.createLinearGradient(ex - edgeW / 2, 0, ex + S.depth * 1000 * k, 0); eg.addColorStop(0, 'rgba(255,255,255,.12)'); eg.addColorStop(0.45, 'rgba(0,0,0,0)'); eg.addColorStop(1, 'rgba(90,55,20,.35)'); g.fillStyle = eg; g.fillRect(ex - 40, bladeTop - 30, 120, bladeL + 40); g.restore();
  edgeShape(); g.strokeStyle = 'rgba(70,45,15,.55)'; g.lineWidth = 1.2; g.stroke();
  handle(ex - edgeW / 2 + S.depth * 500 * k);
  g.font = `700 ${Math.round(10 * W / 240)}px ${FONT}`; g.fillStyle = 'rgba(60,40,20,.55)'; g.textAlign = 'center'; g.fillText('FACE', fx, H - 6); g.fillText('EDGE', ex, H - 6);
  return c;
}
