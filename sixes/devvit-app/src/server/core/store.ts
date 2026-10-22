/** Minimal subset of the Devvit redis client the core logic needs; lets tests inject an in-memory fake. */
export interface KV {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string, opts?: { nx?: boolean; expiration?: Date }): Promise<string>;
  hGet(key: string, field: string): Promise<string | undefined>;
  hGetAll(key: string): Promise<Record<string, string>>;
  hSet(key: string, fv: Record<string, string>): Promise<number>;
  hSetNX(key: string, field: string, value: string): Promise<number>;
  zAdd(key: string, ...m: { member: string; score: number }[]): Promise<number>;
  zIncrBy(key: string, member: string, by: number): Promise<number>;
  zScore(key: string, member: string): Promise<number | undefined>;
  zRank(key: string, member: string): Promise<number | undefined>;
  zCard(key: string): Promise<number>;
  zRange(key: string, start: number, stop: number, opts?: { reverse?: boolean; by: 'rank' | 'score' | 'lex' }): Promise<{ member: string; score: number }[]>;
  expire(key: string, seconds: number): Promise<void>;
}

export const keys = {
  daily: (date: string) => `daily:${date}`,
  dailyPost: (date: string) => `daily:${date}:post`,
  lbDaily: (date: string, tier: string) => `lb:${date}:${tier}`,
  lbWeek: (week: string, tier: string) => `lb:week:${week}:${tier}`,
  lbStreak: () => `lb:streak`,
  user: (u: string) => `user:${u}`,
  attempt: (date: string) => `attempt:${date}`, // hash user -> json submission summary
  replay: (date: string, u: string) => `replay:${date}:${u}`,
  fieldsPending: () => `fields:pending`, // hash id -> json
  fieldsApproved: () => `fields:approved`, // zset id by votes/score
  fieldById: (id: string) => `field:${id}`,
};

export const utcDate = (d = new Date()) => d.toISOString().slice(0, 10);
export const addDays = (date: string, n: number) => utcDate(new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000));
/** ISO-8601 week id, e.g. 2026-W46. */
export function isoWeek(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const y = d.getUTCFullYear();
  const wk = Math.ceil(((d.getTime() - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7);
  return `${y}-W${String(wk).padStart(2, '0')}`;
}
