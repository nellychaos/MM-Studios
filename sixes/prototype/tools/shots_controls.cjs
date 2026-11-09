// v26 screenshots: rabbit-paw footwork indicator (touch pad + desktop), tutorial lessons (touch + desktop), title (no HUD), settings button.
// URL=http://localhost:PORT/index.html node tools/shots_controls.cjs
const puppeteer = require('puppeteer-core'), fs = require('fs'); const URL = process.env.URL, OUT = process.env.OUT || 'shots/controls'; fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function open(b, vp, touch) { const p = await b.newPage(); if (touch) await p.emulate({ viewport: { width: vp[0], height: vp[1], deviceScaleFactor: 2, isMobile: true, hasTouch: true }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' }); else await p.setViewport({ width: vp[0], height: vp[1] });
  p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(URL, { waitUntil: 'load' }); await p.waitForFunction(() => window.__scoutMenu && window.__G && window.__G.S && window.__sceneReady, { timeout: 120000 }); return p; }
const waitReady = p => p.waitForFunction(() => window.__sceneReady(), { timeout: 90000 });
const start = p => p.evaluate(() => { const M = window.__scoutMenu; M.state.mode = 'nets'; M.state.venue = 'nets'; M.startGame(); });
const newBall = p => p.evaluate(() => { const G = window.__G; if (window.__newBall) window.__newBall(); return G.S.phase; });
(async () => { const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: [...require('../../../tools/chrome.cjs').MUTE, '--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }); const log = [];
  for (const [kind, vp, touch] of [['touch', [390, 844], true], ['desk', [1280, 720], false]]) {
    const p = await open(b, vp, touch); await sleep(800);
    log.push(kind + ' title HUD shown: ' + await p.evaluate(() => window.__ssHudShown)); await p.screenshot({ path: `${OUT}/${kind}_title_nohud.png` });
    await p.evaluate(() => window.__scoutMenu.go('settings')); await sleep(400); await p.evaluate(() => { const e = document.querySelector('[data-act="copy-feedback"]'); e && e.scrollIntoView({ block: 'center' }); }); await sleep(200);
    log.push(kind + ' copy-feedback colour: ' + await p.evaluate(() => { const e = document.querySelector('[data-act="copy-feedback"]'), s = getComputedStyle(e); return s.color + ' on ' + getComputedStyle(e.closest('.ss-list')).backgroundColor + ' border ' + s.borderColor; })); await p.screenshot({ path: `${OUT}/${kind}_settings_feedback_btn.png` });
    // tutorial lessons
    await p.evaluate(() => window.__scoutMenu.go('title')); await sleep(300); await p.evaluate(() => document.querySelector('[data-act="tutorial"]').click()); await waitReady(p); await sleep(900);
    await p.screenshot({ path: `${OUT}/${kind}_tutorial_menu.png` });
    for (const [i, n] of [[3, 'straight'], [4, 'cover'], [7, 'cut'], [10, 'pull'], [13, 'glance'], [14, 'slog']]) { await p.evaluate(i => window.__tutorial._learn(i), i); await sleep(700);
      const t = await p.evaluate(() => (document.querySelector('#ss-tut') || {}).innerText || ''); log.push(`${kind} lesson ${n}: ` + (t.match(/Footwork:[^\n]*/) || [''])[0] + ' | ' + (t.match(/Shot:[^\n]*/) || [''])[0]); await p.screenshot({ path: `${OUT}/${kind}_lesson_${n}.png` }); }
    await p.evaluate(() => window.__tutorial.close()); await sleep(300);
    // paw indicator: a fresh ball, footwork during the run-up
    await p.evaluate(() => { window.__scoutMenu.go('title'); }); await sleep(200); await start(p); await waitReady(p); await sleep(600);
    log.push(kind + ' play HUD shown: ' + await p.evaluate(() => window.__ssHudShown));
    await p.screenshot({ path: `${OUT}/${kind}_paws_neutral.png` });
    const poses = touch ? [['back_open', -1, 1], ['front_closed', 1, -1], ['front_far_across', 2.2, -1], ['back_away_far', -2.2, 1]] : [['back_open', 's', 'a', 220], ['front_closed', 'w', 'd', 220], ['front_far_across', 'w', 'd', 900], ['back_away_far', 's', 'a', 900]];
    let cdp = touch ? await p.target().createCDPSession() : null; const tch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q[0], y: q[1], id: i })) });
    for (const ps of poses) { await p.waitForFunction(() => window.__G.S.phase === 'done' || (window.__G.S.tick < 30 && !window.__G.S.bat.swing), { timeout: 30000 }); await p.evaluate(() => window.__newBall()); await sleep(250);
      if (touch) { const P = await p.evaluate(() => ({ x: 74, y: innerHeight - 128, r: 52 })); const [nm, dx, dy] = ps, k = ps[1] === 0 || Math.abs(dx) < 2 ? 1 : 1;
        const tx = P.x + Math.max(-1, Math.min(1, dx)) * P.r * (Math.abs(dx) > 1 ? 1 : 0.62), ty = P.y + dy * P.r * 0.8; await tch('touchStart', [[P.x, P.y]]); for (let j = 1; j <= 8; j++) { await tch('touchMove', [[P.x + (tx - P.x) * j / 8, P.y + (ty - P.y) * j / 8]]); await sleep(25); } await sleep(700);
        log.push(`${kind} ${nm}: ` + JSON.stringify(await p.evaluate(() => { const h = window.__G.hip; return { x: +h.x.toFixed(2), z: +(h.z || 0).toFixed(2), o: +(h.o || 0).toFixed(2) }; }))); await p.screenshot({ path: `${OUT}/${kind}_paws_${nm}.png` }); await tch('touchEnd', []); await sleep(200); }
      else { const [nm, w, s, hold] = ps; await p.keyboard.down(w); await p.keyboard.down(s); await sleep(hold); await p.keyboard.up(s); await sleep(450);
        log.push(`${kind} ${nm}: ` + JSON.stringify(await p.evaluate(() => { const h = window.__G.hip; return { x: +h.x.toFixed(2), z: +(h.z || 0).toFixed(2), o: +(h.o || 0).toFixed(2) }; }))); await p.screenshot({ path: `${OUT}/${kind}_paws_${nm}.png` }); await p.keyboard.up(w); await sleep(200); } }
    log.push(kind + ' errors: ' + p.errs.length + ' ' + p.errs.slice(0, 3).join(' | ')); await p.close(); }
  await b.close(); console.log(log.join('\n')); fs.writeFileSync(`${OUT}/shots_log.txt`, log.join('\n') + '\n'); })().catch(e => { console.error(e); process.exit(1); });
