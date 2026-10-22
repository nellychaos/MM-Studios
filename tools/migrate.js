// npm run migrate: apply the pending migrations to DATABASE_URL (for example the Neon database, before or after a deploy).
const db = require('../api/_lib/db.js');
(async () => {
  if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL) { console.error('Set DATABASE_URL first.'); process.exit(1); }
  const applied = await db.migrate();
  console.log(applied.length ? 'Applied: ' + applied.join(', ') : 'Nothing to apply: the database is up to date.');
  console.log('Known: ' + db.migrations().map(m => m.id).join(', '));
  await db.end();
})().catch(async e => { console.error(e.message); await db.end(); process.exit(1); });
