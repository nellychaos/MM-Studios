// A database of its own for each test run. Parallel sessions shared mmstudios_test, and one run's truncate emptied another run's
// tables mid-run (the gate failed with "Sign-in token missing", 2026-10-30). Use it before db.js is required:
//   const TDB = require('../tools/testdb.js')('mmstudios_test');
//   await TDB.ready;  ...the test...  await db.end(); await TDB.drop();
// TEST_DATABASE_URL overrides: that database is used as it is and never dropped. Otherwise a new local database
// <prefix>_<pid>_<time> is made on the server of TEST_ADMIN_URL (default postgres://localhost/postgres); the API runs the migrations
// into it on its first query; and it is dropped at the end, also when the run fails or is stopped (a dropdb on exit).
const { Client } = require('pg');
const { spawnSync } = require('child_process');

module.exports = function testDb(prefix) {
  if (process.env.TEST_DATABASE_URL) {
    process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
    return { url: process.env.TEST_DATABASE_URL, own: false, ready: Promise.resolve(), drop: async () => {} };
  }
  const admin = process.env.TEST_ADMIN_URL || 'postgres://localhost/postgres', name = `${prefix}_${process.pid}_${Date.now()}`;
  const u = new URL(admin); u.pathname = '/' + name; const url = u.toString();
  process.env.DATABASE_URL = url;
  const sql = async q => { const c = new Client({ connectionString: admin }); await c.connect(); try { await c.query(q); } finally { await c.end(); } };
  let dropped = false;
  const dropSync = () => { if (dropped) return; dropped = true; spawnSync('dropdb', ['--if-exists', '--force', `--maintenance-db=${admin}`, name], { stdio: 'ignore' }); };
  process.on('exit', dropSync);
  for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => { dropSync(); process.exit(130); });
  return {
    url, name, own: true,
    ready: sql(`create database "${name}"`),
    drop: async () => { if (dropped) return; dropped = true; await sql(`drop database if exists "${name}" with (force)`); }
  };
};
