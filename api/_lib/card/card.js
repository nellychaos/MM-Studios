// The MM Studios share card (SOCIAL.md): one 1200 x 630 PNG per challenge, for the Open Graph and X link previews and the
// in-game share. Built as an SVG in the MM Studios design (Easter Brown ground, cream type, one orange note: the key moment and
// Scout), then drawn by resvg with the brand fonts (TTF copies of core/brand/fonts, latin only). The art files here are copies
// of core/brand/scout-silhouette.svg and core/brand/mm-ears-cream.png, kept next to the code so the function bundle has them.
const fs = require('fs'), path = require('path');

const W = 1200, H = 630, PAD = 64, TEXT_W = 760; // Scout stands to the right of TEXT_W
const C = { ground: '#0A0805', cream: '#F2EBE8', ink2: '#C2BAB8', ink3: '#877A78', orange: '#FF5408' };
const FONTS = ['Inter-600.ttf', 'Inter-800.ttf', 'InstrumentSerif-400.ttf'].map(f => path.join(__dirname, 'fonts', f));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const read = (f, enc) => { try { return fs.readFileSync(path.join(__dirname, f), enc); } catch (e) { return null; } };
const SCOUT = (() => { const s = read('scout-silhouette.svg', 'utf8'), m = s && /<path[^>]*\/>/.exec(s); return m ? m[0].replace(/fill="[^"]*"/, `fill="${C.orange}"`) : ''; })();
const EARS = (() => { const b = read('mm-ears-cream.png'); return b ? 'data:image/png;base64,' + b.toString('base64') : ''; })();

// the width of a line of Inter or Instrument Serif, near enough to fit text (average glyph widths of these fonts)
const width = (s, size, k) => String(s).length * size * k;
// a line that must fit: smaller down to min, then cut with '...'
function fit(s, size, min, maxW, k) {
  s = String(s || ''); let z = size; while (z > min && width(s, z, k) > maxW) z -= 2;
  while (s.length > 4 && width(s, z, k) > maxW) s = s.slice(0, -4).trimEnd() + '...';
  return { s, z };
}

// m: { kicker, headline, subline, moment, standing, name, link }
function svg(m) {
  const t = (x, y, size, weight, fill, s, o = {}) => `<text x="${x}" y="${y}" font-family="${o.family || 'Inter'}" font-weight="${weight}" font-size="${size}" fill="${fill}"${o.ls ? ` letter-spacing="${o.ls}"` : ''}>${esc(s)}</text>`;
  const head = fit(m.headline, 168, 96, TEXT_W, 0.42), sub = fit(m.subline, 30, 22, TEXT_W, 0.56), mom = fit(m.moment, 38, 26, TEXT_W, 0.6);
  const std = fit(m.standing, 28, 20, TEXT_W, 0.56), ask = fit(m.name ? `Can you beat ${m.name}?` : 'Can you beat it?', 42, 28, TEXT_W, 0.6), kick = fit(m.kicker, 24, 18, TEXT_W, 0.68);
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${C.ground}"/><rect width="${W}" height="12" fill="${C.orange}"/>
  ${EARS ? `<image x="${PAD}" y="52" width="27" height="36" xlink:href="${EARS}"/>` : ''}
  ${t(PAD + 40, 80, 22, 600, C.ink3, 'MM STUDIOS', { ls: 3 })}
  ${t(PAD, 150, kick.z, 600, C.ink2, kick.s.toUpperCase(), { ls: 2 })}
  ${t(PAD - 4, 300, head.z, 400, C.cream, head.s, { family: 'Instrument Serif' })}
  ${sub.s ? t(PAD, 356, sub.z, 600, C.ink2, sub.s) : ''}
  ${mom.s ? t(PAD, 418, mom.z, 800, C.orange, mom.s) : ''}
  ${std.s ? t(PAD, 466, std.z, 600, C.ink2, std.s) : ''}
  ${t(PAD, 548, ask.z, 800, C.cream, ask.s)}
  ${t(PAD, 590, 24, 600, C.ink3, m.link || '')}
  ${SCOUT ? `<svg x="${W - PAD - 250}" y="56" width="250" height="567" viewBox="0 0 441 1000">${SCOUT}</svg>` : ''}
</svg>`;
}

let Resvg = null;
function png(m) {
  if (!Resvg) Resvg = require('@resvg/resvg-js').Resvg;
  const r = new Resvg(svg(m), { fitTo: { mode: 'width', value: W }, font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Inter' } });
  return r.render().asPng();
}

module.exports = { svg, png, fit, W, H };
