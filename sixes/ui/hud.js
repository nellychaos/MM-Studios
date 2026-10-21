// Scout Sixes UI: the broadcast scorebug (#ss-hud, styled in assets/ui.css) and the broadcast graphics (#ss-bc: ball speed,
// FOUR / SIX band, WICKET card). Read-only observers of G and S: built once, then only changed text is written each frame.
// main.js calls window.__scoutHUD.update(G, S, C, venue) every frame; it returns true when the DOM scorebug handled the frame.
(function (root) {
  const U = root.SixesUI, NAMES = root.SIXES_NAMES;
  const { overs, bowlerName, BOWLER_ABBR, BATTER_NAMES } = U;
  const now = () => performance.now();

  // ---- broadcast graphics ----
  const BC_CSS = `
#ss-bc{position:fixed;inset:0;pointer-events:none;z-index:30;font-family:"Inter","Helvetica Neue",Roboto,system-ui,sans-serif;color:#fff;-webkit-font-smoothing:antialiased}
#ss-bc .bc-speed{position:absolute;right:max(14px,env(safe-area-inset-right));top:calc(max(10px,env(safe-area-inset-top)) + 86px);display:flex;align-items:stretch;
  border-radius:3px;overflow:hidden;opacity:0;transform:translateX(24px);transition:opacity .22s ease,transform .32s cubic-bezier(.2,.8,.2,1);will-change:transform,opacity}
#ss-bc .bc-speed.on{opacity:1;transform:none}
#ss-bc .bc-speed .k{background:#FF5408;font-weight:800;font-size:11px;letter-spacing:.12em;padding:0 8px;display:flex;align-items:center}
#ss-bc .bc-speed .v{background:rgba(12,16,22,.92);padding:6px 10px 5px;display:flex;align-items:baseline;gap:5px}
#ss-bc .bc-speed .v b{font-size:24px;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:-.01em;line-height:1}
#ss-bc .bc-speed .v i{font-style:normal;font-size:11px;font-weight:700;color:#c9cfd8;letter-spacing:.06em}
#ss-bc .bc-speed .v s{text-decoration:none;font-size:11px;font-weight:600;color:#8d96a3;margin-left:6px}

#ss-bc .bc-band{position:absolute;left:0;right:0;top:38%;display:flex;justify-content:center;opacity:0;will-change:transform,opacity}
#ss-bc .bc-band .plate{position:relative;display:flex;align-items:center;overflow:hidden;border-radius:2px;transform:scaleX(0);transform-origin:50% 50%}
#ss-bc .bc-band .num{background:#FF5408;font-weight:900;font-size:clamp(46px,11vw,84px);line-height:1;padding:10px 20px 8px;font-variant-numeric:tabular-nums}
#ss-bc .bc-band .word{background:rgba(12,16,22,.94);font-weight:900;font-size:clamp(34px,8.5vw,64px);letter-spacing:.14em;padding:14px 26px 12px 28px;line-height:1}
#ss-bc .bc-band .rule{position:absolute;left:0;right:0;bottom:0;height:3px;background:#fff;transform:scaleX(0);transform-origin:0 50%}
#ss-bc .bc-band.six .word{background:#FF5408;color:#fff} #ss-bc .bc-band.six .num{background:#fff;color:#FF5408}
#ss-bc .bc-band.on{animation:bcBand 2.1s ease forwards}
#ss-bc .bc-band.on .plate{animation:bcPlate 2.1s cubic-bezier(.2,.9,.2,1) forwards}
#ss-bc .bc-band.on .rule{animation:bcRule .5s .18s ease-out forwards}
@keyframes bcBand{0%{opacity:0}6%{opacity:1}84%{opacity:1;transform:none}100%{opacity:0;transform:translateY(-10px)}}
@keyframes bcPlate{0%{transform:scaleX(0)}14%{transform:scaleX(1.03)}20%{transform:scaleX(1)}100%{transform:scaleX(1)}}
@keyframes bcRule{to{transform:scaleX(1)}}

#ss-bc .bc-wkt{position:absolute;left:50%;bottom:calc(max(18px,env(safe-area-inset-bottom)) + 22%);width:min(92vw,520px);transform:translate(-50%,30px);opacity:0;
  transition:opacity .25s ease,transform .4s cubic-bezier(.2,.8,.2,1);will-change:transform,opacity}
#ss-bc .bc-wkt.on{opacity:1;transform:translate(-50%,0)}
#ss-bc .bc-wkt .top{display:flex;align-items:stretch}
#ss-bc .bc-wkt .tag{background:#c8102e;font-weight:900;font-size:13px;letter-spacing:.2em;padding:7px 12px 6px}
#ss-bc .bc-wkt .how{background:#fff;color:#11161d;font-weight:800;font-size:13px;letter-spacing:.12em;text-transform:uppercase;padding:7px 12px 6px}
#ss-bc .bc-wkt .body{background:rgba(12,16,22,.94);border-left:4px solid #FF5408;padding:10px 14px 11px;display:grid;grid-template-columns:1fr auto;column-gap:14px;row-gap:4px;align-items:baseline}
#ss-bc .bc-wkt .name{font-weight:800;font-size:22px;letter-spacing:.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ss-bc .bc-wkt .runs{font-weight:900;font-size:26px;font-variant-numeric:tabular-nums;text-align:right;line-height:1}
#ss-bc .bc-wkt .runs small{font-size:15px;font-weight:700;color:#c9cfd8;margin-left:3px}
#ss-bc .bc-wkt .line{grid-column:1/-1;font-size:15px;font-weight:600;color:#dfe4ea;line-height:1.25}
#ss-bc .bc-wkt .meta{font-size:12px;font-weight:600;color:#8d96a3;grid-column:1/-1;white-space:nowrap;font-variant-numeric:tabular-nums;letter-spacing:.03em}
@media (prefers-reduced-motion:reduce){#ss-bc *{animation-duration:.01s!important;transition-duration:.01s!important}}
`;
  function createBroadcast() {
    const st = document.createElement('style'); st.textContent = BC_CSS; document.head.appendChild(st);
    const el = document.createElement('div'); el.id = 'ss-bc'; el.setAttribute('aria-live', 'polite');
    el.innerHTML = `<div class="bc-speed"><div class="k">KM/H</div><div class="v"><b>0</b><i>KM/H</i><s></s></div></div>
    <div class="bc-band"><div class="plate"><div class="num">4</div><div class="word">FOUR</div><div class="rule"></div></div></div>
    <div class="bc-wkt"><div class="top"><div class="tag">WICKET</div><div class="how"></div></div>
      <div class="body"><div class="name"></div><div class="runs"></div><div class="line"></div><div class="meta"></div></div></div>`;
    document.body.appendChild(el);
    const q = s => el.querySelector(s);
    const speed = q('.bc-speed'), kmh = q('.bc-speed .v b'), mph = q('.bc-speed .v s'), band = q('.bc-band'), bandNum = q('.bc-band .num'), bandWord = q('.bc-band .word');
    const wkt = q('.bc-wkt'), wktHow = q('.bc-wkt .how'), wktName = q('.bc-wkt .name'), wktRuns = q('.bc-wkt .runs'), wktLine = q('.bc-wkt .line'), wktMeta = q('.bc-wkt .meta');
    q('.bc-speed .k').textContent = 'SPEED';
    let speedS = null, speedOn = false, ballsSeen = 0, wktUntil = 0, speedUntil = 0, bandUntil = 0;
    function hide() { speed.classList.remove('on'); band.classList.remove('on'); wkt.classList.remove('on'); speedOn = false; wktUntil = 0; }
    // FOUR / SIX band (the per-ball card replaces it when present)
    function banner(runs) {
      if (root.__ssCard) return;
      band.classList.toggle('six', runs === 6); bandNum.textContent = String(runs); bandWord.textContent = runs === 6 ? 'SIX' : 'FOUR';
      band.classList.remove('on'); void band.offsetWidth; band.classList.add('on'); bandUntil = now() + 2200;
    }
    function wicket(ball, C, venue, innings, G) {
      if (root.__ssCard) return;
      const bowler = bowlerName(ball.bowler, venue, C), out = U.howOut(ball.how, bowler);
      const bat = innings.batters(C, venue).find(b => b.id === ball.batter) || { name: BATTER_NAMES[ball.batter] || 'Batter', r: 0, b: 0, f4: 0, f6: 0 };
      wktHow.textContent = out.word; wktName.textContent = bat.name; wktRuns.innerHTML = `${bat.r}<small>(${bat.b})</small>`; wktLine.textContent = out.line;
      const meta = []; if (bat.f4) meta.push(`4s ${bat.f4}`); if (bat.f6) meta.push(`6s ${bat.f6}`); meta.push(`${G.runs}/${G.wkts} · ${overs(G.ball)} ov`);
      wktMeta.textContent = meta.join('  ·  '); wkt.classList.add('on'); wktUntil = now() + 4200;
    }
    function update(G, S, C, venue, innings, shown) {
      const t = now();
      if (!shown) { if (speedOn || wktUntil) hide(); return; }
      if (S !== speedS) { speedS = S; speed.classList.remove('on'); speedOn = false; }
      // speed readout 0.45 s after release
      if (!speedOn && S.d && S.tick >= S.releaseTick + Math.round(0.45 * C.hz)) {
        const d = S.d, v = Math.hypot(d.vx0 || 0, d.vy0 || 0, d.vz0 || 0) * 3.6;
        kmh.textContent = v.toFixed(1); mph.textContent = `${Math.round(v / 1.609344)} mph`; speed.classList.add('on'); speedOn = true; speedUntil = t + 6000;
      }
      if (speedOn && t > speedUntil && S.phase === 'done') speed.classList.remove('on');
      const n = innings.balls.length;
      if (n < ballsSeen) ballsSeen = n;
      if (n > ballsSeen) { ballsSeen = n; const ball = innings.balls[n - 1];
        if (!C.nets) { const how = String(ball.how || '').toUpperCase();
          if (ball.out) wicket(ball, C, venue, innings, G); else if (ball.runs === 6 && how === 'SIX') banner(6); else if (ball.runs === 4 && how === 'FOUR') banner(4); } }
      if (C.nets && wktUntil) { wkt.classList.remove('on'); wktUntil = 0; }
      if (wktUntil && (t > wktUntil || S.phase !== 'done')) { wkt.classList.remove('on'); wktUntil = 0; }
      if (bandUntil && t > bandUntil) { band.classList.remove('on'); bandUntil = 0; }
    }
    return { el, update, hide, banner, howOut: U.howOut };
  }

  // ---- scorebug ----
  const ASSET = 'assets/ui';
  function createHUD() {
    const el = document.createElement('div'); el.id = 'ss-hud'; el.setAttribute('aria-live', 'polite');
    el.innerHTML = `<div class="hud-bug" role="status">
      <div class="hud-tab"><img src="${ASSET}/logo/scout-silhouette-cream.svg" alt="" decoding="async"/></div>
      <div class="hud-team">${U.esc(NAMES.team)}</div>
      <div class="hud-score" data-k="score">0/0</div>
      <div class="hud-ov">OV <b data-k="ov">0.0</b></div>
      <div class="hud-left" data-k="need"></div>
      <div class="hud-fmt" data-k="fmt">Test</div>
    </div>
    <div class="hud-line2">
      <div class="hud-need" data-k="bat"></div>
      <div class="hud-bowl" data-k="bowl">-</div>
      <div class="hud-over" data-k="over"></div>
    </div>`;
    document.body.appendChild(el);
    const node = {}; el.querySelectorAll('[data-k]').forEach(n => { node[n.getAttribute('data-k')] = n; });
    const last = {}, innings = U.createInnings();
    // write only on change; roll = slide the new value in
    const set = (k, v, roll) => { if (last[k] === v) return; last[k] = v; if (roll) node[k].innerHTML = `<span class="hud-roll">${v}</span>`; else node[k].textContent = v; };
    const setHTML = (k, v) => { if (last[k] === v) return; last[k] = v; node[k].innerHTML = v; };
    let shown = false;
    const bc = root.__scoutBroadcast || (root.__scoutBroadcast = createBroadcast());
    function update(G, S, C, venue) {
      if (!G || !S || !C) return false;
      innings.observe(G, S, venue);
      const blocking = root.__scoutMenu && root.__scoutMenu.isBlocking && root.__scoutMenu.isBlocking(); // hidden under any menu
      if (shown === !!blocking) { shown = !blocking; el.classList.toggle('on', shown); }
      bc.update(G, S, C, venue, innings, shown);
      if (!shown) return true;
      const F = root.__getFormat ? root.__getFormat(venue) : null;
      set('score', `${G.runs}/${G.wkts}`, true);
      set('ov', overs(G.ball), true);
      set('fmt', F ? F.hud : 'Nets');
      const bid = S.d && S.d.bowler, fig = innings.bowlers(C, venue).find(b => b.id === bid) || { b: 0, r: 0, w: 0 };
      setHTML('bowl', `${bowlerName(bid, venue, C)} <i><u>${BOWLER_ABBR[bid] || ''} </u>${fig.w}-${fig.r} (${overs(fig.b)})</i>`);
      // this over: six dots, W / 4 / 6 coloured
      const inOver = G.ball % 6, start = G.ball - inOver; let dots = '';
      for (let i = 0; i < 6; i++) { const c = G.log[start + i];
        dots += c == null ? '<span class="e"></span>' : c === 'W' ? '<span class="bw">W</span>' : c === '4' ? '<span class="b4">4</span>' : c === '6' ? '<span class="b6">6</span>' : `<span>${c === '·' ? '•' : c}</span>`; }
      setHTML('over', dots);
      const left = Math.max(0, C.ballsPerInnings - G.ball), bat = innings.batters(C, venue).find(b => b.id === innings.order[G.onStrike]) || { name: BATTER_NAMES[0], r: 0, b: 0 };
      set('need', C.nets ? '' : `${left} left`);
      set('bat', `${bat.name} ${bat.r}* (${bat.b})`);
      return true;
    }
    return { el, update, innings, hide() { el.classList.remove('on'); shown = false; bc.hide(); } };
  }

  root.createScoutHUD = createHUD; root.createScoutBroadcast = createBroadcast;
  root.__scoutHUD || (root.__scoutHUD = createHUD()); // the bundle built it inside the menu; now at load so main.js always finds it
})(window);
