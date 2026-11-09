const puppeteer = require('/tmp/pp/node_modules/puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const O = '/workspace/scout-smash/prototype/shots/share/'; const URL = process.env.URL || 'http://localhost:8766/index.html';
(async () => { const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: [...require('../../tools/chrome.cjs').MUTE, '--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [n, w, h] of [['390x844', 390, 844], ['375x667', 375, 667], ['844x390', 844, 390]]) {
    const p = await b.newPage(); await p.setViewport({ width: w, height: h, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await p.goto(URL + '?touch', { waitUntil: 'load' }); await p.waitForFunction(() => window.__scoutMenu && window.__G && window.__G.S, { timeout: 90000 });
    await p.evaluate(() => { const M = window.__scoutMenu; M.state.mode = 'nets'; M.state.venue = 'nets'; M.startGame(); }); await sleep(9000); // ball bowled & left
    const r = await p.evaluate(() => { const box = s => { const e = document.querySelector(s); if (!e || getComputedStyle(e).display === 'none') return null; const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; };
      return { tally: box('#ss-nets .tally'), ctl: box('#ss-nets .ctl'), ghost: box('#ss-nets .ghost'), H: innerHeight }; });
    console.log(n, JSON.stringify(r)); await p.screenshot({ path: O + 'nets_' + n + '.png' });
    await p.evaluate(() => document.querySelector('#ss-nets .ctl [data-act="open"]').click()); await sleep(400); await p.screenshot({ path: O + 'nets_' + n + '_open.png' }); await p.close(); }
  await b.close(); })();
