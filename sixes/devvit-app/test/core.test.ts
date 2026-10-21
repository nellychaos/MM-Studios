import { describe, it, expect, beforeEach } from 'vitest';
import { MemKV } from './memkv';
import { generateDailyChallenge, validateChallenge, isValidChallenge, PRESET_FIELDS, type ChallengeConfig } from '../src/shared/challenge';
import type { InningsResult, SubmitRequest } from '../src/shared/api';
import { shareText } from '../src/shared/share';
import { submit, leaderboard, getOrCreateDaily, submitField, weeklyRollover } from '../src/server/core/game';
import { setVerifier, StubVerifier, SimReplayVerifier } from '../src/server/core/verify';
import { setFlairSink, flairFor } from '../src/server/core/flair';
import { isoWeek, addDays, keys } from '../src/server/core/store';

const D = '2026-11-03';
const res = (runs: number[], outs: number[] = []): InningsResult => {
  const perBall = runs.map((r, i) => ({ runs: r, out: outs.includes(i), ...(r === 4 ? { boundary: 4 as const } : {}) }));
  return { runs: runs.reduce((a, b) => a + b, 0), wickets: outs.length, balls: runs.length, bonus: 0, sweetSpotPct: 70, perBall };
};
const req = (r: InningsResult, id = D): SubmitRequest => ({ challengeId: id, tier: 'pro', claimed: r, inputLog: { simVersion: 's1', challengeId: id, events: [{ tick: 1, ball: 0, kind: 'release' }] } });
const twelve = (n: number) => Array(12).fill(n);

describe('challenge schema', () => {
  it('daily generation is deterministic and valid for 60 days', () => {
    for (let i = 0; i < 60; i++) {
      const d = addDays('2026-11-01', i);
      const a = generateDailyChallenge(d);
      expect(a).toEqual(generateDailyChallenge(d));
      expect(validateChallenge(a).filter((x) => x.level === 'error')).toEqual([]);
    }
    expect(generateDailyChallenge('2026-11-01').number).toBe(1);
    expect(generateDailyChallenge('2026-11-01').seed).not.toBe(generateDailyChallenge('2026-11-02').seed);
  });
  it('presets are valid', () => {
    for (const f of Object.values(PRESET_FIELDS)) expect(isValidChallenge({ ...generateDailyChallenge(D), field: f })).toBe(true);
  });
  it('catches field-law violations', () => {
    const c = generateDailyChallenge(D);
    const bad = (mut: (c: ChallengeConfig) => void) => { const x = structuredClone(c); mut(x); return validateChallenge(x).filter((i) => i.level === 'error').map((i) => i.message).join(';'); };
    expect(bad((x) => x.field.fielders.pop())).toMatch(/exactly 9/);
    expect(bad((x) => { x.field.fielders.slice(0, 3).forEach((f, i) => { f.x = -(10 + i * 5); f.y = -20; }); })).toMatch(/Law 28.4/);
    expect(bad((x) => { x.field.restrictions = 'powerplay'; x.field.fielders.slice(0, 3).forEach((f, i) => { f.x = -40 + i * 5; f.y = 40; }); })).toMatch(/powerplay/);
    expect(bad((x) => { x.field.fielders[0]!.x = 0; x.field.fielders[0]!.y = 0; })).toMatch(/pitch/);
    expect(bad((x) => { x.field.fielders[0]!.x = 100; })).toMatch(/boundary/);
    expect(bad((x) => { x.wind.speedMps = 9; })).toMatch(/m\/s/);
    expect(bad((x) => { x.deliveries.pop(); })).toMatch(/exactly 12/);
  });
});

describe('share', () => {
  it('formats emoji line', () => {
    const r = res([0, 1, 4, 6, 0], [4]);
    expect(shareText(42, 'pro', { ...r, perBall: r.perBall })).toBe('Scout Smash #42 · Pro · 11/1 (5) ✨0 🎯70% | ⬛🟩4️⃣6️⃣🟥');
  });
});

describe('server core', () => {
  let kv: MemKV; let flairs: string[];
  beforeEach(() => { kv = new MemKV(); flairs = []; setVerifier(new StubVerifier()); setFlairSink({ async apply(u, t) { flairs.push(`${u}:${t}`); } }); });

  it('persists the daily config once', async () => {
    const a = await getOrCreateDaily(kv, D);
    kv.s.set(keys.daily(D), JSON.stringify({ ...a, number: 999 }));
    expect((await getOrCreateDaily(kv, D)).number).toBe(999);
  });

  it('submits, ranks, blocks second attempt', async () => {
    const a = await submit(kv, 'alice', D, req(res(twelve(2))));
    expect(a.status).toBe('provisional'); expect(a.score).toBe(24); expect(a.rank).toBe(1); expect(a.streak).toBe(1);
    const b = await submit(kv, 'bob', D, req(res(twelve(4))));
    expect(b.rank).toBe(1);
    const again = await submit(kv, 'alice', D, req(res(twelve(6))));
    expect(again.alreadyPlayed).toBe(true); expect(again.score).toBe(24);
    const lb = await leaderboard(kv, 'daily', 'pro', D, 'alice');
    expect(lb.entries.map((e) => [e.username, e.score])).toEqual([['bob', 48], ['alice', 24]]);
    expect(lb.me).toEqual({ rank: 2, username: 'alice', score: 24 });
  });

  it('tiebreaks on wickets', async () => {
    await submit(kv, 'a', D, req(res([...twelve(2).slice(0, 11), 0], [11])));
    await submit(kv, 'b', D, req(res([...twelve(2).slice(0, 11), 0])));
    expect((await leaderboard(kv, 'daily', 'pro', D, null)).entries[0]!.username).toBe('b');
  });

  it('rejects bad claims and wrong day', async () => {
    const r = res(twelve(2)); r.runs = 99;
    const out = await submit(kv, 'x', D, req(r));
    expect(out.status).toBe('rejected'); expect(out.rank).toBeNull();
    await expect(submit(kv, 'y', D, req(res(twelve(1)), '2026-11-02'))).rejects.toThrow(/today/);
  });

  it('streaks, weekly board, streak board, flair', async () => {
    let day = D;
    for (let i = 0; i < 7; i++) { await submit(kv, 'carol', day, req(res(twelve(1)), day)); day = addDays(day, 1); }
    expect(flairs).toEqual(['carol:🥕 Regular', 'carol:🥕 Week Warrior']);
    const u = await kv.hGetAll(keys.user('carol'));
    expect(u.streak).toBe('7');
    day = addDays(day, 1); // miss a day
    const r = await submit(kv, 'carol', day, req(res(twelve(1)), day));
    expect(r.streak).toBe(1); expect(r.bestStreak).toBe(7);
    expect((await leaderboard(kv, 'streak', 'pro', day, 'carol')).me?.score).toBe(1);
    const wk = await leaderboard(kv, 'weekly', 'pro', D, null);
    expect(wk.key).toBe(`lb:week:${isoWeek(D)}:pro`); expect(wk.entries[0]!.score).toBeGreaterThan(12);
  });

  it('weekly rollover awards golden carrot', async () => {
    await submit(kv, 'dan', D, req(res(twelve(4))));
    const monday = '2026-11-09';
    expect(isoWeek(addDays(monday, -1))).toBe(isoWeek(D));
    expect(await weeklyRollover(kv, monday)).toBe('dan');
    expect(flairs.at(-1)).toMatch(/Golden Carrot/);
  });

  it('pluggable sim verifier uses server result', async () => {
    setVerifier(new SimReplayVerifier({ version: 's1', simulate: () => res(twelve(1)) }));
    expect((await submit(kv, 'e', D, req(res(twelve(1))))).status).toBe('verified');
    expect((await submit(kv, 'f', D, req(res(twelve(6))))).status).toBe('rejected');
  });

  it('community field: submission validated and used on Sunday', async () => {
    const field = generateDailyChallenge(D);
    field.field = { ...PRESET_FIELDS['spin-ring']!, name: 'Carrot Trap' };
    await expect(submitField(kv, 'g', { ...field, field: { ...field.field, fielders: [] } })).rejects.toThrow();
    const id = await submitField(kv, 'g', field);
    await kv.zAdd(keys.fieldsApproved(), { member: id, score: 10 });
    expect((await getOrCreateDaily(kv, '2026-11-08')).field.name).toBe('Carrot Trap'); // Sunday
    expect(flairFor({ kind: 'streak', streak: 4 })).toBeNull();
  });
});
