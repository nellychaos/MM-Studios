import type { KV } from '../src/server/core/store';
export class MemKV implements KV {
  s = new Map<string, string>(); h = new Map<string, Map<string, string>>(); z = new Map<string, Map<string, number>>();
  async get(k: string) { return this.s.get(k); }
  async set(k: string, v: string, o?: { nx?: boolean }) { if (o?.nx && this.s.has(k)) return ''; this.s.set(k, v); return 'OK'; }
  private H(k: string) { if (!this.h.has(k)) this.h.set(k, new Map()); return this.h.get(k)!; }
  private Z(k: string) { if (!this.z.has(k)) this.z.set(k, new Map()); return this.z.get(k)!; }
  async hGet(k: string, f: string) { return this.H(k).get(f); }
  async hGetAll(k: string) { return Object.fromEntries(this.H(k)); }
  async hSet(k: string, fv: Record<string, string>) { for (const [a, b] of Object.entries(fv)) this.H(k).set(a, b); return 1; }
  async hSetNX(k: string, f: string, v: string) { if (this.H(k).has(f)) return 0; this.H(k).set(f, v); return 1; }
  async zAdd(k: string, ...m: { member: string; score: number }[]) { for (const x of m) this.Z(k).set(x.member, x.score); return m.length; }
  async zIncrBy(k: string, m: string, by: number) { const v = (this.Z(k).get(m) ?? 0) + by; this.Z(k).set(m, v); return v; }
  async zScore(k: string, m: string) { return this.Z(k).get(m); }
  private sorted(k: string) { return [...this.Z(k)].map(([member, score]) => ({ member, score })).sort((a, b) => a.score - b.score || a.member.localeCompare(b.member)); }
  async zRank(k: string, m: string) { const i = this.sorted(k).findIndex((x) => x.member === m); return i < 0 ? undefined : i; }
  async zCard(k: string) { return this.Z(k).size; }
  async zRange(k: string, a: number, b: number, o?: { reverse?: boolean }) { const s = this.sorted(k); if (o?.reverse) s.reverse(); return s.slice(a, b + 1); }
  async expire() {}
}
