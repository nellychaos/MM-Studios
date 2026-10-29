// Better Auth for the MM Studios platform account (core design page, 2026-10-29).
// The anonymous device player (players) stays the root. Better Auth only answers "who is this person" (Apple, Google or an
// email link) and keeps its own auth_* tables; api/_lib/accounts.js then attaches that person to the device player.
// Every piece is off until its environment variables are set, so a build with no secrets still runs (sign-in shows as unavailable).
//   BETTER_AUTH_SECRET (32+ chars) and DATABASE_URL: the account system at all
//   BETTER_AUTH_URL: the public origin, e.g. https://mmstudios.games (falls back to the request host)
//   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET: Sign in with Google
//   APPLE_CLIENT_ID (the Services ID), APPLE_CLIENT_SECRET (the signed client secret JWT), APPLE_APP_BUNDLE_IDENTIFIER (optional): Sign in with Apple
//   RESEND_API_KEY and MAIL_FROM (e.g. "MM Studios <play@mmstudios.games>"): the email link. MAIL_DEV_LOG=1 keeps links in memory instead (dev and tests)
const db = require('./db.js');

const env = k => (process.env[k] || '').trim();
const outbox = []; // MAIL_DEV_LOG: sent links, newest last (tests read it)

function config() {
  const on = env('BETTER_AUTH_SECRET').length >= 32 && !!(env('DATABASE_URL') || env('POSTGRES_URL'));
  const google = on && !!(env('GOOGLE_CLIENT_ID') && env('GOOGLE_CLIENT_SECRET'));
  const apple = on && !!(env('APPLE_CLIENT_ID') && env('APPLE_CLIENT_SECRET'));
  const email = on && (!!(env('RESEND_API_KEY') && env('MAIL_FROM')) || env('MAIL_DEV_LOG') === '1');
  return { enabled: on && (google || apple || email), providers: { apple, google, email } };
}

async function sendLink(email, url) {
  if (env('MAIL_DEV_LOG') === '1' && !env('RESEND_API_KEY')) { outbox.push({ email, url, at: Date.now() }); if (outbox.length > 50) outbox.shift(); return; }
  const text = `Tap the link to sign in to MM Studios. It works once, for 10 minutes.\n\n${url}\n\nIf you did not ask for this, you can ignore this email.`;
  const html = `<p style="font:16px system-ui,sans-serif">Tap the button to sign in to MM Studios. It works once, for 10 minutes.</p>
<p><a href="${url}" style="display:inline-block;background:#e8772e;color:#fff;padding:12px 20px;border-radius:10px;font:600 16px system-ui,sans-serif;text-decoration:none">Sign in</a></p>
<p style="font:13px system-ui,sans-serif;color:#777">If you did not ask for this, you can ignore this email.</p>`;
  const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + env('RESEND_API_KEY'), 'content-type': 'application/json' },
    body: JSON.stringify({ from: env('MAIL_FROM'), to: [email], subject: 'Your MM Studios sign-in link', text, html }) });
  if (!r.ok) throw new Error('mail failed: ' + r.status);
}

let instance = null, instanceKey = '';
async function get(origin) {
  const c = config(); if (!c.enabled) return null;
  const baseURL = env('BETTER_AUTH_URL') || origin, key = baseURL + JSON.stringify(c);
  if (instance && instanceKey === key) return instance;
  const { betterAuth } = await import('better-auth'), { magicLink } = await import('better-auth/plugins');
  await db.ready(); // our migrations (003 makes the auth_* tables) run before Better Auth touches the database
  const social = {};
  if (c.providers.google) social.google = { clientId: env('GOOGLE_CLIENT_ID'), clientSecret: env('GOOGLE_CLIENT_SECRET'), prompt: 'select_account' };
  if (c.providers.apple) social.apple = { clientId: env('APPLE_CLIENT_ID'), clientSecret: env('APPLE_CLIENT_SECRET'), ...(env('APPLE_APP_BUNDLE_IDENTIFIER') ? { appBundleIdentifier: env('APPLE_APP_BUNDLE_IDENTIFIER') } : {}) };
  const trusted = [baseURL, ...env('ALLOWED_ORIGINS').split(',').map(s => s.trim()).filter(Boolean), ...(c.providers.apple ? ['https://appleid.apple.com'] : [])];
  instance = betterAuth({
    appName: 'MM Studios', secret: env('BETTER_AUTH_SECRET'), baseURL, basePath: '/api/v1/auth', trustedOrigins: trusted,
    database: db.getPool(),
    user: { modelName: 'auth_user' }, session: { modelName: 'auth_session', expiresIn: 60 * 60 * 24 * 30 },
    account: { modelName: 'auth_account', accountLinking: { enabled: true, trustedProviders: ['apple', 'google', 'email'] } },
    verification: { modelName: 'auth_verification' },
    emailAndPassword: { enabled: false },
    socialProviders: social,
    plugins: c.providers.email ? [magicLink({ expiresIn: 600, sendMagicLink: ({ email, url }) => sendLink(email, url) })] : [],
    telemetry: { enabled: false },
  });
  instanceKey = key;
  return instance;
}

const originOf = req => { const h = req.headers || {}, host = h['x-forwarded-host'] || h.host || 'localhost';
  const proto = h['x-forwarded-proto'] || (/^(localhost|127\.)/.test(host) ? 'http' : 'https'); return proto.split(',')[0] + '://' + String(host).split(',')[0]; };
const toHeaders = req => { const hd = new Headers(); for (const [k, v] of Object.entries(req.headers || {})) if (v != null) [].concat(v).forEach(x => hd.append(k, String(x))); return hd; };

// the Better Auth session (person) behind this request's cookie, or null
async function person(req) {
  const a = await get(originOf(req)); if (!a) return null;
  const s = await a.api.getSession({ headers: toHeaders(req) }).catch(() => null);
  return s && s.user ? s : null;
}

// /api/v1/auth/* straight to Better Auth (sign-in/social, callback/:provider, sign-in/magic-link, magic-link/verify, link-social, sign-out ...)
async function handler(req, res, rest, query) {
  const origin = originOf(req), a = await get(origin);
  if (!a) { res.statusCode = 503; res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ error: 'signin_off', message: 'Sign-in is not available yet' })); }
  const qs = new URLSearchParams(); for (const [k, v] of Object.entries(query)) [].concat(v).forEach(x => qs.append(k, x));
  const url = (env('BETTER_AUTH_URL') || origin) + '/api/v1/auth/' + rest + (qs.toString() ? '?' + qs : '');
  let body;
  if (!['GET', 'HEAD'].includes(req.method)) {
    if (req.body != null && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) body = /form-urlencoded/.test(req.headers['content-type'] || '') ? new URLSearchParams(req.body).toString() : JSON.stringify(req.body);
    else if (req.body != null) body = String(req.body);
    else body = await new Promise((ok, no) => { const ch = []; req.on('data', c => ch.push(c)); req.on('end', () => ok(Buffer.concat(ch))); req.on('error', no); });
  }
  const r = await a.handler(new Request(url, { method: req.method, headers: toHeaders(req), body }));
  res.statusCode = r.status;
  r.headers.forEach((v, k) => { if (k !== 'set-cookie') res.setHeader(k, v); });
  const cookies = r.headers.getSetCookie ? r.headers.getSetCookie() : []; if (cookies.length) res.setHeader('set-cookie', cookies);
  res.end(Buffer.from(await r.arrayBuffer()));
}

module.exports = { config, get, person, handler, outbox, originOf };
