const puppeteer = require('/tmp/pp/node_modules/puppeteer-core');
const URL = process.env.URL || 'http://localhost:8766/index.html';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: [...require('../../tools/chrome.cjs').MUTE, '--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--window-size=390,844'] });
  const errs = []; let fails = 0;
  async function fresh() { const p = await b.newPage(); await p.setViewport({ width: 390, height: 844 }); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await p.goto(URL, { waitUntil: 'load' }); await p.waitForFunction(() => window.__scoutMenu && window.__tutorial && window.__G && window.__G.S, { timeout: 60000 }); await sleep(500); return p; }
  const snap = p => p.evaluate(() => { const G = window.__G, M = window.__scoutMenu, T = window.__tutorial, C = window.__getC();
    return { screen: M.state.screen, mode: M.state.mode, venue: G.venue, paused: G.paused, phase: G.S && G.S.phase, tut: T.active(), nets: !!C.nets, netsPick: !!C.netsPick, ball: G.ball, t: G.S && G.S.tick }; });
  // play a ball: wait until the sim leaves 'wait' and reaches done, using the real game clock
  async function playsBall(p, label) { const s0 = await snap(p); await p.evaluate(() => window.__newBall && window.__newBall()); await sleep(9000); const s1 = await snap(p);
    const ok = !s1.paused && !s1.tut && s1.screen === 'play' && (s1.phase !== s0.phase || s1.t !== s0.t || s1.ball !== s0.ball);
    console.log((ok ? 'PASS ' : 'FAIL ') + label, JSON.stringify(s1)); if (!ok) fails++; }
  const enterTut = async (p, stage) => { await p.evaluate(() => { const M = window.__scoutMenu; M.go('title'); }); await sleep(200);
    await p.evaluate(() => document.querySelector('[data-act="tutorial"]').click()); await sleep(800);
    await p.evaluate(s => { const T = window.__tutorial; T._learn(0); if (s) T._stage(s); }, stage); await sleep(4000); };
  const newInnings = async (p, venue) => { await p.evaluate(v => { const M = window.__scoutMenu; M.go('title'); M.state.mode = v === 'nets' ? 'nets' : 'daily'; M.state.venue = v; M.startGame(); }, venue); await sleep(1500); };
  const exits = {
    'tutorial Back-to-Nets button': async p => { await p.evaluate(() => { window.__tutorial._stage && window.__tutorial.close(); }); },
    'pause menu -> quit': async p => { await p.evaluate(() => document.getElementById('ss-pause-fab').click()); await sleep(300); await p.evaluate(() => document.querySelector('[data-act="quit"]').click()); },
    'pause menu -> resume -> quit': async p => { await p.evaluate(() => document.getElementById('ss-pause-fab').click()); await sleep(300); await p.evaluate(() => document.querySelector('[data-act="resume"]').click()); await sleep(300);
      await p.evaluate(() => document.getElementById('ss-pause-fab').click()); await sleep(300); await p.evaluate(() => document.querySelector('[data-act="quit"]').click()); },
    'paused auto-bowl then quit': async p => { await p.evaluate(() => { const b = document.querySelector('#ss-tut [data-act="pause"]'); b && b.click(); }); await sleep(300); await p.evaluate(() => document.getElementById('ss-pause-fab').click()); await sleep(300); await p.evaluate(() => document.querySelector('[data-act="quit"]').click()); },
    'browser back (Escape key)': async p => { await p.keyboard.press('Escape'); await sleep(300); await p.evaluate(() => { const q = document.querySelector('[data-act="quit"]'); if (q) q.click(); else window.__scoutMenu.go('title'); }); },
  };
  for (const [name, fn] of Object.entries(exits)) for (const stage of ['practise', 'master']) for (const v of ['nets', 'aussie']) {
    const p = await fresh(); await enterTut(p, stage); await fn(p); await sleep(2500); await newInnings(p, v); await playsBall(p, `${name} [${stage}] -> new innings @${v}`); await p.close(); }
  // finished a stage (practise done) then lessons menu -> close
  { const p = await fresh(); await enterTut(p, 'practise'); await p.evaluate(() => { const T = window.__tutorial; for (let i = 0; i < 6; i++) T.afterBall(window.__G.S); }); await sleep(300); await p.evaluate(() => window.__tutorial.close()); await sleep(2500);
    await newInnings(p, 'english'); await playsBall(p, 'finished practise stage -> close -> new innings @english'); await p.close(); }
  console.log(errs.length ? 'page errors: ' + [...new Set(errs)].slice(0, 5).join(' | ') : 'no page errors');
  console.log(fails ? `TUTORIAL EXIT FAIL (${fails})` : 'TUTORIAL EXIT ALL PASS'); await b.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
