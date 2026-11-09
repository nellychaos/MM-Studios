// node api/levels-test.js: the assist levels on the boards (docs/systems-design.md 1.1 and 1.2), against the real API and a Postgres
// of its own (tools/testdb.js). Results keep their stored helper ids (Coach, Hints, Light, Off); the board shows the level, one list for
// Everyone, and a Pro and Elite chip that ranks only those levels. The percentile stays inside the stored division, as before.
const TDB = require('../tools/testdb.js')('mmstudios_levels');
const M = require('../core/mm-studios-core.js'), Games = require('../core/games.js');
const db = require('./_lib/db.js');
const { server } = require('../dev.js');

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else fail++; console.log((c ? 'PASS ' : 'FAIL ') + msg); };
const T = M.dateKey();

(async () => {
  await TDB.ready; await db.query('select 1');
  await db.query('truncate players, attempts, clubs, club_members, friends, club_picks, club_joins cascade');
  const srv = server().listen(0); await new Promise(r => srv.once('listening', r));
  const base = `http://localhost:${srv.address().port}/api/v1`, device = () => M.connect({ base, backend: M.memoryBackend() });
  try {
    // ---- the names: the stored ids map to the levels, and the new ids (Swing's levels) map the same way ----
    ok(['Coach', 'Hints', 'Light', 'Off'].map(Games.levelName).join() === 'Beginner,Amateur,Pro,Elite', 'Coach, Hints, Light, Off show as Beginner, Amateur, Pro, Elite');
    ok(['beginner', 'amateur', 'pro', 'elite'].map(Games.levelName).join() === 'Beginner,Amateur,Pro,Elite', 'the new ids show the same levels');
    ok(Games.divisionOf('smash', { helper: 'Light' }) === 'pro' && Games.divisionOf('sixes', { helper: 'Hints' }) === 'assisted' && Games.divisionOf('smash', { helper: 'elite' }) === 'pro',
      'the stored division of a result does not change: Light and Off (and pro, elite) are pro, Coach and Hints assisted');
    ok(/Won 7-3 · Assist: Amateur$/.test(Games.get('smash').result({ won: true, score: [7, 3], helper: 'Hints' })), 'the Smash result line names the level: ' + Games.get('smash').result({ won: true, score: [7, 3], helper: 'Hints' }));

    // ---- the boards: four players, one at each level ----
    const g = Games.get('smash'), at = [['Bea', 'Coach', 9], ['Amy', 'Hints', 8], ['Pat', 'Light', 6], ['Eli', 'Off', 5]], me = device();
    await me.identity.ensure(); await me.identity.setHandle('Viewer');
    for (const [h, helper, n] of at) {
      const d = device(); await d.identity.ensure(); await d.identity.setHandle(h);
      const rec = { key: T, no: M.daily('smash').pick(T).no, won: true, score: [7, 7 - n > 0 ? 7 - n : 0], log: [0], helper };
      await db.query(`insert into attempts (game, day, player_id, status, division, rank_key, summary, record, submitted_at) values ('smash', $1, $2, 'verified', $3, $4, $5, $6, now())`,
        [T, d.identity.player().id, Games.divisionOf('smash', rec), 1000 + n, g.summary(rec), rec]);
    }
    const all = await me.social.board('smash', { division: 'all' }), pro = await me.social.board('smash', { division: 'pro' });
    ok(all.division === 'all' && all.rows.map(r => r.name).join() === 'Bea,Amy,Pat,Eli', 'Everyone: one list, every level ranked together by score: ' + all.rows.map(r => `${r.rank}. ${r.name}`).join(' | '));
    ok(all.rows.map(r => r.level).join() === 'Beginner,Amateur,Pro,Elite', 'each row carries the level it was played at: ' + all.rows.map(r => r.level).join(', '));
    ok(pro.rows.map(r => r.name).join() === 'Pat,Eli' && pro.rows[0].rank === 1, 'Pro and Elite ranks only those levels: an assisted score never beats a Pro one there');
    ok(JSON.stringify(all.chips) === JSON.stringify(Games.BOARD_CHIPS) && Games.BOARD_CHIPS.map(c => c.label).join() === 'Everyone,Pro and Elite', 'the board offers the chips Everyone and Pro and Elite');
    const def = await me.social.board('smash');
    ok(def.division === 'pro' || def.division === 'assisted', 'a board asked for with no division keeps the old default (the hub and live clients): ' + def.division);
    const sw = await me.social.board('swing', { division: 'all' });
    ok(!sw.chips && Array.isArray(sw.rows), 'a game with no levels yet (Swing) has no chips, and the Everyone board still works');
  } catch (e) { fail++; console.log('FAIL ' + (e.stack || e.message)); }
  srv.close(); await db.end(); await TDB.drop();
  console.log(`\n${pass} passed, ${fail} failed (assist levels on the boards)`);
  process.exit(fail ? 1 : 0);
})();
