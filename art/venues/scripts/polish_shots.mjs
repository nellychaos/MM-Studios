#!/usr/bin/env node
// MM Studios art polish: the same moment at every venue of both games, as screenshots, for art/POLISH.md (before and after).
// A throwaway headless Chrome (tools/smoke.mjs launch: its own free port and temp profile, killed at the end) and a static server
// for the given checkout on its own free port (tools/mechanics/cdp.mjs serve). It never connects to a browser it did not start.
//
//   node art/venues/scripts/polish_shots.mjs --root <checkout> --out <dir> [--game smash|sixes] [--device phone|desktop] [--venue <key>]
//        [--react]   also a shot 1.2 s after a big crowd reaction (a game won in Smash, a six in Sixes)
//        [--strip]   Smash desktop: the stand at 0-4.2 s after a big reaction (strip-<venue>-<t>.png)
//        [--cast]    instead: the Smash opponents side by side (cast-<id>.png)
//        [--ball]    also the ball's contrast against what is behind it (its ring of pixels), from the screenshot
//
// Shots: <out>/<game>-<venue>-<device>.png (and -react.png). The ball contrast goes into <out>/ball.json.
import fs from 'node:fs';
import path from 'node:path';
import { launch, openPage, sleep } from '../../../tools/smoke.mjs';
import { serve } from '../../../tools/mechanics/cdp.mjs';

const argv = process.argv.slice(2), opt = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; }, flag = n => argv.includes('--' + n);
const ROOT = path.resolve(opt('root', '.')), OUT = path.resolve(opt('out', 'art/polish/shots')), GAME = opt('game', null), DEV = opt('device', null), ONE = opt('venue', null);
const PROFILES = {
  desktop: { width: 1280, height: 800, dpr: 1, mobile: false, cpu: 1 },
  phone: { width: 375, height: 812, dpr: 2, mobile: true, cpu: 1, ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36' }
};
const SMASH = ['grass', 'hard', 'clay', 'nyc', 'carpet', 'montecarlo', 'tokyo'], SIXES = ['kolkata', 'nw8', 'mcg', 'village', 'bridgetown', 'wellington', 'capetown', 'dharamsala', 'nets'];
const SIXES_ID = { kolkata: 'subcontinent', nw8: 'english', mcg: 'aussie' };   // config.js venue ids (app3d.js GROUND_OF maps them to the grounds)
fs.mkdirSync(OUT, { recursive: true });
const ballLog = fs.existsSync(path.join(OUT, 'ball.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, 'ball.json'), 'utf8')) : {};

// the ball on screen: its centre and radius in CSS pixels, projected by the game's own camera
const SMASH_BALL = `(() => { const R = window.SmashR3, G = window.__smash, B = G && G.S && G.S.ball, c = R && R.cam && R.cam(); if (!B || !c) return null; const v = { x: B.x, y: B.z, z: -B.y };
  const e = c.matrixWorldInverse.elements, p = c.projectionMatrix.elements; const x = e[0]*v.x+e[4]*v.y+e[8]*v.z+e[12], y = e[1]*v.x+e[5]*v.y+e[9]*v.z+e[13], z = e[2]*v.x+e[6]*v.y+e[10]*v.z+e[14];
  const cx = p[0]*x+p[8]*z, cy = p[5]*y+p[9]*z, w = -z; return { x: (cx / w * 0.5 + 0.5) * innerWidth, y: (0.5 - cy / w * 0.5) * innerHeight, d: -z, t: Math.tan(c.fov * Math.PI / 360) }; })()`;

// a frozen frame: the games' requestAnimationFrame callbacks are held while window.__freeze is set, so the last frame stays on screen
// and the ball stays where it was projected
const FREEZE = `(() => { const raf0 = window.requestAnimationFrame.bind(window); let held = [];
  window.requestAnimationFrame = cb => { if (window.__freeze) { held.push(cb); return 0; } return raf0(cb); };
  window.__thaw = () => { window.__freeze = false; const h = held; held = []; h.forEach(cb => raf0(cb)); }; })();`;
const freeze = async P => { await P.ev('window.__freeze = true'); await sleep(150); }, thaw = P => P.ev('window.__thaw()');
const SIXES_BALL = `(() => { const b = window.__ballMesh, c = window.__cam3; if (!b || !c || !b.visible) return null; b.updateMatrixWorld(); const m = b.matrixWorld.elements, v = { x: m[12], y: m[13], z: m[14] };
  const e = c.matrixWorldInverse.elements, p = c.projectionMatrix.elements; const x = e[0]*v.x+e[4]*v.y+e[8]*v.z+e[12], y = e[1]*v.x+e[5]*v.y+e[9]*v.z+e[13], z = e[2]*v.x+e[6]*v.y+e[10]*v.z+e[14];
  const cx = p[0]*x+p[8]*z, cy = p[5]*y+p[9]*z, w = -z; const r = { x: (cx / w * 0.5 + 0.5) * innerWidth, y: (0.5 - cy / w * 0.5) * innerHeight, d: -z, t: Math.tan(c.fov * Math.PI / 360), R: 0.036 };
  return r.x > 0 && r.y > 0 && r.x < innerWidth && r.y < innerHeight && r.d > 1 ? r : null; })()`;
async function smash(P, base, dev) {
  await P.goto(base + '/smash/');
  await P.until('window.__smash && window.SmashR3 && (window.SmashR3.ready || window.SmashR3.failed)', 90000, 'Smash 3D ready');
  for (const sf of SMASH) { if (ONE && ONE !== sf) continue;
    await P.ev(`(() => { const G = window.__smash; G.demo = true; G.api.startMatch({ mode: 'match', opp: G.sel.opp, surface: ${JSON.stringify(sf)}, format: G.sel.format }); })()`);
    await sleep(3000);
    // a rally in progress, the ball over the far half and rising: the moment the eye looks for the ball against the stands and sky
    await P.until(`(() => { const S = window.__smash.S, B = S && S.ball; return S && S.phase === 'play' && B && B.z > 0.9 && B.y > 2 && B.y < 10; })()`, 40000, 'a ball in play at ' + sf).catch(() => null);
    await freeze(P); const name = `smash-${sf}-${dev}`; await shot(P, name, await P.ev(SMASH_BALL)); await thaw(P);
    if (flag('strip') && dev === 'desktop') {   // the reaction over time on one stand: strip-<venue>-<t>.png (the swell and the settle)
      const ok = await P.ev(`(() => { const v = window.SmashR3.venue && window.SmashR3.venue(); if (!v) return false; v.cheer(1.25, { kind: 'game', at: [-8, 6] }); return true; })()`);
      if (ok) { const t0 = Date.now(); for (const t of [0, 0.4, 0.9, 1.6, 2.6, 4.2]) { while (Date.now() - t0 < t * 1000) await sleep(10);
        const { data } = await P.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 70, width: 420, height: 250, scale: 1 } }); fs.writeFileSync(path.join(OUT, `strip-${sf}-${t}.png`), Buffer.from(data, 'base64')); }
        await sleep(5000); } }
    if (flag('react')) { const ok = await P.ev(`(() => { const v = window.SmashR3.venue && window.SmashR3.venue(); if (!v) return false; v.cheer(1.25, { kind: 'game' }); return true; })()`);
      if (ok) { await sleep(1200); await freeze(P); await shot(P, name + '-react', null); await thaw(P); } }
  }
}
async function sixes(P, base, dev) {
  for (const v of SIXES) { if (ONE && ONE !== v) continue;
    await P.goto(base + '/sixes/prototype/?demo&venue=' + (SIXES_ID[v] || v));   // the demo innings at that ground (main.js reads ?venue, the config id)
    await P.until('window.__G && window.__G.S && window.SCOUT_3D_READY && window.__sceneReady && window.__sceneReady()', 120000, 'Sixes ready at ' + v); await sleep(3000);
    // a delivery on its way, the ball between the bowler and the batter: the moment the batter must pick it up against the screen
    await P.until(`(() => { const b = ${SIXES_BALL}; return !!b && b.d > 4 && b.d < 30; })()`, 30000, 'a ball in flight at ' + v).catch(() => null);
    await freeze(P); const name = `sixes-${v}-${dev}`; await shot(P, name, await P.ev(SIXES_BALL)); await thaw(P);
    if (flag('react') && v !== 'nets') { const ok = await P.ev('!!(window.__venue3 && window.__venue3.cheer && (window.__venue3.cheer(1.25, { kind: "six" }), true))');
      if (ok) { await sleep(1300); await freeze(P); await shot(P, name + '-react', null); await thaw(P); } }
  }
}
// --cast: each Smash opponent, whole body, the same camera, on the hard court (their build, fur and item side by side): cast-<id>.png
async function castShots(P, base) {
  await P.goto(base + '/smash/'); await P.until('window.__smash && window.SmashR3 && window.SmashR3.ready', 90000, 'Smash 3D ready');
  await P.ev("import('./tools/cast_check.js')"); const ids = await P.ev("Object.keys(window.SMASH_CFG.opponents).filter(k => k !== 'machine')");
  for (const id of ids) { await P.ev(`window.cast.hold(${JSON.stringify(id)}, 'hard')`); await P.ev('window.cast.face(8.5, 1.3, 0, 1.0, 30)'); await sleep(900);
    const { data } = await P.send('Page.captureScreenshot', { format: 'png', clip: { x: 490, y: 90, width: 300, height: 620, scale: 1 } }); fs.writeFileSync(path.join(OUT, 'cast-' + id + '.png'), Buffer.from(data, 'base64')); }
}
// the screenshot; with --ball, the ball's contrast: mean luminance of a disc on the ball against a ring just outside its outline
async function shot(P, name, ball) {
  const { data } = await P.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data, 'base64'));
  if (!flag('ball') || !ball) return;
  const r = await P.ev(`(async () => { const img = new Image(); img.src = 'data:image/png;base64,${data}'; await img.decode(); const k = img.width / innerWidth;
    const cv = new OffscreenCanvas(img.width, img.height), g = cv.getContext('2d'); g.drawImage(img, 0, 0); const px = g.getImageData(0, 0, img.width, img.height).data;
    const L = (x, y) => { x = Math.round(x * k); y = Math.round(y * k); if (x < 0 || y < 0 || x >= img.width || y >= img.height) return null; const i = (y * img.width + x) * 4; const f = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(px[i]) + 0.7152 * f(px[i + 1]) + 0.0722 * f(px[i + 2]); };
    const b = ${JSON.stringify(ball)}, rr = Math.max(3, (b.R || 0.052) * 1.8 / b.t * innerHeight / 2 / b.d); const inn = [], out = [];
    for (let a = 0; a < 6.283; a += 0.2) { for (const f of [0, 0.4]) { const v = L(b.x + Math.cos(a) * rr * f, b.y + Math.sin(a) * rr * f); if (v != null) inn.push(v); } const o = L(b.x + Math.cos(a) * (rr + 6), b.y + Math.sin(a) * (rr + 6)); if (o != null) out.push(o); }
    const m = a => a.reduce((s, x) => s + x, 0) / a.length, Li = m(inn), Lo = m(out); return { px: b, ballL: +Li.toFixed(3), bgL: +Lo.toFixed(3), ratio: +((Math.max(Li, Lo) + 0.05) / (Math.min(Li, Lo) + 0.05)).toFixed(2) }; })()`);
  ballLog[name] = r; fs.writeFileSync(path.join(OUT, 'ball.json'), JSON.stringify(ballLog, null, 1));
}

const srv = await serve(ROOT);
const B = await launch();
if (flag('cast')) { try { const P = await openPage(B.cdp, PROFILES.desktop); await castShots(P, srv.url); console.log('cast: done' + (P.errors.length ? '; errors: ' + P.errors.filter(e => !/api|404|405/i.test(e)).slice(0, 3).join(' || ') : '')); }
  catch (e) { console.log('FAIL cast: ' + e.message); } finally { B.kill(); srv.close(); } process.exit(0); }
try {
  for (const dev of ['phone', 'desktop']) { if (DEV && DEV !== dev) continue;
    for (const g of ['smash', 'sixes']) { if (GAME && GAME !== g) continue;
      const P = await openPage(B.cdp, PROFILES[dev]); await P.send('Page.addScriptToEvaluateOnNewDocument', { source: FREEZE });
      try { await (g === 'smash' ? smash : sixes)(P, srv.url, dev); } catch (e) { console.log(`FAIL ${g} ${dev}: ${e.message}`); }
      const errs = P.errors.filter(e => !/api|Failed to load resource|405|404/i.test(e));
      console.log(`${g} ${dev}: done${errs.length ? '; errors: ' + errs.slice(0, 4).join(' || ') : ''}`);
      await P.close();
    }
  }
} finally { B.kill(); srv.close(); }
