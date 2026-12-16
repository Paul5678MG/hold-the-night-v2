import { describe, expect, it } from 'vitest';
import { emptyState } from '../simulation/testing';
import { buildResultsView, recordLine, summarizeRun } from './resultsModel';

describe('buildResultsView', () => {
  it('shows N/A where there is no data and all twelve figures in order', () => {
    const state = emptyState();
    state.status = 'overrun';
    state.tick = 25 * 60;
    state.stats.damageTaken = 100;
    const view = buildResultsView(state);
    expect(view.heading).toBe('EVENT SPRINT / OVERRUN');
    expect(view.score).toBe('0 PTS');
    expect(view.rows.map((row) => row.label)).toEqual([
      'Wave',
      'Kills',
      'Headshots',
      'Aim',
      'Reaction',
      'Awareness',
      'Attended',
      'Combo',
      'Time',
      'Damage',
      'Repairs',
      'Cleared',
    ]);
    const values = Object.fromEntries(view.rows.map((row) => [row.label, row.value]));
    expect(values).toMatchObject({
      Wave: '1',
      Aim: 'N/A',
      Reaction: 'N/A',
      Awareness: 'N/A',
      Attended: '0/0',
      Time: '0:25',
      Damage: '100',
    });
  });

  it('formats a survived run', () => {
    const state = emptyState();
    state.status = 'survived';
    state.tick = 135 * 60;
    state.score = 12345;
    state.stats.shots = 10;
    state.stats.hits = 7;
    const view = buildResultsView(state);
    expect(view.heading).toBe('EVENT SPRINT / SURVIVED');
    expect(view.score).toBe('12,345 PTS');
    expect(view.rows.find((row) => row.label === 'Aim')?.value).toBe('70%');
    expect(view.rows.find((row) => row.label === 'Time')?.value).toBe('2:15');
    expect(view.rows.find((row) => row.label === 'Wave')?.value).toBe('5');
  });
});

describe('recordLine', () => {
  it('matches the reference for a first, empty run', () => {
    expect(
      recordLine({ score: 0, personalBest: 0, previousBest: null, place: 1, saved: true }),
    ).toBe('Personal best (this visit) 0 · Local record — · Place #1');
  });

  it('marks a new record, an unranked run and unsaved storage', () => {
    expect(
      recordLine({ score: 900, personalBest: 900, previousBest: 500, place: 1, saved: true }),
    ).toBe('Personal best (this visit) 900 · Local record 500 · Place #1 · NEW RECORD');
    expect(
      recordLine({ score: 100, personalBest: 900, previousBest: 500, place: null, saved: false }),
    ).toBe(
      'Personal best (this visit) 900 · Local record 500 · Not ranked · Not saved on this device',
    );
  });
});

describe('summarizeRun', () => {
  it('keeps what the ranking needs and zero accuracy when nothing was fired', () => {
    const state = emptyState();
    state.status = 'overrun';
    state.score = 900;
    state.stats.cleared = 2;
    state.stats.damageTaken = 40;
    expect(summarizeRun(state)).toMatchObject({
      score: 900,
      cleared: 2,
      damage: 40,
      accuracy: 0,
      status: 'overrun',
    });
    state.stats.shots = 4;
    state.stats.hits = 3;
    expect(summarizeRun(state).accuracy).toBe(0.75);
  });
});
