// Scout Golf v3 headless playtest with real touch: node --experimental-websocket golf-v3/playtest.mjs
import { serve, launch } from '../tools/mechanics/cdp.mjs';
const srv = await serve(decodeURIComponent(new URL('..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); c ? pass++ : fail++; };
const until = async (js, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await page.eval(js)) return true; await sleep(150); } return false; };
const tp = (type, p) => page.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1], id: 1 }] : [] });
const tap = async p => { await tp('touchStart', p); await sleep(40); await tp('touchEnd'); await sleep(150); };
const rect = id => page.eval(`(()=>{const r=document.getElementById('${id}').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
try {
  await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?fast&day=2026-10-26'); await page.eval(`localStorage.clear()`); await page.goto(srv.url + '/golf-v3/?fast&day=2026-10-26'); await until(`!document.getElementById('mms-load')`, 25000);
  ok(await until(`document.body.dataset.ready==='1'`), 'the game loads and renders');
  // family title (core UI.title): CTA is "Tee off" and starts the Daily directly; tabs live under #fam
  const cta = () => page.eval(`(()=>{const b=document.querySelector('#fam [data-play], #fam .mms-cta');if(!b||b.offsetParent===null)return null;const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,b.textContent.trim()]})()`);
  const tee = await cta(); ok(!!tee && /Tee off|Play/.test(tee[2]), 'the title screen shows Tee off'); await tap(tee); await sleep(400);
  ok(await until(`V3.mode==='overview'`, 5000), 'Tee off starts the Daily with the hole overview');
  await tap(await rect('skip')); ok(await until(`V3.mode==='aim'&&!V3.busy`, 5000), 'a tap on Skip goes to the address view');
  ok(await page.eval(`document.getElementById('tip').classList.contains('on')&&document.getElementById('tip').textContent.length<24`), 'the first hole shows a short one-time hint');
  const lie = await page.eval(`document.getElementById('lieName').textContent`); ok(lie === 'Tee box', 'the lie panel shows the lie: ' + lie);
  // look around with a finger in the band above the ball
  const lk = await rect('look'); await tp('touchStart', lk); for (let i = 1; i <= 8; i++) { await tp('touchMove', [lk[0] + i * 12, lk[1]]); await sleep(30); }
  ok(await page.eval(`Math.abs(V3.look[0])>5`), 'a drag in the look band turns the view'); await tp('touchEnd'); await sleep(300);
  // the club picker: change and come back
  const c0 = await page.eval('V3.club'); await tap(await rect('cPrev')); const c1 = await page.eval('V3.club'); ok(c0 !== c1 && !(await page.eval('V3.auto')), `the club picker overrides the suggestion (${c0} to ${c1})`); await tap(await rect('cNext')); { const r0 = await page.eval('innerWidth/visualViewport.width'), k0 = await page.eval('V3.club'), rp = await rect('cPrev'); for (let i = 0; i < 4; i++) { await tp('touchStart', rp); await sleep(20); await tp('touchEnd'); await sleep(60); } await sleep(300); const k1 = await page.eval('V3.club'), d = await page.eval(`window.SIM ? SIM.clubIndex(V3.club) : 0`) - await page.eval(`window.SIM ? SIM.clubIndex('${k0}') : 0`); ok((d === 4 || !(await page.eval('!!window.SIM'))) && k1 !== k0 && Math.abs(await page.eval('innerWidth/visualViewport.width') - r0) < .01, `rapid taps step the club each time without zoom (${k0} to ${k1}, ${d} steps)`); for (let i = 0; i < 4; i++) { await tap(await rect('cNext')); } }
  
  ok(await page.eval(`getComputedStyle(document.getElementById('swz')).display==='flex'`), 'the swing zone shows right of centre');
  // tap the course to place the landing spot
  const t0 = await page.eval('JSON.stringify(V3.tgt)'); await tap([195, 420]); const t1 = await page.eval('JSON.stringify(V3.tgt)');
  ok(t0 !== t1 && (await page.eval('V3.tgtSet')), 'a tap on the course moves the landing spot');
  // tap the strike pad (tap, not hold): under the ball
  const pr = await page.eval(`(()=>{const r=document.querySelector('#pad svg').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height*.85]})()`); await tap(pr);
  ok(await page.eval(`(()=>{const s=document.querySelector('#pad b').textContent;return /Lob/.test(s)})()`), 'a tap under the ball icon sets a lob strike');
  // a real two-part swing with the thumb: back (down the screen), then through the ball and on
  const b0 = [290, 560]; await tp('touchStart', b0); for (let i = 1; i <= 8; i++) { await tp('touchMove', [b0[0], b0[1] + i * 15]); await sleep(40); }
  for (let i = 1; i <= 10; i++) { await tp('touchMove', [b0[0] + Math.sin(i / 10 * Math.PI) * 6, b0[1] + 120 - i * 30]); await sleep(16); }
  ok(await page.eval(`!document.getElementById('tip').textContent.includes('carry')`), 'no shot preview with the new controls'); await tp('touchEnd');
  ok(await until(`V3.mode==='flight'||V3.mode==='landing'`, 4000), 'the swing plays a stroke');
  const e1 = await page.eval('JSON.stringify(V3.log[0])'); ok(/"c":"swing"/.test(e1) && /"path":-?\d+/.test(e1) && /"wob":\d+/.test(e1) && /"tx":-?\d+/.test(e1) && /"sy":[1-9]/.test(e1), 'the log has the quantized swing, the lob strike and the target ' + e1);
  ok(await page.eval(`(()=>{const t=V3.lastSwing;return !!(t&&t.label&&t.pts.length>10)})()`), 'the swing trace is drawn with its read: ' + (await page.eval('V3.lastSwing&&V3.lastSwing.label'))); await sleep(200);
  await tap([195, 400]); ok(await until(`V3.log.length===1&&!V3.busy`, 8000), 'a tap skips the flight');
  ok(await page.eval(`V3.st.strokes===1`), 'the stroke counts'); ok(await page.eval(`V3.lastRes.miss!=null`), 'the landing is scored against the target: ' + (await page.eval('V3.lastRes.miss')) + ' m');
  // play the rest with the test hook (aim at the target, a sensible power)
  // a time budget, not a fixed count of polls (swing-qa-drops, 2026-12-02): on a slow headless box the flights and the card animations take
  // longer, and 80 polls ran out mid-round. Up to 6 minutes and 1500 polls; the stroke cap below stops a stuck round sooner
  const P0 = Date.now(); let polls = 0;
  for (; polls < 1500 && Date.now() - P0 < 360000; polls++) { const m = await page.eval('V3.mode'); if (m === 'end') break;
    if ((await page.eval('V3.log.length')) > 120) break; // nine holes never take 120 strokes with the aim-at-the-target hook
    if (m === 'card') { await page.eval(`document.getElementById('nx').click()`); await sleep(300); continue; }
    if (m === 'overview') { await page.eval(`document.getElementById('skip').click()`); await sleep(300); continue; }
    if ((m === 'aim' || m === 'putt') && !(await page.eval('V3.busy'))) { await page.eval(`(()=>{const h=V3.api.H(),d=Math.hypot(h.cup[0]-V3.st.ball[0],h.cup[1]-V3.st.ball[1]),c=GolfSim.CLUBS.find(c=>c.id===V3.club),l=GolfSim.SURF[h.surf(...V3.st.ball)].pow||1;
      V3.api.play(0,c.id==='P'?Math.min(1,Math.sqrt(d*1.12/GolfRules.puttMax(d))):Math.min(1,Math.min(d,V3.target)/(c.carry*l)*.97))})()`); await sleep(300); await until('!V3.busy||V3.mode==="card"||V3.mode==="end"', 15000); continue; }
    await sleep(200); }
  ok(await page.eval(`V3.mode==='end'`), `the round ends with the round card (${polls} polls, ${((Date.now() - P0) / 1000).toFixed(0)} s, ${await page.eval('V3.log.length')} strokes, mode ${await page.eval('V3.mode')}, hole ${await page.eval('V3.hi')})`);
  ok(await page.eval(`/from target|Landing precision|◎/.test((document.getElementById('ssres')||document.getElementById('card')).textContent)`), 'the round card shows landing precision');
  ok(await page.eval(`(()=>{const R=GolfRules.recordFrom(V3.R,V3.log);return R.total===V3.rec.total&&V3.log.every(e=>e.c)})()`), 'the logged gestures replay to the same card');
  const share = await page.eval('V3.share'); ok(/Scout Swing · Daily 2026-10-26/.test(share), 'the share text has the scores');
  // the Daily Round ends on the core result card (core/GAME-CONTRACT.md): one orange Share (the core challenge link), Boards and Play again
  ok(await page.eval(`(()=>{const c=document.querySelector('#ssres [data-core="result"]');return !!c&&!!c.querySelector('.mms-cta[data-share]')&&!!c.querySelector('[data-board]')&&!!c.querySelector('[data-again]')})()`), 'the Daily Round ends on the core result card: Share, Boards, Play again');
  ok(await page.eval(`localStorage.getItem('g3.guided')==='1'`), 'the guided hole is stored as done');
  const errs = await page.eval('JSON.stringify(__errs)'); ok(errs === '[]', 'no page errors ' + errs);
  // a challenge (the core link, SOCIAL.md): the challenge view carries the sender's stroke log (api/_lib/social.js), and the round
  // that answers it plays that log as a ghost. No API here: the test sets the device's challenge and the view the API would give
  const log = await page.eval('JSON.stringify(V3.log)');
  await page.goto(srv.url + '/golf-v3/?fast&day=2026-10-26'); await until(`!document.getElementById('mms-load')&&document.body.dataset.ready==='1'`, 25000);
  await page.eval(`(()=>{localStorage.setItem('mms.challenge',JSON.stringify({code:'ABC1234',game:'swing',day:'2026-10-26',no:1,from:'Ace_Rabbit',target:'14 strokes, level par',headline:'E'}));
    const c=V3.conn;c.noApi=false;c.social.challenge=async()=>({day:'2026-10-26',from:{name:'Ace_Rabbit'},target:{ghost:${log}}});})()`);
  await tap(await cta()); ok(await until(`V3.mode==='overview'||V3.mode==='aim'`, 8000), 'the challenge round starts from the title'); await sleep(500);
  // the ghost shot by shot (Nelson, 2026-11-19): before the tee shot no ghost line and its ball on the tee; after the golfer's shot N, the
  // ghost's shots 1 to N and its ball where it lay (never in the cup before the golfer has played as many shots)
  const ghostLine = `V3.api.world().scene.children.some(o=>o.type==='Group'&&o.children.some(c=>c.type==='LineSegments'&&c.visible))`;
  const turn = () => page.eval('JSON.stringify(V3.api.ghostTurn())').then(JSON.parse);
  { const t0 = await turn(); ok(await page.eval(`V3.ghost&&V3.ghost.name==='Ace_Rabbit'&&V3.ghost.rec.total>0&&!(${ghostLine})`) && t0.shown === 0 && t0.tee, 'the challenge carries the sender\'s ghost: no ghost line before the tee shot, its ball on the tee ' + JSON.stringify(t0)); }
  await page.eval(`V3.api.address()`); await until(`V3.mode==='aim'&&!V3.busy`, 5000); await page.eval(`V3.api.play(0, .8)`); await until(`V3.log.length===1&&!V3.busy`, 15000);
  { const t1 = await turn(), sw = await page.eval('V3.ghost.swings[V3.hi].length'), st = await page.eval('V3.st.strokes');
    ok(await page.eval(ghostLine) && t1.shown >= 1 && t1.shown <= st, `after the tee shot: the ghost's line shows, no more of its shots than the golfer has played (${t1.shown} of ${sw}, golfer ${st})`);
    ok(!t1.holed || st >= t1.strokes, 'the ghost is never shown holed before the golfer has played as many shots'); }
  // putting on the next round: push forward
  await page.goto(srv.url + '/golf-v3/?fast&auto=daily&day=2026-10-26'); await sleep(900); await page.eval(`document.getElementById('skip').click()`); await until(`V3.mode==='aim'&&!V3.busy`, 5000);
  ok(await page.eval(`!document.getElementById('bCtrl')&&!window.V3.ctrl`), 'there is one control scheme (no classic toggle)');
  // putting: push forward, no aim line, slope and grain arrows
  await page.eval(`(()=>{const h=V3.api.H();V3.api.teleport(h.cup[0]-3,h.cup[1]-6)})()`); await until(`V3.mode==='putt'&&!V3.busy`, 5000);
  ok(await page.eval(`!V3.api.world().scene.children.some(o=>o.type==='Line'&&o.visible&&o.material.color.getHexString()==='ffd24a')`), 'putting: no aim line');
  ok(await page.eval(`V3.api.world().grid.visible`), 'putting: the slope arrows show');
  { const b2 = [290, 600]; await tp('touchStart', b2); for (let i = 1; i <= 6; i++) { await tp('touchMove', [b2[0], b2[1] - i * 12]); await sleep(30); } await tp('touchEnd');
    ok(await until(`V3.log.length===1&&V3.log[0].c==='push'&&V3.log[0].club==='P'`, 4000), 'putting: a forward push plays a putt ' + (await page.eval('JSON.stringify(V3.log[0])'))); }
  // weekend round has nine holes
  await page.goto(srv.url + '/golf-v3/?fast&auto=weekend&day=2026-10-26'); await sleep(1200); // a fixed day: some days open on a Saltmarsh hole with no trees ok(await page.eval(`V3.R&&V3.R.holes.length===9`), 'the Weekend 9 has nine holes');
  ok(await page.eval(`(()=>{const s=V3.api.world().lodStats;return s&&s.near>0&&s.far>0})()`), 'tree LOD splits near and far trees');
} catch (e) { fail++; console.log('FAIL', e.message); } finally { await close(); }
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
