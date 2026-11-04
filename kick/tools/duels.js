// aerial duel harness (M3b layer 6): a lofted ball dropping on a mate with a man beside him; A and D are [jump, read, mass]
const SIM=require('../sim.js'),PH=require('../physics.js');
module.exports=function(A,D,N=300){const R={};let hi=0;for(let k=0;k<N;k++){const L=24+8*PH.hash(k*5+1),x=(PH.hash(k*5+2)-.5)*6,T=[x,-L];
const M2=[x*(L-2.2)/L,-(L-2.2)],W={mates:[[0,0],M2],defs:[[M2[0]+(PH.hash(k*5+3)<.5?-1:1)*(.6+.3*PH.hash(k*5+4)),M2[1]]],dp:[Object.assign({vmax:8.4,a0:9.5,react:1.2,inter:.78},{jump:D[0],read:D[1],mass:D[2]})],ap:[{perr:.004,weak:4},{ft:1,jump:A[0],read:A[1],mass:A[2]}],passer:0,wind:[0,0]};
const r=SIM.fly(W,[0,0],SIM.clean({pts:[[0,0],T],aim:{dx:T[0],dz:T[1],curve:0,type:'lofted'}}),{});const kk=r.kind==='won'&&(r.touches||[]).some(t=>t.duel)?'lostDuel':r.duel?'wonDuel':r.kind;R[kk]=(R[kk]||0)+1}
const w=R.wonDuel||0,l=R.lostDuel||0;return {R,win:w/((w+l)||1),n:w+l}}
if(require.main===module){const m=module.exports;console.log(JSON.stringify(m([.52,.5,75],[.52,.5,75])));console.log(JSON.stringify(m([.7,1,86],[.35,0,64])));console.log(JSON.stringify(m([.35,0,64],[.7,1,86])))}
