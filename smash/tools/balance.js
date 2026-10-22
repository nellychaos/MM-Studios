// Balance check: a perfect-assist Scout bot with human-like timing noise vs every opponent.
// node tools/balance.js [noiseMs=25] [surface=hard]
const C=require('../config.js'),Sim=require('../sim.js');
const noise=+process.argv[2]||25, surf=process.argv[3]||'hard';
for (const opp of Object.keys(C.opponents).filter(k => !C.opponents[k].machine).sort((a, b) => Object.keys(C.tiers).indexOf(C.opponents[a].tier) - Object.keys(C.tiers).indexOf(C.opponents[b].tier))) { const tally={}; let shots=0, n=0, hw=0; const rand=Sim.rng(99);
 for (let i=0;i<100;i++){ const S=Sim.run(C,{seed:1000+i,opp,surface:surf,racquet:'carrot100',server:i%2?'H':'O',side:i%4<2?'deuce':'ad'},[],S=>Sim.bot(S,{rand,noiseMs:noise}),150);
  const k=(S.result?S.result.winner+':'+S.result.how:'NORESULT'); tally[k]=(tally[k]||0)+1; if(S.result){shots+=S.result.shots;n++; if(S.result.winner==='H')hw++;} }
 console.log(opp.padEnd(8),'Scout won',String(hw).padStart(3),'/',n,' avg shots',(shots/n).toFixed(1),JSON.stringify(tally)); }
