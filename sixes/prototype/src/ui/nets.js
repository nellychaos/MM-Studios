// v20 Nets UI: practice controls (bowler machine/rabbit, umpire, delivery Random / Choose / Drill, assist slider) and the
// after-ball ghost card (mini field map with projected direction + carry, contact quality, timing, detected shot, why).
// Presentation only: it sets C.netsPick / C.assistLevel before Sim.create; the sim stays the single source of truth.
import { HK } from '../hooks.js'; // the shared __ handles: window on a dev host, private on the live site
import { SHOT_CARDS, shotCardsHTML } from './shotcards.js';
import { bests, drillSpec } from '../bests.js';
// detected shot name -> card id
export function cardFor(shot, hx) { const t = String(shot || ''); if (/late cut/.test(t)) return 'latecut'; if (/forward cut/.test(t)) return 'fcut'; if (/cut/.test(t)) return 'cut'; if (/hook/.test(t)) return 'hook'; if (/pull/.test(t)) return 'pull'; if (/defence|block/.test(t)) return /back/.test(t) || hx < 0 ? 'bdef' : 'fdef'; if (/slog/.test(t)) return 'slog'; if (/glance|scoop/.test(t)) return 'glance'; if (/punch/.test(t)) return 'bpunch'; if (/flick/.test(t)) return 'flick'; if (/cover/.test(t)) return 'cover'; if (/on drive/.test(t)) return 'ondrive'; if (/drive/.test(t)) return 'drive'; return null; }
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const DRILLS = [
  { id: 'corridor', name: 'Off-stump corridor', blurb: 'Good length just outside off. Leave or defend; drive only the full ones.', bowler: 'trundler', balls: [[5.5, 0.22], [5.0, 0.3], [6.8, 0.18], [4.6, 0.26], [7.4, 0.12], [5.2, 0.34]] },
  { id: 'drive', name: 'Drive the half-volley', blurb: 'Full and straight from the machine. Front foot, full face.', bowler: 'machine', balls: [[7.2, 0.05], [7.6, 0.12], [6.9, -0.02], [7.4, 0.2]] },
  { id: 'short', name: 'Short ball: pull and hook', blurb: 'Back and across, horizontal bat, roll the wrists.', bowler: 'quick', balls: [[0.2, -0.05], [-0.6, 0.05], [0.8, -0.12], [-1.0, 0.0]] },
  { id: 'yorker', name: 'Yorkers', blurb: 'Bat down early and straight.', bowler: 'express', balls: [[9.0, 0.0], [9.2, -0.08], [8.8, 0.08]] },
  { id: 'spin', name: 'Use your feet to spin', blurb: 'Off-spin, flighted. Get to the pitch or go right back.', bowler: 'offspin', balls: [[6.5, 0.15], [4.2, 0.1], [7.0, 0.25], [5.0, 0.0]] }
];
// A drill is 10 balls. A ball is good when the batter played the pattern the drill teaches; 5, 7 and 9 good earn 1-3 stars (the Smash
// drill rule), and the best score per drill stays on the device (ss_drill_best).
export const DRILL_GOOD = {
  corridor: S => !S.result.out && (!!S.bat.leave || /defence/.test(S.debug.shot || '') || (S.d.bounceY >= 6.5 && S.debug.contact === 'SWEET')),
  drive: S => S.bat.hx > 0 && S.debug.contact === 'SWEET' && /drive/.test(S.debug.shot || ''),
  short: S => !S.result.out && S.bat.hx < 0 && /pull|hook/.test(S.debug.shot || '') && S.debug.contact === 'SWEET',
  yorker: S => !S.result.out && !!S.hit && !/miss/.test(S.debug.contact || ''),
  spin: S => !S.result.out && !!S.hit && Math.abs(S.bat.hx) > 0.5 && !/EDGE/.test(S.debug.contact || '')
};
export const drillStars = n => (n >= 9 ? 3 : n >= 7 ? 2 : n >= 5 ? 1 : 0);
// personal bests (src/bests.js): a drill's key is its feed, its rule and the assist
const BOWLERS = [['machine', 'Machine (straight)'], ['trundler', 'Club medium'], ['quick', 'Swing quick'], ['express', 'Express'], ['offspin', 'Off-spin'], ['legspin', 'Leg-spin']];
export function createNetsUI(opts) {
  const st = Object.assign({ mode: 'random', bowler: 'machine', lineCm: 10, lengthM: 4.5, kmh: 0, assist: -1, machine: true, umpire: false, drill: 'drive', open: false }, (() => { try { return JSON.parse(localStorage.getItem('ss_nets') || '{}'); } catch (e) { return {}; } })());
  const tally = { balls: 0, middled: 0, edges: 0, beaten: 0, outs: 0, proj: 0 };
  const save = () => { try { localStorage.setItem('ss_nets', JSON.stringify(st)); } catch (e) {} };
  const css = document.createElement('style'); css.textContent = `
  #ss-nets{position:fixed;inset:0;pointer-events:none;z-index:30;font:13px/1.35 var(--mms-font-ui);color:#F2EBE8}
  #ss-nets .card{position:absolute;background:rgba(10,8,5,.82);border-radius:12px;box-shadow:0 4px 18px rgba(0,0,0,.35);pointer-events:auto}
  #ss-nets .ctl{top:58px;right:10px;width:250px;padding:10px 12px}
  #ss-nets .ctl h3,#ss-nets .ghost h3{margin:0 0 6px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#FF5408}
  #ss-nets .chip{display:inline-block;padding:1px 7px;border-radius:9px;background:#6CBFA0;color:#0A0805;font-size:11px;font-weight:700;margin-left:6px}
  #ss-nets .row{display:flex;align-items:center;justify-content:space-between;margin:5px 0;gap:6px}
  #ss-nets .seg{display:flex;gap:3px}#ss-nets .seg button{flex:1;border:0;border-radius:7px;padding:4px 6px;background:#2E2421;color:#F2EBE8;font:inherit;font-size:12px;cursor:pointer}
  #ss-nets .seg button.on{background:#FF5408;color:#0A0805;font-weight:700}
  #ss-nets input[type=range]{width:130px;accent-color:#FF5408}#ss-nets select{background:#2E2421;color:#F2EBE8;border:0;border-radius:6px;padding:3px;font:inherit;max-width:150px}
  #ss-nets .muted{color:#b9aea8;font-size:11px}#ss-nets .toggle{cursor:pointer;float:right;color:#b9aea8;font-size:11px}
  #ss-nets .ghost{left:10px;bottom:70px;width:330px;padding:10px 12px;display:none}
  #ss-nets .ghost{overflow-wrap:anywhere;box-sizing:border-box;overscroll-behavior:contain} /* v26.1: wraps; main.js fitOverlays() gives it a slot clear of the controls */
  #ss-nets .ghost canvas{position:static;width:120px;height:120px;inset:auto;float:left;margin:0 10px 4px 0;border-radius:8px;background:#2f7d3b}
  #ss-nets .ghost .big{font-size:15px;font-weight:700}#ss-nets .good{color:#7dff8a}#ss-nets .warn{color:#ffe066}#ss-nets .bad{color:#ff8a5c}
  #ss-nets .cards{max-height:46vh;overflow:auto;margin-top:6px}#ss-nets .shotcard{background:#2E2421;border-radius:8px;padding:6px 8px;margin:5px 0}#ss-nets .shotcard h4{margin:0 0 3px;color:#FF5408;font-size:12px}#ss-nets .shotcard p{margin:1px 0;font-size:11px}#ss-nets .shotcard .tip{color:#b9aea8;font-style:italic}
  #ss-nets .tally{top:58px;left:10px;padding:6px 10px;font-size:12px}
  /* share: phone layout. Panel starts collapsed as a chip under the scorebar and opens as a bottom sheet; result card sits clear of the hips pad. */
  #ss-nets .row input[type=range]{flex:1;min-width:0}#ss-nets .row>.muted{white-space:nowrap;min-width:34px;text-align:right}
  @media (max-width:600px) and (orientation:portrait){
    #ss-nets .tally{box-sizing:border-box;top:calc(max(8px,env(safe-area-inset-top)) + 140px);left:8px;max-width:calc(54vw - 12px);font-size:11px;padding:5px 8px}
    #ss-nets .ctl{box-sizing:border-box;top:calc(max(8px,env(safe-area-inset-top)) + 140px);right:8px;width:auto;max-width:calc(46vw - 12px);padding:5px 9px}
    #ss-nets .ctl h3{margin:0;font-size:11px}#ss-nets .ctl:not(.open) .muted{display:none}
    #ss-nets .ctl.open{top:auto;left:0;right:0;bottom:0;max-width:none;border-radius:16px 16px 0 0;padding:12px 14px calc(14px + env(safe-area-inset-bottom));max-height:62vh;overflow:auto;z-index:5;background:rgba(10,8,5,.95)}
    #ss-nets .ctl.open h3{font-size:12px;margin-bottom:6px}
    #ss-nets .ghost{left:8px;right:8px;width:auto;bottom:auto;top:calc(max(8px,env(safe-area-inset-top)) + 206px);padding:8px 10px}
    #ss-nets .ghost canvas{width:64px;height:64px;margin-right:8px}#ss-nets .ghost .big{font-size:14px}
    #ss-nets .cards{max-height:30vh}}
  @media (max-height:500px) and (orientation:landscape){
    #ss-nets .tally{top:calc(max(6px,env(safe-area-inset-top)) + 64px);left:max(8px,env(safe-area-inset-left));font-size:11px;max-width:40vw}
    #ss-nets .ctl{top:calc(max(6px,env(safe-area-inset-top)) + 56px);right:max(8px,env(safe-area-inset-right));width:auto;max-width:34vw;padding:5px 9px}
    #ss-nets .ctl:not(.open) .muted{display:none}#ss-nets .ctl h3{margin:0;font-size:11px}
    #ss-nets .ctl.open{width:280px;max-width:none;max-height:calc(100vh - 70px);overflow:auto;z-index:5}
    #ss-nets .ghost{left:auto;right:max(8px,env(safe-area-inset-right));bottom:calc(max(8px,env(safe-area-inset-bottom)) + 58px);width:300px;padding:8px 10px}
    #ss-nets .ghost canvas{width:64px;height:64px}#ss-nets .ctl.open ~ .ghost{display:none!important}}`;
  document.head.appendChild(css);
  const root = document.createElement('div'); root.id = 'ss-nets'; root.style.display = 'none'; document.body.appendChild(root);
  root.innerHTML = `<div class="card tally"></div><div class="card ctl"></div><div class="card ghost"><canvas width="120" height="120"></canvas><div class="gt"></div></div>`;
  const ctl = root.querySelector('.ctl'), ghost = root.querySelector('.ghost'), gt = ghost.querySelector('.gt'), cv = ghost.querySelector('canvas'), tallyEl = root.querySelector('.tally');
  const seg = (key, items) => `<div class="seg">${items.map(([v, l]) => `<button data-k="${key}" data-v="${v}" class="${String(st[key]) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  function renderCtl() { ctl.classList.toggle('open', !!st.open);
    const C = opts.getC(), P = C.bowlers[st.bowler] || C.bowlers.machine, kmhDef = Math.round(P.speed * 3.6);
    if (!st.open) { ctl.innerHTML = `<h3>Nets <span class="chip">Practice</span><span class="toggle" data-act="open">options ▾</span></h3><div class="muted">${esc(st.mode === 'drill' ? 'Drill: ' + (DRILLS.find(d => d.id === st.drill) || DRILLS[0]).name : st.mode === 'choose' ? 'Chosen delivery' : 'Random deliveries')} · assist ${st.assist < 0 ? 'tier' : Math.round(st.assist * 100) + '%'}</div>`; return; }
    ctl.innerHTML = `<h3>Nets <span class="chip">Practice</span><span class="toggle" data-act="open">hide ▴</span></h3>
      <div class="row">Bowler ${seg('machine', [[true, 'Machine'], [false, 'Rabbit']])}</div>
      <div class="row">Umpire ${seg('umpire', [[false, 'Off'], [true, 'On']])}</div>
      <div class="row">Balls ${seg('mode', [['random', 'Random'], ['choose', 'Choose'], ['drill', 'Drill']])}</div>
      ${st.mode === 'choose' ? `<div class="row">Type <select data-k="bowler">${BOWLERS.map(([v, l]) => `<option value="${v}" ${st.bowler === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="row">Line <input type="range" data-k="lineCm" min="-40" max="60" step="2" value="${st.lineCm}"><span class="muted">${st.lineCm > 12 ? st.lineCm + ' cm off' : st.lineCm < -12 ? -st.lineCm + ' cm leg' : 'stumps'}</span></div>
        <div class="row">Length <input type="range" data-k="lengthM" min="0.5" max="12" step="0.5" value="${st.lengthM}"><span class="muted">${st.lengthM < 1.5 ? 'yorker' : st.lengthM < 3.5 ? 'full' : st.lengthM < 6.5 ? 'good' : st.lengthM < 8.5 ? 'short of good' : 'short'} ${st.lengthM} m</span></div>
        <div class="row">Pace <input type="range" data-k="kmh" min="0" max="155" step="5" value="${st.kmh}"><span class="muted">${st.kmh ? st.kmh + ' km/h' : 'stock ' + kmhDef}</span></div>` : ''}
      ${st.mode === 'drill' ? `<div class="row">Drill <select data-k="drill">${DRILLS.map(d => `<option value="${d.id}" ${st.drill === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></div><div class="muted">${esc((DRILLS.find(d => d.id === st.drill) || DRILLS[0]).blurb)}</div>` : ''}
      <div class="row">Assist <input type="range" data-k="assist" min="-0.05" max="1" step="0.05" value="${st.assist}"><span class="muted">${st.assist < 0 ? 'tier' : Math.round(st.assist * 100) + '%'}</span></div>
      <div class="row">Shot cards ${seg('cards', [[false, 'Hide'], [true, 'Show']])}</div>
      ${st.cards ? `<div class="row"><select data-k="cardSel"><option value="">All shots</option>${SHOT_CARDS.map(c => `<option value="${c.id}" ${st.cardSel === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div><div class="cards">${shotCardsHTML(st.cardSel ? [st.cardSel] : null)}</div>` : ''}
      <div class="muted">Unscored practice: no leaderboard. Changes apply from the next ball.</div>`;
  }
  ctl.addEventListener('click', e => { const b = e.target.closest('[data-k],[data-act]'); if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
    if (b.dataset.act === 'open') st.open = !st.open; else { const v = b.dataset.v; st[b.dataset.k] = v === 'true' ? true : v === 'false' ? false : v; }
    save(); apply(); renderCtl(); });
  ctl.addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; st[k] = e.target.tagName === 'SELECT' ? e.target.value : +e.target.value; save(); apply(); if (e.target.tagName === 'SELECT') renderCtl(); else { const m = e.target.nextElementSibling; renderCtl(); const el = ctl.querySelector(`[data-k="${k}"]`); if (el) el.focus(); } });
  function apply() { HK.__netsMachine = !!st.machine; HK.__netsUmpire = !!st.umpire; }
  // called by main.js before Sim.create: returns the bowler id and mutates C (netsPick / assistLevel). Deterministic per ball index.
  function prepare(C, n, tierBowler) {
    if (HK.__tutorial && HK.__tutorial.active()) return HK.__tutorial.prepare(C, n, tierBowler); // v23 tutorial bowls its own lesson ball
    let bowler = tierBowler, pick = null;
    if (st.mode === 'choose') { bowler = st.bowler; pick = { bowler, line: st.lineCm / 100, bounceY: C.stumpsY - st.lengthM, speed: st.kmh ? st.kmh / 3.6 : null }; }
    else if (st.mode === 'drill') { const D = DRILLS.find(d => d.id === st.drill) || DRILLS[0], b = D.balls[n % D.balls.length]; bowler = D.bowler; pick = { bowler, bounceY: b[0], line: b[1] }; }
    if (st.machine && st.mode === 'random') bowler = tierBowler;
    C.netsPick = pick; C.assistLevel = st.assist < 0 ? null : st.assist; return bowler;
  }
  function drawMap(N, S) {
    const g = cv.getContext('2d'), W = 120, R = 56, cx = 60, cy = 60, k = R / 60; g.clearRect(0, 0, W, W);
    g.fillStyle = '#2f7d3b'; g.beginPath(); g.arc(cx, cy, R + 3, 0, 6.2832); g.fill(); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.2; g.beginPath(); g.arc(cx, cy, R, 0, 6.2832); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(cx, cy, 27 * k, 0, 6.2832); g.stroke();
    // map: bowler at top, batter at bottom-middle of the pitch; +x (off side) to the right for a right-hander facing up
    const P = (x, y) => [cx + x * k, cy + y * k]; g.fillStyle = '#d8c08a'; const a = P(-1.5, -10), b = P(1.5, 10); g.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]);
    if (N.path && N.path.length) { g.setLineDash([3, 3]); g.strokeStyle = N.wouldBeCaught ? '#ff8a5c' : '#FFE066'; g.lineWidth = 2; g.beginPath(); N.path.forEach((p, i) => { const q = P(p[0], p[1]); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.stroke(); g.setLineDash([]);
      const last = P(N.path[N.path.length - 1][0], N.path[N.path.length - 1][1]); g.fillStyle = '#FFE066'; g.beginPath(); g.arc(last[0], last[1], 3, 0, 6.2832); g.fill(); }
    if (N.carryM != null && N.path) { const d = N.dir * Math.PI / 180, sx = 0, sy = 9; const q = P(sx + Math.sin(d) * N.carryM, sy - Math.cos(d) * N.carryM); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(q[0], q[1], 3.5, 0, 6.2832); g.stroke(); }
    g.fillStyle = '#FF5408'; const s = P(0, 9); g.beginPath(); g.arc(s[0], s[1], 2.5, 0, 6.2832); g.fill();
    if (N.wouldBeCaught) { g.fillStyle = '#ff8a5c'; for (const [x, y] of [[0, 13.2], [1.9, 13.8]]) { const q = P(x, y); g.fillRect(q[0] - 2, q[1] - 2, 4, 4); } }
  }
  function afterBall(S, C) {
    if (HK.__tutorial && HK.__tutorial.active()) { HK.__tutorial.afterBall(S, C); return; } // v23: the tutorial card replaces the ghost card
    const r = S.result || {}, N = r.nets, D = S.debug || {}; tally.balls++; if (r.out) tally.outs++;
    if (!S.hit) { if (S.bat.swing && !r.out) tally.beaten++; } else if (N && N.quality) { if (/EDGE/.test(N.quality.contact || '')) tally.edges++; else tally.middled++; tally.proj += N.projRuns || 0; }
    if (st.mode === 'drill') drillBall(S);
    renderTally();
    const tm = D.timingErrMs, tCls = tm == null ? '' : Math.abs(tm) <= 15 ? 'good' : Math.abs(tm) <= 40 ? 'warn' : 'bad';
    const timing = tm == null ? (S.bat.swing ? 'no contact' : 'no shot') : Math.abs(tm) <= 15 ? `on time (${tm >= 0 ? '+' : ''}${tm} ms)` : `${Math.abs(tm)} ms ${tm > 0 ? 'late' : 'early'}`;
    let lines = [];
    if (N) { const q = N.quality || {}, edge = /EDGE/.test(q.contact || ''), mid = !edge && q.alongCm != null && Math.abs(q.alongCm) <= (q.bandCm || 8) / 2;
      lines.push(`<div class="big ${r.out ? 'bad' : ''}">${esc(r.out ? r.how : (N.rope ? (N.inAir ? 'Six' : 'Four') : N.projRuns ? N.projRuns + (N.projRuns > 1 ? ' runs' : ' run') : 'Dot') + ' (projected)')}</div>`);
      lines.push(`<div>Shot: <b>${esc(q.shot || D.shot || '-')}</b> · ${N.dir > 0 ? N.dir + '° off' : N.dir < 0 ? -N.dir + '° leg' : 'straight'}${N.carryM != null ? ` · carry ${N.carryM} m` : ''}${q.exitSpeed ? ` · ${Math.round(q.exitSpeed * 3.6)} km/h off the bat` : ''}</div>`);
      lines.push(`<div>Contact: <b class="${edge ? 'bad' : mid ? 'good' : 'warn'}">${edge ? 'edge' : mid ? 'middle' : 'off the middle'}</b>${q.alongCm != null ? ` · ${Math.abs(q.alongCm)} cm ${q.alongCm > 0 ? 'above' : 'below'} the sweet spot` : ''}${q.acrossCm != null ? ` · ${q.acrossCm} cm from the centre line` : ''}</div>`);
      lines.push(`<div>Timing: <b class="${tCls}">${esc(timing)}</b></div>`);
      if (q.why) lines.push(`<div class="muted">Why "${esc(q.shot)}": ${esc(q.why)}.</div>`);
      { const cid = cardFor(q.shot, S.bat.hx), card = cid && SHOT_CARDS.find(c => c.id === cid); if (card) lines.push(`<div class="muted" style="margin-top:4px">Shot card: <b>${esc(card.name)}</b>: ${esc(card.keys)} · ${esc(card.when)}. <i>${esc(card.tip)}</i></div>`); }
      drawMap(N, S); cv.style.display = '';
    } else {
      cv.style.display = 'none';
      lines.push(`<div class="big ${r.out ? 'bad' : ''}">${esc(r.out ? r.how : r.how === 'left' ? 'Left alone' : S.bat.swing ? 'Play and miss' : 'No shot')}</div>`);
      lines.push(`<div>Timing: <b class="${tCls}">${esc(timing)}</b>${D.contact ? ' · ' + esc(D.contact) : ''}</div>`);
      if (r.how === 'LBW') lines.push('<div class="muted">Pad in line, ball hitting the stumps.</div>');
    }
    gt.innerHTML = lines.join(''); /* v26.2: the bottom-right card shows this ball; the old ghost box stays hidden (it covered the bowler) */ if (!HK.__ssCard) { ghost.style.display = 'block'; HK.__netsGhostOn = true; }
  }
  const run = { id: null, n: 0, ok: 0, last: null };
  function drillBall(S) {
    const D = DRILLS.find(d => d.id === st.drill) || DRILLS[0]; if (run.id !== D.id) { run.id = D.id; run.n = 0; run.ok = 0; }
    const good = !!(DRILL_GOOD[D.id] && DRILL_GOOD[D.id](S)); run.n++; if (good) run.ok++; run.last = good;
    if (run.n < 10) return;
    const ok = run.ok, stars = drillStars(ok); let best = {}; try { best = JSON.parse(localStorage.getItem('ss_drill_best') || '{}'); } catch (e) {}
    const isBest = best[D.id] == null || ok > best[D.id]; if (isBest) { best[D.id] = ok; try { localStorage.setItem('ss_drill_best', JSON.stringify(best)); } catch (e) {} }
    const B = bests(), pb = B ? B.record('drill:' + D.id, drillSpec(D, st.assist, DRILL_GOOD[D.id]), ok, { meta: `${ok} of 10` }) : null; // a changed drill or assist starts a fresh best
    const fresh = pb ? pb.status !== '' : isBest;
    run.n = 0; run.ok = 0; run.last = null;
    if (HK.__ssCard) setTimeout(() => HK.__ssCard.show({ headline: `${ok} of 10 good`, chip: { t: pb && pb.status === 'best' ? 'New best' : `${stars} of 3 stars` }, icons: false, tip: ['arrow', `${D.name}${fresh ? ': a new best' : ''}. The next ball starts a new run.`] }), 900);
  }
  function renderTally() { tallyEl.innerHTML = `<b>Nets</b> <span title="balls">${tally.balls}</span> · <span class="g" title="middled">● ${tally.middled}</span> · <span title="edges">◐ ${tally.edges}</span> · <span title="out">✗ ${tally.outs}</span> · <span title="projected runs">≈${tally.proj}</span>` + (st.mode === 'drill' ? ` · <b>Drill ${run.n}/10</b>, ${run.ok} good${run.last == null ? '' : run.last ? ' (last: good)' : ' (last: not the pattern)'}` : ''); /* v26.2 compact chip */ }
  function newBall() { ghost.style.display = 'none'; HK.__netsGhostOn = false; }
  function show(on) { root.style.display = on ? '' : 'none'; HK.__netsGhostOn = false; if (on) { if (matchMedia('(max-width:600px), (max-height:500px)').matches) st.open = false; /* phones start collapsed */ apply(); renderCtl(); renderTally(); } else { HK.__netsMachine = false; } }
  apply(); renderTally();
  return { show, prepare, afterBall, newBall, state: st, tally };
}
