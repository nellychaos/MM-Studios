// v3d HUD audit shots: node --experimental-websocket golf-v3/shots-d.mjs <prefix>
import { serve, launch } from '../mechanics/cdp.mjs'; import fs from 'fs';
const OUT = '/workspace/mm-studios-shots/golf-v3d/'; fs.mkdirSync(OUT, { recursive: true }); const P = process.argv[2] || 'after';
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
const SIZES = [[390,844],[430,932],[360,740],[844,390],[1440,900]]; const rep = [];
const audit = () => page.eval(`JSON.stringify((()=>{const els=[...document.querySelectorAll('#hud>*'),...['pad','club','tip','swz','skip','fb'].map(i=>document.getElementById(i))];const r=els.map(e=>[e.id||e.className,e]).filter(([i,e])=>e&&getComputedStyle(e).display!='none'&&getComputedStyle(e).visibility!='hidden'&&+getComputedStyle(e).opacity>0.05&&e.textContent!==null).map(([i,e])=>[i,e.getBoundingClientRect()]).filter(([i,b])=>b.width>0&&b.height>0);const o=[];for(let a=0;a<r.length;a++)for(let b=a+1;b<r.length;b++){const A=r[a][1],B=r[b][1];if(A.left<B.right-1&&B.left<A.right-1&&A.top<B.bottom-1&&B.top<A.bottom-1)o.push(r[a][0]+'/'+r[b][0])}const f=V3.api.flagScreen?V3.api.flagScreen():null;const cov=f?r.filter(([i,b])=>i!='swz'&&f[0]>=b.left&&f[0]<=b.right&&f[1]>=b.top&&f[1]<=b.bottom).map(x=>x[0]):'?';return {o,flag:f,cov,vw:innerWidth,vh:innerHeight}})())`);
try {
  for (const [w,h] of SIZES) { const n=`${P}-${w}x${h}`;
    await page.size(w,h); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.clear()`);
    await page.goto(srv.url + '/golf-v3/?auto=daily&day=2026-10-26'); await sleep(1500); await page.eval(`document.getElementById('skip').click()`); await sleep(1800);
    await page.eval(`V3.api.target(${Math.round(w*.45)},${Math.round(h*.45)})`); await sleep(500);
    await page.shot(OUT+n+'-address.png'); rep.push([n,'address',await audit()]);
    await page.eval(`(()=>{const h=V3.api.H();V3.api.teleport(h.cup[0]-4,h.cup[1]-7)})()`); await sleep(1800);
    await page.shot(OUT+n+'-putt.png'); rep.push([n,'putt',await audit()]);
  }
} catch (e) { console.log('ERR', e.message); } finally { await close(); }
for (const r of rep) console.log(r.join(' ')); process.exit(0);
