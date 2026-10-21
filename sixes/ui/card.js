// Scout Sixes UI: the one per-ball card (#ss-card, bottom right). After each ball: headline, result chip, a row of icons
// (shot direction, footwork paws, contact on the bat, timing bar) and one coach tip. main.js places it (placeCard) and
// shrinks it to a pill at the next run-up; the tutorial fills it with its own verdict and buttons. window.__ssCard.
(function (root) {
  const esc = root.SixesUI.esc;
  const CSS = `
#ss-card{position:fixed;z-index:40;right:8px;bottom:120px;width:200px;box-sizing:border-box;padding:6px 8px 7px;border-radius:12px;background:rgba(16,12,8,.84);
  color:#fff7ea;font:600 12px/1.2 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;pointer-events:none;overflow:hidden;opacity:0;transform:translateY(6px) scale(.98);
  transition:opacity .22s,transform .22s;box-shadow:0 2px 10px rgba(0,0,0,.35);border:1px solid rgba(255,247,234,.14)}
#ss-card.on{opacity:1;transform:none}
#ss-card.pill{opacity:.78}
#ss-card.pill .ic,#ss-card.pill .tip,#ss-card.pill .acts{display:none}
#ss-card.tight .tip{display:none}
#ss-card.tighter .ic{display:none}
#ss-card .hd{display:flex;align-items:center;gap:6px;white-space:nowrap;min-width:0}
#ss-card .hl{font:800 17px/1.1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;letter-spacing:.02em;overflow:hidden;text-overflow:ellipsis;flex:1 1 auto;min-width:0}
#ss-card .chip{flex:0 0 auto;font:800 12px/1 system-ui,sans-serif;padding:3px 7px;border-radius:9px;background:#3a2f25;color:#fff7ea}
#ss-card .chip.run{background:#ff5408;color:#fff}#ss-card .chip.out{background:#c62828;color:#fff}#ss-card .chip.ok{background:#2e7d32;color:#fff}#ss-card .chip.no{background:#6d4c41}
#ss-card .chip.ls{background:rgba(255,247,234,.14);font-weight:700}
#ss-card .ic{display:flex;align-items:center;gap:7px;margin-top:5px;white-space:nowrap;min-width:0}
#ss-card .ic svg{flex:0 0 auto;display:block}
#ss-card .sn{overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1 1 auto;font-weight:700;font-size:12px}
#ss-card .tip{display:flex;align-items:center;gap:5px;margin-top:5px;font-weight:600;font-size:11.5px;color:#ffd9b8;white-space:nowrap;min-width:0}
#ss-card .tip span{overflow:hidden;text-overflow:ellipsis;min-width:0}
#ss-card .acts{display:flex;gap:5px;margin-top:6px;pointer-events:auto}
#ss-card .acts button{flex:1 1 0;min-width:0;font:700 11px/1 system-ui,sans-serif;padding:7px 4px;border-radius:8px;border:1px solid rgba(255,247,234,.3);background:#3a2f25;color:#fff7ea;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ss-card .acts button.pri{background:#ff5408;border-color:#ff5408}
html:not([data-input=touch]) #ss-card{width:244px;font-size:13px}
html:not([data-input=touch]) #ss-card .hl{font-size:19px}
`;
  const GOOD = '#7dff8a', WARN = '#ffe066', BAD = '#ff8a5c', FAINT = 'rgba(255,247,234,.35)';
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const touchUI = () => document.documentElement.dataset.input === 'touch' || (root.__ctl && root.__ctl.isTouch && root.__ctl.isTouch());

  // ---- icons (inline SVG) ----
  // timing bar: early | perfect | late, pointer at the error (ms); +-80 ms fills the bar
  function timingSVG(ms) {
    const has = ms != null && isFinite(ms), x = has ? 29 + clamp(ms / 80, -1, 1) * (58 / 2 - 3) : 29, col = has ? (Math.abs(ms) <= 15 ? GOOD : Math.abs(ms) <= 40 ? WARN : BAD) : FAINT;
    return `<svg class="tm" width="58" height="16" viewBox="0 0 58 16" aria-label="timing ${has ? (ms < -15 ? 'early' : ms > 15 ? 'late' : 'perfect') : 'none'}">
    <rect x="3" y="7" width="52" height="4" rx="2" fill="rgba(255,138,92,.55)"/><rect x="16" y="7" width="${13 * 2}" height="4" fill="rgba(255,224,102,.7)"/>
    <rect x="${29 - 4.875}" y="6" width="${4.875 * 2}" height="6" rx="1" fill="${GOOD}"/><text x="2" y="5.5" font-size="5.5" fill="${FAINT}" font-family="sans-serif">E</text><text x="52" y="5.5" font-size="5.5" fill="${FAINT}" font-family="sans-serif">L</text>
    ${has ? `<path d="M${x - 4} 1 L${x + 4} 1 L${x} 7 Z" fill="${col}" stroke="#000" stroke-width=".6"/><rect x="${x - 1}" y="6" width="2" height="7" fill="${col}"/>` : `<text x="27" y="15.5" font-size="7" fill="${FAINT}">-</text>`}</svg>`;
  }
  // field circle with an arrow at the exit angle (deg, + = off side); kind leave / block; dashed when lofted
  function directionSVG(dir, kind, lofted) {
    let mark;
    if (kind === 'leave') mark = '<path d="M12 18 L12 6" stroke="#fff7ea" stroke-width="2" stroke-linecap="round"/><path d="M8 9 L12 5 L16 9" fill="none" stroke="#fff7ea" stroke-width="1.6"/>';
    else if (kind === 'block') mark = '<rect x="7" y="6" width="10" height="3" rx="1" fill="#fff7ea"/><circle cx="12" cy="11" r="1.8" fill="#ff5408"/>';
    else if (dir != null && isFinite(dir)) {
      const a = (dir * Math.PI) / 180, tx = 12 + Math.sin(a) * (10.5 - 1), ty = 12 - Math.cos(a) * (10.5 - 1), ux = Math.sin(a), uy = -Math.cos(a), px = -uy, py = ux;
      mark = `<path d="M12 12 L${tx.toFixed(1)} ${ty.toFixed(1)}" stroke="#ff5408" stroke-width="2.2" stroke-linecap="round" ${lofted ? 'stroke-dasharray="2.5 2"' : ''}/>
      <path d="M${(tx - ux * 4 + px * 3).toFixed(1)} ${(ty - uy * 4 + py * 3).toFixed(1)} L${tx.toFixed(1)} ${ty.toFixed(1)} L${(tx - ux * 4 - px * 3).toFixed(1)} ${(ty - uy * 4 - py * 3).toFixed(1)}" fill="none" stroke="#ff5408" stroke-width="1.8" stroke-linejoin="round"/>`;
    } else mark = `<path d="M8 8 L16 16 M16 8 L8 16" stroke="${FAINT}" stroke-width="1.8"/>`;
    return `<svg width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="${10.5}" fill="rgba(80,140,60,.35)" stroke="rgba(255,247,234,.35)"/><rect x="11" y="8" width="2" height="8" fill="rgba(230,210,160,.6)"/>${mark}<circle cx="12" cy="12" r="1.6" fill="#fff7ea"/></svg>`;
  }
  // two paw prints: the weighted foot in orange, turned with the hips, spread when far
  function pawsSVG(foot, hips, far) {
    const rot = hips === 'open' ? 28 : hips === 'closed' ? -28 : 0, dx = hips === 'open' ? -3 : hips === 'closed' ? 3 : 0, k = far ? 1.6 : 1;
    const paw = (x, y, on) => `<g transform="translate(${x} ${y}) rotate(${rot})"><ellipse cx="0" cy="1.2" rx="3.1" ry="2.6" fill="${on ? '#ff5408' : 'rgba(255,247,234,.5)'}"/>${[-2.6, -0.9, 0.9, 2.6].map((tx, i) => `<circle cx="${tx}" cy="${i % 3 ? -3 : -2.1}" r="1.05" fill="${on ? '#ff5408' : 'rgba(255,247,234,.5)'}"/>`).join('')}</g>`;
    return `<svg width="22" height="24" viewBox="0 0 22 24" aria-label="footwork">${paw(11 + dx * k, 6.5, foot === 'front')}${paw(11 + dx * k * 0.4, 18, foot === 'back')}</svg>`;
  }
  // bat face with the contact point: along 0 (toe) to 1 (shoulder), across -1..1; kind SWEET / EDGE / MISS
  function batSVG(along, across, kind) {
    const has = along != null && isFinite(along), y = 25 - clamp(has ? along : 0.35, 0, 1) * 17, x = 7 + clamp(across || 0, -1, 1) * 3.4, col = kind === 'SWEET' ? GOOD : /EDGE/.test(kind || '') ? BAD : WARN;
    return `<svg width="14" height="28" viewBox="0 0 14 28" aria-label="contact"><rect x="6" y="0.5" width="2" height="6" rx="1" fill="rgba(230,200,150,.85)"/><rect x="2.5" y="6" width="9" height="21" rx="2.5" fill="#e9d2a6" stroke="#8a6a44" stroke-width=".8"/>
    <ellipse cx="7" cy="${25 - 0.33 * 17}" rx="3" ry="2.6" fill="rgba(125,255,138,.25)"/>${has && kind !== 'MISS' ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.3" fill="${col}" stroke="#000" stroke-width=".6"/>` : `<circle cx="7" cy="16" r="2.3" fill="none" stroke="${FAINT}" stroke-dasharray="1.5 1.2"/>`}</svg>`;
  }
  const TIP_ICONS = {
    clock: '<svg width="13" height="13" viewBox="0 0 13 13"><circle cx="6.5" cy="6.5" r="5.5" fill="none" stroke="#ffd9b8" stroke-width="1.4"/><path d="M6.5 3.3V6.6L8.8 8" stroke="#ffd9b8" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>',
    paw: `<svg width="13" height="13" viewBox="-6.5 -6.5 13 13"><ellipse cx="0" cy="2" rx="3.2" ry="2.7" fill="#ffd9b8"/>${[-3, -1, 1, 3].map((x, i) => `<circle cx="${x}" cy="${i % 3 ? -3.4 : -2.4}" r="1.2" fill="#ffd9b8"/>`).join('')}</svg>`,
    bat: '<svg width="13" height="13" viewBox="0 0 13 13"><path d="M3 12L9.5 3.5M8.5 2.5l2 2" stroke="#ffd9b8" stroke-width="2.6" stroke-linecap="round"/></svg>',
    stumps: '<svg width="13" height="13" viewBox="0 0 13 13"><path d="M3.5 3v9M6.5 3v9M9.5 3v9M2.5 2.4h8" stroke="#ffd9b8" stroke-width="1.4" stroke-linecap="round"/></svg>',
    arrow: '<svg width="13" height="13" viewBox="0 0 13 13"><path d="M2 11L11 2M5 2h6v6" stroke="#ffd9b8" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>'
  };
  const words = (s, max = 8) => { const w = String(s || '').trim().split(/\s+/).filter(Boolean); return w.length > max ? w.slice(0, max).join(' ') : w.join(' '); };

  // ---- the verdict for one ball ----
  const SHORT_SHOT = { 'back cut': 'Cut', 'late cut': 'Late cut', 'forward cut': 'Fwd cut', 'upper cut': 'Upper cut', 'straight drive': 'Straight', 'cover drive': 'Cover drive',
    'on drive': 'On drive', 'check drive': 'Drive', 'back-foot punch': 'Punch', 'leg glance': 'Glance', 'top edge': 'Top edge', 'played on': 'Played on' };
  function shotLabel(D, swing, S) {
    if (S.bat && S.bat.leave) return 'Leave';
    if (!swing) return 'No shot';
    const n = D.shot || '';
    return n ? (/defence/.test(n) ? 'Block' : SHORT_SHOT[n] || n[0].toUpperCase() + n.slice(1)) : S.hit ? 'Shot' : 'Swing';
  }
  function headlineFor(S, D, opts) {
    const r = S.result || {}, how = String(r.how || ''), nets = r.nets || (opts && opts.nets) || null, swing = S.bat && S.bat.swing;
    if (r.out) return /played on/i.test(how) || r.playedOn ? 'Played on' : /^BOWLED/.test(how) ? 'Bowled' : /^LBW/.test(how) ? 'LBW' : /CAUGHT/.test(how) ? 'Caught'
      : /RUN OUT/.test(how) ? 'Run out' : /STUMPED/.test(how) ? 'Stumped' : 'Out';
    if (/NOT OUT/.test(how)) return 'Not out';
    const runs = r.runs || 0, rope = nets && nets.rope, runsText = runs === 1 ? '1 run' : runs + ' runs';
    if (runs >= 6 || (rope && nets.inAir)) return 'SIX';
    if (runs === 4 || rope) return 'FOUR';
    if (D.dodge === 'over') return 'Just over';
    if (D.dodge === 'past' && !S.hit) return 'Beaten';
    if (S.drop) return 'Dropped';
    if (!swing) return 'Left';
    if (!S.hit) return 'Beaten';
    if (/EDGE/.test(D.contact || '') || /edge/.test(D.shot || '')) return 'Edged';
    if (/defence/.test(D.shot || '')) return 'Blocked';
    if (D.contact === 'CRAMPED') return 'Cramped';
    if (D.contact === 'SWEET') return runs ? runsText : 'Middled';
    return runs ? runsText : 'Mistimed';
  }
  // result chip: tick / cross in the tutorial, OUT, runs (nets: projected)
  function chipFor(S, opts) {
    const r = S.result || {}, nets = r.nets;
    if (opts && opts.pass != null) return opts.pass ? { t: '✓', c: 'ok' } : { t: '✗', c: 'no' };
    if (r.out) return { t: 'OUT', c: 'out' };
    if (nets) { const p = nets.projRuns; return p ? { t: '≈' + p, c: 'run' } : { t: '0', c: '' }; }
    return r.runs ? { t: '+' + r.runs, c: 'run' } : { t: '0', c: '' };
  }
  // one coach tip [icon, text], or null
  function tipFor(S, D) {
    const r = S.result || {}, swing = S.bat && S.bat.swing, touch = touchUI(), ms = D.timingErrMs, contact = D.contact || '';
    if (r.out && /^BOWLED/.test(r.how || '') && S.bat && S.bat.leave) return ['stumps', 'Only leave balls missing the stumps'];
    if (r.out && /^LBW/.test(r.how || '')) return D.lbwShuffle ? ['paw', 'Shuffled across: pads in line'] : ['bat', 'Get bat, not pad, to it'];
    if (/NOT OUT/.test(r.how || '')) return ['stumps', "Umpire's call: not out"];
    if (!swing) return null;
    if (/miss/.test(contact) && /over/.test(contact)) return ['paw', touch ? 'Short ball: back foot (pad down)' : 'Short ball: back foot (S)'];
    if (/miss/.test(contact) && /under/.test(contact)) return ['paw', touch ? 'Full ball: front foot (pad up)' : 'Full ball: front foot (W)'];
    if (/miss/.test(contact)) return ['paw', 'Move to get in line'];
    if (ms != null && Math.abs(ms) > 40) return ['clock', ms < 0 ? 'Early: let go a little later' : 'Late: let go a little sooner'];
    if (contact === 'CRAMPED' || D.cramped) return ['paw', 'Too close: give yourself room'];
    if (D.footwork && !D.footwork.matched && Math.abs(D.footwork.faceDeg || 0) >= 8)
      return ['paw', (D.footwork.faceDeg < 0 ? 'Open hips for that shot' : 'Close hips for that shot') + (touch ? '' : D.footwork.faceDeg < 0 ? ' (A)' : ' (D)')];
    if (/EDGE/.test(contact)) return ['bat', 'Watch it onto the middle'];
    return null;
  }

  function createBallCard() {
    if (root.__ssCard) return root.__ssCard;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const el = document.createElement('div'); el.id = 'ss-card'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); document.body.appendChild(el);
    let state = 'hidden', onAct = null, model = null;
    el.addEventListener('click', e => { const b = e.target.closest('button[data-act]'); if (b) { e.stopPropagation(); if (onAct) onAct(b.dataset.act); } });
    // buttons never start a swing on the canvas underneath
    ['pointerdown', 'mousedown', 'touchstart', 'contextmenu'].forEach(t => el.addEventListener(t, e => { if (e.target.closest('button')) e.stopPropagation(); }));
    function render(m) {
      model = m; onAct = m.onAct || null;
      const chip = m.chip ? `<span class="chip ${m.chip.c || ''}">${esc(m.chip.t)}</span>` : '', lesson = m.lesson ? `<span class="chip ls">${esc(m.lesson)}</span>` : '';
      const icons = m.icons === false ? '' : `<div class="ic">${directionSVG(m.dir, m.kind, m.lofted)}<span class="sn">${esc(m.shot || '')}</span>${m.paws ? pawsSVG(m.paws.foot, m.paws.hips, m.paws.far) : ''}${m.bat ? batSVG(m.bat.along, m.bat.across, m.bat.kind) : ''}${m.timing === false ? '' : timingSVG(m.timingMs)}</div>`;
      const tip = m.tip ? `<div class="tip">${TIP_ICONS[m.tip[0]] || TIP_ICONS.arrow}<span>${esc(words(m.tip[1]))}</span></div>` : '';
      const acts = m.acts && m.acts.length ? `<div class="acts">${m.acts.map(a => `<button class="${a.pri ? 'pri' : ''}" data-act="${esc(a.act)}">${esc(a.label)}</button>`).join('')}</div>` : '';
      el.innerHTML = `<div class="hd"><span class="hl" style="color:${m.col || '#fff7ea'}">${esc(words(m.headline, 3))}</span>${lesson}${chip}</div>${icons}${tip}${acts}`;
    }
    function setState(s) { state = s; el.classList.toggle('on', s !== 'hidden'); el.classList.toggle('pill', s === 'pill'); }
    // build the card from a finished ball; opts (tutorial): headline, pass, tip, shot, lesson, acts, onAct, nets
    function fromBall(S, C, opts = {}) {
      const D = S.debug || {}, swing = S.bat && S.bat.swing, r = S.result || {}, headline = opts.headline || headlineFor(S, D, opts);
      const col = r.out ? '#ff8a80' : /SIX|FOUR/.test(headline) ? '#ffb27a' : /Middled|run/.test(headline) ? GOOD : /Edged|Beaten|Cramped|Mistimed|Dropped/.test(headline) ? WARN : '#fff7ea';
      const left = S.bat && S.bat.leave, block = /defence/.test(D.shot || ''), fw = D.footwork || null;
      const paws = fw ? { foot: fw.foot || (S.bat && S.bat.foot), hips: fw.hips, far: fw.far }
        : S.bat && S.bat.foot ? { foot: S.bat.foot, hips: S.bat.open > 0.2 ? 'open' : S.bat.open < -0.2 ? 'closed' : 'neutral' } : null;
      const contact = swing ? (S.hit ? D.contact || '' : 'MISS') : null, along = D.c != null ? D.c : null;
      render({ headline, col, chip: chipFor(S, opts), lesson: opts.lesson, shot: opts.shot || shotLabel(D, swing, S),
        dir: S.hit ? (r.nets && r.nets.dir != null ? r.nets.dir : D.exitAngleDeg) : null, kind: left ? 'leave' : block && S.hit ? 'block' : null,
        lofted: (D.launchDeg || 0) >= 10, paws, bat: swing ? { along, across: D.e, kind: contact } : null,
        timingMs: D.timingErrMs == null ? null : Math.round(D.timingErrMs), timing: !!swing && !left,
        tip: opts.tip !== undefined ? opts.tip : tipFor(S, D), acts: opts.acts, onAct: opts.onAct });
      setState('full');
    }
    return (root.__ssCard = {
      el, fromBall, render,
      show: m => { render(m); setState('full'); },
      shrink: () => { if (state === 'full') { if (model) model.tip = null; setState('pill'); } }, // next run-up: headline only
      hide: () => setState('hidden'),
      state: () => state,
      model: () => model
    });
  }

  root.createBallCard = createBallCard;
  addEventListener('load', () => createBallCard());
})(window);
