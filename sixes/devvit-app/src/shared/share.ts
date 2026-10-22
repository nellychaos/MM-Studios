import type { BallResult, InningsResult } from './api';
import type { Tier } from './challenge';

export function ballEmoji(b: BallResult): string {
  if (b.out) return '🟥';
  if (b.boundary === 6 || b.runs >= 6) return '6️⃣';
  if (b.boundary === 4 || b.runs === 4) return '4️⃣';
  if (b.runs === 0) return '⬛';
  return b.thread ? '🟨' : '🟩';
}
/** Wordle-style result line, design §15: `Scout Smash #42 · Pro · 47 (12) ✨5 🎯82% | 🟩...` */
export function shareText(num: number, tier: Tier, r: InningsResult): string {
  const tierLabel = tier[0]!.toUpperCase() + tier.slice(1);
  const threads = r.perBall.filter((b) => b.thread).length;
  const wkts = r.wickets ? `/${r.wickets}` : '';
  return `Scout Smash #${num} · ${tierLabel} · ${r.runs + r.bonus}${wkts} (${r.balls}) ✨${threads} 🎯${Math.round(r.sweetSpotPct)}% | ${r.perBall.map(ballEmoji).join('')}`;
}
