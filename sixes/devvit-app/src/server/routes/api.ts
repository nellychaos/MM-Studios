import { Hono, type Context } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import type { DailyResponse, ErrorResponse, LeaderboardScope, ProfileResponse, SubmitRequest } from '../../shared/api';
import { TIERS, type Tier } from '../../shared/challenge';
import { getOrCreateDaily, leaderboard, submit, submitField, currentStreak, HttpError } from '../core/game';
import { keys, utcDate, type KV } from '../core/store';

const kv = redis as unknown as KV;
export const api = new Hono();

const fail = (c: Context, e: unknown) => {
  if (e instanceof HttpError) return c.json<ErrorResponse>({ status: 'error', message: e.message }, e.status);
  console.error(e);
  return c.json<ErrorResponse>({ status: 'error', message: 'internal error' }, 500);
};
const needUser = async () => {
  const u = await reddit.getCurrentUsername();
  if (!u) throw new HttpError(401, 'log in to play ranked');
  return u;
};

api.get('/daily', async (c) => {
  try {
    const today = utcDate();
    const [challenge, username] = await Promise.all([getOrCreateDaily(kv, today), reddit.getCurrentUsername()]);
    const played = username ? Boolean(await kv.hGet(keys.attempt(today), username)) : false;
    const streak = username ? await currentStreak(kv, username, today) : 0;
    return c.json<DailyResponse>({ challenge, username: username ?? null, played, streak });
  } catch (e) { return fail(c, e); }
});

api.post('/submit', async (c) => {
  try {
    const user = await needUser();
    const body = await c.req.json<SubmitRequest>();
    return c.json(await submit(kv, user, utcDate(), body));
  } catch (e) { return fail(c, e); }
});

api.get('/leaderboard', async (c) => {
  try {
    const scope = (c.req.query('scope') ?? 'daily') as LeaderboardScope;
    const tier = (c.req.query('tier') ?? 'pro') as Tier;
    if (!['daily', 'weekly', 'streak'].includes(scope) || !TIERS.includes(tier)) throw new HttpError(400, 'bad scope/tier');
    const user = (await reddit.getCurrentUsername()) ?? null;
    return c.json(await leaderboard(kv, scope, tier, c.req.query('date') ?? utcDate(), user));
  } catch (e) { return fail(c, e); }
});

api.get('/profile', async (c) => {
  try {
    const user = await needUser();
    const u = await kv.hGetAll(keys.user(user));
    return c.json<ProfileResponse>({ username: user, streak: await currentStreak(kv, user, utcDate()), bestStreak: Number(u.bestStreak ?? 0), lastPlayed: u.lastPlayed ?? null, played: Number(u.played ?? 0) });
  } catch (e) { return fail(c, e); }
});

/** Posts the user's emoji result as a comment on the current post, as the user. */
api.post('/share-comment', async (c) => {
  try {
    const user = await needUser();
    const { postId } = context;
    if (!postId) throw new HttpError(400, 'no post context');
    const att = await kv.hGet(keys.attempt(utcDate()), user);
    if (!att) throw new HttpError(409, 'play today\'s innings first');
    const { share } = JSON.parse(att) as { share: string };
    const comment = await reddit.submitComment({ id: postId, text: share, runAs: 'USER' });
    return c.json({ status: 'ok', commentId: comment.id });
  } catch (e) { return fail(c, e); }
});

/** Community field submission (JSON from the field editor). */
api.post('/field', async (c) => {
  try {
    const user = await needUser();
    return c.json({ status: 'ok', id: await submitField(kv, user, await c.req.json()) });
  } catch (e) { return fail(c, e); }
});
