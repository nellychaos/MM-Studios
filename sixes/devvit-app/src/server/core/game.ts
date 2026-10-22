import { generateDailyChallenge, isValidChallenge, type ChallengeConfig, type Tier, TIERS } from '../../shared/challenge';
import type { InningsResult, LeaderboardEntry, LeaderboardResponse, LeaderboardScope, SubmitRequest, SubmitResponse } from '../../shared/api';
import { shareText } from '../../shared/share';
import { addDays, isoWeek, keys, type KV } from './store';
import { getVerifier } from './verify';
import { awardFlair } from './flair';

const DAY = 86400;

/** Get (or lazily create + persist) the seeded config for a date. Sunday uses the top community field if one is approved. */
export async function getOrCreateDaily(kv: KV, date: string): Promise<ChallengeConfig> {
  const raw = await kv.get(keys.daily(date));
  if (raw) return JSON.parse(raw) as ChallengeConfig;
  let communityField: ChallengeConfig['field'] | undefined;
  if (new Date(`${date}T00:00:00Z`).getUTCDay() === 0) {
    const top = await kv.zRange(keys.fieldsApproved(), 0, 0, { reverse: true, by: 'rank' });
    const id = top[0]?.member;
    const f = id ? await kv.get(keys.fieldById(id)) : undefined;
    if (f) communityField = (JSON.parse(f) as ChallengeConfig).field;
  }
  const cfg = generateDailyChallenge(date, communityField ? { communityField } : {});
  await kv.set(keys.daily(date), JSON.stringify(cfg), { nx: true });
  return JSON.parse((await kv.get(keys.daily(date))) ?? JSON.stringify(cfg)) as ChallengeConfig;
}

/** Daily-board score: runs+bonus dominate; tiebreak fewer wickets, then fewer balls. */
export const boardScore = (r: InningsResult, cfg: ChallengeConfig) =>
  (r.runs + r.bonus) * 10000 + (cfg.wickets - r.wickets) * 100 + (cfg.balls - r.balls);

export async function updateStreak(kv: KV, user: string, date: string) {
  const u = await kv.hGetAll(keys.user(user));
  const last = u.lastPlayed ?? null;
  let streak = Number(u.streak ?? 0);
  if (last === date) return { streak, best: Number(u.bestStreak ?? streak), changed: false };
  streak = last === addDays(date, -1) ? streak + 1 : 1;
  const best = Math.max(streak, Number(u.bestStreak ?? 0));
  await kv.hSet(keys.user(user), { streak: String(streak), bestStreak: String(best), lastPlayed: date, played: String(Number(u.played ?? 0) + 1) });
  await kv.zAdd(keys.lbStreak(), { member: user, score: streak });
  return { streak, best, changed: true };
}

/** Streak as displayed today (a missed day resets to 0 without a write). */
export async function currentStreak(kv: KV, user: string, today: string): Promise<number> {
  const u = await kv.hGetAll(keys.user(user));
  return u.lastPlayed === today || u.lastPlayed === addDays(today, -1) ? Number(u.streak ?? 0) : 0;
}

export async function submit(kv: KV, user: string, today: string, req: SubmitRequest): Promise<SubmitResponse> {
  if (req.challengeId !== today) throw new HttpError(400, `ranked submissions are only open for today's challenge (${today})`);
  if (!TIERS.includes(req.tier)) throw new HttpError(400, 'bad tier');
  const cfg = await getOrCreateDaily(kv, today);
  const prior = await kv.hGet(keys.attempt(today), user);
  if (prior) return { ...(JSON.parse(prior) as SubmitResponse), alreadyPlayed: true };

  const outcome = await getVerifier().verify(cfg, req.inputLog, req.claimed);
  const r = outcome.result;
  const s = await updateStreak(kv, user, today);
  let rank: number | null = null;
  let flairAwarded: string | null = null;
  if (outcome.status !== 'rejected') {
    await kv.zAdd(keys.lbDaily(today, req.tier), { member: user, score: boardScore(r, cfg) });
    await kv.zIncrBy(keys.lbWeek(isoWeek(today), req.tier), user, r.runs + r.bonus);
    await kv.expire(keys.lbDaily(today, req.tier), 60 * DAY);
    rank = await rankOf(kv, keys.lbDaily(today, req.tier), user);
  }
  if (s.changed) flairAwarded = await awardFlair(user, { kind: 'streak', streak: s.streak });
  await kv.set(keys.replay(today, user), JSON.stringify(req.inputLog), { expiration: new Date(Date.now() + 30 * DAY * 1000) });
  const res: SubmitResponse = {
    status: outcome.status, score: r.runs + r.bonus, result: r, rank, streak: s.streak, bestStreak: s.best,
    share: shareText(cfg.number, req.tier, r), flairAwarded, ...(outcome.reason ? { reason: outcome.reason } : {}),
  };
  // one ranked attempt per day; hSetNX guards a race between two concurrent submits
  if (!(await kv.hSetNX(keys.attempt(today), user, JSON.stringify(res)))) {
    return { ...(JSON.parse((await kv.hGet(keys.attempt(today), user))!) as SubmitResponse), alreadyPlayed: true };
  }
  await kv.expire(keys.attempt(today), 60 * DAY);
  return res;
}

async function rankOf(kv: KV, key: string, user: string): Promise<number | null> {
  const asc = await kv.zRank(key, user);
  if (asc === undefined) return null;
  return (await kv.zCard(key)) - asc;
}

export async function leaderboard(kv: KV, scope: LeaderboardScope, tier: Tier, date: string, user: string | null, limit = 10): Promise<LeaderboardResponse> {
  const key = scope === 'daily' ? keys.lbDaily(date, tier) : scope === 'weekly' ? keys.lbWeek(isoWeek(date), tier) : keys.lbStreak();
  const rows = await kv.zRange(key, 0, limit - 1, { reverse: true, by: 'rank' });
  const display = (s: number) => (scope === 'daily' ? Math.floor(s / 10000) : s);
  const entries: LeaderboardEntry[] = rows.map((r, i) => ({ rank: i + 1, username: r.member, score: display(r.score) }));
  let me: LeaderboardEntry | null = null;
  if (user) {
    const sc = await kv.zScore(key, user);
    const rk = await rankOf(kv, key, user);
    if (sc !== undefined && rk !== null) me = { rank: rk, username: user, score: display(sc) };
  }
  return { scope, key, entries, me };
}

/** Weekly rollover: award Golden Carrot to last week's Pro #1. */
export async function weeklyRollover(kv: KV, today: string): Promise<string | null> {
  const lastWeek = isoWeek(addDays(today, -1));
  const top = await kv.zRange(keys.lbWeek(lastWeek, 'pro'), 0, 0, { reverse: true, by: 'rank' });
  const winner = top[0]?.member;
  if (!winner) return null;
  await awardFlair(winner, { kind: 'weekly-winner', week: lastWeek });
  return winner;
}

/** Community field submission (from field editor JSON). Stored pending for mod review. */
export async function submitField(kv: KV, user: string, cfg: unknown): Promise<string> {
  if (!isValidChallenge(cfg)) throw new HttpError(400, 'field config fails validation');
  const id = `${user}-${Date.now().toString(36)}`;
  const stored: ChallengeConfig = { ...cfg, id, theme: 'community', meta: { ...cfg.meta, author: user, createdAt: new Date().toISOString() } };
  await kv.set(keys.fieldById(id), JSON.stringify(stored));
  await kv.hSet(keys.fieldsPending(), { [id]: user });
  return id;
}

export class HttpError extends Error { constructor(public status: 400 | 401 | 404 | 409, msg: string) { super(msg); } }
