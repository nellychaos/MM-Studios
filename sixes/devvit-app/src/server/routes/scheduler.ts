import { Hono } from 'hono';
import type { TriggerResponse } from '@devvit/web/shared';
import { redis } from '@devvit/web/server';
import { createDailyPost } from '../core/post';
import { weeklyRollover } from '../core/game';
import { utcDate, type KV } from '../core/store';

const kv = redis as unknown as KV;
export const scheduler = new Hono();

scheduler.post('/daily-post', async (c) => {
  try {
    const r = await createDailyPost(kv, utcDate());
    return c.json<TriggerResponse>({ status: 'success', message: `daily post ${r.id} (created=${r.created})` });
  } catch (e) {
    console.error('daily-post failed', e);
    return c.json<TriggerResponse>({ status: 'error', message: String(e) }, 500);
  }
});

scheduler.post('/weekly-rollover', async (c) => {
  const w = await weeklyRollover(kv, utcDate());
  return c.json<TriggerResponse>({ status: 'success', message: `golden carrot: ${w ?? 'none'}` });
});
