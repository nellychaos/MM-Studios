// Broadcast extras (v21): wicket card, FOUR / SIX banners, ball-speed readout.
// Pure observer: reads G / S / innings after hud.js has called innings.observe(). Never writes to G, S or the sim,
// never draws random numbers, so the sim fingerprint is untouched. DOM built once; per frame only a few comparisons.
// Animations are transform/opacity only (compositor), no blur, no backdrop-filter, no box-shadow: cheap on Android.
import { HK } from '../hooks.js'; // the shared __ handles: window on a dev host, private on the live site
import { overs, pun, BAT_NAMES } from './innings.js';

// Fictional rabbit puns for the fielding side, keyed by sim fielding position (C.fielders[i][0]).
export const FIELDER_PUNS = {
  keeper: 'Adam Gillettuce', slip: 'Mark Waughren', point: 'Jonty Lopes', cover: 'Ricky Pawnting',
  'mid-off': 'Kane Woolliamson', 'mid-on': 'Virat Kohlrabi', midwicket: 'Ben Strokes', 'sq leg': 'Brian Harea',
  'fine leg': 'Mitchell Carrotson', 'third man': 'Jacques Kalelis', bowler: null,
  // v25 field settings: every named position in config.fieldSets.spots ('slip' / 'first slip' never share a field)
  'first slip': 'Mark Waughren', 'second slip': 'Rahul Drowsid', 'third slip': 'Graeme Swun', 'leg slip': 'Steve Smiff',
  gully: 'Paul Cottonwood', 'short leg': 'Alastair Crunch', 'silly point': 'Ian Bellyrub', 'backward point': 'AB de Floppiers',
  'cover point': 'Herschelle Gnawbs', 'extra cover': 'Ravi Radisha', 'square leg': 'Brian Harea', 'backward square leg': 'Lenny Maxwhisker',
  'short fine leg': 'Merv Chews', 'short third man': 'Joe Beetroot', 'long-off': 'Chris Hayle', 'long-on': 'MS Downy',
  'deep extra cover': 'Babar Hazel', 'deep cover': 'Kevin Pietersniff', 'deep point': 'David Warrener', 'deep square leg': 'Andrew Flintfluff',
  'deep backward square leg': 'Jos Buttail', 'deep midwicket': 'Kieron Pawllard', 'cow corner': 'Shahid Afurdi'
};
const fpun = n => (n && FIELDER_PUNS[n]) || n || '';
const posOf = how => { const m = /\(([^)]+)\)/.exec(how || ''); return m ? m[1] : ''; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// "how out" lines: big word + scorecard line
export function howOut(how, bowler) {
  const h = String(how || '').toUpperCase(), f = posOf(how);
  if (h.startsWith('BOWLED')) return { word: h.includes('PLAYED ON') ? 'Played on' : 'Bowled', line: `b ${bowler}` };
  if (h.startsWith('LBW')) return { word: 'LBW', line: `lbw b ${bowler}` };
  if (h.startsWith('STUMPED')) return { word: 'Stumped', line: `st †${FIELDER_PUNS.keeper} b ${bowler}` };
  if (h.startsWith('RUN OUT')) return { word: 'Run out', line: `run out (${f === 'keeper' ? '†' : ''}${fpun(f) || 'fielder'})` };
  if (h.startsWith('CAUGHT')) {
    if (!f || f === 'bowler') return { word: 'Caught', line: `c & b ${bowler}` };
    return { word: 'Caught', line: `c ${f === 'keeper' ? '†' : ''}${fpun(f)} b ${bowler}` };
  }
  return { word: 'Out', line: `b ${bowler}` };
}

const CSS = `
#ss-bc{position:fixed;inset:0;pointer-events:none;z-index:30;font-family:var(--mms-font-ui);color:#fff;-webkit-font-smoothing:antialiased}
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

export function createBroadcast() {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const el = document.createElement('div'); el.id = 'ss-bc'; el.setAttribute('aria-live', 'polite');
  el.innerHTML = `<div class="bc-speed"><div class="k">KM/H</div><div class="v"><b>0</b><i>KM/H</i><s></s></div></div>
    <div class="bc-band"><div class="plate"><div class="num">4</div><div class="word">FOUR</div><div class="rule"></div></div></div>
    <div class="bc-wkt"><div class="top"><div class="tag">WICKET</div><div class="how"></div></div>
      <div class="body"><div class="name"></div><div class="runs"></div><div class="line"></div><div class="meta"></div></div></div>`;
  document.body.appendChild(el);
  const q = s => el.querySelector(s);
  const sp = q('.bc-speed'), spV = q('.bc-speed .v b'), spMph = q('.bc-speed .v s'), spK = q('.bc-speed .k');
  const band = q('.bc-band'), bNum = q('.bc-band .num'), bWord = q('.bc-band .word');
  const wk = q('.bc-wkt'), wHow = q('.bc-wkt .how'), wName = q('.bc-wkt .name'), wRuns = q('.bc-wkt .runs'), wLine = q('.bc-wkt .line'), wMeta = q('.bc-wkt .meta');
  spK.textContent = 'SPEED';
  let lastS = null, spShown = false, seenBalls = 0, wkUntil = 0, spUntil = 0, bandOff = 0;

  const now = () => performance.now();
  function hideAll() { sp.classList.remove('on'); band.classList.remove('on'); wk.classList.remove('on'); spShown = false; wkUntil = 0; }

  function banner(runs) {
    if (HK.__ssCard) return; // v26.2: FOUR / SIX lives in the bottom-right card (the centre band covered the view)
    band.classList.toggle('six', runs === 6); bNum.textContent = String(runs); bWord.textContent = runs === 6 ? 'SIX' : 'FOUR';
    band.classList.remove('on'); void band.offsetWidth; band.classList.add('on'); bandOff = now() + 2200;
  }
  function wicket(entry, C, venue, innings, G) {
    if (HK.__ssCard) return; // v26.2: the dismissal lives in the bottom-right card (the centre wicket panel covered the bowler's run-up)
    const bowler = pun(entry.bowler, venue, C), H = howOut(entry.how, bowler);
    const row = innings.batters(C, venue).find(r => r.id === entry.batter) || { name: BAT_NAMES[entry.batter] || 'Batter', r: 0, b: 0, f4: 0, f6: 0 };
    wHow.textContent = H.word; wName.textContent = row.name;
    wRuns.innerHTML = `${row.r}<small>(${row.b})</small>`;
    wLine.textContent = H.line;
    const bits = []; if (row.f4) bits.push(`4s ${row.f4}`); if (row.f6) bits.push(`6s ${row.f6}`); bits.push(`${G.runs}/${G.wkts} · ${overs(G.ball)} ov`);
    wMeta.textContent = bits.join('  ·  ');
    wk.classList.add('on'); wkUntil = now() + 4200;
  }

  // Called by hud.update() every frame, after innings.observe(). `visible` = HUD is up (no menu over the game).
  function update(G, S, C, venue, innings, visible) {
    const t = now();
    if (!visible) { if (spShown || wkUntil) hideAll(); return; }
    if (S !== lastS) { lastS = S; sp.classList.remove('on'); spShown = false; }
    // ball speed: real release velocity of this delivery (sim makeDelivery), shown once the ball is on its way
    if (!spShown && S.d && S.tick >= S.releaseTick + Math.round(0.45 * C.hz)) {
      const d = S.d, ms = Math.hypot(d.vx0 || 0, d.vy0 || 0, d.vz0 || 0), kmh = ms * 3.6;
      spV.textContent = kmh.toFixed(1); spMph.textContent = `${Math.round(kmh / 1.609344)} mph`;
      sp.classList.add('on'); spShown = true; spUntil = t + 6000;
    }
    if (spShown && t > spUntil && S.phase === 'done') { sp.classList.remove('on'); }
    // new completed delivery recorded by the innings observer
    const n = innings.balls.length;
    if (n < seenBalls) seenBalls = n;               // innings reset
    if (n > seenBalls) {
      seenBalls = n;
      const e = innings.balls[n - 1];
      if (!C.nets) {                                // Nets: speed only
        const how = String(e.how || '').toUpperCase();
        if (e.out) wicket(e, C, venue, innings, G);
        else if (e.runs === 6 && how === 'SIX') banner(6);
        else if (e.runs === 4 && how === 'FOUR') banner(4);
      }
    }
    if (C.nets && wkUntil) { wk.classList.remove('on'); wkUntil = 0; }
    if (wkUntil && (t > wkUntil || S.phase !== 'done')) { wk.classList.remove('on'); wkUntil = 0; }
    if (bandOff && t > bandOff) { band.classList.remove('on'); bandOff = 0; }
  }
  const api = { el, update, hide: hideAll, banner, howOut };
  return api;
}
