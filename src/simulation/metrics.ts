import { TICK_RATE } from '../config';
import type { GameState, IncidentOutcome, WindowId } from './types';
import { getWindow } from './windows';

/** A number, or `N/A` when there is no data. */
export type Metric = number | 'N/A';

export interface Metrics {
  /** Shots that hit over shots fired. */
  readonly aim: Metric;
  /** Median seconds from the start of an incident to the response. */
  readonly reactionSeconds: Metric;
  /** Answered incidents over all incidents. */
  readonly awareness: Metric;
  /** Number of answered incidents. */
  readonly attended: number;
  /** Number of incidents. */
  readonly incidents: number;
}

/** An incident starts when a window loses a board and none is open there. */
export function openIncident(state: GameState, window: WindowId): void {
  const target = getWindow(state, window);
  if (target.incident) return;
  const incident = { window, startTick: state.tick, endTick: null, outcome: 'open' as const };
  target.incident = incident;
  state.incidents.push(incident);
  state.events.push({ type: 'IncidentOpened', window });
}

export function closeIncident(
  state: GameState,
  window: WindowId,
  outcome: Exclude<IncidentOutcome, 'open'>,
): void {
  const target = getWindow(state, window);
  const incident = target.incident;
  if (!incident) return;
  incident.endTick = state.tick;
  incident.outcome = outcome;
  target.incident = null;
  state.events.push({ type: 'IncidentClosed', window, answered: outcome === 'answered' });
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const high = sorted[middle] ?? 0;
  if (sorted.length % 2 === 1) return high;
  const low = sorted[middle - 1] ?? 0;
  return (low + high) / 2;
}

export function getMetrics(state: GameState): Metrics {
  const { shots, hits } = state.stats;
  const answered = state.incidents.filter((incident) => incident.outcome === 'answered');
  const reactions = answered.flatMap((incident) =>
    incident.endTick === null ? [] : [incident.endTick - incident.startTick],
  );
  const total = state.incidents.length;
  return {
    aim: shots === 0 ? 'N/A' : hits / shots,
    reactionSeconds: reactions.length === 0 ? 'N/A' : median(reactions) / TICK_RATE,
    awareness: total === 0 ? 'N/A' : answered.length / total,
    attended: answered.length,
    incidents: total,
  };
}
