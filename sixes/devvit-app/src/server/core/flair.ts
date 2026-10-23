/** Flair award hook. Default policy maps streak milestones / weekly #1 to flair text; the sink actually applies it. */
export type FlairEvent = { kind: 'streak'; streak: number } | { kind: 'weekly-winner'; week: string } | { kind: 'division'; division: string };
export interface FlairSink { apply(username: string, text: string, event: FlairEvent): Promise<void> }

export const STREAK_MILESTONES: [number, string][] = [[100, '🥕 Centurion streak'], [30, '🥕 30-day Opener'], [7, '🥕 Week Warrior'], [3, '🥕 Regular']];

export function flairFor(e: FlairEvent): string | null {
  if (e.kind === 'weekly-winner') return `🥕 Golden Carrot ${e.week}`;
  if (e.kind === 'division') return `🏏 ${e.division}`;
  const hit = STREAK_MILESTONES.find(([n]) => e.streak === n); // only on the day the milestone is reached
  return hit ? hit[1] : null;
}

const noopSink: FlairSink = { async apply() {} };
let sink: FlairSink = noopSink;
export const setFlairSink = (s: FlairSink) => { sink = s; };

export async function awardFlair(username: string, e: FlairEvent): Promise<string | null> {
  const text = flairFor(e);
  if (!text) return null;
  try { await sink.apply(username, text, e); } catch (err) { console.error('flair award failed', err); return null; }
  return text;
}
