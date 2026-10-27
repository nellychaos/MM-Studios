// MM Studios audio engine: one WebAudio graph for every Scout game. Plain script, no build step, global MMStudiosAudio.
// The engine owns the context, the buses, the mix, the settings and the sample files. Each game keeps its own sound bank
// (what a strike or a bat edge sounds like) and calls the engine. Presentation only: nothing here touches a sim.
//
// Rules it keeps:
// - No sound before the first tap or key (browser rule). The context may be made earlier, in an idle slot after the game is
//   up: a context made outside a tap starts suspended and plays nothing. The tap only resumes it (no construction in the tap).
// - Silent mode: Safari's audio session is set to 'ambient', so an iPhone on silent stays silent. Music also goes through
//   WebAudio, never an <audio> tag, because an <audio> tag ignores the silent switch.
// - One master volume, plus Sound, Music and Calls switches. The keys are shared by every game on the origin.
// - Calls sit over the crowd: a call ducks the crowd and the music, then they come back.
(function (root) {
  const KEY = 'mms.audio';                   // one JSON key: { vol, sound, music, calls } (the core's mms. naming rule)
  const DEF = { volume: 0.8, sound: true, music: true, calls: true };
  const BUSES = ['sfx', 'crowd', 'calls', 'music'];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const dB = d => Math.pow(10, d / 20);

  // device storage: the core's adapter when the core is loaded (it never throws), else localStorage behind a try,
  // so the audio never depends on the core. be(key) reads, be(key, value) writes, be(key, null) removes.
  function backend() {
    const M = root.MMStudios; if (M && M.browserBackend) return M.browserBackend();
    return (k, v) => { try { const L = root.localStorage; if (!L) return null; if (v === undefined) return L.getItem(k); if (v === null) L.removeItem(k); else L.setItem(k, v); } catch (e) { /* private mode or full storage: the setting lasts for this page only */ } return null; };
  }
  // settings: the shared key first; a game's old keys (sm_sound, ss_sound, ss_vol_master) are read once and moved over
  function readSettings(be, legacy) {
    const s = { ...DEF }; let j = null;
    try { const r = be(KEY); j = r ? JSON.parse(r) : null; } catch (e) { j = null; }
    if (j && typeof j === 'object') {
      if (j.vol != null && isFinite(+j.vol)) s.volume = clamp(+j.vol, 0, 1);
      for (const k of ['sound', 'music', 'calls']) if (typeof j[k] === 'boolean') s[k] = j[k];
      return s;
    }
    if (legacy) {
      const on = legacy.sound ? be(legacy.sound) : null, v = legacy.volume ? be(legacy.volume) : null;
      if (on != null) s.sound = on !== '0';
      if (v != null && isFinite(+v)) s.volume = clamp(+v, 0, 1);
      if (on != null || v != null) writeSettings(be, s);
    }
    return s;
  }
  function writeSettings(be, s) { be(KEY, JSON.stringify({ vol: s.volume, sound: s.sound, music: s.music, calls: s.calls })); }

  // opts: { base: the game's audio folder ('assets/audio/'), shared: the shared folder ('../core/audio/shared/'),
  //         bank: { name: { files: [...], shared?: true, bus?: 'sfx', gain?: 1, pri?: 2 } }, legacy: { sound: 'sm_sound' },
  //         backend: a storage function (tests) }
  function create(opts) {
    opts = opts || {};
    // spoken calls are off until the recorded (ElevenLabs) voices arrive: a silent umpire beats a synthetic one (Nelson 2026-10-29).
    // Turn them on with opts.voices: true, or ?voices=1 on the page. Off, no call sprite downloads and say() returns false.
    const voicesOn = opts.voices === true || (() => { try { return /[?&]voices=1\b/.test(root.location.search); } catch (e) { return false; } })();
    const base = opts.base || 'assets/audio/', sharedBase = opts.shared || '../core/audio/shared/';
    const bank = {};                          // name -> { bus, gain, bufs: [], segs: [], last }
    const be = opts.backend || backend(), set = readSettings(be, opts.legacy), listeners = [];
    let ac = null, out = null, master = null, room = null, noiseBuf = null, unlocked = false, loadStarted = false;
    const bus = {}, duck = {}, trims = { sfx: 1, crowd: 1, calls: 1, music: 1 };
    // a bus's level: the game's trim for it, times the Music or Calls switch
    const busLevel = b => trims[b] * (b === 'music' ? (set.music ? 1 : 0) : b === 'calls' ? (set.calls ? 1 : 0) : 1);
    const log = [];                           // the last 80 sounds, for tests and the debug panel
    let callAt = 0; const callSrcs = [];      // the call queue: calls never overlap
    const music = { want: null, cur: null };  // the menu loop the game asked for, and the one that plays
    const bed = { layers: [], level: 0, nodes: [] };
    const A = { KEY };

    // ---------- the graph ----------
    function build() {
      const Ctx = root.AudioContext || root.webkitAudioContext; if (!Ctx) return false;
      // ambient: obeys the iPhone silent switch and mixes with the player's own music (Safari 16.4 and later)
      try { if (root.navigator && root.navigator.audioSession) root.navigator.audioSession.type = 'ambient'; } catch (e) { /* not supported: the browser default applies */ }
      ac = new Ctx();
      out = ac.createDynamicsCompressor(); out.threshold.value = -10; out.knee.value = 6; out.ratio.value = 8; out.attack.value = 0.003; out.release.value = 0.2; // a soft limiter: a roar plus a call never clips
      out.connect(ac.destination);
      master = ac.createGain(); master.gain.value = set.sound ? set.volume : 0; master.connect(out);
      for (const b of BUSES) {
        bus[b] = ac.createGain(); duck[b] = ac.createGain();
        bus[b].connect(duck[b]); duck[b].connect(master);
      }
      for (const b of BUSES) bus[b].gain.value = busLevel(b);
      // a short stadium tail for the calls: a generated impulse response, no file. It and the noise buffer are filled in idle
      // slices after the first tap, so the tap itself never stalls play (the polish pass measured 83-245 ms when they were made
      // in the gesture). The convolver gets its buffer when the fill ends; until then the calls are dry.
      room = ac.createConvolver();
      const send = ac.createGain(); send.gain.value = 0.22; bus.calls.connect(send); send.connect(room); room.connect(duck.calls);
      const ir = ac.createBuffer(2, Math.round(ac.sampleRate * 1.1), ac.sampleRate), early = ac.sampleRate * 0.02, decay = 2.6;
      fillLater(ir, (d, i0, i1) => { const n = d.length; for (let i = i0; i < i1; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay) * (i < early ? 0.3 : 1); }, () => { room.buffer = ir; });
      if (pa.want) buildPA();
      const nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      fillLater(nb, (d, i0, i1) => { for (let i = i0; i < i1; i++) d[i] = Math.random() * 2 - 1; }, () => { noiseBuf = nb; });
      return true;
    }
    // ---------- the loudspeaker: the calls as the crowd hears them through a stadium PA ----------
    // A horn's narrow band and a little drive, then the same call from the far speaker clusters (late, duller, quieter)
    // and the bowl's tail. Off by default; A.pa({ size }) turns it on (size 0 = a small arena, 1 = a big bowl), A.pa(null) off.
    const pa = { want: null, nodes: null };
    function unPA() { if (pa.nodes) for (const n of pa.nodes) try { n.disconnect(); } catch (e) { /* not connected */ } pa.nodes = null; }
    function buildPA() {
      unPA(); bus.calls.disconnect();
      const size = clamp(pa.want.size == null ? 0.6 : pa.want.size, 0, 1), nodes = [];
      const mk = (type, f, q, g) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; if (g) b.gain.value = g; nodes.push(b); return b; };
      const hp = mk('highpass', 320, 0.8), honk = mk('peaking', 900, 2.5, 3), body = mk('peaking', 1800, 1.2, 5), lp = mk('lowpass', 4200, 0.9);
      const drive = ac.createWaveShaper(), curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(2.2 * x) / Math.tanh(2.2); }
      drive.curve = curve; nodes.push(drive);
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -24; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.15; nodes.push(comp);
      bus.calls.connect(hp); hp.connect(honk); honk.connect(body); body.connect(drive); drive.connect(lp); lp.connect(comp);
      const direct = ac.createGain(); direct.gain.value = 0.8; comp.connect(direct); direct.connect(duck.calls); nodes.push(direct);
      // the far clusters: 2-4 taps, 30-230 ms late, each duller and quieter, panned apart
      const taps = [[0.045, 0.45, -0.5, 3200], [0.09, 0.32, 0.6, 2600], [0.14, 0.22, -0.2, 2200], [0.19, 0.15, 0.3, 1800]].slice(0, 2 + Math.round(size * 2));
      for (const [dt, g, p, f] of taps) {
        const d = ac.createDelay(0.5), gg = ac.createGain(), l = mk('lowpass', f, 0.7), pn = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain();
        d.delayTime.value = dt * (0.7 + 0.6 * size); gg.gain.value = g; if (pn.pan) pn.pan.value = p;
        comp.connect(d); d.connect(l); l.connect(gg); gg.connect(pn); pn.connect(duck.calls); nodes.push(d, gg, pn);
      }
      const send = ac.createGain(); send.gain.value = 0.25 + 0.3 * size; comp.connect(send); send.connect(room); nodes.push(send);
      pa.nodes = nodes;
    }
    A.pa = o => {
      pa.want = o || null; if (!ac) return;
      if (pa.want) { buildPA(); return; }
      unPA(); bus.calls.disconnect(); bus.calls.connect(duck.calls);
      const s = ac.createGain(); s.gain.value = 0.22; bus.calls.connect(s); s.connect(room);
    };
    // the input of a bus, for a module that adds its own processing (the crowd's distance and room)
    A.input = b => ac ? bus[b] || null : null;

    // work that must not stall a frame: run when the page is idle (or on the next task), in slices of 8192 samples
    const idle = f => (root.requestIdleCallback ? root.requestIdleCallback(f, { timeout: 250 }) : setTimeout(f, 0));
    function fillLater(buf, fill, done) {
      let ch = 0, i = 0;
      const step = () => { const d = buf.getChannelData(ch), e = Math.min(d.length, i + 8192); fill(d, i, e); i = e; if (i >= d.length) { ch++; i = 0; } if (ch < buf.numberOfChannels) idle(step); else if (done) done(); };
      idle(step);
    }

    // ---------- unlock: the first tap or key ----------
    A.unlock = () => {
      if (!ac) { if (!build()) return; }
      if (ac.state !== 'running') { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); }
      if (!unlocked) {
        unlocked = true;
        const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, ac.sampleRate); s.connect(ac.destination); s.start(0); // old iOS needs a sound inside the gesture
        A.load(); idle(decodeAll); if (bed.layers.length) startBed(); if (music.want) startMusic(music.want, 1.2); // decodes start after the tap, not in it
      }
    };
    // listens on the whole page for the first gesture (and later ones: iOS can interrupt the context after a call)
    // make the context early, suspended, in an idle slot (the constructor can take 100 ms or more on a busy machine, the polish
    // pass measured); a tap before then makes it in the tap, as before
    A.prewarm = () => { if (!ac) build(); };
    A.unlockOn = target => {
      target = target || root; if (!target || !target.addEventListener) return; const h = () => A.unlock(); // no page (Node tests): nothing to listen to
      setTimeout(() => idle(A.prewarm), 1500);
      for (const ev of ['pointerdown', 'touchend', 'keydown', 'click']) target.addEventListener(ev, h, { capture: true, passive: true });
      if (root.document) root.document.addEventListener('visibilitychange', () => {
        if (!ac) return;
        if (root.document.hidden) { if (ac.state === 'running') ac.suspend().catch(() => {}); }
        else if (unlocked) ac.resume().catch(() => {});
      });
    };
    A.ready = () => !!(ac && unlocked && ac.state === 'running');
    A.ctx = () => ac;
    A.now = () => ac ? ac.currentTime : 0;

    // ---------- settings ----------
    A.settings = () => ({ ...set });
    A.set = patch => {
      for (const k of Object.keys(patch || {})) if (k in DEF) set[k] = k === 'volume' ? clamp(+patch[k], 0, 1) : !!patch[k];
      writeSettings(be, set);
      if (ac) {
        const t = ac.currentTime;
        master.gain.setTargetAtTime(set.sound ? set.volume : 0, t, 0.05);
        bus.music.gain.setTargetAtTime(busLevel('music'), t, 0.15);
        bus.calls.gain.setTargetAtTime(busLevel('calls'), t, 0.05);
        if (!set.calls) clearCalls();
        if (!set.music) stopMusic(0.5); else if (music.want && !music.cur && unlocked) startMusic(music.want, 0.8);
      }
      for (const f of listeners) try { f({ ...set }); } catch (e) { /* a listener's own error */ }
    };
    A.onChange = f => listeners.push(f);
    // the game's mix: a fixed level for a bus (Smash keeps its crowd low), under the player's own settings
    A.trim = (b, g) => { if (!(b in trims)) return; trims[b] = clamp(+g, 0, 2); if (ac) bus[b].gain.setTargetAtTime(busLevel(b), ac.currentTime, 0.1); };
    A.enabled = () => set.sound;
    A.setEnabled = on => A.set({ sound: !!on });

    // ---------- sample files ----------
    // Two kinds of source: plain files (one bank sound, one or more variants), and sprites (one file holding many short
    // clips, with a .json index), used for the calls. A lazy source loads only when the game asks for it with need().
    const sources = [];                       // { key, url, pri, lazy, wanted, tried, raw, done, onBuf }
    const url = (d, f) => (d.shared ? sharedBase : base) + f;
    function entry(name, d, n) { return bank[name] = { bus: d.bus || 'sfx', gain: d.gain == null ? 1 : d.gain, bufs: new Array(n), segs: new Array(n), last: -1 }; }
    // add sounds: { name: { files: [...], shared?, bus?, gain?, pri? (0 first), lazy? } }
    A.add = defs => {
      for (const [name, d] of Object.entries(defs || {})) {
        const files = Array.isArray(d) ? d : d.files || [], e = entry(name, d, files.length);
        files.forEach((f, i) => sources.push({ key: name, url: url(d, f), pri: d.pri == null ? 2 : d.pri, lazy: !!d.lazy, onBuf: buf => { e.bufs[i] = buf; } }));
      }
      if (loadStarted) fetchAll();
    };
    // a sprite: d = { file: 'calls/grass' (with .m4a and .json next to it), shared?, bus?, gain?, pri?, lazy? }.
    // Each clip in the index becomes a bank sound named '<key>/<clip>'. The index gives each clip's start and length, and
    // t0, the time of the first sound; the decoder's start delay (AAC priming) is measured on the decoded file and removed.
    A.voicesOn = () => voicesOn;
    A.sprite = (key, d) => {
      if (!voicesOn) return;
      sources.push({ key, url: url(d, d.file + '.m4a'), map: url(d, d.file + '.json'), pri: d.pri == null ? 2 : d.pri, lazy: !!d.lazy, onBuf: (buf, map) => {
        const ch = buf.getChannelData(0), thr = 0.02; let i = 0; while (i < ch.length && Math.abs(ch[i]) < thr) i++;
        const shift = clamp(i / buf.sampleRate - map.t0, -0.2, 0.2);
        for (const [clip, [st, du]] of Object.entries(map.clips)) { const e = entry(key + '/' + clip, d, 1); e.bufs[0] = buf; e.segs[0] = [Math.max(0, st + shift), du]; }
      } });
      if (loadStarted) fetchAll();
    };
    // ask for lazy sources by key (a sound name or a sprite key); they load at once, ahead of the rest
    A.need = (...keys) => { for (const s of sources) if (keys.includes(s.key)) { s.wanted = true; s.pri = -1; } if (loadStarted) fetchAll(); };
    // starts the downloads. The game calls it once it has started (or the first gesture does). Low priority, in order.
    A.load = () => { if (loadStarted) return; loadStarted = true; fetchAll(); };
    let fetching = false;
    async function fetchAll() {
      if (fetching || typeof fetch !== 'function') return; fetching = true;
      let s;
      // each source is fetched once per page; a missing file is not asked for again
      while ((s = sources.filter(x => !x.tried && (!x.lazy || x.wanted)).sort((a, b) => a.pri - b.pri)[0])) {
        s.tried = true;
        try {
          if (s.map) { const r = await fetch(s.map); if (!r.ok) continue; s.mapData = await r.json(); }
          const r = await fetch(s.url, { priority: s.pri < 0 ? 'high' : 'low' }); if (r.ok) { s.raw = await r.arrayBuffer(); if (ac) decode(s); }
        } catch (e) { /* offline or missing: the code layer plays instead */ }
      }
      fetching = false;
    }
    // decodes run from a queue, two in each idle slice, so a burst of finished downloads never lands in one frame
    const decodeQ = []; let pumping = false;
    function decode(s) { if (!s.raw || decodeQ.includes(s)) return; decodeQ.push(s); if (!pumping) { pumping = true; idle(pump); } }
    function pump() {
      for (let k = 0; k < 2 && decodeQ.length; k++) {
        const s = decodeQ.shift(); if (!s.raw) continue; const data = s.raw; s.raw = null;
        new Promise((res, rej) => { const q = ac.decodeAudioData(data, res, rej); if (q && q.then) q.then(res, rej); })
          .then(buf => { s.onBuf(buf, s.mapData); s.done = true; onDecoded(); }).catch(() => { /* a file the browser cannot decode: the code layer plays */ });
      }
      if (decodeQ.length) idle(pump); else pumping = false;
    }
    function decodeAll() { for (const s of sources) if (s.raw) decode(s); }
    function onDecoded() { if (bed.layers.length && unlocked) startBed(); if (music.want && !music.cur && unlocked && set.music) startMusic(music.want, 1.2); }
    A.has = name => !!(bank[name] && bank[name].bufs.some(Boolean));
    A.loaded = () => Object.entries(bank).filter(([, s]) => s.bufs.some(Boolean)).map(([n]) => n);
    A.files = () => sources.map(s => ({ key: s.key, url: s.url, map: s.map || null, lazy: s.lazy }));

    // pick a variant at random, never the same one twice in a row
    function pick(s) {
      const ok = s.bufs.map((b, i) => b ? i : -1).filter(i => i >= 0); if (!ok.length) return -1;
      let i = ok[Math.floor(Math.random() * ok.length)]; if (ok.length > 1 && i === s.last) i = ok[(ok.indexOf(i) + 1) % ok.length];
      return s.last = i;
    }
    // a loop plays between its first and last sound, so the silence a codec adds at the ends never makes a gap
    function loopBounds(buf) {
      if (buf._lb) return buf._lb; const d = buf.getChannelData(0); let a = 0, b = d.length - 1;
      while (a < b && Math.abs(d[a]) < 1e-4) a++; while (b > a && Math.abs(d[b]) < 1e-4) b--;
      return buf._lb = [a / buf.sampleRate, (b + 1) / buf.sampleRate];
    }
    // play a bank sound: o = { bus, gain, rate, pan, when, lp, hp, offset, dur, fadeOut, loop, variant, fadeIn, send (one more node to feed) }
    // returns { src, g, dur, at } or null when the file is not ready (the caller plays its code layer instead)
    A.play = (name, o) => {
      o = o || {}; const s = bank[name]; if (!s || !ac || !unlocked) return null;
      const i = o.variant != null ? o.variant % s.bufs.length : pick(s), buf = i >= 0 ? s.bufs[i] : null; if (!buf) return null;
      const seg = s.segs[i], rate = o.rate || 1, at = Math.max(ac.currentTime, o.when || 0), src = ac.createBufferSource(); src.buffer = buf;
      src.playbackRate.value = rate;
      let off = (seg ? seg[0] : 0) + (o.offset || 0);
      if (o.loop) { const lb = loopBounds(buf); src.loop = true; src.loopStart = lb[0]; src.loopEnd = lb[1]; off = lb[0] + (o.offset || 0) % (lb[1] - lb[0]); }
      let node = src;
      if (o.lp) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; f.Q.value = 0.5; node.connect(f); node = f; }
      if (o.hp) { const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = o.hp; f.Q.value = 0.5; node.connect(f); node = f; }
      const g = ac.createGain(), lvl = (o.gain == null ? 1 : o.gain) * s.gain * (o.loop || o.jitter === false ? 1 : 0.89 + Math.random() * 0.22); // about +-1 dB per take so no two hits match
      if (o.fadeIn) { g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(lvl, at + o.fadeIn); } else g.gain.value = lvl;
      node.connect(g); node = g;
      if (o.pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); node.connect(p); node = p; }
      node.connect(bus[o.bus || s.bus] || bus.sfx); if (o.send) node.connect(o.send);
      const dur = o.dur || ((seg ? seg[1] : buf.duration) - (o.offset || 0)) / rate;
      if (o.fadeOut && !o.loop) { const f = Math.min(o.fadeOut, dur); g.gain.setValueAtTime(lvl, at + dur - f); g.gain.linearRampToValueAtTime(0.0001, at + dur); } // a cut clip ends without a click
      src.start(at, off); if (!o.loop) src.stop(at + dur + 0.02); else if (o.dur) src.stop(at + o.dur);
      note(name, o.bus || s.bus);
      return { src, g, dur, at };
    };
    function note(name, b) { log.push({ t: ac ? +ac.currentTime.toFixed(3) : 0, name, bus: b }); if (log.length > 80) log.shift(); }
    A.note = note;

    // ---------- code-made sound: shared helpers for the banks ----------
    const S = {};
    S.env = (g, at, peak, attack, decay) => { g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay); };
    // filtered noise burst
    S.burst = (at, type, freq, q, peak, decay, dest) => {
      if (!noiseBuf) { const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; return f; } // the noise is still being made (the first moments after the tap)
      const s = ac.createBufferSource(); s.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ac.createGain(); S.env(g, at, peak, 0.002, decay); s.connect(f); f.connect(g); g.connect(dest || bus.sfx); s.start(at, Math.random() * 1.5); s.stop(at + decay + 0.05); return f;
    };
    // pitched blip with a pitch drop
    S.tone = (at, type, f0, f1, peak, decay, dest) => {
      const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + decay);
      const g = ac.createGain(); S.env(g, at, peak, 0.002, decay); o.connect(g); g.connect(dest || bus.sfx); o.start(at); o.stop(at + decay + 0.05); return o;
    };
    S.bus = name => bus[name];
    S.noise = () => noiseBuf;
    A.synth = S;
    // true when a code layer may play (the context runs and Sound is on)
    A.ok = () => !!(ac && unlocked && set.sound);

    // ---------- the mix: ducking ----------
    // lowers a bus (crowd, music, sfx) by depth dB for hold seconds, then brings it back over release seconds
    A.duck = (b, depth, hold, release, attack) => {
      if (!ac || !duck[b]) return; const t = ac.currentTime, g = duck[b].gain;
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
      g.setTargetAtTime(dB(-depth), t, (attack || 0.06) / 3);
      g.setTargetAtTime(1, t + (attack || 0.06) + (hold || 0), (release || 0.6) / 3);
    };

    // ---------- calls ----------
    // say one call or a chain of clips ('sc_30_15', or ['tb_3_2', 'name_scout']). Calls queue and never overlap.
    // o = { gap: seconds before this call, delay: seconds from now, interrupt: drop the queue first }
    A.say = (names, o) => {
      o = o || {}; if (!voicesOn || !ac || !unlocked || !set.sound || !set.calls) return false;
      names = [].concat(names); const s0 = names.map(n => bank[n]); if (s0.some(s => !s || !s.bufs.some(Boolean))) return false; // a clip still loading: no half call
      if (o.interrupt) clearCalls();
      const now = ac.currentTime; let at = Math.max(now + (o.delay || 0), callAt + (o.gap == null ? 0.15 : o.gap)), start = at;
      for (let i = 0; i < names.length; i++) {
        const r = A.play(names[i], { bus: 'calls', when: at }); if (!r) break;
        callSrcs.push(r.src); r.src.onended = () => { const k = callSrcs.indexOf(r.src); if (k >= 0) callSrcs.splice(k, 1); };
        at += r.dur + (i < names.length - 1 ? 0.04 : 0);
      }
      callAt = at;
      // the crowd and the music drop under the call
      const t = ac.currentTime, lead = Math.max(0, start - t);
      for (const [b, d] of [['crowd', 10], ['music', 12]]) {
        const g = duck[b].gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
        g.setTargetAtTime(dB(-d), t + Math.max(0, lead - 0.08), 0.03); g.setTargetAtTime(1, at + 0.1, 0.2);
      }
      return true;
    };
    function clearCalls() { for (const s of callSrcs.splice(0)) try { s.stop(); } catch (e) { /* already stopped */ } if (ac) callAt = ac.currentTime; }
    A.clearCalls = clearCalls;
    A.callsBusy = () => !!ac && callAt > ac.currentTime;

    // ---------- crowd bed ----------
    // layers: [{ name, gain(level), rate?, lp? }]: each layer is a loop whose level follows the crowd level (0..1).
    // A swell layer ({ name, swell: k, lp? }) is silent until crowdSwell(): applause that rises and falls inside the same crowd,
    // never a separate track starting on top (Nelson 2026-10-23).
    // A venue sets its own layers; a new set cross-fades from the old one. fallback(): the code-made bed while files load,
    // it returns { set(level), stop() }.
    A.bed = (layers, fallback) => {
      stopBed(1.5); bed.layers = layers || []; bed.fallback = fallback || bed.fallback || null; if (unlocked) startBed();
    };
    function stopBed(fade) {
      if (!ac) { bed.nodes = []; return; } const t = ac.currentTime;
      for (const n of bed.nodes) { n.g.gain.cancelScheduledValues(t); n.g.gain.setTargetAtTime(0, t, fade / 3); try { n.src.stop(t + fade + 0.1); } catch (e) { /* stopped */ } }
      bed.nodes = [];
    }
    function startBed() {
      if (!ac || bed.nodes.length || !bed.layers.length) return;
      if (bed.layers.every(L => A.has(L.name))) {
        if (bed.fb) { bed.fb.stop(); bed.fb = null; }
        for (const L of bed.layers) { const r = A.play(L.name, { bus: 'crowd', loop: true, gain: 0, offset: Math.random() * 4, rate: L.rate || 1, lp: L.lp || 0 }); if (r) { r.g.gain.value = 0; bed.nodes.push({ L, g: r.g, src: r.src }); } }
        setBed(bed.level, 2.0);
      } else if (bed.fallback && !bed.fb) { bed.fb = bed.fallback(); if (bed.fb) bed.fb.set(bed.level); }
    }
    function setBed(v, tc) { for (const n of bed.nodes) if (!n.L.swell) n.g.gain.setTargetAtTime(Math.max(0, n.L.gain(v)), ac.currentTime, tc); if (bed.fb) bed.fb.set(v); }
    A.crowdLevel = (v, tc) => { bed.level = clamp(v, 0, 1); if (ac) setBed(bed.level, tc == null ? 0.5 : tc); };
    // swell the bed's swell layers: amount 0..1, rising over attack, held, then falling over release (seconds). Returns false
    // when no swell layer is playing yet (the caller may play a one-shot instead).
    A.crowdSwell = (amount, attack, hold, release) => {
      const ns = bed.nodes.filter(n => n.L.swell); if (!ac || !ns.length) return false; const t = ac.currentTime, a = attack || 0.6;
      for (const n of ns) { const g = n.g.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(n.L.swell * clamp(amount, 0, 1), t, a / 3); g.setTargetAtTime(0, t + a + (hold || 0.8), (release || 2.5) / 3); }
      note('swell:' + clamp(amount, 0, 1).toFixed(2), 'crowd'); return true;
    };
    A.crowdLevelNow = () => bed.level;

    // ---------- music ----------
    function startMusic(name, fade) {
      if (!set.music || !A.has(name)) return;
      if (music.cur && music.cur.name === name) return;
      stopMusic(0.6);
      const r = A.play(name, { bus: 'music', loop: true, fadeIn: fade || 1 }); if (r) music.cur = { name, ...r };
    }
    function stopMusic(fade) {
      const m = music.cur; music.cur = null; if (!m || !ac) return;
      const t = ac.currentTime; m.g.gain.cancelScheduledValues(t); m.g.gain.setValueAtTime(m.g.gain.value, t); m.g.gain.linearRampToValueAtTime(0.0001, t + (fade || 0.5));
      try { m.src.stop(t + (fade || 0.5) + 0.05); } catch (e) { /* already stopped */ }
    }
    // the loop for menus; null stops it. Asked before the first tap, it starts on the tap.
    A.music = (name, fade) => { music.want = name || null; if (!ac || !unlocked) return; if (name) startMusic(name, fade); else stopMusic(fade); };
    A.musicPlaying = () => music.cur ? music.cur.name : null;
    // a short sting (win, loss): the loop stops first
    A.sting = name => { if (!ac || !unlocked || !set.music) return false; stopMusic(0.3); return !!A.play(name, { bus: 'music' }); };

    // ---------- debug ----------
    A.debug = () => ({ state: ac ? ac.state : 'none', unlocked, session: root.navigator && root.navigator.audioSession ? root.navigator.audioSession.type : 'n/a',
      settings: { ...set }, loaded: A.loaded(), pending: Object.entries(bank).filter(([, s]) => !s.bufs.some(Boolean)).map(([n]) => n), music: A.musicPlaying(), crowd: bed.level, room: !!(room && room.buffer), noise: !!noiseBuf, decodeQueue: decodeQ.length, duck: ac ? { crowd: +duck.crowd.gain.value.toFixed(3), music: +duck.music.gain.value.toFixed(3) } : null, trims: { ...trims }, bed: bed.nodes.length ? 'files' : bed.fb ? 'code' : 'off', log: log.slice() });

    if (opts.bank) A.add(opts.bank);
    return A;
  }

  const API = { create, KEY, version: '0.1.0' };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MMStudiosAudio = API;
})(typeof window !== 'undefined' ? window : this);
