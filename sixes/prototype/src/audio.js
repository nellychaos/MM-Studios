// Scout Sixes dynamic audio: physics-driven bat contact, ambient, crowd, muted rabbit fielder calls, the umpire's calls.
// 2026-10-23: on the shared MM Studios engine (core/audio/mm-studios-audio.js, art/sound/SIXES.md): its context, buses, settings
// (one master volume plus Sound, Music and Calls; Nelson), the recorded bat, stumps and crowd files, the menu music and one umpire
// voice per ground. The code-made layers below play on the engine's buses. Without the engine the old graph still works.
// Prefer short samples + procedural layers with pitch/filter/gain modulation over canned one-shots per named shot.
// Pure observer: never writes to the sim. Outcomes come from S.debug / S.result / field director plan.
import { HK } from './hooks.js'; // the shared __ handles: window on a dev host, private on the live site

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const pick = (arr, last) => {
  if (!arr || !arr.length) return null;
  if (arr.length === 1) return arr[0];
  let i = (Math.random() * arr.length) | 0;
  if (arr[i] === last) i = (i + 1) % arr.length;
  return arr[i];
};

const SAMPLE_FILES = {
  woodH: ['impactWood_heavy_000', 'impactWood_heavy_001', 'impactWood_heavy_002'],
  woodM: ['impactWood_medium_000', 'impactWood_medium_001', 'impactWood_medium_002'],
  woodL: ['impactWood_light_000', 'impactWood_light_001', 'impactWood_light_002'],
  plank: ['impactPlank_medium_000', 'impactPlank_medium_001', 'impactPlank_medium_002'],
  nick: ['impactGeneric_light_000', 'impactGeneric_light_001', 'impactGeneric_light_002'],
  soft: ['impactSoft_medium_000', 'impactSoft_medium_001', 'impactSoft_heavy_000'],
  punch: ['impactPunch_medium_000', 'impactPunch_heavy_000'],
  step: ['footstep_grass_000', 'footstep_grass_001', 'footstep_grass_002', 'footstep_grass_003', 'footstep_grass_004'],
  bell: ['impactBell_heavy_000'],
  uiClick: ['click_001', 'click_002'],
  uiOk: ['confirmation_001', 'confirmation_002'],
  uiBong: ['bong_001'],
};

/**
 * Contact → sound mapping (driven by sim debug, not shot name):
 *
 * | Signal              | Source                         | Sound effect                                      |
 * |---------------------|--------------------------------|---------------------------------------------------|
 * | contact=EDGE        | |e| > edgeT                     | thin high nick + short scrape; gasp crowd         |
 * | contact=SWEET       | sweet>0.8, mid face            | bright wood crack + short room; ear flick optional|
 * | contact=mistimed    | sweet low / timing off         | muffled low thud, duller filter                   |
 * | timingErrMs         | ms late(+)/early(-)            | skews pitch slightly; large |err| softens attack  |
 * | sweet (0..1)        | height on blade vs sweet spot  | toe/heel → duller, shorter; middle → brighter     |
 * | |e| (line)          | lateral on face                | toward edge → more scrape / less body             |
 * | batSpeedF (0..1)    | timing gaussian                | gain & brightness ∝ speed                         |
 * | exitSpeed (m/s)     | post-contact velocity          | pitch & room wetness ∝ exit                       |
 * | launchDeg / loft    | elev                           | lofted → slightly airier high shelf               |
 * | shot speed<0.15     | defence                        | soft dead-bat thock, almost no room               |
 * | result 4/6          | boundary                       | rope thump + clap/roar                            |
 * | result out          | bowled/caught                  | stumps clatter or glove thump + groan             |
 * | bounce              | B.bounced rising edge          | leather-on-pitch thud scaled by vz                |
 * | runup               | phase=runup                    | grass footfalls, tempo from runup progress        |
 * | fielder dive/slide  | field plan actor action start  | muted rabbit effort chirp (sparse, spatial)       |
 * | fielder catch/throw | plan kind / throw release      | short whoop / chirp, ducked under bat crack       |
 */

export function createAudio(opts = {}) {
  const base = opts.baseUrl || 'assets/audio/';
  const url = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
  const quietUrl = url.has('mute') || url.get('audio') === 'off';
  const debugOn = url.has('audiodebug') || url.get('audio') === 'debug';

  const MA = typeof window !== 'undefined' ? window.MMStudiosAudio : null;
  const E = MA ? MA.create({ base, shared: opts.sharedUrl || '../../core/audio/shared/', legacy: { sound: 'ss_sound', volume: 'ss_vol_master' } }) : null;
  const sh = (name, n, bus, pri = 1) => ({ files: n ? Array.from({ length: n }, (_, i) => `${name}_${i}.m4a`) : [name + '.m4a'], shared: true, bus, pri });
  // the crowd (Nelson 2026-10-23: gentle murmuring and chatter, not raucous): the vintage murmur with a little chatter; the busy
  // layer only comes in for a boundary. The nets have no crowd at all, only a park: birds, a little wind, distant traffic.
  // Nelson (2026-10-24): no whistles, a calm warm murmur. The short stadium bed is out (a whistle in about a quarter of its
  // frames); the calm bed low-passed at 1.5 kHz is the murmur (whistles under 1% of frames), the vintage bed at 1.2 kHz the chatter.
  // audio-realism (2026-10-29): the ground itself (a real cricket ground: birds, wind, distant voices) sits under everything, and a real
  // cricket crowd murmur leads; the stadium beds stay low under it, the hot bed only for a boundary.
  const CROWD_BED = [{ name: 'ground_bed', gain: () => 0.35 }, { name: 'crowd_cricket_bed', gain: v => 0.05 + 0.5 * Math.min(1, v * 1.5), lp: 4000 },
    { name: 'crowd_bed', gain: v => 0.05 + 0.3 * Math.min(1, v * 1.4), lp: 1500 }, { name: 'crowd_bed_vintage', gain: v => 0.25 * Math.min(1, v * 1.6), lp: 1200 },
    { name: 'crowd_bed_hot', gain: v => 0.45 * Math.pow(Math.max(0, v - 0.55) / 0.45, 1.5), lp: 1800 }];
  const NETS_BED = [{ name: 'nets_amb', gain: () => 0.9 }];
  let netsMode = false, nextClapAt = 0;
  // a rare, soft clap or two somewhere in the stands (about every 7-18 s): a small sign of life in a calm crowd
  function standClaps() {
    if (!E || !E.ok() || netsMode) return; const t = E.now(); if (t < nextClapAt) return;
    if (nextClapAt) { const S = E.synth, bus = S.bus('crowd'), n = Math.random() < 0.7 ? 1 : 2;
      for (let i = 0; i < n; i++) S.burst(t + i * rand(0.18, 0.28), 'bandpass', rand(1200, 1900), 1.4, rand(0.012, 0.022), 0.016, bus); }
    nextClapAt = t + rand(7, 18);
  }
  // the ground's own air (the quality pass, 2026-11-19): a few code-made sounds that only that ground has, low under the crowd. Bridgetown:
  // the sea past the bowl (a swell rolls in and breaks, every 7-12 s); Wellington: the wind in gusts; Dharamsala: a thin cold wind off the
  // peaks; the village green: a blackbird now and then; Cape Town: a gull. The big bowls have none: their crowd is the sound.
  const AIR = { bridgetown: 'sea', wellington: 'gust', dharamsala: 'breeze', village: 'bird', capetown: 'gull' };
  let airAt = 0, airKind = null;
  function swell(at, f0, f1, peak, rise, fall, pan, dest) { const ac = E.ctx(), nb = E.synth.noise(); if (!ac || !nb) return;
    const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(f0, at); f.frequency.linearRampToValueAtTime(f1, at + rise); f.frequency.linearRampToValueAtTime(f0, at + rise + fall);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(peak, at + rise); g.gain.exponentialRampToValueAtTime(0.0001, at + rise + fall);
    let n = g; if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); n = p; }
    s.connect(f); f.connect(g); n.connect(dest); s.start(at, Math.random() * 1.5); s.stop(at + rise + fall + 0.1); }
  function groundAir(C) {
    const kind = C && !C.nets ? AIR[C.venue] || null : null; if (kind !== airKind) { airKind = kind; airAt = 0; }
    if (!kind || !E || !E.ok()) return; const t = E.now(); if (t < airAt) return;
    const S = E.synth, bus = S.bus('crowd');
    if (airAt) {
      if (kind === 'sea') { const pan = rand(-0.7, -0.3); swell(t, 220, 900, rand(0.05, 0.08), rand(1.4, 2.0), rand(2.6, 3.4), pan, bus); S.burst(t + rand(1.5, 1.9), 'highpass', 2600, 0.5, rand(0.012, 0.02), 1.6, bus); }
      else if (kind === 'gust') swell(t, 260, rand(900, 1300), rand(0.05, 0.085), rand(1.2, 2.2), rand(2.0, 3.2), rand(-0.4, 0.4), bus);
      else if (kind === 'breeze') swell(t, 300, rand(700, 1000), rand(0.025, 0.04), rand(2.0, 3.0), rand(3.0, 4.0), rand(-0.3, 0.3), bus);
      else if (kind === 'bird') { const f = rand(2400, 3200), n = 3 + Math.floor(rand(0, 4)); for (let i = 0; i < n; i++) S.tone(t + i * rand(0.11, 0.2), 'sine', f * rand(0.9, 1.2), f * rand(1.1, 1.45), rand(0.006, 0.011), rand(0.06, 0.12), bus); }
      else if (kind === 'gull') { const n = 2 + Math.floor(rand(0, 2)); for (let i = 0; i < n; i++) S.tone(t + i * rand(0.28, 0.4), 'triangle', rand(1300, 1550), rand(850, 1000), rand(0.006, 0.01), rand(0.22, 0.3), bus); }
    }
    airAt = t + (kind === 'sea' ? rand(7, 12) : kind === 'gust' ? rand(5, 9) : kind === 'breeze' ? rand(8, 14) : kind === 'bird' ? rand(6, 13) : rand(14, 26));
  }
  // the ground's umpire (art/sound/sixes/calls): the village plays the London voice, Bridgetown the Melbourne one; the nets have none
  const CALLS = { subcontinent: 'kolkata', english: 'nw8', aussie: 'mcg', village: 'nw8', bridgetown: 'mcg', wellington: 'mcg', capetown: 'nw8', dharamsala: 'kolkata' };
  if (E) {
    E.add({ bat_drive: { files: Array.from({ length: 4 }, (_, i) => `bat_middle_${i}.m4a`), pri: 0, gain: 1.2 }, // the middle of a real bat in the nets (LICENSES.md, v8)
      bat_toe: { files: Array.from({ length: 2 }, (_, i) => `bat_toe_${i}.m4a`), pri: 0, gain: 1.1 }, // toe or heel: a dull, short clunk
      bat_edge_thin: { files: ['bat_edge_thin_0.m4a', 'bat_edge_thin_1.m4a'], pri: 0 }, // a thin nick: higher, no body
      bat_edge_thick: { files: ['bat_edge_thick_0.m4a', 'bat_edge_thick_1.m4a'], pri: 0 }, // a thick edge: a little more body
      stumps_rattle: { files: ['stumps_0.m4a', 'stumps_3.m4a', 'stumps_4.m4a', 'stumps_5.m4a', 'stumps_6.m4a', 'stumps_7.m4a'], pri: 0 },
      ground_bed: { files: ['ground_bed.m4a'], bus: 'crowd', pri: 1 }, crowd_cricket_bed: sh('crowd_cricket_bed', 0, 'crowd'), crowd_swell: sh('crowd_swell', 2, 'crowd', 2), bat_block: { files: Array.from({ length: 5 }, (_, i) => `bat_block_${i}.m4a`), pri: 0, gain: 1.16 },
      stumps: { files: ['stumps_0.m4a', 'stumps_1.m4a', 'stumps_2.m4a'], pri: 0 },
      crowd_cheer: sh('crowd_cheer', 2, 'crowd'), crowd_gasp: sh('crowd_gasp', 1, 'crowd'), crowd_groan: sh('crowd_groan', 3, 'crowd'), crowd_ooh: sh('crowd_ooh', 4, 'crowd'),
      crowd_applause_small: sh('crowd_applause_small', 3, 'crowd'), crowd_applause_big: sh('crowd_applause_big', 1, 'crowd'), crowd_settle: sh('crowd_settle', 1, 'crowd', 2),
      crowd_bed: { files: ['crowd_bed.m4a'], shared: true, bus: 'crowd', pri: 1 }, crowd_bed_hot: { files: ['crowd_bed_hot.m4a'], shared: true, bus: 'crowd', pri: 2 },
      crowd_bed_vintage: { files: ['crowd_bed_vintage.m4a'], shared: true, bus: 'crowd', pri: 1 },
      nets_amb: { files: ['nets_amb_0.m4a', 'nets_amb_1.m4a'], bus: 'crowd', pri: 1 },
      music_menu: { files: ['music_menu.m4a'], shared: true, bus: 'music', pri: 3 } });
    for (const g of new Set(Object.values(CALLS))) E.sprite('calls_' + g, { file: 'calls/' + g, bus: 'calls', pri: 0, lazy: true });
    E.trim('crowd', 0.27); // broadcast distance: cricket a touch further back (-10.6 dB)
    E.bed(CROWD_BED);
    if (!quietUrl) E.unlockOn(window);
  }
  let ground = null; const callsKey = C => { const v = C && C.venue; return v && !(C && C.nets) ? CALLS[v] || null : null; };
  function say(clips, o) { if (!E || !ground) return false; return E.say([].concat(clips).map(c => `calls_${ground}/${c}`), o); }
  const sample = (name, o) => (E && E.ok() ? E.play(name, o) : null); // a recorded layer; null until it has loaded (the code layer plays anyway)

  let ctx = null, master = null, sfxBus = null, crowdBus = null, ambBus = null, callBus = null;
  let duckGain = null; // multiplies call+crowd under impacts
  let bedNode = null, bedFilter = null, bedGain = null;
  const buffers = Object.create(null);
  const lastPlayed = Object.create(null);
  const pool = []; // {src, started}
  let unlocked = false;
  let enabled = !quietUrl;
  let vols = {
    master: numStore('ss_vol_master', 0.85),
    sfx: numStore('ss_vol_sfx', 1),
    crowd: numStore('ss_vol_crowd', 0.55),
    calls: numStore('ss_vol_calls', 0.45),
  };
  if (quietUrl) vols.master = 0;

  // observer state
  let lastS = null, lastPhase = null, hadHit = false, hadBounce = false, hadResult = false;
  let lastContactAt = 0, lastCallAt = 0, lastStepAt = 0, lastStepIdx = -1;
  let lastActKey = null, lastThrowKey = null, lastChaseChirp = false;
  let contactDuckUntil = 0;
  let lastHud = null;
  let hudEl = null;

  function numStore(k, def) {
    try { const v = localStorage.getItem(k); if (v != null && v !== '') return clamp(+v, 0, 1.5); } catch (e) {}
    return def;
  }
  function setStore(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) {} }

  let gestured = false; // share: never create the AudioContext before a user gesture (autoplay policy)
  function ensureCtx() {
    if (E) { // the engine owns the context (made on the first tap) and the buses; the code layers play on them
      const c = E.ctx(); if (!c || quietUrl) return null; if (ctx === c) return ctx;
      ctx = c; gestured = true; sfxBus = E.synth.bus('sfx'); crowdBus = E.synth.bus('crowd'); callBus = sfxBus; master = sfxBus; // the rabbits' chirps are effects; Calls is the umpire
      ambBus = ctx.createGain(); ambBus.gain.value = 0.35; ambBus.connect(sfxBus); duckGain = null;
      return ctx;
    }
    if (ctx) return ctx;
    if (!gestured) return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = vols.master; master.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = vols.sfx; sfxBus.connect(master);
    crowdBus = ctx.createGain(); crowdBus.gain.value = vols.crowd;
    callBus = ctx.createGain(); callBus.gain.value = vols.calls;
    ambBus = ctx.createGain(); ambBus.gain.value = 0.35; ambBus.connect(master);
    duckGain = ctx.createGain(); duckGain.gain.value = 1;
    duckGain.connect(master);
    crowdBus.connect(duckGain);
    callBus.connect(duckGain);
    startCrowdBed();
    return ctx;
  }

  function applyVols() {
    if (!ctx || E) return; // the engine applies its own settings
    master.gain.setTargetAtTime(enabled ? vols.master : 0, ctx.currentTime, 0.05);
    sfxBus.gain.setTargetAtTime(vols.sfx, ctx.currentTime, 0.05);
    crowdBus.gain.setTargetAtTime(vols.crowd, ctx.currentTime, 0.05);
    callBus.gain.setTargetAtTime(vols.calls, ctx.currentTime, 0.05);
  }

  async function resume() {
    if (E) { if (!quietUrl && gestured) E.unlock(); const c = ensureCtx(); unlocked = !!(c && E.ready()); if (unlocked && !Object.keys(buffers).length) loadAll(); return; }
    const c = ensureCtx();
    if (!c) return;
    if (c.state === 'suspended') try { await c.resume(); } catch (e) {}
    unlocked = c.state === 'running';
    if (unlocked && !Object.keys(buffers).length) loadAll();
  }

  // the engine's state into this module's flags: the context after the first tap, and the Sound switch
  let loadQueued = false; // the Kenney buffers load on the next task, never inside the first tap (it stalled play, the polish pass found)
  function syncEngine() { if (!E) return; ensureCtx(); unlocked = !!(ctx && E.ready()); enabled = !quietUrl && E.enabled(); if (unlocked && !Object.keys(buffers).length && !loadQueued) { loadQueued = true; setTimeout(loadAll, 0); } }
  function unlockOnGesture() {
    const once = () => { gestured = true; resume(); window.removeEventListener('pointerdown', once, true); window.removeEventListener('keydown', once, true); };
    window.addEventListener('pointerdown', once, true);
    window.addEventListener('keydown', once, true);
  }
  unlockOnGesture();

  async function loadBuf(name) {
    if (buffers[name]) return buffers[name];
    try {
      const res = await fetch(base + name + '.ogg');
      if (!res.ok) return null;
      const ab = await res.arrayBuffer();
      const c = ensureCtx(); if (!c) return null;
      const buf = await c.decodeAudioData(ab.slice(0));
      buffers[name] = buf;
      return buf;
    } catch (e) { return null; }
  }
  function loadAll() {
    const names = new Set();
    for (const k of Object.keys(SAMPLE_FILES)) for (const n of SAMPLE_FILES[k]) names.add(n);
    names.forEach(n => loadBuf(n));
  }

  function playBuf(name, { bus = sfxBus, gain = 1, rate = 1, when = 0, offset = 0, dur = 0, pan = 0 } = {}) {
    if (E) syncEngine();
    if (!enabled || !ctx || !unlocked) return null;
    const buf = buffers[name]; if (!buf) return null;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.playbackRate.value = clamp(rate, 0.4, 2.4);
    const g = ctx.createGain(); g.gain.value = Math.max(0, gain);
    let node = src;
    if (ctx.createStereoPanner && Math.abs(pan) > 0.02) {
      const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1);
      src.connect(p); node = p;
    }
    node.connect(g); g.connect(bus || sfxBus);
    const t0 = ctx.currentTime + when;
    try {
      if (dur > 0) src.start(t0, offset, dur); else src.start(t0, offset);
    } catch (e) { return null; }
    lastPlayed[name] = name;
    return src;
  }

  function playGroup(group, opts) {
    const list = SAMPLE_FILES[group]; if (!list) return null;
    const name = pick(list, lastPlayed['g:' + group]);
    lastPlayed['g:' + group] = name;
    return playBuf(name, opts);
  }

  // ---- procedural helpers ----
  function noiseBuffer(seconds = 0.2) {
    const c = ensureCtx(); if (!c) return null;
    const n = Math.max(1, (seconds * c.sampleRate) | 0);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
  let sharedNoise = null;
  function getNoise() { return sharedNoise || (sharedNoise = noiseBuffer(1.0)); }

  function envGain(g, t0, a, d, s, r, peak = 1) {
    const p = g.gain; p.cancelScheduledValues(t0);
    p.setValueAtTime(0.0001, t0);
    p.exponentialRampToValueAtTime(Math.max(0.0001, peak), t0 + Math.max(0.001, a));
    p.exponentialRampToValueAtTime(Math.max(0.0001, peak * s), t0 + a + Math.max(0.001, d));
    p.exponentialRampToValueAtTime(0.0001, t0 + a + d + Math.max(0.01, r));
  }

  function buzz(freq, dur, { bus = sfxBus, gain = 0.2, type = 'triangle', detune = 0, when = 0 } = {}) {
    if (!enabled || !ctx || !unlocked) return;
    const t0 = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune;
    const g = ctx.createGain(); envGain(g, t0, 0.002, dur * 0.3, 0.4, dur * 0.7, gain);
    o.connect(g); g.connect(bus); o.start(t0); o.stop(t0 + dur + 0.05);
  }

  function noiseBurst({ bus = sfxBus, gain = 0.3, hp = 200, lp = 8000, dur = 0.08, when = 0, pan = 0 } = {}) {
    if (!enabled || !ctx || !unlocked) return;
    const t0 = ctx.currentTime + when;
    const src = ctx.createBufferSource(); src.buffer = getNoise(); src.loop = true;
    const hpF = ctx.createBiquadFilter(); hpF.type = 'highpass'; hpF.frequency.value = hp;
    const lpF = ctx.createBiquadFilter(); lpF.type = 'lowpass'; lpF.frequency.value = lp; lpF.Q.value = 0.7;
    const g = ctx.createGain(); envGain(g, t0, 0.001, dur * 0.25, 0.35, dur * 0.75, gain);
    let node = src; src.connect(hpF); hpF.connect(lpF);
    if (ctx.createStereoPanner && Math.abs(pan) > 0.02) {
      const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); lpF.connect(p); node = p;
    } else node = lpF;
    node.connect(g); g.connect(bus);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }

  function duck(ms = 180, depth = 0.25) {
    if (E) { if (ctx) E.duck('crowd', -20 * Math.log10(Math.max(0.05, depth)), ms / 1000 * 0.4, ms / 1000 * 0.6, 0.02); contactDuckUntil = performance.now() + ms; return; }
    if (!ctx || !duckGain) return;
    const t0 = ctx.currentTime;
    const g = duckGain.gain;
    g.cancelScheduledValues(t0);
    g.setValueAtTime(g.value, t0);
    g.linearRampToValueAtTime(depth, t0 + 0.02);
    g.linearRampToValueAtTime(1, t0 + ms / 1000);
    contactDuckUntil = performance.now() + ms;
  }

  // ---- crowd bed (procedural murmur) ----
  function startCrowdBed() {
    if (E) return; // the engine plays the recorded bed (crowdLevel)
    if (!ctx || bedNode) return;
    const src = ctx.createBufferSource(); src.buffer = getNoise(); src.loop = true;
    bedFilter = ctx.createBiquadFilter(); bedFilter.type = 'bandpass'; bedFilter.frequency.value = 480; bedFilter.Q.value = 0.6;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    bedGain = ctx.createGain(); bedGain.gain.value = 0.04;
    src.connect(bedFilter); bedFilter.connect(lp); lp.connect(bedGain); bedGain.connect(crowdBus);
    src.start();
    bedNode = src;
  }

  function setBedLevel(v) {
    if (E) { if (!netsMode) E.crowdLevel(clamp(v * 7, 0, 1), 0.4); return; } // the old 0.03-0.07 murmur scale onto the engine's 0..1
    if (!bedGain || !ctx) return;
    bedGain.gain.setTargetAtTime(clamp(v, 0, 0.12), ctx.currentTime, 0.3);
  }

  // ---- contact synthesis (core) ----
  function classifyContact(d, sw) {
    const edge = d.contact === 'EDGE';
    const miss = !d.contact || String(d.contact).startsWith('miss');
    const sweet = d.collide ? clamp(d.collide.e / 0.5, 0, 1) : (+d.sweet || 0); // v19: collision restitution at the impact point (middle ≈ 1, toe/splice/edge-ward lower)
    const eAbs = Math.abs(+d.e || 0);
    const timingMs = +d.timingErrMs || 0;
    const batF = +d.batSpeedF || 0;
    const exit = +d.exitSpeed || 0;
    const launch = +d.launchDeg || 0;
    // a block is the sim's defensive contact (d.defence: fdef or bdef, any swing up to the block speed) or a near-still bat.
    // The sim marks a block as a perfect middle (sweet 1), so without this a block played the full drive and wood knocks
    // (Nelson 2026-10-26: "a block sounds the same as being bowled").
    const defence = !!d.defence || !!(sw && sw.speed < 0.15);
    const loft = (sw && sw.loft > 0) || launch > 18;
    // blade height: c ~0..1, sweet around 0.45-0.55 typically; toe = high c, heel = low c
    const c = d.c == null ? 0.5 : +d.c;
    const toe = clamp((c - 0.72) / 0.35, 0, 1);
    const heel = clamp((0.28 - c) / 0.28, 0, 1);
    const offCentre = clamp(toe + heel + eAbs * 0.85, 0, 1);
    const quality = miss ? 0 : edge ? 0.15 + 0.2 * batF : clamp(sweet * 0.55 + batF * 0.3 + (1 - eAbs) * 0.15, 0, 1);
    let kind = 'miss';
    if (!miss) {
      if (edge) kind = (d.edgeThin ?? (eAbs > 0.85 ? 1 : 0)) >= 0.6 ? 'nick_thin' : 'nick_thick'; // v29: the sim's own thickness (a thin nick: the click)
      else if (defence) kind = 'dead';
      else if (sweet > 0.8 && eAbs < 0.35 && Math.abs(timingMs) < 40) kind = 'sweet';
      else if (sweet < 0.45 || Math.abs(timingMs) > 55 || offCentre > 0.7) kind = 'mistimed';
      else kind = 'solid';
    }
    return { kind, edge, miss, sweet, eAbs, timingMs, batF, exit, launch, defence, loft, toe, heel, offCentre, quality, c };
  }

  function playContact(S) {
    const d = S.debug || {}, sw = S.bat && S.bat.swing;
    const info = classifyContact(d, sw);
    lastHud = { ...info, shot: d.shot, contact: d.contact, t: performance.now() };
    if (info.miss) {
      // air swing: faint whoosh only
      noiseBurst({ gain: 0.04 * info.batF, hp: 400, lp: 2400, dur: 0.06 });
      updateHud();
      return info;
    }

    const rel = clamp(info.exit / 38, 0, 1.4); // ~38 m/s big hit
    const bright = clamp(0.35 + info.quality * 0.55 - info.offCentre * 0.35 + (info.loft ? 0.08 : 0), 0.15, 1);
    const pitch = lerp(0.82, 1.18, clamp(rel * 0.6 + info.batF * 0.4, 0, 1)) * (1 + clamp(-info.timingMs / 400, -0.06, 0.06));
    const bodyGain = lerp(0.25, 0.95, info.quality) * lerp(0.7, 1.05, info.batF);
    const pan = clamp((+d.e || 0) * 0.55 + (S.ball ? S.ball.x * 0.04 : 0), -0.7, 0.7);

    duck(info.kind.startsWith('nick') ? 120 : 200, info.kind.startsWith('nick') ? 0.45 : 0.22);
    // the recorded bat (art/sound/sixes/sfx): a drive for a middled or solid hit, by exit speed; a block for defence and a mistime (low-passed)
    const jit = () => rand(0.97, 1.03); // a little pitch drift per take, on top of the physics
    const willow = (info.kind === 'sweet' || info.kind === 'solid') ? sample('bat_drive', { gain: lerp(0.45, 1, clamp(rel, 0, 1)) * lerp(0.75, 1, info.quality), rate: lerp(0.9, 1.08, clamp(rel, 0, 1)) * jit(), lp: info.kind === 'solid' ? lerp(5000, 12000, bright) : 0, when: E && E.ctx() ? E.now() + rand(0, 0.006) : 0, pan }) : null;
    const nick = (info.kind === 'nick_thin' || info.kind === 'nick_thick') ? sample(info.kind === 'nick_thin' ? 'bat_edge_thin' : 'bat_edge_thick', { gain: info.kind === 'nick_thin' ? 0.7 : 0.85, rate: jit(), pan }) : null;
    // a block or a mistime: a firm, dull willow thud (Nelson 2026-10-23: it sounded like the stumps)
    const thud = info.kind === 'mistimed' ? ((info.toe > 0.4 || info.heel > 0.4) ? sample('bat_toe', { gain: 0.9 * lerp(0.7, 1, bodyGain), rate: pitch * jit(), pan }) : sample('bat_block', { gain: 0.8 * bodyGain, rate: pitch * 0.95, lp: lerp(1400, 3200, bright), pan }))
      : info.kind === 'dead' ? sample('bat_block', { gain: 0.6, rate: lerp(0.94, 1.02, Math.random()), lp: 1800, pan }) : null; // a block: a soft, dull willow thud

    if (nick) crowdReact('gasp', 0.55 + (info.kind === 'nick_thin' ? 0.15 : 0));
    else if (info.kind === 'nick_thin' || info.kind === 'nick_thick') {
      // thin high transient + short scrape
      const thin = info.kind === 'nick_thin';
      noiseBurst({ gain: thin ? 0.22 : 0.28, hp: thin ? 2800 : 1600, lp: thin ? 12000 : 9000, dur: thin ? 0.035 : 0.055, pan });
      noiseBurst({ gain: 0.12, hp: 900, lp: 4500, dur: 0.09, when: 0.01, pan }); // scrape
      playGroup('nick', { gain: 0.45 * bodyGain, rate: pitch * (thin ? 1.35 : 1.1), pan });
      playGroup('plank', { gain: 0.18, rate: pitch * 1.25, pan });
      buzz(thin ? 2200 : 1400, 0.03, { gain: 0.05, type: 'square' });
      crowdReact('gasp', 0.55 + (thin ? 0.15 : 0));
    } else if (info.kind === 'dead') {
      noiseBurst({ gain: 0.08, hp: 100, lp: 700, dur: 0.06, pan }); // the soft push of the bat
      if (!thud) playGroup('soft', { gain: 0.4, rate: pitch * 0.9, pan }); // a soft knock only while the file loads, never a wood knock
      // a block draws no crowd reaction
    } else if (info.kind === 'mistimed') {
      noiseBurst({ gain: 0.2 * bodyGain, hp: 80, lp: lerp(600, 1400, bright), dur: 0.09, pan });
      if (!thud) { playGroup('woodL', { gain: 0.55 * bodyGain, rate: pitch * 0.88, pan }); playGroup('soft', { gain: 0.35, rate: pitch * 0.95, pan }); if (info.toe > 0.4 || info.heel > 0.4) playGroup('plank', { gain: 0.2, rate: pitch * 0.8, pan }); }
      crowdReact('polite', 0.3);
    } else if (willow) {
      crowdReact(info.kind === 'sweet' && info.exit > 28 ? 'cheer' : 'polite', info.kind === 'sweet' ? 0.45 + rel * 0.3 : 0.35 + info.quality * 0.25);
    } else if (info.kind === 'sweet') {
      // clean middle crack + short room
      noiseBurst({ gain: 0.32 * bodyGain, hp: 200, lp: lerp(4000, 11000, bright), dur: 0.045, pan });
      buzz(lerp(180, 320, rel), 0.055, { gain: 0.08 * bodyGain, type: 'triangle' });
      playGroup('woodH', { gain: 0.7 * bodyGain, rate: pitch, pan });
      playGroup('plank', { gain: 0.25 * bright, rate: pitch * 1.05, pan });
      // short room / early reflection
      noiseBurst({ gain: 0.08 * rel, hp: 400, lp: 5000, dur: 0.16, when: 0.03, pan: pan * 0.3 });
      playGroup('woodM', { gain: 0.2 * rel, rate: pitch * 0.92, when: 0.04, pan: -pan * 0.4 });
      if (info.quality > 0.85) playGroup('uiBong', { gain: 0.08, rate: 1.6, bus: sfxBus }); // ear flick sparkle
      crowdReact(info.exit > 28 ? 'cheer' : 'polite', 0.45 + rel * 0.3);
    } else { // solid
      noiseBurst({ gain: 0.26 * bodyGain, hp: 150, lp: lerp(2500, 8000, bright), dur: 0.055, pan });
      playGroup('woodM', { gain: 0.6 * bodyGain, rate: pitch, pan });
      if (info.offCentre > 0.35) playGroup('woodL', { gain: 0.3 * info.offCentre, rate: pitch * 0.9, pan });
      else playGroup('woodH', { gain: 0.25 * bright, rate: pitch * 1.02, pan });
      if (info.loft) noiseBurst({ gain: 0.06, hp: 1500, lp: 7000, dur: 0.1, when: 0.02, pan });
      crowdReact('polite', 0.35 + info.quality * 0.25);
    }

    lastContactAt = performance.now();
    updateHud();
    return info;
  }

  // ---- crowd one-shots (procedural, no canned cheer packs yet) ----
  function crowdReact(kind, intensity = 0.5) {
    if (E) syncEngine();
    if (!enabled || !ctx || !unlocked || netsMode) return; // the nets have no crowd
    const rec = kind === 'wicket' ? [['crowd_ooh', 0.35]] : kind === 'catch' ? [['crowd_ooh', 0.3], ['crowd_applause_small', 0.3]] : kind === 'roar' ? [['crowd_swell', 1], ['crowd_cheer', 0.7], ['crowd_applause_big', 0.6]] : kind === 'cheer' ? [['crowd_swell', 0.55], ['crowd_cheer', 0.45], ['crowd_applause_small', 0.5]]
      : kind === 'gasp' ? [['crowd_gasp', 0.8]] : kind === 'groan' ? [['crowd_groan', 0.8]] : intensity > 0.4 ? [['crowd_applause_small', 0.35]] : [];
    let played = false; for (const [n, g] of rec) if (sample(n, { gain: g * clamp(intensity * 1.2, 0.3, 1.1) })) played = true;
    if (E) { if (kind === 'wicket' || kind === 'catch') setBedLevel(0.055); if (kind === 'roar' || kind === 'cheer') { setBedLevel(kind === 'roar' ? 0.14 : 0.1); setTimeout(() => setBedLevel(0.045), kind === 'roar' ? 5000 : 3500); } return; } // the recorded crowd only: the old code-made layer read as an obtuse groan
    if (played) intensity *= 0.45; // the recorded crowd leads; the code layer stays under it
    const t0 = ctx.currentTime;
    const n = kind === 'roar' ? 14 : kind === 'cheer' ? 9 : kind === 'gasp' ? 5 : kind === 'groan' ? 6 : 4;
    const baseGain = (kind === 'roar' ? 0.045 : kind === 'cheer' ? 0.035 : kind === 'gasp' ? 0.04 : kind === 'groan' ? 0.03 : 0.02) * intensity;
    for (let i = 0; i < n; i++) {
      const when = rand(0, kind === 'gasp' ? 0.06 : 0.22);
      const f0 = kind === 'gasp' ? rand(700, 1400) : kind === 'groan' ? rand(120, 280) : rand(220, 680);
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f0;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = f0 * 1.2; f.Q.value = 2.5;
      const g = ctx.createGain();
      const peak = baseGain * rand(0.5, 1.2);
      envGain(g, t0 + when, 0.01, kind === 'gasp' ? 0.05 : 0.12, 0.4, kind === 'roar' ? 0.55 : 0.28, peak);
      const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (p) p.pan.value = rand(-0.85, 0.85);
      o.connect(f); f.connect(g);
      if (p) { g.connect(p); p.connect(crowdBus); } else g.connect(crowdBus);
      o.start(t0 + when); o.stop(t0 + when + 0.8);
    }
    if (kind === 'roar' || kind === 'cheer') {
      noiseBurst({ bus: crowdBus, gain: 0.06 * intensity, hp: 200, lp: 2500, dur: kind === 'roar' ? 0.5 : 0.28 });
    }
  }

  // ---- fielder calls: muted rabbit chirps (not English) ----
  // Formant-ish blips: short noise + two oscillators, pitched a bit high, sparse.
  function rabbitCall(kind, { dist = 20, pan = 0, force = false } = {}) {
    if (E) return; // audio-realism: no rabbit chirps on the recorded engine; recorded fielder voices come later
    if (!enabled || !ctx || !unlocked) return;
    const now = performance.now();
    if (!force && now - lastCallAt < 700) return; // anti-spam
    if (!force && now < contactDuckUntil + 80) return; // stay under the crack
    // probability sparsity by kind
    const p = { mine: 0.55, yes: 0.4, wait: 0.35, catch: 0.7, effort: 0.8, throw: 0.5, backup: 0.25, near: 0.45 }[kind] || 0.4;
    if (!force && Math.random() > p) return;

    const distGain = clamp(1.15 - dist / 55, 0.12, 1) * 0.55;
    if (distGain < 0.14 && !force) return;

    const t0 = ctx.currentTime + rand(0, 0.04);
    // rabbit character: slightly high, soft, short: not a cartoon squeak
    const shapes = {
      mine: { f: rand(420, 560), f2: rand(780, 980), dur: 0.09, nHp: 600 },
      yes: { f: rand(480, 620), f2: rand(900, 1100), dur: 0.07, nHp: 800 },
      wait: { f: rand(300, 380), f2: rand(520, 640), dur: 0.12, nHp: 350 },
      catch: { f: rand(520, 700), f2: rand(1000, 1300), dur: 0.08, nHp: 900 },
      effort: { f: rand(240, 340), f2: rand(400, 520), dur: 0.11, nHp: 200 },
      throw: { f: rand(400, 520), f2: rand(700, 860), dur: 0.06, nHp: 500 },
      backup: { f: rand(360, 460), f2: rand(600, 760), dur: 0.08, nHp: 450 },
      near: { f: rand(500, 640), f2: rand(860, 1050), dur: 0.05, nHp: 1000 },
    };
    const sh = shapes[kind] || shapes.mine;
    const bus = callBus;
    const gPeak = distGain * vols.calls * rand(0.7, 1.05);

    // body tone
    const o1 = ctx.createOscillator(); o1.type = 'triangle'; o1.frequency.value = sh.f;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = sh.f2;
    const mix = ctx.createGain(); mix.gain.value = 1;
    const g = ctx.createGain(); envGain(g, t0, 0.008, sh.dur * 0.35, 0.45, sh.dur * 0.65, gPeak * 0.35);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = sh.f * 1.1; bp.Q.value = 1.4;
    o1.connect(mix); o2.connect(mix); mix.connect(bp); bp.connect(g);
    if (ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner(); panner.pan.value = clamp(pan, -1, 1);
      g.connect(panner); panner.connect(bus);
    } else g.connect(bus);
    o1.start(t0); o2.start(t0); o1.stop(t0 + sh.dur + 0.05); o2.stop(t0 + sh.dur + 0.05);

    // soft breath / chirp noise
    noiseBurst({ bus, gain: gPeak * 0.18, hp: sh.nHp, lp: sh.nHp * 3, dur: sh.dur * 0.85, when: t0 - ctx.currentTime, pan });

    lastCallAt = now;
    if (debugOn) lastHud = { ...(lastHud || {}), call: kind, dist: +dist.toFixed(1), pan: +pan.toFixed(2) };
  }

  function spatialFrom(F, C) {
    // distance from striker end; pan from off-side x
    if (!F) return { dist: 30, pan: 0 }; // QA: a presentation fielder with no sim fielder at that index (the call still plays, centred)
    const dx = F.x, dy = F.y - (C ? C.stumpsY : 0);
    const dist = Math.hypot(dx, dy);
    const pan = clamp(dx / 30, -0.85, 0.85);
    return { dist, pan };
  }

  // ---- bounce / footsteps / results ----
  function playBounce(S) {
    const vz = Math.abs(S.ball.vz || 0);
    const g = clamp(0.15 + vz * 0.08, 0.12, 0.55);
    playGroup('soft', { gain: g, rate: lerp(0.95, 1.2, clamp(vz / 12, 0, 1)) });
    noiseBurst({ gain: g * 0.35, hp: 200, lp: 1800, dur: 0.05 });
  }

  function playFootstep(progress) {
    const now = performance.now();
    // cadence accelerates into delivery
    const interval = lerp(320, 160, clamp(progress, 0, 1));
    if (now - lastStepAt < interval) return;
    lastStepAt = now;
    const rate = lerp(0.92, 1.12, progress) * rand(0.97, 1.03);
    playGroup('step', { bus: ambBus, gain: lerp(0.095, 0.222, progress), rate }); // v6: -2 dB, the run-up sits under the bat
  }

  // the umpire's call for a result (art/sound/SIXES.md): a four or a six; an appeal, then the decision, for a wicket the batter
  // waits for (caught, LBW, stumped, an umpire's-call reprieve); out for bowled and run out after the replay pause
  // The fielders appeal only when a dismissal is possible (Nelson 2026-10-24: "howzat" on a leave): the pad in line (LBW, or not out on
  // the umpire's call), a stumping, or a catch off the edge or close to the bat; at the moment of it (the result is that moment). A catch
  // in the deep needs no appeal: the umpire gives it out
  function umpireCall(r, S) {
    if (!r) return; const how = r.how || '', appeal = ['appeal_howzat_0', 'appeal_howzat_1'][(Math.random() * 2) | 0];
    const CC = S && S.C, close = /^CAUGHT/.test(how) && S && CC ? Math.hypot(S.ball.x, S.ball.y - CC.stumpsY) < APPEAL_CATCH_M : /^CAUGHT/.test(how);
    if (how === 'FOUR') say('ump_four', { delay: 0.7 });
    else if (how === 'SIX') say('ump_six', { delay: 0.9 });
    else if (/NOT OUT/.test(how)) { say(appeal, { delay: 0.12 }); say('ump_not_out', { gap: 0.6 + Math.random() * 0.5 }); }
    // Nelson (2026-10-26): no spoken "Out". At the moment the umpire would have called it, the finger goes up and the crowd responds
    else if (r.out && (/^(LBW|STUMPED)/.test(how) || close)) { say(appeal, { delay: 0.12 }); outSignal(how); }
    else if (r.out) outSignal(how);
  }
  // the agreed timing with the Sixes session (2026-10-26): the event starts the umpire's signal_out (src/cast.js listens), and the
  // finger is up 0.37 s into it, when the crowd responds. Seconds from the dead ball; the same as cast.js's own fallback clock
  // (UMP_AT). Bowled has no signal: the crowd comes after the replay pause, with no finger delay.
  const SIGNAL_AT = { CAUGHT: 0.5, LBW: 0.7, 'RUN OUT': 0.8, STUMPED: 0.8 }, FINGER_UP = 0.37;
  // a dismissal: the page event starts the umpire's signal, and the crowd responds on the raised finger: a short collective gasp, then
  // warm applause; none in the nets.
  function outSignal(how) {
    const bowled = /BOWLED/.test(how), key = Object.keys(SIGNAL_AT).find(k => how.startsWith(k)), start = bowled ? 1.3 : SIGNAL_AT[key] ?? 0.5;
    const crowd = () => { if (netsMode) return; sample('crowd_gasp', { gain: 0.45 }); setTimeout(() => sample('crowd_applause_small', { gain: 0.4 }), 650); setBedLevel(0.055); };
    setTimeout(() => {
      try { if (typeof window !== 'undefined' && window.dispatchEvent && typeof CustomEvent !== 'undefined') window.dispatchEvent(new CustomEvent('scout:umpire-out', { detail: { how, nets: netsMode } })); } catch (e) { /* no page */ }
      if (bowled) crowd(); else setTimeout(crowd, Math.round(FINGER_UP * 1000)); // the crowd on the raised finger
    }, Math.round(start * 1000));
  }

  const APPEAL_CATCH_M = 22; // a catch within this of the striker's stumps (the keeper, the slips, gully, short leg, the inner ring) is appealed
  function playResult(S) {
    const r = S.result; if (!r) return; umpireCall(r, S);
    if (r.how === 'FOUR') {
      playGroup('soft', { gain: 0.45, rate: 0.85 }); // rope
      noiseBurst({ gain: 0.1, hp: 100, lp: 800, dur: 0.12 });
      crowdReact('cheer', 0.75);
    } else if (r.how === 'SIX') {
      playGroup('soft', { gain: 0.35, rate: 0.7 });
      crowdReact('roar', 1);
      buzz(220, 0.4, { gain: 0.04, type: 'sine' });
    } else if (r.out && /BOWLED/.test(r.how)) {
      clatter(1); // v16: sharp stump hit; the crowd waits for the slow-mo pause to end
    } else if (r.out && /CAUGHT/.test(r.how)) {
      playGroup('punch', { gain: 0.55, rate: 1.05 });
      noiseBurst({ gain: 0.12, hp: 400, lp: 3000, dur: 0.06 });
      // the crowd waits for the umpire's finger (outSignal)
      // catcher whoop
      const actor = findActor(S);
      if (actor) { const sp = spatialFrom(actor, S.C); rabbitCall('catch', { ...sp, force: true }); }
    } else if (/fielded/.test(r.how)) {
      playGroup('soft', { gain: 0.3, rate: 1 });
    }
  }

  function findActor(S) {
    const plan = HK.__fieldDir && HK.__fieldDir.plan;
    if (plan && plan.actor != null && S.fielders) return S.fielders[plan.actor];
    return S.fielders && S.fielders.find(F => F.chase);
  }

  // ---- main observer tick ----
  function tick(S, G, C) {
    if (!S) return;
    if (!unlocked && enabled) { /* wait for gesture */ }
    else if (enabled) ensureCtx();

    // sound preference from menu / url (the engine's Sound switch when it is there)
    if (E) { syncEngine(); menuMusic(G); if (musicOn) { lastS = S; lastPhase = S.phase; hadHit = !!S.hit; hadBounce = !!(S.ball && S.ball.bounced); hadResult = !!S.result; return; } } // under a menu only the music plays
    else {
      const prefOn = (function () {
        try { if (url.has('mute')) return false; const v = localStorage.getItem('ss_sound'); if (v === '0') return false; } catch (e) {}
        return true;
      })();
      if (prefOn !== enabled) { enabled = prefOn; applyVols(); if (enabled) resume(); }
    }

    standClaps(); groundAir(C || S.C);
    if (S !== lastS) {
      lastS = S; lastPhase = S.phase; hadHit = !!S.hit; hadBounce = !!(S.ball && S.ball.bounced); hadResult = !!S.result;
      lastActKey = null; lastThrowKey = null; lastChaseChirp = false; lastStepAt = 0;
      setBedLevel(0.035);
      const g = callsKey(C || S.C); if (g !== ground) { ground = g; if (E && g) E.need('calls_' + g); } // the ground's umpire loads first
      const nets = !!(C || S.C).nets; if (E && nets !== netsMode) { netsMode = nets; E.bed(nets ? NETS_BED : CROWD_BED); E.crowdLevel(nets ? 1 : 0.25, 0.8); } // the nets: a park, no crowd
      // no spoken "Play" at the start of an innings (Nelson 2026-10-26)
    }

    // run-up footfalls
    const machine = netsMode && typeof window !== 'undefined' && HK.__netsMachine !== false;
    if (S.phase === 'runup' && enabled && !machine) {
      const p = S.releaseTick ? S.tick / S.releaseTick : 0;
      playFootstep(p);
      setBedLevel(0.035 - 0.02 * p); // the hush: the ground goes quiet as the bowler nears the crease
    }

    // release: slight crowd lift
    if (lastPhase === 'runup' && S.phase === 'flight') {
      setBedLevel(0.05);
      if (machine && enabled && ctx) { noiseBurst({ gain: 0.22, hp: 60, lp: 420, dur: 0.09 }); buzz(85, 0.28, { gain: 0.035, type: 'sawtooth' }); noiseBurst({ gain: 0.05, hp: 1200, lp: 5000, dur: 0.05, when: 0.02 }); } // the bowling machine: a pneumatic thunk and its motor
    }

    // pitch bounce
    if (S.ball && S.ball.bounced && !hadBounce) {
      hadBounce = true;
      playBounce(S);
    }

    // bat contact
    if (S.hit && !hadHit) {
      hadHit = true;
      const info = playContact(S);
      // sparse "mine" from nearest chaser shortly after
      const chasers = (S.fielders || []).filter(F => F.chase);
      if (chasers.length && info && !info.miss) {
        const F = chasers[0];
        const sp = spatialFrom(F, C || S.C);
        setTimeout(() => rabbitCall(info.edge ? 'catch' : 'mine', sp), 180 + Math.random() * 120);
      }
    }

    // fielder actions from field director plan / actor state
    observeFielders(S, C || S.C);

    // result
    if (S.phase === 'done' && S.result && !hadResult) {
      hadResult = true;
      if (!(G && G.attract)) playResult(S); else if (!E) playResult(S); // the demo innings behind the title plays no umpire and no crowd (the menu music does)
      setBedLevel(S.result.runs >= 4 ? 0.07 : 0.04);
      const CC = C || S.C, n = G ? G.ball | 0 : 0; // the end of an over (the innings goes on)
      if (G && !G.attract && !CC.nets && n > 0 && n % 6 === 0 && n < (CC.ballsPerInnings || 12) && (G.wkts | 0) < (CC.wickets || 3)) say('ump_over', { gap: 0.8 });
    }

    lastPhase = S.phase;
    if (debugOn) updateHud();
  }

  function observeFielders(S, C) {
    const dir = HK.__fieldDir;
    if (!dir || !S.hit) return;
    const plan = dir.plan;
    const team = dir.team;
    if (!plan || !team) return;

    // action start on actor
    if (plan.actor != null && team[plan.actor]) {
      const f = team[plan.actor];
      const act = f.act;
      if (act && act.kind) {
        const key = plan.actor + ':' + act.kind;
        if (key !== lastActKey && act.ta >= 0 && act.ta < 0.25) {
          lastActKey = key;
          const F = S.fielders[plan.actor];
          const sp = spatialFrom(F || { x: 0, y: 20 }, C);
          if (/dive/.test(act.kind)) rabbitCall('effort', sp);
          else if (/slide/.test(act.kind)) rabbitCall('effort', { ...sp, force: Math.random() > 0.3 });
          else if (act.kind === 'catch' || act.kind === 'keeper' || act.kind === 'diveCatch') rabbitCall('catch', { ...sp, force: true });
          else if (act.kind === 'pickup') rabbitCall('mine', sp);
        }
        // throw release
        if (act.rel && !lastThrowKey) {
          lastThrowKey = key + ':throw';
          const F = S.fielders[plan.actor];
          rabbitCall('throw', spatialFrom(F || { x: 0, y: 20 }, C));
        }
      }
    }

    // backing-up chirp (support runners): very sparse, once per ball
    if (!lastChaseChirp && plan.chasers) {
      const supporters = team.filter((f, i) => !plan.chasers[i] && i > 1 && f.speed > 2.5);
      if (supporters.length && performance.now() - lastContactAt > 400) {
        lastChaseChirp = true;
        if (Math.random() < 0.35) {
          const i = team.indexOf(supporters[0]);
          rabbitCall('backup', spatialFrom(S.fielders[i], C));
        }
      }
    }

    // near-miss slide
    if (plan.kind === 'slideMiss' && S.phase === 'done' && lastActKey && !/near/.test(lastActKey)) {
      // fire once when we notice slideMiss after action
      if (team[plan.actor] && team[plan.actor].act && team[plan.actor].act.ta > 0.5) {
        lastActKey = (lastActKey || '') + ':near';
        rabbitCall('near', spatialFrom(S.fielders[plan.actor], C));
      }
    }
  }

  // v19: fielding-error reactions from the field director's event stream (misfield, overthrow, backer-up)
  if (typeof window !== 'undefined') window.addEventListener('scout-fielder', e => { const d = e.detail || {}; if (!enabled || !ctx) return;
    const sp = { dist: d.x != null ? Math.hypot(d.x, d.y) : 25, pan: d.x != null ? clamp(d.x / 40, -1, 1) : 0 };
    if (d.type === 'misfield') { rabbitCall('near', { ...sp, force: true }); crowdReact('gasp', 0.6); }
    else if (d.type === 'overthrow') { crowdReact(d.boundary ? 'cheer' : 'gasp', d.boundary ? 0.9 : 0.6); rabbitCall('backup', { ...sp, force: true }); }
    else if (d.type === 'backerUp') rabbitCall('backup', sp);
    else if (d.type === 'backerSave') rabbitCall('catch', sp); });
  // ---- UI helpers ----
  function ui(kind) {
    if (kind === 'tap') playGroup('uiClick', { gain: 0.35, rate: rand(0.95, 1.05) });
    else if (kind === 'ok') playGroup('uiOk', { gain: 0.4 });
    else if (kind === 'back') playGroup('uiClick', { gain: 0.3, rate: 0.85 });
  }

  // the menus: the shared menu music, no crowd; in play the crowd comes back
  let musicOn = null;
  function menuMusic(G) {
    const M = typeof window !== 'undefined' && HK.__scoutMenu, scr = M && M.state && M.state.screen, m = !!(M && M.isBlocking && M.isBlocking() && scr !== 'pause'); // the title also pauses the game
    if (m === musicOn) return; musicOn = m; E.music(m ? 'music_menu' : null, 1.0); E.crowdLevel(m ? 0 : 0.25, m ? 0.5 : 1.5);
  }
  function setEnabled(on) {
    if (E) { E.setEnabled(!!on); syncEngine(); setStore('ss_sound', on ? '1' : '0'); return; }
    enabled = !!on; setStore('ss_sound', enabled ? '1' : '0'); applyVols();
    if (enabled) resume();
  }
  // the shared settings (Nelson 2026-10-23): one master volume, plus Sound, Music and Calls switches. The old effects and crowd
  // sliders are gone with them; a calls slider still maps onto the Calls switch until the menu changes.
  function settings() { return E ? E.settings() : { volume: vols.master, sound: enabled, music: false, calls: vols.calls > 0 }; }
  function setSettings(patch) { if (E) { E.set(patch || {}); syncEngine(); } else { if (patch.volume != null) setVolumes({ master: patch.volume }); if (patch.sound != null) setEnabled(patch.sound); } }
  function setVolumes(v = {}) {
    if (E) { const p = {}; if (v.master != null) p.volume = clamp(+v.master, 0, 1); if (v.calls != null) p.calls = +v.calls > 0; if (Object.keys(p).length) E.set(p); return; }
    if (v.master != null) { vols.master = clamp(+v.master, 0, 1.5); setStore('ss_vol_master', vols.master); }
    if (v.sfx != null) { vols.sfx = clamp(+v.sfx, 0, 1.5); setStore('ss_vol_sfx', vols.sfx); }
    if (v.crowd != null) { vols.crowd = clamp(+v.crowd, 0, 1.5); setStore('ss_vol_crowd', vols.crowd); }
    if (v.calls != null) { vols.calls = clamp(+v.calls, 0, 1.5); setStore('ss_vol_calls', vols.calls); }
    applyVols();
  }
  function getVolumes() { if (E) { const s = E.settings(); return { master: s.volume, sfx: 1, crowd: 1, calls: s.calls ? 1 : 0, enabled: s.sound }; } return { ...vols, enabled }; }

  function updateHud() {
    if (!debugOn) return;
    if (!hudEl) {
      hudEl = document.createElement('div');
      hudEl.id = 'ss-audio-hud';
      hudEl.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:9999;max-width:320px;background:rgba(0,0,0,.72);color:#9fefb0;font:11px/1.35 ui-monospace,monospace;padding:8px 10px;border-radius:8px;pointer-events:none;white-space:pre-wrap';
      document.body.appendChild(hudEl);
    }
    const v = getVolumes();
    const h = lastHud;
    hudEl.textContent = `AUDIO ${v.enabled ? 'on' : 'MUTE'}  master ${v.master.toFixed(2)} sfx ${v.sfx.toFixed(2)} crowd ${v.crowd.toFixed(2)} calls ${v.calls.toFixed(2)}\n`
      + (h ? `contact ${h.contact || '-'} → ${h.kind}\nq ${h.quality != null ? h.quality.toFixed(2) : '-'} sweet ${h.sweet != null ? h.sweet.toFixed(2) : '-'} |e| ${h.eAbs != null ? h.eAbs.toFixed(2) : '-'} batF ${h.batF != null ? h.batF.toFixed(2) : '-'}\nexit ${h.exit != null ? h.exit : '-'} m/s  timing ${h.timingMs != null ? h.timingMs : '-'}ms  toe/heel ${h.toe != null ? h.toe.toFixed(2) : '-'}/${h.heel != null ? h.heel.toFixed(2) : '-'}\n${h.call ? 'call ' + h.call + ' d' + h.dist + ' pan' + h.pan : ''}` : '(no contact yet)');
  }

  // deterministic test helper: synthesize a fake debug contact
  function debugContact(partial = {}) {
    ensureCtx(); resume();
    const fake = {
      debug: {
        contact: 'SWEET', sweet: 0.9, e: 0.1, c: 0.5, timingErrMs: 5, batSpeedF: 0.9,
        exitSpeed: 32, launchDeg: 12, shot: 'drive', ...partial,
      },
      bat: { swing: { speed: partial.speed != null ? partial.speed : 0.85, loft: partial.loft || 0 } },
      ball: { x: 0.2 },
    };
    return playContact(fake);
  }

  // expose mapping table for docs / parent
  const MAPPING = [
    ['EDGE thin/thick', '|e| high, contact=EDGE', 'high nick + scrape; crowd gasp; duck calls'],
    ['SWEET', 'sweet>0.8, |e|<0.35, |timing|<40ms', 'bright woodH crack + room; optional ear flick'],
    ['solid', 'mid sweet / face', 'woodM body + brightness from exit/batF'],
    ['mistimed', 'low sweet / big timing / toe-heel', 'muffled woodL + soft thud'],
    ['dead bat', 'swing speed<0.15', 'soft thock, almost no room'],
    ['miss', 'contact starts with miss', 'faint whoosh only'],
    ['bounce', 'B.bounced rising edge', 'soft leather thud ∝ |vz|'],
    ['runup', 'phase=runup', 'grass footfalls, tempo↑ into release'],
    ['FOUR/SIX', 'result.how', 'rope thump + cheer/roar'],
    ['BOWLED', 'result out', 'wood clatter + bell ping + groan'],
    ['CAUGHT', 'result out', 'glove punch + catcher whoop + cheer'],
    ['fielder mine/yes/catch/effort/throw/backup/near', 'plan actor / chasers / support', 'muted rabbit chirps, spatial, sparse, ducked under bat'],
  ];

  // v16 bowled: hard transient (ball on ash), hollow stump knock, two bail ticks, then the groan lands after the hit-stop
  function clatter(intensity = 1) {
    duck(420, 0.15); if (sample('stumps_rattle', { gain: 0.95 * intensity, rate: rand(0.95, 1.05) }) || sample('stumps', { gain: 0.95 * intensity, variant: 0 })) return; // recorded wood leads; the code layer only while loading // always the rattle of the stumps (the other two clips are low thumps, close to a block)
    noiseBurst({ gain: 0.55 * intensity, hp: 2200, lp: 11000, dur: 0.035 });
    noiseBurst({ gain: 0.25 * intensity, hp: 300, lp: 2400, dur: 0.09 });
    playGroup('woodH', { gain: 0.9 * intensity, rate: 1.28 });
    playGroup('plank', { gain: 0.55 * intensity, rate: 1.45, when: 0.012 });
    buzz(1850, 0.05, { gain: 0.09, type: 'triangle', when: 0.05 }); buzz(2320, 0.04, { gain: 0.07, type: 'triangle', when: 0.13 });
    playGroup('woodM', { gain: 0.35, rate: 1.6, when: 0.62 }); // stump landing as time ramps back
    // the crowd waits for the umpire's finger (outSignal, 1.3 s after the result)
  }
  function suspendAll() { if (E) return; /* the engine suspends on a hidden page */ if (ctx && ctx.state === 'running') try { ctx.suspend(); } catch (e) {} }
  function resumeAll() { if (E) return; if (ctx && ctx.state === 'suspended' && gestured) try { ctx.resume(); } catch (e) {} }
  return {
    suspendAll, resumeAll,
    clatter, resume, tick, ui, setEnabled, setVolumes, getVolumes, settings, setSettings, umpireCall, engine: E,
    debugContact, playContact, rabbitCall, crowdReact,
    MAPPING, get lastHud() { return lastHud; },
  };
}

export default createAudio;
