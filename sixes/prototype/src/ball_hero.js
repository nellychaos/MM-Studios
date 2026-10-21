// Bowler-select hero ball. Own small WebGL canvas, rendered only while visible, disposed on leave. Visual only (never read by sim).
// Parody brands (no real marks): HOPABURRA (Kookaburra-style, MCG + white T20), BUCKS (Dukes-style, Lord's), BG Test (SG-style, Eden Tests).
// Reference notes + sources: BALL_REF.md.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export const BALL_STYLES = {
  hopaburra: { brand: 'HOPABURRA', line2: 'TURF', line3: 'MADE IN AUSTRALIA', spec: '156g', mark: 'leap',
    rows: [[1, 1.0, 'hand'], [2, 0.42, 'mc'], [3, 0.42, 'mc']], clearcoat: 1.0, ccRough: 0.12, rough: 0.42 },
  bucks: { brand: 'BUCKS', line2: 'SPECIAL TEST', line3: 'HAND STITCHED', spec: '5\u00BD oz', mark: 'crown',
    rows: [[1, 1.0, 'hand'], [2, 0.95, 'hand'], [3, 0.9, 'hand']], clearcoat: 0.55, ccRough: 0.3, rough: 0.5 },
  bg: { brand: 'BG', line2: 'TEST', line3: 'BURROW GREENLANDS', spec: 'HAND MADE', mark: 'shield',
    rows: [[0.85, 1.15, 'hand'], [1.7, 1.1, 'hand'], [2.55, 1.05, 'hand']], clearcoat: 0.45, ccRough: 0.35, rough: 0.55 }
};
const COLOURS = {
  red: { base: '#7c0f14', dark: '#4e080b', thread: '#efe6d2', scuff: '#c46a5e' },
  dukesRed: { base: '#5e0a0d', dark: '#3a0506', thread: '#f1e9d6', scuff: '#b8705f' },
  white: { base: '#f3f0e8', dark: '#d9d4c6', thread: '#3a3d38', scuff: '#c9c1ad' },
  pink: { base: '#e5468f', dark: '#b52f6c', thread: '#1b1b1b', scuff: '#f0a1c0' }
};
// venue/format -> which ball (pink if a format ever sets dayNight)
export function ballFor(vid, F) {
  if (F && F.dayNight) return { style: vid === 'english' ? 'bucks' : vid === 'subcontinent' ? 'bg' : 'hopaburra', colour: 'pink', label: 'pink ball' };
  if (F && F.format === 'T20') return { style: 'hopaburra', colour: 'white', label: 'Hopaburra white' };
  if (vid === 'english') return { style: 'bucks', colour: 'dukesRed', label: 'Bucks red' };
  if (vid === 'subcontinent') return { style: 'bg', colour: 'red', label: 'BG Test red' };
  return { style: 'hopaburra', colour: 'red', label: vid === 'nets' ? 'Hopaburra net ball' : 'Hopaburra Turf red' };
}

// deterministic hash noise
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Equirect maps. W x H, equator (primary seam) at y = H/2. Quarter seam: top half along meridians u=.25/.75, bottom half u=0/.5.
function buildMaps(styleId, colourId, W) {
  const S = BALL_STYLES[styleId], P = COLOURS[colourId], H = W / 2, R = rng(styleId.length * 977 + colourId.length * 31);
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const col = mk(), hgt = mk(), mr = mk(); // mr: R unused, G roughness, B metalness
  const g = col.getContext('2d'), h = hgt.getContext('2d'), m = mr.getContext('2d');
  const k = W / 2048, mmPx = W / (Math.PI * 72); // px per mm along equator (72 mm ball)
  // base + leather grain
  g.fillStyle = P.base; g.fillRect(0, 0, W, H);
  h.fillStyle = 'rgb(128,128,128)'; h.fillRect(0, 0, W, H);
  m.fillStyle = `rgb(0,${Math.round(S.rough * 255)},0)`; m.fillRect(0, 0, W, H);
  for (let i = 0; i < 9000 * k * k * 4; i++) {
    const x = R() * W, y = R() * H, r = (0.6 + R() * 1.6) * k * 1.4, sx = 1 / Math.max(0.2, Math.cos((y / H - 0.5) * Math.PI));
    const a = 0.05 + R() * 0.08;
    g.fillStyle = R() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a * 0.5})`;
    g.beginPath(); g.ellipse(x, y, r * sx, r, 0, 0, 7); g.fill();
    h.fillStyle = `rgba(${R() < 0.5 ? 0 : 255},${R() < 0.5 ? 0 : 255},${R() < 0.5 ? 0 : 255},0.06)`;
    h.beginPath(); h.ellipse(x, y, r * sx, r, 0, 0, 7); h.fill();
  }
  // subtle hemisphere tone shift (two cups dyed separately)
  g.fillStyle = 'rgba(0,0,0,0.05)'; g.fillRect(0, H / 2, W, H / 2);
  // quarter seam: fine flush groove + tiny invisible stitch dimples
  const quarter = (x, y0, y1) => {
    h.strokeStyle = 'rgba(60,60,60,0.9)'; h.lineWidth = 1.6 * k; h.beginPath(); h.moveTo(x, y0); h.lineTo(x, y1); h.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = 1.3 * k; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke();
  };
  const qTop = [0.25, 0.75], qBot = [0, 0.5];
  qTop.forEach(u => quarter(u * W, H * 0.04, H * 0.5 - 3 * mmPx * 1.0)); qBot.forEach(u => { quarter(u * W + 0.5, H * 0.5 + 3 * mmPx, H * 0.96); if (u === 0) quarter(W - 0.5, H * 0.5 + 3 * mmPx, H * 0.96); });
  // primary seam: central joint groove + rows each side
  const y0 = H / 2;
  h.fillStyle = 'rgb(70,70,70)'; h.fillRect(0, y0 - 0.9 * mmPx * 0.5, W, 0.9 * mmPx);
  g.fillStyle = P.dark; g.fillRect(0, y0 - 0.5 * mmPx * 0.5, W, 0.5 * mmPx);
  const stitchLen = 2.6 * mmPx, gap = 0.9 * mmPx;
  for (const side of [-1, 1]) for (const [off, prom, kind] of S.rows) {
    const mc = kind !== 'hand'; // machine rows: long, thin, steeply slanted, tightly packed (Kookaburra outer rows)
    const y = y0 + side * (off * 1.25 + 0.4) * mmPx, len = mc ? 2.3 * mmPx : stitchLen, step = mc ? 1.05 * mmPx : len + gap;
    const thick = (mc ? 0.42 : 1.05) * mmPx, slant = side * (mc ? 0.78 : 0.38);
    for (let x = (off * 7) % step; x < W + step; x += step) {
      const jx = kind === 'hand' ? (R() - 0.5) * 0.35 * mmPx : 0, jy = kind === 'hand' ? (R() - 0.5) * 0.18 * mmPx : 0;
      for (const [ctx, fill] of [[g, P.thread], [h, null]]) {
        ctx.save(); ctx.translate(x + jx, y + jy); ctx.rotate(slant);
        if (fill) {
          const gr = ctx.createLinearGradient(0, -thick / 2, 0, thick / 2); gr.addColorStop(0, fill); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, fill);
          ctx.fillStyle = colourId === 'red' || colourId === 'dukesRed' ? gr : fill; ctx.globalAlpha = 0.93;
        } else {
          const v = Math.round(128 + 127 * prom), gr = ctx.createRadialGradient(0, 0, 0, 0, 0, len / 2);
          gr.addColorStop(0, `rgb(${v},${v},${v})`); gr.addColorStop(1, 'rgb(150,150,150)'); ctx.fillStyle = gr;
        }
        ctx.beginPath(); if (mc && ctx.roundRect) ctx.roundRect(-len / 2, -thick / 2, len, thick, thick / 2); else ctx.ellipse(0, 0, len / 2, thick / 2, 0, 0, 7); ctx.fill(); ctx.restore();
      }
      // shadow notch between stitches on albedo
      if (!mc) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + len / 2, y - thick * 0.3, gap * 0.5, thick * 0.6); }
      else { g.save(); g.translate(x + jx + 0.5 * mmPx, y); g.rotate(slant); g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(-len / 2, -0.12 * mmPx, len, 0.24 * mmPx); g.restore(); }
    }
  }
  // thread rows also rougher, non-metal
  m.fillStyle = 'rgb(0,200,0)'; m.fillRect(0, y0 - 5 * mmPx, W, 10 * mmPx);
  // gold-foil stamping. Crest on top hemisphere centred between the quarter seams (u=0.5, lat ~32deg); spec on the far side.
  const gold = (ctx, foilBright) => {
    if (colourId === 'white') return '#1c1c1c'; // white balls carry black print
    const gr = ctx.createLinearGradient(-60, -40, 60, 40); gr.addColorStop(0, '#8a6514'); gr.addColorStop(0.35, '#f7d873'); gr.addColorStop(0.55, '#c9971f'); gr.addColorStop(1, '#f3cf62'); return gr;
  };
  const stamp = (u, lat, draw) => {
    const sx = 1 / Math.cos(lat), cx = u * W, cy = H / 2 - (lat / Math.PI) * H;
    for (const [ctx, layer] of [[g, 'col'], [h, 'h'], [m, 'm']]) {
      ctx.save(); ctx.translate(cx, cy); ctx.scale(sx * k * 1.6, k * 1.6); ctx.globalAlpha = 1; draw(ctx, layer); ctx.restore();
    }
  };
  const ink = (ctx, layer) => layer === 'col' ? gold(ctx, true) : layer === 'h' ? 'rgb(112,112,112)' : colourId === 'white' ? 'rgb(0,90,0)' : 'rgb(0,70,255)';
  const crest = (ctx, layer) => {
    const f = ink(ctx, layer); ctx.fillStyle = f; ctx.strokeStyle = f; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3;
    ctx.font = `900 ${S.brand.length > 4 ? 30 : 46}px Georgia, 'Times New Roman', serif`;
    ctx.fillText(S.brand, 0, -46);
    // mark
    ctx.save(); ctx.translate(0, 4);
    if (S.mark === 'leap') { // leaping rabbit in an oval
      ctx.beginPath(); ctx.ellipse(0, 0, 34, 22, 0, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(-2, 4, 15, 8, -0.25, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(13, -3, 6, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(14, -14, 2.4, 8, 0.35, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(19, -12, 2.2, 7, 0.75, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-16, 10, 9, 2.6, 0.4, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(-17, 1, 3, 0, 7); ctx.fill();
    } else if (S.mark === 'crown') { // carrot-topped crown over a shield
      ctx.beginPath(); ctx.moveTo(-22, 2); ctx.lineTo(-22, -14); ctx.lineTo(-11, -4); ctx.lineTo(0, -20); ctx.lineTo(11, -4); ctx.lineTo(22, -14); ctx.lineTo(22, 2); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-20, 8); ctx.lineTo(20, 8); ctx.lineTo(20, 16); ctx.quadraticCurveTo(0, 34, -20, 16); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 18, 3, 8, 0, 0, 7); ctx.fill();
    } else { // shield with ears
      ctx.beginPath(); ctx.moveTo(-20, -10); ctx.lineTo(20, -10); ctx.lineTo(20, 6); ctx.quadraticCurveTo(0, 28, -20, 6); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(-7, -20, 3.2, 10, -0.2, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(7, -20, 3.2, 10, 0.2, 0, 7); ctx.fill();
      ctx.font = '900 18px Georgia, serif'; ctx.fillText('BG', 0, 2);
    }
    ctx.restore();
    ctx.font = '700 17px Georgia, serif'; ctx.fillText(S.line2, 0, 44);
    ctx.font = '600 9px Georgia, serif'; ctx.fillText(S.line3, 0, 60);
  };
  stamp(0.5, 0.56, crest);
  stamp(0.0, 0.5, (ctx, layer) => { const f = ink(ctx, layer); ctx.fillStyle = f; ctx.textAlign = 'center'; ctx.font = '700 16px Georgia, serif'; ctx.fillText(S.spec, 0, 0); });
  // foil wear: knock flecks out of the stamped areas, then scuffs
  for (let i = 0; i < 260; i++) {
    const x = W * (0.42 + R() * 0.16), y = H * (0.12 + R() * 0.24), r = (0.5 + R() * 2) * k;
    g.fillStyle = P.base; g.globalAlpha = 0.7; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 1;
  }
  for (let i = 0; i < 14; i++) {
    const x = R() * W, y = H * (0.15 + R() * 0.7), rx = (8 + R() * 30) * k, ry = (2 + R() * 6) * k, a = R() * 3;
    g.fillStyle = P.scuff; g.globalAlpha = 0.12 + R() * 0.12; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); g.globalAlpha = 1;
    m.fillStyle = 'rgb(0,190,0)'; m.beginPath(); m.ellipse(x, y, rx, ry, a, 0, 7); m.fill();
    h.fillStyle = 'rgba(100,100,100,0.4)'; h.beginPath(); h.ellipse(x, y, rx * 0.8, ry * 0.6, a, 0, 7); h.fill();
  }
  return { col, hgt, mr, normal: heightToNormal(hgt, 3.2) };
}

function heightToNormal(src, strength) {
  const W = src.width, H = src.height, d = src.getContext('2d').getImageData(0, 0, W, H).data;
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const oc = out.getContext('2d'), img = oc.createImageData(W, H), o = img.data;
  const hv = (x, y) => d[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (hv(x - 1, y) - hv(x + 1, y)) * strength, dy = (hv(x, y + 1) - hv(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), i = (y * W + x) * 4;
    o[i] = (dx / l * 0.5 + 0.5) * 255; o[i + 1] = (dy / l * 0.5 + 0.5) * 255; o[i + 2] = (1 / l * 0.5 + 0.5) * 255; o[i + 3] = 255;
  }
  oc.putImageData(img, 0, 0); return out;
}

// createBallHero(container, { style, colour, size, spin, still, angle })
export function createBallHero(container, opts = {}) {
  const style = BALL_STYLES[opts.style] ? opts.style : 'hopaburra', colour = COLOURS[opts.colour] ? opts.colour : 'red';
  const size = opts.size || 180, mobile = /Android|iPhone|iPad/i.test(navigator.userAgent);
  const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: !!opts.still });
  renderer.setPixelRatio(dpr); renderer.setSize(size, size); renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const canvas = renderer.domElement; canvas.className = 'ss-ball-canvas'; canvas.style.cssText = `position:static;display:block;width:${size}px;height:${size}px;inset:auto;z-index:auto;pointer-events:none`; canvas.setAttribute('aria-hidden', 'true');
  container.appendChild(canvas);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.01, 10); cam.position.set(0, 0.01, 0.215);
  const pmrem = new THREE.PMREMGenerator(renderer), env = pmrem.fromScene(new RoomEnvironment(), 0.03).texture; scene.environment = env; pmrem.dispose();
  const key = new THREE.DirectionalLight(0xfff1dc, 2.4); key.position.set(0.4, 0.5, 0.6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xcfe0ff, 1.1); rim.position.set(-0.6, 0.3, -0.5); scene.add(rim);
  const maps = buildMaps(style, colour, mobile ? 1024 : 2048);
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.wrapS = THREE.RepeatWrapping; return t; };
  const S = BALL_STYLES[style], T = [tex(maps.col, true), tex(maps.normal), tex(maps.mr), tex(maps.hgt)];
  const mat = new THREE.MeshPhysicalMaterial({ map: T[0], normalMap: T[1], normalScale: new THREE.Vector2(1, 1), roughnessMap: T[2], metalnessMap: T[2],
    roughness: 1, metalness: 1, displacementMap: T[3], displacementScale: 0.0011, displacementBias: -0.00055,
    clearcoat: S.clearcoat, clearcoatRoughness: S.ccRough, envMapIntensity: 0.9 });
  const geo = new THREE.SphereGeometry(0.036, mobile ? 160 : 256, mobile ? 80 : 128);
  const ball = new THREE.Mesh(geo, mat), pivot = new THREE.Group(); pivot.add(ball); scene.add(pivot);
  pivot.rotation.set(0.42, 0, -0.22); // seam tilted like a wobble-seam release
  ball.rotation.y = opts.angle != null ? opts.angle : -Math.PI / 2; // crest toward camera first
  let raf = 0, visible = true, last = 0, alive = true;
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { visible = es[0].isIntersecting; kick(); }) : null; io && io.observe(canvas);
  const onVis = () => kick(); document.addEventListener('visibilitychange', onVis);
  function frame(t) {
    raf = 0; if (!alive || !visible || document.hidden) return;
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 0; last = t;
    if (!opts.still) ball.rotation.y += dt * (opts.spin != null ? opts.spin : 0.35);
    renderer.render(scene, cam);
    if (!opts.still) raf = requestAnimationFrame(frame);
  }
  function kick() { if (!raf && alive) { last = 0; raf = requestAnimationFrame(frame); } }
  kick();
  return {
    canvas, style, colour,
    attach(el) { if (canvas.parentNode !== el) el.appendChild(canvas); io && (io.disconnect(), io.observe(canvas)); kick(); },
    render() { renderer.render(scene, cam); },
    dispose() {
      alive = false; if (raf) cancelAnimationFrame(raf); io && io.disconnect(); document.removeEventListener('visibilitychange', onVis);
      geo.dispose(); mat.dispose(); T.forEach(t => t.dispose()); env.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
    }
  };
}
