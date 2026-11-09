// Regression (share build): leaving the Nets tutorial any way must fully reset the game so a new innings plays.
// Usage: URL=http://localhost:PORT/index.html node tut_exit.qa.cjs   (needs puppeteer-core in /tmp/pp + google-chrome)
const puppeteer = require((process.env.NODE_PATH || '/tmp/pp/node_modules') + '/puppeteer-core');
const URL = process.env.URL; const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: [...require('../../tools/chrome.cjs').MUTE, '--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  let fails = 0; const errs = [];
  const snap = p => p.evaluate(() => { const G = window.__G, M = window.__scoutMenu, T = window.__tutorial, C = window.__getC();
    return { screen: M.state.screen, venue: G.venue, paused: G.paused, phase: G.S.phase, tick: G.S.tick, tut: T.active(), tutCard: !!document.querySelector('#ss-tut .card'), netsPick: !!(C.netsPick && C.netsPick.bowler === 'machine' && !C.nets), ball: G.ball, fresh: !G.S.__old }; });
  const exits = {
    'pause menu quit (mid-stage)': p => p.evaluate(() => { document.getElementById('ss-pause-fab').click(); document.querySelector('[data-core="pause"] [data-quit]').click(); }),
    'pause auto-bowl, pause menu quit': p => p.evaluate(() => { const x = document.querySelector('#ss-tut [data-act="pause"]'); x && x.click(); document.getElementById('ss-pause-fab').click(); document.querySelector('[data-core="pause"] [data-quit]').click(); }),
    'pause -> Leave (button text)': p => p.evaluate(() => { document.getElementById('ss-pause-fab').click(); [...document.querySelectorAll('button')].find(b => /^leave$/i.test(b.textContent)).click(); }),
    'pause -> settings -> back -> Leave': p => p.evaluate(() => { document.getElementById('ss-pause-fab').click(); document.querySelector('[data-core="pause"] [data-set]').click(); document.querySelector('[data-act="back-from-settings"]').click(); [...document.querySelectorAll('button')].find(b => /^leave$/i.test(b.textContent)).click(); }),
    'menu title route (Back to the pavilion / title)': p => p.evaluate(() => window.__scoutMenu.go('title')),
    'tutorial Back to Nets': p => p.evaluate(() => { window.__tutorial._stage && window.__tutorial.menu ? 0 : 0; window.__tutorial.close(); }),
    'finished stage then quit': p => p.evaluate(() => { const T = window.__tutorial; for (let i = 0; i < 6; i++) T.afterBall(window.__G.S); document.getElementById('ss-pause-fab').click(); document.querySelector('[data-core="pause"] [data-quit]').click(); }),
  };
  for (const [name, exit] of Object.entries(exits)) for (const v of ['nets', 'aussie']) {
    const p = await b.newPage(); await p.setViewport({ width: 390, height: 844 }); p.on('pageerror', e => errs.push(e.message));
    await p.goto(URL, { waitUntil: 'load' }); await p.waitForFunction(() => window.__scoutMenu && window.__tutorial && window.__G && window.__G.S, { timeout: 90000 });
    await p.evaluate(() => { window.__scoutMenu.go('practice'); document.querySelector('[data-act="tutorial"]').click(); }); await sleep(600);
    await p.evaluate(() => { window.__tutorial._learn(0); window.__tutorial._stage('practise'); }); await sleep(2500);
    await exit(p); await sleep(2600); // > the 1.5 s auto-bowl timer
    const mid = await snap(p);
    await p.evaluate(() => { window.__G.S.__old = 1; });
    await p.evaluate(v => { const M = window.__scoutMenu; M.state.mode = v === 'nets' ? 'nets' : 'daily'; M.state.venue = v; M.startGame(); }, v); await sleep(1200);
    const s0 = await snap(p); await sleep(7000); const s1 = await snap(p);
    const ok = !mid.tut && !mid.tutCard && mid.screen === (/quit|leave|title/i.test(name) ? 'title' : 'play') && !s1.tut && !s1.paused && s1.screen === 'play' && s1.fresh && s1.tick > 0 && s1.venue === v;
    console.log((ok ? 'PASS ' : 'FAIL ') + `${name} -> new innings @${v}`, ok ? '' : JSON.stringify({ mid, s1 })); if (!ok) fails++; await p.close(); }
  await b.close(); if (errs.length) { console.log('page errors:', [...new Set(errs)].join(' | ')); fails++; }
  console.log(fails ? `FAIL tutorial exit regression (${fails})` : 'PASS tutorial exit regression: every exit resets, new innings plays'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
