import * as Phaser from 'phaser';
import type { LeaderboardResponse, SubmitResponse } from '../../shared/api';

export class GameOver extends Phaser.Scene {
  private result!: SubmitResponse;
  constructor() { super('GameOver'); }
  init(data: SubmitResponse) { this.result = data; }

  create() {
    this.cameras.main.setBackgroundColor(0x1b2a1f);
    const r = this.result;
    const style = { fontFamily: 'Arial', fontSize: '18px', color: '#fff', wordWrap: { width: this.scale.width - 24 } };
    this.add.text(12, 12, [
      `${r.alreadyPlayed ? '(already played) ' : ''}Score ${r.score} · ${r.status}${r.reason ? ` (${r.reason})` : ''}`,
      `Rank ${r.rank ?? '–'} · Streak ${r.streak} (best ${r.bestStreak})${r.flairAwarded ? ` · New flair: ${r.flairAwarded}` : ''}`,
      '', r.share,
    ].join('\n'), style);
    const lb = this.add.text(12, 160, 'Loading leaderboards…', style);
    void Promise.all(['daily', 'weekly', 'streak'].map((s) => fetch(`/api/leaderboard?scope=${s}&tier=pro`).then((x) => x.json() as Promise<LeaderboardResponse>)))
      .then((boards) => lb.setText(boards.map((b) => `${b.scope.toUpperCase()}\n` + b.entries.slice(0, 5).map((e) => `${e.rank}. u/${e.username} ${e.score}`).join('\n') + (b.me ? `\nyou: #${b.me.rank} ${b.me.score}` : '')).join('\n\n')))
      .catch(() => lb.setText('Leaderboards unavailable'));
    const btn = this.add.text(12, this.scale.height - 48, '[ Share result as comment ]', { ...style, backgroundColor: '#ff7a1a' }).setInteractive();
    btn.on('pointerdown', async () => {
      btn.setText('Posting…');
      const res = await fetch('/api/share-comment', { method: 'POST' });
      btn.setText(res.ok ? 'Shared ✔' : 'Share failed').disableInteractive();
    });
  }
}
