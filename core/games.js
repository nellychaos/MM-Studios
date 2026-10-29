// MM Studios game registry: the one definition of each game's daily challenge, read by the games, the hub and the server.
// Each daily record is the game's own object; these functions turn it into a rank, a summary, a share text and a sanity check.
// Plain JS, no DOM. Browser global: window.MMStudiosGames. Node: require('./games.js').
(function (root) {
  const DOT = ' \u00B7 ';
  const squares = (log, group) => { let s = ''; (log || []).forEach((w, i) => { if (i && i % group === 0) s += ' '; s += w === 0 ? '\u25A0' : '\u25A1'; }); return s; };
  const num = (x, d) => (Number.isFinite(+x) ? +x : d);
  const ballsText = n => `${n} ${n === 1 ? 'ball' : 'balls'}`;
  // a Sixes ball log entry: runs (a number), or a wicket 'W', or 'W<n>' for a wicket after n completed runs (a run-out)
  const ball = b => { const m = /^W(\d*)$/.exec(String(b)); return m ? { wicket: true, runs: +(m[1] || 0) } : { wicket: false, runs: num(b, NaN) }; };
  // Helper levels change the timing window a lot, so every game ranks them on two boards (decided 2026-10-21)
  const HELPER_DIVISIONS = [{ id: 'pro', label: 'Pro', helpers: ['Light', 'Off'] }, { id: 'assisted', label: 'Assisted', helpers: ['Coach', 'Hints'] }];
  // A daily pool can change on a set date without changing any past day: a day uses the last pool whose 'from' is on or
  // before it. To add opponents, append { from: '<a future Monday>', pool: [...], surfaces: [...] }; never edit an old entry.
  const datedPool = (pools, key) => { let p = pools[0]; for (const x of pools) if (x.from <= key) p = x; return p; };
  const helperDivision = r => { const d = HELPER_DIVISIONS.find(x => x.helpers.includes(r.helper)); return d ? d.id : 'assisted'; };

  const GAMES = {
    // ---- Scout Sixes: cricket. Daily Field = 12 balls, 3 wickets, the same deliveries for every batter ----
    sixes: {
      id: 'sixes', name: 'Scout Sixes', sport: 'cricket', mode: 'Field', path: '/sixes/', liveUrl: 'https://scout-sixes.vercel.app/',
      launch: '2026-10-21',              // Daily #1 (changing it later renumbers every daily)
      rules: { balls: 12, wickets: 3 },
      // Daily Field (Nelson, 2026-10-21): the date fixes the ground and a two-bowler attack, the same for every batter.
      // The player picks only the bat and the helper level. Ground keys match sixes venue3d.js; attack keys match its bowler types.
      daily: { grounds: ['kolkata', 'nw8', 'mcg'], attacks: [['quick', 'offspin'], ['express', 'legspin'], ['trundler', 'quick'], ['quick', 'legspin'], ['express', 'offspin']] },
      places: { kolkata: { label: 'Kolkata', format: 'T20' }, nw8: { label: 'London NW8', format: 'Test' }, mcg: { label: 'Melbourne', format: 'Test' } },
      // the bowlers by type, and the ground's own bowlers (sixes/prototype/src/formats.js BOWLER_PUNS and VENUE_PUNS; conformance checks it)
      cast: { machine: 'Fred Truehutch', trundler: 'Glenn McGrass', quick: 'Dale Burrow', offspin: 'Muttiah Muralitwitch', express: 'Jasprit Binkrah', legspin: 'Shane Lawn', clubspin: 'Saqlain Mustard', mystery: 'Ajantha Mendisnack', bouncer: 'Shoaib Akhtail' },
      castAt: { kolkata: { offspin: 'Anil Crumble', quick: 'Wasim Hakram' }, nw8: { trundler: 'Jimmy Andersprout', quick: 'Jimmy Andersprout' }, mcg: { express: 'Curtly Ambush' } },
      bowler(type, ground) { return (this.castAt[ground] && this.castAt[ground][type]) || this.cast[type] || type; },
      describe(P) { const d = this.daily, ground = d.grounds[P.h % d.grounds.length], attack = d.attacks[(P.h >>> 8) % d.attacks.length], pl = this.places[ground];
        return { ground, attack, bowlers: attack.map(t => this.bowler(t, ground)).join(' and '), headline: `${this.rules.balls} balls, ${this.rules.wickets} wickets`, context: `${pl.label} ${pl.format}`, label: 'Daily Field' }; },
      cta: 'Walk out to bat', tagline: 'Same deliveries for every batter today',
      divisions: HELPER_DIVISIONS, division: helperDivision,
      // record: { key, no, runs, wkts, balls, ground, venueLabel, bowlerName (the attack, for example 'Curtly Ambrabbit and Shane Lawn'), bat, helper,
      //   log: one entry per ball: runs, 'W' for a wicket, 'W<n>' for a wicket after n completed runs (a run-out) }
      rankKey: r => (r.abandoned && !r.balls ? 0 : num(r.runs, 0) * 1000 + (99 - num(r.wkts, 0)) * 10),
      summary: r => (r.abandoned && !r.balls ? 'Left before the first ball' : `${num(r.runs, 0)}/${num(r.wkts, 0)} off ${ballsText(num(r.balls, 0))}${r.abandoned ? ' (left early)' : ''}`),
      headline: r => `${num(r.runs, 0)}/${num(r.wkts, 0)}`, subline: r => `off ${ballsText(num(r.balls, 0))}${r.abandoned ? ', left early' : ''}`,
      context: r => [r.venueLabel, r.bowlerName].filter(Boolean).join(DOT),
      result: r => `${num(r.runs, 0)} for ${num(r.wkts, 0)} off ${ballsText(num(r.balls, 0))}`,
      // the strip as one sentence for a screen reader (the squares and digits are hidden from it)
      stripText: r => { const bs = (r.log || []).map(ball), n = v => bs.filter(x => !x.wicket && x.runs === v).length, w = bs.filter(x => x.wicket).length, pl = (k, s) => `${k} ${s}${k === 1 ? '' : s === 'six' ? 'es' : 's'}`;
        return `${pl(bs.length, 'ball')}: ${pl(n(4), 'four')}, ${pl(n(6), 'six')}, ${pl(w, 'wicket')}`; },
      strip: r => (r.log || []).map(b => { const x = ball(b); return x.wicket ? (x.runs ? 'W' + x.runs : 'W') : x.runs === 0 ? '.' : String(b); }).join(' '),
      check(r) {
        const why = [], R = this.rules;
        if (!(num(r.balls, -1) >= 0 && r.balls <= R.balls)) why.push('balls out of range');
        if (!(num(r.wkts, -1) >= 0 && r.wkts <= R.wickets)) why.push('wickets out of range');
        if (!(num(r.runs, -1) >= 0 && r.runs <= num(r.balls, 0) * 7)) why.push('more runs than the balls allow');
        if (Array.isArray(r.log)) { const bs = r.log.map(ball), runs = bs.reduce((t, x) => t + x.runs, 0), w = bs.filter(x => x.wicket).length;
          if (bs.some(x => !(x.runs >= 0) || x.runs > 12)) why.push('a ball in the log is not a score');
          if (runs !== num(r.runs, -1) || w !== num(r.wkts, -1) || r.log.length !== num(r.balls, -1)) why.push('the ball log does not match the score'); }
        if (!r.abandoned && num(r.wkts, 0) < R.wickets && num(r.balls, 0) < R.balls) why.push('the innings is not finished');
        return why;
      },
      minSeconds: r => num(r.balls, 0) * 4,
      // a day on the stats calendar: an innings has no win or loss, so a day is played or left early
      dayState: r => (r.abandoned ? 'left' : 'played'), hasWins: false,
    },

    // ---- Scout Smash: tennis. Daily Tiebreak = first to 7, win by 2, against today's opponent on today's surface ----
    smash: {
      id: 'smash', name: 'Scout Smash', sport: 'tennis', mode: 'Tiebreak', path: '/smash/', liveUrl: 'https://scout-smash.vercel.app/',
      launch: '2026-10-20', pickSalt: 'smash-daily-', seedSalt: 'seed-',   // keeps the picks and seeds Smash already uses
      rules: { to: 7, by: 2 },
      daily: { pools: [{ from: '2026-10-20', pool: ['dusty', 'borg', 'martina', 'chomp', 'pete', 'steffi'], surfaces: ['hard', 'clay', 'grass'] },
                       { from: '2026-10-26', pool: ['dusty', 'borg', 'martina', 'chomp', 'pete', 'steffi', 'furry', 'chewitt'], surfaces: ['hard', 'clay', 'grass'] }] },
      cast: { dusty: 'Tim Henmunch', borg: 'Bjorn Boing', martina: 'Martina Netratilova', chomp: 'Novak Jogovic', pete: 'Pete Hopras', steffi: 'Steffi Grass', furry: 'Andy Furry', chewitt: 'Lleyton Chewitt' },
      places: { grass: { label: 'Grass', city: 'London SW19' }, hard: { label: 'Hard court', city: 'Melbourne' }, clay: { label: 'Clay', city: 'Paris' } },
      // today's challenge from the daily pick (same maths as Smash daily.js)
      describe(P) { const d = datedPool(this.daily.pools, P.key), opp = d.pool[P.h % d.pool.length], surface = d.surfaces[(P.h >>> 8) % d.surfaces.length], pl = this.places[surface];
        return { opp, surface, firstServer: (P.h >>> 16) & 1, headline: this.cast[opp], context: pl.label + DOT + pl.city, label: 'Daily Tiebreak' }; },
      cta: 'Walk on court', tagline: 'Same opponent for every player today',
      divisions: HELPER_DIVISIONS, division: helperDivision,
      // record: { key, no, opp, oppName, surface, surfaceLabel, won, score: [you, them], log: [0 = your point, 1 = theirs], helper, racquet, strings, stats }
      rankKey(r) {
        if (r.abandoned && !(r.log && r.log.length)) return 0;
        const s = r.score || [0, 0], errors = Math.min(999, num(r.stats && r.stats.errors, 0));
        return (r.won && !r.abandoned ? 1 : 0) * 1e6 + (num(s[0], 0) - num(s[1], 0) + 100) * 1e3 + (999 - errors); // a go left early is never a win
      },
      summary: r => (r.abandoned ? (r.log && r.log.length ? `Left early at ${(r.score || [0, 0]).join('-')}` : 'Left before the first point') : `${r.won ? 'Won' : 'Lost'} ${(r.score || [0, 0]).join('-')}`),
      headline: r => `${r.abandoned ? 'Left at' : r.won ? 'Won' : 'Lost'} ${(r.score || [0, 0]).join('-')}`, subline: r => (r.abandoned ? 'Counts as it stood' : r.won ? 'Tiebreak won' : 'Tiebreak lost'),
      context: r => [r.oppName, r.surfaceLabel].filter(Boolean).join(DOT),
      result: r => `${r.abandoned ? 'Left early at' : r.won ? 'Won' : 'Lost'} ${(r.score || [0, 0]).join('-')}${r.helper ? DOT + 'helper ' + r.helper : ''}`,
      strip: r => squares(r.log, 6),
      stripText: r => { const l = r.log || []; return `Scout won ${l.filter(x => x === 0).length} of ${l.length} points`; },
      check(r) {
        const why = [], s = r.score, log = r.log;
        if (!Array.isArray(s) || s.length !== 2 || !s.every(x => Number.isInteger(x) && x >= 0 && x <= 60)) return ['bad score'];
        if (Array.isArray(log)) { const a = log.filter(x => x === 0).length, b = log.filter(x => x === 1).length;
          if (a !== s[0] || b !== s[1] || a + b !== log.length) why.push('the point log does not match the score'); }
        if (!r.abandoned) { const hi = Math.max(...s), lo = Math.min(...s);
          if (hi < this.rules.to || hi - lo < this.rules.by || (hi > this.rules.to && hi - lo !== this.rules.by)) why.push('not a finished tiebreak');
          if (!!r.won !== s[0] > s[1]) why.push('the winner does not match the score'); }
        return why;
      },
      minSeconds: r => (r.log ? r.log.length : 0) * 4,
      dayState: r => (r.abandoned ? 'left' : r.won ? 'won' : 'lost'), hasWins: true,
    },

    // ---- Scout Golf: swipe-and-strike golf (short full-course holes). Daily Round = 3 holes picked by the date, the same sky and wind for every golfer ----
    golf: {
      id: 'golf', name: 'Scout Golf', sport: 'golf', mode: 'Round', path: '/golf/', liveUrl: '',
      launch: '2026-10-26',
      rules: { holes: 3, capOver: 4 },   // a hole ends at par + 4 strokes (picked up)
      // the 10 hole ids in golf/holes.js, easiest first; the round takes one from each band. Append a new dated pool to change it.
      daily: { pools: [{ from: '2026-10-26', bands: [['tee-time', 'dog-leg-daisy', 'bank-job'], ['the-moat', 'sand-alley', 'hill-climb', 'the-copse'], ['island-green', 'switchback', 'grand-final']],
        pars: { 'tee-time': 3, 'dog-leg-daisy': 4, 'bank-job': 3, 'the-moat': 4, 'sand-alley': 4, 'hill-climb': 4, 'the-copse': 3, 'island-green': 3, 'switchback': 5, 'grand-final': 5 } }] },
      times: { dawn: 'Dawn', midday: 'Midday', golden: 'Golden hour', dusk: 'Dusk' },
      weathers: { clear: ['Clear', 2, 7], overcast: ['Overcast', 4, 10], rain: ['Rain', 8, 14], wind: ['Windy', 16, 24], fog: ['Fog', 0, 3] },
      // the sky of the day (same maths as artmock-a2/presets.js pickForDay): time, weather, wind mph and the direction it blows to (degrees)
      sky(key) {
        const C = typeof module !== 'undefined' ? require('./mm-studios-core.js') : root.MMStudios, r = C.rng(C.hash('golf-sky:' + key));
        const pick = w => { let x = r() * w.reduce((a, b) => a + b[1], 0); for (const [k, v] of w) { if ((x -= v) < 0) return k; } return w[0][0]; };
        const time = pick([['dawn', 2], ['midday', 4], ['golden', 3], ['dusk', 1]]);
        const weather = pick([['clear', 5], ['overcast', 2], ['wind', 2], ['rain', 1.2], ['fog', time === 'dawn' ? 2.5 : 0.6]]);
        const W = this.weathers[weather], mph = Math.round(W[1] + r() * (W[2] - W[1])), dir = Math.round(r() * 360);
        return { time, weather, mph, dir };
      },
      // the wind on the course plane in m/s (x right, y up the course); dir is the way it blows, 0 = up the course
      windVec(sky) { const ms = sky.mph * 0.44704, a = sky.dir * Math.PI / 180; return [Math.round(Math.sin(a) * ms * 1000) / 1000, Math.round(Math.cos(a) * ms * 1000) / 1000]; },
      describe(P) { const d = datedPool(this.daily.pools, P.key), holes = d.bands.map((b, i) => b[(P.h >>> (i * 8)) % b.length]), sky = this.sky(P.key);
        const par = holes.reduce((t, h) => t + d.pars[h], 0);
        return { holes, pars: holes.map(h => d.pars[h]), par, sky, wind: this.windVec(sky), headline: `3 holes, par ${par}`, context: `${this.times[sky.time]}${DOT}${this.weathers[sky.weather][0]}${DOT}${sky.mph} mph wind`, label: 'Daily Round' }; },
      cta: 'Walk to the tee', tagline: 'Same holes and wind for every golfer today',
      // record: { key, no, holes: [ids], pars: [n], strokes: [n per hole], putts: [n per hole], total, par, toPar, puttsTotal, shots: { lob: n, punch: n, ... }, skyLabel, log: [[stroke inputs] per hole] }
      // fewest strokes to par first; equal: fewer putts (the better ball striker)
      rankKey(r) { if (r.abandoned && !(r.strokes && r.strokes.length)) return 0; const t = num(r.total, 99), pu = Math.min(99, num(r.puttsTotal, 99));
        return (r.abandoned ? 0 : 1) * 1e7 + Math.max(0, 200 - t + num(r.par, 0)) * 1e4 + (99 - pu) * 10; },
      toParText: n => (n === 0 ? 'level par' : n < 0 ? `${-n} under par` : `${n} over par`),
      summary(r) { return r.abandoned && !(r.strokes && r.strokes.length) ? 'Left before the first hole' : `${num(r.total, 0)} stroke${num(r.total, 0) === 1 ? '' : 's'}, ${this.toParText(num(r.toPar, 0))}${r.abandoned ? ' (left early)' : ''}`; },
      headline: r => { const n = num(r.toPar, 0); return n === 0 ? 'E' : n < 0 ? String(n) : '+' + n; },
      subline(r) { return `${num(r.total, 0)} stroke${num(r.total, 0) === 1 ? '' : 's'}${DOT}${num(r.puttsTotal, 0)} putt${num(r.puttsTotal, 0) === 1 ? '' : 's'}${r.abandoned ? ', left early' : ''}`; },
      shotsText(r) { const s = r.shots || {}, k = Object.keys(s).filter(x => s[x] > 0).sort((a, b) => s[b] - s[a] || (a < b ? -1 : 1)); return k.length ? 'Shots: ' + k.map(x => `${s[x]} ${x}`).join(', ') : ''; },
      context: r => [r.skyLabel].filter(Boolean).join(DOT),
      result(r) { return `${num(r.total, 0)} stroke${num(r.total, 0) === 1 ? '' : 's'} (${this.toParText(num(r.toPar, 0))}), ${num(r.puttsTotal, 0)} putt${num(r.puttsTotal, 0) === 1 ? '' : 's'}`; },
      // per hole: eagle or better, birdie, par, bogey, double bogey or worse. Plain geometric glyphs: the share text allows no emoji.
      glyph: d => (d <= -2 ? '\u25CE' : d === -1 ? '\u25CF' : d === 0 ? '\u25CB' : d === 1 ? '\u25A1' : '\u25A0'),
      strip(r) { const g = (r.strokes || []).map((s, i) => this.glyph(s - num((r.pars || [])[i], s))).join(' '), t = this.shotsText(r); return t ? g + '\n' + t : g; },
      stripText(r) { return (r.strokes || []).map((s, i) => `hole ${i + 1}: ${s} on a par ${(r.pars || [])[i]}`).join(', '); },
      check(r) {
        const why = [], st = r.strokes, pars = r.pars;
        if (!Array.isArray(st) || !Array.isArray(pars) || st.length !== pars.length || st.length > this.rules.holes) return ['bad scorecard'];
        if (!st.every((s, i) => Number.isInteger(s) && s >= 1 && s <= pars[i] + this.rules.capOver)) why.push('a hole score is out of range');
        const total = st.reduce((a, b) => a + b, 0), par = pars.reduce((a, b) => a + b, 0);
        if (num(r.total, -1) !== total) why.push('the total does not match the holes');
        if (!r.abandoned && st.length !== this.rules.holes) why.push('the round is not finished');
        if (!r.abandoned && num(r.toPar, 99) !== total - par) why.push('the score to par does not match');
        if (Array.isArray(r.putts) && (r.putts.length !== st.length || r.putts.reduce((a, b) => a + b, 0) !== num(r.puttsTotal, -1) || r.putts.some((p, i) => !Number.isInteger(p) || p < 0 || p > st[i]))) why.push('the putts do not add up');
        return why;
      },
      minSeconds: r => (r.strokes || []).reduce((a, b) => a + b, 0) * 2,
      dayState: r => (r.abandoned ? 'left' : 'played'), hasWins: false,
    },
  };

  // ---- Scout Swing (golf-v3): 3D swipe golf. Daily Round = one par 3, one par 4 and one par 5 from the day's hole pool, the same
  // sky and wind for every golfer. The holes, pools and sky live in golf-v3/rules.js and holes.js (the replay runs those files), so
  // describe() reads them when they are loaded (Node, or the game page); a page without them gets the plain headline.
  // It keeps the Scout Golf scorecard, so the rank, strip and share functions are Scout Golf's.
  GAMES.golf3 = Object.assign({}, GAMES.golf, {
    id: 'golf3', name: 'Scout Swing', sport: 'golf', mode: 'Round', path: '/golf-v3/', liveUrl: '',
    launch: '2026-10-27',              // Daily #1 (changing it later renumbers every daily)
    rules: { holes: 3, capOver: 4 },   // a hole ends at par + 4 strokes (picked up), as golf-v3/rules.js stroke()
    daily: { note: 'the dated hole pools are golf-v3/holes.js POOLS (all 27 holes from launch; a later pool is appended with its own date)' },
    times: { dawn: 'Dawn', midday: 'Midday', golden: 'Golden hour', dusk: 'Dusk' },
    weathers: { clear: 'Clear', overcast: 'Overcast', rain: 'Rain', wind: 'Windy', fog: 'Fog' },
    rulesFile() { try { return typeof module !== 'undefined' ? require('../golf-v3/rules.js') : root.GolfRules || null; } catch (e) { return null; } },
    holesFile() { try { return typeof module !== 'undefined' ? require('../golf-v3/holes.js') : root.GolfHoles || null; } catch (e) { return null; } },
    describe(P) { const RU = this.rulesFile(), HO = this.holesFile();
      if (!RU || !HO) return { headline: '3 holes', context: 'Par 3, par 4, par 5', label: 'Daily Round' };
      const R = RU.round(P.key, 'daily'), pars = R.holes.map(id => HO.hole(id).par), par = pars.reduce((a, b) => a + b, 0), sky = R.sky;
      return { holes: R.holes, pars, par, sky, headline: `3 holes, par ${par}`, context: `${this.times[sky.time]}${DOT}${this.weathers[sky.weather]}${DOT}${sky.mph} mph wind`, label: 'Daily Round' }; },
    cta: 'Tee off', tagline: 'Same holes and wind for every golfer today',
    // record: { key, no, mode: 'daily', holes: [ids], pars: [n], strokes: [n per hole], putts: [n per hole], total, par, toPar, puttsTotal, skyLabel, precision }
    check(r) {
      const why = GAMES.golf.check.call(this, r); if (why.length && why[0] === 'bad scorecard') return why;
      if (!Array.isArray(r.holes) || r.holes.length < r.strokes.length || !r.holes.every(h => typeof h === 'string')) why.push('bad hole list');
      const HO = this.holesFile(); if (HO && Array.isArray(r.holes) && r.holes.slice(0, r.pars.length).some((id, i) => { try { return HO.hole(id).par !== r.pars[i]; } catch (e) { return true; } })) why.push('the pars do not match the holes');
      if (r.mode != null && r.mode !== 'daily') why.push('only the Daily Round is ranked');
      return why;
    },
  });

  const list = () => Object.values(GAMES);
  const get = id => { const g = GAMES[id]; if (!g) throw new Error('unknown game: ' + id); return g; };
  const today = (id, key) => { const g = get(id), C = typeof module !== 'undefined' ? require('./mm-studios-core.js') : root.MMStudios, P = C.daily(id).pick(key || C.dateKey()); return Object.assign({ game: id, key: P.key, no: P.no, seed: P.seed }, g.describe(P)); };
  const divisionOf = (id, rec) => { const g = get(id); return g.divisions ? g.division(rec) : null; };

  const API = { GAMES, list, get, divisionOf, today, datedPool, HELPER_DIVISIONS };
  root.MMStudiosGames = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
