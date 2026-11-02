// v26.2 ONE compact per-ball card, anchored bottom-right (main.js places it each frame clear of the Footwork pad, NEXT, RUN/BACK, the drag
// area and the bowler/ball corridor). Everything after a ball goes here: headline, result chip, timing meter, stroke glyph, paws,
// sweet-spot bat, at most one short coach tip, and (tutorial) a lesson chip + end-of-stage buttons. Icons over words.
import { HK } from '../hooks.js'; // the shared __ handles: window on a dev host, private on the live site
const CSS = `
#ss-card{position:fixed;z-index:40;right:8px;bottom:120px;width:200px;box-sizing:border-box;padding:6px 8px 7px;border-radius:12px;background:rgba(10,8,5,.9);
  color:#F2EBE8;font:600 12px/1.2 var(--mms-font-ui);pointer-events:none;overflow:hidden;opacity:0;transform:translateY(6px) scale(.98);
  transition:opacity .22s,transform .22s;box-shadow:0 2px 10px rgba(0,0,0,.35);border:1px solid rgba(242,235,232,.14)}
#ss-card.on{opacity:1;transform:none}
#ss-card.pill{opacity:.78}
#ss-card.pill .ic,#ss-card.pill .tip,#ss-card.pill .acts{display:none}
#ss-card.tight .tip{display:none}
#ss-card.tighter .ic{display:none}
#ss-card .hd{display:flex;align-items:center;gap:6px;white-space:nowrap;min-width:0}
#ss-card .hl{font:800 17px/1.1 var(--mms-font-ui);letter-spacing:.02em;white-space:normal;overflow-wrap:anywhere;flex:1 1 auto;min-width:0}
#ss-card .chip{flex:0 0 auto;font:800 12px/1 var(--mms-font-ui);padding:3px 7px;border-radius:9px;background:#2E2421;color:#F2EBE8}
#ss-card .chip.run{background:#FF5408;color:#0A0805}#ss-card .chip.out{background:#E65C3B;color:#0A0805}#ss-card .chip.ok{background:#6CBFA0;color:#0A0805}#ss-card .chip.no{background:#664D47}
#ss-card .chip.ls{background:rgba(242,235,232,.14);font-weight:700}
#ss-card .ic{display:flex;align-items:center;gap:7px;margin-top:5px;min-width:0} /* Nelson 2026-10-23: the shot's name was cut short; it wraps now */
#ss-card .ic svg{flex:0 0 auto;display:block}
#ss-card .sn{white-space:normal;overflow-wrap:anywhere;line-height:1.2;min-width:0;flex:1 1 auto;font-weight:700;font-size:12px}
#ss-card .tip{display:flex;align-items:center;gap:5px;margin-top:5px;font-weight:600;font-size:11.5px;color:#F5C563;min-width:0}
#ss-card .tip span{white-space:normal;overflow-wrap:anywhere;line-height:1.2;min-width:0}
#ss-card .acts{display:flex;gap:5px;margin-top:6px;pointer-events:auto}
#ss-card .acts button{flex:1 1 0;min-width:0;font:700 11px/1 var(--mms-font-ui);padding:7px 4px;border-radius:999px;border:1px solid rgba(242,235,232,.3);background:#2E2421;color:#F2EBE8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ss-card .acts button.pri{background:#FF5408;border-color:#FF5408;color:#0A0805}
html:not([data-input=touch]) #ss-card{width:244px;font-size:13px}
html:not([data-input=touch]) #ss-card .hl{font-size:19px}
`;
const GOOD = '#6CBFA0', WARN = '#F5C563', BAD = '#E65C3B', DIM = 'rgba(242,235,232,.35)'; // the MM Studios system colours
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const isTouch = () => document.documentElement.dataset.input === 'touch' || (HK.__ctl && HK.__ctl.isTouch && HK.__ctl.isTouch());
// ---- glyphs (inline SVG, ~24 px) ----
function timingSVG(ms) { const w = 58, h = 16, mid = w / 2, pz = 15 / 80 * (w / 2 - 3), wz = 40 / 80 * (w / 2 - 3);
  const has = ms != null && isFinite(ms), x = has ? mid + clamp(ms / 80, -1, 1) * (w / 2 - 3) : mid, c = !has ? DIM : Math.abs(ms) <= 15 ? GOOD : Math.abs(ms) <= 40 ? WARN : BAD;
  return `<svg class="tm" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-label="timing ${has ? (ms < -15 ? 'early' : ms > 15 ? 'late' : 'perfect') : 'none'}">
    <rect x="3" y="7" width="${w - 6}" height="4" rx="2" fill="rgba(255,138,92,.55)"/><rect x="${mid - wz}" y="7" width="${wz * 2}" height="4" fill="rgba(255,224,102,.7)"/>
    <rect x="${mid - pz}" y="6" width="${pz * 2}" height="6" rx="1" fill="${GOOD}"/><text x="2" y="5.5" font-size="5.5" fill="${DIM}" font-family="sans-serif">E</text><text x="${w - 6}" y="5.5" font-size="5.5" fill="${DIM}" font-family="sans-serif">L</text>
    ${has ? `<path d="M${x - 4} 1 L${x + 4} 1 L${x} 7 Z" fill="${c}" stroke="#000" stroke-width=".6"/><rect x="${x - 1}" y="6" width="2" height="7" fill="${c}"/>` : `<text x="${mid - 2}" y="15.5" font-size="7" fill="${DIM}">-</text>`}</svg>`; }
// stroke glyph: the batter at the centre of a mini field, an arrow along the shot direction (0 = straight back, + = off side, right on screen)
function strokeSVG(dirDeg, kind, lofted) { const s = 24, c = 12, r = 10.5; let arrow = '';
  if (kind === 'leave') arrow = `<path d="M${c} ${c + 6} L${c} ${c - 6}" stroke="#F2EBE8" stroke-width="2" stroke-linecap="round"/><path d="M${c - 4} ${c - 3} L${c} ${c - 7} L${c + 4} ${c - 3}" fill="none" stroke="#F2EBE8" stroke-width="1.6"/>`;
  else if (kind === 'block') arrow = `<rect x="${c - 5}" y="${c - 6}" width="10" height="3" rx="1" fill="#F2EBE8"/><circle cx="${c}" cy="${c - 1}" r="1.8" fill="#ff5408"/>`;
  else if (dirDeg != null && isFinite(dirDeg)) { const a = dirDeg * Math.PI / 180, ex = c + Math.sin(a) * (r - 1), ey = c - Math.cos(a) * (r - 1), hx = Math.sin(a), hy = -Math.cos(a), px = -hy, py = hx;
    arrow = `<path d="M${c} ${c} L${ex.toFixed(1)} ${ey.toFixed(1)}" stroke="#ff5408" stroke-width="2.2" stroke-linecap="round" ${lofted ? 'stroke-dasharray="2.5 2"' : ''}/>
      <path d="M${(ex - hx * 4 + px * 3).toFixed(1)} ${(ey - hy * 4 + py * 3).toFixed(1)} L${ex.toFixed(1)} ${ey.toFixed(1)} L${(ex - hx * 4 - px * 3).toFixed(1)} ${(ey - hy * 4 - py * 3).toFixed(1)}" fill="none" stroke="#ff5408" stroke-width="1.8" stroke-linejoin="round"/>`; }
  else arrow = `<path d="M${c - 4} ${c - 4} L${c + 4} ${c + 4} M${c + 4} ${c - 4} L${c - 4} ${c + 4}" stroke="${DIM}" stroke-width="1.8"/>`;
  return `<svg width="${s}" height="${s}" viewBox="0 0 ${s} ${s}"><circle cx="${c}" cy="${c}" r="${r}" fill="rgba(80,140,60,.35)" stroke="rgba(242,235,232,.35)"/><rect x="${c - 1}" y="${c - 4}" width="2" height="8" fill="rgba(230,210,160,.6)"/>${arrow}<circle cx="${c}" cy="${c}" r="1.6" fill="#F2EBE8"/></svg>`; }
// paws: two cat paws, front (toward the bowler, up) and back; weight paw lit; rotated open (toes to off/right) / closed
function pawSVG(foot, hips, far) { const rot = hips === 'open' ? 28 : hips === 'closed' ? -28 : 0, sh = hips === 'open' ? -3 : hips === 'closed' ? 3 : 0, k = far ? 1.6 : 1;
  const paw = (x, y, on) => `<g transform="translate(${x} ${y}) rotate(${rot})"><ellipse cx="0" cy="1.2" rx="3.1" ry="2.6" fill="${on ? '#ff5408' : 'rgba(242,235,232,.5)'}"/>${[-2.6, -0.9, 0.9, 2.6].map((tx, i) => `<circle cx="${tx}" cy="${i % 3 ? -3 : -2.1}" r="1.05" fill="${on ? '#ff5408' : 'rgba(242,235,232,.5)'}"/>`).join('')}</g>`;
  return `<svg width="22" height="24" viewBox="0 0 22 24" aria-label="footwork">${paw(11 + sh * k, 6.5, foot === 'front')}${paw(11 + sh * k * 0.4, 18, foot === 'back')}</svg>`; }
// bat glyph with the contact dot: along = 0 toe .. 1 shoulder, across = -1..1 (edges); kind SWEET/EDGE/MISS
function batSVG(along, across, kind) { const has = along != null && isFinite(along), y = 25 - clamp(has ? along : 0.35, 0, 1) * 17, x = 7 + clamp(across || 0, -1, 1) * 3.4;
  const col = kind === 'SWEET' ? GOOD : /EDGE/.test(kind || '') ? BAD : WARN;
  return `<svg width="14" height="28" viewBox="0 0 14 28" aria-label="contact"><rect x="6" y="0.5" width="2" height="6" rx="1" fill="rgba(230,200,150,.85)"/><rect x="2.5" y="6" width="9" height="21" rx="2.5" fill="#e9d2a6" stroke="#8a6a44" stroke-width=".8"/>
    <ellipse cx="7" cy="${25 - 0.33 * 17}" rx="3" ry="2.6" fill="rgba(125,255,138,.25)"/>${has && kind !== 'MISS' ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.3" fill="${col}" stroke="#000" stroke-width=".6"/>` : `<circle cx="7" cy="16" r="2.3" fill="none" stroke="${DIM}" stroke-dasharray="1.5 1.2"/>`}</svg>`; }
const ICON = {
  clock: `<svg width="13" height="13" viewBox="0 0 13 13"><circle cx="6.5" cy="6.5" r="5.5" fill="none" stroke="#ffd9b8" stroke-width="1.4"/><path d="M6.5 3.3V6.6L8.8 8" stroke="#ffd9b8" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>`,
  paw: `<svg width="13" height="13" viewBox="-6.5 -6.5 13 13"><ellipse cx="0" cy="2" rx="3.2" ry="2.7" fill="#ffd9b8"/>${[-3, -1, 1, 3].map((x, i) => `<circle cx="${x}" cy="${i % 3 ? -3.4 : -2.4}" r="1.2" fill="#ffd9b8"/>`).join('')}</svg>`,
  bat: `<svg width="13" height="13" viewBox="0 0 13 13"><path d="M3 12L9.5 3.5M8.5 2.5l2 2" stroke="#ffd9b8" stroke-width="2.6" stroke-linecap="round"/></svg>`,
  stumps: `<svg width="13" height="13" viewBox="0 0 13 13"><path d="M3.5 3v9M6.5 3v9M9.5 3v9M2.5 2.4h8" stroke="#ffd9b8" stroke-width="1.4" stroke-linecap="round"/></svg>`,
  arrow: `<svg width="13" height="13" viewBox="0 0 13 13"><path d="M2 11L11 2M5 2h6v6" stroke="#ffd9b8" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>` };
const words = (s, n = 8) => { const w = String(s || '').trim().split(/\s+/).filter(Boolean); return w.length > n ? w.slice(0, n).join(' ') : w.join(' '); };
const SHOTNAME = { 'back cut': 'Cut', 'late cut': 'Late cut', 'forward cut': 'Fwd cut', 'upper cut': 'Upper cut', 'straight drive': 'Straight', 'cover drive': 'Cover drive', 'on drive': 'On drive', 'check drive': 'Drive', 'back-foot punch': 'Punch', 'leg glance': 'Glance', 'top edge': 'Top edge', 'played on': 'Played on' };
function shotName(d, sw, S) { if (S.bat && S.bat.leave) return 'Leave'; if (!sw) return 'No shot'; const s = d.shot || ''; if (!s) return S.hit ? 'Shot' : 'Swing';
  if (/defence/.test(s)) return 'Block'; return SHOTNAME[s] || (s[0].toUpperCase() + s.slice(1)); }
function headline(S, d, extra) { const R = S.result || {}, how = String(R.how || ''), N = R.nets || (extra && extra.nets) || null, sw = S.bat && S.bat.swing;
  if (R.out) { if (/played on/i.test(how) || R.playedOn) return 'Played on'; if (/^BOWLED/.test(how)) return 'Bowled'; if (/^LBW/.test(how)) return 'LBW';
    if (/CAUGHT/.test(how)) return /WOULD BE/.test(how) ? 'Caught' : 'Caught'; if (/RUN OUT/.test(how)) return 'Run out'; if (/STUMPED/.test(how)) return 'Stumped'; return 'Out'; }
  if (/NOT OUT/.test(how)) return 'Not out';
  const runs = R.runs || 0, rope = N && N.rope;
  if (runs >= 6 || (rope && N.inAir)) return 'SIX'; if (runs === 4 || rope) return 'FOUR';
  if (d.dodge === 'over') return 'Just over'; if (d.dodge === 'past' && !S.hit) return 'Beaten';
  if (S.drop) return 'Dropped';
  if (!sw) return S.bat && S.bat.leave ? 'Left' : 'Left';
  if (!S.hit) return 'Beaten';
  if (/EDGE/.test(d.contact || '') || /edge/.test(d.shot || '')) return 'Edged';
  if (/defence/.test(d.shot || '')) return 'Blocked';
  if (d.contact === 'CRAMPED') return 'Cramped';
  if (d.contact === 'SWEET') return runs ? (runs === 1 ? '1 run' : runs + ' runs') : 'Middled';
  return runs ? (runs === 1 ? '1 run' : runs + ' runs') : 'Mistimed'; }
function resultChip(S, extra) { const R = S.result || {}, N = R.nets;
  if (extra && extra.pass != null) return extra.pass ? { t: '✓', c: 'ok' } : { t: '✗', c: 'no' };
  if (R.out) return { t: 'OUT', c: 'out' };
  if (N) { const p = N.projRuns; return p ? { t: '≈' + p, c: 'run' } : { t: '0', c: '' }; }
  return R.runs ? { t: '+' + R.runs, c: 'run' } : { t: '0', c: '' }; }
// one short coach tip (<= 8 words), only when it is relevant
function autoTip(S, d) { const R = S.result || {}, sw = S.bat && S.bat.swing, T = isTouch(), e = d.timingErrMs, c = d.contact || '';
  if (R.out && /^BOWLED/.test(R.how || '') && S.bat && S.bat.leave) return ['stumps', 'Only leave balls missing the stumps'];
  if (R.out && /^LBW/.test(R.how || '')) return d.lbwShuffle ? ['paw', 'Shuffled across: pads in line'] : ['bat', 'Get bat, not pad, to it'];
  if (/NOT OUT/.test(R.how || '')) return ['stumps', "Umpire's call: not out"];
  if (!sw) return null;
  const RX = typeof window !== 'undefined' && HK.__G && HK.__G.scheme === 'react'; // React: the flick is the footwork
  if (/miss/.test(c) && /over/.test(c)) return ['paw', RX ? 'Short ball: flick across or down (back foot)' : T ? 'Short ball: back foot (pad down)' : 'Short ball: back foot (S)'];
  if (/miss/.test(c) && /under/.test(c)) return ['paw', RX ? 'Full ball: flick up (front foot)' : T ? 'Full ball: front foot (pad up)' : 'Full ball: front foot (W)'];
  if (/miss/.test(c)) return ['paw', 'Move to get in line'];
  if (e != null && Math.abs(e) > 40) return ['clock', e < 0 ? 'Early: let go a little later' : 'Late: let go a little sooner'];
  if (c === 'CRAMPED' || d.cramped) return ['paw', 'Too close: give yourself room'];
  if (d.footwork && !d.footwork.matched && Math.abs(d.footwork.faceDeg || 0) >= 8) return ['paw', (d.footwork.faceDeg < 0 ? 'Open hips for that shot' : 'Close hips for that shot') + (T ? '' : d.footwork.faceDeg < 0 ? ' (A)' : ' (D)')];
  if (/EDGE/.test(c)) return ['bat', 'Watch it onto the middle'];
  return null; }
export function createBallCard() {
  if (HK.__ssCard) return HK.__ssCard;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const el = document.createElement('div'); el.id = 'ss-card'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); document.body.appendChild(el);
  let state = 'hidden', onAct = null, model = null;
  el.addEventListener('click', e => { const b = e.target.closest('button[data-act]'); if (!b) return; e.stopPropagation(); if (onAct) onAct(b.dataset.act); });
  ['pointerdown', 'mousedown', 'touchstart', 'contextmenu'].forEach(ev => el.addEventListener(ev, e => { if (e.target.closest('button')) e.stopPropagation(); }));
  function render(m) { model = m; onAct = m.onAct || null;
    const ch = m.chip ? `<span class="chip ${m.chip.c || ''}">${esc(m.chip.t)}</span>` : '', ls = m.lesson ? `<span class="chip ls">${esc(m.lesson)}</span>` : '';
    const ic = m.icons === false ? '' : `<div class="ic">${strokeSVG(m.dir, m.kind, m.lofted)}<span class="sn">${esc(m.shot || '')}</span>${m.paws ? pawSVG(m.paws.foot, m.paws.hips, m.paws.far) : ''}${m.bat ? batSVG(m.bat.along, m.bat.across, m.bat.kind) : ''}${m.timing === false ? '' : timingSVG(m.timingMs)}</div>`;
    const tip = m.tip ? `<div class="tip">${ICON[m.tip[0]] || ICON.arrow}<span>${esc(words(m.tip[1]))}</span></div>` : '';
    const acts = m.acts && m.acts.length ? `<div class="acts">${m.acts.map(a => `<button class="${a.pri ? 'pri' : ''}" data-act="${esc(a.act)}">${esc(a.label)}</button>`).join('')}</div>` : '';
    el.innerHTML = `<div class="hd"><span class="hl" style="color:${m.col || '#F2EBE8'}">${esc(words(m.headline, 3))}</span>${ls}${ch}</div>${ic}${tip}${acts}`; }
  function set(s) { state = s; el.classList.toggle('on', s !== 'hidden'); el.classList.toggle('pill', s === 'pill'); }
  // the full card for a finished ball. extra: { lesson, pass, tip:[icon,text], acts:[{label,act,pri}], onAct, nets }
  function fromBall(S, C, extra = {}) { const d = S.debug || {}, sw = S.bat && S.bat.swing, R = S.result || {};
    const hl = extra.headline || headline(S, d, extra), out = !!R.out, e = d.timingErrMs;
    const col = out ? '#ff8a80' : /SIX|FOUR/.test(hl) ? '#ffb27a' : /Middled|run/.test(hl) ? GOOD : /Edged|Beaten|Cramped|Mistimed|Dropped/.test(hl) ? WARN : '#F2EBE8';
    const leave = S.bat && S.bat.leave, block = /defence/.test(d.shot || '');
    const fw = d.footwork || null, paws = fw ? { foot: fw.foot || (S.bat && S.bat.foot), hips: fw.hips, far: fw.far } : S.bat && S.bat.foot ? { foot: S.bat.foot, hips: S.bat.open > 0.2 ? 'open' : S.bat.open < -0.2 ? 'closed' : 'neutral' } : null;
    const cK = !sw ? null : !S.hit ? 'MISS' : d.contact || '', along = d.c != null ? d.c : null;
    render({ headline: hl, col, chip: resultChip(S, extra), lesson: extra.lesson, shot: extra.shot || shotName(d, sw, S), dir: S.hit ? (R.nets && R.nets.dir != null ? R.nets.dir : d.exitAngleDeg) : null,
      kind: leave ? 'leave' : block && S.hit ? 'block' : null, lofted: (d.launchDeg || 0) >= 10, paws, bat: sw ? { along, across: d.e, kind: cK } : null,
      timingMs: e == null ? null : Math.round(e), timing: !!sw && !leave, tip: extra.tip !== undefined ? extra.tip : autoTip(S, d), acts: extra.acts, onAct: extra.onAct });
    set('full'); }
  return (HK.__ssCard = { el, fromBall, render, show: m => { render(m); set('full'); }, shrink: () => { if (state === 'full') { if (model) model.tip = null; set('pill'); } },
    hide: () => set('hidden'), state: () => state, model: () => model }); }
