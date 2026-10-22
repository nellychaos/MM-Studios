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
  };

  const list = () => Object.values(GAMES);
  const get = id => { const g = GAMES[id]; if (!g) throw new Error('unknown game: ' + id); return g; };
  const today = (id, key) => { const g = get(id), C = typeof module !== 'undefined' ? require('./mm-studios-core.js') : root.MMStudios, P = C.daily(id).pick(key || C.dateKey()); return Object.assign({ game: id, key: P.key, no: P.no, seed: P.seed }, g.describe(P)); };
  const divisionOf = (id, rec) => { const g = get(id); return g.divisions ? g.division(rec) : null; };

  const API = { GAMES, list, get, divisionOf, today, datedPool, HELPER_DIVISIONS };
  root.MMStudiosGames = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
