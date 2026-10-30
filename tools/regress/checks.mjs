#!/usr/bin/env node
// Scene-graph and layout checks for the regressions Nelson found in playtests, where a screenshot is too blunt (REGRESSION.md).
// One throwaway headless Chrome (tools/smoke.mjs launch) and a static server for this checkout, each on a free port; the fixed clock
// and seeded random of clock.mjs, so the checks step frames fast and see the same frames on every run.
//   smash-3d     Smash draws with the 3D renderer (three.js loaded, WebGL on #gl, draw calls), never the 2D greybox
//   smash-guide  every step of the guided first match, at five screen sizes: no UI element covers the server (or the opponent, or the
//                ball machine, at the far end) while the point starts
//   sixes-guide  every step of the Sixes guided first match, at five sizes: no UI element covers the bowler or the ball machine
//                (the release box) from the run-up to the bounce
//   sixes-cast   on three grounds and five kinds of bowler, at the release: every fielder stands on his field spot, is drawn by the
//                shared rig (not the old rabbit), plays a clip with weight and moves; both umpires and the non-striker stand on
//                their marks (REGRESSION-AUDIT.md)
//   node tools/regress/checks.mjs [--only smash-3d,sixes-cast] [--fault <name>]      exit 1 on a failure
// --fault puts a known regression into the page (for the proof in REGRESSION.md): no-three (Smash's three.js fails to load),
// card-over-server, card-over-bowler (the step card moved onto the player), fielders-frozen (the fielders' clips stop), umpire-off
// (the bowler's-end umpire moved 4 m).
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch, openPage, sleep } from '../smoke.mjs';
import { serve } from '../mechanics/cdp.mjs';
import { CLOCK } from './clock.mjs';

const ROOT = process.env.MMS_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const argv = process.argv.slice(2), opt = n => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : null; };
const ONLY = opt('only') ? opt('only').split(',') : null, FAULT = opt('fault');
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const phone = (width, height) => ({ name: `${width}x${height}`, width, height, dpr: 1, mobile: true, cpu: 1, ua: UA }), desk = (width, height) => ({ name: `${width}x${height}`, width, height, dpr: 1, mobile: false, cpu: 1 });
const SIZES = [phone(375, 812), phone(375, 667), phone(844, 390), desk(800, 600), desk(1280, 800)];

let fails = 0; const say = (ok, what, note = '') => { if (!ok) fails++; console.log(`${ok ? 'ok  ' : 'FAIL'}  ${what}${note ? ' (' + note + ')' : ''}`); return ok; };

// in the page: the UI that paints over the 3D view (every visible element that draws a background, a border, an image or text; the
// canvases and empty layout boxes are not UI), and its overlap with a screen box
const UI = `window.__uiOver = (box, pad = 2) => { if (!box) return [];
  const b = { x0: box.x0 + pad, y0: box.y0 + pad, x1: box.x1 - pad, y1: box.y1 - pad }, out = [];
  const shown = e => { for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05 || n.hidden) return false; } return true; };
  const paints = (e, s) => e.tagName === 'IMG' || e.tagName === 'svg' || e.tagName === 'BUTTON' || parseFloat(s.borderTopWidth) > 0 || s.backgroundImage !== 'none'
    || (/rgba?\\(/.test(s.backgroundColor) && !/rgba\\([^)]*,\\s*0\\)$/.test(s.backgroundColor)) || [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
  for (const e of document.body.querySelectorAll('*')) { if (e.tagName === 'CANVAS' || e.tagName === 'SCRIPT' || e.tagName === 'STYLE') continue;
    const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    const w = Math.min(b.x1, r.right) - Math.max(b.x0, r.left), h = Math.min(b.y1, r.bottom) - Math.max(b.y0, r.top); if (w <= 0 || h <= 0) continue;
    const s = getComputedStyle(e); if (!paints(e, s) || !shown(e)) continue;
    out.push((e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : '')) + ' ' + Math.round(w) + 'x' + Math.round(h)); }
  return out; };
  window.__boxOf = pts => { let b = null; for (const q of pts) { if (!q || !(q[2] > 0) || !isFinite(q[0])) return null; b = b ? { x0: Math.min(b.x0, q[0]), y0: Math.min(b.y0, q[1]), x1: Math.max(b.x1, q[0]), y1: Math.max(b.y1, q[1]) } : { x0: q[0], y0: q[1], x1: q[0], y1: q[1] }; }
    return b && b.x1 > 0 && b.y1 > 0 && b.x0 < innerWidth && b.y0 < innerHeight ? b : null; };`;
// the known regressions, put into the page for the proof (they run after each frame the tool steps)
const FAULTS = {
  'card-over-server': `window.__rnAfter = (() => { const c = document.querySelector('.mms-guide'), G = window.__smash; if (!c || !G || !G.S) return; const p = G.api.proj(G.S.pl[G.S.server || 'O'].x, G.S.pl[G.S.server || 'O'].y, 1); if (p) Object.assign(c.style, { position: 'fixed', left: (p[0] - 60) + 'px', top: (p[1] - 40) + 'px', right: 'auto', bottom: 'auto', transform: 'none' }); });`,
  'card-over-bowler': `window.__rnAfter = (() => { const c = document.querySelector('.mms-guide'), E = window.__sixesEnv; if (!c || !E) return; const C = E.C(), p = E.proj(0.6, C.releaseY, 1.2); if (p) { c.hidden = false; Object.assign(c.style, { position: 'fixed', left: (p[0] - 60) + 'px', top: (p[1] - 40) + 'px', right: 'auto', bottom: 'auto', transform: 'none', opacity: '1', visibility: 'visible' }); } });`,
  // the fielders' clips stand still (their clock-driven loop reads a stopped clock) while they still move to their spots
  'fielders-frozen': `window.__rnAfter = (() => { const F = window.__fieldDir; if (!F || F.__frozen) return; F.__frozen = 1; const u = F.update;
    F.update = function () { const pn = performance.now; performance.now = () => 1000; try { return u.apply(this, arguments); } finally { performance.now = pn; } }; });`,
  // the bowler's-end umpire stands 4 m to the side of his mark
  'umpire-off': `window.__rnAfter = (() => { const c = window.__castDir; if (!c || c.__moved) return; c.__moved = 1; const u = c.update;
    c.update = function () { const r = u.apply(this, arguments); c.umpBowl.rig.holder.position.x += 4; return r; }; });`
};

async function open(cdp, srv, size, page, ready) {
  const P = await openPage(cdp, size);
  await P.send('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK + ';' + UI + `;try { localStorage.setItem('ss_help', 'seen'); localStorage.setItem('ss_tut_prompt', '1'); } catch (e) {}` + (FAULTS[FAULT] ? ';' + FAULTS[FAULT] : '') });
  if (FAULT === 'no-three') { cdp.on('Fetch.requestPaused', p => P.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'Failed' }).catch(() => {}), P.s); await P.send('Fetch.enable', { patterns: [{ urlPattern: '*three.module*' }] }); }
  await P.goto(srv.url + page);
  const t0 = Date.now(); for (;;) { if (await P.ev(`!!(${ready})`).catch(() => false)) break; if (Date.now() - t0 > 120000) throw new Error('did not load'); await P.ev('window.__rn.step(1)').catch(() => {}); await sleep(25); }
  return P;
}
const groundUp = async P => { const t0 = Date.now(); while (!await P.ev('!!window.__sceneReady()').catch(() => false)) { if (Date.now() - t0 > 60000) throw new Error('the ground never came up'); await P.ev('window.__rn.step(1, 0)'); await sleep(50); } };

const SMASH_READY = `window.__smash && window.SmashR3 && (window.SmashR3.ready || window.SmashR3.failed) && document.querySelector('#s-title.on [data-play]')`;
const SIXES_READY = `window.__scoutMenu && window.__G && window.__G.S && window.SCOUT_3D_READY && window.__sceneReady && window.__sceneReady() && window.__scoutMenu.state.screen === 'title'`;

const CHECKS = {
  // the 2D greybox came back when the three.js import failed silently (bcac918); smoke.mjs also stops at once on that warning
  async 'smash-3d'(cdp, srv) {
    for (const size of [SIZES[0], SIZES[4]]) {
      let r; try { const P = await open(cdp, srv, size, '/smash/index.html', SMASH_READY);
        r = await P.ev(`(() => { const G = window.__smash, R = window.SmashR3; G.demo = true; G.api.startMatch({ mode: 'match', opp: 'dusty', surface: 'hard', format: 'tiebreak' }); window.__rn.step(120);
          const gl = document.getElementById('gl'), ctx = gl && (gl.getContext('webgl2') || gl.getContext('webgl')), s = R.ready ? R.stats() : {};
          return { ready: R.ready === true, failed: !!R.failed, err: String(R.error || ''), shown: !!gl && getComputedStyle(gl).display !== 'none' && gl.width > 0, webgl: !!ctx, calls: s.calls || 0 }; })()`); await P.close();
      } catch (e) { r = { err: e.message }; }
      say(r.ready && !r.failed && r.shown && r.webgl && r.calls > 10, `smash-3d ${size.name}: the 3D renderer draws the match, not the 2D greybox`, r.ready ? `${r.calls} draw calls, #gl shown ${r.shown}` : `ready ${r.ready}, failed ${r.failed} ${r.err}`);
    }
  },
  // 19c10d4: the step card covered the server and the far baseline; the card must stay clear of whoever starts the point
  async 'smash-guide'(cdp, srv) {
    for (const size of SIZES) {
      const P = await open(cdp, srv, size, '/smash/index.html', SMASH_READY), n = await P.ev('window.__smash.api.tut.total');
      for (let k = 0; k < n - 1; k++) {
        const r = await P.ev(`(() => { const G = window.__smash, A = G.api; window.__rn.seed(1); A.tut.start(true); for (let i = 0; i < ${k}; i++) A.tut.skip(); const id = A.tut.cur().id, bad = new Set(); let seen = 0;
          const box = who => { const p = G.S.pl[who]; return p && window.__boxOf([[p.x - 0.6, p.y, 0], [p.x + 0.6, p.y, 0], [p.x - 0.6, p.y, 2.4], [p.x + 0.6, p.y, 2.4]].map(q => { const v = A.proj(...q); return v && v.slice(); })); };
          for (let f = 0; f < 360; f++) { window.__rn.step(1); if (f % 4) continue; const S = G.S; if (!S || !/^(ready|toss|feedwait)$/.test(S.phase)) continue;
            for (const who of new Set([S.server || 'O', 'O'])) { const b = box(who); if (!b) continue; seen++; for (const e of window.__uiOver(b)) bad.add((who === 'O' ? 'the far player' : 'Scout') + ' under ' + e); } }
          return { id, seen, bad: [...bad].slice(0, 4) }; })()`);
        say(r.seen > 0 && !r.bad.length, `smash-guide ${size.name} step ${k + 1} (${r.id}): no UI over the server or the far end`, r.seen ? r.bad.join('; ') : 'the point never started');
      }
      await P.close();
    }
  },
  // 672c70c: the first match's step card covered the bowler on phones; the card keeps off the bowler and the release box
  async 'sixes-guide'(cdp, srv) {
    for (const size of SIZES) {
      const P = await open(cdp, srv, size, '/sixes/prototype/index.html', SIXES_READY), n = await P.ev('window.__firstMatch.total');
      for (let k = 0; k < n - 1; k++) {
        await P.ev(`(() => { window.__rn.seed(1); window.__scoutMenu.startGame({ mode: 'guided', venue: 'nets', attack: ['machine'], helper: 'Coach', tier: 'beginner' }); const T = window.__firstMatch; T.start(true); for (let i = 0; i < ${k}; i++) T.skip(); })()`);
        await groundUp(P);
        const r = await P.ev(`(() => { const G = window.__G, E = window.__sixesEnv, T = window.__firstMatch, bad = new Set(); let seen = 0;
          for (let f = 0; f < 600; f++) { window.__rn.step(1); if (f % 4) continue; const S = G.S, C = E.C(); if (!S || !(S.phase === 'runup' || (S.phase === 'flight' && S.ball && S.ball.y < C.stumpsY - 8))) continue;
            const pts = []; for (const x of [-0.3, 1.5]) for (const y of [C.releaseY - 1.5, C.releaseY + 0.5]) for (const z of [0, 2.5]) pts.push(E.proj(x, y, z).slice()); // proj returns one shared array; the release box (src/ui/placement.js bowlerBox)
            const a = ((window.__actorsDbg() || {}).actors || []).find(x => x.who === 'bowler' && x.vis); if (a) for (const dx of [-0.6, 0.6]) for (const z of [0, 2.3]) pts.push(E.proj(a.x + dx, -a.y, z).slice()); // world y is the sim's -y
            const b = window.__boxOf(pts); if (!b) continue; seen++; for (const e of window.__uiOver(b)) bad.add(e); if (S.phase === 'flight' && f > 400) break; }
          return { id: T.cur() ? T.cur().id : '?', seen, bad: [...bad].slice(0, 4) }; })()`);
        say(r.seen > 0 && !r.bad.length, `sixes-guide ${size.name} step ${k + 1} (${r.id}): no UI over the bowler`, r.seen ? r.bad.join('; ') : 'no delivery seen');
      }
      await P.close();
    }
  },
  // the cast looked lost (672c70c, REGRESSION-AUDIT.md): fielders on their spots and animated, umpires and the non-striker on their marks
  async 'sixes-cast'(cdp, srv) {
    const SCENES = [['english', 'quick'], ['subcontinent', 'offspin'], ['aussie', 'express'], ['english', 'legspin'], ['subcontinent', 'trundler']];
    for (const size of [SIZES[0], SIZES[4]]) {
      const P = await open(cdp, srv, size, '/sixes/prototype/index.html', SIXES_READY);
      for (const [venue, bw] of SCENES) { const drawn = new Set(), least = size.width < 600 ? 2 : 5; // each camera draws only the fielders it can see
       for (const cam of ['behind', 'high', 'top']) {
        await P.ev(`(() => { window.__rn.seed(1); window.__scoutMenu.startGame({ mode: 'free', venue: '${venue}', attack: ['${bw}'], tier: 'advanced', camera: '${cam}' }); })()`);
        await groundUp(P);
        const r = await P.ev(`(() => { const G = window.__G, C = window.__getC(); if (window.__rn.until(() => G.S.phase === 'flight', 1500) < 0) return { err: 'no release' };
          const A0 = window.__actorsDbg().actors; window.__rn.step(12); const A1 = window.__actorsDbg().actors, S = G.S, out = [], far = [];
          // the rig at roster place i draws sim fielder i; the 3D world is the sim's x and -y. A fielder the camera cannot see is culled
          // (lodFielders) and not placed, so only the drawn ones are checked, and most of the field must be drawn
          const seen = [], at = (list, who) => list.find(a => a.who === who), rigs = A1.filter(a => a.who.startsWith('f:')), rigs0 = A0.filter(a => a.who.startsWith('f:'));
          S.fielders.forEach((f, i) => { const a = rigs[i], a0 = rigs0[i]; if (!a) { out.push(f.n + ' has no rig'); return; } if (!a.vis) return; seen.push(f.n);
            const d = Math.hypot(a.x - f.x0, a.y + f.y0); far.push(d);
            if (d > 3) out.push(f.n + ' ' + d.toFixed(1) + ' m off his spot');
            if (!a.clip || !(a.w > 0.5)) out.push(f.n + ' plays no clip (' + a.clip + ' ' + a.w + ')');
            else if (a0 && a0.clip === a.clip && a0.t === a.t && JSON.stringify(a0.toeL) === JSON.stringify(a.toeL)) out.push(f.n + ' frozen in ' + a.clip); });
          const mark = (who, x, y, tol) => { const a = at(A1, who); if (!a) { out.push(who + ' missing'); return; } if (!a.vis) out.push(who + ' hidden'); const d = Math.hypot(a.x - x, a.y + y); if (d > tol) out.push(who + ' ' + d.toFixed(1) + ' m off his mark (' + a.x.toFixed(1) + ', ' + (-a.y).toFixed(1) + ')'); };
          mark('umpireB', -0.55, -C.stumpsY - 3, 1.5); mark('umpireS', -17.5, C.stumpsY - 0.8, 2.5);
          { const a = at(A1, 'nonstriker'), dy = a ? -a.y - (-C.stumpsY + 1.15) : 0; if (!a) out.push('nonstriker missing'); else { if (!a.vis) out.push('nonstriker hidden'); if (Math.abs(a.x + 2.05) > 0.6 || dy < -0.3 || dy > 2.5) out.push('nonstriker ' + Math.abs(a.x + 2.05).toFixed(1) + ' m across, ' + dy.toFixed(1) + ' m up the pitch from his mark (backing up: 0 to 2.5 m)'); } } // v31: he backs up with the bowler
          return { n: far.length, seen, max: Math.max(0, ...far), out }; })()`);
        say(!r.err && !r.out.length, `sixes-cast ${size.name} ${venue}/${bw} camera ${cam}: fielders on their spots and moving, umpires and the non-striker on their marks`, r.err || (r.out.length ? r.out.slice(0, 4).join('; ') : `${r.n} fielders drawn, the furthest ${r.max.toFixed(1)} m from his spot`));
        for (const n of r.seen || []) drawn.add(n); }
       say(drawn.size >= least, `sixes-cast ${size.name} ${venue}/${bw}: at least ${least} fielders drawn and checked in the three views`, `${drawn.size}: ${[...drawn].join(', ')}`); }
      await P.close();
    }
  }
};

export { UI, FAULTS, CHECKS };
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) { // imported (a probe): the helpers only
const srv = await serve(ROOT), { cdp, kill } = await launch();
process.on('SIGINT', () => { cdp.close(); kill(); srv.close(); process.exit(130); });
try { for (const [name, fn] of Object.entries(CHECKS)) { if (ONLY && !ONLY.includes(name)) continue; try { await fn(cdp, srv); } catch (e) { say(false, name, e.message); } } }
finally { cdp.close(); kill(); srv.close(); }
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
}
