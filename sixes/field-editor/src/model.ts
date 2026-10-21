// The schema lives in the Devvit app so server + editor can never drift.
export * from '../../devvit-app/src/shared/challenge';
import { generateDailyChallenge, validateChallenge, SCHEMA_VERSION, type ChallengeConfig, type Fielder } from '../../devvit-app/src/shared/challenge';

export function newDraft(): ChallengeConfig {
  const c = generateDailyChallenge(new Date().toISOString().slice(0, 10));
  return { ...c, id: 'community-draft', number: 0, theme: 'community', meta: { credit: '' } };
}
export function exportJson(c: ChallengeConfig): string {
  const round = (n: number) => Math.round(n * 10) / 10;
  return JSON.stringify({ ...c, field: { ...c.field, fielders: c.field.fielders.map((f) => ({ ...f, x: round(f.x), y: round(f.y) })) } }, null, 2);
}
export function importJson(text: string): { config: ChallengeConfig | null; errors: string[] } {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch (e) { return { config: null, errors: [`Invalid JSON: ${(e as Error).message}`] }; }
  if (typeof parsed !== 'object' || parsed === null || (parsed as { schemaVersion?: unknown }).schemaVersion !== SCHEMA_VERSION)
    return { config: null, errors: [`Not a v${SCHEMA_VERSION} Scout Smash challenge`] };
  const errs = validateChallenge(parsed).filter((i) => i.level === 'error').map((i) => `${i.path}: ${i.message}`);
  return { config: parsed as ChallengeConfig, errors: errs }; // load even if invalid so the user can fix it
}
export function nextFielderId(fs: Fielder[]): string {
  let i = 1; while (fs.some((f) => f.id === `f${i}`)) i++; return `f${i}`;
}
/** Approximate cricket position name from a point (right-hander). */
export function positionName(x: number, y: number): string {
  const r = Math.hypot(x, y + 10.06);
  const ang = (Math.atan2(x, y + 10.06) * 180) / Math.PI; // 0 = straight down the ground, + = off side (RH)
  const deep = Math.hypot(x, y) > 27.43;
  const a = Math.abs(ang), off = ang > 0;
  let n: string;
  if (a < 15) n = off ? 'mid-off' : 'mid-on';
  else if (a < 60) n = off ? 'cover' : 'midwicket';
  else if (a < 100) n = off ? 'point' : 'square leg';
  else if (a < 150) n = off ? (r < 10 ? 'slip' : 'gully / third man') : (r < 8 ? 'leg slip' : 'fine leg');
  else n = off ? 'slip' : 'leg slip';
  if (deep) n = a < 25 ? (off ? 'long-off' : 'long-on') : `deep ${n.replace(' / third man', '')}`.replace('deep gully', 'third man');
  return n;
}
