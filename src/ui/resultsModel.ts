import { MODE_TIMING, TICK_RATE } from '../config';
import { getMetrics } from '../simulation/metrics';
import type { GameState } from '../simulation/types';
import type { RunOutcome } from '../persistence/types';
import { formatClock, formatPercent, formatScore, formatSecondsMetric } from './format';
import { waveAt } from './hudModel';

export interface ResultRow {
  readonly label: string;
  readonly value: string;
}

/** What is kept about a finished run, before it gets an id and initials. */
export interface RunSummary {
  readonly score: number;
  readonly cleared: number;
  readonly damage: number;
  readonly accuracy: number;
  readonly status: RunOutcome;
  readonly wave: number;
  readonly kills: number;
}

export interface ResultsView {
  readonly heading: string;
  readonly score: string;
  readonly rows: readonly ResultRow[];
}

export interface RecordLineInput {
  readonly score: number;
  /** Best score this visitor reached, this run included. */
  readonly personalBest: number;
  /** Best score on the board before this run, or null when it was empty. */
  readonly previousBest: number | null;
  readonly place: number | null;
  /** False when storage is blocked or full. */
  readonly saved: boolean;
}

export function recordLine(input: RecordLineInput): string {
  const parts = [
    `Personal best (this visit) ${formatScore(input.personalBest)}`,
    `Local record ${input.previousBest === null ? '—' : formatScore(input.previousBest)}`,
    input.place === null ? 'Not ranked' : `Place #${input.place}`,
  ];
  const beatsRecord = input.previousBest === null || input.score > input.previousBest;
  if (input.score > 0 && beatsRecord) parts.push('NEW RECORD');
  if (!input.saved) parts.push('Not saved on this device');
  return parts.join(' · ');
}

export function summarizeRun(state: GameState): RunSummary {
  const { shots, hits } = state.stats;
  return {
    score: state.score,
    cleared: state.stats.cleared,
    damage: state.stats.damageTaken,
    accuracy: shots === 0 ? 0 : hits / shots,
    status: state.status === 'survived' ? 'survived' : 'overrun',
    wave: waveAt(state.tick, state.mode),
    kills: state.stats.kills,
  };
}

export function buildResultsView(state: GameState): ResultsView {
  const metrics = getMetrics(state);
  const survived = state.status === 'survived';
  const seconds = Math.min(MODE_TIMING[state.mode].runSeconds, state.tick / TICK_RATE);
  const modeName = state.mode === 'freeMove' ? 'FREE MOVE' : 'EVENT SPRINT';
  return {
    heading: `${modeName} / ${survived ? 'SURVIVED' : 'OVERRUN'}`,
    score: `${formatScore(state.score)} PTS`,
    rows: [
      { label: 'Wave', value: String(waveAt(state.tick, state.mode)) },
      { label: 'Kills', value: String(state.stats.kills) },
      { label: 'Headshots', value: String(state.stats.headshots) },
      { label: 'Aim', value: formatPercent(metrics.aim) },
      { label: 'Reaction', value: formatSecondsMetric(metrics.reactionSeconds) },
      { label: 'Awareness', value: formatPercent(metrics.awareness) },
      { label: 'Attended', value: `${metrics.attended}/${metrics.incidents}` },
      { label: 'Combo', value: String(state.stats.bestCombo) },
      { label: 'Time', value: formatClock(seconds) },
      { label: 'Damage', value: String(Math.round(state.stats.damageTaken)) },
      { label: 'Repairs', value: String(state.stats.repairs) },
      { label: 'Cleared', value: String(state.stats.cleared) },
    ],
  };
}
