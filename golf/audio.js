// Scout Golf sound: warm generative music, golf SFX and weather ambience. Presentation only: nothing here touches the sim.
// Keeps the studio audio rules (core/audio): no sound before the first tap, the iPhone silent switch is obeyed (ambient
// session, WebAudio only), and the shared 'mms.audio' settings key (vol, sound, music) is read and written.
// Samples: golf/assets/audio, from the Sixes prototype bank (Kenney CC0 impacts), converted to m4a so iPhone Safari plays them.
// Music: there is no studio music file in the repo, so the score is synthesised. v1 had no golf audio at all.
(function (root) {
  const KEY = 'mms.audio', BASE = 'assets/audio/';
  const FILES = { strike: ['impactWood_light_000', 'impactWood_light_001'], putt: ['impactGeneric_light_000'], rattle: ['impactGeneric_light_001'],
    grass: ['impactSoft_medium_000', 'impactSoft_medium_001'], sand: ['footstep_grass_001', 'footstep_grass_003'], cup: ['confirmation_001'] };
  const set = (() => { try { const j = JSON.parse(localStorage.getItem(KEY) || 'null') || {}; return { vol: j.vol == null ? .8 : +j.vol, sound: j.sound !== false, music: j.music !== false, calls: j.calls !== false }; } catch (e) { return { vol: .8, sound: true, music: true, calls: true }; } })();
  let scene = null, ac = null, out, comp, rev, bus = {}, buf = {}, noiseB = null, mus = null, amb = null, wantMusic = false, sky = null, playing = false;
  const now = () => ac.currentTime, rnd = Math.random;
  function impulse(sec, decay) { const n = ac.sampleRate * sec, b = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (rnd() * 2 - 1) * Math.pow(1 - i / n, decay); } return b; }
  function build() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}
    ac = new (root.AudioContext || root.webkitAudioContext)();
    comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3; comp.attack.value = .01; comp.release.value = .25;
    out = ac.createGain(); out.gain.value = set.vol; comp.connect(out); out.connect(ac.destination);
    rev = ac.createConvolver(); rev.buffer = impulse(2.8, 2.6); const rg = ac.createGain(); rg.gain.value = .32; rev.connect(rg); rg.connect(comp);
    for (const [k, g] of [['music', set.music ? .3 : 0], ['sfx', set.sound ? 1 : 0], ['amb', set.sound ? .55 : 0]]) { bus[k] = ac.createGain(); bus[k].gain.value = g; bus[k].connect(comp); }
    const n = ac.sampleRate * 2; noiseB = ac.createBuffer(1, n, ac.sampleRate); const d = noiseB.getChannelData(0); let b = 0; for (let i = 0; i < n; i++) { b = (b + .02 * (rnd() * 2 - 1)) / 1.02; d[i] = b * 3.5; } // brown noise
    for (const [k, list] of Object.entries(FILES)) buf[k] = list.map(f => { const o = { b: null }; fetch(BASE + f + '.m4a').then(r => r.arrayBuffer()).then(a => ac.decodeAudioData(a)).then(x => o.b = x).catch(() => {}); return o; });
  }
  function unlock() { if (!ac) build(); if (ac.state !== 'running') ac.resume(); if (!playing) { playing = true; if (wantMusic) startMusic(); if (sky) startAmb(); } }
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

  // ---------- ambience tied to the sky: wind (noise, louder with mph), birds (not in rain or at dusk), rain hiss ----------
  function noise(type, f, q, gain, dest) { const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseB; s.loop = true;
    fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = gain; s.connect(fl); fl.connect(g); g.connect(dest); s.start(); return { s, fl, g }; }
  function startAmb() { stopAmb(); if (!ok() || !sky) return; amb = { g: ac.createGain(), parts: [] }; amb.g.gain.value = 0; amb.g.gain.setTargetAtTime(1, now(), 1); amb.g.connect(bus.amb);
    const w = noise('lowpass', 300 + sky.mph * 25, .7, .05 + sky.mph * .012, amb.g); amb.parts.push(w);
    const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = .13; lg.gain.value = .03 + sky.mph * .006; lfo.connect(lg); lg.connect(w.g.gain); lfo.start(); amb.parts.push({ s: lfo });
    if (sky.weather === 'rain') amb.parts.push(noise('bandpass', 3500, .6, .5, amb.g));
    if (sky.weather !== 'rain' && sky.time !== 'dusk' && scene !== 'desert') { const chirp = () => { if (!amb) return; const t = now(), f = 2600 + rnd() * 2200, n = 2 + (rnd() * 4 | 0);
      for (let k = 0; k < n; k++) { const o = ac.createOscillator(), g = ac.createGain(), s = t + k * (.09 + rnd() * .05); o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f * (1.2 + rnd() * .4), s + .06);
        g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.012, s + .01); g.gain.exponentialRampToValueAtTime(.0001, s + .08); o.connect(g); g.connect(amb.g); g.connect(rev); o.start(s); o.stop(s + .1); }
      amb.bird = setTimeout(chirp, 1500 + rnd() * 5000); }; amb.bird = setTimeout(chirp, 1200); } sceneAmb(scene); }
  // course-scene layer (v3o): 'desert' = dry wind + cicada shimmer; 'clifftop' = surf swells + distant gulls
  function sceneAmb(kind) { if (!amb || !kind) return;
    if (kind === 'clifftop' || kind === 'links') { const w = noise('lowpass', 520, .5, 0, amb.g); amb.parts.push(w); const sw = () => { if (!amb) return; const t = now(), d = 5 + rnd() * 4; w.g.gain.cancelScheduledValues(t); w.g.gain.setTargetAtTime(.22, t, d * .3); w.g.gain.setTargetAtTime(.05, t + d * .55, d * .25); amb.surf = setTimeout(sw, d * 1000); }; sw();
      const gull = () => { if (!amb) return; const t = now(); for (let k = 0; k < 2 + (rnd() * 3 | 0); k++) { const o = ac.createOscillator(), g = ac.createGain(), s0 = t + k * .32, f = 1100 + rnd() * 300; o.type = 'triangle'; o.frequency.setValueAtTime(f, s0); o.frequency.exponentialRampToValueAtTime(f * .62, s0 + .25);
          g.gain.setValueAtTime(0, s0); g.gain.linearRampToValueAtTime(.008, s0 + .03); g.gain.exponentialRampToValueAtTime(.0001, s0 + .28); o.connect(g); g.connect(amb.g); g.connect(rev); o.start(s0); o.stop(s0 + .3); } amb.gull = setTimeout(gull, 6000 + rnd() * 9000); }; amb.gull = setTimeout(gull, 3000); }
    if (kind === 'heath') { const w = noise('bandpass', 1400, .35, 0, amb.g); amb.parts.push(w); const sw = () => { if (!amb) return; const t = now(), d = 6 + rnd() * 6; w.g.gain.setTargetAtTime(.06, t, d * .35); w.g.gain.setTargetAtTime(.012, t + d * .55, d * .3); amb.surf = setTimeout(sw, d * 1000); }; sw();
      const coo = () => { if (!amb) return; const t = now(); [0, .55, .8, 1.45].forEach((o, k) => { const os = ac.createOscillator(), g = ac.createGain(), s0 = t + o, f = k === 1 ? 470 : 420; os.frequency.setValueAtTime(f, s0); os.frequency.linearRampToValueAtTime(f * .86, s0 + .3);
          g.gain.setValueAtTime(0, s0); g.gain.linearRampToValueAtTime(.006, s0 + .08); g.gain.exponentialRampToValueAtTime(.0001, s0 + .38); os.connect(g); g.connect(amb.g); g.connect(rev); os.start(s0); os.stop(s0 + .4); });
        amb.gull = setTimeout(coo, 9000 + rnd() * 12000); }; amb.gull = setTimeout(coo, 4000);
      const peck = () => { if (!amb) return; const t = now(), n = 8 + (rnd() * 8 | 0); for (let k = 0; k < n; k++) { const o = ac.createOscillator(), g = ac.createGain(), s0 = t + k * .045; o.frequency.value = 900 + rnd() * 60; g.gain.setValueAtTime(.004 * (1 - k / n * .5), s0); g.gain.exponentialRampToValueAtTime(.0001, s0 + .03); o.connect(g); g.connect(amb.g); g.connect(rev); o.start(s0); o.stop(s0 + .04); }
        amb.peck = setTimeout(peck, 14000 + rnd() * 20000); }; amb.peck = setTimeout(peck, 7000); }
    if (kind === 'desert') { const c = noise('bandpass', 5200, 8, .012, amb.g); amb.parts.push(c); const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 7; lg.gain.value = .01; l.connect(lg); lg.connect(c.g.gain); l.start(); amb.parts.push({ s: l });
      amb.parts.push(noise('bandpass', 900, .4, .03, amb.g)); } }
  function stopAmb() { if (!amb) return; const a = amb; amb = null; clearTimeout(a.bird); clearTimeout(a.surf); clearTimeout(a.gull); clearTimeout(a.peck); a.g.gain.setTargetAtTime(0, now(), .5); setTimeout(() => { a.parts.forEach(p => { try { p.s.stop(); } catch (e) {} }); a.g.disconnect(); }, 2500); }

  // ---------- SFX ----------
  function sample(k, gain, rate) { const L = buf[k]; if (!L) return; const o = L[(rnd() * L.length) | 0]; if (!o || !o.b) return;
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = o.b; s.playbackRate.value = rate || (.95 + rnd() * .1); g.gain.value = gain; s.connect(g); g.connect(bus.sfx); s.start(); }
  function burst(type, f0, f1, dur, gain, q) { const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(), t = now(); s.buffer = noiseB; fl.type = type; fl.Q.value = q || 1;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * .35); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(bus.sfx); s.start(t); s.stop(t + dur + .05); }
  // v4: synthesised layers on top of the samples. A tuned "ping" per club family (driver hollow and low, irons a crisp
  // click, wedges soft, putter a woody tock), a surface layer for the lie (sand thump + hiss, rough swish), a cup rattle,
  // and short UI ticks. All quiet and short so the calm score stays in front.
  function tone(f0, f1, dur, gain, type, delay) { const o = ac.createOscillator(), g = ac.createGain(), t = now() + (delay || 0); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); g.connect(bus.sfx); o.start(t); o.stop(t + dur + .02); }
  const FAMS = { D: 'driver', '3W': 'wood', '5W': 'wood', H: 'wood', '4H': 'wood', PW: 'wedge', GW: 'wedge', SW: 'wedge', LW: 'wedge', P: 'putter' };
  const famOf = c => FAMS[c] || (/W$/.test(c || '') ? 'wood' : 'iron');
  function hit(o) { const p = o.p == null ? .7 : o.p, fam = famOf(o.club), lie = o.lie || 'fairway', q = o.q == null ? 1 : o.q, v = .55 + p * .45;
    if (fam === 'driver') { sample('strike', .75 * v, .7 + p * .15); tone(1250, 620, .16, .11 * v * q, 'triangle'); tone(420, 260, .2, .07 * v); }
    else if (fam === 'wood') { sample('strike', .75 * v, .8 + p * .15); tone(1500, 800, .11, .09 * v * q, 'triangle'); }
    else if (fam === 'wedge') { sample('strike', .6 * v, 1.05); tone(2600, 1500, .04, .07 * v * q); burst('highpass', 3000, 5000, .07, .12 * v, .8); }
    else { sample('strike', .85 * v, .9 + p * .2); tone(2200, 1100, .05, .11 * v * q); }
    if (q < .6) tone(180, 90, .12, .08, 'square');   // a dull sting under a mishit
    if (lie === 'bunker' || lie === 'pot' || lie === 'waste') { burst('lowpass', 900, 200, .3, .45 * v, .6); burst('highpass', 2500, 6000, .45, .16 * v, .5); }
    else if (lie === 'rough' || lie === 'semi' || lie === 'fescue' || lie === 'heather') burst('bandpass', 1800, 700, .18, .22 * v, 1); }
  function landOn(s) { const sand = s === 'sand' || s === 'bunker' || s === 'pot' || s === 'waste';
    if (sand) { sample('sand', .8, .8); burst('lowpass', 700, 180, .22, .3, .7); }
    else if (s === 'water') { burst('lowpass', 2500, 300, .9, .6, .7); burst('bandpass', 1300, 500, .45, .3, 2); }
    else if (s === 'green' || s === 'fringe') { sample('grass', .4, 1.1); tone(320, 220, .06, .04); }
    else if (s === 'path') { sample('strike', .35, 1.5); tone(1700, 1300, .03, .05); }
    else if (s === 'tree') sample('strike', .5, .6);
    else sample('grass', s === 'rough' ? .55 : .7, s === 'rough' ? .8 : 1); }
  const SFX = {
    hit,
    ui: k => k === 'back' ? tone(660, 520, .06, .035) : k === 'ok' ? (tone(784, 784, .09, .03), tone(1175, 1175, .12, .025, 'sine', .07)) : tone(1046, 980, .035, .03),
    lip: () => { sample('rattle', .7, 1.3); setTimeout(() => ok() && sample('rattle', .45, 1.6), 70); tone(1900, 1600, .05, .03); },
    chime: lvl => { const ns = lvl >= 2 ? [0, 4, 7, 12] : lvl >= 1 ? [0, 4, 7] : [0, 7]; ns.forEach((n, i) => tone(523 * Math.pow(2, n / 12), 523 * Math.pow(2, n / 12), .9, .035, 'sine', i * .11)); },
    whoosh: p => burst('bandpass', 400, 2400, .32, .5 * (p == null ? 1 : .4 + p * .6), 1.4),
    strike: p => { sample('strike', .9, .85 + (p || .7) * .25); const o = ac.createOscillator(), g = ac.createGain(), t = now(); o.frequency.setValueAtTime(1800, t); o.frequency.exponentialRampToValueAtTime(900, t + .05); g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.0001, t + .07); o.connect(g); g.connect(bus.sfx); o.start(t); o.stop(t + .1); },
    putt: () => sample('putt', .7, 1.1),
    land: landOn,
    tree: () => sample('strike', .5, .6),
    splash: () => { burst('lowpass', 2500, 300, .9, .7, .7); burst('bandpass', 1200, 500, .5, .35, 2); },
    cup: () => { tone(2400, 2100, .05, .03, 'sine', .02); tone(2400, 2150, .04, .02, 'sine', .21); sample('rattle', .8, 1.2); setTimeout(() => ok() && sample('rattle', .5, 1.4), 90); setTimeout(() => ok() && sample('cup', .6), 380); },
  };
  root.GolfAudio = {
    play: (name, a) => { if (ok() && set.sound && SFX[name]) try { SFX[name](a); } catch (e) {} },
    music: on => { wantMusic = !!on; if (!ok()) return; if (on && set.music) startMusic(); else stopMusic(); },
    duck: on => { if (ok()) bus.music.gain.setTargetAtTime(set.music ? (on ? .14 : .3) : 0, now(), .8); },
    sky: s => { sky = s ? { mph: s.mph || 0, weather: s.weather, time: s.time } : null; if (ok()) { if (sky) startAmb(); else stopAmb(); } },
    scene: k => { if (k === scene) return; scene = k || null; if (ok() && sky) startAmb(); },
    settings: () => ({ ...set }),
    set: patch => { Object.assign(set, patch); try { localStorage.setItem(KEY, JSON.stringify(set)); } catch (e) {}
      if (!ac) return; out.gain.setTargetAtTime(set.vol, now(), .1); bus.sfx.gain.value = set.sound ? 1 : 0; bus.amb.gain.value = set.sound ? .55 : 0;
      bus.music.gain.setTargetAtTime(set.music ? .3 : 0, now(), .3); if (set.music && wantMusic) startMusic(); },
    state: () => ({ ctx: ac ? ac.state : 'none', music: !!mus, amb: !!amb, loaded: Object.values(buf).flat().filter(o => o.b).length }),
  };
  // v3o: a separate music toggle (#bMus, if the page has one) so the score can be muted while the sound effects stay on
  if (typeof document !== 'undefined') { const wire = () => { const b = document.getElementById('bMus'); if (!b || b._w) return; b._w = 1; const t = () => { b.textContent = set.music === false ? 'Music off' : 'Music on'; }; t();
    b.onclick = () => { root.GolfAudio.set({ music: set.music === false }); t(); }; };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire(); }
})(typeof window !== 'undefined' ? window : globalThis);
