// dev-only: check 'plays X m' against the sim. not deployed
import { serve, launch } from '../mechanics/cdp.mjs';
const IDS=(process.env.HOLES||'sm1,hp6,longwater').split(',');
const srv = await serve(decodeURIComponent(new URL('../..', import.meta.url).pathname)), { page, close } = await launch(); const sleep = ms => new Promise(r => setTimeout(r, ms));
try { await page.size(390, 844); await page.goto(srv.url + '/golf-v3/?day=2026-10-26'); await page.eval(`localStorage.setItem('g3.guided','1')`);
  await page.goto(srv.url + '/golf-v3/?auto=weekend&day=2026-10-26&cb=' + Date.now()); await sleep(2500); await page.eval(`document.getElementById('skip')&&document.getElementById('skip').click()`); await sleep(1500);
  await page.eval(`V3.R.holes = ${JSON.stringify(IDS)}`);
  for (let i = 0; i < IDS.length; i++) { await page.eval(`V3.api.startHole(${i})`); await sleep(3000);
    console.log(IDS[i], await page.eval(`(()=>{const S=GolfSim,RU=GolfRules,h=V3.api.H(),c=h.cup,g=h.grad(c[0],c[1]),m=Math.hypot(g[0],g[1]),out=[];
     out.push('stimp '+S.stimpOf(h)+' course '+(h.spec&&h.spec.course)+' grain '+JSON.stringify(h.green.grain));
     for(const [tag,ang] of [['up',0],['down',Math.PI],['cross',Math.PI/2]]){const ux=-g[0]/m,uy=-g[1]/m,dx=ux*Math.cos(ang)-uy*Math.sin(ang),dy=ux*Math.sin(ang)+uy*Math.cos(ang);
      let b=null;for(let r=6;r>2.5&&!b;r-=.5){const x=c[0]+dx*r,y=c[1]+dy*r;if(h.surf(x,y)==='green')b=[x,y];} if(!b)continue;
      const d=Math.hypot(c[0]-b[0],c[1]-b[1]),pm=RU.puttMax(d),aim=Math.atan2(c[0]-b[0],c[1]-b[1])*180/Math.PI,u=[(c[0]-b[0])/d,(c[1]-b[1])/d];
      const hc=Object.create(h);hc.cup=[1e6,1e6];const along=(H,p)=>{const e=S.shoot(H,b,aim,'P',p,0,0,[0,0],{puttMax:pm,lie:'green'}).end;return (e[0]-b[0])*u[0]+(e[1]-b[1])*u[1];};
      let lo=.02,hi=1;for(let k=0;k<20;k++){const q=(lo+hi)/2;if(along(hc,q)<d)lo=q;else hi=q;}const p=(lo+hi)/2;
      const flatS={h:()=>0,surf:()=>'green',treesNear:()=>[],inBounds:()=>true,inCup:()=>false,normal:()=>[0,0,1],grad:()=>[0,0],cup:[1e6,1e6],green:h.green,spec:h.spec};
      const flatN=Object.assign({},flatS,{spec:undefined});const flatNG=Object.assign({},flatS,{green:Object.assign({},h.green,{grain:[0,0]})});
      out.push(tag+' d='+d.toFixed(2)+' dz='+(h.h(c[0],c[1])-h.h(b[0],b[1])).toFixed(3)+' p='+p.toFixed(3)+' flatSameAim+spec='+along(flatS,p).toFixed(2)+' flatNoSpec='+along(flatN,p).toFixed(2)+' flatNoGrain='+along(flatNG,p).toFixed(2)+' chip='+(document.getElementById('gread')||{}).innerText);}
     return out.join('\\n')})()`)); }
} catch (e) { console.log('ERR', e.message); } finally { await close(); } process.exit(0);
