import { BOOTH } from '../config';

export type Phase = 'lobby' | 'playing' | 'focusLost' | 'results';

export interface FlowHooks {
  /** The visitor lost focus and never came back: the run is dropped and not saved. */
  onAbandon(): void;
  /** Back to the lobby with Sprint selected and the operator's defaults. */
  onIdleReset(): void;
}

export interface FlowLimits {
  readonly resumeLimitMs: number;
  readonly idleResetMs: number;
}

export interface BoothFlow {
  phase(): Phase;
  /** Any pointer or key use on a screen outside a run. Ignored during a run. */
  activity(now: number): void;
  /** Lobby or results to a new run. */
  start(now: number): boolean;
  /** The clock never pauses: the run goes on, with all input cleared. */
  focusLost(now: number): void;
  resume(now: number): boolean;
  runEnded(now: number): void;
  toLobby(now: number): void;
  /** Call often. Applies the resume limit and the idle reset. */
  tick(now: number): void;
  /** Whole seconds left to resume, or 0. */
  resumeSecondsLeft(now: number): number;
}

export function createBoothFlow(
  hooks: FlowHooks,
  now: number,
  limits: FlowLimits = BOOTH,
): BoothFlow {
  let phase: Phase = 'lobby';
  let lastActivity = now;
  let focusLostAt = 0;

  const toLobby = (at: number): void => {
    phase = 'lobby';
    lastActivity = at;
  };

  return {
    phase: () => phase,
    activity: (at) => {
      if (phase === 'lobby' || phase === 'results') lastActivity = at;
    },
    start: (at) => {
      if (phase !== 'lobby' && phase !== 'results') return false;
      phase = 'playing';
      lastActivity = at;
      return true;
    },
    focusLost: (at) => {
      if (phase !== 'playing') return;
      phase = 'focusLost';
      focusLostAt = at;
    },
    resume: (at) => {
      if (phase !== 'focusLost' || at - focusLostAt >= limits.resumeLimitMs) return false;
      phase = 'playing';
      return true;
    },
    runEnded: (at) => {
      if (phase !== 'playing' && phase !== 'focusLost') return;
      phase = 'results';
      lastActivity = at;
    },
    toLobby,
    tick: (at) => {
      if (phase === 'focusLost' && at - focusLostAt >= limits.resumeLimitMs) {
        toLobby(at);
        hooks.onAbandon();
        hooks.onIdleReset();
        return;
      }
      if ((phase === 'lobby' || phase === 'results') && at - lastActivity >= limits.idleResetMs) {
        toLobby(at);
        hooks.onIdleReset();
      }
    },
    resumeSecondsLeft: (at) => {
      if (phase !== 'focusLost') return 0;
      return Math.max(0, Math.ceil((limits.resumeLimitMs - (at - focusLostAt)) / 1000));
    },
  };
}
