import { describe, expect, it } from 'vitest';
import { BOOTH } from '../config';
import { createSettingsStore, defaultSettings } from '../persistence/settings';
import { createSafeStorage } from '../persistence/storage';
import type { Settings } from '../persistence/types';
import { createBoothFlow } from './flow';
import { createVisitorSession } from './visitor';

const SECOND = 1000;
it('keeps personal records per mode and clears both on visitor reset', () => {
  const { visitor } = setup();
  visitor.recordScore(900, 'sprint');
  visitor.recordScore(200, 'freeMove');
  expect(visitor.personalBest('freeMove')).toBe(200);
  expect(visitor.personalBest('sprint')).toBe(900);
  visitor.reset();
  expect(visitor.personalBest('freeMove')).toBe(0);
  expect(visitor.personalBest('sprint')).toBe(0);
});

function fakeStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, value),
  };
}

function setup(start = 0) {
  const real = fakeStorage();
  const store = createSettingsStore(createSafeStorage(() => real));
  const applied: Settings[] = [];
  const visitor = createVisitorSession(store, (settings) => applied.push(settings));
  const events: string[] = [];
  const flow = createBoothFlow(
    {
      onAbandon: () => events.push('abandon'),
      onIdleReset: () => {
        events.push('reset');
        visitor.reset();
      },
    },
    start,
  );
  return { store, visitor, applied, events, flow };
}

describe('visitor settings', () => {
  it('starts from the operator defaults and applies them', () => {
    const { visitor, applied } = setup();
    expect(visitor.settings()).toEqual(defaultSettings());
    expect(applied).toEqual([defaultSettings()]);
  });

  it('changes volume and sensitivity, clamps them and keeps them for the same visitor', () => {
    const { visitor, store, applied } = setup();
    visitor.update({ volume: 0.2 });
    visitor.update({ sensitivity: 5 });
    visitor.update({ muted: true });
    expect(visitor.settings()).toEqual({
      volume: 0.2,
      sensitivity: BOOTH.limits.sensitivity.max,
      muted: true,
    });
    expect(store.load()).toEqual(visitor.settings());
    expect(applied.at(-1)).toEqual(visitor.settings());
  });
});

describe('idle reset', () => {
  it('returns to the lobby after 25 s with the defaults and no personal best', () => {
    const { visitor, store, flow, events, applied } = setup();
    visitor.update({ volume: 0.1, sensitivity: 1.9, muted: true });
    visitor.recordScore(4000, 'sprint');
    flow.start(0);
    flow.runEnded(1000);
    expect(flow.phase()).toBe('results');

    flow.tick(1000 + BOOTH.idleResetMs - 1);
    expect(events).toEqual([]);
    expect(visitor.settings().volume).toBe(0.1);

    flow.tick(1000 + BOOTH.idleResetMs);
    expect(events).toEqual(['reset']);
    expect(flow.phase()).toBe('lobby');
    expect(visitor.settings()).toEqual(defaultSettings());
    expect(store.load()).toEqual(defaultSettings());
    expect(applied.at(-1)).toEqual(defaultSettings());
    expect(visitor.personalBest('sprint')).toBe(0);
  });

  it('counts activity on the lobby and on results as not idle', () => {
    const { visitor, flow, events } = setup();
    visitor.update({ volume: 0.3 });
    flow.activity(20 * SECOND);
    flow.tick(40 * SECOND);
    expect(events).toEqual([]);
    expect(visitor.settings().volume).toBe(0.3);
    flow.tick(45 * SECOND);
    expect(events).toEqual(['reset']);
    expect(visitor.settings().volume).toBe(defaultSettings().volume);
  });

  it('never resets during a run, whatever the time', () => {
    const { flow, events } = setup();
    flow.start(0);
    flow.activity(1);
    flow.tick(10 * 60 * SECOND);
    expect(events).toEqual([]);
    expect(flow.phase()).toBe('playing');
  });

  it('ignores activity while a run is on', () => {
    const { flow } = setup();
    flow.start(0);
    flow.runEnded(10 * SECOND);
    flow.start(11 * SECOND);
    flow.activity(500 * SECOND);
    flow.runEnded(12 * SECOND);
    flow.tick(12 * SECOND + BOOTH.idleResetMs);
    expect(flow.phase()).toBe('lobby');
  });

  it('keeps counting from the moment the results appear', () => {
    const { flow, events } = setup();
    flow.start(0);
    flow.runEnded(100 * SECOND);
    flow.tick(100 * SECOND + BOOTH.idleResetMs - 1);
    expect(events).toEqual([]);
    flow.tick(100 * SECOND + BOOTH.idleResetMs);
    expect(events).toEqual(['reset']);
  });
});

describe('focus loss', () => {
  it('offers Resume for 20 s and then resumes the same run', () => {
    const { flow, events } = setup();
    flow.start(0);
    flow.focusLost(30 * SECOND);
    expect(flow.phase()).toBe('focusLost');
    expect(flow.resumeSecondsLeft(30 * SECOND)).toBe(20);
    expect(flow.resumeSecondsLeft(40 * SECOND + 1)).toBe(10);
    flow.tick(49 * SECOND);
    expect(flow.resume(49 * SECOND)).toBe(true);
    expect(flow.phase()).toBe('playing');
    flow.tick(10 * 60 * SECOND);
    expect(events).toEqual([]);
  });

  it('abandons the run after 20 s and wipes the visitor', () => {
    const { visitor, flow, events } = setup();
    visitor.update({ sensitivity: 0.4 });
    flow.start(0);
    flow.focusLost(30 * SECOND);
    flow.tick(30 * SECOND + BOOTH.resumeLimitMs - 1);
    expect(events).toEqual([]);
    flow.tick(30 * SECOND + BOOTH.resumeLimitMs);
    expect(events).toEqual(['abandon', 'reset']);
    expect(flow.phase()).toBe('lobby');
    expect(visitor.settings()).toEqual(defaultSettings());
  });

  it('refuses a late Resume', () => {
    const { flow } = setup();
    flow.start(0);
    flow.focusLost(5 * SECOND);
    expect(flow.resume(5 * SECOND + BOOTH.resumeLimitMs)).toBe(false);
  });

  it('ignores focus loss outside a run', () => {
    const { flow } = setup();
    flow.focusLost(1);
    expect(flow.phase()).toBe('lobby');
  });

  it('shows the results when the run ends while focus is lost', () => {
    const { flow, events } = setup();
    flow.start(0);
    flow.focusLost(10 * SECOND);
    flow.runEnded(15 * SECOND);
    expect(flow.phase()).toBe('results');
    flow.tick(10 * SECOND + BOOTH.resumeLimitMs);
    expect(events).toEqual([]);
  });

  it('does not start a run from the wrong phase', () => {
    const { flow } = setup();
    expect(flow.start(0)).toBe(true);
    expect(flow.start(1)).toBe(false);
    expect(flow.resume(1)).toBe(false);
  });
});
