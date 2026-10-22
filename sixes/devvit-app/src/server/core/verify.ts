import type { ChallengeConfig } from '../../shared/challenge';
import type { InningsResult, InputLog, VerifyStatus } from '../../shared/api';

/**
 * Pluggable replay verification (design §8). The real implementation will run the
 * deterministic fixed-step sim (shared with the client) over the input log and
 * compare with the claimed result. Register it with setVerifier() at startup.
 */
export interface Simulator {
  readonly version: string;
  simulate(config: ChallengeConfig, log: InputLog): InningsResult | Promise<InningsResult>;
}
export interface VerifyOutcome { status: VerifyStatus; result: InningsResult; reason?: string }
export interface ReplayVerifier {
  verify(config: ChallengeConfig, log: InputLog, claimed: InningsResult): Promise<VerifyOutcome>;
}

/** Structural sanity checks every verifier applies before trusting anything. */
export function sanityCheck(config: ChallengeConfig, log: InputLog, r: InningsResult): string | null {
  if (log.challengeId !== config.id) return 'input log is for a different challenge';
  if (!Array.isArray(log.events) || log.events.length > 5000) return 'bad input log size';
  let lastTick = -1;
  for (const e of log.events) {
    if (!Number.isInteger(e.tick) || e.tick < lastTick) return 'events not in tick order';
    if (!Number.isInteger(e.ball) || e.ball < 0 || e.ball >= config.balls) return 'event for unknown ball';
    lastTick = e.tick;
  }
  if (r.perBall.length !== r.balls || r.balls > config.balls || r.balls < 0) return 'ball count mismatch';
  const outs = r.perBall.filter((b) => b.out).length;
  if (outs !== r.wickets || r.wickets > config.wickets) return 'wicket count mismatch';
  if (r.wickets < config.wickets && r.balls !== config.balls) return 'innings ended early without being all out';
  const sum = r.perBall.reduce((s, b) => s + b.runs, 0);
  if (sum !== r.runs) return 'runs do not sum';
  if (r.perBall.some((b) => b.runs < 0 || b.runs > 8 || (b.out && b.runs > 3))) return 'impossible ball result';
  const threads = r.perBall.filter((b) => b.thread).length;
  if (r.bonus < 0 || r.bonus > threads + 3) return 'bonus out of range';
  if (r.sweetSpotPct < 0 || r.sweetSpotPct > 100) return 'sweet spot out of range';
  return null;
}

/** Default until the sim exists: sanity-checks only, result marked provisional. */
export class StubVerifier implements ReplayVerifier {
  async verify(config: ChallengeConfig, log: InputLog, claimed: InningsResult): Promise<VerifyOutcome> {
    const bad = sanityCheck(config, log, claimed);
    return bad ? { status: 'rejected', result: claimed, reason: bad } : { status: 'provisional', result: claimed, reason: 'no simulator registered' };
  }
}

/** Authoritative verifier: re-simulates and uses the SERVER result. */
export class SimReplayVerifier implements ReplayVerifier {
  constructor(private sim: Simulator) {}
  async verify(config: ChallengeConfig, log: InputLog, claimed: InningsResult): Promise<VerifyOutcome> {
    const bad = sanityCheck(config, log, claimed);
    if (bad) return { status: 'rejected', result: claimed, reason: bad };
    if (log.simVersion !== this.sim.version) return { status: 'rejected', result: claimed, reason: `sim version ${log.simVersion} != ${this.sim.version}` };
    const server = await this.sim.simulate(config, log);
    const same = server.runs === claimed.runs && server.wickets === claimed.wickets && server.balls === claimed.balls && server.bonus === claimed.bonus;
    return same ? { status: 'verified', result: server } : { status: 'rejected', result: server, reason: 'replay mismatch (unranked)' };
  }
}

let current: ReplayVerifier = new StubVerifier();
export const setVerifier = (v: ReplayVerifier) => { current = v; };
export const getVerifier = () => current;
