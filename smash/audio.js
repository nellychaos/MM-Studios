// Scout Smash greybox audio: everything is synthesised with WebAudio (no sample files).
// Presentation only: it never touches the sim. Unlocks on the first user gesture (browser rule).
(function (root) {
  function create() {
    let ac = null, master = null, noise = null, crowdGain = null, enabled = true, vol = 0.8, crowdLevel = 0.02, lastSqueak = 0;
    const A = {};
    A.unlock = () => {
      if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
      const Ctx = root.AudioContext || root.webkitAudioContext; if (!Ctx) return;
      ac = new Ctx(); master = ac.createGain(); master.gain.value = enabled ? vol : 0; master.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // crowd bed: looping brown-ish noise through a low-pass, level follows the rally
      const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; const bp = ac.createBiquadFilter(); bp.type = 'peaking'; bp.frequency.value = 300; bp.gain.value = 6;
      crowdGain = ac.createGain(); crowdGain.gain.value = 0; src.connect(lp); lp.connect(bp); bp.connect(crowdGain); crowdGain.connect(master); src.start();
    };
    A.setEnabled = on => { enabled = on; if (master) master.gain.setTargetAtTime(on ? vol : 0, ac.currentTime, 0.05); };
    A.enabled = () => enabled;
    const t0 = () => ac.currentTime;
    function env(g, at, peak, attack, decay) { g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay); }
    function burst(at, type, freq, q, peak, decay, dest) { // filtered noise burst
      const s = ac.createBufferSource(); s.buffer = noise; const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ac.createGain(); env(g, at, peak, 0.002, decay); s.connect(f); f.connect(g); g.connect(dest || master); s.start(at, Math.random() * 1.5); s.stop(at + decay + 0.05); return f;
    }
    function tone(at, type, f0, f1, peak, decay, dest) { // pitched blip with a pitch drop
      const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + decay);
      const g = ac.createGain(); env(g, at, peak, 0.002, decay); o.connect(g); g.connect(dest || master); o.start(at); o.stop(at + decay + 0.05); return o;
    }
    const ok = () => ac && enabled;

    // racquet strike: a sweet "pock" (pitch rises with pace), a dull clack off the frame, a softer brush on slice and touch
    A.strike = (v, sweet, frame, kind) => {
      if (!ok()) return; const at = t0(), L = Math.min(1, 0.25 + v / 45);
      if (frame) { tone(at, 'triangle', 340, 220, 0.5 * L, 0.05); burst(at, 'bandpass', 1100, 3, 0.6 * L, 0.06); return; }
      const soft = kind === 'slice' || kind === 'drop' || kind === 'block' || kind === 'volley' || kind === 'lob';
      tone(at, 'sine', (soft ? 430 : 520) + v * 6, (soft ? 300 : 360) + v * 3, (sweet ? 0.75 : 0.5) * L, soft ? 0.09 : 0.06);
      burst(at, soft ? 'lowpass' : 'bandpass', soft ? 1800 : 2600, 1.2, (sweet ? 0.55 : 0.4) * L, soft ? 0.05 : 0.03);
      if (kind === 'smash' || v > 40) burst(at, 'lowpass', 400, 0.7, 0.4 * L, 0.08); // weight on the big ones
    };
    // bounce: each surface has its own sound
    A.bounce = (v, surface) => {
      if (!ok()) return; const at = t0(), L = Math.min(1, 0.15 + v / 28);
      if (surface === 'carpet') { burst(at, 'lowpass', 760, 0.9, 0.45 * L, 0.04); tone(at, 'sine', 210, 130, 0.35 * L, 0.05); return; } // indoor carpet: a dull, soft thud
      if (surface === 'grass') { burst(at, 'lowpass', 520, 0.8, 0.5 * L, 0.05); tone(at, 'sine', 150, 90, 0.35 * L, 0.06); }
      else if (surface === 'clay') { burst(at, 'lowpass', 900, 0.6, 0.55 * L, 0.08); burst(at + 0.005, 'bandpass', 3200, 1, 0.12 * L, 0.05); tone(at, 'sine', 170, 110, 0.25 * L, 0.05); }
      else { burst(at, 'bandpass', 1400, 1.5, 0.5 * L, 0.03); tone(at, 'sine', 270, 180, 0.4 * L, 0.04); }
    };
    A.net = v => { if (!ok()) return; const at = t0(), L = Math.min(1, 0.3 + v / 30); tone(at, 'sine', 115, 70, 0.6 * L, 0.14);
      const f = burst(at, 'lowpass', 1500, 0.7, 0.4 * L, 0.28); const lfo = ac.createOscillator(); lfo.frequency.value = 28; const lg = ac.createGain(); lg.gain.value = 600; lfo.connect(lg); lg.connect(f.frequency); lfo.start(at); lfo.stop(at + 0.3); };
    A.cord = () => { if (!ok()) return; const at = t0(); burst(at, 'bandpass', 3000, 4, 0.5, 0.02); tone(at, 'sine', 900, 600, 0.15, 0.05); A.ooh(0.6); };
    A.fence = v => { if (!ok()) return; const at = t0(), L = Math.min(1, 0.2 + v / 20); for (const f of [900, 1340, 2210, 3170]) tone(at, 'sine', f, f * 0.98, 0.12 * L, 0.35); burst(at, 'bandpass', 2500, 2, 0.35 * L, 0.09); };
    A.toss = () => { if (!ok()) return; const at = t0(); const f = burst(at, 'bandpass', 600, 1.5, 0.08, 0.22); f.frequency.exponentialRampToValueAtTime(1300, at + 0.22); };
    A.squeak = (surface, hard) => { // shoes: squeak on hard court, scrape on clay, nothing on grass
      if (!ok()) return; const at = t0(); if (at - lastSqueak < 0.18) return; lastSqueak = at;
      if (surface === 'nyc') surface = 'hard'; // New York plays and sounds like hard court; carpet barely squeaks
      if (surface === 'carpet') { burst(at, 'bandpass', 2400, 1.2, 0.04 * hard, 0.06); return; }
      if (surface === 'hard') { const o = tone(at, 'sine', 2100 + Math.random() * 300, 2900, 0.06 * hard, 0.09); const vib = ac.createOscillator(); vib.frequency.value = 45; const vg = ac.createGain(); vg.gain.value = 120; vib.connect(vg); vg.connect(o.frequency); vib.start(at); vib.stop(at + 0.1); }
      else if (surface === 'clay') burst(at, 'bandpass', 1800, 0.8, 0.12 * hard, 0.18);
    };
    A.thud = () => { if (!ok()) return; const at = t0(); tone(at, 'sine', 90, 50, 0.5, 0.15); burst(at, 'lowpass', 600, 0.8, 0.3, 0.1); };
    // line judge: a short voice-like call ("out" / "fault")
    A.call = word => {
      if (!ok()) return; const at = t0(), o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(word === 'fault' ? 190 : 170, at); o.frequency.linearRampToValueAtTime(word === 'fault' ? 150 : 130, at + 0.22);
      const f1 = ac.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 6; f1.frequency.setValueAtTime(word === 'fault' ? 700 : 450, at); f1.frequency.linearRampToValueAtTime(word === 'fault' ? 900 : 800, at + 0.2);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.35, at + 0.02); g.gain.setValueAtTime(0.35, at + 0.16); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.24);
      o.connect(f1); f1.connect(g); g.connect(master); o.start(at); o.stop(at + 0.3); burst(at + 0.24, 'highpass', 3000, 1, 0.12, 0.03);
    };
    A.ooh = (amt) => { if (!ok()) return; const at = t0(), o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(210, at); o.frequency.linearRampToValueAtTime(160, at + 0.7);
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(800, at); f.frequency.linearRampToValueAtTime(450, at + 0.7);
      const g = ac.createGain(); env(g, at, 0.12 * (amt || 1), 0.12, 0.6); o.connect(f); f.connect(g); g.connect(master); o.start(at); o.stop(at + 0.8); };
    // applause: many short claps, more of them for a better point
    A.applause = (strength) => {
      if (!ok()) return; const at = t0(), n = Math.round(20 + 70 * strength), dur = 1.2 + 1.2 * strength;
      for (let i = 0; i < n; i++) { const t = at + Math.pow(Math.random(), 1.6) * dur; burst(t, 'bandpass', 1300 + Math.random() * 1500, 1.2, 0.08 + Math.random() * 0.12 * strength, 0.012 + Math.random() * 0.01); }
    };
    // crowd bed level (0..1): quiet between points, building through a long rally
    A.crowd = level => { if (!ac) return; crowdLevel = level; crowdGain.gain.setTargetAtTime(enabled ? 0.03 + 0.12 * level : 0, ac.currentTime, 0.4); };
    return A;
  }
  root.SmashAudio = { create };
})(this);
