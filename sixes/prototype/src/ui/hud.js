// Broadcast scorebug HUD (Board D, brief §7.3/§8). DOM, top third only; bottom third stays clear for batting input.
// Cheap: built once, text nodes updated only when a value changes (no per-frame layout), no blur, no shadows.
import { HK } from '../hooks.js'; // the shared __ handles: window on a dev host, private on the live site
import { createBroadcast } from './broadcast.js';
import { createInnings, overs, pun, BOWL_ABBR, BAT_NAMES } from './innings.js';

const ASSET = 'assets/ui';
export function createHUD() {
  const el = document.createElement('div'); el.id = 'ss-hud'; el.setAttribute('aria-live', 'polite');
  el.innerHTML = `<div class="mms-bug hud-bug" role="status">
      <div class="hud-tab"><img src="${ASSET}/logo/scout-silhouette-cream.svg" alt="" decoding="async"/></div>
      <div class="hud-team">Scout XI</div>
      <div class="mms-bug__score hud-score" data-k="score">0/0</div>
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
  const N = {}; el.querySelectorAll('[data-k]').forEach(n => { N[n.getAttribute('data-k')] = n; });
  const last = {};
  const innings = createInnings();
  const set = (k, v, roll) => { if (last[k] === v) return; last[k] = v; if (roll) N[k].innerHTML = `<span class="hud-roll">${v}</span>`; else N[k].textContent = v; };
  const setHTML = (k, v) => { if (last[k] === v) return; last[k] = v; N[k].innerHTML = v; };
  let shown = false;
  const bc = HK.__scoutBroadcast || (HK.__scoutBroadcast = createBroadcast()); // v21 broadcast extras (read-only observer)

  function update(G, S, C, venue) {
    if (!G || !S || !C) return false;
    innings.observe(G, S, venue);
    const blocking = HK.__scoutMenu && HK.__scoutMenu.isBlocking && HK.__scoutMenu.isBlocking();
    if (shown === !!blocking) { shown = !blocking; el.classList.toggle('on', shown); }
    bc.update(G, S, C, venue, innings, shown);
    if (!shown) return true;
    const F = HK.__getFormat ? HK.__getFormat(venue) : null;
    set('score', `${G.runs}/${G.wkts}`, true);              // HUD always runs/wickets (§7.3); 2/47 lives on the Melbourne board only
    set('ov', overs(G.ball), true);
    set('fmt', F && F.practice ? 'Practice' : F ? (F.city === 'Melbourne' ? 'Melbourne Test' : F.format) : 'Nets'); // the ground's own format (T20, Test, 20 overs)
    // bowler line: Shane Warren LB 1-7 (0.5)
    const bw = S.d && S.d.bowler, bs = innings.bowlers(C, venue).find(b => b.id === bw) || { b: 0, r: 0, w: 0 };
    const machine = C.nets && HK.__netsMachine !== false && bw !== 'machine'; // QA X5: the nets machine bowls this type's deliveries: say so
    setHTML('bowl', `${machine ? 'Bowling machine' : pun(bw, venue, C)} <i><u>${machine ? (BOWL_ABBR[bw] || bw) + ' ' : (BOWL_ABBR[bw] || '') + ' '}</u>${bs.w}-${bs.r} (${overs(bs.b)})</i>`);
    // this-over strip: completed balls of the current over, empties for the rest
    const inOver = G.ball % 6, start = G.ball - inOver; let strip = '';
    for (let i = 0; i < 6; i++) { const c = G.log[start + i]; if (c == null) strip += '<span class="e"></span>';
      else strip += c === 'W' ? '<span class="bw">W</span>' : c === '4' ? '<span class="b4">4</span>' : c === '6' ? '<span class="b6">6</span>' : `<span>${c === '·' ? '•' : c}</span>`; }
    setHTML('over', strip);
    const left = Math.max(0, C.ballsPerInnings - G.ball), bat = innings.batters(C, venue).find(r => r.id === innings.order[G.onStrike]) || { name: BAT_NAMES[0], r: 0, b: 0 };
    const G2 = HK.__G; set('need', C.nets ? '' : G2 && G2.target > 0 ? `Need ${Math.max(0, G2.target - G.runs)} off ${left}` : `${left} left`); set('bat', `${bat.name} ${bat.r}* (${bat.b})`);
    return true;
  }
  const api = { el, update, innings, hide() { el.classList.remove('on'); shown = false; bc.hide(); } };
  return api;
}
