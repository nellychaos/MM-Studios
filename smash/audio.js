// Scout Smash sound bank: what each tennis event sounds like, on the shared MM Studios audio engine (core/audio).
// Recorded CC0 clips give the body (art/sound/SOURCES.md). A code layer on top follows the speed, the contact and the
// distance, so no two hits sound the same, and it plays alone while the files load.
// Presentation only: it never touches the sim. Nothing plays before the first tap or key (the engine's rule).
(function (root) {
  const F = (p, n) => Array.from({ length: n }, (_, i) => `${p}_${i}.m4a`);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const SOFT = { slice: 1, drop: 1, block: 1, volley: 1, lob: 1 };
  // each venue has its own crowd: a blend of the shared beds (level 0..1: 0.03 in a point, 0.3 between points, higher after a
  // big point). SW19 is hushed and polite, Melbourne is lively, Paris is loud, New York is loudest, Stockholm is a small indoor hall.
  // The busy layer only comes in after big points (New York keeps a little of it all the time).
  const VENUES = {
    grass: [{ name: 'crowd_bed_vintage', gain: v => 0.06 + 0.9 * Math.min(1, v * 1.5) }, { name: 'crowd_bed_short', gain: v => 0.25 * Math.min(1, v * 2), lp: 2500, rate: 0.97 },
      { name: 'crowd_bed_hot', gain: v => 0.35 * Math.pow(Math.max(0, v - 0.45) / 0.55, 1.5) }],
    hard: [{ name: 'crowd_bed', gain: v => 0.06 + 0.8 * Math.min(1, v * 1.5) }, { name: 'crowd_bed_short', gain: v => 0.35 * Math.min(1, v * 2) },
      { name: 'crowd_bed_hot', gain: v => 0.7 * Math.pow(Math.max(0, v - 0.4) / 0.6, 1.4) }],
    clay: [{ name: 'crowd_bed', gain: v => 0.08 + 0.9 * Math.min(1, v * 1.4), rate: 1.03 }, { name: 'crowd_bed_vintage', gain: v => 0.3 * Math.min(1, v * 2), rate: 1.05 },
      { name: 'crowd_bed_hot', gain: v => 0.9 * Math.pow(Math.max(0, v - 0.35) / 0.65, 1.3) }],
    // New York: the loudest crowd, never fully quiet; Stockholm: indoors, a small hall, close and muffled
    nyc: [{ name: 'crowd_bed', gain: v => 0.12 + 0.9 * Math.min(1, v * 1.4), rate: 1.02 }, { name: 'crowd_bed_short', gain: v => 0.45 * Math.min(1, v * 2) },
      { name: 'crowd_bed_hot', gain: v => 0.15 + 0.85 * Math.pow(Math.max(0, v - 0.3) / 0.7, 1.2) }],
    carpet: [{ name: 'crowd_bed_short', gain: v => 0.06 + 0.8 * Math.min(1, v * 1.5), lp: 2200 }, { name: 'crowd_bed_vintage', gain: v => 0.3 * Math.min(1, v * 2), lp: 1800, rate: 0.96 },
      { name: 'crowd_bed_hot', gain: v => 0.45 * Math.pow(Math.max(0, v - 0.45) / 0.55, 1.5), lp: 3000 }]
  };

  // the umpire's clips: line calls, then every score the game can reach. who: the opponent ids plus 'scout'.
  function callNames(who) {
    const c = ['line_out', 'line_fault', 'um_let', 'um_deuce', 'um_tiebreak', 'um_quiet'];
    for (const w of who) for (const k of ['adv', 'game', 'set', 'match', 'name']) c.push(`um_${k}_${w}`);
    for (let a = 0; a <= 3; a++) for (let b = 0; b <= 3; b++) if ((a || b) && !(a === 3 && b === 3)) c.push(`um_sc_${a}_${b}`);
    for (let n = 1; n <= 13; n++) c.push(`um_tb_${n}_all`);
    for (let h = 1; h <= 14; h++) for (let l = 0; l < h; l++) if (h <= 6 || l === h - 1) c.push(`um_tb_${h}_${l}`);
    return c;
  }

  // opts: { opponents: ['dusty', ...] (the ids that have their own umpire calls), base, shared (folders, for a page elsewhere) }
  function create(opts) {
    opts = opts || {};
    const E = root.MMStudiosAudio.create({ base: opts.base || 'assets/audio/', shared: opts.shared || '../core/audio/shared/', legacy: { sound: 'sm_sound' } });
    // files load by priority: the menu music first (the title screen), then the crowd, then the ball. The calls and the venue's crowd beds are lazy:
    // a match asks for its own venue only (venue()), so a player downloads one umpire, not three.
    const sh = (n, k, o) => Object.assign({ files: k ? F(n, k) : [n + '.m4a'], shared: true, bus: 'crowd', pri: 1 }, o);
    const bank = {
      crowd_bed: sh('crowd_bed', 0, { lazy: true }), crowd_bed_hot: sh('crowd_bed_hot', 0, { lazy: true }),
      crowd_bed_short: sh('crowd_bed_short', 0, { lazy: true }), crowd_bed_vintage: sh('crowd_bed_vintage', 0, { lazy: true }),
      crowd_arrive: sh('crowd_arrive', 1, { lazy: true }),
      crowd_applause_small: sh('crowd_applause_small', 3), crowd_applause_big: sh('crowd_applause_big', 1), crowd_cheer: sh('crowd_cheer', 2),
      crowd_ooh: sh('crowd_ooh', 4), crowd_gasp: sh('crowd_gasp', 1), crowd_groan: sh('crowd_groan', 3), crowd_settle: sh('crowd_settle', 1),
      hit_flat: { files: F('hit_flat', 6), pri: 2 }, hit_serve: { files: F('hit_serve', 5), pri: 2 }, hit_soft: { files: F('hit_soft', 5), pri: 2 },
      hit_smash: { files: F('hit_smash', 1), pri: 2 }, hit_frame: { files: F('hit_frame', 2), pri: 2 },
      bounce_hard: { files: F('bounce_hard', 5), pri: 2 }, bounce_grass: { files: F('bounce_grass', 4), pri: 2 }, net: { files: F('net', 3), pri: 2 },
      music_menu: { files: ['music_menu.m4a'], shared: true, bus: 'music', pri: 0.5 } // the title screen needs it first
    };
    E.add(bank);
    for (const v of Object.keys(VENUES)) E.sprite('calls_' + v, { file: 'calls/' + v, bus: 'calls', pri: 0, lazy: true });
    const S = E.synth;
    let lastSqueak = 0, quietNext = false, venue = 'hard', stingAt = -1e9, menuT = 0;
    const A = { engine: E };

    // ---------- engine pass-through (the game's Sound button, the M key, Settings) ----------
    A.unlock = () => E.unlock();
    A.load = () => E.load();
    A.enabled = () => E.enabled();
    A.setEnabled = on => E.setEnabled(on);
    A.settings = () => E.settings();
    A.set = p => E.set(p);
    A.onChange = f => E.onChange(f);
    A.debug = () => E.debug();
    const ok = () => E.ok(), now = () => E.now();

    // the code-made crowd bed while the files load: brown-ish noise through a low-pass
    function codeBed() {
      const ac = E.ctx(); if (!ac) return null;
      const src = ac.createBufferSource(); src.buffer = S.noise(); src.loop = true;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; const pk = ac.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 300; pk.gain.value = 6;
      const g = ac.createGain(); g.gain.value = 0; src.connect(lp); lp.connect(pk); pk.connect(g); g.connect(S.bus('crowd')); src.start();
      return { set: v => g.gain.setTargetAtTime(0.03 + 0.12 * v, ac.currentTime, 0.4), stop: () => { g.gain.setTargetAtTime(0, ac.currentTime, 0.3); try { src.stop(ac.currentTime + 1.5); } catch (e) { /* stopped */ } } };
    }
    // the venue: its crowd beds and its umpire. "Take your seats": the crowd settles before the first serve.
    A.venue = (surface, arrive) => {
      venue = VENUES[surface] ? surface : 'hard';
      E.need('calls_' + venue, ...VENUES[venue].map(L => L.name), 'crowd_arrive');
      E.bed(VENUES[venue], codeBed);
      E.crowdLevel(0.3, 0.8);
      if (arrive && ok()) setTimeout(() => E.play('crowd_arrive', { bus: 'crowd', gain: 0.7 }), 150);
    };
    // the menus: no crowd
    A.quiet = () => E.crowdLevel(0, 0.6);

    // ---------- the ball ----------
    // racquet strike: a recorded hit picked by the shot (flat, serve, soft, smash, frame), pitched and filtered by the speed
    // and the contact, panned by where it was hit, quieter and duller at the far end. The code layer adds the "pock".
    // o = { far: the far end of the court, pan: -1..1 }
    A.strike = (v, sweet, frame, kind, o) => {
      if (!ok()) return; o = o || {};
      const at = now(), L = Math.min(1, 0.25 + v / 45), far = o.far ? 0.55 : 1, pan = o.pan || 0, soft = !!SOFT[kind], dest = S.bus('sfx');
      const lp = o.far ? 4200 : sweet || frame ? 0 : 3400, rate = 0.9 + 0.2 * clamp((v - 12) / 38, 0, 1) + rnd(-0.025, 0.025);
      let body = null;
      if (frame) body = E.play('hit_frame', { gain: 0.8 * L * far, rate: rnd(0.9, 1.05), pan, lp });
      else if (kind === 'smash' && E.has('hit_smash')) { body = E.play('hit_smash', { gain: 0.85 * L * far, rate: rnd(0.95, 1.05), pan, lp }); E.play('hit_flat', { gain: 0.5 * L * far, rate, pan, lp }); }
      else {
        const grp = /^serve/.test(kind) ? 'hit_serve' : soft ? 'hit_soft' : 'hit_flat';
        body = E.play(grp, { gain: (sweet ? 1 : 0.8) * L * far, rate: rate - (sweet ? 0 : 0.03), pan, lp });
        if (grp === 'hit_flat' && v > 38) E.play('hit_serve', { gain: clamp((v - 38) / 20, 0, 0.6) * far, rate: rate * 1.02, pan, lp }); // crack on the big ones
      }
      const c = body ? 0.35 : 1; // the code layer: full when the file is not loaded yet
      if (frame) { S.tone(at, 'triangle', 340, 220, 0.5 * L * far * c, 0.05, dest); S.burst(at, 'bandpass', 1100, 3, 0.6 * L * far * c, 0.06, dest); return; }
      S.tone(at, 'sine', (soft ? 430 : 520) + v * 6, (soft ? 300 : 360) + v * 3, (sweet ? 0.75 : 0.5) * L * far * c, soft ? 0.09 : 0.06, dest);
      S.burst(at, soft ? 'lowpass' : 'bandpass', soft ? 1800 : 2600, 1.2, (sweet ? 0.55 : 0.4) * L * far * c, soft ? 0.05 : 0.03, dest);
      if (kind === 'smash' || v > 40) S.burst(at, 'lowpass', 400, 0.7, 0.4 * L * far, 0.08, dest); // weight on the big ones
    };
    // bounce: each surface has its own sound. Clay is the hard bounce made dull, plus the grit of the code layer.
    A.bounce = (v, surface, o) => {
      if (!ok()) return; o = o || {};
      if (surface === 'nyc') surface = 'hard'; // New York plays and sounds like hard court
      const at = now(), L = Math.min(1, 0.15 + v / 28), far = o.far ? 0.55 : 1, pan = o.pan || 0, r = rnd(0.95, 1.05) * (0.92 + 0.1 * clamp(v / 30, 0, 1)), dest = S.bus('sfx');
      let body = null;
      if (surface === 'grass') body = E.play('bounce_grass', { gain: 0.9 * L * far, rate: r, pan, lp: o.far ? 2500 : 0 }) || E.play('bounce_hard', { gain: 0.7 * L * far, rate: r * 0.75, pan, lp: 900 });
      else if (surface === 'clay') body = E.play('bounce_hard', { gain: 0.75 * L * far, rate: r * 0.82, pan, lp: 1500 });
      else if (surface === 'carpet') body = E.play('bounce_hard', { gain: 0.7 * L * far, rate: r * 0.9, pan, lp: 1900 }); // indoor carpet: a dull, soft thud
      else body = E.play('bounce_hard', { gain: L * far, rate: r, pan, lp: o.far ? 3500 : 0 });
      const c = body ? 0.35 : 1;
      if (surface === 'grass') { S.burst(at, 'lowpass', 520, 0.8, 0.5 * L * far * c, 0.05, dest); S.tone(at, 'sine', 150, 90, 0.35 * L * far * c, 0.06, dest); }
      else if (surface === 'carpet') { S.burst(at, 'lowpass', 760, 0.9, 0.45 * L * far * c, 0.04, dest); S.tone(at, 'sine', 210, 130, 0.35 * L * far * c, 0.05, dest); }
      else if (surface === 'clay') { S.burst(at, 'lowpass', 900, 0.6, 0.55 * L * far * c, 0.08, dest); S.burst(at + 0.005, 'bandpass', 3200, 1, 0.16 * L * far, 0.06, dest); S.tone(at, 'sine', 170, 110, 0.25 * L * far * c, 0.05, dest); }
      else { S.burst(at, 'bandpass', 1400, 1.5, 0.5 * L * far * c, 0.03, dest); S.tone(at, 'sine', 270, 180, 0.4 * L * far * c, 0.04, dest); }
    };
    A.net = v => {
      if (!ok()) return; const at = now(), L = Math.min(1, 0.3 + v / 30);
      const body = E.play('net', { gain: L, rate: rnd(0.92, 1.06) }), c = body ? 0.3 : 1;
      S.tone(at, 'sine', 115, 70, 0.6 * L * c, 0.14);
      const f = S.burst(at, 'lowpass', 1500, 0.7, 0.4 * L * c, 0.28), ac = E.ctx(), lfo = ac.createOscillator(); lfo.frequency.value = 28; const lg = ac.createGain(); lg.gain.value = 600; lfo.connect(lg); lg.connect(f.frequency); lfo.start(at); lfo.stop(at + 0.3);
    };
    A.cord = () => { if (!ok()) return; const at = now(); E.play('net', { gain: 0.35, rate: 1.35, lp: 5000 }); S.burst(at, 'bandpass', 3000, 4, 0.5, 0.02); S.tone(at, 'sine', 900, 600, 0.15, 0.05); A.react('ooh', 0.3); }; // a quiet ooh: the point is still on
    A.fence = v => { if (!ok()) return; const at = now(), L = Math.min(1, 0.2 + v / 20); for (const f of [900, 1340, 2210, 3170]) S.tone(at, 'sine', f, f * 0.98, 0.12 * L, 0.35); S.burst(at, 'bandpass', 2500, 2, 0.35 * L, 0.09); };
    // the toss: a soft whoosh, and the crowd goes quiet for the serve
    A.toss = () => { if (!ok()) return; const at = now(); const f = S.burst(at, 'bandpass', 600, 1.5, 0.08, 0.22); f.frequency.exponentialRampToValueAtTime(1300, at + 0.22); E.crowdLevel(0.02, 0.25); };
    A.squeak = (surface, hard) => { // shoes: squeak on hard court, scrape on clay, a whisper on carpet, nothing on grass
      if (!ok()) return; const at = now(); if (at - lastSqueak < 0.18) return; lastSqueak = at;
      if (surface === 'nyc') surface = 'hard'; // New York sounds like hard court; carpet barely squeaks
      if (surface === 'carpet') { S.burst(at, 'bandpass', 2400, 1.2, 0.04 * hard, 0.06); return; }
      if (surface === 'hard') { const o = S.tone(at, 'sine', 2100 + Math.random() * 300, 2900, 0.06 * hard, 0.09), ac = E.ctx(), vib = ac.createOscillator(); vib.frequency.value = 45; const vg = ac.createGain(); vg.gain.value = 120; vib.connect(vg); vg.connect(o.frequency); vib.start(at); vib.stop(at + 0.1); }
      else if (surface === 'clay') S.burst(at, 'bandpass', 1800, 0.8, 0.12 * hard, 0.18);
    };
    A.thud = () => { if (!ok()) return; const at = now(); S.tone(at, 'sine', 90, 50, 0.5, 0.15); S.burst(at, 'lowpass', 600, 0.8, 0.3, 0.1); };

    // ---------- the crowd ----------
    // a reaction: applause, cheer, ooh, gasp, groan, settle. strength 0..1 sets the level (and the length of applause).
    A.react = (kind, strength) => {
      if (!ok()) return; const s = clamp(strength == null ? 0.6 : strength, 0, 1);
      const name = 'crowd_' + (kind === 'applause' ? (s > 0.6 && E.has('crowd_applause_big') ? 'applause_big' : 'applause_small') : kind);
      const r = E.play(name, { bus: 'crowd', gain: 0.35 + 0.65 * s, rate: rnd(0.96, 1.04) });
      if (r && kind === 'applause') { const g = r.g.gain, end = r.at + 1.4 + 2.6 * s; if (end < r.at + r.dur) { g.setValueAtTime(g.value, end); g.linearRampToValueAtTime(0.0001, end + 0.9); } } // short applause for a dull point
      if (!r) codeReact(kind, s);
    };
    function codeReact(kind, s) { // the old code-made crowd, while the files load
      const at = now(), ac = E.ctx(), crowd = S.bus('crowd');
      E.note('code:' + kind, 'crowd');
      if (kind === 'applause' || kind === 'cheer') { const n = Math.round(20 + 70 * s), dur = 1.2 + 1.2 * s; for (let i = 0; i < n; i++) S.burst(at + Math.pow(Math.random(), 1.6) * dur, 'bandpass', 1300 + Math.random() * 1500, 1.2, 0.08 + Math.random() * 0.12 * s, 0.012 + Math.random() * 0.01, crowd); return; }
      if (kind === 'settle') return;
      const o = ac.createOscillator(), down = kind === 'groan'; o.type = 'sawtooth'; o.frequency.setValueAtTime(down ? 190 : 210, at); o.frequency.linearRampToValueAtTime(down ? 120 : 160, at + 0.7);
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(800, at); f.frequency.linearRampToValueAtTime(450, at + 0.7);
      const g = ac.createGain(); S.env(g, at, 0.12 * s, 0.12, 0.6); o.connect(f); f.connect(g); g.connect(crowd); o.start(at); o.stop(at + 0.8);
    }
    A.ooh = amt => A.react('ooh', amt == null ? 0.7 : amt);
    // the bed level (0..1): quiet for the serve, building through a long rally, a murmur between points
    A.crowd = level => E.crowdLevel(level);

    // the end of a point: the line call, then the crowd. p = { winner: 'H' | 'O', how, shots, big, near, over }
    // big: it was a break, set or match point. near: an out ball close to the line. over: the match ended (matchEnd does the crowd).
    // Tennis is quiet: nothing during the point, then polite applause. The crowd is on Scout's side: more for Scout's winners,
    // a sigh for Scout's errors at big moments. A cheer only for a long winner at a big point.
    A.pointEnd = p => {
      if (!ok()) return;
      if (p.how === 'out') A.call('out');
      const scout = p.winner === 'H', good = p.how === 'winner' || p.how === 'ace' || p.how === 'service winner';
      const s = clamp(0.15 + p.shots / 24 + (good ? 0.2 : 0) + (p.big ? 0.25 : 0), 0, 1);
      if (p.near) A.react(scout ? 'gasp' : 'ooh', 0.55);
      if (p.over) return;
      if (scout) { A.react('applause', good ? s : 0.4 * s); if (good && p.big && p.shots >= 9) { A.react('cheer', 0.6 * s); quietNext = true; } }
      else if (good) A.react('applause', 0.45 * s);
      else if (p.how === 'double fault' || p.big || p.shots >= 10) A.react('groan', 0.4 + 0.4 * s);
      else A.react('applause', 0.2);
      E.crowdLevel(0.3 + 0.4 * s, 0.6); clearTimeout(A._calm); A._calm = setTimeout(() => E.crowdLevel(0.3, 1.5), 2500); // a buzz after a big point, then the murmur
    };
    // the rally: the crowd stays hushed, with a little tension in a long one
    A.rally = n => E.crowdLevel(0.03 + 0.05 * Math.min(1, n / 12), 0.8);
    // the match ends: the crowd is the sting. A roar and an ovation for a win, a sigh and kind applause for a loss.
    A.matchEnd = won => {
      if (!ok()) return; stingAt = now();
      if (won) { A.react('cheer', 1); A.react('applause', 1); E.crowdLevel(0.85, 0.3); }
      else { A.react('groan', 0.7); setTimeout(() => A.react('applause', 0.6), 1100); E.crowdLevel(0.4, 0.5); }
      clearTimeout(A._calm); A._calm = setTimeout(() => E.crowdLevel(0.3, 2), 4000);
    };

    // ---------- calls ----------
    // the line judge ("Out", "Fault") and the chair umpire ("Let")
    const say = (c, o) => E.say([].concat(c).map(x => `calls_${venue}/${x}`), o);
    A.call = word => {
      const said = word === 'out' ? say('line_out', { interrupt: true, gap: 0 }) : word === 'fault' ? say('line_fault', { interrupt: true, gap: 0 }) : word === 'let' ? say('um_let', { delay: 0.3 }) : false;
      if (!said && ok() && E.settings().calls && (word === 'out' || word === 'fault')) codeCall(word); // the voice is still loading: the old code-made call
    };
    function codeCall(word) {
      const at = now(), ac = E.ctx(), o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(word === 'fault' ? 190 : 170, at); o.frequency.linearRampToValueAtTime(word === 'fault' ? 150 : 130, at + 0.22);
      const f1 = ac.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 6; f1.frequency.setValueAtTime(word === 'fault' ? 700 : 450, at); f1.frequency.linearRampToValueAtTime(word === 'fault' ? 900 : 800, at + 0.2);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.35, at + 0.02); g.gain.setValueAtTime(0.35, at + 0.16); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.24);
      o.connect(f1); f1.connect(g); g.connect(S.bus('calls')); o.start(at); o.stop(at + 0.3); E.note('code:' + word, 'calls');
    }
    // the umpire's score after a point. M: the match after the point, res: 'point' | 'game' | 'set' | 'match'.
    // In a game the server's score comes first ("Thirty fifteen"). In a tiebreak the leader's score, then the leader ("Three two, Scout").
    A.scoreCall = (M, res, oppId) => {
      const nm = i => i === 0 ? 'scout' : oppId, p = M.points, last = M.log[M.log.length - 1], Sc = root.SmashScore;
      let c;
      if (res === 'match') c = `um_match_${nm(M.winner)}`;
      else if (res === 'set') c = `um_set_${nm(last)}`;
      else if (res === 'game') c = M.tiebreak ? [`um_game_${nm(last)}`, 'um_tiebreak'] : `um_game_${nm(last)}`;
      else if (M.tiebreak) { const h = Math.max(p[0], p[1]), l = Math.min(p[0], p[1]); c = h === l ? `um_tb_${h}_all` : [`um_tb_${h}_${l}`, `um_name_${nm(p[0] > p[1] ? 0 : 1)}`]; }
      else if (p[0] >= 3 && p[1] >= 3) c = p[0] === p[1] ? 'um_deuce' : `um_adv_${nm(p[0] > p[1] ? 0 : 1)}`;
      else { const s = Sc ? Sc.serverOf(M) : M.server; c = `um_sc_${p[s]}_${p[1 - s]}`; }
      return say(c, { delay: res === 'match' ? 0.6 : 1.1 });
    };
    // the next point starts: after a big roar the umpire asks for quiet
    A.newPoint = () => { E.crowdLevel(0.3, 0.6); if (quietNext) { quietNext = false; say('um_quiet', { delay: 0.6 }); } };

    // ---------- music ----------
    // the menu loop: on the menu screens only, never in a match. After the match the crowd plays out first.
    A.menu = on => {
      clearTimeout(menuT);
      if (!on) { E.music(null, 0.6); return; }
      const wait = Math.max(0, 5 - (now() - stingAt)); if (wait > 0 && E.ctx()) { menuT = setTimeout(() => E.music('music_menu', 2.5), wait * 1000); return; }
      E.music('music_menu', 1.5);
    };

    E.unlockOn(root);
    root.SmashAudio.current = A; // for the console and the browser tests
    return A;
  }
  root.SmashAudio = { create, callNames, VENUES: Object.keys(VENUES) };
})(this);
