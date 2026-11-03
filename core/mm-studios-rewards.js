// mm-studios-rewards: the cross-game rewards (docs/systems-design.md section 2.2 and 5b, REWARDS.md): one player level from
// experience points in every game, kit bags (earned only, odds shown, no duplicates: a duplicate turns into thread), thread that
// buys a chosen item, and equipment with small, capped stat upgrades. Plain JS, no DOM. Browser global: window.MMStudiosRewards.
// Node: require('./mm-studios-rewards.js'). The server (api/_lib/rewards.js) uses the same tables, pool, odds, roll and prices.
// Nothing can be bought with money and nothing can be traded: there is no price in money anywhere in this file.
(function (root) {
  const VERSION = '0.1.0', KEY = 'mms.rewards', OUTBOX = 'mms.rewards.outbox';
  const isNode = typeof module !== 'undefined' && module.exports;
  const coreOf = () => (isNode ? require('./mm-studios-core.js') : root.MMStudios);

  // ---- layer 1: experience points (section 2.2). The server sets every amount; a game only says what happened ----
  const XP = {
    daily: 100, dailyPct: 100,                                           // the Daily, first go: 100, plus up to 100 by percentile
    mult: { beginner: 1, amateur: 1.1, pro: 1.25, elite: 1.5 },          // the assist level on the Daily
    streakPerDay: 10, streakMax: 100,                                     // once a day, with the first Daily of the day
    goal: 30, goalsPerDay: 3,
    event: 50, eventsPerWeek: 3, eventWin: 150,                           // per game and week
    star: 50, starsPerDay: 24,
    ach: { 1: 100, 2: 250, 3: 500 }, achPerDay: 6,                        // tier 1 most, 2 a secret or a hard one, 3 the rare ones
    challengeSent: 25, challengeBeat: 50,                                 // sent one that someone answers; beat one
    practice: 5, practicePerDay: 10,                                      // 5 a round, up to 50 a day
  };
  // the stored helper value keeps its old id in every record (section 1.1); this reads any of the names as a level
  const LEVEL_OF = { coach: 'beginner', beginner: 'beginner', hints: 'amateur', amateur: 'amateur', intermediate: 'amateur',
    light: 'pro', pro: 'pro', advanced: 'pro', off: 'elite', elite: 'elite' };
  const LEVEL_NAMES = { beginner: 'Beginner', amateur: 'Amateur', pro: 'Pro', elite: 'Elite' };
  const levelOf = helper => LEVEL_OF[String(helper || '').toLowerCase()] || 'beginner'; // no level (Swing today: every aid on) = Beginner
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const dailyXp = (percentile, helper) => Math.round((XP.daily + clamp(Math.round(+percentile || 0), 0, XP.dailyPct)) * XP.mult[levelOf(helper)]);
  const streakXp = streak => clamp((streak | 0) * XP.streakPerDay, 0, XP.streakMax);

  // ---- the level curve: steep at first, flat later. Level 2 at about one Daily, level 10 in about a week of daily play,
  // level 30 in about two months. The step to level L+1 costs 150 + 30 x (L - 1), at most 1000 ----
  const MAX_LEVEL = 99;
  const levelCost = L => Math.min(1000, 150 + 30 * (L - 1));
  function level(xp) {
    let L = 1, left = Math.max(0, xp | 0);
    while (L < MAX_LEVEL && left >= levelCost(L)) { left -= levelCost(L); L++; }
    return { level: L, into: left, need: L < MAX_LEVEL ? levelCost(L) : 0, xp: Math.max(0, xp | 0) };
  }
  const xpAt = L => { let t = 0; for (let i = 1; i < L; i++) t += levelCost(i); return t; };

  // ---- layer 2: kit bags. The odds are shown on every bag before it opens ----
  const RARITY = ['common', 'rare', 'epic', 'legend'];
  const RARITY_NAMES = { common: 'Common', rare: 'Rare', epic: 'Epic', legend: 'Legend' };
  const ODDS = { common: 0.7, rare: 0.22, epic: 0.065, legend: 0.015 };
  const BAG_SIZE = 3;
  const DUP_THREAD = { common: 10, rare: 25, epic: 60, legend: 150 };     // a duplicate turns into this much thread
  const PRICE = { common: 60, rare: 150, epic: 360, legend: 900 };          // thread for a chosen item (never money)
  const LEVEL_THREAD = 20;                                                  // each level-up also gives thread
  const WEEK_DAYS = 5;                                                       // the weekly bag: Dailies on 5 days of a week
  const STREAK_BAGS = [7, 30];                                               // a 7-day and a 30-day streak (then each 30 more)
  const BAG_NAMES = { lvl: 'Level-up kit bag', week: 'Weekly kit bag', streak: 'Streak kit bag' };

  // ---- layer 3: equipment upgrades (section 5b). Small and capped: about +1 percent a step, 5 steps, about +5 percent per stat ----
  const MAX_STEP = 5, STEP_COST = [40, 60, 80, 100, 120];  // thread for steps 1 to 5 (400 for a full stat)
  // each slot's stats: what a step does in the sim (the game's own unit), and the words for the locker
  const STATS = {
    racquet: { power: { name: 'Power', text: 'Head speed', per: 0.01 }, control: { name: 'Control', text: 'Less scatter', per: 0.01 }, sweet: { name: 'Sweet spot', text: 'A cleaner contact', per: 0.01 } },
    bat: { power: { name: 'Power', text: 'Exit speed', per: 0.01 }, sweet: { name: 'Sweet spot', text: 'A bigger middle', per: 0.01 }, pickup: { name: 'Pick-up', text: 'A quicker swing', per: 0.01 } },
    clubs: { dist: { name: 'Distance', text: 'Ball speed', per: 0.006 }, forg: { name: 'Forgiveness', text: 'Off-centre strikes', per: 0.01 } },
  };

  // ---- the item pool: built to grow. To add a racquet, bat, club set or boots: one entry here (equipment needs its sim id in
  // `equip` and its slot in STATS). Kit, colours and celebrations map to a game's own locker unlock (`unlock`), so the game wears
  // them as it does today. Prestige items (titles for a tour win, event prizes, achievement rewards) stay out of the bags. ----
  const I = (id, game, cat, slot, name, rarity, more) => Object.assign({ id, game, cat, slot, name, rarity }, more || {});
  const POOL = [
    // equipment. start: every player owns it from the start, so a bag never holds it, and its upgrades are open to everyone
    I('smash.racquet.carrot100', 'smash', 'equipment', 'racquet', 'Cabbagehead Speed MP 100', 'common', { start: true, equip: 'carrot100' }),
    I('smash.racquet.prohop97', 'smash', 'equipment', 'racquet', 'Wilsnout Pro Stalk 97', 'common', { start: true, equip: 'prohop97' }),
    I('smash.racquet.burrow100', 'smash', 'equipment', 'racquet', 'Rabbolat Pure Hare-o 100', 'common', { start: true, equip: 'burrow100' }),
    I('smash.racquet.ears110', 'smash', 'equipment', 'racquet', 'Prance Hyper Nibbler 110', 'common', { start: true, equip: 'ears110' }),
    I('sixes.bat.hopaburra', 'sixes', 'equipment', 'bat', 'Kookalaugha Kahuna Carrot', 'common', { start: true, equip: 'hopaburra' }),
    I('sixes.bat.greynibbles', 'sixes', 'equipment', 'bat', 'Gray-Nuzzles Scoop Thump', 'common', { start: true, equip: 'greynibbles' }),
    I('sixes.bat.mrb', 'sixes', 'equipment', 'bat', 'MRB Big Dig', 'common', { start: true, equip: 'mrb' }),
    I('swing.clubs.starter', 'swing', 'equipment', 'clubs', 'Starter set', 'common', { start: true, equip: 'starter' }),
    I('swing.clubs.tour-blade', 'swing', 'equipment', 'clubs', 'Tour Blade set', 'rare', { equip: 'tour-blade' }),
    // Gold Forged carries +25 percent forgiveness in golf-v3/sim.js, over the 5 percent cap of section 5b: practice and the
    // Weekend 9 only until Nelson decides (REWARDS.md, open question 1). The server rejects it on a ranked record.
    I('swing.clubs.gold-forged', 'swing', 'equipment', 'clubs', 'Gold Forged set', 'legend', { equip: 'gold-forged', ranked: false }),
    // Scout's kit in Smash (smash/progress.js UNLOCKS)
    I('smash.head.bucket', 'smash', 'kit', 'head', 'Bucket hat', 'common', { unlock: 'bucket' }),
    I('smash.head.capback', 'smash', 'kit', 'head', 'Backwards cap', 'common', { unlock: 'capback' }),
    I('smash.head.headband', 'smash', 'kit', 'head', 'Headband', 'common', { unlock: 'headband' }),
    I('smash.head.visor', 'smash', 'kit', 'head', 'Visor', 'common', { unlock: 'visor' }),
    I('smash.head.cap', 'smash', 'kit', 'head', 'Cap', 'common', { unlock: 'cap' }),
    I('smash.head.beanie', 'smash', 'kit', 'head', 'Woolly hat', 'common', { unlock: 'beanie' }),
    I('smash.head.scrunchie', 'smash', 'kit', 'head', 'Scrunchie', 'common', { unlock: 'scrunchie' }),
    I('smash.wrists.wristbands', 'smash', 'kit', 'wrists', 'Wristbands', 'common', { unlock: 'wristbands' }),
    I('smash.colours.cream', 'smash', 'colours', 'colours', 'Cream and brown', 'rare', { unlock: 'cream' }),
    I('smash.colours.green', 'smash', 'colours', 'colours', 'Court green', 'rare', { unlock: 'green' }),
    I('smash.celebrate.salute', 'smash', 'celebration', 'celebrate', 'Volley salute', 'rare', { unlock: 'salute' }),
    I('smash.celebrate.hops', 'smash', 'celebration', 'celebrate', 'Hop, hop, hop', 'epic', { unlock: 'hops' }),
    I('smash.celebrate.shadowfh', 'smash', 'celebration', 'celebrate', 'Shadow forehand', 'epic', { unlock: 'shadowfh' }),
    // Scout's kit in Sixes (sixes/prototype/src/progress.js UNLOCKS)
    I('sixes.head.head_bucket', 'sixes', 'kit', 'head', 'Sun hat', 'common', { unlock: 'head_bucket' }),
    I('sixes.head.head_scrunchie', 'sixes', 'kit', 'head', 'Ear scrunchie', 'common', { unlock: 'head_scrunchie' }),
    I('sixes.head.head_dust', 'sixes', 'kit', 'head', 'Dust hat', 'common', { unlock: 'head_dust' }),
    I('sixes.head.head_baggy', 'sixes', 'kit', 'head', 'Baggy green', 'common', { unlock: 'head_baggy' }),
    I('sixes.head.head_maroon', 'sixes', 'kit', 'head', 'Maroon cap', 'common', { unlock: 'head_maroon' }),
    I('sixes.wrists.wrist_white', 'sixes', 'kit', 'wrists', 'White sweatbands', 'common', { unlock: 'wrist_white' }),
    I('sixes.colours.col_whites', 'sixes', 'colours', 'colours', 'Test whites', 'rare', { unlock: 'col_whites' }),
    I('sixes.colours.col_green', 'sixes', 'colours', 'colours', 'Pitch green', 'rare', { unlock: 'col_green' }),
    I('sixes.celebrate.cel_jump', 'sixes', 'celebration', 'celebrate', 'The leap', 'rare', { unlock: 'cel_jump' }),
    I('sixes.celebrate.cel_fist', 'sixes', 'celebration', 'celebrate', 'Fist pump', 'epic', { unlock: 'cel_fist' }),
    I('sixes.celebrate.cel_drive', 'sixes', 'celebration', 'celebrate', 'Shadow drive', 'epic', { unlock: 'cel_drive' }),
    // MM Studios titles: one for the player, shown with the level in every game and on the hub
    I('studio.title.regular', 'studio', 'title', 'title', 'Daily regular', 'common'),
    I('studio.title.earlybird', 'studio', 'title', 'title', 'First to the nets', 'common'),
    I('studio.title.allweather', 'studio', 'title', 'title', 'All-weather player', 'common'),
    I('studio.title.threeway', 'studio', 'title', 'title', 'Three-sport rabbit', 'rare'),
    I('studio.title.middle', 'studio', 'title', 'title', 'Finder of middles', 'rare'),
    I('studio.title.collector', 'studio', 'title', 'title', 'Kit bag collector', 'epic'),
    I('studio.title.ears', 'studio', 'title', 'title', 'Golden ears', 'epic'),
    I('studio.title.allrounder', 'studio', 'title', 'title', 'MM Studios all-rounder', 'legend'),
  ];
  const BY_ID = Object.fromEntries(POOL.map(x => [x.id, x]));
  const item = id => BY_ID[id] || null;
  const isStart = id => !!(BY_ID[id] && BY_ID[id].start);
  const bagPool = () => POOL.filter(x => !x.start);
  const startItem = (game, slot) => POOL.find(x => x.game === game && x.slot === slot && x.start) || null;

  // ---- the roll: 3 items, a tier each by the odds, an item not yet owned and not already in this bag. When a tier has no
  // item left, that slot is a duplicate and turns into the tier's thread. rand() is any 0..1 source: the server's crypto, a test's seed ----
  function tierOf(u) { let a = 0; for (const r of RARITY) { a += ODDS[r]; if (u < a) return r; } return 'common'; }
  function roll(rand, owned) {
    const have = new Set(owned || []), out = [];
    for (let i = 0; i < BAG_SIZE; i++) {
      const tier = tierOf(rand()), left = bagPool().filter(x => x.rarity === tier && !have.has(x.id));
      if (!left.length) { out.push({ dup: true, rarity: tier, thread: DUP_THREAD[tier] }); continue; }
      const x = left[Math.min(left.length - 1, Math.floor(rand() * left.length))]; have.add(x.id); out.push({ id: x.id, rarity: tier });
    }
    return out;
  }
  // mulberry32, as the sims use, for a repeatable roll on a device with no API and in tests
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---- upgrades: the levels of one item (only its slot's stats, each 0..MAX_STEP), the next step's cost, and the sim mods ----
  function cleanUp(id, up) {
    const x = item(id), S = x && STATS[x.slot], out = {}; if (!S || !up || typeof up !== 'object') return out;
    for (const k in S) { const n = up[k] | 0; if (n > 0) out[k] = Math.min(MAX_STEP, n); }
    return out;
  }
  const upCost = n => (n >= 0 && n < MAX_STEP ? STEP_COST[n] : null);
  // what the sim gets: { stat: fraction } (Smash { power, control, sweet }, Sixes { power, sweet, pickup }, Swing { dist, forg }).
  // An empty object when nothing is upgraded, so an old record replays exactly as before
  function mods(id, up) {
    const x = item(id), S = x && STATS[x.slot], u = cleanUp(id, up), out = {}; if (!S) return out;
    for (const k in u) out[k] = Math.round(u[k] * S[k].per * 10000) / 10000;
    return out;
  }
  // the record's equipment (every ranked record and challenge carries it): { id, up }. The game passes its sim id; this finds the item
  function equipOf(game, slot, simId, up) { const x = POOL.find(p => p.game === game && p.slot === slot && p.equip === simId); return x ? { id: x.id, up: cleanUp(x.id, up) } : null; }
  // how the record's equipment reads on a board row: "Kahuna Carrot +4" (the sum of the steps)
  const equipLabel = e => { const x = e && item(e.id); if (!x) return ''; const n = Object.values(cleanUp(e.id, e.up)).reduce((a, b) => a + b, 0); return x.name + (n ? ` +${n}` : ''); };
  // the server's check of a ranked record's equipment against what the player owns. owned: { [itemId]: { up } }. Returns problems
  function checkEquip(game, e, owned) {
    if (e == null) return [];
    const x = e && item(e.id);
    if (!x || x.cat !== 'equipment' || x.game !== game) return ['unknown equipment'];
    if (x.ranked === false) return [`${x.name} is not for ranked rounds`];
    const mine = owned && owned[x.id]; if (!x.start && !mine) return ['equipment the player does not own'];
    const have = cleanUp(x.id, mine && mine.up), want = e.up && typeof e.up === 'object' ? e.up : {};
    for (const k in want) { if (!(STATS[x.slot] || {})[k]) return ['an unknown upgrade']; if ((want[k] | 0) > (have[k] || 0) || (want[k] | 0) < 0) return ['an upgrade the player does not own']; }
    return [];
  }

  // ---- the grants: every amount of experience points has a key, so a grant counts once on any device and on the server.
  // A game reports what happened (report()); this turns it into a grant key and its points. The server sets the points again
  // from its own rules (api/_lib/rewards.js), so a device cannot pick its own amount. ----
  // daily:<game>:<day> | streak:<day> | practice:<game>:<day>:<n> | goal:<day>:<n> | event:<game>:<week>:<n> | eventwin:<game>:<week>
  // star:<game>:<stop>:<season>:<k> | ach:<game>:<id> | chsent:<code> | chbeat:<code>
  const SRC = { daily: 'daily', streak: 'streak', practice: 'practice', goal: 'goal', event: 'event', eventwin: 'event', star: 'star', ach: 'ach', chsent: 'challenge', chbeat: 'challenge' };
  const srcOf = id => SRC[String(id).split(':')[0]] || null;

  // ---- the device store: the server's answer when there is an API (the server is the authority), else the whole system on
  // the device (a static build: upgrades then work in practice and the tours only, as they do before the server inventory is live).
  // state: { v, xp, grants: { id: xp }, thread, items: { id: { at, via, up } }, bags: { id: { at, opened, items } }, equip: { game.slot: id }, title, server, rankedEquip } ----
  const blank = () => ({ v: 1, xp: 0, grants: {}, thread: 0, items: {}, bags: {}, equip: {}, title: null, server: false, rankedEquip: false, at: null });
  function readJSON(be, k, d) { try { const v = be(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  const writeJSON = (be, k, v) => { try { be(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked: the game goes on */ } };
  function browserBackend() { return (k, v) => { try { if (v === undefined) return root.localStorage.getItem(k); if (v === null) root.localStorage.removeItem(k); else root.localStorage.setItem(k, v); } catch (e) { return null; } return null; }; }

  // the bags a device with no API has earned: the same rules as the server (levels, the week of 5 Dailies, the streaks)
  function earnedBags(o) {
    const out = [], L = level(o.xp).level, C = coreOf();
    for (let n = 2; n <= L; n++) out.push({ id: 'lvl:' + n, kind: 'lvl', level: n });
    const days = [...new Set(o.days || [])].sort();
    const weeks = {}; for (const d of days) { const w = C.weekStart(d); weeks[w] = (weeks[w] || 0) + 1; }
    for (const w in weeks) if (weeks[w] >= WEEK_DAYS) out.push({ id: 'week:' + w, kind: 'week', week: w });
    let run = []; const flush = () => { for (let k = 0; k < run.length; k++) { const n = k + 1; if (STREAK_BAGS.includes(n) || (n > 30 && n % 30 === 0)) out.push({ id: `streak:${run[0]}:${n}`, kind: 'streak', days: n }); } run = []; };
    for (const d of days) { if (run.length && C.addDays(run[run.length - 1], 1) !== d) flush(); run.push(d); } flush();
    return out;
  }

  function open(o) {
    o = o || {};
    const conn = o.conn || null, be = o.backend || (conn && conn.backend) || browserBackend(), now = o.now || Date.now, rand = o.rand || Math.random;
    let S = Object.assign(blank(), readJSON(be, KEY, {}));
    const listeners = new Set(), save = () => { S.at = new Date(now()).toISOString(); writeJSON(be, KEY, S); if (root.MMStudiosProgress && root.MMStudiosProgress.rebag) root.MMStudiosProgress.rebag(); listeners.forEach(f => { try { f(R.view()); } catch (e) { /* a screen that went away */ } }); };
    const online = () => !!conn && !conn.local && !conn.noApi;
    const outbox = () => readJSON(be, OUTBOX, []) || [];
    // the device's own days with a Daily (from the core's device store), for the weekly and streak bags with no API
    const myDays = () => { try { const C = coreOf(); return C.Games.list().flatMap(g => { const st = C.localStore({ game: g.id, backend: be }); return (st.history ? st.history(400) : []).filter(r => r && r.key && !r.practice).map(r => r.key); }); } catch (e) { return []; } };
    // the server's answer replaces the device copy (the server is the authority); what the device did offline waits in the outbox
    function adopt(srv) {
      if (!srv || typeof srv !== 'object') return;
      const before = S.xp;
      S = Object.assign(S, { xp: srv.xp | 0, thread: srv.thread | 0, items: srv.items || {}, bags: srv.bags || {}, server: true, rankedEquip: !!srv.rankedEquip, recent: srv.recent || [] });
      S.gained = Math.max(0, S.xp - before);
      save();
    }
    function localGrant(id, xp) { if (S.grants[id] != null) return 0; S.grants[id] = xp; S.xp += xp; return xp; }
    // with no API: every bag the device has earned and not yet listed; a level-up also gives thread
    function localBags() {
      for (const b of earnedBags({ xp: S.xp, days: myDays() })) if (!S.bags[b.id]) { S.bags[b.id] = { at: new Date(now()).toISOString(), kind: b.kind, opened: null, items: null }; if (b.kind === 'lvl') S.thread += LEVEL_THREAD; }
    }
    const owns = id => isStart(id) || !!S.items[id];
    const R = {
      VERSION,
      state: () => S,
      view() { const lv = level(S.xp); return Object.assign({}, lv, { thread: S.thread, unopened: Object.entries(S.bags).filter(([, b]) => !b.opened).map(([id, b]) => Object.assign({ id, name: BAG_NAMES[b.kind || id.split(':')[0]] }, b)), title: S.title && item(S.title) ? item(S.title).name : null, server: S.server, rankedEquip: S.rankedEquip, gained: S.gained || 0, recent: S.recent || [] }); },
      on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      online,
      // the server's state (and the claims that waited offline); with no API the device works out its own bags
      async sync() {
        if (online()) {
          try {
            if (conn.identity) await conn.identity.ensure();
            const box = outbox(); if (box.length) { const r = await conn.request('POST', '/rewards/claim', { grants: box }); writeJSON(be, OUTBOX, []); adopt(r); return R.view(); }
            adopt(await conn.request('GET', '/rewards')); return R.view();
          } catch (e) { if (e && e.code === 'no_api') { localBags(); save(); } return R.view(); }
        }
        localBags(); save(); return R.view();
      },
      // a game says what happened: report('practice', { game }) and so on. Returns the points this device shows now
      report(type, ctx) {
        ctx = ctx || {}; const C = coreOf(), day = ctx.day || C.dateKey(), week = C.weekStart(day); let id = null, xp = 0;
        const count = pre => Object.keys(S.grants).filter(k => k.startsWith(pre)).length;
        if (type === 'daily') { id = `daily:${ctx.game}:${ctx.key || day}`; xp = dailyXp(ctx.percentile == null ? 50 : ctx.percentile, ctx.helper); }
        else if (type === 'practice') { const n = count(`practice:${ctx.game}:${day}:`) + 1; if (n > XP.practicePerDay) return 0; id = `practice:${ctx.game}:${day}:${n}`; xp = XP.practice; }
        else if (type === 'goal') { const n = ctx.n || count(`goal:${day}:`) + 1; if (n > XP.goalsPerDay) return 0; id = `goal:${day}:${n}`; xp = XP.goal; }
        else if (type === 'event') { const n = count(`event:${ctx.game}:${week}:`) + 1; if (n <= XP.eventsPerWeek) { id = `event:${ctx.game}:${week}:${n}`; xp = XP.event; }
          if (ctx.won) R.report('eventwin', { game: ctx.game, day }); if (!id) return 0; }
        else if (type === 'eventwin') { id = `eventwin:${ctx.game}:${week}`; xp = XP.eventWin; }
        else if (type === 'star') { id = `star:${ctx.game}:${ctx.stop}:${ctx.season || 1}:${ctx.k}`; xp = XP.star; }
        else if (type === 'ach') { id = `ach:${ctx.game}:${ctx.id}`; xp = XP.ach[ctx.tier] || XP.ach[1]; }
        else return 0;
        if (S.grants[id] != null) return 0;
        // the Daily, streaks and challenges the server works out by itself from its own records; the rest it takes as a claim
        if (online() || (S.server && !(conn && conn.local))) { S.grants[id] = xp; if (type !== 'daily') writeJSON(be, OUTBOX, outbox().concat([id]).slice(-200)); save(); return xp; }
        localGrant(id, xp);
        const dk = ctx.key || day; // the device's own streak, with this Daily in it
        if (type === 'daily' && S.grants['streak:' + dk] == null) { let st = 1; try { st = Math.max(1, C.studioStreak(be, dk)); } catch (e) { /* no core store */ } localGrant('streak:' + dk, streakXp(st)); }
        localBags(); save(); return xp;
      },
      // ---- bags, thread, items ----
      bags: () => Object.entries(S.bags).map(([id, b]) => Object.assign({ id, name: BAG_NAMES[b.kind || id.split(':')[0]], odds: ODDS }, b)),
      async openBag(id) {
        const b = S.bags[id]; if (!b) throw new Error('No such kit bag');
        if (b.opened) return b.items;
        if (S.server) { const r = await conn.request('POST', `/rewards/bags/${encodeURIComponent(id)}/open`, {}); adopt(r.state); return r.items; }
        const got = roll(rand, Object.keys(S.items));
        for (const g of got) { if (g.dup) S.thread += g.thread; else S.items[g.id] = { at: new Date(now()).toISOString(), via: 'bag', up: {} }; }
        b.opened = new Date(now()).toISOString(); b.items = got; save(); return got;
      },
      async buy(id) {
        const x = item(id); if (!x || x.start) throw new Error('That item is not in the locker');
        if (owns(id)) return S.items[id];
        if (S.server) { adopt(await conn.request('POST', '/rewards/buy', { item: id })); return S.items[id]; }
        if (S.thread < PRICE[x.rarity]) throw Object.assign(new Error('Not enough thread'), { code: 'thread' });
        S.thread -= PRICE[x.rarity]; S.items[id] = { at: new Date(now()).toISOString(), via: 'thread', up: {} }; save(); return S.items[id];
      },
      async upgrade(id, stat) {
        const x = item(id); if (!x || !STATS[x.slot] || !STATS[x.slot][stat]) throw new Error('That item has no such upgrade');
        if (!owns(id)) throw new Error('You do not have that item yet');
        if (S.server) { adopt(await conn.request('POST', '/rewards/upgrade', { item: id, stat })); return R.upOf(id); }
        const cur = (S.items[id] && S.items[id].up) || {}, n = cur[stat] | 0, cost = upCost(n);
        if (cost == null) throw new Error('That stat is at its best');
        if (S.thread < cost) throw Object.assign(new Error('Not enough thread'), { code: 'thread' });
        S.thread -= cost; S.items[id] = Object.assign({ at: new Date(now()).toISOString(), via: 'start' }, S.items[id] || {}, { up: Object.assign({}, cur, { [stat]: n + 1 }) }); save(); return R.upOf(id);
      },
      owns, upOf: id => cleanUp(id, S.items[id] && S.items[id].up),
      // what the player has chosen in a slot (equipment, or the MM Studios title); the game's start item when nothing is chosen
      equipped(game, slot) { const id = S.equip[game + '.' + slot]; return id && owns(id) ? id : (startItem(game, slot) || {}).id || null; },
      equip(game, slot, id) { if (id != null && (!owns(id) || !item(id) || item(id).slot !== slot)) return false; S.equip[game + '.' + slot] = id; save(); return true; },
      setTitle(id) { if (id != null && !(owns(id) && item(id) && item(id).cat === 'title')) return false; S.title = id; save(); return true; },
      // the loadout for one round: the item, its upgrade levels, the sim mods, and the record's `equip`. A ranked round uses the
      // upgrades only when the server keeps the inventory (rankedEquip); before that, and with no API, a ranked round plays the base item
      loadout(game, slot, opts) {
        opts = opts || {}; const id = opts.id && owns(opts.id) ? opts.id : R.equipped(game, slot), x = item(id); if (!x) return { id: null, up: {}, mods: {}, equip: null };
        const ranked = !!opts.ranked, base = ranked && (!S.server || !S.rankedEquip || x.ranked === false);
        const use = base ? (x.ranked === false ? startItem(game, slot) : x) : x, up = base ? {} : R.upOf(use.id);
        return { id: use.id, sim: use.equip, up, mods: mods(use.id, up), equip: { id: use.id, up }, base };
      },
      // the game's locker unlocks that a kit bag or thread gave (mapped items), for MMStudiosProgress.grant
      unlocksFor: game => POOL.filter(x => x.game === game && x.unlock && S.items[x.id]).map(x => x.unlock),
      // the locker: every item with its state, by category
      locker() {
        return POOL.map(x => Object.assign({}, x, { have: owns(x.id), up: R.upOf(x.id), price: x.start ? null : PRICE[x.rarity], stats: STATS[x.slot] && x.cat === 'equipment' ? Object.entries(STATS[x.slot]).map(([k, s]) => ({ id: k, name: s.name, text: s.text, level: R.upOf(x.id)[k] || 0, max: MAX_STEP, cost: upCost(R.upOf(x.id)[k] || 0), pct: Math.round((R.upOf(x.id)[k] || 0) * s.per * 1000) / 10 })) : null }));
      },
    };
    return R;
  }

  // one store per page, shared by the games, the core hooks and the screens
  let shared = null;
  function get(o) { if (!shared) shared = open(o); return shared; }
  // a core hook: a report from a module that has no store of its own (the progress module, the daily store)
  function report(type, ctx) { try { return shared ? shared.report(type, ctx) : 0; } catch (e) { return 0; } }
  const sync = () => (shared ? shared.sync().catch(() => null) : Promise.resolve(null));
  const unlocksFor = game => (shared ? shared.unlocksFor(game) : []);

  const API = { VERSION, KEY, OUTBOX, XP, LEVEL_OF, LEVEL_NAMES, levelOf, dailyXp, streakXp, MAX_LEVEL, levelCost, level, xpAt,
    RARITY, RARITY_NAMES, ODDS, BAG_SIZE, DUP_THREAD, PRICE, LEVEL_THREAD, WEEK_DAYS, STREAK_BAGS, BAG_NAMES, MAX_STEP, STEP_COST, STATS,
    POOL, item, isStart, bagPool, startItem, roll, rng, tierOf, cleanUp, upCost, mods, equipOf, equipLabel, checkEquip, srcOf, earnedBags,
    open, get, report, sync, unlocksFor, shared: () => shared, blank };
  root.MMStudiosRewards = API;
  if (isNode) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
