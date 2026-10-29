// Preview images (1200x630 PNG) for challenge and result links: SVG drawn here, rendered with resvg and the brand fonts.
const path = require('path');
const F = n => path.join(__dirname, 'og', n + '.ttf');
const FONTS = [F('BarlowCondensed-800'), F('Inter-600'), F('Inter-400')];
const COLORS = { smash: '#D9A62E', sixes: '#3E7CB1', golf3: '#5A9B44' };
const color = g => COLORS[g] || '#e8772e';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fit = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 3).trimEnd() + '...' : s; };

function svg(o) {
  const big = fit(o.summary, 26), size = big.length > 18 ? 96 : 124;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#2a1f1a"/><rect x="0" y="0" width="1200" height="14" fill="${o.color}"/>
  <rect x="60" y="70" width="1080" height="490" rx="28" fill="#3a2c24"/>
  <text x="110" y="160" font-family="Inter" font-weight="600" font-size="34" fill="${o.color}" letter-spacing="2">${esc(fit(o.game, 30).toUpperCase())}</text>
  <text x="110" y="232" font-family="Inter" font-weight="600" font-size="44" fill="#f3e9d8">${esc(fit(o.from, 22))} ${esc(o.kicker || 'challenges you')}</text>
  <text x="106" y="${232 + 40 + size}" font-family="Barlow Condensed ExtraBold" font-size="${size}" fill="#f3e9d8">${esc(big)}</text>
  <text x="110" y="500" font-family="Inter" font-weight="400" font-size="32" fill="#c9b9a3">${esc(o.line || 'Same round. Can you beat it? No sign-up.')}</text>
  ${o.verified ? `<text x="1090" y="160" text-anchor="end" font-family="Inter" font-weight="600" font-size="26" fill="#c9b9a3">Replay checked</text>` : ''}
  <text x="1140" y="605" text-anchor="end" font-family="Barlow Condensed ExtraBold" font-size="30" fill="#c9b9a3" letter-spacing="3">MM STUDIOS</text>
</svg>`;
}
function png(svgText) {
  const { Resvg } = require('@resvg/resvg-js');
  return new Resvg(svgText, { font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: 'Inter' }, fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}
const challenge = o => png(svg(Object.assign({}, o)));
module.exports = { svg, png, challenge, color };
