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
  // Daily rules (DEPTH.md): from rules.from the day of the week (UTC) picks the day's rule, the same for every player; a day before it
  // keeps the standard rule, so no past daily changes. week[0] is Sunday. A rule only uses what the games already play (a format,
  // a start score, the balls and wickets), so a ranked go replays on the server with the same sim.
  const weekday = key => new Date(Date.parse(key)).getUTCDay();
  function ruleOf(D, key) { const id = !key || !D || key < D.from ? 'standard' : D.week[weekday(key)]; return Object.assign({ id }, D.rules[id]); }
  // Weekly events (DEPTH.md): from events.from each Monday-to-Sunday week (UTC) has one event, in the order of the list, round and round.
  // To change the calendar, append { from: '<a future Monday>', list: [...] }; never edit an old entry (the same rule as the daily pools).
  const coreOf = () => (typeof module !== 'undefined' ? require('./mm-studios-core.js') : root.MMStudios);

  const GAMES = {
    // ---- Scout Sixes: cricket. Daily Field = 12 balls, 3 wickets, the same deliveries for every batter ----
    sixes: {
      id: 'sixes', name: 'Scout Sixes', sport: 'cricket', mode: 'Field', path: '/sixes/', liveUrl: 'https://scout-sixes.vercel.app/',
      launch: '2026-10-21',              // Daily #1 (changing it later renumbers every daily)
      rules: { balls: 12, wickets: 3 },   // the standard rule; a day's own rule is ruleOf(key)
      dailyRules: { from: '2026-11-02', week: ['lastpair', 'standard', 'lastpair', 'standard', 'blitz', 'standard', 'long'],
        rules: { standard: { name: 'Standard', text: '12 balls, 3 wickets', balls: 12, wickets: 3 },
                 lastpair: { name: 'Last pair', text: '12 balls, 1 wicket', balls: 12, wickets: 1 },
                 blitz:    { name: 'Blitz', text: '6 balls, 2 wickets', balls: 6, wickets: 2 },
                 long:     { name: 'Long handle', text: '18 balls, 3 wickets', balls: 18, wickets: 3 } } },
      ruleOf(key) { return ruleOf(this.dailyRules, key); },
      // Weekly events: a chase on one ground against one attack, as often as you like in the week; the best chase counts
      events: [{ from: '2026-11-02', list: [
        { id: 'vicarage', name: 'The Vicarage Tea Interval', ground: 'village',      attack: ['trundler', 'clubspin'], balls: 12, wickets: 3, target: 30, reward: 'ev_vicarage' },
        { id: 'calypso',  name: 'The Calypso Slogfest',      ground: 'bridgetown',   attack: ['express', 'bouncer'],   balls: 12, wickets: 3, target: 28, reward: 'ev_calypso' },
        { id: 'monsoon',  name: 'The Monsoon Mayhem',        ground: 'subcontinent', attack: ['offspin', 'mystery'],   balls: 18, wickets: 3, target: 36, reward: 'ev_monsoon' },
        { id: 'picnic',   name: 'The Pavilion Picnic',       ground: 'english',      attack: ['quick', 'trundler'],    balls: 12, wickets: 2, target: 24, reward: 'ev_picnic' },
        { id: 'barbie',   name: 'The Barbecue Bash',         ground: 'aussie',       attack: ['express'],              balls: 6,  wickets: 2, target: 16, reward: 'ev_barbie' },
        { id: 'floodlit', name: 'The Floodlit Frenzy',       ground: 'subcontinent', attack: ['quick', 'legspin'],     balls: 12, wickets: 3, target: 32, reward: 'ev_floodlit' }] },
        // from 2026-12-14 (week 7, where the first list would start again): the six weeks above, then the three new grounds (new-venues,
        // weeks 7 to 9), then the three new bowlers (sixes-cast, DEPTH.md section 6, weeks 10 to 12), then round again every 12 weeks. No earlier week changes
        { from: '2026-12-14', list: [
        { id: 'vicarage', name: 'The Vicarage Tea Interval', ground: 'village',      attack: ['trundler', 'clubspin'], balls: 12, wickets: 3, target: 30, reward: 'ev_vicarage' },
        { id: 'calypso',  name: 'The Calypso Slogfest',      ground: 'bridgetown',   attack: ['express', 'bouncer'],   balls: 12, wickets: 3, target: 28, reward: 'ev_calypso' },
        { id: 'monsoon',  name: 'The Monsoon Mayhem',        ground: 'subcontinent', attack: ['offspin', 'mystery'],   balls: 18, wickets: 3, target: 36, reward: 'ev_monsoon' },
        { id: 'picnic',   name: 'The Pavilion Picnic',       ground: 'english',      attack: ['quick', 'trundler'],    balls: 12, wickets: 2, target: 24, reward: 'ev_picnic' },
        { id: 'barbie',   name: 'The Barbecue Bash',         ground: 'aussie',       attack: ['express'],              balls: 6,  wickets: 2, target: 16, reward: 'ev_barbie' },
        { id: 'floodlit', name: 'The Floodlit Frenzy',       ground: 'subcontinent', attack: ['quick', 'legspin'],     balls: 12, wickets: 3, target: 32, reward: 'ev_floodlit' },
        { id: 'gale',       name: 'The Gale Force Gully',    ground: 'wellington',   attack: ['quick', 'trundler'],    balls: 12, wickets: 3, target: 26, reward: 'ev_gale' },
        { id: 'tablecloth', name: 'The Tablecloth Tussle',   ground: 'capetown',     attack: ['express', 'bouncer'],   balls: 12, wickets: 3, target: 24, reward: 'ev_tablecloth' },
        { id: 'altitude',   name: 'The High Altitude Hoick', ground: 'dharamsala',   attack: ['quick', 'legspin'],     balls: 12, wickets: 3, target: 30, reward: 'ev_altitude' },
        { id: 'greysky',  name: 'The Grey Sky Graft',        ground: 'english',      attack: ['swingbowler', 'trundler'], balls: 12, wickets: 2, target: 24, reward: 'ev_greysky' },
        { id: 'sightscreen', name: 'The Sightscreen Sprint',  ground: 'bridgetown',   attack: ['tearaway', 'bouncer'],  balls: 12, wickets: 3, target: 26, reward: 'ev_sightscreen' },
        { id: 'googly',   name: 'The Googly Garden Party',   ground: 'subcontinent', attack: ['wristspin', 'offspin'], balls: 18, wickets: 3, target: 34, reward: 'ev_googly' }] }],
      groundLabel: { village: 'Nether Snuffling', bridgetown: 'Bridgetown', subcontinent: 'Kolkata', english: 'London NW8', aussie: 'Melbourne', wellington: 'Wellington', capetown: 'Cape Town', dharamsala: 'Dharamsala' },
      eventText(e) { return `Chase ${e.target} off ${ballsText(e.balls)}, ${e.wickets} ${e.wickets === 1 ? 'wicket' : 'wickets'}`; },
      // an event attempt: { event (the week), runs, wkts, balls, won }. Best: a chase won, then the most balls to spare, then wickets in hand
      eventRank: (r, e) => (r.won ? 1e6 + (e.balls - num(r.balls, e.balls)) * 1e3 + (e.wickets - num(r.wkts, 0)) * 10 : num(r.runs, 0) * 10 + (e.wickets - num(r.wkts, 0))),
      eventSummary: (r, e) => (r.won ? `Chased ${e.target} with ${ballsText(e.balls - num(r.balls, 0))} to spare` : `${num(r.runs, 0)}/${num(r.wkts, 0)}, ${e.target - num(r.runs, 0)} short`),
      // Daily Field (Nelson, 2026-10-21): the date fixes the ground and a two-bowler attack, the same for every batter.
      // The player picks only the bat and the helper level. Ground keys match sixes venue3d.js; attack keys match its bowler types.
      daily: { grounds: ['kolkata', 'nw8', 'mcg'], attacks: [['quick', 'offspin'], ['express', 'legspin'], ['trundler', 'quick'], ['quick', 'legspin'], ['express', 'offspin']] },
      places: { kolkata: { label: 'Kolkata', format: 'T20' }, nw8: { label: 'London NW8', format: 'Test' }, mcg: { label: 'Melbourne', format: 'Test' } },
      // the bowlers by type, and the ground's own bowlers (sixes/prototype/src/formats.js BOWLER_PUNS and VENUE_PUNS; conformance checks it)
      cast: { machine: 'Fred Truehutch', trundler: 'Glenn McGrass', quick: 'Dale Burrow', offspin: 'Muttiah Muralitwitch', express: 'Jasprit Binkrah', legspin: 'Shane Lawn', clubspin: 'Saqlain Mustard', mystery: 'Ajantha Mendisnack', bouncer: 'Shoaib Akhtail', swingbowler: 'Pat Cummquat', tearaway: 'Kagiso Rhubarba', wristspin: 'Rashid Kale' },
      castAt: { kolkata: { offspin: 'Anil Crumble', quick: 'Wasim Hakram' }, nw8: { trundler: 'Jimmy Andersprout', quick: 'Jimmy Andersprout' }, mcg: { express: 'Curtly Ambush' } },
      bowler(type, ground) { return (this.castAt[ground] && this.castAt[ground][type]) || this.cast[type] || type; },
      describe(P) { const d = this.daily, ground = d.grounds[P.h % d.grounds.length], attack = d.attacks[(P.h >>> 8) % d.attacks.length], pl = this.places[ground];
        const rule = this.ruleOf(P.key), rules = { balls: rule.balls, wickets: rule.wickets };
        return { ground, attack, bowlers: attack.map(t => this.bowler(t, ground)).join(' and '), headline: `${rule.balls} balls, ${rule.wickets} ${rule.wickets === 1 ? 'wicket' : 'wickets'}`, context: `${pl.label} ${pl.format}`, label: 'Daily Field', rule, rules }; },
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
        const why = [], R = this.ruleOf(r.key); R.wickets = R.wickets || this.rules.wickets;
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
      rules: { to: 7, by: 2 },   // the standard rule; a day's own rule is ruleOf(key)
      // the formats are smash/config.js formats (tb5 and tb10 are daily-only); start = the score before the first point
      dailyRules: { from: '2026-11-02', week: ['sprint', 'standard', 'sprint', 'standard', 'comeback', 'standard', 'super'],
        rules: { standard: { name: 'Standard', text: 'First to 7', format: 'tiebreak', to: 7 },
                 sprint:   { name: 'Sprint', text: 'First to 5', format: 'tb5', to: 5 },
                 super:    { name: 'Super tiebreak', text: 'First to 10', format: 'tb10', to: 10 },
                 comeback: { name: 'Comeback', text: 'From 2-4 down, first to 7', format: 'tiebreak', to: 7, start: [2, 4] } } },
      ruleOf(key) { return ruleOf(this.dailyRules, key); },
      // Weekly events: one opponent, court and format, as often as you like in the week; the best result counts. nyc and carpet are
      // smash/config.js courts the daily does not use
      events: [{ from: '2026-11-02', list: [
        { id: 'pretzel',   name: 'The Pretzel Night Session',  opp: 'chewitt', surface: 'nyc',    format: 'shortset', reward: 'ev_pretzel' },
        { id: 'flatpack',  name: 'The Flatpack Indoor Classic', opp: 'steffi',  surface: 'carpet', format: 'tb10',     reward: 'ev_flatpack' },
        { id: 'lawnmower', name: 'The Lawnmower Shootout',     opp: 'pete',    surface: 'grass',  format: 'tiebreak', start: [2, 4], reward: 'ev_lawnmower' },
        { id: 'croissant', name: 'The Croissant Crawl',        opp: 'borg',    surface: 'clay',   format: 'shortset', reward: 'ev_croissant' },
        { id: 'heatwave',  name: 'The Heatwave Hustle',        opp: 'chomp',   surface: 'hard',   format: 'shortset', reward: 'ev_heatwave' },
        { id: 'raindelay', name: 'The Rain Delay Rumble',      opp: 'martina', surface: 'grass',  format: 'tb5',      reward: 'ev_raindelay' }] },
        // new-venues (2026-10-29): Monte Carlo and Tokyo join from 2026-12-14, the week the first calendar starts again (week 7 = the 7th entry)
        { from: '2026-12-14', list: [
        { id: 'pretzel',   name: 'The Pretzel Night Session',  opp: 'chewitt', surface: 'nyc',    format: 'shortset', reward: 'ev_pretzel' },
        { id: 'flatpack',  name: 'The Flatpack Indoor Classic', opp: 'steffi',  surface: 'carpet', format: 'tb10',     reward: 'ev_flatpack' },
        { id: 'lawnmower', name: 'The Lawnmower Shootout',     opp: 'pete',    surface: 'grass',  format: 'tiebreak', start: [2, 4], reward: 'ev_lawnmower' },
        { id: 'croissant', name: 'The Croissant Crawl',        opp: 'borg',    surface: 'clay',   format: 'shortset', reward: 'ev_croissant' },
        { id: 'heatwave',  name: 'The Heatwave Hustle',        opp: 'chomp',   surface: 'hard',   format: 'shortset', reward: 'ev_heatwave' },
        { id: 'raindelay', name: 'The Rain Delay Rumble',      opp: 'martina', surface: 'grass',  format: 'tb5',      reward: 'ev_raindelay' },
        { id: 'yacht',     name: 'The Yacht Rock Grind',       opp: 'furry',   surface: 'montecarlo', format: 'tb10', reward: 'ev_yacht' },
        { id: 'bento',     name: 'The Bento Box Open',         opp: 'martina', surface: 'tokyo',  format: 'shortset', reward: 'ev_bento' }] }],
      eventText(e) { const F = { tiebreak: 'First to 7', tb5: 'First to 5', tb10: 'First to 10', shortset: 'A short set' }[e.format] || e.format; return `${this.cast[e.opp]}, ${e.start ? `from ${e.start.join('-')} down, ` : ''}${F.toLowerCase()}`; },
      // an event attempt: { event (the week), won, score, sets, stats }. Best: a win, then the point margin, then the fewest errors
      eventRank: r => (r.won ? 1e6 : 0) + (num(r.margin, 0) + 100) * 1e3 + (999 - Math.min(999, num(r.stats && r.stats.errors, 0))),
      eventSummary: r => `${r.won ? 'Won' : 'Lost'} ${r.scoreText || ''}`.trim(),
      daily: { pools: [{ from: '2026-10-20', pool: ['dusty', 'borg', 'martina', 'chomp', 'pete', 'steffi'], surfaces: ['hard', 'clay', 'grass'] },
                       { from: '2026-10-26', pool: ['dusty', 'borg', 'martina', 'chomp', 'pete', 'steffi', 'furry', 'chewitt'], surfaces: ['hard', 'clay', 'grass'] }] },
      cast: { dusty: 'Tim Henmunch', borg: 'Bjorn Boing', martina: 'Martina Netratilova', chomp: 'Novak Jogovic', pete: 'Pete Hopras', steffi: 'Steffi Grass', furry: 'Andy Furry', chewitt: 'Lleyton Chewitt',
              // the depth cast (smash/config.js, DEPTH.md section 6): named here so a weekly event from a future Monday can use them
              fluffderer: 'Roger Fluffderer', nadill: 'Rafa Nadill', willyams: 'Serena Willyams', mcbunroe: 'John McBunroe', oatsaka: 'Naomi Oatsaka' },
      places: { grass: { label: 'Grass', city: 'London SW19' }, hard: { label: 'Hard court', city: 'Melbourne' }, clay: { label: 'Clay', city: 'Paris' } },
      // today's challenge from the daily pick (same maths as Smash daily.js)
      describe(P) { const d = datedPool(this.daily.pools, P.key), opp = d.pool[P.h % d.pool.length], surface = d.surfaces[(P.h >>> 8) % d.surfaces.length], pl = this.places[surface];
        return { opp, surface, firstServer: (P.h >>> 16) & 1, headline: this.cast[opp], context: pl.label + DOT + pl.city, label: 'Daily Tiebreak', rule: this.ruleOf(P.key) }; },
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
        const why = [], s = r.score, log = r.log, R = this.ruleOf(r.key), st = R.start || [0, 0]; // the log holds the points played, after the start score
        if (!Array.isArray(s) || s.length !== 2 || !s.every(x => Number.isInteger(x) && x >= 0 && x <= 60)) return ['bad score'];
        if (Array.isArray(log)) { const a = log.filter(x => x === 0).length, b = log.filter(x => x === 1).length;
          if (a + st[0] !== s[0] || b + st[1] !== s[1] || a + b !== log.length) why.push('the point log does not match the score'); }
        if (!r.abandoned) { const hi = Math.max(...s), lo = Math.min(...s), to = R.to;
          if (hi < to || hi - lo < this.rules.by || (hi > to && hi - lo !== this.rules.by)) why.push('not a finished tiebreak');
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
  // this week's event for a game (null before the calendar starts): its week (Monday), number, last day and seed, the event's own fields
  // and its text. Each attempt of the week plays the same seeds, so the server can replay any of them (api/_lib/replay)
  function event(id, key) {
    const g = get(id), C = coreOf(); key = key || C.dateKey(); if (!g.events || key < g.events[0].from) return null;
    const E = datedPool(g.events, key), week = C.weekStart(key), n = Math.round((Date.parse(week) - Date.parse(C.weekStart(g.events[0].from))) / 6048e5);
    const e = E.list[n % E.list.length];
    const seed = C.hash('event-' + id + '-' + week);
    return Object.assign({ game: id, week, no: n + 1, ends: C.addDays(week, 6), seed, firstServer: (seed >>> 16) & 1 }, e, { text: g.eventText(e) });
  }
  // the next n weeks of events from a day (the calendar in DEPTH.md and the event row's "next week")
  const events = (id, key, n) => { const C = coreOf(), out = []; let k = C.weekStart(key || C.dateKey()); for (let i = 0; i < (n || 6); i++, k = C.addDays(k, 7)) { const e = event(id, k); if (e) out.push(e); } return out; };

  const API = { GAMES, list, get, divisionOf, today, datedPool, HELPER_DIVISIONS, event, events, weekday };
  root.MMStudiosGames = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
