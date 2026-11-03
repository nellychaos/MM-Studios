// Scout Golf / Scout Swing sound. Presentation only: nothing here touches the sim.
// Studio audio rules (core/audio): no sound before the first tap, the iPhone silent switch is obeyed (ambient audio session,
// WebAudio only), and the shared 'mms.audio' settings key (vol, sound, music) is read and written.
// v4 (audio stream): recorded CC0 samples (see golf-v3/audio/LICENSES.md) for strikes, ball, cup, crowd and per-course
// ambience, resolved relative to this script (../golf-v3/audio/). Every sound falls back to the older synthesised layer
// if its sample is missing or not yet decoded, so golf v1 and offline play keep working. Nothing is fetched before the
// first tap; ambience beds load per course when that course starts. Optional spatial hooks: play(name, arg, [x, y]) and
// ear(x, y, yaw) pan and filter one-shots by world position.
(function (root) {
  const KEY = 'mms.audio', BASE = 'assets/audio/';
  const SB = (() => { try { const s = (typeof document !== 'undefined' && (document.currentScript || [...document.scripts].find(x => /golf\/audio\.js/.test(x.src)))); return new URL('../golf-v3/audio/', s && s.src ? s.src : location.href).href; } catch (e) { return '../golf-v3/audio/'; } })();
  const FILES = { strike: ['impactWood_light_000', 'impactWood_light_001'], putt: ['impactGeneric_light_000'], rattle: ['impactGeneric_light_001'],
    grass: ['impactSoft_medium_000', 'impactSoft_medium_001'], sand: ['footstep_grass_001', 'footstep_grass_003'], cup: ['confirmation_001'] };
  const R = (p, n) => Array.from({ length: n }, (_, i) => p + '_' + (i + 1));
  const SAMP = { driver: R('driver', 5), iron: R('iron', 4), wedge: R('wedge', 3), sputt: R('putt', 2), fat: ['mis_fat'], thin: ['mis_thin'],
    lgrass: R('land_grass', 2), lpath: ['land_path'], lsand: R('land_sand', 3), water: R('water', 3), tree: ['tree_1'], scup: R('cup', 5), swish: R('whoosh', 5) };
  const LATE = { clap: R('clap', 3), gull: R('gull', 5), pigeon: R('pigeon', 2), woodpk: ['woodpk_1'], rook: R('rook', 3), gust: ['gust_1'] };
  const BEDS = { links: ['links_bed', 'links_wind'], heath: ['heath_bed', 'heath_wind'], autumn: ['autumn_bed', 'autumn_wind'], alpine: ['heath_wind', 'links_wind'] };   // v6 alpine: two winds, plus the synth falls, cowbells and marmots below
  const set = (() => { try { const j = JSON.parse(localStorage.getItem(KEY) || 'null') || {}; return { vol: j.vol == null ? .8 : +j.vol, sound: j.sound !== false, music: j.music !== false, calls: j.calls !== false }; } catch (e) { return { vol: .8, sound: true, music: true, calls: true }; } })();
  let scene = null, ac = null, out, comp, rev, bus = {}, buf = {}, sm = {}, noiseB = null, mus = null, amb = null, wantMusic = false, sky = null, playing = false, ear = null, clapT = 0;
  const MUSV = .22, AMBV = .6, now = () => ac.currentTime, rnd = Math.random, pick = a => a[(rnd() * a.length) | 0];
  function impulse(sec, decay) { const n = ac.sampleRate * sec, b = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / n, decay); } return b; }
  const cache = {};
  function fetchS(name) { if (cache[name]) return cache[name]; const o = cache[name] = { b: null, p: null };
    o.p = fetch(SB + name + '.m4a').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(a => new Promise((res, rej) => ac.decodeAudioData(a, res, rej))).then(x => (o.b = x)).catch(() => null); return o; }
  function loadSet(map) { for (const [k, list] of Object.entries(map)) sm[k] = list.map(fetchS); }
  function build() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}
    ac = new (root.AudioContext || root.webkitAudioContext)();
    comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 2.5; comp.attack.value = .005; comp.release.value = .2;
    out = ac.createGain(); out.gain.value = set.vol; comp.connect(out); out.connect(ac.destination);
    rev = ac.createConvolver(); rev.buffer = impulse(2.4, 3); const rg = ac.createGain(); rg.gain.value = .25; rev.connect(rg); rg.connect(comp);
    for (const [k, g] of [['music', set.music ? MUSV : 0], ['sfx', set.sound ? 1 : 0], ['amb', set.sound ? AMBV : 0]]) { bus[k] = ac.createGain(); bus[k].gain.value = g; bus[k].connect(comp); }
    bus.duck = ac.createGain(); bus.duck.connect(bus.amb);   // ambience ducks a touch under each strike
    const n = ac.sampleRate * 2; noiseB = ac.createBuffer(1, n, ac.sampleRate); const d = noiseB.getChannelData(0); let b = 0; for (let i = 0; i < n; i++) { b = (b + .02 * (rnd() * 2 - 1)) / 1.02; d[i] = b * 3.5; } // brown noise
    for (const [k, list] of Object.entries(FILES)) buf[k] = list.map(f => { const o = { b: null }; fetch(BASE + f + '.m4a').then(r => r.arrayBuffer()).then(a => ac.decodeAudioData(a)).then(x => o.b = x).catch(() => {}); return o; });
    loadSet(SAMP); setTimeout(() => loadSet(LATE), 2500);
    // iOS: a phone call / Siri / another app 'interrupts' the context; resume on the next tap or when the page is visible again
    ac.onstatechange = () => { if (ac.state !== 'running') playing = playing && ac.state !== 'closed'; };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden && ac && ac.state !== 'running') ac.resume().catch(() => {}); });
  }
  function unlock() { if (!ac) build(); if (ac.state !== 'running') { const p = ac.resume(); if (p && p.catch) p.catch(() => {});
      // older iOS needs a sound started inside the gesture
      try { const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0); } catch (e) {} }
    if (!playing) { playing = true; if (wantMusic) startMusic(); if (sky) startAmb(); } }
  ['pointerdown', 'keydown', 'touchend'].forEach(e => root.addEventListener(e, unlock, { capture: true, passive: true }));
  const ok = () => ac && playing;

  // ---------- music (v3o): calm lo-fi acoustic. 68 bpm, swung. Karplus-Strong nylon guitar (plucks rendered once into
  // buffers), a soft sine electric piano on the chords, round sine bass, brushed shaker and a felt kick, under a warm lowpass
  // with a little tape wobble and vinyl crackle. 16-bar form: A (sparse), B (fuller, guitar melody), with a breath bar.
  const PROG = [[41, [57, 60, 64, 67]], [40, [55, 59, 62, 64]], [38, [57, 60, 64, 65]], [36, [55, 59, 62, 64]],     // Fmaj9 Em7 Dm9 Cmaj7
                [41, [57, 60, 64, 67]], [45, [55, 60, 64, 67]], [38, [57, 60, 62, 65]], [43, [53, 57, 62, 65]]];   // Fmaj9 Am7 Dm7 G7sus
  const PENT = [64, 67, 69, 72, 74, 76, 79], hz = m => 440 * Math.pow(2, (m - 69) / 12), BEAT = 60 / 68, BAR = 4 * BEAT, SW = .62;
  const plk = {}; function pluck(m) { if (plk[m]) return plk[m]; const sr = ac.sampleRate, n = Math.floor(sr * 2.6), b = ac.createBuffer(1, n, sr), d = b.getChannelData(0), P = Math.max(2, Math.round(sr / hz(m))), ring = new Float32Array(P);
    for (let i = 0; i < P; i++) ring[i] = (rnd() * 2 - 1) * (1 - i / P * .3); let j = 0, prev = 0;
    for (let i = 0; i < n; i++) { const v = ring[j], nx = ring[(j + 1) % P]; const y = .4985 * (v + nx); ring[j] = y * .996; d[i] = v * .6 + prev * .4; prev = v; j = (j + 1) % P; }
    return plk[m] = b; }
  function gtr(m, t, g, pan) { const s = ac.createBufferSource(), gg = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null; s.buffer = pluck(m); s.detune.value = mus.wob;
    gg.gain.setValueAtTime(g, t); gg.gain.setTargetAtTime(0, t + 1.6, .5); s.connect(gg); if (p) { p.pan.value = pan || 0; gg.connect(p); p.connect(mus.lp); } else gg.connect(mus.lp); gg.connect(mus.r); s.start(t); s.stop(t + 2.6); }
  function ep(m, t, dur, g) { const o = ac.createOscillator(), o2 = ac.createOscillator(), mg = ac.createGain(), gg = ac.createGain(); o.frequency.value = hz(m); o2.frequency.value = hz(m) * 2; mg.gain.setValueAtTime(hz(m) * .9, t); mg.gain.exponentialRampToValueAtTime(hz(m) * .05, t + .4);
    o2.connect(mg); mg.connect(o.frequency); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(g, t + .015); gg.gain.setTargetAtTime(0, t + .05, dur * .45); o.connect(gg); gg.connect(mus.lp); gg.connect(mus.r); o.start(t); o2.start(t); o.stop(t + dur * 2.5); o2.stop(t + dur * 2.5); }
  function bassN(m, t, dur) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = hz(m - 12); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.2, t + .03); g.gain.setTargetAtTime(0, t + dur * .7, .15); o.connect(g); g.connect(mus.lp); o.start(t); o.stop(t + dur + 1); }
  function kick(t) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + .14); g.gain.setValueAtTime(.16, t); g.gain.exponentialRampToValueAtTime(.0001, t + .3); o.connect(g); g.connect(mus.lp); o.start(t); o.stop(t + .35); }
  function shk(t, g) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), gg = ac.createGain(); s.buffer = noiseB; f.type = 'highpass'; f.frequency.value = 5200; gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(g, t + .012); gg.gain.exponentialRampToValueAtTime(.0001, t + .09);
    s.connect(f); f.connect(gg); gg.connect(mus.lp); s.start(t, rnd()); s.stop(t + .12); }
  function bar(i, t) { const k = i % 16, [bs, ch] = PROG[k % 8], B = k >= 8, last = k === 15, e = n => t + (Math.floor(n / 2) + (n % 2 ? SW : 0)) * BEAT;   // swung 8th n (0..7)
    mus.wob = Math.sin(i * .7) * 4;
    ep(ch[0], t, BAR * .9, .028); ep(ch[1], t + .012, BAR * .9, .024); ep(ch[2], t + .02, BAR * .9, .022); ep(ch[3], t + .03, BAR * .9, .02);
    if (!last) { ep(ch[1], e(3), BEAT * 1.2, .016); ep(ch[3], e(3) + .01, BEAT * 1.2, .014); }
    bassN(bs, t, BEAT * 1.6); if (!last) bassN(bs + (rnd() < .5 ? 7 : 12), e(5), BEAT * .9);
    const pat = B ? [0, 2, 3, 4, 6, 7] : [0, 3, 4, 6]; for (const n of pat) if (rnd() < .85) gtr(ch[(n + (i & 1)) % 4] - 12 + (n > 4 ? 12 : 0), e(n), .32, -.25);
    if (B && !last) for (let n = 1; n < 8; n += 2 + (rnd() * 2 | 0)) if (rnd() < .6) gtr(PENT[(rnd() * PENT.length) | 0] - 12, e(n), .22, .3);
    if (i >= 2 && !last) { kick(t); kick(e(5)); for (let n = 0; n < 8; n++) shk(e(n), n % 2 ? .03 : .018); }
  }
  function startMusic() { if (mus || !ok()) return; mus = { g: ac.createGain(), r: ac.createGain(), lp: ac.createBiquadFilter(), i: 0, t: now() + .1, wob: 0 };
    mus.lp.type = 'lowpass'; mus.lp.frequency.value = 2600; mus.lp.Q.value = .3; mus.lp.connect(mus.g); mus.r.gain.value = .35;
    { const cr = ac.createBufferSource(), cb = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), cd = cb.getChannelData(0); for (let i = 0; i < cd.length; i++) cd[i] = (rnd() < .0007 ? (rnd() - .5) * .5 : 0) + (rnd() - .5) * .004;
      cr.buffer = cb; cr.loop = true; const cg = ac.createGain(); cg.gain.value = .5; cr.connect(cg); cg.connect(mus.g); cr.start(); mus.cr = cr; }
    mus.g.gain.value = 0; mus.g.gain.setTargetAtTime(1, now(), 1.2); mus.r.connect(mus.g); mus.r.connect(rev); mus.g.connect(bus.music); const pr = ac.createGain(); pr.gain.value = .5; mus.g.connect(pr); pr.connect(rev);
    const tick = () => { if (!mus) return; while (mus.t < now() + 1.5) { bar(mus.i++, mus.t); mus.t += BAR; } }; tick(); mus.timer = setInterval(tick, 400); }
  function stopMusic() { if (!mus) return; const m = mus; mus = null; clearInterval(m.timer); try { m.cr.stop(now() + 3); } catch (e) {} m.g.gain.setTargetAtTime(0, now(), .6); setTimeout(() => m.g.disconnect(), 4000); }

  // ---------- sample player: random variant, pitch / gain, optional pan, lowpass, delay and reverb send ----------
  function ps(k, o) { o = o || {}; const L = sm[k]; if (!L) return null; const ready = L.filter(x => x.b); if (!ready.length) return null; const it = o.i != null ? (L[o.i] && L[o.i].b ? L[o.i] : ready[0]) : pick(ready);
    const t = now() + (o.delay || 0), s = ac.createBufferSource(), g = ac.createGain(); s.buffer = it.b; s.playbackRate.value = o.rate || (.96 + rnd() * .08);
    let node = s; if (o.lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; f.Q.value = o.q || .7; node.connect(f); node = f; }
    if (o.hp) { const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = o.hp; node.connect(f); node = f; }
    node.connect(g); let last = g; if (o.pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); last = p; }
    g.gain.setValueAtTime(o.gain == null ? 1 : o.gain, t); if (o.dur) { g.gain.setTargetAtTime(0, t + o.dur, .03); s.stop(t + o.dur + .2); }
    last.connect(o.dest || bus.sfx); if (o.rev) { const rg = ac.createGain(); rg.gain.value = o.rev; last.connect(rg); rg.connect(rev); } s.start(t, o.off || 0); return s; }
  // world position -> pan, distance gain and air absorption, relative to the listener (camera) if the game reports it
  function where(at) { if (!at || !ear) return {}; const dx = at[0] - ear.x, dy = at[1] - ear.y, d = Math.hypot(dx, dy), a = Math.atan2(dx, dy) - (ear.yaw || 0);
    return { pan: Math.sin(a) * Math.min(1, d / 12) * .8, g: 1 / (1 + d / 35), lp: Math.max(1400, 18000 - d * 90), rev: Math.min(.5, d / 200) }; }
  function duckAmb() { if (!bus.duck) return; const t = now(); bus.duck.gain.cancelScheduledValues(t); bus.duck.gain.setTargetAtTime(.62, t, .02); bus.duck.gain.setTargetAtTime(1, t + .35, .6); }

  // ---------- ambience: recorded stereo beds per course (lazy), a wind layer that follows the round's wind, and
  // sparse recorded one-shots placed around the listener. Rain adds hiss; songbird layers drop in rain and at dusk. ----------
  function noise(type, f, q, gain, dest) { const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseB; s.loop = true;
    fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = gain; s.connect(fl); fl.connect(g); g.connect(dest); s.start(); return { s, fl, g }; }
  const kindOf = k => k === 'links' || k === 'clifftop' ? 'links' : k === 'heath' ? 'heath' : k === 'desert' ? 'desert' : k === 'alpine' ? 'alpine' : 'autumn';
  const windG = mph => Math.min(1, .18 + mph * .045), windF = mph => Math.min(16000, 1400 + mph * 650);
  function loop(o, gain, dest, lpF) { const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter(); s.buffer = o.b; s.loop = true; f.type = 'lowpass'; f.frequency.value = lpF || 20000;
    g.gain.value = 0; g.gain.setTargetAtTime(gain, now(), 1.5); s.connect(f); f.connect(g); g.connect(dest); s.start(now(), rnd() * o.b.duration); return { s, g, f }; }
  function startAmb() { stopAmb(); if (!ok() || !sky) return; const kind = kindOf(scene), a = amb = { g: ac.createGain(), parts: [], kind, t: [] }; a.g.gain.value = 0; a.g.gain.setTargetAtTime(1, now(), 1); a.g.connect(bus.duck);
    const wet = sky.weather === 'rain', late = sky.time === 'dusk';
    if (wet) a.parts.push(noise('bandpass', 3500, .6, .5, a.g));
    if (kind === 'desert') { legacyAmb(a); return; }
    const names = BEDS[kind], objs = names.map(fetchS);
    // synth wind holds the space until the recorded beds decode (and stays as a quiet low rumble under strong wind)
    const w = noise('lowpass', 300 + sky.mph * 25, .7, .02 + sky.mph * .006, a.g); a.parts.push(w); a.rumble = w;
    Promise.all(objs.map(o => o.p)).then(() => { if (amb !== a) return; const [bed, wind] = objs;
      const bedG = kind === 'heath' ? (wet ? .15 : late ? .35 : .7) : kind === 'links' ? .8 : kind === 'alpine' ? .3 : .7;   // heath's bed is birdsong
      if (bed.b) a.bed = loop(bed, bedG, a.g), a.parts.push(a.bed);
      if (wind.b) a.wind = loop(wind, windG(sky.mph) * (kind === 'autumn' ? .9 : 1), a.g, windF(sky.mph)), a.parts.push(a.wind);
      if (a.bed || a.wind) a.rumble.g.gain.setTargetAtTime(.01 + sky.mph * .003, now(), 2); });
    const sched = (key, lo, hi, gain, cond) => { const go = () => { if (amb !== a) return; if (!cond || cond()) { const pan = rnd() * 1.6 - .8, far = rnd();
        ps(key, { gain: gain * (1 - far * .55), pan, lp: 16000 - far * 11000, rev: .15 + far * .35, rate: .94 + rnd() * .1, dest: a.g }); }
      a.t.push(setTimeout(go, (lo + rnd() * (hi - lo)) * 1000)); }; a.t.push(setTimeout(go, (lo * .4 + rnd() * lo) * 1000)); };
    if (kind === 'links') { sched('gull', 9, 24, .35); sched('gust', 18, 40, .5, () => sky.mph > 9); }
    if (kind === 'heath') { sched('pigeon', 14, 34, .3, () => !wet); sched('woodpk', 35, 80, .25, () => !wet && !late); sched('gust', 22, 50, .4, () => sky.mph > 11); }
    if (kind === 'autumn') { sched('rook', 12, 30, .3); sched('gust', 20, 45, .45, () => sky.mph > 10); }
    if (kind === 'alpine') alpine(a, wet, late);
    if (!wet && !late && kind === 'autumn') birds(a);   // a few soft synth chirps stay on the parkland courses only
  }
  function birds(a) { const chirp = () => { if (amb !== a) return; const t = now(), f = 2600 + rnd() * 2200, n = 2 + (rnd() * 4 | 0);
      for (let k = 0; k < n; k++) { const o = ac.createOscillator(), g = ac.createGain(), s = t + k * (.09 + rnd() * .05); o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f * (1.2 + rnd() * .4), s + .06);
        g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.006, s + .01); g.gain.exponentialRampToValueAtTime(.0001, s + .08); o.connect(g); g.connect(a.g); g.connect(rev); o.start(s); o.stop(s + .1); }
      a.t.push(setTimeout(chirp, 3000 + rnd() * 8000)); }; a.t.push(setTimeout(chirp, 2500)); }
  // v6 Mount Yodelmore: the roar of a distant waterfall (soft low noise, never louder than the wind), cowbells from the high pasture (two
  // detuned square tones through a bandpass, a short clank, in small clusters as a cow walks) and now and then a marmot's whistle
  function alpine(a, wet, late) { const falls = noise('lowpass', 900, .5, .045, a.g); falls.fl.frequency.value = 900; a.parts.push(falls, noise('bandpass', 2400, .7, .008, a.g));
    const bell = (t, far) => { const g = ac.createGain(), bp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), p = ac.createStereoPanner ? ac.createStereoPanner() : null; bp.type = 'bandpass'; bp.frequency.value = 900 + rnd() * 300; bp.Q.value = 3; lp.type = 'lowpass'; lp.frequency.value = 5200 - far * 3800;
      const pk = .05 * (1 - far * .7); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pk, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + .45);
      for (const f of [540, 800]) { const o = ac.createOscillator(); o.type = 'square'; o.frequency.value = f * (.94 + rnd() * .12); o.connect(bp); o.start(t); o.stop(t + .5); }
      bp.connect(lp); lp.connect(g); if (p) { p.pan.value = rnd() * 1.6 - .8; g.connect(p); p.connect(a.g); } else g.connect(a.g); g.connect(rev); };
    const herd = () => { if (amb !== a) return; if (!wet) { const t = now(), far = .4 + rnd() * .6, n = 1 + (rnd() * 4 | 0); for (let k = 0; k < n; k++) bell(t + k * (.35 + rnd() * .5), far); } a.t.push(setTimeout(herd, 4000 + rnd() * 9000)); };
    const marmot = () => { if (amb !== a) return; if (!wet && !late) { const t = now(), o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(3100 + rnd() * 400, t); o.frequency.exponentialRampToValueAtTime(2500, t + .28);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.012, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .32); o.connect(g); g.connect(a.g); g.connect(rev); o.start(t); o.stop(t + .35); }
      a.t.push(setTimeout(marmot, 20000 + rnd() * 40000)); };
    a.t.push(setTimeout(herd, 1500 + rnd() * 3000), setTimeout(marmot, 9000 + rnd() * 12000)); }
  // the older synthesised desert layer (proposal course only): dry wind + cicada shimmer
  function legacyAmb(a) { a.parts.push(noise('lowpass', 300 + sky.mph * 25, .7, .05 + sky.mph * .012, a.g));
    const c = noise('bandpass', 5200, 8, .012, a.g); a.parts.push(c); const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 7; lg.gain.value = .01; l.connect(lg); lg.connect(c.g.gain); l.start(); a.parts.push({ s: l });
    a.parts.push(noise('bandpass', 900, .4, .03, a.g)); }
  function windTo(mph) { const a = amb; if (!a) return; const t = now(); if (a.wind) { a.wind.g.gain.setTargetAtTime(windG(mph) * (a.kind === 'autumn' ? .9 : 1), t, 2); a.wind.f.frequency.setTargetAtTime(windF(mph), t, 2); }
    if (a.rumble) a.rumble.g.gain.setTargetAtTime((a.bed || a.wind ? .01 : .02) + mph * (a.bed || a.wind ? .003 : .006), t, 2); }
  function stopAmb() { if (!amb) return; const a = amb; amb = null; a.t.forEach(clearTimeout); a.g.gain.setTargetAtTime(0, now(), .5); setTimeout(() => { a.parts.forEach(p => { try { p.s.stop(); } catch (e) {} }); a.g.disconnect(); }, 2500); }

  // ---------- synth fallbacks (used only until / unless the samples decode) ----------
  function sample(k, gain, rate) { const L = buf[k]; if (!L) return; const o = L[(rnd() * L.length) | 0]; if (!o || !o.b) return;
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = o.b; s.playbackRate.value = rate || (.95 + rnd() * .1); g.gain.value = gain; s.connect(g); g.connect(bus.sfx); s.start(); }
  function burst(type, f0, f1, dur, gain, q) { const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(), t = now(); s.buffer = noiseB; fl.type = type; fl.Q.value = q || 1;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * .35); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(bus.sfx); s.start(t); s.stop(t + dur + .05); }
  function tone(f0, f1, dur, gain, type, delay) { const o = ac.createOscillator(), g = ac.createGain(), t = now() + (delay || 0); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); g.connect(bus.sfx); o.start(t); o.stop(t + dur + .02); }
  const FAMS = { D: 'driver', '3W': 'wood', '5W': 'wood', H: 'wood', '4H': 'wood', PW: 'wedge', GW: 'wedge', SW: 'wedge', LW: 'wedge', P: 'putter' };
  const famOf = c => FAMS[c] || (/W$/.test(c || '') ? 'wood' : 'iron');
  const SANDY = s => s === 'sand' || s === 'bunker' || s === 'pot' || s === 'waste', ROUGHY = s => s === 'rough' || s === 'semi' || s === 'fescue' || s === 'heather';
  function hitSynth(fam, p, q, v) {
    if (fam === 'driver') { sample('strike', .75 * v, .7 + p * .15); tone(1250, 620, .16, .11 * v * q, 'triangle'); tone(420, 260, .2, .07 * v); }
    else if (fam === 'wood') { sample('strike', .75 * v, .8 + p * .15); tone(1500, 800, .11, .09 * v * q, 'triangle'); }
    else if (fam === 'wedge') { sample('strike', .6 * v, 1.05); tone(2600, 1500, .04, .07 * v * q); burst('highpass', 3000, 5000, .07, .12 * v, .8); }
    else { sample('strike', .85 * v, .9 + p * .2); tone(2200, 1100, .05, .11 * v * q); }
    if (q < .6) tone(180, 90, .12, .08, 'square'); }

  // ---------- strikes: recorded driver / iron / wedge contact. Woods use the driver bank pitched up, hybrids sit between.
  // Pitch and level follow power; strike quality q (0..1) blends in a thin, fat or toe layer and dulls the crack. ----------
  function hit(o) { const p = o.p == null ? .7 : o.p, fam = famOf(o.club), lie = o.lie || 'fairway', q = o.q == null ? 1 : o.q, v = .5 + p * .5, j = () => .97 + rnd() * .06;
    duckAmb(); let played = null;
    const dull = q < .75 ? 2500 + q * 12000 : 0;
    if (fam === 'driver') played = ps('driver', { gain: v * (.75 + .25 * q), rate: (.94 + p * .1) * j(), lp: dull || 0 });
    else if (fam === 'wood') played = ps('driver', { gain: v * .85 * (.75 + .25 * q), rate: (o.club === 'H' || o.club === '4H' ? 1.12 : 1.05) * (.95 + p * .08) * j(), lp: dull || 0 });
    else if (fam === 'wedge') played = ps('wedge', { gain: (.4 + p * .6) * (.8 + .2 * q), rate: (.96 + p * .06) * j(), lp: dull || 0 });
    else played = ps('iron', { gain: v * (.75 + .25 * q), rate: (/^[3-5]/.test(o.club || '') ? .95 : /^[89]/.test(o.club || '') ? 1.04 : 1) * j(), lp: dull || 0 });
    if (played && q < .6) { const r = rnd(), m = SANDY(lie) ? 'fat' : r < .45 ? 'thin' : r < .8 ? 'fat' : 'toe';
      if (m === 'toe') ps(fam === 'wedge' ? 'wedge' : 'iron', { gain: .5 * v, rate: .82, lp: 1800, q: 4 });
      else ps(m, { gain: (.9 - q) * v, rate: .95 + rnd() * .1 }); }
    if (!played) hitSynth(fam, p, q, v);
    if (SANDY(lie)) { if (!ps('lsand', { gain: .9 * v, rate: .9 + rnd() * .15 })) { burst('lowpass', 900, 200, .3, .45 * v, .6); burst('highpass', 2500, 6000, .45, .16 * v, .5); } }
    else if (ROUGHY(lie)) { if (!ps('lgrass', { gain: .55 * v, rate: .7, lp: 2200 })) burst('bandpass', 1800, 700, .18, .22 * v, 1); } }
  function landOn(s, at) { const w = where(at), g = w.g == null ? 1 : w.g, lpw = w.lp || 18000, base = { pan: w.pan, rev: w.rev };
    if (SANDY(s)) { if (!ps('lsand', { ...base, gain: .7 * g, rate: .95 + rnd() * .15, lp: lpw })) { sample('sand', .8, .8); burst('lowpass', 700, 180, .22, .3, .7); } }
    else if (s === 'water') splash(at);
    else if (s === 'green' || s === 'fringe') { if (!ps('lgrass', { ...base, gain: .45 * g, rate: 1.15 + rnd() * .1, lp: Math.min(lpw, 5000) })) { sample('grass', .4, 1.1); tone(320, 220, .06, .04); } }
    else if (s === 'path') { if (!ps('lpath', { ...base, gain: .8 * g, rate: .95 + rnd() * .1, lp: lpw })) { sample('strike', .35, 1.5); tone(1700, 1300, .03, .05); } }
    else if (s === 'tree') treeHit(at);
    else if (!ps('lgrass', { ...base, gain: (ROUGHY(s) ? .4 : .65) * g, rate: ROUGHY(s) ? .78 : .92 + rnd() * .08, lp: Math.min(lpw, ROUGHY(s) ? 1500 : 3200) })) sample('grass', s === 'rough' ? .55 : .7, s === 'rough' ? .8 : 1); }
  function treeHit(at) { const w = where(at), g = w.g == null ? 1 : w.g;
    if (!ps('tree', { pan: w.pan, rev: .3, gain: .8 * g, rate: .8 + rnd() * .3, lp: w.lp })) sample('strike', .5, .6);
    else ps('lgrass', { pan: w.pan, gain: .25 * g, rate: 1.4, hp: 1500, delay: .05 }); }   // leaves / needles brushing
  let splashT = 0;
  function splash(at) { const tn = Date.now(); if (tn - splashT < 1500) return; splashT = tn; const w = where(at), g = w.g == null ? 1 : w.g;
    if (!ps('water', { pan: w.pan, rev: (w.rev || 0) + .15, gain: .85 * g, rate: .95 + rnd() * .1, lp: w.lp })) { burst('lowpass', 2500, 300, .9, .7, .7); burst('bandpass', 1200, 500, .5, .35, 2); return; }
    ps('water', { pan: w.pan, gain: .7 * g, rate: .55, lp: 520, q: 2, delay: .07 }); }   // the muffled, underwater 'bloop' as the ball sinks
  function clap(lvl, delay) { const t = Date.now(); if (t - clapT < 3000) return; clapT = t; const i = lvl >= 2 ? 2 : lvl >= 1 ? 1 : 0;
    ps('clap', { i, gain: [.32, .4, .5][i], rev: .3, lp: 9000, delay: delay || 0, rate: .97 + rnd() * .06 }); }
  let pendingClap = null;
  const SFX = {
    hit,
    ui: k => k === 'back' ? tone(660, 520, .06, .035) : k === 'ok' ? (tone(784, 784, .09, .03), tone(1175, 1175, .12, .025, 'sine', .07)) : tone(1046, 980, .035, .03),
    lip: at => { const w = where(at); if (!ps('scup', { pan: w.pan, gain: .55, rate: 1.1 + rnd() * .1, dur: .32 })) { sample('rattle', .7, 1.3); setTimeout(() => ok() && sample('rattle', .45, 1.6), 70); tone(1900, 1600, .05, .03); } },
    chime: lvl => { const ns = lvl >= 2 ? [0, 4, 7, 12] : lvl >= 1 ? [0, 4, 7] : [0, 7]; ns.forEach((n, i) => tone(523 * Math.pow(2, n / 12), 523 * Math.pow(2, n / 12), .9, .018, 'sine', i * .11));
      if (pendingClap) { clearTimeout(pendingClap); pendingClap = null; } clap(1 + (lvl >= 2 ? 1 : 0), .25); },
    clap: lvl => clap(lvl || 0),
    whoosh: a => { const o = typeof a === 'object' && a ? a : { p: a }, p = o.p == null ? .8 : o.p, fam = famOf(o.club);
      const sp = fam === 'driver' ? 1 : fam === 'wood' ? .95 : fam === 'wedge' ? .8 : fam === 'putter' ? .5 : .88;   // longer shaft = faster, deeper swish
      if (!ps('swish', { gain: (.12 + p * .35) * sp, rate: (.8 + p * .3) * (fam === 'wedge' ? 1.08 : 1) * (.96 + rnd() * .08), lp: 2500 + p * sp * 9000 })) burst('bandpass', 400, 2400, .32, .5 * (.4 + p * .6), 1.4); },
    strike: p => hit({ p: p == null ? .7 : p, club: '7i', q: 1 }),
    putt: p => { const v = p == null ? .6 : p; duckAmb(); if (!ps('sputt', { gain: .35 + v * .55, rate: (.97 + v * .06) * (.98 + rnd() * .04) })) sample('putt', .7, 1.1); },
    land: landOn,
    tree: treeHit,
    splash,
    cup: at => { const w = where(at); if (!ps('scup', { pan: w.pan, gain: .8, rate: .97 + rnd() * .06 })) { tone(2400, 2100, .05, .03, 'sine', .02); tone(2400, 2150, .04, .02, 'sine', .21); sample('rattle', .8, 1.2); setTimeout(() => ok() && sample('rattle', .5, 1.4), 90); setTimeout(() => ok() && sample('cup', .6), 380); }
      if (pendingClap) clearTimeout(pendingClap); pendingClap = setTimeout(() => { pendingClap = null; if (ok() && set.sound) clap(0, 0); }, 900); },
  };
  root.GolfAudio = {
    play: (name, a, at) => { if (ok() && set.sound && SFX[name]) try { SFX[name](a, at); } catch (e) {} },
    music: on => { wantMusic = !!on; if (!ok()) return; if (on && set.music) startMusic(); else stopMusic(); },
    duck: on => { if (ok()) bus.music.gain.setTargetAtTime(set.music ? (on ? MUSV * .5 : MUSV) : 0, now(), .8); },
    sky: s => { const prev = sky; sky = s ? { mph: s.mph || 0, weather: s.weather, time: s.time } : null; if (!ok()) return;
      if (!sky) return stopAmb(); if (amb && prev && prev.weather === sky.weather && prev.time === sky.time) windTo(sky.mph); else startAmb(); },
    scene: k => { if (k === scene) return; scene = k || null; if (ok() && sky && (!amb || amb.kind !== kindOf(scene))) startAmb(); },
    wind: mph => { if (sky) sky.mph = mph || 0; if (ok()) windTo(mph || 0); },
    ear: (x, y, yaw) => { ear = { x, y, yaw: yaw || 0 }; },
    settings: () => ({ ...set }),
    set: patch => { Object.assign(set, patch); try { localStorage.setItem(KEY, JSON.stringify(set)); } catch (e) {}
      if (!ac) return; out.gain.setTargetAtTime(set.vol, now(), .1); bus.sfx.gain.value = set.sound ? 1 : 0; bus.amb.gain.value = set.sound ? AMBV : 0;
      bus.music.gain.setTargetAtTime(set.music ? MUSV : 0, now(), .3); if (set.music && wantMusic) startMusic(); },
    state: () => ({ ctx: ac ? ac.state : 'none', music: !!mus, amb: !!amb, ambKind: amb ? amb.kind : null, beds: !!(amb && (amb.bed || amb.wind)),
      loaded: Object.values(buf).flat().filter(o => o.b).length + Object.values(cache).filter(o => o.b).length, samples: Object.keys(cache).length }),
  };
  // v3o: a separate music toggle (#bMus, if the page has one) so the score can be muted while the sound effects stay on
  if (typeof document !== 'undefined') { const wire = () => { const b = document.getElementById('bMus'); if (!b || b._w) return; b._w = 1; const t = () => { b.textContent = set.music === false ? 'Music off' : 'Music on'; }; t();
    b.onclick = () => { root.GolfAudio.set({ music: set.music === false }); t(); }; };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire(); }
})(typeof window !== 'undefined' ? window : globalThis);
