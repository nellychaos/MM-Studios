// node core/audio/test.js: the rules of the shared audio engine (same PASS/FAIL style as core/conformance.js).
// Node has no WebAudio, so these checks cover what must hold with no page: no sound before a tap, the settings, the storage,
// and that every file and every call clip a game asks for is on disk.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..', '..');
const MA = require('./mm-studios-audio.js');
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + msg); };
const mem = init => { const m = new Map(Object.entries(init || {})); const fn = (k, v) => { if (v === undefined) return m.has(k) ? m.get(k) : null; if (v === null) m.delete(k); else m.set(k, String(v)); return null; }; fn.map = m; return fn; };

// ---- no sound before the first tap ----
{ const A = MA.create({ backend: mem(), bank: { hit: { files: ['hit_0.m4a'] } } });
  ok(A.debug().state === 'none' && !A.ready(), 'with no page (Node), no audio context is made at all');
  ok(A.play('hit') === null && A.say(['hit']) === false && A.sting('hit') === false, 'nothing plays before the first tap');
  A.music('music_menu'); ok(A.musicPlaying() === null, 'menu music asked for before a tap waits for the tap');
  let threw = false; try { A.unlockOn(undefined); A.crowdLevel(0.5); A.duck('crowd', 10, 0.2, 0.5); } catch (e) { threw = true; }
  ok(!threw, 'with no page, unlockOn, the crowd and the duck do nothing and do not throw'); }

// ---- the first tap never stalls play (the polish pass measured 83-245 ms when the reverb and noise were made in the tap) ----
// a stub AudioContext for Node: enough of WebAudio for the engine and the Sixes bank to run
class Param { constructor(v) { this.value = v || 0; } setValueAtTime() {} setTargetAtTime() {} linearRampToValueAtTime() {} exponentialRampToValueAtTime() {} cancelScheduledValues() {} }
class Node { constructor() { for (const k of ['gain', 'frequency', 'Q', 'threshold', 'knee', 'ratio', 'attack', 'release', 'pan', 'playbackRate', 'detune']) this[k] = new Param(1); this.buffer = null; } connect() {} start() {} stop() {} }
class Buf { constructor(c, n, sr) { this.numberOfChannels = c; this.length = n; this.sampleRate = sr; this.duration = n / sr; this.d = Array.from({ length: c }, () => new Float32Array(n)); } getChannelData(c) { return this.d[c]; } }
async function unlockCheck() {
  let decodes = 0;
  class Ctx { constructor() { this.sampleRate = 48000; this.currentTime = 0; this.state = 'suspended'; this.destination = new Node(); }
    resume() { this.state = 'running'; return Promise.resolve(); } suspend() { return Promise.resolve(); }
    createGain() { return new Node(); } createDynamicsCompressor() { return new Node(); } createConvolver() { return new Node(); } createBuffer(c, n, sr) { return new Buf(c, n, sr); }
    createBufferSource() { return new Node(); } createBiquadFilter() { return new Node(); } createOscillator() { return new Node(); } createStereoPanner() { return new Node(); }
    decodeAudioData(d, res) { decodes++; res(new Buf(1, 100, 48000)); } }
  const page = { AudioContext: Ctx, setTimeout, clearTimeout, console, performance, Promise, Float32Array, Math };
  page.window = page; vm.createContext(page); vm.runInContext(fs.readFileSync(path.join(__dirname, 'mm-studios-audio.js'), 'utf8'), page);
  const A = page.MMStudiosAudio.create({ backend: mem(), bank: { hit: { files: ['hit_0.m4a'] } } });
  A.prewarm(); const dp = A.debug();
  ok(dp.state === 'suspended' && !dp.unlocked && !dp.log.length && A.play('hit') === null, 'a context made early (idle, after the game is up) stays suspended and plays nothing before the tap');
  let made = 0; const C0 = page.AudioContext; page.AudioContext = class extends C0 { constructor() { super(); made++; } };
  const t0 = performance.now(); A.unlock(); const ms = performance.now() - t0, d0 = A.debug(); page.AudioContext = C0;
  ok(made === 0 && d0.unlocked, 'the tap only resumes the early context: no construction in the tap');
  ok(ms < 10, `the first tap returns in ${ms.toFixed(2)} ms (under 10 ms)`);
  ok(!d0.room && !d0.noise && decodes === 0, 'the tap builds no reverb, no noise and decodes nothing: that work runs after it');
  for (let i = 0; i < 200 && !(A.debug().room && A.debug().noise); i++) await new Promise(r => setTimeout(r, 5));
  ok(A.debug().room && A.debug().noise, 'the stadium reverb and the noise are ready a moment after the tap');
}

// ---- settings: one JSON key, mms.audio ----
{ const be = mem(), A = MA.create({ backend: be });
  ok(MA.KEY === 'mms.audio', 'the settings key follows the core naming rule (mms.audio)');
  const s = A.settings(); ok(s.volume === 0.8 && s.sound && s.music && s.calls, 'defaults: volume 0.8, sound, music and calls on');
  let seen = null; A.onChange(x => { seen = x; });
  A.set({ volume: 0.35, music: false });
  ok(JSON.parse(be(MA.KEY)).vol === 0.35 && JSON.parse(be(MA.KEY)).music === false, 'a change is written as one JSON value');
  ok(seen && seen.volume === 0.35 && seen.music === false, 'listeners hear each change');
  const B = MA.create({ backend: be }); ok(B.settings().volume === 0.35 && B.settings().music === false && B.settings().calls, 'a new page reads the saved settings');
  A.set({ volume: 7 }); ok(A.settings().volume === 1, 'the volume is clamped to 0..1');
  A.setEnabled(false); ok(!A.enabled() && JSON.parse(be(MA.KEY)).sound === false, 'setEnabled is the Sound switch (the M key)'); }

// ---- old game keys move over once ----
{ const be = mem({ sm_sound: '0' }), A = MA.create({ backend: be, legacy: { sound: 'sm_sound' } });
  ok(!A.settings().sound && JSON.parse(be(MA.KEY)).sound === false, "Smash's old sm_sound=0 moves over as Sound off");
  be('sm_sound', '1'); ok(!MA.create({ backend: be, legacy: { sound: 'sm_sound' } }).settings().sound, 'after the move the old key is not read again');
  const be2 = mem({ ss_sound: '1', ss_vol_master: '0.5' }); ok(MA.create({ backend: be2, legacy: { sound: 'ss_sound', volume: 'ss_vol_master' } }).settings().volume === 0.5, "Sixes' old master volume moves over"); }

// ---- storage that fails ----
{ ok(MA.create({ backend: mem({ 'mms.audio': '{not json' }) }).settings().volume === 0.8, 'a broken saved value gives the defaults');
  let threw = false;
  const g = global.localStorage; global.localStorage = { getItem() { throw new Error('private mode'); }, setItem() { throw new Error('full'); }, removeItem() {} };
  threw = false; try { const A = MA.create(); A.set({ volume: 0.4 }); ok(A.settings().volume === 0.4, 'with blocked storage the setting still lasts for the page'); } catch (e) { threw = true; }
  ok(!threw, 'blocked localStorage (private mode, full) never throws when the core is not loaded'); global.localStorage = g; }

// ---- the Smash bank: every file it asks for is on disk ----
{ global.MMStudiosAudio = MA;
  const ctx = { MMStudiosAudio: MA, setTimeout, clearTimeout, console };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(ROOT, 'smash/audio.js'), 'utf8'), ctx);
  const C = require(path.join(ROOT, 'smash/config.js')), opp = Object.keys(C.opponents).filter(k => !C.opponents[k].machine && C.opponents[k].calls !== false); // as game.js: the voiced opponents
  const S = ctx.SmashAudio.create({ opponents: opp, base: 'assets/audio/', shared: '../core/audio/shared/' });
  const files = S.engine.files(), missing = [];
  for (const f of files) for (const u of [f.url, f.map].filter(Boolean)) if (!fs.existsSync(path.join(ROOT, 'smash', u))) missing.push(u);
  ok(files.length > 40 && !missing.length, `every Smash sound file is on disk (${files.length} sources)` + (missing.length ? ': missing ' + missing.slice(0, 5).join(', ') : ''));
  const venues = ctx.SmashAudio.VENUES, names = ctx.SmashAudio.callNames(opp.concat('scout'));
  for (const v of venues) {
    const map = JSON.parse(fs.readFileSync(path.join(ROOT, 'smash/assets/audio/calls', v + '.json'), 'utf8')), have = new Set(Object.keys(map.clips));
    const lost = names.filter(n => !have.has(n)), segs = Object.values(map.clips).sort((a, b) => a[0] - b[0]);
    ok(!lost.length, `the ${v} umpire has every call (${names.length})` + (lost.length ? ': missing ' + lost.slice(0, 5).join(', ') : ''));
    ok(typeof map.t0 === 'number' && segs.every((s, i) => s[1] > 0 && (i === 0 || segs[i - 1][0] + segs[i - 1][1] <= s[0])), `the ${v} call sprite index is in order with no overlaps`);
  }
  ok(files.filter(f => f.lazy).every(f => /calls|crowd_bed|crowd_arrive|court_|menu_synth_[23]/.test(f.url)), "only the venue's calls and beds (and the second and third menu loops) are lazy: the rest loads after the first tap"); }


let sixesOut = null;
// ---- Sixes: a block is a soft willow thud, never a drive (Nelson 2026-10-26: "a block sounds the same as being bowled") ----
{ const SX = path.join(ROOT, 'sixes/prototype'), Csx = require(path.join(SX, 'config.js')), SimX = require(path.join(SX, 'sim.js'));
  class SxCtx { constructor() { this.sampleRate = 48000; this.currentTime = 0; this.state = 'running'; this.destination = new Node(); } resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); }
    createGain() { return new Node(); } createDynamicsCompressor() { return new Node(); } createConvolver() { return new Node(); } createBuffer(c, n, sr) { return new Buf(c, n, sr); }
    createBufferSource() { return new Node(); } createBiquadFilter() { return new Node(); } createOscillator() { return new Node(); } createStereoPanner() { return new Node(); } decodeAudioData(d, res) { res(new Buf(1, 100, 48000)); } }
  const page = { AudioContext: SxCtx, setTimeout, clearTimeout, console, performance, Promise, Math, location: { search: '' }, URLSearchParams, localStorage: { getItem() { return null; }, setItem() {} }, addEventListener() {}, removeEventListener() {}, document: { hidden: false, addEventListener() {}, getElementById() { return null; } } };
  const events = []; page.dispatchEvent = e => { events.push(e); return true; }; page.CustomEvent = class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } };
  page.window = page; vm.createContext(page); vm.runInContext(fs.readFileSync(path.join(SX, 'assets/audio.bundle.js'), 'utf8'), page);
  const AU = page.ScoutAudio.createAudio({ baseUrl: 'x/', sharedUrl: 'y/' });
  sixesOut = { AU, events, src: fs.readFileSync(path.join(SX, 'src/audio.js'), 'utf8') };
  const ball = (seed, speed) => { const S = SimX.create(Csx, seed, Object.keys(Csx.bowlers)[0]); let sw = false;
    for (let i = 0; i < Csx.hz * 6 && S.phase !== 'done'; i++) { if (!sw && S.releaseTick && S.tick >= S.releaseTick + Math.round(Csx.hz * 0.25)) { sw = true; SimX.input(S, { type: 'hips', hx: 1, open: 0 }); SimX.input(S, { type: 'swing', ax: 0, ay: 1, speed, loft: 0 }); } SimX.step(S); if (S.hit && !S.kinds) S.kinds = AU.playContact(S).kind; }
    return S; };
  let blocks = 0, dead = 0; for (let seed = 1; seed <= 20; seed++) { const S = ball(seed, 0.2 + 0.08 * (seed % 2)); if (/defence/.test(S.debug.shot || '')) { blocks++; if (S.kinds === 'dead') dead++; } }
  ok(blocks > 10 && dead === blocks, `every sim block (swing 0.20-0.28) sounds as a block, not a drive (${dead} of ${blocks})`);
  const src = fs.readFileSync(path.join(SX, 'src/audio.js'), 'utf8');
  ok(/sample\('stumps', \{[^}]*variant: 0/.test(src), 'bowled always plays the rattle of the stumps (not the low thump clips, close to a block)'); }

// ---- the Sixes kit ----
for (const g of ['kolkata', 'nw8', 'mcg']) {
  const p = path.join(ROOT, 'art/sound/sixes/calls', g + '.json');
  if (!fs.existsSync(p)) { console.log('SKIP the Sixes kit (art/sound/sixes not found)'); break; }
  const map = JSON.parse(fs.readFileSync(p, 'utf8'));
  ok(['appeal_howzat_0', 'ump_out', 'ump_not_out', 'ump_four', 'ump_six', 'ump_wide', 'ump_no_ball'].every(c => map.clips[c]) && fs.existsSync(p.replace('.json', '.m4a')), `the ${g} cricket umpire sprite has its calls`);
}

// ---- Smash footsteps: a soft step per stride, never bunched (Nelson 2026-10-23: the clay steps bunched) ----
{ const C = require(path.join(ROOT, 'smash/config.js')), Sim = require(path.join(ROOT, 'smash/sim.js')), Steps = require(path.join(ROOT, 'smash/steps.js'));
  let T = 0, steps = 0, slides = 0, close = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const S = Sim.create(C, { seed, opp: 'borg', surface: 'clay', server: 'O', side: 'deuce' }), rand = Sim.rng(seed), st = Steps.create(), last = { H: -9, O: -9 };
    let acc = 0, t = 0;
    while (!S.result && t < 40) {
      const dt = (1 / 60) * (0.5 + Math.random()); t += dt; acc += dt; let n = 0; // uneven frames, as on a phone
      while (acc >= 1 / C.hz && n < 48) { for (const e of Sim.bot(S, { rand, noiseMs: 18 })) Sim.input(S, e); Sim.step(S); acc -= 1 / C.hz; n++; }
      for (const who of ['H', 'O']) for (const ev of Steps.update(st, who, S.pl[who], dt, t)) { if (ev.k === 'step') steps++; else slides++; if (t - last[who] < 0.22) close++; last[who] = t; }
    }
    T += t;
  }
  ok(close === 0, `no player has two footsteps closer than 0.22 s (${steps} steps, ${slides} slides in ${T.toFixed(0)} s of clay rallies)`);
  ok(steps / T > 1 && steps / T < 7 && slides / T < 1.5, `a running pace for two players: ${(steps / T).toFixed(1)} steps and ${(slides / T).toFixed(2)} slides a second`); }

// ---- size: what one Smash match on a phone loads (every eager file, plus the largest venue's umpire and crowd beds) ----
{ const ctx = { MMStudiosAudio: MA, setTimeout, clearTimeout, console }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(ROOT, 'smash/audio.js'), 'utf8'), ctx);
  const C = require(path.join(ROOT, 'smash/config.js')), opp = Object.keys(C.opponents).filter(k => !C.opponents[k].machine && C.opponents[k].calls !== false); // as game.js: the voiced opponents
  const files = ctx.SmashAudio.create({ opponents: opp, base: 'assets/audio/', shared: '../core/audio/shared/' }).engine.files();
  const sz = u => fs.statSync(path.join(ROOT, 'smash', u)).size, eager = files.filter(f => !f.lazy).reduce((a, f) => a + sz(f.url), 0);
  const BEDS = { grass: ['crowd_bed_vintage', 'crowd_bed_short', 'crowd_bed_hot'], hard: ['crowd_bed', 'crowd_bed_short', 'crowd_bed_hot'], clay: ['crowd_bed', 'crowd_bed_vintage', 'crowd_bed_hot'], nyc: ['crowd_bed', 'crowd_bed_short', 'crowd_bed_hot'], carpet: ['crowd_bed_short', 'crowd_bed_vintage', 'crowd_bed_hot'] };
  const venue = v => sz(`assets/audio/calls/${v}.m4a`) + BEDS[v].concat('crowd_arrive_0').reduce((a, b) => a + sz(`../core/audio/shared/${b}.m4a`), 0);
  const worst = Math.max(...ctx.SmashAudio.VENUES.map(venue)), total = eager + worst;
  ok(total < 1.5 * 1024 * 1024, `one Smash match loads ${(total / 1024 / 1024).toFixed(2)} MB of audio at most (${(eager / 1024).toFixed(0)} KB for every match, ${(worst / 1024).toFixed(0)} KB for the largest venue; target under 1.5 MB)`); }

// ---- the menu music (Nelson 2026-11-10): relaxing synthwave on the menus and the hub, no music in play ----
{ const SH = path.join(ROOT, 'core/audio/shared'), tracks = [1, 2, 3].map(i => `menu_synth_${i}.m4a`);
  ok(tracks.every(t => fs.existsSync(path.join(SH, t)) && fs.statSync(path.join(SH, t)).size < 450 * 1024) && !fs.existsSync(path.join(SH, 'music_menu.m4a')),
    'the three synthwave menu loops are in core/audio/shared (each under 450 KB); the old menu loop is gone');
  const lic = fs.readFileSync(path.join(ROOT, 'art/sound/LICENSES.md'), 'utf8');
  ok(tracks.every(t => lic.includes(t)) && /synthwave\.py/.test(lic), 'every menu loop is listed in art/sound/LICENSES.md with the code that made it');
  const A = MA.create({ backend: mem() }), list = A.menuMusic(2, 1), fl = A.files();
  ok(list.join() === 'menu_synth_2,menu_synth_3,menu_synth_1' && fl.filter(f => !f.lazy).map(f => f.url).join() === '../core/audio/shared/menu_synth_2.m4a' && A.debug().trims.music === 0.4,
    'menuMusic(first): the first loop loads at once, the other two only later, at one level (0.4) in every game');
  const src = n => fs.readFileSync(path.join(ROOT, n), 'utf8'), g = src('golf-v3/game.js'), ui = src('golf-v3/ui/ui.js');
  ok(!/music_menu/.test(src('smash/audio.js') + src('sixes/prototype/src/audio.js') + src('golf-v3/audio.js')) && /E\.music\(MENU/.test(src('smash/audio.js')) && /E\.music\(m \? MENU : null/.test(src('sixes/prototype/src/audio.js')),
    'Smash and Sixes play the synthwave playlist on their menus');
  ok(/classList\.add\('play'\); AU\.music\(false\)/.test(g) && /dataset\.card = 'end'; AU\.music\(true\)/.test(g) && !/AU\.music\(s\.music|AU\.music\(on/.test(ui) && !/function pluck|PROG =/.test(src('golf-v3/audio.js')),
    'Swing: no music in a round (the code-made loop is gone); the menu loop comes back at the result card and the menus');
  ok(/core\/audio\/mm-studios-audio\.js/.test(src('index.html')) && /menuMusic\(/.test(src('index.html')), 'the hub plays the menu loops from the first tap'); }

// ---- Swing on the core engine (2026-11-03): golf/audio.js is gone, every file is on disk and licensed, every sound runs ----
let swingRun = null;
{ const GV = path.join(ROOT, 'golf-v3'), src = fs.readFileSync(path.join(GV, 'audio.js'), 'utf8'), page = fs.readFileSync(path.join(GV, 'index.html'), 'utf8');
  ok(!fs.existsSync(path.join(ROOT, 'golf/audio.js')) && !/golf\/audio\.js/.test(page) && /core\/audio\/mm-studios-audio\.js"><\/script><script src="audio\.js"/.test(page),
    'Swing loads the core engine, then its own bank (golf-v3/audio.js); golf/audio.js is gone');
  class SwNode extends Node { disconnect() {} }
  class SwCtx { constructor() { this.sampleRate = 48000; this.currentTime = 0; this.state = 'running'; this.destination = new SwNode(); } resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); }
    createGain() { return new SwNode(); } createDynamicsCompressor() { return new SwNode(); } createConvolver() { return new SwNode(); } createBuffer(c, n, sr) { return new Buf(c, n, sr); }
    createBufferSource() { return new SwNode(); } createBiquadFilter() { return new SwNode(); } createOscillator() { return new SwNode(); } createStereoPanner() { return new SwNode(); } decodeAudioData(d, res) { res(new Buf(1, 4800, 48000)); } }
  const store = new Map(), ctx = { AudioContext: SwCtx, setTimeout, clearTimeout, setInterval, clearInterval, console, performance, Promise, Math, Float32Array, Date, String, location: { search: '' },
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    fetch: () => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) }), addEventListener() {}, document: { readyState: 'complete', hidden: false, addEventListener() {}, getElementById() { return null; } } };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'mm-studios-audio.js'), 'utf8'), ctx); vm.runInContext(src, ctx);
  const GA = ctx.GolfAudio, files = GA.engine.files(), missing = files.filter(f => !fs.existsSync(path.join(GV, f.url))).map(f => f.url);
  ok(files.length > 60 && !missing.length, `every Swing sound file is on disk (${files.length} files)` + (missing.length ? ': missing ' + missing.slice(0, 5).join(', ') : ''));
  // every recording in golf-v3/audio has a row in its LICENSES.md (a row may name a range: driver_1-4.m4a)
  const lic = fs.readFileSync(path.join(GV, 'audio/LICENSES.md'), 'utf8'), listed = f => {
    if (lic.includes('| ' + f + ' |')) return true; const m = /^(.*)_(\d+)\.m4a$/.exec(f); if (!m) return false;
    return [...lic.matchAll(new RegExp('\\| ' + m[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '_(\\d+)-(\\d+)\\.m4a \\|', 'g'))].some(r => +m[2] >= +r[1] && +m[2] <= +r[2]); };
  const unl = fs.readdirSync(path.join(GV, 'audio')).filter(f => f.endsWith('.m4a') && !listed(f));
  ok(!unl.length, 'every Swing recording has a source and a licence in golf-v3/audio/LICENSES.md' + (unl.length ? ': not listed ' + unl.join(', ') : ''));
  ok(files.filter(f => f.lazy).every(f => /_bed|_wind|gull|pigeon|woodpk|rook|gust|menu_synth_[12]/.test(f.url)), 'only the course beds, the flag, the birds and two menu loops are lazy: a round loads its own course');
  swingRun = async () => { GA.engine.unlock(); const eager = files.filter(f => !f.lazy).length;
    for (let i = 0; i < 200 && GA.engine.loaded().length < eager - 6; i++) await new Promise(r => setTimeout(r, 20));   // the eager sounds decode after the tap
    // a putt and the three near misses first, then a holed ball: the cup recording only on the holed ball (Nelson 2026-11-10)
    const names = () => GA.engine.debug().log.map(e => e.name), wait = ms => new Promise(r => setTimeout(r, ms));
    GA.play('putt', 0.5); GA.play('lip', 'lip', [0, 300]); GA.play('lip', 'over', [0, 300]); GA.play('lip', 'horseshoe', [0, 300]); await wait(400);
    const nearMiss = names(); GA.play('cup', null, [0, 300]); await wait(100); const holed = names();
    GA.gallery(40); GA.sky({ mph: 14, weather: 'clear', time: 'day' }); GA.scene('links'); GA.music(true); GA.wind(18); GA.flag(true); GA.ear(0, 0, 0);
    for (const [n, a, at] of [['ui'], ['whoosh', { p: 0.9, club: 'D' }], ['hit', { p: 0.9, club: 'D', lie: 'fairway', q: 1 }], ['hit', { p: 0.5, club: '7i', lie: 'bunker', q: 0.4 }], ['hit', { p: 0.6, club: 'SW', lie: 'rough', q: 0.9 }],
      ['putt', 0.4], ['land', 'fairway', [10, 120]], ['land', 'green', [2, 300]], ['land', 'rough', [-20, 200]], ['land', 'bunker', [0, 250]], ['land', 'path', [5, 90]], ['land', 'water', [0, 210]],
      ['tree', null, [30, 150]], ['pin', null, [0, 300]], ['lip', null, [0, 300]], ['cup', null, [0, 300]], ['chime', 2], ['clap', 1], ['react', 'near']]) GA.play(n, a, at);
    await new Promise(r => setTimeout(r, 1200)); const st = GA.state();
    GA.set({ vol: 0.5, music: false }); const s = GA.settings(), saved = JSON.parse(store.get('mms.audio') || '{}');
    GA.music(false); GA.sky(null);
    return { st, s, saved, log: GA.engine.debug().log.map(e => e.name), nearMiss, holed }; }; }

(async () => { await unlockCheck();
  if (swingRun) { const { st, s, saved, log, nearMiss, holed } = await swingRun();
    ok(nearMiss.includes('sputt') && nearMiss.filter(n => n === 'k_rattle').length === 6 && !nearMiss.includes('scup') && holed.filter(n => n === 'scup').length === 1,
      `the cup recording plays only on a holed ball: a putt plays the putt strike, a lip-out, an over-the-hole and a horseshoe play rim clicks (${nearMiss.join(', ')})`);
    { const g = fs.readFileSync(path.join(ROOT, 'golf-v3/game.js'), 'utf8'), calls = g.match(/AU\.play\('cup'/g) || [];
      ok(calls.length === 1 && /if \(r\.holed\) \{ AU\.play\('cup'/.test(g) && /AU\.play\('lip', r\.lip/.test(g), "the game asks for the cup sound only when the sim says the ball is holed, and passes the kind of near miss"); }
    ok(!st.err, 'every Swing sound runs on the engine with no error' + (st.err ? ': ' + st.err : ''));
    ok(['driver', 'iron', 'wedge', 'lground', 'pin', 'water', 'scup', 'clap', 'ooh', 'gallery'].every(n => log.includes(n)), `the strike, the landing, the pin, the water, the cup and the gallery play recordings (${log.length} sounds)`);
    ok(st.amb && st.ambKind === 'links' && st.music === 'menu_synth_3' && st.gallery === 40, 'a links round starts its course bed; the menu loop plays when asked; the hole reports its gallery');
    ok(s.volume === 0.5 && s.vol === 0.5 && s.music === false && saved.vol === 0.5 && saved.music === false, 'Swing reads and writes the shared settings key mms.audio (Volume, Sound, Music)'); }
  // ---- Sixes: no spoken Out or Play; a dismissal is one trigger for the umpire's finger and the crowd (Nelson 2026-10-26) ----
  if (sixesOut) { const { AU, events, src } = sixesOut;
    ok(!/say\('ump_out'/.test(src) && !/say\('ump_play'/.test(src), 'the umpire never says "Out" or "Play"');
    const at = async how => { events.length = 0; const t0 = Date.now(); AU.umpireCall({ how, out: true, runs: 0 }, null); for (let i = 0; i < 80 && !events.length; i++) await new Promise(r => setTimeout(r, 20)); return events.length ? Date.now() - t0 : -1; };
    const caught = await at('CAUGHT'), lbw = await at('LBW'), bowled = await at('BOWLED');
    ok(caught >= 480 && caught < 650 && lbw >= 680 && lbw < 850 && bowled >= 1280 && bowled < 1450, `the umpire's signal event: caught ${caught} ms (500), LBW ${lbw} ms (700), bowled ${bowled} ms (no signal; after the replay pause)`);
    ok(/FINGER_UP = 0\.37/.test(src) && /setTimeout\(crowd, Math\.round\(FINGER_UP \* 1000\)\)/.test(src), 'the crowd responds 0.37 s after the event, on the raised finger'); }
console.log(`\n${pass} passed, ${fail} failed (mm-studios-audio ${MA.version})`);
process.exitCode = fail ? 1 : 0;
})();
