// Player feedback and browser error reports (core/TELEMETRY.md): POST /feedback and POST /reports/error. Migration 004.
// No IP is stored: the rate limit keys on a salted hash of the client address, kept for one day. Error reports carry no player id.
// Feedback carries the player id when the device has a token, so deleting the player deletes the feedback.
const crypto = require('crypto');

const FEEDBACK_MAX = 1000, FEEDBACK_MIN = 3, FEEDBACK_PER_HOUR = 5, ERRORS_PER_HOUR = 30;
const KEEP = { feedback: 365, error: 90 }; // days
const KINDS = ['error', 'rejection', 'resource'];

module.exports = function reports({ db, Games, auth, HttpError, bad }) {
  const salt = process.env.REPORT_SALT || crypto.createHash('sha256').update('mms-reports:' + (process.env.DATABASE_URL || process.env.POSTGRES_URL || '')).digest('hex');
  const clientKey = req => {
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.headers['x-real-ip'] || (req.socket && req.socket.remoteAddress) || '';
    return crypto.createHash('sha256').update(salt + '|' + ip).digest('hex').slice(0, 32);
  };
  const str = (v, n) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, n);
  const noQuery = s => s.replace(/(https?:\/\/[^\s?#)]*|\/[^\s?#)]*)[?#][^\s:)]*/g, '$1'); // a link or path keeps its path, never its query or hash
  const gameId = g => { if (g === 'hub' || Games.GAMES[g]) return g; throw bad('unknown_game', 'No game called ' + str(g, 20)); };
  const num = (v, lo, hi) => (typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v * 100) / 100)) : null);

  // count, then log: one more request from this client inside the hour, or a 429. Old rows go on the way
  async function limit(req, kind, perHour, message) {
    const k = clientKey(req);
    const n = await db.one(`select count(*)::int as n from report_limits where k = $1 and kind = $2 and at > now() - interval '1 hour'`, [k, kind]);
    if (n.n >= perHour) throw new HttpError(429, 'slow_down', message);
    await db.query('insert into report_limits (k, kind) values ($1, $2)', [k, kind]);
    await db.query(`delete from report_limits where at < now() - interval '1 day'`);
  }

  async function feedback(req, body) {
    const game = gameId(body.game), text = typeof body.text === 'string' ? body.text.trim().replace(/\r\n?/g, '\n') : '';
    if (text.length < FEEDBACK_MIN) throw bad('too_short', 'Write a few words first');
    if (text.length > FEEDBACK_MAX) throw bad('too_long', `Keep it under ${FEEDBACK_MAX} characters`);
    const p = await auth(req, false);
    await limit(req, 'feedback', FEEDBACK_PER_HOUR, 'Thanks. That is a lot of feedback for one hour. Try again later.');
    const d = body.device && typeof body.device === 'object' ? body.device : {};
    const device = { w: num(d.w, 0, 10000), h: num(d.h, 0, 10000), dpr: num(d.dpr, 0, 8), touch: d.touch === true, renderer: str(d.renderer, 40), quality: str(d.quality, 10), fps: num(d.fps, 0, 1000), ua: str(req.headers['user-agent'], 300) };
    await db.query('insert into feedback (game, player_id, text, screen, version, build, device) values ($1, $2, $3, $4, $5, $6, $7)',
      [game, p ? p.id : null, text, str(body.screen, 40), str(body.version, 40), str(body.build, 40), device]);
    await db.query(`delete from feedback where at < now() - interval '${KEEP.feedback} days'`);
    return { ok: true };
  }

  async function error(req, body) {
    const game = gameId(body.game), kind = KINDS.includes(body.kind) ? body.kind : 'error';
    const message = noQuery(str(body.message, 500)).trim(), stack = noQuery(str(body.stack, 4000));
    if (!message && !stack) throw bad('empty', 'The report has no message');
    await limit(req, 'error', ERRORS_PER_HOUR, 'Too many reports from this device');
    await db.query('insert into error_reports (game, kind, message, stack, source, page, build, version, ua) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)',
      [game, kind, message, stack, noQuery(str(body.source, 300)), noQuery(str(body.page, 200)), str(body.build, 40), str(body.version, 40), str(req.headers['user-agent'], 300)]);
    await db.query(`delete from error_reports where at < now() - interval '${KEEP.error} days'`);
    return { ok: true };
  }

  return {
    routes: [
      ['POST', /^feedback$/, q => feedback(q.req, q.body)],
      ['POST', /^reports\/error$/, q => error(q.req, q.body)],
    ],
    FEEDBACK_MAX, FEEDBACK_PER_HOUR, ERRORS_PER_HOUR, KEEP,
  };
};
