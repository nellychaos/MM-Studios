// Scout Swing sound, on the shared MM Studios engine (core/audio/mm-studios-audio.js, global MMStudiosAudio). Presentation only:
// nothing here touches the sim. The engine owns the context, the first-tap unlock, the iPhone silent switch (ambient session),
// the buses, the loading and the shared settings key mms.audio (Volume, Sound, Music); this file is Swing's bank: what a strike,
// a landing, the cup, the gallery and a course sound like. It replaced golf/audio.js (2026-11-03, branch swing-audio).
// The samples are CC0 recordings in golf-v3/audio/ (golf-v3/audio/LICENSES.md); the gallery reactions are the shared crowd
// files in core/audio/shared/ (art/sound/LICENSES.md). Every sound falls back to a code-made layer while its file is not
// decoded yet. The music is code-made (a calm lo-fi loop). Spatial hooks: play(name, arg, [x, y]) and ear(x, y, yaw).
(function (root) {
  'use strict';
  const MA = root.MMStudiosAudio; if (!MA) return;
  const R = (p, n) => Array.from({ length: n }, (_, i) => `${p}_${i + 1}.m4a`), Rz = (p, n) => Array.from({ length: n }, (_, i) => `${p}_${i}.m4a`);
  const E = MA.create({ base: 'audio/', shared: '../core/audio/shared/' });
  const BEDS = { links: ['links_bed', 'links_wind'], heath: ['heath_bed', 'heath_wind'], autumn: ['autumn_bed', 'autumn_wind'], alpine: ['heath_wind', 'links_wind'],
    augusta: ['augusta_bed', 'heath_wind'], lakes: ['lakes_bed', 'links_wind'] };   // swing-landmarks-audio: the real courses' own beds (self-synthesised, LICENSES.md) over the pine and the reed winds   // v6 alpine: two winds, plus the synth falls, cowbells and marmots below
  E.add({
    // the swing and the strike first: they play on the first shot
    swish: { files: R('whoosh', 5), pri: 0 }, driver: { files: R('driver', 7), pri: 0 }, iron: { files: R('iron', 5), pri: 0 },
    wedge: { files: R('wedge', 9), pri: 0 }, sputt: { files: R('putt', 2), pri: 0 }, fat: { files: ['mis_fat.m4a'], pri: 1 }, thin: { files: ['mis_thin.m4a'], pri: 1 },
    // the ball
    lground: { files: R('land_ground', 7), pri: 1 }, lgrass: { files: R('land_grass', 2), pri: 1 }, lpath: { files: ['land_path.m4a'], pri: 1 },
    lsand: { files: R('land_sand', 3), pri: 1 }, water: { files: R('water', 3), pri: 1 }, tree: { files: ['tree_1.m4a'], pri: 1 },
    scup: { files: R('cup', 5), pri: 1 }, pin: { files: ['pin_1.m4a'], pri: 1 },
    // the gallery: golf claps and a golf crowd's reaction (golf-v3/audio), and real venue reactions (core/audio/shared)
    clap: { files: R('clap', 3), bus: 'crowd', pri: 2 }, gallery: { files: ['gallery_1.m4a'], bus: 'crowd', pri: 2 },
    ooh: { files: Rz('crowd_ooh', 4), shared: true, bus: 'crowd', pri: 3 }, groan: { files: Rz('crowd_groan', 3), shared: true, bus: 'crowd', pri: 3 },
    gasp: { files: ['crowd_gasp_0.m4a'], shared: true, bus: 'crowd', pri: 3 },
    // the course: one bed and one wind loop for each course (lazy: a round loads its own course only), the flag, and birds
    ...Object.fromEntries(Object.values(BEDS).flat().map(n => [n, { files: [n + '.m4a'], bus: 'crowd', lazy: true }])),
    flag: { files: ['flag_wind.m4a'], bus: 'crowd', lazy: true },
    gull: { files: R('gull', 5), lazy: true }, pigeon: { files: R('pigeon', 2), lazy: true }, woodpk: { files: ['woodpk_1.m4a'], lazy: true },
    rook: { files: R('rook', 3), lazy: true }, gust: { files: ['gust_1.m4a'], lazy: true },
    // the Kenney impacts (golf-v3/assets/audio, CC0): the first fallback while the recordings decode
    k_strike: ['../assets/audio/impactWood_light_000.m4a', '../assets/audio/impactWood_light_001.m4a'], k_putt: ['../assets/audio/impactGeneric_light_000.m4a'],
    k_rattle: ['../assets/audio/impactGeneric_light_001.m4a'], k_grass: ['../assets/audio/impactSoft_medium_000.m4a', '../assets/audio/impactSoft_medium_001.m4a'],
    k_sand: ['../assets/audio/footstep_grass_001.m4a', '../assets/audio/footstep_grass_003.m4a'], k_cup: ['../assets/audio/confirmation_001.m4a']
  });
  E.trim('music', 0.22); E.trim('crowd', 0.6);   // the old mix: music under everything, the course and the gallery at 0.6
  E.unlockOn(root);

  let place = null, gustV = 0, gustT = 0, earT = 0;   // swing-atmosphere: where the sea and the falls are (world.js commit), the gust at the camera
  let lastErr = null, scene = null, sky = null, ear = null, amb = null, mus = null, wantMusic = false, rev = null, noiseB = null, duck = null, crowd = null, clapT = 0, splashT = 0, pendingClap = null, flagOn = false;
  const rnd = Math.random, pick = a => a[(rnd() * a.length) | 0], now = () => E.now(), ok = () => E.ok();
  const ctx = () => E.ctx();
  // the outdoor tail (a generated impulse) and brown noise for the code layers, made once after the first sound is asked for
  function graph() {
    const ac = ctx(); if (!ac || rev) return !!ac;
    rev = ac.createConvolver(); const n = Math.round(ac.sampleRate * 2.4), ir = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / n, 3); }
    rev.buffer = ir; const rg = ac.createGain(); rg.gain.value = 0.25; rev.connect(rg); rg.connect(E.input('sfx'));
    const m = ac.sampleRate * 2; noiseB = ac.createBuffer(1, m, ac.sampleRate); const d = noiseB.getChannelData(0); let b = 0;
    for (let i = 0; i < m; i++) { b = (b + 0.02 * (rnd() * 2 - 1)) / 1.02; d[i] = b * 3.5; }   // brown noise
    duck = ac.createGain(); duck.connect(E.input('crowd'));   // the course bed ducks a touch under each strike
    return true;
  }
  function sendTo(amount) { if (!amount || !rev) return undefined; const g = ctx().createGain(); g.gain.value = amount; g.connect(rev); return g; }

  // ---------- sample player: a random take, pitch and level, optional pan, low-pass, high-pass, delay and outdoor tail ----------
  function ps(k, o) {
    o = o || {}; if (!ok() || !E.has(k) || !graph()) return null;
    return E.play(k, { when: now() + (o.delay || 0), gain: o.gain == null ? 1 : o.gain, rate: o.rate || (0.96 + rnd() * 0.08), pan: o.pan, lp: o.lp || undefined,
      hp: o.hp, dur: o.dur, fadeOut: o.dur ? 0.06 : undefined, variant: o.i, dest: o.dest, bus: o.bus, send: sendTo(o.rev), offset: o.off });
  }
  // world position -> pan, distance gain and air absorption, relative to the listener (the camera) when the game reports it
  function where(at) { if (!at || !ear) return {}; const dx = at[0] - ear.x, dy = at[1] - ear.y, d = Math.hypot(dx, dy), a = Math.atan2(dx, dy) - (ear.yaw || 0);
    return { pan: Math.sin(a) * Math.min(1, d / 12) * 0.8, g: 1 / (1 + d / 35), lp: Math.max(1400, 18000 - d * 90), rev: Math.min(0.5, d / 200) }; }
  function duckAmb() { if (!duck) return; const t = now(); duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(0.62, t, 0.02); duck.gain.setTargetAtTime(1, t + 0.35, 0.6); }

  // ---------- code-made layers: only while a file is not decoded yet ----------
  const SFX = () => E.input('sfx');
  function kenney(k, gain, rate) { if (!ok() || !E.has(k)) return; E.play(k, { gain, rate: rate || (0.95 + rnd() * 0.1) }); }
  function burst(type, f0, f1, dur, gain, q) { if (!graph()) return; const ac = ctx(), s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(), t = now(); s.buffer = noiseB; fl.type = type; fl.Q.value = q || 1;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(SFX()); s.start(t); s.stop(t + dur + 0.05); }
  function tone(f0, f1, dur, gain, type, delay) { if (!graph()) return; const ac = ctx(), o = ac.createOscillator(), g = ac.createGain(), t = now() + (delay || 0); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(SFX()); o.start(t); o.stop(t + dur + 0.02); }
  const FAMS = { D: 'driver', '3W': 'wood', '5W': 'wood', H: 'wood', '4H': 'wood', PW: 'wedge', GW: 'wedge', SW: 'wedge', LW: 'wedge', P: 'putter' };
  const famOf = c => FAMS[c] || (/W$/.test(c || '') ? 'wood' : 'iron');
  const SANDY = s => s === 'sand' || s === 'bunker' || s === 'pot' || s === 'waste', ROUGHY = s => s === 'rough' || s === 'semi' || s === 'fescue' || s === 'heather';
  function hitCode(fam, p, q, v) {
    if (fam === 'driver') { kenney('k_strike', 0.75 * v, 0.7 + p * 0.15); tone(1250, 620, 0.16, 0.11 * v * q, 'triangle'); tone(420, 260, 0.2, 0.07 * v); }
    else if (fam === 'wood') { kenney('k_strike', 0.75 * v, 0.8 + p * 0.15); tone(1500, 800, 0.11, 0.09 * v * q, 'triangle'); }
    else if (fam === 'wedge') { kenney('k_strike', 0.6 * v, 1.05); tone(2600, 1500, 0.04, 0.07 * v * q); burst('highpass', 3000, 5000, 0.07, 0.12 * v, 0.8); }
    else { kenney('k_strike', 0.85 * v, 0.9 + p * 0.2); tone(2200, 1100, 0.05, 0.11 * v * q); }
    if (q < 0.6) tone(180, 90, 0.12, 0.08, 'square'); }

  // ---------- strikes: recorded driver / iron / wedge contact (woods use the driver takes pitched up, hybrids sit between).
  // Pitch and level follow power; strike quality q (0..1) adds a thin, fat or toe layer and dulls the crack ----------
  function hit(o) { const p = o.p == null ? 0.7 : o.p, fam = famOf(o.club), lie = o.lie || 'fairway', q = o.q == null ? 1 : o.q, v = 0.5 + p * 0.5, j = () => 0.97 + rnd() * 0.06;
    duckAmb(); let played = null; const dull = q < 0.75 ? 2500 + q * 12000 : 0;
    if (fam === 'driver') played = ps('driver', { gain: v * (0.75 + 0.25 * q), rate: (0.94 + p * 0.1) * j(), lp: dull });
    else if (fam === 'wood') played = ps('driver', { gain: v * 0.85 * (0.75 + 0.25 * q), rate: (o.club === 'H' || o.club === '4H' ? 1.12 : 1.05) * (0.95 + p * 0.08) * j(), lp: dull });
    else if (fam === 'wedge') played = ps('wedge', { gain: (0.4 + p * 0.6) * (0.8 + 0.2 * q), rate: (0.96 + p * 0.06) * j(), lp: dull });
    else played = ps('iron', { gain: v * (0.75 + 0.25 * q), rate: (/^[3-5]/.test(o.club || '') ? 0.95 : /^[89]/.test(o.club || '') ? 1.04 : 1) * j(), lp: dull });
    if (played && q < 0.6) { const r = rnd(), m = SANDY(lie) ? 'fat' : r < 0.45 ? 'thin' : r < 0.8 ? 'fat' : 'toe';
      if (m === 'toe') ps(fam === 'wedge' ? 'wedge' : 'iron', { gain: 0.5 * v, rate: 0.82, lp: 1800 }); else ps(m, { gain: (0.9 - q) * v, rate: 0.95 + rnd() * 0.1 }); }
    if (!played) hitCode(fam, p, q, v);
    if (SANDY(lie)) { if (!ps('lsand', { gain: 0.9 * v, rate: 0.9 + rnd() * 0.15 })) { burst('lowpass', 900, 200, 0.3, 0.45 * v, 0.6); burst('highpass', 2500, 6000, 0.45, 0.16 * v, 0.5); } }
    else if (ROUGHY(lie)) { if (!ps('lgrass', { gain: 0.55 * v, rate: 0.7, lp: 2200 })) burst('bandpass', 1800, 700, 0.18, 0.22 * v, 1); } }

  // ---------- the ball lands: real golf-ball landings on turf (fairway, green), damped in the rough; sand, path, water, trees ----------
  function landOn(s, at) { const w = where(at), g = w.g == null ? 1 : w.g, lpw = w.lp || 18000, base = { pan: w.pan, rev: w.rev };
    if (SANDY(s)) { if (!ps('lsand', { ...base, gain: 0.7 * g, rate: 0.95 + rnd() * 0.15, lp: lpw })) { kenney('k_sand', 0.8, 0.8); burst('lowpass', 700, 180, 0.22, 0.3, 0.7); } }
    else if (s === 'water') splash(at);
    else if (s === 'green' || s === 'fringe') { if (!ps('lground', { ...base, gain: 0.5 * g, rate: 1.05 + rnd() * 0.1, lp: Math.min(lpw, 6000) })) { kenney('k_grass', 0.4, 1.1); tone(320, 220, 0.06, 0.04); } }
    else if (s === 'path') { if (!ps('lpath', { ...base, gain: 0.8 * g, rate: 0.95 + rnd() * 0.1, lp: lpw })) { kenney('k_strike', 0.35, 1.5); tone(1700, 1300, 0.03, 0.05); } }
    else if (s === 'tree') treeHit(at);
    else if (ROUGHY(s)) { if (!ps('lgrass', { ...base, gain: 0.4 * g, rate: 0.78, lp: Math.min(lpw, 1500) })) kenney('k_grass', 0.55, 0.8); }
    else if (!ps('lground', { ...base, gain: 0.65 * g, rate: 0.94 + rnd() * 0.08, lp: Math.min(lpw, 4500) })) kenney('k_grass', 0.7, 1); }
  function treeHit(at) { const w = where(at), g = w.g == null ? 1 : w.g;
    if (!ps('tree', { pan: w.pan, rev: 0.3, gain: 0.8 * g, rate: 0.8 + rnd() * 0.3, lp: w.lp })) kenney('k_strike', 0.5, 0.6);
    else ps('lgrass', { pan: w.pan, gain: 0.25 * g, rate: 1.4, hp: 1500, delay: 0.05 }); }   // leaves and needles brushing
  // the ball against the flagstick: a hollow metal knock, a gasp from the gallery when there is one
  function pinHit(at) { const w = where(at), g = w.g == null ? 1 : w.g;
    if (!ps('pin', { pan: w.pan, rev: 0.12, gain: 0.75 * g, rate: 0.9 + rnd() * 0.15, lp: Math.min(w.lp || 18000, 7000) })) { kenney('k_rattle', 0.6, 0.9); tone(1300, 1150, 0.12, 0.04); }
    react('gasp', 0.5, 0.15); }
  function splash(at) { const tn = Date.now(); if (tn - splashT < 1500) return; splashT = tn; const w = where(at), g = w.g == null ? 1 : w.g;
    if (!ps('water', { pan: w.pan, rev: (w.rev || 0) + 0.15, gain: 0.85 * g, rate: 0.95 + rnd() * 0.1, lp: w.lp })) { burst('lowpass', 2500, 300, 0.9, 0.7, 0.7); burst('bandpass', 1200, 500, 0.5, 0.35, 2); }
    else ps('water', { pan: w.pan, gain: 0.7 * g, rate: 0.55, lp: 520, delay: 0.07 });   // the muffled bloop as the ball sinks
    react('groan', 0.5, 0.35); }

  // ---------- the gallery: quiet, and scaled to the shot and to the people round this green (gallery(n), n = spectators).
  // A hole with no gallery is silent; a game that never reports one gets the claps alone, as before ----------
  const people = () => crowd == null ? 20 : crowd, gGain = n => Math.min(1, 0.35 + n / 120) / 0.6;   // the crowd bus is trimmed to 0.6
  function react(kind, size, delay) { if (!ok() || people() === 0 || crowd == null) return; const n = people();
    ps(kind, { bus: 'crowd', gain: gGain(n) * (0.25 + 0.45 * size), rate: 0.95 + rnd() * 0.1, rev: 0.25, lp: 3200, delay: delay || 0 }); }
  function clap(lvl, delay) { const t = Date.now(); if (t - clapT < 3000 || people() === 0) return; clapT = t; const i = lvl >= 2 ? 2 : lvl >= 1 ? 1 : 0, n = people();
    ps('clap', { bus: 'crowd', i, gain: [0.32, 0.4, 0.5][i] / 0.6 * (crowd == null ? 1 : Math.min(1.2, 0.5 + n / 80)), rev: 0.3, lp: 9000, delay: delay || 0, rate: 0.97 + rnd() * 0.06 });
    if (lvl >= 2 && crowd) ps('gallery', { bus: 'crowd', gain: gGain(n) * 0.7, rev: 0.2, lp: 6000, delay: (delay || 0) + 0.3 }); }   // an eagle or better: the gallery's roar

  // ---------- music: a calm lo-fi loop made in code (68 bpm, swung): a plucked nylon guitar, a soft electric piano, a sine
  // bass, a brushed shaker and a felt kick, under a warm low-pass with a little wobble and vinyl crackle. 16-bar form ----------
  const PROG = [[41, [57, 60, 64, 67]], [40, [55, 59, 62, 64]], [38, [57, 60, 64, 65]], [36, [55, 59, 62, 64]],     // Fmaj9 Em7 Dm9 Cmaj7
                [41, [57, 60, 64, 67]], [45, [55, 60, 64, 67]], [38, [57, 60, 62, 65]], [43, [53, 57, 62, 65]]];   // Fmaj9 Am7 Dm7 G7sus
  const PENT = [64, 67, 69, 72, 74, 76, 79], hz = m => 440 * Math.pow(2, (m - 69) / 12), BEAT = 60 / 68, BAR = 4 * BEAT, SW = 0.62;
  const plk = {}; function pluck(m) { if (plk[m]) return plk[m]; const ac = ctx(), sr = ac.sampleRate, n = Math.floor(sr * 2.6), b = ac.createBuffer(1, n, sr), d = b.getChannelData(0), P = Math.max(2, Math.round(sr / hz(m))), ring = new Float32Array(P);
    for (let i = 0; i < P; i++) ring[i] = (rnd() * 2 - 1) * (1 - i / P * 0.3); let j = 0, prev = 0;
    for (let i = 0; i < n; i++) { const v = ring[j], nx = ring[(j + 1) % P]; const y = 0.4985 * (v + nx); ring[j] = y * 0.996; d[i] = v * 0.6 + prev * 0.4; prev = v; j = (j + 1) % P; }
    return plk[m] = b; }
  function gtr(m, t, g, pan) { const ac = ctx(), s = ac.createBufferSource(), gg = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null; s.buffer = pluck(m); s.detune.value = mus.wob;
    gg.gain.setValueAtTime(g, t); gg.gain.setTargetAtTime(0, t + 1.6, 0.5); s.connect(gg); if (p) { p.pan.value = pan || 0; gg.connect(p); p.connect(mus.lp); } else gg.connect(mus.lp); gg.connect(mus.r); s.start(t); s.stop(t + 2.6); }
  function ep(m, t, dur, g) { const ac = ctx(), o = ac.createOscillator(), o2 = ac.createOscillator(), mg = ac.createGain(), gg = ac.createGain(); o.frequency.value = hz(m); o2.frequency.value = hz(m) * 2; mg.gain.setValueAtTime(hz(m) * 0.9, t); mg.gain.exponentialRampToValueAtTime(hz(m) * 0.05, t + 0.4);
    o2.connect(mg); mg.connect(o.frequency); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(g, t + 0.015); gg.gain.setTargetAtTime(0, t + 0.05, dur * 0.45); o.connect(gg); gg.connect(mus.lp); gg.connect(mus.r); o.start(t); o2.start(t); o.stop(t + dur * 2.5); o2.stop(t + dur * 2.5); }
  function bassN(m, t, dur) { const ac = ctx(), o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = hz(m - 12); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.2, t + 0.03); g.gain.setTargetAtTime(0, t + dur * 0.7, 0.15); o.connect(g); g.connect(mus.lp); o.start(t); o.stop(t + dur + 1); }
  function kick(t) { const ac = ctx(), o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14); g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g); g.connect(mus.lp); o.start(t); o.stop(t + 0.35); }
  function shk(t, g) { const ac = ctx(), s = ac.createBufferSource(), f = ac.createBiquadFilter(), gg = ac.createGain(); s.buffer = noiseB; f.type = 'highpass'; f.frequency.value = 5200; gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(g, t + 0.012); gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    s.connect(f); f.connect(gg); gg.connect(mus.lp); s.start(t, rnd()); s.stop(t + 0.12); }
  function bar(i, t) { const k = i % 16, [bs, ch] = PROG[k % 8], B = k >= 8, last = k === 15, e = n => t + (Math.floor(n / 2) + (n % 2 ? SW : 0)) * BEAT;   // swung 8th n (0..7)
    mus.wob = Math.sin(i * 0.7) * 4;
    ep(ch[0], t, BAR * 0.9, 0.028); ep(ch[1], t + 0.012, BAR * 0.9, 0.024); ep(ch[2], t + 0.02, BAR * 0.9, 0.022); ep(ch[3], t + 0.03, BAR * 0.9, 0.02);
    if (!last) { ep(ch[1], e(3), BEAT * 1.2, 0.016); ep(ch[3], e(3) + 0.01, BEAT * 1.2, 0.014); }
    bassN(bs, t, BEAT * 1.6); if (!last) bassN(bs + (rnd() < 0.5 ? 7 : 12), e(5), BEAT * 0.9);
    const pat = B ? [0, 2, 3, 4, 6, 7] : [0, 3, 4, 6]; for (const n of pat) if (rnd() < 0.85) gtr(ch[(n + (i & 1)) % 4] - 12 + (n > 4 ? 12 : 0), e(n), 0.32, -0.25);
    if (B && !last) for (let n = 1; n < 8; n += 2 + (rnd() * 2 | 0)) if (rnd() < 0.6) gtr(PENT[(rnd() * PENT.length) | 0] - 12, e(n), 0.22, 0.3);
    if (i >= 2 && !last) { kick(t); kick(e(5)); for (let n = 0; n < 8; n++) shk(e(n), n % 2 ? 0.03 : 0.018); } }
  function startMusic() { if (mus || !ok() || !E.settings().music || !graph()) return; const ac = ctx();
    mus = { g: ac.createGain(), r: ac.createGain(), lp: ac.createBiquadFilter(), i: 0, t: now() + 0.1, wob: 0 };
    mus.lp.type = 'lowpass'; mus.lp.frequency.value = 2600; mus.lp.Q.value = 0.3; mus.lp.connect(mus.g); mus.r.gain.value = 0.35;
    { const cr = ac.createBufferSource(), cb = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), cd = cb.getChannelData(0); for (let i = 0; i < cd.length; i++) cd[i] = (rnd() < 0.0007 ? (rnd() - 0.5) * 0.5 : 0) + (rnd() - 0.5) * 0.004;
      cr.buffer = cb; cr.loop = true; const cg = ac.createGain(); cg.gain.value = 0.5; cr.connect(cg); cg.connect(mus.g); cr.start(); mus.cr = cr; }
    // the music and its share of the outdoor tail both go through the music bus, so Music off silences the tail too
    const mrev = ac.createConvolver(); mrev.buffer = rev.buffer; mus.mrev = mrev; mrev.connect(E.input('music'));
    mus.g.gain.value = 0; mus.g.gain.setTargetAtTime(1, now(), 1.2); mus.r.connect(mus.g); mus.r.connect(mrev); mus.g.connect(E.input('music')); const pr = ac.createGain(); pr.gain.value = 0.5 * 0.25; mus.g.connect(pr); pr.connect(mrev);
    const tick = () => { if (!mus) return; while (mus.t < now() + 1.5) { bar(mus.i++, mus.t); mus.t += BAR; } }; tick(); mus.timer = setInterval(tick, 400); }
  function stopMusic() { if (!mus) return; const m = mus; mus = null; clearInterval(m.timer); try { m.cr.stop(now() + 3); } catch (e) { /* stopped */ } m.g.gain.setTargetAtTime(0, now(), 0.6); setTimeout(() => { m.g.disconnect(); m.mrev.disconnect(); }, 4000); }

  // ---------- the course: a recorded bed and a wind loop that follows the round's wind (lazy, for the course being played),
  // the flag near the green, recorded birds placed around the listener. Rain adds hiss; songbirds drop in rain and at dusk ----------
  const kindOf = k => k === 'links' || k === 'clifftop' ? 'links' : k === 'heath' ? 'heath' : k === 'desert' ? 'desert' : k === 'alpine' ? 'alpine' : k === 'augusta' ? 'augusta' : k === 'lakes' ? 'lakes' : 'autumn';
  const windG = mph => Math.min(1, 0.18 + mph * 0.045), windF = mph => Math.min(16000, 1400 + mph * 650);
  function noise(type, f, q, gain, dest) { const ac = ctx(), s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseB; s.loop = true;
    fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = gain; s.connect(fl); fl.connect(g); g.connect(dest); s.start(); return { src: s, g, lp: fl }; }
  function loop(name, gain, dest, lp) { const r = E.play(name, { loop: true, gain: 0.0001, dest, lp: lp || 20000, offset: rnd() * 20 }); if (r) r.g.gain.setTargetAtTime(gain, now(), 1.5); return r; }
  const whenHas = (names, a, f) => { let tries = 0; const go = () => { if (amb !== a) return; if (names.every(n => E.has(n))) f(); else if (++tries < 60) a.t.push(setTimeout(go, 500)); }; go(); };
  function startAmb() { stopAmb(); if (!ok() || !sky || !graph()) return; const ac = ctx(), kind = kindOf(scene), a = amb = { g: ac.createGain(), parts: [], kind, t: [] };
    a.g.gain.value = 0; a.g.gain.setTargetAtTime(1, now(), 1); a.g.connect(duck);
    const wet = sky.weather === 'rain', late = sky.time === 'dusk';
    if (wet) a.parts.push(noise('bandpass', 3500, 0.6, 0.5, a.g));
    if (kind === 'desert') { desertAmb(a); return; }
    const names = BEDS[kind]; E.need(...names, 'flag');
    // code wind holds the space until the recorded beds decode (and stays as a quiet low rumble under strong wind)
    a.rumble = noise('lowpass', 300 + sky.mph * 25, 0.7, 0.02 + sky.mph * 0.006, a.g); a.parts.push(a.rumble);
    whenHas(names, a, () => { const [bed, wind] = names;
      const bedG = kind === 'heath' ? (wet ? 0.15 : late ? 0.35 : 0.7) : kind === 'augusta' ? (wet ? 0.3 : late ? 0.45 : 0.7) : kind === 'lakes' ? (wet ? 0.55 : 0.75) : kind === 'links' ? 0.8 : kind === 'alpine' ? 0.3 : 0.7;   // heath's bed is birdsong
      a.bedG = bedG; a.bed = loop(bed, bedG, a.g); a.wind = loop(wind, windG(sky.mph) * (kind === 'autumn' ? 0.9 : 1), a.g, windF(sky.mph)); a.parts.push(a.bed, a.wind); placeTo(true);
      a.rumble.g.gain.setTargetAtTime(0.01 + sky.mph * 0.003, now(), 2); flagTo(); });
    const sched = (key, lo, hi, gain, cond) => { E.need(key); const go = () => { if (amb !== a) return; if (!cond || cond()) { const pan = rnd() * 1.6 - 0.8, far = rnd();
        ps(key, { gain: gain * (1 - far * 0.55), pan, lp: 16000 - far * 11000, rev: 0.15 + far * 0.35, rate: 0.94 + rnd() * 0.1, dest: a.g }); }
      a.t.push(setTimeout(go, (lo + rnd() * (hi - lo)) * 1000)); }; a.t.push(setTimeout(go, (lo * 0.4 + rnd() * lo) * 1000)); };
    if (kind === 'links') { sched('gull', 9, 24, 0.35); sched('gust', 18, 40, 0.5, () => sky.mph > 9); seaBed(a); }
    if (kind === 'heath') { sched('pigeon', 14, 34, 0.3, () => !wet); sched('woodpk', 35, 80, 0.25, () => !wet && !late); sched('gust', 22, 50, 0.4, () => sky.mph > 11); }
    if (kind === 'autumn') { sched('rook', 12, 30, 0.3); sched('gust', 20, 45, 0.45, () => sky.mph > 10); }
    if (kind === 'alpine') alpine(a, wet, late);
    if (kind === 'augusta') { sched('woodpk', 40, 90, 0.18, () => !wet && !late); sched('gust', 22, 50, 0.4, () => sky.mph > 10); }   // a pileated woodpecker in the Georgia pines now and then
    if (kind === 'lakes') { sched('gull', 16, 36, 0.22); sched('gust', 18, 40, 0.45, () => sky.mph > 9); }   // Botany Bay gulls over the wetlands
    if (!wet && !late && kind === 'autumn') birds(a); }   // a few soft code chirps stay on the parkland courses only
  function birds(a) { const chirp = () => { if (amb !== a) return; const ac = ctx(), t = now(), f = 2600 + rnd() * 2200, n = 2 + (rnd() * 4 | 0);
      for (let k = 0; k < n; k++) { const o = ac.createOscillator(), g = ac.createGain(), s = t + k * (0.09 + rnd() * 0.05); o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f * (1.2 + rnd() * 0.4), s + 0.06);
        g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.006, s + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.08); o.connect(g); g.connect(a.g); g.connect(rev); o.start(s); o.stop(s + 0.1); }
      a.t.push(setTimeout(chirp, 3000 + rnd() * 8000)); }; a.t.push(setTimeout(chirp, 2500)); }
  // v6 Arvenwald: the roar of a distant waterfall (soft low noise, never louder than the wind), cowbells from the high pasture (two
  // detuned square tones through a bandpass, a short clank, in small clusters as a cow walks) and now and then a marmot's whistle
  function alpine(a, wet, late) { const ac = ctx(), fp = ac.createStereoPanner ? ac.createStereoPanner() : null; if (fp) fp.connect(a.g); a.fallsP = fp;
    const falls = noise('lowpass', 900, .5, .045, fp || a.g); falls.lp.frequency.value = 900; const spr = noise('bandpass', 2400, .7, .008, fp || a.g); a.falls = [falls, spr]; a.parts.push(falls, spr); placeTo(true);
    const bell = (t, far) => { const g = ac.createGain(), bp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), p = ac.createStereoPanner ? ac.createStereoPanner() : null; bp.type = 'bandpass'; bp.frequency.value = 900 + rnd() * 300; bp.Q.value = 3; lp.type = 'lowpass'; lp.frequency.value = 5200 - far * 3800;
      const pk = .05 * (1 - far * .7); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pk, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + .45);
      for (const f of [540, 800]) { const o = ac.createOscillator(); o.type = 'square'; o.frequency.value = f * (.94 + rnd() * .12); o.connect(bp); o.start(t); o.stop(t + .5); }
      bp.connect(lp); lp.connect(g); if (p) { p.pan.value = rnd() * 1.6 - .8; g.connect(p); p.connect(a.g); } else g.connect(a.g); g.connect(rev); };
    const herd = () => { if (amb !== a) return; if (!wet) { const t = now(), far = .4 + rnd() * .6, n = 1 + (rnd() * 4 | 0); for (let k = 0; k < n; k++) bell(t + k * (.35 + rnd() * .5), far); } a.t.push(setTimeout(herd, 4000 + rnd() * 9000)); };
    const marmot = () => { if (amb !== a) return; if (!wet && !late) { const t = now(), o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(3100 + rnd() * 400, t); o.frequency.exponentialRampToValueAtTime(2500, t + .28);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.012, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .32); o.connect(g); g.connect(a.g); g.connect(rev); o.start(t); o.stop(t + .35); }
      a.t.push(setTimeout(marmot, 20000 + rnd() * 40000)); };
    a.t.push(setTimeout(herd, 1500 + rnd() * 3000), setTimeout(marmot, 9000 + rnd() * 12000)); }
  // swing-atmosphere: the sea that follows the camera. Each wave is a swell of low noise that rises, breaks (a brighter crash) and runs out in a
  // hiss of foam, every 5 to 10 s, from the nearest shore: panned to where the sea is from the camera and quieter with the distance to it
  function seaBed(a) { const ac = ctx(), p = ac.createStereoPanner ? ac.createStereoPanner() : null, g = ac.createGain(); g.gain.value = .5; g.connect(p || a.g); if (p) p.connect(a.g); a.sea = { g, p };
    const wave = () => { if (amb !== a) return; const t = now(), big = .6 + rnd() * .5, d = 1.3 + rnd() * 1.1;
      const s = ac.createBufferSource(), lp = ac.createBiquadFilter(), wg = ac.createGain(); s.buffer = noiseB; s.loop = true; lp.type = 'lowpass'; lp.Q.value = .4;
      lp.frequency.setValueAtTime(260, t); lp.frequency.linearRampToValueAtTime(700, t + d); lp.frequency.exponentialRampToValueAtTime(2600, t + d + .25); lp.frequency.exponentialRampToValueAtTime(420, t + d + 3.6);
      wg.gain.setValueAtTime(0, t); wg.gain.linearRampToValueAtTime(.05 * big, t + d); wg.gain.linearRampToValueAtTime(.16 * big, t + d + .3); wg.gain.exponentialRampToValueAtTime(.0001, t + d + 4.2);
      s.connect(lp); lp.connect(wg); wg.connect(g); s.start(t, rnd() * 1.5); s.stop(t + d + 4.4);
      const h = ac.createBufferSource(), hp = ac.createBiquadFilter(), hg = ac.createGain(); h.buffer = noiseB; h.loop = true; hp.type = 'highpass'; hp.frequency.value = 2200;   // the foam running out
      hg.gain.setValueAtTime(0, t + d); hg.gain.linearRampToValueAtTime(.03 * big, t + d + .5); hg.gain.exponentialRampToValueAtTime(.0001, t + d + 3.8); h.connect(hp); hp.connect(hg); hg.connect(g); if (rev) hg.connect(rev);
      h.start(t + d, rnd() * 1.5); h.stop(t + d + 4); a.t.push(setTimeout(wave, (5 + rnd() * 5) * 1000)); };
    a.t.push(setTimeout(wave, 600 + rnd() * 1500)); placeTo(true); }
  // where the sea and the falls are from the camera: pan and level (called with ear(), at most 7 times a second)
  function placeTo(now0) { const a = amb; if (!a || !ear) return; const t = now(), tc = now0 ? 0.05 : 0.5;
    const near = L => { let b = null, d = 1e9; for (const q of L) { const e = Math.hypot(q[0] - ear.x, q[1] - ear.y); if (e < d) { d = e; b = q; } } return b ? { d, pan: Math.sin(Math.atan2(b[0] - ear.x, b[1] - ear.y) - (ear.yaw || 0)) * Math.min(1, d / 15) * 0.85 } : null; };
    if (a.sea) { const n = place && place.sea && place.sea.length ? near(place.sea) : null, g = n ? 0.25 + 1.1 / (1 + n.d / 60) : 0.3;
      a.sea.g.gain.setTargetAtTime(g, t, tc); if (a.sea.p) a.sea.p.pan.setTargetAtTime(n ? n.pan : 0, t, tc);
      if (a.bed && a.bedG) a.bed.g.gain.setTargetAtTime(a.bedG * (n ? 0.55 + 0.45 / (1 + n.d / 120) : 0.8), t, tc * 2); }
    if (a.falls) { const n = place && place.falls ? near([place.falls]) : null, k = n ? 0.35 + 2.2 / (1 + n.d / 45) : 1;
      a.falls[0].g.gain.setTargetAtTime(.045 * k, t, tc); a.falls[1].g.gain.setTargetAtTime(.008 * k * 1.4, t, tc); if (a.fallsP) a.fallsP.pan.setTargetAtTime(n ? n.pan : 0, t, tc); } }
  // a gust passing the camera (atmos.js, 0..1): the wind loop swells and opens up
  function gustTo(g) { const a = amb; if (!a || !a.wind || !sky) return; const t = now(); a.wind.g.gain.setTargetAtTime(windG(sky.mph) * (a.kind === 'autumn' ? 0.9 : 1) * (1 + g * 0.8), t, 0.4);
    if (a.wind.lp) a.wind.lp.frequency.setTargetAtTime(Math.min(16000, windF(sky.mph) * (1 + g * 0.6)), t, 0.4); }
  // the desert proposal course keeps its code layer: dry wind and a cicada shimmer
  function desertAmb(a) { const ac = ctx(); a.parts.push(noise('lowpass', 300 + sky.mph * 25, 0.7, 0.05 + sky.mph * 0.012, a.g));
    const c = noise('bandpass', 5200, 8, 0.012, a.g); a.parts.push(c); const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 7; lg.gain.value = 0.01; l.connect(lg); lg.connect(c.g.gain); l.start(); a.parts.push({ src: l });
    a.parts.push(noise('bandpass', 900, 0.4, 0.03, a.g)); }
  // the flag snaps in the wind while the ball is near the green, louder in a stronger wind; calm air: no flag
  function flagTo() { const a = amb; if (!a || a.kind === 'desert') return; const want = flagOn && sky && sky.mph > 4 ? Math.min(0.5, 0.08 + sky.mph * 0.02) : 0;
    if (want && !a.flag && E.has('flag')) { a.flag = loop('flag', want, a.g, 9000); if (a.flag) a.parts.push(a.flag); }
    else if (a.flag) a.flag.g.gain.setTargetAtTime(want || 0.0001, now(), 1.2); }
  function windTo(mph) { const a = amb; if (!a) return; const t = now(); if (a.wind) { a.wind.g.gain.setTargetAtTime(windG(mph) * (a.kind === 'autumn' ? 0.9 : 1), t, 2); if (a.wind.lp) a.wind.lp.frequency.setTargetAtTime(windF(mph), t, 2); }
    if (a.rumble) a.rumble.g.gain.setTargetAtTime((a.bed || a.wind ? 0.01 : 0.02) + mph * (a.bed || a.wind ? 0.003 : 0.006), t, 2); flagTo(); }
  function stopAmb() { if (!amb) return; const a = amb; amb = null; a.t.forEach(clearTimeout); a.g.gain.setTargetAtTime(0, now(), 0.5);
    setTimeout(() => { a.parts.forEach(p => { try { p && p.src.stop(); } catch (e) { /* stopped */ } }); a.g.disconnect(); }, 2500); }

  // the first tap: start what the game asked for before it (the engine's own handler runs first, so the context exists)
  const wake = () => { if (!ok()) return; graph(); if (wantMusic) startMusic(); if (sky && !amb) startAmb(); };
  if (root.addEventListener) for (const ev of ['pointerdown', 'touchend', 'keydown', 'click']) root.addEventListener(ev, () => setTimeout(wake, 0), { capture: true, passive: true });
  E.onChange(s => { if (!s.music) stopMusic(); else if (wantMusic) startMusic(); if (!s.sound) stopAmb(); else if (sky && !amb) startAmb(); });

  const SFX_ = {
    hit,
    ui: k => k === 'back' ? tone(660, 520, 0.06, 0.035) : k === 'ok' ? (tone(784, 784, 0.09, 0.03), tone(1175, 1175, 0.12, 0.025, 'sine', 0.07)) : tone(1046, 980, 0.035, 0.03),
    // a near miss: the ball clicks on the rim and stays out. Never the cup recording (a ball dropping in): Nelson heard near putts
    // as holed (2026-11-10). kind: 'lip' (one rim click and the run round), 'horseshoe' (round the rim), 'over' (a fast ball skims it)
    lip: (kind, at) => { if (Array.isArray(kind)) { at = kind; kind = 'lip'; } const w = where(at), clicks = kind === 'horseshoe' ? 3 : kind === 'over' ? 1 : 2;
      for (let k = 0; k < clicks; k++) { const dt = k * (kind === 'horseshoe' ? 75 : 70), g = (kind === 'over' ? 0.3 : 0.6) * Math.pow(0.65, k), r = 1.3 + k * 0.15 + rnd() * 0.08;
        setTimeout(() => { if (!E.has('k_rattle')) return tone(1900 - k * 150, 1600 - k * 150, 0.05, 0.03 * g / 0.6); E.play('k_rattle', { gain: g, rate: r, pan: w.pan, lp: 6000 }); }, dt); }
      if (kind === 'over') react('ooh', 0.3, 0.2); else { react('ooh', 0.6, 0.15); react('groan', 0.35, 1.0); } },
    chime: lvl => { const ns = lvl >= 2 ? [0, 4, 7, 12] : lvl >= 1 ? [0, 4, 7] : [0, 7]; ns.forEach((n, i) => tone(523 * Math.pow(2, n / 12), 523 * Math.pow(2, n / 12), 0.9, 0.018, 'sine', i * 0.11));
      if (pendingClap) { clearTimeout(pendingClap); pendingClap = null; } clap(1 + (lvl >= 2 ? 1 : 0), 0.25); },
    clap: lvl => clap(lvl || 0),
    // swing-wildlife: a group goes up (golf-v3/wildlife.js): calls and wing claps from where it rises, more for a bigger group. A group
    // that moves on by itself ('self') is softer; ducks that only paddle away give a quack or two; a marmot whistles. A call whose file
    // is not decoded yet is a code-made call
    wild: (o, at) => { o = o || {}; const w = where(at), sp = o.sp, n = o.n || 1, g0 = (w.g == null ? 0.7 : w.g) * (o.why === 'self' ? 0.45 : 1), lp = w.lp || 16000;
      const claps = (k, f, gain, spread) => { for (let i = 0; i < k; i++) setTimeout(() => burst('bandpass', f * (0.8 + rnd() * 0.5), f * 0.55, 0.06 + rnd() * 0.04, gain * g0 * (0.5 + rnd() * 0.5), 1.4), (i * spread / k + rnd() * 0.05) * 1000); };
      const call = (key, k, gain, rate, spread, fb) => { E.need(key); for (let i = 0; i < k; i++) { const d = i === 0 ? rnd() * 0.08 : rnd() * spread;
          if (!ps(key, { gain: gain * g0 * (0.6 + rnd() * 0.4), pan: w.pan, lp, rev: w.rev, rate: rate * (0.92 + rnd() * 0.16), delay: d })) fb(d); } };
      if (sp === 'gull') { call('gull', Math.min(4, 1 + Math.round(n / 6)), 0.75, 1, 1.4, d => tone(1500, 950, 0.32, 0.02 * g0, 'sawtooth', d)); claps(Math.min(18, n + 4), 700, 0.16, 0.9); }
      else if (sp === 'wader') { for (let i = 0; i < Math.min(7, 2 + (n >> 1)); i++) tone(3100 + rnd() * 400, 2600, 0.07, 0.02 * g0, 'sine', i * (0.07 + rnd() * 0.1)); claps(Math.min(14, n), 1300, 0.08, 0.5); }
      else if (sp === 'heron') { call('rook', 1, 0.8, 0.52, 0, d => tone(420, 260, 0.35, 0.03 * g0, 'sawtooth', d)); claps(3, 260, 0.3, 1.6); }
      else if (sp === 'pigeon') { call('pigeon', 1, 0.4, 1, 0.3, () => {}); claps(Math.min(16, n + 6), 900, 0.2, 0.6); }
      else if (sp === 'rook') { call('rook', Math.min(4, 1 + Math.round(n / 5)), 0.7, 1, 1.2, d => tone(620, 420, 0.22, 0.02 * g0, 'sawtooth', d)); claps(Math.min(12, n), 650, 0.12, 0.9); }
      else if (sp === 'chough') { for (let i = 0; i < 3; i++) tone(2300 + rnd() * 300, 1500, 0.18, 0.016 * g0, 'triangle', i * (0.2 + rnd() * 0.2)); claps(6, 800, 0.08, 0.8); }
      else if (sp === 'duck') { const k = o.why === 'paddle' ? 1 + (rnd() < 0.5 ? 1 : 0) : 4; for (let i = 0; i < k; i++) tone(340 + rnd() * 40, 240, 0.11, 0.025 * g0, 'square', i * (0.16 + rnd() * 0.1)); if (o.why !== 'paddle') claps(10, 700, 0.18, 0.6); }
      else if (sp === 'marmot') { tone(3200 + rnd() * 300, 2500, 0.3, 0.035 * g0, 'sine', 0); tone(3100, 2450, 0.25, 0.02 * g0, 'sine', 0.42); } },
    react: k => k === 'near' ? react('ooh', 0.4, 0.2) : react(k, 0.5),   // the ball pulls up near the pin: a low "ooh"
    whoosh: a => { const o = typeof a === 'object' && a ? a : { p: a }, p = o.p == null ? 0.8 : o.p, fam = famOf(o.club);
      const sp = fam === 'driver' ? 1 : fam === 'wood' ? 0.95 : fam === 'wedge' ? 0.8 : fam === 'putter' ? 0.5 : 0.88;   // a longer shaft: a faster, deeper swish
      if (!ps('swish', { gain: (0.12 + p * 0.35) * sp, rate: (0.8 + p * 0.3) * (fam === 'wedge' ? 1.08 : 1) * (0.96 + rnd() * 0.08), lp: 2500 + p * sp * 9000 })) burst('bandpass', 400, 2400, 0.32, 0.5 * (0.4 + p * 0.6), 1.4); },
    strike: p => hit({ p: p == null ? 0.7 : p, club: '7i', q: 1 }),
    putt: p => { const v = p == null ? 0.6 : p; duckAmb(); if (!ps('sputt', { gain: 0.35 + v * 0.55, rate: (0.97 + v * 0.06) * (0.98 + rnd() * 0.04) })) kenney('k_putt', 0.7, 1.1); },
    land: landOn,
    tree: treeHit,
    pin: pinHit,
    splash,
    cup: at => { const w = where(at); if (!ps('scup', { pan: w.pan, gain: 0.8, rate: 0.97 + rnd() * 0.06 })) { tone(2400, 2100, 0.05, 0.03, 'sine', 0.02); tone(2400, 2150, 0.04, 0.02, 'sine', 0.21); kenney('k_rattle', 0.8, 1.2); setTimeout(() => kenney('k_rattle', 0.5, 1.4), 90); setTimeout(() => kenney('k_cup', 0.6), 380); }
      if (pendingClap) clearTimeout(pendingClap); pendingClap = setTimeout(() => { pendingClap = null; clap(0, 0); }, 900); },
  };
  root.GolfAudio = {
    engine: E,
    play: (name, a, at) => { if (ok() && SFX_[name]) try { SFX_[name](a, at); } catch (e) { lastErr = String(e && e.message || e); } },   // a sound never breaks the game; state().err keeps the last error
    music: on => { wantMusic = !!on; if (!ok()) return; if (on) startMusic(); else stopMusic(); },
    duck: on => { if (ok()) E.trim('music', on ? 0.11 : 0.22); },
    sky: s => { const prev = sky; sky = s ? { mph: s.mph || 0, weather: s.weather, time: s.time } : null; if (!ok()) return;
      if (!sky) return stopAmb(); if (amb && prev && prev.weather === sky.weather && prev.time === sky.time) windTo(sky.mph); else startAmb(); },
    scene: k => { if (k === scene) return; scene = k || null; if (ok() && sky && (!amb || amb.kind !== kindOf(scene))) startAmb(); },
    wind: mph => { if (sky) sky.mph = mph || 0; if (ok()) windTo(mph || 0); },
    ear: (x, y, yaw) => { ear = { x, y, yaw: yaw || 0 }; const tn = Date.now(); if (ok() && tn - earT > 150) { earT = tn; placeTo(false); } },
    // swing-atmosphere: where the hole's sea (points along the shore) and waterfall are, for the sea bed and the falls; the gust at the camera
    place: p => { place = p || null; if (ok()) placeTo(true); },
    gust: g => { gustV = g || 0; const tn = Date.now(); if (ok() && tn - gustT > 120) { gustT = tn; gustTo(gustV); } },
    // the people round this hole's green (the sum of its crowd groups); 0 = no gallery
    gallery: n => { crowd = Math.max(0, +n || 0); },
    // the ball is near the green (the flag can be heard)
    flag: on => { flagOn = !!on; if (ok()) flagTo(); },
    // the shared settings (Volume, Sound, Music); vol is the old name for volume
    settings: () => { const s = E.settings(); return { ...s, vol: s.volume }; },
    set: patch => { const p = { ...patch }; if ('vol' in p) { p.volume = p.vol; delete p.vol; } E.set(p); },
    state: () => { const c = ctx(); return { ctx: c ? c.state : 'none', music: !!mus, amb: !!amb, ambKind: amb ? amb.kind : null, beds: !!(amb && (amb.bed || amb.wind)), flag: !!(amb && amb.flag),
      loaded: E.loaded().length, samples: E.files().length, gallery: crowd, err: lastErr }; },
  };
  // a separate music toggle (#bMus, when the page has one), so the music can be off while the sound stays on
  if (root.document) { const wire = () => { const b = root.document.getElementById('bMus'); if (!b || b._w) return; b._w = 1; const t = () => { b.textContent = E.settings().music === false ? 'Music off' : 'Music on'; }; t();
    b.onclick = () => { root.GolfAudio.set({ music: !E.settings().music }); root.GolfAudio.music(E.settings().music); t(); }; };
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', wire); else wire(); }
})(typeof window !== 'undefined' ? window : globalThis);
