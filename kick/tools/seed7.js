const G=require('../moments.js'),R=require('../rules.js');
const M=G.make(7);const t=+process.argv[2]||1.53;
for(const p of [1,.9,.95,1.05,1.1]){const r=R.play(M,[{t,aim:{dx:9.1*p,dz:31.34*p,curve:0,type:'auto'}}]);const D=r.dec[0];
console.log(p,D.out,D.exe,D.strike&&D.strike.name,D.pace,D.recv,JSON.stringify(D.endAt),D.dur);}
const r=R.play(M,[{t,aim:{dx:9.1,dz:31.34,curve:0,type:'auto'}}]);const D=r.dec[0];const o=D.opts.find(q=>q.id===D.best)||D.opts[0];
console.log('from',D.from,'best',o&&o.label,o&&o.target,'keys',Object.keys(D).join(','));console.log(JSON.stringify(D.strike),D.highBall,D.by||'',D.wonBy||'');
