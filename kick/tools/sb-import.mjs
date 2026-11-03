// Local only importer for Big Moments from StatsBomb open data (events + 360 freeze frames).
// StatsBomb's licence forbids redistributing the data or anything that provides it to a third party (see kick/DATA-LICENSES.md),
// so this writes to kick/data/local/ (gitignored) and nothing it makes may be committed or deployed.
// Usage: node kick/tools/sb-import.mjs [matchId:label ...]   default: two finals with 360 data
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), require = createRequire(import.meta.url), BM = require('../bigmoments.js');
const OUT = path.join(here, '..', 'data', 'local'), CACHE = path.join(OUT, 'cache'); fs.mkdirSync(CACHE, { recursive: true });
const RAW = 'https://raw.githubusercontent.com/statsbomb/open-data/master/data';
const args = process.argv.slice(2), list = (args.length ? args : ['3795506:a continental final', '3869685:a world final']).map(a => { const [id, ...l] = a.split(':'); return { id, label: l.join(':') || 'a final' }; });
async function get(kind, id) { const f = path.join(CACHE, `${kind}_${id}.json`); if (!fs.existsSync(f)) { const r = await fetch(`${RAW}/${kind}/${id}.json`); if (!r.ok) throw new Error(`${kind} ${id}: ${r.status}`); fs.writeFileSync(f, await r.text()); } return JSON.parse(fs.readFileSync(f, 'utf8')); }
const out = [];
for (const m of list) { const ev = await get('events', m.id), ff = await get('three-sixty', m.id), F = new Map(ff.map(f => [f.event_uuid, f])), byId = new Map(ev.map(e => [e.id, e]));
  const score = {}; let n = 0;
  for (const s of ev) { if (s.type.name !== 'Shot' || s.period > 4) continue; const goal = s.shot.outcome.name === 'Goal'; if (!goal) continue; const tm = s.team.id, opp = Object.keys(score).find(k => +k !== tm);
    const gd = (score[tm] || 0) - (opp ? score[opp] : 0); score[tm] = (score[tm] || 0) + 1; n++; if (s.shot.type.name !== 'Open Play') continue;
    const kp = s.shot.key_pass_id && byId.get(s.shot.key_pass_id), on = kp && F.has(kp.id) ? kp : F.has(s.id) ? s : null; if (!on) continue;
    const late = s.minute >= 80 ? 'late ' : '', what = n === 1 ? 'The opener' : gd === -1 ? (late ? "A late equaliser" : "An equaliser") : gd === 0 ? `A ${late}go ahead goal` : gd > 0 ? 'A goal to make it safe' : 'A goal back';
    const i = ev.indexOf(on), M = BM.toMoment(on, F.get(on.id), ev.slice(i + 1, i + 40), { id: `sb-${m.id}-${on.index}`, title: `${what}, ${m.label}`, note: 'StatsBomb open data, local only', source: 'statsbomb', gd });
    out.push(M); console.log(M.id, M.title, '| real:', M.real && M.real.label, '| seen', 22 - M.M.unseen); } }
fs.writeFileSync(path.join(OUT, 'bigmoments.json'), JSON.stringify({ attribution: 'Data: StatsBomb open data. Local use only, not for redistribution.', moments: out }));
console.log(`${out.length} moments written to ${path.relative(process.cwd(), path.join(OUT, 'bigmoments.json'))}`);
