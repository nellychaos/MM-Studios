// Frames of the ghost of a chosen golfer and the matchplay against it (api/_lib/ghost.js, golf-v3/ui/ghost.js, golf-v3/match.js):
//   node --experimental-websocket tools/swing/ghost-frames.mjs <out folder> [--phone-only|--desktop-only]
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
// the ghost and the golfer: the seeds give a ghost the golfer beats on holes 1 and 2 ("2 up with 1 to play", then "Beat Alba_Tross 2 and 1")
const FIELD = [['Fore_Score', 'expert', 3], ['Alba_Tross', 'median', 2], ['Bogey_Man', 'novice', 2], ['Chip_Shot', 'median', 6]], ME = ['good', 1];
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
  release = await heavyLock('swing ghost frames');
  const L = await launch(); close = L.close; const page = L.page;
  const until = async (js, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await page.eval(js)) return true; await sleep(150); } const dbg = await page.eval(`JSON.stringify({mode:V3.mode,R:!!V3.R,md:V3.R&&V3.R.mode,noApi:!!(V3.conn&&V3.conn.noApi),toast:[...document.querySelectorAll('.mms-toast,[class*=toast]')].map(x=>x.textContent).join('|'),errs:window.__errs})`).catch(e => String(e)); throw new Error('timed out: ' + js + ' ' + dbg + ' ' + page.errors.join(' | ')); };
  const calls = async () => { await sleep(300); return page.eval(`(async()=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return window.__g3R.info.render.calls})()`); };
  const report = [];
  for (const [dev, w, h] of [['phone', 390, 844], ['desktop', 1440, 900]]) {
    if (process.argv.includes('--phone-only') && dev !== 'phone') continue; if (process.argv.includes('--desktop-only') && dev !== 'desktop') continue;
    await page.size(w, h); if (dev === 'phone') await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    const url = `${base}/golf-v3/?fast&nosw${dev === 'phone' ? '&q=phone' : ''}`;
    await page.goto(base + '/golf-v3/?nosw'); await page.eval(`localStorage.clear();localStorage.setItem('g3.guided','1');localStorage.setItem('ss.tut','1');for(const k of ['g3.h.swing','g3.h.flick','g3.h.putt'])localStorage.setItem(k,'1')`);
    await page.goto(url); await until(`!document.getElementById('mms-load') && document.body.dataset.ready==='1'`, 60000);
    // this browser's golfer: a friend of Alba_Tross and Bogey_Man (both ways, as app.js addFriend)
    await until(`!!(V3.conn.identity.player()&&V3.conn.identity.player().id)`, 15000).catch(async () => { await page.eval('V3.conn.identity.ensure()'); });
    const pid = await page.eval('V3.conn.identity.player().id');
    for (const f of ['Alba_Tross', 'Bogey_Man']) await db.query('insert into friends (player_id, friend_id) values ($1, $2), ($2, $1) on conflict do nothing', [pid, ids[f]]);
    await page.eval(`document.querySelector('#fam [data-play], #fam .mms-cta').click()`); await until(`V3.mode==='overview'`);
    await sleep(2600); // the flyby settles on the tee
    await page.shot(path.join(OUT, `1-first-tee-button-${dev}.png`));
    await page.eval(`document.getElementById('ssGhost').click()`); await until(`!!document.querySelector('.mms-sheet [data-ghn]')`);
    await sleep(400); await page.shot(path.join(OUT, `2-ghost-picker-${dev}.png`));
    // pick Alba_Tross (a friend; Fore_Score leads)
    const picked = await page.eval(`(()=>{const b=[...document.querySelectorAll('.mms-sheet .mms-opt')].find(x=>/Alba_Tross/.test(x.textContent));if(!b)return false;b.click();return true})()`);
    if (!picked) throw new Error('no Alba_Tross row in the picker');
    await until(`!!(V3.ghost&&V3.ghost.name==='Alba_Tross')`); await sleep(1200);
    const c0 = dev === 'phone' ? await calls() : null;
    await page.eval(`V3.api.address()`); await until(`V3.mode==='aim'&&!V3.busy`); await sleep(600);
    const cAim = dev === 'phone' ? await calls() : null;
    // the round: the planned golfer's strokes, as logged
    let i = 0;
    for (let k = 0; k < 3; k++) {
      while (me.inputs[i] && me.inputs[i].hole === k + 1) { const e = me.inputs[i++], I = { ...e }; delete I.tick; delete I.hole; delete I.type;
        await page.eval(`V3.api.stroke(${JSON.stringify(I)})`, 120000);
        if (k === 0 && i === 1) { // after the tee shot on hole 1: the ghost's flights, drawn in
          await sleep(2400); const cG = dev === 'phone' ? await calls() : null; await page.shot(path.join(OUT, `3-ghost-flight-after-tee-shot-${dev}.png`));
          report.push(`${dev}: draw calls on hole 1: overview with the picker ${c0}, address before the tee shot ${cAim}, after the tee shot with the ghost ${cG}`);
          // the same view with no ghost, for the cost of the ghost alone
          const gh = on => `(()=>{V3.api.world().scene.traverse(o=>{if((o.isLineSegments||o.isMesh)&&o.material&&o.material.color&&o.material.color.getHexString()==='8fc3ff'&&o.renderOrder!==undefined&&(o.isLineSegments||o.geometry.type==='SphereGeometry'))o.visible=${on}})})()`;
          if (dev === 'phone') { await page.eval(gh(false)); const cN = await calls(); await page.eval(gh(true)); report.push(`phone: the same view with the ghost line and ball hidden: ${cN}`); }
          // a view from above the hole, to see the whole ghost line next to the golfer's ball
          const hv = await page.eval(`(()=>{const h=V3.api.H();return [h.tee,h.cup,h.length]})()`);
          const [t0, c1, len] = hv, mx = (t0[0] + c1[0]) / 2, my = (t0[1] + c1[1]) / 2, dx = c1[0] - t0[0], dy = c1[1] - t0[1], dl = Math.hypot(dx, dy) || 1;
          await page.eval(`V3.api.free(${mx - dx / dl * len * .55 + dy / dl * len * .25},${my - dy / dl * len * .55 - dx / dl * len * .25},${len * .5 + 30},${mx + dx / dl * len * .15},${my + dy / dl * len * .15},0)`); await sleep(900);
          await page.shot(path.join(OUT, `4-ghost-flight-from-above-${dev}.png`)); await page.eval(`V3.api.address()`); await sleep(300);
        }
      }
      await until(`V3.mode==='card'&&document.getElementById('card').classList.contains('on')`, 30000); await sleep(1500); // the field arrives
      if (k < 2) await page.shot(path.join(OUT, `5-match-after-hole-${k + 1}-${dev}.png`));
      if (k === 0) { // the card scrolled to the match and the field
        await page.eval(`(()=>{const c=document.getElementById('card');c.scrollTop=c.scrollHeight})()`); await sleep(300); await page.shot(path.join(OUT, `5-match-after-hole-1-scrolled-${dev}.png`));
        // the picker from the card between holes: "Just above you" at this point
        await page.eval(`document.getElementById('nxGhost').click()`); await until(`!!document.querySelector('.mms-sheet [data-ghn]')`); await sleep(400);
        await page.shot(path.join(OUT, `6-picker-from-card-${dev}.png`)); report.push(`${dev}: picker from the card: ` + await page.eval(`[...document.querySelectorAll('.mms-sheet .mms-opt')].map(x=>x.textContent.replace(/\\s+/g,' ').trim()).join(' | ')`));
        await page.eval(`document.querySelector('.mms-sheet [data-x]').click()`); await sleep(300);
      }
      report.push(`${dev}: after hole ${k + 1}: ` + await page.eval(`(document.getElementById('ssMatch')||{}).textContent||''`));
      await page.eval(`document.getElementById('nx').click()`);
      if (k < 2) { await until(`V3.hi===${k + 1}&&(V3.mode==='overview'||V3.mode==='aim')`, 30000); await page.eval(`V3.api.address()`); await until(`V3.mode==='aim'||V3.mode==='putt'`); }
    }
    await until(`!document.getElementById('ssres').hidden`, 30000); await sleep(2500);
    await page.shot(path.join(OUT, `7-end-screen-${dev}.png`));
    await page.eval(`(()=>{const c=document.getElementById('ssres');c.scrollTop=c.scrollHeight;const s=c.querySelector('.mms-res');if(s)s.scrollTop=s.scrollHeight})()`); await sleep(300);
    await page.shot(path.join(OUT, `7-end-screen-scrolled-${dev}.png`));
    report.push(`${dev}: end: ` + await page.eval(`(document.querySelector('#ssres .sc-mt')||{}).textContent||'(no match block)'`));
    // the Share button's text (navigator.share stubbed to keep it): the match line under the result
    await page.eval(`(()=>{window.__shared=null;navigator.canShare=()=>false;navigator.share=async d=>{window.__shared=d.text};const b=document.querySelector('#ssres [data-share]');if(b)b.click()})()`); await sleep(1500);
    report.push(`${dev}: share text: ` + JSON.stringify(await page.eval('window.__shared')));
    report.push(`${dev}: the golfer's ranked go on the server: ` + JSON.stringify(await db.one(`select status, summary, checks->'problems' as problems from attempts where player_id = $1 and game = 'swing' and day = $2`, [pid, T])));
    if (page.errors.length) report.push(`${dev}: page errors: ${page.errors.join(' | ')}`);
    page.errors.length = 0;
  }
  fs.writeFileSync(path.join(OUT, 'report.txt'), report.join('\n') + '\n'); console.log(report.join('\n'));
} finally {
  close(); release(); if (srv) { srv.closeAllConnections && srv.closeAllConnections(); srv.close(); } try { await db.end(); } catch (e) { /* closed */ } await TDB.drop();
}
process.exit(0); // the in-process server's kept-alive sockets would hold the run open
