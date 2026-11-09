// v24: touch play-screen screenshots in a match (run buttons after contact), 3 phone sizes
const puppeteer = require('/tmp/pp/node_modules/puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const O = '/workspace/scout-smash/prototype/shots/sweep/'; const URL = process.env.URL || 'http://localhost:18788/index.html';
(async () => { const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: [...require('../../tools/chrome.cjs').MUTE, '--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [n, w, h] of [['390x844', 390, 844], ['375x667', 375, 667], ['844x390', 844, 390]]) {
    const p = await b.newPage(); await p.setViewport({ width: w, height: h, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await p.goto(URL + '?touch&demo', { waitUntil: 'load' }); await p.waitForFunction(() => window.__scoutMenu && window.__G && window.__G.S && window.__sceneReady, { timeout: 90000 });
    await p.evaluate(() => { const M = window.__scoutMenu; M.state.mode = 'daily'; M.state.venue = 'aussie'; M.startGame(); }); await p.waitForFunction(() => window.__sceneReady(), { timeout: 60000 });
    const got = await p.waitForFunction(() => { const S = window.__G.S; return S.hit && S.phase === 'hit' && S.run; }, { timeout: 60000 }).then(() => true, () => false);
    if (got) await p.evaluate(() => { window.__getC().timeScale = 0; }); await sleep(300); await p.screenshot({ path: O + 'touch_run_' + n + '.png' }); console.log(n, got); await p.close(); }
  await b.close(); })();
