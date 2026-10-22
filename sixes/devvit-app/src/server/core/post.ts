import { reddit } from '@devvit/web/server';
import { keys, utcDate, type KV } from './store';
import { getOrCreateDaily } from './game';

/** Idempotent: creates today's post once (scheduler + manual menu share this). */
export async function createDailyPost(kv: KV, date = utcDate()): Promise<{ id: string; created: boolean }> {
  const existing = await kv.get(keys.dailyPost(date));
  if (existing) return { id: existing, created: false };
  const cfg = await getOrCreateDaily(kv, date);
  const post = await reddit.submitCustomPost({
    title: `Scout Smash #${cfg.number} · ${cfg.theme.replace('-', ' ')} · ${cfg.field.name}`,
    entry: 'default',
    postData: { challengeId: cfg.id, number: cfg.number },
    textFallback: { text: `Scout Smash #${cfg.number} — open on new Reddit / the app to bat.` },
  });
  await kv.set(keys.dailyPost(date), post.id);
  return { id: post.id, created: true };
}
