import type { ChallengeConfig, Tier } from './challenge';

/** One input event at a fixed sim tick (240 Hz, design §8). Shape is owned by the sim; the shell treats it opaquely. */
export interface InputEvent { tick: number; ball: number; kind: string; [k: string]: unknown }
export interface InputLog { simVersion: string; challengeId: string; events: InputEvent[] }

/** Per-ball outcome. runs includes overthrows; thread = Thread bonus ✨. */
export interface BallResult { runs: number; out: boolean; boundary?: 4 | 6; thread?: boolean; sweetSpot?: number }
export interface InningsResult { runs: number; wickets: number; balls: number; bonus: number; sweetSpotPct: number; perBall: BallResult[] }

export interface SubmitRequest { challengeId: string; tier: Tier; inputLog: InputLog; claimed: InningsResult }
export type VerifyStatus = 'verified' | 'provisional' | 'rejected';
export interface SubmitResponse {
  status: VerifyStatus; reason?: string; score: number; result: InningsResult;
  rank: number | null; streak: number; bestStreak: number; share: string; flairAwarded?: string | null; alreadyPlayed?: boolean;
}
export interface DailyResponse { challenge: ChallengeConfig; username: string | null; played: boolean; streak: number }
export type LeaderboardScope = 'daily' | 'weekly' | 'streak';
export interface LeaderboardEntry { rank: number; username: string; score: number }
export interface LeaderboardResponse { scope: LeaderboardScope; key: string; entries: LeaderboardEntry[]; me: LeaderboardEntry | null }
export interface ProfileResponse { username: string; streak: number; bestStreak: number; lastPlayed: string | null; played: number }
export interface ErrorResponse { status: 'error'; message: string }
