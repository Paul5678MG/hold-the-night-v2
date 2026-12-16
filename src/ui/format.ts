import type { Metric } from '../simulation/metrics';

/** Whole seconds as m:ss. */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const seconds = safe % 60;
  return `${Math.floor(safe / 60)}:${seconds.toString().padStart(2, '0')}`;
}

export function formatPercent(metric: Metric): string {
  return metric === 'N/A' ? 'N/A' : `${Math.round(metric * 100)}%`;
}

export function formatSecondsMetric(metric: Metric): string {
  return metric === 'N/A' ? 'N/A' : `${metric.toFixed(1)}s`;
}

export function formatScore(score: number): string {
  return Math.max(0, Math.round(score)).toLocaleString('en-US');
}
