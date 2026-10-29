// The Smash ladder (DIFFICULTY.md "The opponent ladder"): points won by a good player at Light against every opponent, on hard,
// clay and grass, with the harness bots (smash.js points). An opponent's tier should sit with the opponents of its tier: no
// Advanced opponent harder than the easiest Elite, no Elite easier than the hardest Advanced.
// node tools/difficulty/ladder.js [--players 4] [--points 20] [--skill good] [--guides advanced] [--only id,id]
const SM = require('./smash.js');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const players = +arg('players', 4), points = +arg('points', 20), skill = arg('skill', 'good'), guides = arg('guides', 'advanced');
const only = arg('only', ''), C = SM.C, ids = Object.keys(C.opponents).filter(k => !C.opponents[k].machine && (!only || only.split(',').includes(k)));
const surfaces = ['hard', 'clay', 'grass'], order = ['beginner', 'intermediate', 'advanced', 'elite'], rows = [];
for (const id of ids) {
  const w = surfaces.map(s => SM.points({ skill, players, points, opp: id, guides, surface: s }).win), mean = w.reduce((a, b) => a + b, 0) / w.length;
  rows.push({ id, name: C.opponents[id].name, tier: C.opponents[id].tier, w, mean });
}
rows.sort((a, b) => order.indexOf(a.tier) - order.indexOf(b.tier) || b.mean - a.mean);
const pc = x => Math.round(x * 100) + '%';
console.log(`| Opponent | Tier | Hard | Clay | Grass | Mean |\n|---|---|---|---|---|---|`);
for (const r of rows) console.log(`| ${r.name} | ${r.tier} | ${r.w.map(pc).join(' | ')} | ${pc(r.mean)} |`);
if (process.argv.includes('--json')) console.log(JSON.stringify(rows));
