import * as Phaser from 'phaser';
import type { BallResult, DailyResponse, InningsResult, InputLog, SubmitRequest, SubmitResponse } from '../../shared/api';
import { PITCH_HALF, PITCH_HALF_WIDTH_M, INNER_RING_M, type ChallengeConfig } from '../../shared/challenge';

/**
 * PLACEHOLDER game scene. Renders today's field top-down and "plays" a fake innings
 * (random outcomes + a fake input log) so the submit → verify → leaderboard → share
 * pipeline can be exercised end-to-end. Replace with the real sim/prototype.
 */
export class Game extends Phaser.Scene {
  private daily: DailyResponse | null = null;
  private status!: Phaser.GameObjects.Text;
  constructor() { super('Game'); }

  create() {
    this.cameras.main.setBackgroundColor(0x2f8f3a);
    this.status = this.add.text(12, 12, 'Loading today\'s field…', { fontFamily: 'Arial', fontSize: '18px', color: '#fff' });
    void this.load_();
  }

  private async load_() {
    try {
      const res = await fetch('/api/daily');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this.daily = (await res.json()) as DailyResponse;
      this.drawField(this.daily.challenge);
      const c = this.daily.challenge;
      this.status.setText(`Scout Smash #${c.number} · ${c.theme} · ${c.field.name}\nWind ${c.wind.speedMps} m/s · outfield ${c.outfield.speed} · streak ${this.daily.streak}` +
        (this.daily.played ? '\nAlready played today — tap for results' : '\nTap to bat (placeholder innings)'));
      this.input.once('pointerdown', () => void this.playPlaceholder());
    } catch (e) { this.status.setText(`Failed to load: ${String(e)}`); }
  }

  private drawField(c: ChallengeConfig) {
    const { width, height } = this.scale;
    const s = (Math.min(width, height) * 0.45) / c.ground.boundaryRadiusM;
    const cx = width / 2, cy = height / 2;
    const P = (x: number, y: number) => [cx + x * s, cy - y * s] as const; // +y up the screen toward bowler
    const g = this.add.graphics();
    g.fillStyle(0x3fa34d).fillCircle(cx, cy, c.ground.boundaryRadiusM * s);
    g.lineStyle(2, 0xffffff).strokeCircle(cx, cy, c.ground.boundaryRadiusM * s);
    g.lineStyle(1, 0xffffff, 0.5).strokeCircle(cx, cy, INNER_RING_M * s);
    g.fillStyle(0xd8c58a).fillRect(cx - PITCH_HALF_WIDTH_M * s, cy - PITCH_HALF * s, PITCH_HALF_WIDTH_M * 2 * s, PITCH_HALF * 2 * s);
    const [bx, by] = P(0, -PITCH_HALF);
    g.fillStyle(0xff7a1a).fillCircle(bx, by, 6); // Scout
    for (const f of c.field.fielders) {
      const [x, y] = P(f.x, f.y);
      g.fillStyle(0x1d3c8f).fillCircle(x, y, 5);
      this.add.text(x + 6, y - 6, f.role, { fontFamily: 'Arial', fontSize: '10px', color: '#fff' });
    }
  }

  private async playPlaceholder() {
    const c = this.daily!.challenge;
    const perBall: BallResult[] = [];
    let wk = 0;
    for (let i = 0; i < c.balls && wk < c.wickets; i++) {
      const r = Math.random();
      const b: BallResult = r < 0.1 ? { runs: 0, out: true } : r < 0.4 ? { runs: 0, out: false } : r < 0.75 ? { runs: 1 + Math.floor(Math.random() * 2), out: false, thread: Math.random() < 0.3 }
        : r < 0.92 ? { runs: 4, out: false, boundary: 4 } : { runs: 6, out: false, boundary: 6 };
      if (b.out) wk++;
      perBall.push(b);
    }
    const result: InningsResult = {
      runs: perBall.reduce((s, b) => s + b.runs, 0), wickets: wk, balls: perBall.length,
      bonus: perBall.filter((b) => b.thread).length, sweetSpotPct: Math.round(40 + Math.random() * 50), perBall,
    };
    const inputLog: InputLog = { simVersion: 'placeholder-0', challengeId: c.id, events: perBall.map((_, i) => ({ tick: i * 1200 + 600, ball: i, kind: 'release', dx: 0, dy: 1 })) };
    const req: SubmitRequest = { challengeId: c.id, tier: 'pro', inputLog, claimed: result };
    this.status.setText('Submitting…');
    try {
      const res = await fetch('/api/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(req) });
      const data = (await res.json()) as SubmitResponse | { message: string };
      if (!res.ok || !('share' in data)) throw new Error('message' in data ? data.message : `HTTP ${res.status}`);
      this.scene.start('GameOver', data);
    } catch (e) { this.status.setText(`Submit failed: ${String(e)}`); }
  }
}
