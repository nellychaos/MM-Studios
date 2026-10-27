/* MM Studios granular crowd (prototype for VOICE-V2 section 3; not wired into a game yet).
   The crowd is built live from short recorded grains in one sprite (art/sound/tools/cut_grains.py):
   room tone (the only loop), murmur grains, applause grains from big crowds, a few single claps, and reactions.
   Nelson, 2026-10-27: "subtle and realistic (not samples of 2-3 people)". So every grain is far away: a lowpass, a wide
   pan, and a send into a large stadium room. Applause is real big-crowd applause, layered and shaped live; single claps are
   only the first and last few clappers. Every grain gets a random level, rate, pan and start; no grain plays again within 4 s.

   const C = MMStudiosCrowd.create(A, { key: 'crowd' });   // A = an MMStudiosAudio instance with A.sprite('crowd', ...)
   C.start('tennis' | 'cricket'); C.mode('between' | 'point' | 'nets'); C.tension(0..1);
   C.applause(size 0..1); C.react(kind, size 0..1); C.stop(); */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const db = d => Math.pow(10, d / 20);

  // per profile: murmur grains a second (each grain is about 5 s, so 2-4 overlap) and level in each mode, the room tone, the applause kinds, the room size and the
  // soft claps between balls (cricket only)
  const PROFILES = {
    tennis: { room: 'room_tennis', roomGain: 0.7, mur: { between: [0.55, 0.3], point: [0, 0], nets: [0, 0] }, apl: ['apl'], rx: 'rx_tennis', lp: 3800, wet: 0.45, sparse: 0 },
    cricket: { room: 'room_cricket', roomGain: 0.6, mur: { between: [0.7, 0.32], point: [0.5, 0.26], nets: [0, 0] }, apl: ['apl', 'aplc'], rx: 'rx_cricket', lp: 3400, wet: 0.5, sparse: 0.05 }
  };
  const NO_REPEAT = 4;

  function create(A, opts) {
    opts = opts || {};
    const key = opts.key || 'crowd', C = {};
    let prof = null, mode = 'between', tension = 0, timer = 0, room = null, murT = 0, sparseT = 0, hall = null;
    const lastAt = {}, events = [];

    // the stadium: a long, dark, wide tail that every grain feeds, so the crowd sits far from the court
    function makeHall() {
      const ac = A.ctx(), inp = A.input('crowd'); if (!ac || !inp) return null;
      const len = Math.round(ac.sampleRate * 2.6), ir = ac.createBuffer(2, len, ac.sampleRate);
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3) * (i < ac.sampleRate * 0.03 ? 0.2 : 1); }
      const send = ac.createGain(), conv = ac.createConvolver(), dark = ac.createBiquadFilter(), ret = ac.createGain();
      conv.buffer = ir; dark.type = 'lowpass'; dark.frequency.value = 2600; ret.gain.value = 0.9;
      send.connect(conv); conv.connect(dark); dark.connect(ret); ret.connect(inp);
      return { send, wet: g => { send.gain.value = g; } };
    }

    function kinds(kind) { return A.loaded().filter(n => n.startsWith(key + '/' + kind + '_')); }
    function pickGrain(kind, at) {
      const all = [].concat(kind).flatMap(kinds); if (!all.length) return null;
      const fresh = all.filter(n => !(lastAt[n] > at - NO_REPEAT));
      const pool = fresh.length ? fresh : all, n = pool[Math.floor(Math.random() * pool.length)];
      lastAt[n] = at; return n;
    }
    function grain(kind, at, o) {
      const n = pickGrain(kind, at); if (!n) return null;
      o = o || {};
      return A.play(n, { bus: 'crowd', when: at, gain: (o.gain == null ? 1 : o.gain) * db(rnd(-3, 3)), rate: (o.rate || 1) * rnd(0.96, 1.04),
        pan: o.pan == null ? rnd(-0.85, 0.85) : o.pan, lp: o.lp || (prof ? prof.lp : 4000) * rnd(0.8, 1.15), hp: o.hp || 120,
        fadeOut: o.fadeOut || 0.05, fadeIn: o.fadeIn, offset: o.offset || 0, dur: o.dur, send: hall && hall.send });
    }

    // the scheduler runs ahead of the audio clock, so grains land sample-exact and a busy frame never makes a gap
    function tick() {
      if (!A.ok() || !prof) return;
      const now = A.now(), until = now + 0.25;
      const [rate, lvl] = prof.mur[mode] || [0, 0], dens = rate * (1 - 0.65 * tension);
      if (murT < now) murT = now;
      while (dens > 0.05 && murT < until) {
        grain('mur', murT, { gain: lvl * (1 - 0.4 * tension), offset: rnd(0, 1.0), fadeIn: 0.8, fadeOut: 1.2 });
        murT += rnd(0.6, 1.4) / dens;
      }
      if (dens <= 0.05) murT = until;
      if (prof.sparse && mode !== 'nets') {
        if (sparseT < now) sparseT = now + rnd(2, 8);
        while (sparseT < until) { if (Math.random() < 0.5) grain('clap', sparseT, { gain: 0.12, lp: rnd(1800, 3200) }); sparseT += rnd(3, 12); }
      }
      while (events.length && events[0].at < until) { const e = events.shift(); e.fn(e.at); }
    }
    function at(t, fn) { events.push({ at: t, fn }); events.sort((a, b) => a.at - b.at); }

    C.start = (profile, o) => {
      prof = PROFILES[profile] || PROFILES.tennis; mode = (o && o.mode) || 'between';
      if (!hall) hall = makeHall(); if (hall) hall.wet(prof.wet);
      if (room) try { room.src.stop(); } catch (e) { /* already stopped */ }
      const rn = kinds(prof.room)[0];
      room = rn ? A.play(rn, { bus: 'crowd', loop: true, gain: prof.roomGain, fadeIn: 1.5, lp: 5000 }) : null;
      murT = A.now(); clearInterval(timer); timer = setInterval(tick, 50); tick();
      return C;
    };
    C.stop = fade => {
      clearInterval(timer); timer = 0; prof = null; events.length = 0;
      if (room) { const g = room.g.gain, t = A.now(); g.setTargetAtTime(0.0001, t, (fade || 0.6) / 3); const s = room.src; setTimeout(() => { try { s.stop(); } catch (e) { /* stopped */ } }, (fade || 0.6) * 1000 + 200); room = null; }
    };
    C.mode = m => { mode = m; if (room && prof) room.g.gain.setTargetAtTime(m === 'nets' ? 0.0001 : prof.roomGain, A.now(), 0.4); return C; };
    C.tension = t => { tension = clamp(t, 0, 1); return C; };
    C.state = () => ({ profile: prof && (prof === PROFILES.tennis ? 'tennis' : 'cricket'), mode, tension, pending: events.length });

    // applause of a size: real big-crowd applause grains, overlapped and shaped live (a swell, a hold, a long fade).
    // A few far single claps lead it and trail it: the first and the last clappers. Length and shape are random.
    C.applause = (size, o) => {
      if (!A.ok() || mode === 'nets' || !prof) return 0;
      size = clamp(size, 0, 1); o = o || {};
      const t0 = A.now() + (o.delay || 0) + rnd(0.1, 0.35);
      const len = (1.8 + size * 3.6) * rnd(0.85, 1.15), atk = rnd(0.35, 0.7) * (0.7 + size * 0.6), rel = len * rnd(0.5, 0.65);
      const env = t => t < 0 ? 0 : t < atk ? Math.pow(t / atk, 1.4) : t < len - rel ? 1 : t < len ? Math.pow((len - t) / rel, 1.8) : 0;
      const level = 0.18 + 0.5 * size, voices = 2 + Math.round(size * 2);
      for (let v = 0; v < voices; v++) for (let t = rnd(-0.2, 0.2); t < len; t += rnd(0.45, 0.7)) {
        const e = env(t + 0.35); if (e < 0.08) continue;
        at(t0 + Math.max(0, t), w => grain(prof.apl, w, { gain: level * e / Math.sqrt(voices), dur: rnd(0.8, 1.2), fadeOut: 0.35 }));
      }
      const lead = Math.round(rnd(1, 3) + size * 2), tail = Math.round(rnd(1, 4));
      for (let i = 0; i < lead; i++) at(t0 - rnd(0, 0.25), w => grain('clap', w, { gain: rnd(0.05, 0.12), lp: rnd(1800, 3200) }));
      for (let i = 0; i < tail; i++) at(t0 + len * rnd(0.85, 1.15), w => grain('clap', w, { gain: rnd(0.04, 0.09), lp: rnd(1800, 3000) }));
      return len;
    };

    // a reaction: a real swell of a big crowd (rx_tennis or rx_cricket, cut from the stadium recordings), one or two at a
    // time. The kind ('ooh', 'gasp', 'cheer' ...) is the caller's intent; the grains are not labelled yet, so the size sets
    // the level only. The small-studio ooh, aah and cheer recordings are gone (Nelson, 2026-10-27).
    C.react = (kind, size, o) => {
      if (!A.ok() || mode === 'nets' || !prof) return;
      size = clamp(size == null ? 0.5 : size, 0, 1) * (1 + 0.4 * tension); o = o || {};
      const n = size > 0.6 ? 2 : 1, t0 = A.now() + (o.delay || 0);
      for (let i = 0; i < n; i++) at(t0 + i * rnd(0.1, 0.3), w => grain(prof.rx, w, { gain: (0.2 + 0.35 * Math.min(size, 1)) / Math.sqrt(n), rate: rnd(0.95, 1.05), fadeOut: 0.4 }));
    };

    return C;
  }

  root.MMStudiosCrowd = { create, PROFILES };
})(typeof window !== 'undefined' ? window : globalThis);
