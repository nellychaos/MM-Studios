// Scout Smash access settings and checks: reduce motion, larger text and a high-contrast HUD, plus the colour and
// contrast maths the tests use and the score line for the screen-reader live region. Each setting follows the device
// (prefers-reduced-motion, the browser text size, prefers-contrast) until the player picks On or Off in Settings.
// Presentation only: nothing here reaches the sim, so the rules and the daily are the same for every player.
// ACCESSIBILITY.md has the audit behind it. Pure JS: it runs in the browser (window.SmashA11y) and in node (test.js).
(function (root) {
  const KEYS = { motion: 'sm_motion', text: 'sm_text', contrast: 'sm_contrast' };
  const ON = { motion: 'reduce', text: 'large', contrast: 'high' }, OFF = { motion: 'full', text: 'normal', contrast: 'normal' };
  const TEXT_SCALE = 1.25; // Larger text: the HUD and the menus at 125%

  // what the device asks for; a root font of 19 px or more means the player has set a larger browser text size
  function device(win) {
    const mq = q => { try { return !!(win && win.matchMedia && win.matchMedia(q).matches); } catch (e) { return false; } };
    let fs = 16; try { fs = parseFloat(win.getComputedStyle(win.document.documentElement).fontSize) || 16; } catch (e) { /* no DOM */ }
    return { motion: mq('(prefers-reduced-motion: reduce)'), text: fs >= 19, contrast: mq('(prefers-contrast: more)') || mq('(forced-colors: active)') };
  }
  // get(key) reads the stored choice ('' or null = not chosen, so the device decides)
  function read(get, dev) {
    const out = { chosen: {} };
    for (const k of ['motion', 'text', 'contrast']) { const v = get(KEYS[k]); out.chosen[k] = v === ON[k] || v === OFF[k]; out[k] = out.chosen[k] ? v === ON[k] : !!(dev && dev[k]); }
    return { reduceMotion: out.motion, largeText: out.text, highContrast: out.contrast, chosen: out.chosen, textScale: out.text ? TEXT_SCALE : 1 };
  }
  const value = (k, on) => (on ? ON[k] : OFF[k]);
  // the page attributes the CSS keys on (the same names are proposed for the core, so Sixes can share the rules)
  function apply(doc, P) {
    const h = doc.documentElement;
    h.toggleAttribute('data-mms-motion', P.reduceMotion); if (P.reduceMotion) h.setAttribute('data-mms-motion', 'reduce');
    h.toggleAttribute('data-mms-text', P.largeText); if (P.largeText) h.setAttribute('data-mms-text', 'large');
    h.toggleAttribute('data-mms-contrast', P.highContrast); if (P.highContrast) h.setAttribute('data-mms-contrast', 'high');
  }

  // ---- the HUD colours. Each signal has a second cue that is not colour (ACCESSIBILITY.md, colour-only signals) ----
  // phase ring: blue = POSITION (a plain ring), orange = FOOTWORK (the ring with four marks); a cream edge keeps it 3:1 on every court
  // timing ring: cream while it shrinks, green and double at the release window, magenta and dashed once it is late
  const HUD = { position: '#6CC4FF', footwork: '#FF5408', edge: '#F2EBE8', halo: '#0A0805', idle: '#F2EBE8', go: '#3BE37A', late: '#FF4FD8', mark: '#F2EBE8' };

  // ---- contrast (WCAG 2.2 relative luminance) ----
  const hex = h => { const s = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16)); };
  const lin = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const lum = rgb => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
  const ratioL = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const ratio = (a, b) => ratioL(lum(typeof a === 'string' ? hex(a) : a), lum(typeof b === 'string' ? hex(b) : b));
  const over = (fg, a, bg) => fg.map((v, i) => Math.round(v * a + bg[i] * (1 - a)));

  // ---- colour vision: Machado, Oliveira and Fernandes (2009), full severity, in linear RGB ----
  const CVD = {
    protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
    deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
    tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]]
  };
  const enc = v => { v = Math.max(0, Math.min(1, v)); return Math.round((v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055) * 255); };
  function simulate(rgb, type) { const l = rgb.map(lin), M = CVD[type]; return M.map(r => enc(r[0] * l[0] + r[1] * l[1] + r[2] * l[2])); }
  function lab(rgb) {
    const [r, g, b] = rgb.map(lin), x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, y = 0.2126 * r + 0.7152 * g + 0.0722 * b, z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
    const f = t => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116), fx = f(x), fy = f(y), fz = f(z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }
  const dE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
  // the smallest colour difference between two colours for normal vision and the three full colour-vision deficiencies
  function worstDelta(a, b) { const A = hex(a), B = hex(b); return Math.min(dE(A, B), ...Object.keys(CVD).map(t => dE(simulate(A, t), simulate(B, t)))); }

  // ---- the live region: one plain sentence after each point, game, set and drill ball ----
  const WORD = { 0: 'love', 15: '15', 30: '30', 40: '40' };
  function scoreLine(M, names, Sc) {
    const L = Sc.label(M, names), p = M.points, sv = Sc.serverOf(M);
    if (M.winner != null) return `Game, set and match ${names[M.winner]}.`;
    let pts;
    if (M.tiebreak) pts = `${names[0]} ${p[0]}, ${names[1]} ${p[1]} in the tiebreak`;
    else if (p[0] >= 3 && p[1] >= 3) pts = p[0] === p[1] ? 'Deuce' : `Advantage ${names[p[0] > p[1] ? 0 : 1]}`;
    else { const c = i => WORD[[0, 15, 30, 40][Math.min(3, p[i])]]; pts = p[0] === p[1] ? (p[0] ? `${c(0)} all` : '') : `${c(sv)}-${c(1 - sv)}`; }
    const games = M.fmt.tiebreakOnly ? '' : `Games ${names[0]} ${L.games[0]}, ${names[1]} ${L.games[1]}`;
    const big = Sc.bigPoint(M), serve = `${names[sv]} to serve`;
    return [pts, big, games, serve].filter(Boolean).join('. ') + '.';
  }

  const API = { KEYS, ON, OFF, TEXT_SCALE, device, read, value, apply, HUD, hex, lum, ratio, ratioL, over, simulate, worstDelta, scoreLine };
  if (typeof module !== 'undefined') module.exports = API; else root.SmashA11y = API;
})(this);
