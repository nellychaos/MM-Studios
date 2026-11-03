// node tools/difficulty/run.js: measures both games with the full samples and rewrites the measured part of DIFFICULTY.md (between
// the difficulty:start and difficulty:end marks). About 15 to 30 minutes on a quiet machine.
//   --json <file>    also save the raw numbers
//   --before <file>  raw numbers of the code before the tuning, shown next to the current ones. Make them from another checkout:
//                    DIFF_ROOT=<checkout> node tools/difficulty/run.js --json before.json --no-doc
//   --no-doc         do not touch DIFFICULTY.md
//   --k <n>          sample size scale (default 2)
//   --games <list>   measure only these games (smash,sixes,swing; default all). Smash and Sixes write the measured part of DIFFICULTY.md;
//                    Swing writes its own part (between swing:start and swing:end), so `--games swing` leaves the other tables as they are
const fs = require('fs'), path = require('path');
const L = require('./lib.js'), SM = require('./smash.js'), SX = require('./sixes.js'), SW = require('./swing.js'), { CURVES, passes } = require('./curves.js');
const argv = process.argv.slice(2), opt = (name, d) => { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : d; };
const GAMES = opt('games', 'smash,sixes,swing').split(','), ON = c => GAMES.includes(c.game.toLowerCase()), OLD = GAMES.includes('smash') && GAMES.includes('sixes');
const K = +opt('k', 2), log = (...a) => console.error(...a), t0 = Date.now();
const before = opt('before', null) ? JSON.parse(fs.readFileSync(opt('before'), 'utf8')) : null;
//   --from <file>    no new measuring: write the tables from saved raw numbers; --remeasure SM5,SX2 measures those curves again first
const GS = ['first', 'novice', 'median'];
const R = opt('from', null) ? JSON.parse(fs.readFileSync(opt('from'), 'utf8')) : { at: new Date().toISOString().slice(0, 10), k: K };
if (opt('from', null)) { for (const id of (opt('remeasure', '') || '').split(',').filter(Boolean)) { R.curves[id] = CURVES.find(c => c.id === id).measure(K); log(' ', id, R.curves[id]); } }
else {
// ---- measure ----
log('curves'); R.curves = {}; for (const c of CURVES.filter(ON)) { R.curves[c.id] = c.measure(K); log(' ', c.id, R.curves[c.id]); }
if (OLD) {
log('smash guided'); R.smGuided = {}; for (const sk of GS) { const g = SM.guided({ skill: sk, players: 10 * K }); R.smGuided[sk] = Object.fromEntries(Object.entries(g).map(([s, v]) => [s, { first: L.q(v.first, 0.5), first3: L.share(v.first, x => x <= 3), done: L.q(v.done, 0.5), done90: L.q(v.done, 0.9) }])); }
log('smash drills'); R.smDrills = SM.drills({ helpers: SM.HELPERS, skills: ['first', 'median', 'expert'], players: 2 * K, balls: 10 });
log('smash matches'); R.smMatch = {};
for (const sk of L.SKILL_IDS) { R.smMatch[sk] = {}; for (const o of ['dusty', 'borg', 'martina', 'chomp', 'pete', 'steffi']) { const g = SM.C.tiers[SM.C.opponents[o].tier].guides, m = SM.points({ skill: sk, players: 2 * K, points: 20, opp: o, guides: g });
  R.smMatch[sk][o] = { win: m.win, rally: m.rally, acesFor: m.acesFor, acesAgainst: m.acesAgainst, firstIn: m.firstIn }; } }
log('smash helpers'); R.smHelper = {}; for (const sk of ['first', 'median', 'expert']) { R.smHelper[sk] = {}; for (const g of SM.HELPERS) R.smHelper[sk][g] = SM.points({ skill: sk, players: 2 * K, points: 20, opp: 'borg', guides: g }).win; }
log('smash daily'); R.smDaily = {}; for (const g of ['beginner', 'intermediate']) { R.smDaily[g] = {}; for (const sk of ['first', 'novice', 'median', 'good']) R.smDaily[g][sk] = SM.daily({ skill: sk, players: K, days: 21, guides: g }); }
log('sixes guided'); R.sxGuided = {}; for (const sk of GS) { const g = SX.guided({ skill: sk, players: 15 * K }); R.sxGuided[sk] = Object.fromEntries(Object.entries(g).map(([s, v]) => [s, { first: L.q(v.first, 0.5), first3: L.share(v.first, x => x <= 3), done: L.q(v.done, 0.5), done90: L.q(v.done, 0.9) }])); }
// the bowlers of the Daily attacks, then the newer ones (DEPTH.md section 6, and the Advanced and Elite free-play bowlers; a checkout without them skips them)
log('sixes balls'); R.sxBalls = {}; for (const b of ['trundler', 'quick', 'offspin', 'express', 'legspin', 'swingbowler', 'tearaway', 'wristspin', 'mystery', 'bouncer'].filter(b => SX.C0.bowlers[b])) { R.sxBalls[b] = {}; for (const h of Object.keys(SX.HELPERS)) R.sxBalls[b][h] = SX.balls({ skill: 'median', players: 2 * K, balls: 30, helper: h, bowler: b }); }
log('sixes daily'); R.sxDaily = {}; for (const h of Object.keys(SX.HELPERS)) { R.sxDaily[h] = {}; for (const sk of L.SKILL_IDS) R.sxDaily[h][sk] = SX.daily({ skill: sk, players: 2 * K, days: 28, helper: h }); }
}
if (GAMES.includes('swing')) { // Scout Swing at its four assist levels (golf-v3/rules.js LEVELS). The rounds lists stay in swing.js's cache; the report keeps the summaries
  const brief = x => { const { rounds, ...rest } = x; return rest; };
  log('swing levels'); R.swLevels = {}; for (const lv of SW.LEVEL_IDS) R.swLevels[lv] = brief(SW.rounds({ skill: 'median', players: 5 * K, days: 12, level: lv }));
  R.swTop = brief(SW.rounds({ skill: 'expert', players: 2 * K, days: 10, level: 'elite' }));
  log('swing daily'); R.swDaily = {}; for (const sk of L.SKILL_IDS) R.swDaily[sk] = brief(SW.rounds({ skill: sk, players: 2 * K, days: 10, level: 'intermediate' }));
  log('swing guided'); { const g = SW.guided({ players: 3 * K, days: 10 }); R.swGuided = Object.assign(brief(g), { firstHole: L.share(g.rounds, r => !r.holes[0].picked) }); }
  log('swing weekend'); R.swWeekend = {}; for (const sk of ['first', 'median', 'expert']) R.swWeekend[sk] = brief(SW.rounds({ skill: sk, players: K, days: 3, mode: 'weekend', level: 'intermediate' }));
  log('swing range'); R.swRange = {}; for (const sk of ['first', 'median', 'expert']) R.swRange[sk] = SW.holes({ skill: sk, players: K, tries: 2, level: 'intermediate' }); }
R.seconds = Math.round((Date.now() - t0) / 1000);
}
if (opt('json', null)) fs.writeFileSync(opt('json'), JSON.stringify(R, null, 1));

// ---- write ----
const pc = L.pc, num = x => (Number.isFinite(x) ? String(Math.round(x * 100) / 100) : x === Infinity ? 'never' : '-');
const ba = (cur, old, f) => (before && old !== undefined ? `${f(old)} / ${f(cur)}` : f(cur)); // before / after
const get = (o, ...ks) => ks.reduce((a, k) => (a == null ? undefined : a[k]), o);
const B = (...ks) => get(before, ...ks);
const tup = (o, ks, f) => (o && ks.every(k => o[k] !== undefined) ? ks.map(k => f(o[k])).join(', ') : undefined); // several numbers in one cell
const bat = (cur, old, ks, f) => (before && old ? `${tup(old, ks, f)} / ${tup(cur, ks, f)}` : tup(cur, ks, f));
const out = [], SWOUT = [];
if (OLD) {
out.push(`_Generated by \`node tools/difficulty/run.js\` on ${R.at} (sample scale ${K}, ${Math.round(R.seconds / 60)} min). Do not edit by hand: run it again.${before ? ` Two numbers = before / after (before: ${before.at}, the code on main before this branch).` : ''}_`, '');
out.push('### The curves', '', '| Curve | What it checks | Target | Measured |', '|---|---|---|---|');
for (const c of CURVES.filter(c => c.game !== 'Swing')) out.push(`| ${c.id} | ${c.text} (${c.unit}) | ${c.op} ${c.target} | ${ba(R.curves[c.id], B('curves', c.id), num)}${passes(c, R.curves[c.id], 0) ? '' : ' (off target)'} |`);
out.push('', '### Smash: the guided first match (Coach helper; a try is one ball, one serve or one point)', '', '| Player | Step | Tries to the first success (median) | First success within 3 tries | Tries to the target (median, p90) |', '|---|---|---|---|---|');
for (const sk of GS) for (const s of Object.keys(R.smGuided[sk])) { const x = R.smGuided[sk][s], o = B('smGuided', sk, s) || {}; out.push(`| ${L.SKILLS[sk].label} | ${s} | ${ba(x.first, o.first, num)} | ${ba(x.first3, o.first3, pc)} | ${bat(x, B('smGuided', sk, s), ['done', 'done90'], num)} |`); }
const DR = Object.keys(R.smDrills.beginner.first);
out.push('', '### Smash: Practice drills, share of balls that do what the drill teaches', '', `| Helper | Player | ${DR.join(' | ')} |`, `|---|---|${DR.map(() => '---').join('|')}|`);
for (const g of SM.HELPERS) for (const sk of ['first', 'median', 'expert']) out.push(`| ${SM.helperName(g)} | ${L.SKILLS[sk].label} | ${DR.map(d => ba(R.smDrills[g][sk][d], B('smDrills', g, sk, d), pc)).join(' | ')} |`);
const OP = Object.keys(R.smMatch.first);
out.push('', '### Smash: points won against each opponent, at the opponent\'s own helper', '', `| Player | ${OP.map(o => `${SM.C.opponents[o].name} (${SM.helperName(SM.C.tiers[SM.C.opponents[o].tier].guides)})`).join(' | ')} | Rally length (Bjorn Boing) |`, `|---|${OP.map(() => '---').join('|')}|---|`);
for (const sk of L.SKILL_IDS) out.push(`| ${L.SKILLS[sk].label} | ${OP.map(o => ba(R.smMatch[sk][o].win, B('smMatch', sk, o, 'win'), pc)).join(' | ')} | ${ba(R.smMatch[sk].borg.rally, B('smMatch', sk, 'borg', 'rally'), num)} |`);
out.push('', 'Aces per service point against the Elite opponent (Steffi Grass, Off): Scout ' + L.SKILL_IDS.map(sk => `${L.SKILLS[sk].label} ${ba(R.smMatch[sk].steffi.acesFor, B('smMatch', sk, 'steffi', 'acesFor'), pc)}`).join(', ') + '. Hers against Scout: ' + L.SKILL_IDS.map(sk => `${L.SKILLS[sk].label} ${ba(R.smMatch[sk].steffi.acesAgainst, B('smMatch', sk, 'steffi', 'acesAgainst'), pc)}`).join(', ') + '.');
out.push('', '### Smash: points won against Bjorn Boing (Intermediate) at each helper', '', `| Player | ${SM.HELPERS.map(SM.helperName).join(' | ')} |`, `|---|${SM.HELPERS.map(() => '---').join('|')}|`);
for (const sk of Object.keys(R.smHelper)) out.push(`| ${L.SKILLS[sk].label} | ${SM.HELPERS.map(g => ba(R.smHelper[sk][g], B('smHelper', sk, g), pc)).join(' | ')} |`);
const SMR = ['standard', 'sprint', 'comeback', 'super'], SXR = ['standard', 'lastpair', 'blitz', 'long'];
out.push('', '### Smash: the Daily (21 real days from 2026-11-02, each under its own rule)', '', '| Helper | Player | Dailies won | Points scored (p10, median, p90) | 1 point or fewer | Won against Beginner, Intermediate, Advanced, Elite | Won by rule: Standard, Sprint, Comeback, Super |', '|---|---|---|---|---|---|---|');
for (const g of Object.keys(R.smDaily)) for (const sk of Object.keys(R.smDaily[g])) { const d = R.smDaily[g][sk], o = B('smDaily', g, sk) || {}; const tiers = ['beginner', 'intermediate', 'advanced', 'elite'];
  out.push(`| ${SM.helperName(g)} | ${L.SKILLS[sk].label} | ${ba(d.win, o.win, pc)} | ${bat(d, B('smDaily', g, sk), ['p10', 'med', 'p90'], num)} | ${ba(d.zero, o.zero, pc)} | ${bat(d.byTier, (o.byTier), tiers, pc)} | ${bat(d.byRule || {}, o.byRule, SMR, pc)} |`); }
out.push('', '### Sixes: the guided first match (Coach helper, the Flick drag; a try is one ball)', '', '| Player | Step | Balls to the first success (median) | First success within 3 balls | Balls to the target (median, p90) |', '|---|---|---|---|---|');
for (const sk of GS) for (const s of Object.keys(R.sxGuided[sk])) { const x = R.sxGuided[sk][s], o = B('sxGuided', sk, s) || {}; out.push(`| ${L.SKILLS[sk].label} | ${s} | ${ba(x.first, o.first, num)} | ${ba(x.first3, o.first3, pc)} | ${bat(x, B('sxGuided', sk, s), ['done', 'done90'], num)} |`); }
const HS = Object.keys(SX.HELPERS);
out.push('', '### Sixes: a median batter against each bowler (React swing), runs per ball and out per ball', '', `| Bowler | ${HS.join(' | ')} |`, `|---|${HS.map(() => '---').join('|')}|`);
for (const b of Object.keys(R.sxBalls)) out.push(`| ${SX.C0.bowlers[b].name} | ${HS.map(h => `${ba(R.sxBalls[b][h].rpb, B('sxBalls', b, h, 'rpb'), num)} runs, ${ba(R.sxBalls[b][h].out, B('sxBalls', b, h, 'out'), pc)} out`).join(' | ')} |`);
out.push('', '### Sixes: the Daily Field (28 real days from 2026-11-02, each under its own rule; the first columns are all days)', '', '| Helper | Player | Runs (p10, median, p90) | Wickets per innings | Bats out the innings | Bat on ball | Bats out, by rule: Standard (12 balls, 3 wickets), Last pair (12, 1), Blitz (6, 2), Long handle (18, 3) |', '|---|---|---|---|---|---|---|');
for (const h of HS) for (const sk of L.SKILL_IDS) { const d = R.sxDaily[h][sk], o = B('sxDaily', h, sk) || {}; out.push(`| ${h} | ${L.SKILLS[sk].label} | ${bat(d, B('sxDaily', h, sk), ['p10', 'med', 'p90'], num)} | ${ba(d.wkts, o.wkts, num)} | ${ba(d.full, o.full, pc)} | ${ba(d.contact, o.contact, pc)} | ${bat(Object.fromEntries(SXR.map(r => [r, (d.byRule || {})[r] ? d.byRule[r].full : NaN])), o.byRule ? Object.fromEntries(SXR.map(r => [r, o.byRule[r] ? o.byRule[r].full : NaN])) : undefined, SXR, pc)} |`); }

} // OLD
// ---- Scout Swing: its own part of DIFFICULTY.md ----
if (R.swDaily) {
  const sg = x => (x > 0 ? '+' : '') + num(x), row = (name, x) => `| ${name} | ${sg(x.toPar)} (${sg(x.p10)}, ${sg(x.med)}, ${sg(x.p90)}) | ${num(x.sd)} | ${pc(x.pickedHoles)} | ${num(x.puttsPerHole)} | ${pc(x.threePutt)} | ${pc(x.fairway)} | ${pc(x.gir)} | ${pc(x.flush)} | ${[3, 4, 5].map(p => sg(x.byPar[p])).join(', ')} |`;
  const head = ['| Golfer | Strokes to par (p10, median, p90) | Spread (sd) | Holes picked up | Putts per hole | 3-putt holes | Fairways | Greens in regulation | Flush strikes | To par on par 3, 4, 5 |', '|---|---|---|---|---|---|---|---|---|---|'];
  SWOUT.push(`_Generated by \`node tools/difficulty/run.js\` (or \`--games swing\`) on ${R.at} (sample scale ${K}). Do not edit by hand: run it again._`, '', '### Swing: the curves', '', '| Curve | What it checks | Target | Measured |', '|---|---|---|---|');
  for (const c of CURVES.filter(c => c.game === 'Swing')) SWOUT.push(`| ${c.id} | ${c.text} (${c.unit}) | ${c.op} ${c.target} | ${num(R.curves[c.id])}${R.curves[c.id] === undefined || passes(c, R.curves[c.id], 0) ? '' : ' (off target)'} |`);
  if (R.swLevels) { SWOUT.push('', `### Swing: a median golfer at each assist level (the Daily Round, ${R.swLevels.elite.n} rounds each: the same golfers and days)`, '', ...head);
    for (const lv of SW.LEVEL_IDS) SWOUT.push(row(SW.LEVELS[lv].name, R.swLevels[lv])); SWOUT.push(row('Expert at Elite', R.swTop)); }
  SWOUT.push('', `### Swing: the Daily Round at Amateur (the Daily's default; 3 holes, ${R.swDaily.first.n / (2 * K)} real days from 2026-11-04)`, '', ...head);
  for (const sk of L.SKILL_IDS) SWOUT.push(row(L.SKILLS[sk].label, R.swDaily[sk]));
  SWOUT.push(row('First go, first Daily at Beginner (the guided hole first)', R.swGuided), '', `The guided hole (the first hole of a new golfer's first Daily) is finished without a pick-up by ${pc(R.swGuided.firstHole)} of first-go golfers.`);
  SWOUT.push('', '### Swing: the Weekend 9 at Amateur', '', ...head); for (const sk of Object.keys(R.swWeekend)) SWOUT.push(row(L.SKILLS[sk].label, R.swWeekend[sk]));
  const ids = Object.keys(R.swRange.median), RS = Object.keys(R.swRange);
  SWOUT.push('', '### Swing: the Range at Amateur, every hole at its middle pin (strokes to par; picked up, if any)', '', `| Hole | Par | ${RS.map(sk => L.SKILLS[sk].label).join(' | ')} |`, `|---|---|${RS.map(() => '---').join('|')}|`);
  for (const id of ids) SWOUT.push(`| ${R.swRange.median[id].name} (${id}) | ${R.swRange.median[id].par} | ${RS.map(sk => { const h = R.swRange[sk][id]; return sg(h.toPar) + (h.picked ? `, ${pc(h.picked)} picked up` : ''); }).join(' | ')} |`);
}
const text = out.join('\n') + '\n', swText = SWOUT.join('\n') + '\n';
const put = (cur, a, z, t) => cur.indexOf(a) < 0 ? cur : cur.slice(0, cur.indexOf(a) + a.length) + '\n' + t + cur.slice(cur.indexOf(z));
if (argv.includes('--no-doc')) process.stdout.write((OLD ? text : '') + (R.swDaily ? swText : ''));
else { const doc = path.resolve(__dirname, '../../DIFFICULTY.md'); let cur = fs.readFileSync(doc, 'utf8');
  if (OLD) cur = put(cur, '<!-- difficulty:start -->', '<!-- difficulty:end -->', text); if (R.swDaily) cur = put(cur, '<!-- swing:start -->', '<!-- swing:end -->', swText);
  fs.writeFileSync(doc, cur); log('DIFFICULTY.md updated'); }
log(`done in ${opt('from', null) ? Math.round((Date.now() - t0) / 1000) : R.seconds} s`);
