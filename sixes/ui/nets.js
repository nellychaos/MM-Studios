// Scout Sixes UI: the nets panel (#ss-nets). Practice only: random, chosen or drill deliveries, the assist slider, a running
// tally, the shot cards and a ghost shot map after every ball. Settings persist in localStorage "ss_nets".
// main.js: G.netsUI = createNetsUI({ getC, getG }); prepare(C, ballNo, bowlerId) -> bowler id; newBall(); afterBall(S, C); show(on).
// Sets window.__netsMachine / __netsUmpire (renderer: machine or rabbit bowler, umpire on) and __netsGhostOn (main.js hides its feedback).
// While the tutorial is open it hands prepare / afterBall to window.__tutorial.
(function (root) {
  const U = root.SixesUI, esc = U.esc, DRILLS = U.DRILLS, DELIVERY_TYPES = U.DELIVERY_TYPES, SHOT_CARDS = U.SHOT_CARDS;
  const CSS = `
  #ss-nets{position:fixed;inset:0;pointer-events:none;z-index:30;font:13px/1.35 Inter,system-ui,sans-serif;color:#F2EBE8}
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

  function createNetsUI(opts) {
    // settings: mode random / choose / drill; chosen ball: bowler, lineCm (+ = off), lengthM (from the stumps), kmh (0 = stock); assist -1 = tier
    const set = Object.assign({ mode: 'random', bowler: 'machine', lineCm: 10, lengthM: 4.5, kmh: 0, assist: -1, machine: true, umpire: false, drill: 'drive', open: false },
      (() => { try { return JSON.parse(localStorage.getItem('ss_nets') || '{}'); } catch (e) { return {}; } })());
    const tally = { balls: 0, middled: 0, edges: 0, beaten: 0, outs: 0, proj: 0 };
    const save = () => { try { localStorage.setItem('ss_nets', JSON.stringify(set)); } catch (e) {} };
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const el = document.createElement('div'); el.id = 'ss-nets'; el.style.display = 'none'; document.body.appendChild(el);
    el.innerHTML = '<div class="card tally"></div><div class="card ctl"></div><div class="card ghost"><canvas width="120" height="120"></canvas><div class="gt"></div></div>';
    const ctlEl = el.querySelector('.ctl'), ghost = el.querySelector('.ghost'), ghostText = ghost.querySelector('.gt'), ghostCv = ghost.querySelector('canvas'), tallyEl = el.querySelector('.tally');
    const seg = (k, options) => `<div class="seg">${options.map(([v, label]) => `<button data-k="${k}" data-v="${v}" class="${String(set[k]) === String(v) ? 'on' : ''}">${label}</button>`).join('')}</div>`;
    const drillOf = () => DRILLS.find(d => d.id === set.drill) || DRILLS[0];
    const assistText = () => (set.assist < 0 ? 'tier' : Math.round(set.assist * 100) + '%');

    function renderPanel() {
      ctlEl.classList.toggle('open', !!set.open);
      const C = opts.getC(), B = C.bowlers[set.bowler] || C.bowlers.machine, stockKmh = Math.round(B.speed * 3.6);
      if (!set.open) {
        ctlEl.innerHTML = `<h3>Nets <span class="chip">Practice</span><span class="toggle" data-act="open">options ▾</span></h3><div class="muted">${esc(set.mode === 'drill' ? 'Drill: ' + drillOf().name : set.mode === 'choose' ? 'Chosen delivery' : 'Random deliveries')} · assist ${assistText()}</div>`;
        return;
      }
      const len = set.lengthM, lenWord = len < 1.5 ? 'yorker' : len < 3.5 ? 'full' : len < 6.5 ? 'good' : len < 8.5 ? 'short of good' : 'short';
      ctlEl.innerHTML = `<h3>Nets <span class="chip">Practice</span><span class="toggle" data-act="open">hide ▴</span></h3>
      <div class="row">Bowler ${seg('machine', [[true, 'Machine'], [false, 'Rabbit']])}</div>
      <div class="row">Umpire ${seg('umpire', [[false, 'Off'], [true, 'On']])}</div>
      <div class="row">Balls ${seg('mode', [['random', 'Random'], ['choose', 'Choose'], ['drill', 'Drill']])}</div>
      ${set.mode === 'choose' ? `<div class="row">Type <select data-k="bowler">${DELIVERY_TYPES.map(([id, label]) => `<option value="${id}" ${set.bowler === id ? 'selected' : ''}>${label}</option>`).join('')}</select></div>
        <div class="row">Line <input type="range" data-k="lineCm" min="-40" max="60" step="2" value="${set.lineCm}"><span class="muted">${set.lineCm > 12 ? set.lineCm + ' cm off' : set.lineCm < -12 ? -set.lineCm + ' cm leg' : 'stumps'}</span></div>
        <div class="row">Length <input type="range" data-k="lengthM" min="0.5" max="12" step="0.5" value="${len}"><span class="muted">${lenWord} ${len} m</span></div>
        <div class="row">Pace <input type="range" data-k="kmh" min="0" max="155" step="5" value="${set.kmh}"><span class="muted">${set.kmh ? set.kmh + ' km/h' : 'stock ' + stockKmh}</span></div>` : ''}
      ${set.mode === 'drill' ? `<div class="row">Drill <select data-k="drill">${DRILLS.map(d => `<option value="${d.id}" ${set.drill === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></div><div class="muted">${esc(drillOf().blurb)}</div>` : ''}
      <div class="row">Assist <input type="range" data-k="assist" min="-0.05" max="1" step="0.05" value="${set.assist}"><span class="muted">${assistText()}</span></div>
      <div class="row">Shot cards ${seg('cards', [[false, 'Hide'], [true, 'Show']])}</div>
      ${set.cards ? `<div class="row"><select data-k="cardSel"><option value="">All shots</option>${SHOT_CARDS.map(c => `<option value="${c.id}" ${set.cardSel === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div><div class="cards">${U.shotCardsHTML(set.cardSel ? [set.cardSel] : null)}</div>` : ''}
      <div class="muted">Unscored practice: no leaderboard. Changes apply from the next ball.</div>`;
    }
    ctlEl.addEventListener('click', e => {
      const t = e.target.closest('[data-k],[data-act]');
      if (!t || t.tagName === 'SELECT' || t.tagName === 'INPUT') return;
      if (t.dataset.act === 'open') set.open = !set.open;
      else { const v = t.dataset.v; set[t.dataset.k] = v === 'true' ? true : v === 'false' ? false : v; }
      save(); pushFlags(); renderPanel();
    });
    ctlEl.addEventListener('input', e => {
      const k = e.target.dataset.k; if (!k) return;
      set[k] = e.target.tagName === 'SELECT' ? e.target.value : +e.target.value; save(); pushFlags();
      if (e.target.tagName === 'SELECT') { renderPanel(); return; }
      renderPanel(); const again = ctlEl.querySelector(`[data-k="${k}"]`); if (again) again.focus(); // re-render keeps the slider focused
    });
    function pushFlags() { root.__netsMachine = !!set.machine; root.__netsUmpire = !!set.umpire; }

    // before each ball: C.netsPick (the delivery to bowl, or null = the bowler's own), C.assistLevel; returns the bowler id
    function prepare(C, ballNo, bowlerId) {
      if (root.__tutorial && root.__tutorial.active()) return root.__tutorial.prepare(C, ballNo, bowlerId);
      let bowler = bowlerId, pick = null;
      if (set.mode === 'choose') { bowler = set.bowler; pick = { bowler, line: set.lineCm / 100, bounceY: C.stumpsY - set.lengthM, speed: set.kmh ? set.kmh / 3.6 : null }; }
      else if (set.mode === 'drill') { const D = drillOf(), b = D.balls[ballNo % D.balls.length]; bowler = D.bowler; pick = { bowler, bounceY: b[0], line: b[1] }; }
      if (set.machine && set.mode === 'random') bowler = bowlerId;
      C.netsPick = pick; C.assistLevel = set.assist < 0 ? null : set.assist;
      return bowler;
    }
    // ghost shot map: top view of the ground (60 m radius), the ball's path, carry point, would-be catchers
    function drawGhost(N) {
      const g = ghostCv.getContext('2d'), size = 120, rad = 56, cx = 60, cy = 60, k = rad / 60;
      g.clearRect(0, 0, size, size);
      g.fillStyle = '#2f7d3b'; g.beginPath(); g.arc(cx, cy, rad + 3, 0, 6.2832); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.2; g.beginPath(); g.arc(cx, cy, rad, 0, 6.2832); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(cx, cy, 27 * k, 0, 6.2832); g.stroke(); // 30-yard circle
      const at = (x, y) => [cx + x * k, cy + y * k];
      g.fillStyle = '#d8c08a'; const p0 = at(-1.5, -10), p1 = at(1.5, 10); g.fillRect(p0[0], p0[1], p1[0] - p0[0], p1[1] - p0[1]); // pitch
      if (N.path && N.path.length) {
        g.setLineDash([3, 3]); g.strokeStyle = N.wouldBeCaught ? '#ff8a5c' : '#FFE066'; g.lineWidth = 2; g.beginPath();
        N.path.forEach((pt, i) => { const q = at(pt[0], pt[1]); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); });
        g.stroke(); g.setLineDash([]);
        const end = at(N.path[N.path.length - 1][0], N.path[N.path.length - 1][1]); g.fillStyle = '#FFE066'; g.beginPath(); g.arc(end[0], end[1], 3, 0, 6.2832); g.fill();
      }
      if (N.carryM != null && N.path) { const a = (N.dir * Math.PI) / 180, q = at(Math.sin(a) * N.carryM, 9 - Math.cos(a) * N.carryM);
        g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(q[0], q[1], 3.5, 0, 6.2832); g.stroke(); }
      g.fillStyle = '#FF5408'; const bat = at(0, 9); g.beginPath(); g.arc(bat[0], bat[1], 2.5, 0, 6.2832); g.fill();
      if (N.wouldBeCaught) { g.fillStyle = '#ff8a5c'; for (const [x, y] of [[0, 13.2], [1.9, 13.8]]) { const q = at(x, y); g.fillRect(q[0] - 2, q[1] - 2, 4, 4); } }
    }
    // after each ball: tally, result text, ghost map, shot card hint
    function afterBall(S, C) {
      if (root.__tutorial && root.__tutorial.active()) { root.__tutorial.afterBall(S, C); return; }
      const r = S.result || {}, N = r.nets, D = S.debug || {};
      tally.balls++; if (r.out) tally.outs++;
      if (S.hit) { if (N && N.quality) { if (/EDGE/.test(N.quality.contact || '')) tally.edges++; else tally.middled++; tally.proj += N.projRuns || 0; } }
      else if (S.bat.swing && !r.out) tally.beaten++;
      if (set.mode === 'drill') drillBall(S);
      renderTally();
      const ms = D.timingErrMs, cls = ms == null ? '' : Math.abs(ms) <= 15 ? 'good' : Math.abs(ms) <= 40 ? 'warn' : 'bad';
      const timing = ms == null ? (S.bat.swing ? 'no contact' : 'no shot') : Math.abs(ms) <= 15 ? `on time (${ms >= 0 ? '+' : ''}${ms} ms)` : `${Math.abs(ms)} ms ${ms > 0 ? 'late' : 'early'}`;
      const out = [];
      if (N) {
        const Q = N.quality || {}, edge = /EDGE/.test(Q.contact || ''), middle = !edge && Q.alongCm != null && Math.abs(Q.alongCm) <= (Q.bandCm || 8) / 2;
        out.push(`<div class="big ${r.out ? 'bad' : ''}">${esc(r.out ? r.how : (N.rope ? (N.inAir ? 'Six' : 'Four') : N.projRuns ? N.projRuns + (N.projRuns > 1 ? ' runs' : ' run') : 'Dot') + ' (projected)')}</div>`);
        out.push(`<div>Shot: <b>${esc(Q.shot || D.shot || '-')}</b> · ${N.dir > 0 ? N.dir + '° off' : N.dir < 0 ? -N.dir + '° leg' : 'straight'}${N.carryM != null ? ` · carry ${N.carryM} m` : ''}${Q.exitSpeed ? ` · ${Math.round(Q.exitSpeed * 3.6)} km/h off the bat` : ''}</div>`);
        out.push(`<div>Contact: <b class="${edge ? 'bad' : middle ? 'good' : 'warn'}">${edge ? 'edge' : middle ? 'middle' : 'off the middle'}</b>${Q.alongCm != null ? ` · ${Math.abs(Q.alongCm)} cm ${Q.alongCm > 0 ? 'above' : 'below'} the sweet spot` : ''}${Q.acrossCm != null ? ` · ${Q.acrossCm} cm from the centre line` : ''}</div>`);
        out.push(`<div>Timing: <b class="${cls}">${esc(timing)}</b></div>`);
        if (Q.why) out.push(`<div class="muted">Why "${esc(Q.shot)}": ${esc(Q.why)}.</div>`);
        const id = U.shotIdFromName(Q.shot, S.bat.hx), card = id && SHOT_CARDS.find(c => c.id === id);
        if (card) out.push(`<div class="muted" style="margin-top:4px">Shot card: <b>${esc(card.name)}</b>: ${esc(card.keys)} · ${esc(card.when)}. <i>${esc(card.tip)}</i></div>`);
        drawGhost(N); ghostCv.style.display = '';
      } else {
        ghostCv.style.display = 'none';
        out.push(`<div class="big ${r.out ? 'bad' : ''}">${esc(r.out ? r.how : r.how === 'left' ? 'Left alone' : S.bat.swing ? 'Play and miss' : 'No shot')}</div>`);
        out.push(`<div>Timing: <b class="${cls}">${esc(timing)}</b>${D.contact ? ' · ' + esc(D.contact) : ''}</div>`);
        if (r.how === 'LBW') out.push('<div class="muted">Pad in line, ball hitting the stumps.</div>');
      }
      ghostText.innerHTML = out.join('');
      if (!root.__ssCard) { ghost.style.display = 'block'; root.__netsGhostOn = true; } // the per-ball card replaces the ghost card when present
    }
    // a drill is 10 balls: each ball that follows the pattern is good; 5, 7 and 9 good earn 1-3 stars, and the best stays on the device
    const run = { id: null, n: 0, ok: 0 };
    function drillBall(S) {
      const D = drillOf(); if (run.id !== D.id) { run.id = D.id; run.n = 0; run.ok = 0; }
      const good = !!(U.DRILL_GOOD[D.id] && U.DRILL_GOOD[D.id](S)); run.n++; if (good) run.ok++; run.last = good;
      if (run.n < 10) return;
      const stars = U.drillStars(run.ok); let best = {}; try { best = JSON.parse(localStorage.getItem('ss_drill_best') || '{}'); } catch (e) {}
      const isBest = best[D.id] == null || run.ok > best[D.id]; if (isBest) { best[D.id] = run.ok; try { localStorage.setItem('ss_drill_best', JSON.stringify(best)); } catch (e) {} }
      run.done = { name: D.name, ok: run.ok, stars, isBest }; run.n = 0; run.ok = 0;
      if (root.__ssCard) setTimeout(() => root.__ssCard.show({ headline: `${run.done.ok} of 10 good`, chip: { t: `${stars} of 3 stars` }, icons: false, tip: ['arrow', `${run.done.name}${isBest ? ': a new best' : ''}. The next ball starts a new run.`] }), 900);
    }
    function renderTally() {
      tallyEl.innerHTML = `<b>Nets</b> <span title="balls">${tally.balls}</span> · <span class="g" title="middled">● ${tally.middled}</span> · <span title="edges">◐ ${tally.edges}</span> · <span title="out">✗ ${tally.outs}</span> · <span title="projected runs">≈${tally.proj}</span>` + (set.mode === 'drill' ? ` · <b>Drill ${run.n}/10</b>, ${run.ok} good${run.n ? (run.last ? ' (last: good)' : ' (last: not the pattern)') : ''}` : '');
    }
    function newBall() { ghost.style.display = 'none'; root.__netsGhostOn = false; }
    function show(on) {
      el.style.display = on ? '' : 'none'; root.__netsGhostOn = false;
      if (on) { if (matchMedia('(max-width:600px), (max-height:500px)').matches) set.open = false; pushFlags(); renderPanel(); renderTally(); } // phones start collapsed
      else root.__netsMachine = false;
    }
    pushFlags(); renderTally();
    return { show, prepare, afterBall, newBall, state: set, tally };
  }

  root.createNetsUI = createNetsUI;
})(window);
