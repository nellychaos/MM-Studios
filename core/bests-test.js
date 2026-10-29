// node core/bests-test.js: personal bests (mm-studios-bests.js, DEPTH.md section 8). npm test runs it after the progress checks.
const B = require('./mm-studios-bests.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const mem = () => { const m = new Map(); const f = (k, v) => { if (v === undefined) return m.has(k) ? m.get(k) : null; if (v === null) m.delete(k); else m.set(k, String(v)); return null; }; f.map = m; return f; };

// the key: the id plus a fingerprint of the challenge; words and key order do not change it, numbers and rules do
const drill = { label: 'Rally', feed: { speed: 24, depth: 0.8 }, balls: 20 };
const k0 = B.fingerprint('drill:rally', drill);
ok(k0.startsWith('drill:rally@') && k0 === B.fingerprint('drill:rally', { balls: 20, feed: { depth: 0.8, speed: 24 }, label: 'Rally' }), 'the key: the id and a fingerprint; the order of the keys does not change it');
ok(k0 === B.fingerprint('drill:rally', Object.assign({}, drill, { label: 'Rally from the baseline', blurb: 'new words', name: 'x', cast: { line: 'y' } })), 'a rename (label, blurb, name, cast) keeps the key');
ok(k0 !== B.fingerprint('drill:rally', Object.assign({}, drill, { feed: { speed: 26, depth: 0.8 } })) && k0 !== B.fingerprint('drill:rally', Object.assign({}, drill, { balls: 10 })), 'a changed feed or ball count makes a new key');
ok(B.fingerprint('d', { rule: s => s.ok }) !== B.fingerprint('d', { rule: s => s.ok && s.hit }) && B.fingerprint('d', { cache_: 1, a: 1 }) === B.fingerprint('d', { a: 1 }), 'a changed rule (a function) makes a new key; build caches (a trailing _) are left out');
ok(B.fingerprint('d', { helper: 'advanced' }) !== B.fingerprint('d', { helper: 'elite' }), 'the helper is part of the challenge');

// records: first, a new best, not a best; practice kept apart; lower is better when asked
let now = 1000; const be = mem(), P = B.create({ game: 'test', backend: be, now: () => ++now });
let r = P.record('drill:rally', drill, 12, { meta: '12 of 20' });
ok(r.status === 'first' && P.best('drill:rally', drill).v === 12 && P.best('drill:rally', drill).meta === '12 of 20', 'the first go is "first" and becomes the best');
ok(P.record('drill:rally', drill, 11).status === '' && P.best('drill:rally', drill).v === 12, 'a worse go is not a best and leaves it as it was');
r = P.record('drill:rally', drill, 15); ok(r.status === 'best' && r.prev.v === 12 && P.best('drill:rally', drill).v === 15 && P.count('drill:rally', drill) === 3, 'a better go is a new best; the old one is returned; the goes are counted');
ok(P.record('drill:rally', drill, 15).status === '', 'an equal go is not a new best');
r = P.record('drill:rally', drill, 19, { practice: true }); ok(r.status === 'first' && P.best('drill:rally', drill).v === 15 && P.best('drill:rally', drill, { practice: true }).v === 19 && P.count('drill:rally', drill) === 4, 'a practice go is kept apart: the main best stays, and it is not counted');
ok(P.record('drill:rally', Object.assign({}, drill, { balls: 10 }), 3).status === 'first', 'a changed drill starts fresh');
ok(P.record('hole', null, 5, { lower: true }).status === 'first' && P.record('hole', null, 4, { lower: true }).status === 'best' && P.record('hole', null, 6, { lower: true }).status === '', 'lower is better when asked (strokes, seconds)');
ok(P.record('x', null, NaN).status === '' && !P.best('x', null), 'a value that is not a number is ignored');

// storage: one key per game, read again by a new page; a size limit that keeps the newest
ok([...be.map.keys()].join() === 'mms.bests.test', 'storage: one key, mms.bests.<game>');
const Q = B.create({ game: 'test', backend: be }); ok(Q.best('drill:rally', drill).v === 15 && Q.best('hole', null).v === 4, 'a new page reads the same bests');
{ const be2 = mem(); let t = 0; const L = B.create({ game: 'big', backend: be2, now: () => ++t }); for (let i = 0; i < B.LIMIT + 50; i++) L.record('c' + i, { i }, i);
  const n = Object.keys(L.all()).length; ok(n === B.LIMIT && L.best('c' + (B.LIMIT + 49), { i: B.LIMIT + 49 }) && !L.best('c0', { i: 0 }) && be2(B.KEY('big')).length < 64000, `the limit keeps the newest ${B.LIMIT} bests (${Math.round(be2(B.KEY('big')).length / 1024)} KB)`); }
{ const be3 = mem(); be3('mms.bests.bad', '{not json'); const X = B.create({ game: 'bad', backend: be3 }); ok(X.record('a', null, 1).status === 'first', 'an unreadable save starts empty'); }

// the result mark: the core chip, only for a beaten best
ok(B.chip({ status: 'best' }).includes('mms-chip') && B.chip({ status: 'best' }).includes('New best') && B.chip({ status: 'first' }) === '' && B.chip({ status: '' }) === '' && B.chip(null) === '', 'the "New best" chip shows only when an old best was beaten');
ok(!/[–—]|!/.test(B.chip({ status: 'best' })), 'the chip words have no dashes or exclamation marks');
// the rule: no sim and no daily store
const src = require('fs').readFileSync(require('path').join(__dirname, 'mm-studios-bests.js'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
ok(!/\b(Sim|SmashSim)\b|\.(start|progress|save|leave)\(|serverStore|mms\.daily/.test(src), 'the bests code never calls a sim or the daily store');

console.log(`\n${pass} passed, ${fail} failed (mm-studios-bests)`);
process.exitCode = fail ? 1 : 0;
