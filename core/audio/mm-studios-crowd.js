/* MM Studios granular crowd (prototype for VOICE-V2 section 3; not wired into a game yet).
   The crowd is built live from short recorded grains in one sprite (art/sound/tools/cut_grains.py):
   room tone (the only loop), murmur grains, single claps, applause body grains and reactions.
   Every grain gets a random level, rate, pan and start, and no grain plays again within 4 s.
   Applause is not a recording: it is claps and body grains on a density curve (a few, then many, then a few).

   const C = MMStudiosCrowd.create(A, { key: 'crowd' });   // A = an MMStudiosAudio instance with A.sprite('crowd', ...)
   C.start('tennis' | 'cricket'); C.mode('between' | 'point' | 'nets'); C.tension(0..1);
   C.applause(size 0..1); C.react('ooh' | 'aah' | 'gasp' | 'sigh' | 'laugh' | 'cheer', size 0..1); C.stop(); */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const db = d => Math.pow(10, d / 20);

  // per profile: murmur grains a second and level in each mode, the room tone, and the claps between balls
  const PROFILES = {
    tennis: { room: 'room_tennis', roomGain: 0.8, mur: { between: [1.6, 0.55], point: [0, 0], nets: [0, 0] }, lp: 5200, sparse: 0 },
    cricket: { room: 'room_cricket', roomGain: 0.7, mur: { between: [2.2, 0.6], point: [1.4, 0.5], nets: [0, 0] }, lp: 4200, sparse: 0.05 }
  };
  const NO_REPEAT = 4;

  function create(A, opts) {
    opts = opts || {};
    const key = opts.key || 'crowd', C = {};
    let prof = null, mode = 'between', tension = 0, timer = 0, room = null, murT = 0, sparseT = 0;
    const lastAt = {}, events = [];

    function kinds(kind) { return A.loaded().filter(n => n.startsWith(key + '/' + kind + '_')); }
    function pickGrain(kind, at) {
      const all = kinds(kind); if (!all.length) return null;
      const fresh = all.filter(n => !(lastAt[n] > at - NO_REPEAT));
      const pool = fresh.length ? fresh : all, n = pool[Math.floor(Math.random() * pool.length)];
      lastAt[n] = at; return n;
    }
    function grain(kind, at, o) {
      const n = pickGrain(kind, at); if (!n) return null;
      o = o || {};
      return A.play(n, { bus: 'crowd', when: at, gain: (o.gain == null ? 1 : o.gain) * db(rnd(-3, 3)), rate: (o.rate || 1) * rnd(0.96, 1.04),
        pan: o.pan == null ? rnd(-0.7, 0.7) : o.pan, lp: o.lp, hp: o.hp, fadeOut: o.fadeOut || 0.05, offset: o.offset || 0, dur: o.dur });
    }

    // the scheduler runs ahead of the audio clock, so grains land sample-exact and a busy frame never makes a gap
    function tick() {
      if (!A.ok() || !prof) return;
      const now = A.now(), until = now + 0.25;
      const [rate, lvl] = prof.mur[mode] || [0, 0], dens = rate * (1 - 0.65 * tension);
      if (murT < now) murT = now;
      while (dens > 0.05 && murT < until) {
        grain('mur', murT, { gain: lvl * (1 - 0.4 * tension), lp: prof.lp, offset: rnd(0, 0.3), fadeOut: 0.4 });
        murT += rnd(0.5, 1.5) / dens;
      }
      if (dens <= 0.05) murT = until;
      if (prof.sparse && mode !== 'nets') {
        if (sparseT < now) sparseT = now + rnd(2, 8);
        while (sparseT < until) { if (Math.random() < 0.5) grain('clap', sparseT, { gain: 0.25, lp: rnd(2500, 5000) }); sparseT += rnd(3, 12); }
      }
      while (events.length && events[0].at < until) { const e = events.shift(); e.fn(e.at); }
    }
    function at(t, fn) { events.push({ at: t, fn }); events.sort((a, b) => a.at - b.at); }

    C.start = (profile, o) => {
      prof = PROFILES[profile] || PROFILES.tennis; mode = (o && o.mode) || 'between';
      if (room) try { room.src.stop(); } catch (e) { /* already stopped */ }
      const rn = kinds(prof.room)[0];
      room = rn ? A.play(rn, { bus: 'crowd', loop: true, gain: prof.roomGain, fadeIn: 1.5, lp: 6000 }) : null;
      murT = A.now(); clearInterval(timer); timer = setInterval(tick, 50); tick();
      return C;
    };
    C.stop = fade => {
      clearInterval(timer); timer = 0; prof = null; events.length = 0;
      if (room) { const g = room.g.gain, t = A.now(); g.setTargetAtTime(0.0001, t, (fade || 0.6) / 3); const s = room.src; setTimeout(() => { try { s.stop(); } catch (e) { /* stopped */ } }, (fade || 0.6) * 1000 + 200); room = null; }
    };
    C.mode = m => { mode = m; if (room) room.g.gain.setTargetAtTime(m === 'nets' ? 0.0001 : prof.roomGain, A.now(), 0.4); return C; };
    C.tension = t => { tension = clamp(t, 0, 1); return C; };
    C.state = () => ({ profile: prof && (prof === PROFILES.tennis ? 'tennis' : 'cricket'), mode, tension, pending: events.length });

    // applause of a size: people clap 3-4 times a second; a few start, the many join, a few finish late.
    // Sparse claps at the edges, body grains in the middle; the length and shape are random inside the size's limits.
    C.applause = (size, o) => {
      if (!A.ok() || mode === 'nets') return 0;
      size = clamp(size, 0, 1); o = o || {};
      const t0 = A.now() + (o.delay || 0) + rnd(0.05, 0.25), people = Math.round(rnd(6, 10) + size * rnd(120, 180));
      const len = (1.6 + size * 4.5) * rnd(0.8, 1.2), atk = rnd(0.3, 0.7) * (0.6 + size), rel = len * rnd(0.45, 0.6);
      const env = t => t < 0 ? 0 : t < atk ? Math.pow(t / atk, 1.5) : t < len - rel ? 1 : t < len ? Math.pow((len - t) / rel, 2.2) : 0;
      const step = 0.025;
      for (let t = 0; t < len; t += step) {
        const e = env(t), clapsPerSec = Math.min(55, e * people * 3.2 * (size < 0.4 ? 1 : 0.35));
        let n = clapsPerSec * step; while (n > 0) { if (Math.random() < n) {
          const ct = t0 + t + rnd(0, step);
          at(ct, w => grain('clap', w, { gain: rnd(0.25, 0.9) * (0.6 + 0.4 * e), lp: rnd(2800, 9000), rate: rnd(0.9, 1.15) }));
        } n -= 1; }
      }
      if (size >= 0.25) {   // the body: overlapping real applause grains, more voices for a bigger crowd
        const voices = 1 + Math.round(size * 3), gain = 0.35 + 0.65 * size;
        for (let v = 0; v < voices; v++) for (let t = rnd(0, 0.3); t < len; t += rnd(0.35, 0.6)) {
          const e = env(t + 0.3); if (e < 0.15) continue;
          at(t0 + t, w => grain('apl', w, { gain: gain * e / Math.sqrt(voices), lp: rnd(5000, 9000), dur: rnd(0.7, 1.0), fadeOut: 0.25 }));
        }
      }
      return len;
    };

    // a reaction: 2-4 grains of one kind with small offsets, so a few grains make hundreds of combinations
    C.react = (kind, size, o) => {
      if (!A.ok() || mode === 'nets') return;
      size = clamp(size == null ? 0.5 : size, 0, 1) * (1 + 0.5 * tension); o = o || {};
      const n = clamp(Math.round(1 + size * 3 * rnd(0.7, 1.2)), 1, 4), t0 = A.now() + (o.delay || 0);
      for (let i = 0; i < n; i++) at(t0 + i * rnd(0.03, 0.18), w => grain(kind, w, { gain: (0.45 + 0.4 * Math.min(size, 1)) / Math.sqrt(n) * 1.3, lp: rnd(3500, 8000), fadeOut: 0.3 }));
    };

    return C;
  }

  root.MMStudiosCrowd = { create, PROFILES };
})(typeof window !== 'undefined' ? window : globalThis);
