// MM Studios A2: time of day and weather as data. A daily seed picks one of each (see pickForDay).
export const TIMES = {
  dawn:   { label:'Dawn',   sky:['#F6C7C1','#C9B6D9','#6E86B8'], sun:'#FFC9B0', sunInt:1.5, sunEl:8,  sunAz:-60, hemiSky:'#E8C8D8', hemiGround:'#4A5E4C', hemi:1.05,
            fog:'#E6C9CF', fogNear:25, fogFar:150, exposure:1.0, grass:['#4E8A52','#47814B'], fair:['#6AA35E','#619A56'], greenT:['#7DB46A','#74AB62'], far:['#B7A3BE','#9E93B4','#8A86A8'],
            cloud:'#FFE1DA', cloudShade:'#A88FB0', rim:'#FFB8A8', stars:0.15, lamps:0.35, water:['#5F6E9C','#C7A7C4'], mist:0.9, beam:0.55 },
  midday: { label:'Midday', sky:['#DCEBF2','#9CC8E8','#4A86C8'], sun:'#FFF6E6', sunInt:2.7, sunEl:58, sunAz:35,  hemiSky:'#DDEBF5', hemiGround:'#3D5C30', hemi:1.0,
            fog:'#B9CFDA', fogNear:70, fogFar:200, exposure:1.0, grass:['#3F7D35','#3A7531'], fair:['#5A9B44','#51913D'], greenT:['#6AA84F','#61A048'], far:['#7D9AA3','#6F8C97','#62808E'],
            cloud:'#FFFFFF', cloudShade:'#B5C3D0', rim:'#FFFFFF', stars:0, lamps:0, water:['#2E6C8C','#9CC8E8'], mist:0, beam:0.08 },
  golden: { label:'Golden hour', sky:['#FFC27A','#F59E6B','#5E6FA6'], sun:'#FFB066', sunInt:2.6, sunEl:11, sunAz:70, hemiSky:'#FFD7A8', hemiGround:'#4C4A2A', hemi:0.95,
            fog:'#E8A97A', fogNear:45, fogFar:170, exposure:1.02, grass:['#5A7E33','#52762F'], fair:['#7A9A42','#70913C'], greenT:['#8CAA4E','#83A148'], far:['#C98E78','#A97C7E','#7E6C84'],
            cloud:'#FFD3A1', cloudShade:'#B9758A', rim:'#FFB066', stars:0, lamps:0.15, water:['#5B5A86','#FFB27A'], mist:0.3, beam:0.45 },
  dusk:   { label:'Dusk',   sky:['#3A3A66','#1E2547','#0B1026'], sun:'#9FB4FF', sunInt:0.55, sunEl:30, sunAz:-40, hemiSky:'#5E6AA8', hemiGround:'#14201A', hemi:0.75,
            fog:'#1E2547', fogNear:30, fogFar:140, exposure:1.15, grass:['#2D5A3A','#295335'], fair:['#3D7048','#376842'], greenT:['#4A7E52','#43764B'], far:['#2A3158','#232A4C','#1C2242'],
            cloud:'#4E5684', cloudShade:'#1B2040', rim:'#9FB4FF', stars:1, lamps:1, water:['#141B3A','#3A3A66'], mist:0.5, beam:1 }
};
// swing-atmosphere (presentation only, never read by the sim or pickForDay): mist = the ground mist in hollows at this time of day,
// beam = the lighthouse beam's strength; gust = how strongly the wind gusts show on the grass and trees, mistAdd = extra mist
export const WEATHERS = {
  clear:    { label:'Clear',    cover:0.35, sunMul:1,    fogMul:1,    wind:[2,7],   rain:0, wet:0,   desat:0,    leaves:0, gust:1, mistAdd:0 },
  overcast: { label:'Overcast', cover:0.85, sunMul:0.35, fogMul:0.8,  wind:[4,10],  rain:0, wet:0,   desat:0.3,  leaves:0, gust:1, mistAdd:0.1 },
  rain:     { label:'Rain',     cover:0.95, sunMul:0.2,  fogMul:0.55, wind:[8,14],  rain:1, wet:1,   desat:0.35, leaves:0, gust:1.2, mistAdd:0.15 },
  wind:     { label:'Wind',     cover:0.55, sunMul:0.95, fogMul:1,    wind:[16,24], rain:0, wet:0,   desat:0.05, leaves:1, gust:1.8, mistAdd:0 },
  fog:      { label:'Fog',      cover:0.6,  sunMul:0.45, fogMul:0.22, wind:[0,3],   rain:0, wet:0.3, desat:0.4,  leaves:0, gust:0.4, mistAdd:0.5 }
};
// The same day gives the same sky for every player (the core's FNV hash and mulberry RNG).
function hash(s){let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);h^=h>>>13;h=Math.imul(h,0x5bd1e995);h^=h>>>15;return h>>>0;}
function rng(seed){let s=seed>>>0;return()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}
const pick=(r,w)=>{let x=r()*w.reduce((a,b)=>a+b[1],0);for(const [k,v] of w){if((x-=v)<0)return k;}return w[0][0];};
export function pickForDay(key){
  const r=rng(hash('golf-sky:'+key));
  const time=pick(r,[['dawn',2],['midday',4],['golden',3],['dusk',1]]);
  const weather=pick(r,[['clear',5],['overcast',2],['wind',2],['rain',1.2],['fog',time==='dawn'?2.5:0.6]]);
  const W=WEATHERS[weather], mph=Math.round(W.wind[0]+r()*(W.wind[1]-W.wind[0])), dir=Math.round(r()*360);
  return { time, weather, mph, dir };
}
