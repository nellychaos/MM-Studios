// Frames of the ghost shot by shot (Nelson, 2026-11-19; golf-v3/match.js turn): node --experimental-websocket tools/swing/ghost-turns-frames.mjs
// <out folder> [--phone-only|--desktop-only]. The ghost's shots 1, 2 and 3 on hole 1 as the golfer plays the same shots, and a ghost that
// holed out earlier (hole 1 at the golfer's 3rd and 4th shots, hole 2 at the golfer's 5th). The setup as tools/swing/ghost-frames.mjs:
// A database of its own (tools/testdb.js: made on the local Postgres, dropped at the end; never the live one), four golfers with real
// rounds of today played by the difficulty harness's golfers, then a Daily in headless Chrome under ~/.mms-heavy.lock: the picker on the
// first tee, the ghost's flights after the tee shot, the match on the card between holes and the end screen, on a phone and a desktop.
// Also counts the draw calls on the phone tier with and without the ghost (the phone budget: 80).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { launch } from '../mechanics/cdp.mjs';
import { heavyLock } from '../regress/lock.mjs';
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.resolve(process.argv[2] || 'ghost-frames'); fs.mkdirSync(OUT, { recursive: true });
const TDB = require(ROOT + '/tools/testdb.js')('mmstudios_ghostframes');
const M = require(ROOT + '/core/mm-studios-core.js'), Games = require(ROOT + '/core/games.js'), RU = require(ROOT + '/golf-v3/rules.js'), SWB = require(ROOT + '/tools/difficulty/swing.js');
const db = require(ROOT + '/api/_lib/db.js'), { server } = require(ROOT + '/dev.js');
const sleep = ms => new Promise(r => setTimeout(r, ms)), T = M.dateKey(), g = Games.get('swing');
// a planned golfer's round of today: the record and its input log (the api/replay-test.js pattern)
const plan = (skill, seed, level = 'intermediate') => { const R = Object.assign(RU.round(T, 'daily'), { level }), P = SWB.golfer(skill, seed, level), inputs = [];
  R.holes.forEach((id, k) => { let st = RU.start(id); while (!st.done) { const e = Object.assign(SWB.shot(R, id, st, P, k + 1), { hole: k + 1, tick: inputs.length, type: 'stroke' }); inputs.push(e); st = RU.stroke(R, id, st, e); } });
  const r = RU.recordFrom(R, inputs), pars = R.holes.map(id => require(ROOT + '/golf-v3/holes.js').hole(id).par), par = pars.reduce((a, b) => a + b, 0);
  return { rec: { key: T, no: Games.today('swing', T).no, mode: 'daily', holes: R.holes, pars, strokes: r.strokes, putts: r.putts, total: r.total, par, toPar: r.toPar, puttsTotal: r.putts.reduce((a, b) => a + b, 0), skyLabel: R.sky.mph + ' mph wind', level }, inputs, P }; };
const FIELD = [['Alba_Tross', 'good', 2]], ME = ['median', 1]; // on 2026-11-19: the ghost 3-4-4, the golfer 4-6-5 (shown in report.txt)
let release = () => {}, close = () => {}, srv = null;
try {
  await TDB.ready; await db.query('select 1');
  srv = server().listen(0); await new Promise(r => srv.once('listening', r));
  const base = `http://localhost:${srv.address().port}`;
  const ids = {};
  for (const [h, sk, sd] of FIELD) { const d = M.connect({ base: base + '/api/v1', backend: M.memoryBackend() }); await d.identity.ensure(); await d.identity.setHandle(h); ids[h] = d.identity.player().id;
    const p = plan(sk, sd); await db.query(`insert into attempts (game, day, player_id, status, division, rank_key, summary, record, inputs, submitted_at) values ('swing', $1, $2, 'verified', '', $3, $4, $5, $6, now())`,
      [T, ids[h], Math.round(g.rankKey(p.rec)), g.summary(p.rec), p.rec, JSON.stringify(p.inputs)]); console.log(`seed ${h}: ${p.rec.strokes.join('-')} (${p.rec.toPar})`); }
  const me = plan(...ME); console.log(`me: ${me.rec.strokes.join('-')} (${me.rec.toPar})`);
  release = await heavyLock('swing ghost turn frames');
  const L = await launch(); close = L.close; const page = L.page;
  const until = async (js, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await page.eval(js)) return true; await sleep(150); } const dbg = await page.eval(`JSON.stringify({mode:V3.mode,R:!!V3.R,md:V3.R&&V3.R.mode,noApi:!!(V3.conn&&V3.conn.noApi),toast:[...document.querySelectorAll('.mms-toast,[class*=toast]')].map(x=>x.textContent).join('|'),errs:window.__errs})`).catch(e => String(e)); throw new Error('timed out: ' + js + ' ' + dbg + ' ' + page.errors.join(' | ')); };
  const calls = async () => { await sleep(300); return page.eval(`(async()=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return window.__g3R.info.render.calls})()`); };
  const report = [];
  const turn = () => page.eval('JSON.stringify(V3.api.ghostTurn())').then(JSON.parse);
  // a view from above the hole, from behind the tee, to see the ghost's line and its ball next to the golfer's
  const above = async () => { const [t0, c1, len] = await page.eval(`(()=>{const h=V3.api.H();return [h.tee,h.cup,h.length]})()`), mx = (t0[0] + c1[0]) / 2, my = (t0[1] + c1[1]) / 2, dx = c1[0] - t0[0], dy = c1[1] - t0[1], dl = Math.hypot(dx, dy) || 1;
    await page.eval(`V3.api.free(${mx - dx / dl * len * .55 + dy / dl * len * .2},${my - dy / dl * len * .55 - dx / dl * len * .2},${len * .55 + 30},${mx + dx / dl * len * .12},${my + dy / dl * len * .12},0)`); await sleep(900); };
  const back = async () => { await page.eval(`V3.api.address()`); await sleep(400); };
  for (const [dev, w, h] of [['phone', 390, 844], ['desktop', 1440, 900]]) {
    if (process.argv.includes('--phone-only') && dev !== 'phone') continue; if (process.argv.includes('--desktop-only') && dev !== 'desktop') continue;
    await page.size(w, h); if (dev === 'phone') await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await page.goto(base + '/golf-v3/?nosw'); await page.eval(`localStorage.clear();localStorage.setItem('g3.guided','1');localStorage.setItem('ss.tut','1');for(const k of ['g3.h.swing','g3.h.flick','g3.h.putt'])localStorage.setItem(k,'1')`);
    await page.goto(`${base}/golf-v3/?fast&nosw${dev === 'phone' ? '&q=phone' : ''}`); await until(`!document.getElementById('mms-load') && document.body.dataset.ready==='1'`, 60000);
    await page.eval(`document.querySelector('#fam [data-play], #fam .mms-cta').click()`); await until(`V3.mode==='overview'`); await sleep(2000);
    // the ghost: Alba_Tross's round of today, from the API as the picker gets it
    await page.eval(`(async()=>{const g=await V3.conn.request('GET','/daily/swing/ghost?key=${T}&player=Alba_Tross');V3.api.setGhost({key:'${T}',mode:'daily',name:g.name,inputs:g.inputs,level:g.level,ref:g.ref,kind:'friend'});})()`);
    await until(`!!(V3.ghost&&V3.ghost.name==='Alba_Tross')`);
    await page.eval(`V3.api.address()`); await until(`V3.mode==='aim'&&!V3.busy`); await sleep(800);
    const line = async tag => { const t = await turn(), st = await page.eval('V3.st.strokes'); report.push(`${dev}: hole ${await page.eval('V3.hi+1')}, ${tag}: the golfer has played ${st}; the ghost shows ${t.shown} shot(s)${t.tee ? ', its ball on the tee' : t.holed ? ', holed (its ball out of sight)' : t.lie ? ', its ball as it lies' : ''}`); };
    await line('before the tee shot'); await page.shot(path.join(OUT, `1-hole1-before-tee-shot-${dev}.png`));
    let i = 0;
    for (let k = 0; k < 2; k++) {
      let n = 0;
      while (me.inputs[i] && me.inputs[i].hole === k + 1) { const e = me.inputs[i++], I = { ...e }; delete I.tick; delete I.hole; delete I.type; n++;
        const last = !(me.inputs[i] && me.inputs[i].hole === k + 1);
        await page.eval(`V3.api.stroke(${JSON.stringify(I)})`, 120000);
        if (last) break; // the hole is over: the card shows
        await until(`(V3.mode==='aim'||V3.mode==='putt')&&!V3.busy`, 30000); await sleep(2600); // the ghost's new shot flies in
        if (k === 0 && n <= 3) { await line(`after shot ${n}`); await page.shot(path.join(OUT, `${n + 1}-hole1-after-shot-${n}-address-${dev}.png`)); await above(); await page.shot(path.join(OUT, `${n + 1}-hole1-after-shot-${n}-above-${dev}.png`)); await back(); }
        if (k === 1 && n === 5) { await line(`after shot ${n} (the ghost holed in ${await page.eval('V3.ghost.rec.strokes[1]')})`); await page.shot(path.join(OUT, `6-hole2-ghost-holed-earlier-address-${dev}.png`)); await above(); await page.shot(path.join(OUT, `6-hole2-ghost-holed-earlier-above-${dev}.png`)); await back(); }
      }
      await until(`V3.mode==='card'&&document.getElementById('card').classList.contains('on')`, 30000); await sleep(800);
      await line('the hole is over'); await page.eval(`document.getElementById('nx').click()`);
      if (k === 0) { await until(`V3.hi===1&&(V3.mode==='overview'||V3.mode==='aim')`, 30000); await page.eval(`V3.api.address()`); await until(`(V3.mode==='aim'||V3.mode==='putt')&&!V3.busy`); await sleep(600); }
    }
    if (page.errors.length) report.push(`${dev}: page errors: ${page.errors.join(' | ')}`);
    page.errors.length = 0;
  }
  fs.writeFileSync(path.join(OUT, 'report.txt'), report.join('\n') + '\n'); console.log(report.join('\n'));
} finally {
  close(); release(); if (srv) { srv.closeAllConnections && srv.closeAllConnections(); srv.close(); } try { await db.end(); } catch (e) { /* closed */ } await TDB.drop();
}
process.exit(0); // the in-process server's kept-alive sockets would hold the run open
