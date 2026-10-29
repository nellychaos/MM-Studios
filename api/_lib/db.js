// Postgres access for the MM Studios API. DATABASE_URL (Neon on Vercel, local Postgres in dev); POSTGRES_URL also works.
// Migrations: api/migrations/NNN_name.sql run once each, in order, tracked in schema_migrations. They run on the first query of
// an instance (under an advisory lock, so two cold starts never race) and with `npm run migrate`.
const fs = require('fs'), path = require('path');
const { Pool, types } = require('pg');
types.setTypeParser(1082, v => v); // a date column comes back as 'YYYY-MM-DD', never shifted by the server time zone

const DIR = path.join(__dirname, '..', 'migrations');
let pool = null, ready = null;
function getPool() {
  if (!pool) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) throw Object.assign(new Error('DATABASE_URL is not set'), { status: 503, code: 'no_database' });
    const local = /@(localhost|127\.0\.0\.1)[:/]|^postgres(ql)?:\/\/\/|^postgres(ql)?:\/\/localhost/.test(url);
    pool = new Pool({ connectionString: url, max: 3, idleTimeoutMillis: 10000, ssl: local ? false : true });
  }
  return pool;
}
const migrations = () => fs.readdirSync(DIR).filter(f => /^\d{3}_[\w-]+\.sql$/.test(f)).sort().map(f => ({ id: f.replace(/\.sql$/, ''), sql: fs.readFileSync(path.join(DIR, f), 'utf8') }));

// apply every migration that has not run yet; returns the ids it applied
async function migrate() {
  const c = await getPool().connect();
  try {
    await c.query('begin');
    await c.query('select pg_advisory_xact_lock(4207)'); // one migrator at a time
    await c.query('create table if not exists schema_migrations (id text primary key, applied_at timestamptz not null default now())');
    const done = new Set((await c.query('select id from schema_migrations')).rows.map(r => r.id)), applied = [];
    for (const m of migrations()) if (!done.has(m.id)) { await c.query(m.sql); await c.query('insert into schema_migrations (id) values ($1)', [m.id]); applied.push(m.id); }
    await c.query('commit');
    return applied;
  } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
}

async function query(text, params) {
  if (!ready) ready = migrate().catch(e => { ready = null; throw e; });
  await ready;
  return (await getPool().query(text, params)).rows;
}
const one = async (text, params) => (await query(text, params))[0] || null;
async function end() { if (pool) await pool.end(); pool = null; ready = null; }

module.exports = { query, one, end, migrate, migrations, getPool, ready: () => query("select 1") };
