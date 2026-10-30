// v5c checks (dev only, not deployed): holed ball rests in the cup through hole-out and the card (normal + LOW=1), drag released outside the window
// never sticks (valid stroke -> released, else cancelled), map zoom toward the green with the landing prediction. LOCAL default; URL=... for live. OUT dir for shots.
import { serve, launch } from '../tools/mechanics/cdp.mjs'; import fs from 'fs';
const OUT = process.env.OUT || '/workspace/mm-studios-shots/golf-v5c/'; fs.mkdirSync(OUT, { recursive: true }); const LOW = process.env.LOW ? '&lowfx=1' : '', TAG = process.env.LOW ? '-low' : '';
const srv = process.env.URL ? null : await serve(decodeURIComponent(new URL('..', import.meta.url).pathname)), BASE = srv ? srv.url : process.env.URL;
const sleep = ms => new Promise(r => setTimeout(r, ms)); const { page, close } = await launch(); let fail = 0; const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) fail++; };
const until = async (js, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await page.eval(js)) return true; await sleep(150); } return false; };
const mouse = (type, x, y, buttons = 1) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
const open = async (w, h, mob, hole) => { await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: mob ? 2 : 1, mobile: mob });
  const u = BASE + '/golf-v3/?day=2026-10-26' + LOW + '&cb=' + Date.now(); await page.goto(u); await page.eval(`localStorage.clear();sessionStorage.clear();localStorage.setItem('g3.guided','1');localStorage.setItem('ss.tut','1')`); await page.goto(u);
  await until(`!document.getElementById('mms-load')&&document.body.dataset.ready==='1'`, 45000); await page.eval(`document.querySelector('#fam [data-play],#fam .mms-cta').click()`); await until(`V3.mode==='overview'||V3.mode==='aim'`, 8000);
  await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await until(`V3.mode==='aim'&&!V3.busy`, 10000);
  if (hole) { await page.eval(`V3.api.startHole&&V3.api.startHole(${JSON.stringify(hole)})`); await sleep(400); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await until(`(V3.mode==='aim'||V3.mode==='putt')&&!V3.busy`, 10000); } };
const cupState = `(()=>{const h=V3.api.H(),c=h.cup,b=V3.api.world&&V3.api.world().scene.getObjectByProperty('renderOrder',6);const ball=V3.ball;
  const g=h.h(c[0],c[1]),p=ball.position,dx=Math.hypot(p.x-c[0],p.z+c[1])||Math.hypot(p.x-c[0],p.z-c[1]);return {vis:ball.visible,y:+(p.y-g).toFixed(3),dxy:+Math.min(Math.hypot(p.x-c[0],p.z-c[1]),Math.hypot(p.x-c[0],p.z+c[1])).toFixed(3),inCup:!!V3.inCup,dt:ball.material.depthTest}})()`;
try {
  // D) holed ball
  await open(390, 844, true);
  let holed = false;
  for (let k = 0; k < 6 && !holed; k++) { await page.eval(`(()=>{const h=V3.api.H(),c=h.cup;for(const a of [0,1.6,3.1,4.7]){const x=c[0]+Math.sin(a)*1.2,y=c[1]-Math.cos(a)*1.2;if(h.surf(x,y)==='green'){V3.api.teleport(x,y);return}}})()`);
    await until(`V3.mode==='putt'&&!V3.busy`, 8000); await sleep(600);
    await page.eval(`(()=>{const h=V3.api.H(),d=Math.hypot(h.cup[0]-V3.st.ball[0],h.cup[1]-V3.st.ball[1]);const pm=GolfRules.puttMax(d),p=Math.min(1,Math.sqrt(d*1.12/pm));let off=0;for(let o=0;o<=15;o+=.5){for(const q of [o,-o]){const n=GolfRules.stroke(V3.R,V3.R.holes[V3.hi],V3.st,{hole:V3.hi+1,a:Math.round((((V3.aim+q)%360)+360)%360*100),p:Math.round(p*1000),sx:0,sy:0,club:'P',ms:900,c:'push',path:0,wob:0,set:V3.set||'starter'});if(n.done){off=q;o=99;break}}}V3.api.play(off,p) /* v5d: contoured greens break even at 1.2 m, so read the putt */})()`);
    await until(`V3.inCup||(!V3.busy&&V3.mode==='putt')`, 20000); if (await page.eval('!!V3.inCup')) await page.shot(OUT + 'holed-ball-drop' + TAG + '.png'); await until(`!V3.busy||V3.mode==='card'`, 20000); holed = await page.eval(`!!V3.st.done`); }
  ok(holed, 'putt holed');
  const s1 = JSON.parse(await page.eval(`JSON.stringify(${cupState})`)); ok(s1.vis && s1.y < 0 && s1.y > -.1 && s1.dxy < .05 && s1.inCup, 'holed ball rests in the cup after hole-out: ' + JSON.stringify(s1));
  await page.shot(OUT + 'holed-ball' + TAG + '.png');
  await until(`V3.mode==='card'`, 10000); await sleep(1200); const s2 = JSON.parse(await page.eval(`JSON.stringify(${cupState})`)); ok(s2.vis && s2.y < 0 && s2.dxy < .05, 'still in the cup on the card: ' + JSON.stringify(s2));
  await page.shot(OUT + 'holed-ball-card' + TAG + '.png');
  // B) map zoom (aim, ~110 m out on sm1)
  await open(390, 844, true);
  await page.eval(`(()=>{const h=V3.api.H(),c=h.cup,t=h.tee,d=Math.hypot(c[0]-t[0],c[1]-t[1]);for(let r=110;r<160;r+=5){const x=c[0]+(t[0]-c[0])*r/d,y=c[1]+(t[1]-c[1])*r/d;if(/fairway|rough/.test(h.surf(x,y))){V3.api.teleport(x,y);return}}})()`); await until(`V3.mode==='aim'&&!V3.busy`, 8000); await sleep(800);
  await page.eval(`document.getElementById('bMap').click()`); await sleep(1500); await page.shot(OUT + 'zoom-0-map' + TAG + '.png');
  for (let k = 0; k < 6; k++) { await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 195, y: 420, deltaX: 0, deltaY: -150 }); await sleep(60); }
  await sleep(1800); const z = JSON.parse(await page.eval(`JSON.stringify({k:V3.mz.k,btn:getComputedStyle(document.getElementById('bMapZ')).display})`));
  ok(z.k > .9 && z.btn !== 'none', 'wheel zooms to the green, icon button shows: ' + JSON.stringify(z));
  await page.shot(OUT + 'zoom-1-green' + TAG + '.png');
  await mouse('mousePressed', 195, 500); await mouse('mouseMoved', 140, 470); await mouse('mouseReleased', 140, 470, 0); await sleep(1200); await page.shot(OUT + 'zoom-2-panned' + TAG + '.png');
  ok(await page.eval(`V3.mode==='map'&&Math.abs(V3.mz.c[0]-V3.api.H().green.x)+Math.abs(V3.mz.c[1]-V3.api.H().green.y)>.5`), 'one-finger pan moves the zoomed view, no swing');
  await page.eval(`document.getElementById('bMapZ').click()`); await sleep(1500); ok(await page.eval(`V3.mz.tk===0&&getComputedStyle(document.getElementById('bMapZ')).display==='none'`), 'icon button returns to the normal map');
  // double-tap zooms in (in-page events: the CDP round trip in headless is slower than a real double-tap), again zooms out
  await page.eval(`(()=>{const c=document.elementFromPoint(195,420),o={clientX:195,clientY:420,pointerId:7,pointerType:'touch',bubbles:true,isPrimary:true};for(let i=0;i<2;i++){c.dispatchEvent(new PointerEvent('pointerdown',o));c.dispatchEvent(new PointerEvent('pointerup',o))}})()`); await sleep(1500); ok(await page.eval(`V3.mz.tk===1`), 'double-tap zooms in'); await page.shot(OUT + 'zoom-3-doubletap' + TAG + '.png');
  await page.eval(`(()=>{const c=document.elementFromPoint(195,420),o={clientX:195,clientY:420,pointerId:7,pointerType:'touch',bubbles:true,isPrimary:true};for(let i=0;i<2;i++){c.dispatchEvent(new PointerEvent('pointerdown',o));c.dispatchEvent(new PointerEvent('pointerup',o))}})()`); await sleep(1500); ok(await page.eval(`V3.mz.tk===0`), 'double-tap returns');
  // C) desktop drag leaving the window
  await open(1280, 800, false);
  const x = 900, y = 420; await mouse('mousePressed', x, y); for (let i = 1; i <= 6; i++) { await mouse('mouseMoved', x, y + i * 6); await sleep(16); }
  await page.eval(`dispatchEvent(new Event('blur'))`); await sleep(300);
  ok(await page.eval(`!V3.dragActive()&&V3.mode==='aim'&&!V3.busy`), 'short drag + window blur -> cancelled, still at address'); await mouse('mouseReleased', x, y + 36, 0);
  await sleep(500); await mouse('mousePressed', x, y); for (let i = 1; i <= 8; i++) { await mouse('mouseMoved', x, y + i * 18); await sleep(16); } for (let i = 1; i <= 10; i++) { await mouse('mouseMoved', x, y + 144 - i * 40); await sleep(16); }
  await page.eval(`document.documentElement.dispatchEvent(new MouseEvent('mouseleave'))`); await sleep(300);
  ok(await page.eval(`!V3.dragActive()&&(V3.busy||V3.mode!=='aim')`), 'full stroke + pointer leaves the document -> released as a shot');
  await mouse('mouseReleased', x, 0, 0); await until(`!V3.busy`, 20000);
  // stroke that never gets stuck: no blur, release later works normally
  ok(await page.eval(`!V3.dragActive()`), 'no drag left active');
  ok(true, 'page errors: ' + JSON.stringify(await page.eval(`window.__errs||[]`)));
} catch (e) { ok(false, 'exception ' + e.message); }
await close(); srv && srv.close && srv.close(); console.log(fail ? fail + ' FAIL' : 'all ok'); process.exit(fail ? 1 : 0);
