import { describe, expect, it } from 'vitest';
import { killEnemy } from './enemies';
import { closeIncident, getMetrics, openIncident } from './metrics';
import { resolveShots } from './player';
import { step } from './step';
import { addEnemy, emptyState, hitAll, input, missAll, runTicks, setBoards } from './testing';
import type { GameState, WindowId } from './types';
import { getWindow } from './windows';

function incidentAt(state: GameState, window: WindowId, start: number, end: number | null): void {
  state.tick = start;
  openIncident(state, window);
  if (end !== null) {
    state.tick = end;
    closeIncident(state, window, 'answered');
  }
}

describe('incidents: how they open', () => {
  it('opens when a window loses a board, at that tick', () => {
    const state = emptyState();
    state.tick = 5;
    addEnemy(state, { window: 2, phase: 'attacking', timer: 89 });
    runTicks(state, 1);
    expect(state.incidents).toEqual([{ window: 2, startTick: 5, endTick: null, outcome: 'open' }]);
    expect(getWindow(state, 2).incident).toBe(state.incidents[0]);
    expect(state.events).toContainEqual({ type: 'IncidentOpened', window: 2 });
  });

  it('does not open a second one while one is open at the same window', () => {
    const state = emptyState();
    addEnemy(state, { window: 2, phase: 'attacking' });
    runTicks(state, 180);
    expect(getWindow(state, 2).boards).toBe(1);
    expect(state.incidents).toHaveLength(1);
  });

  it('opens a new one after the previous incident of the window closed', () => {
    const state = emptyState();
    addEnemy(state, { window: 2, phase: 'attacking' });
    runTicks(state, 90);
    closeIncident(state, 2, 'answered');
    runTicks(state, 90);
    expect(state.incidents).toHaveLength(2);
  });

  it('keeps two incidents at two windows independent', () => {
    const state = emptyState();
    addEnemy(state, { window: 0, phase: 'attacking', timer: 89 });
    addEnemy(state, { window: 3, phase: 'attacking', timer: 89 });
    runTicks(state, 1);
    expect(state.incidents.map((i) => i.window)).toEqual([0, 3]);
    const attacker = state.enemies.find((e) => e.window === 0);
    if (!attacker) throw new Error('missing enemy');
    killEnemy(state, attacker, true);
    expect(getWindow(state, 0).incident).toBeNull();
    expect(getWindow(state, 3).incident).not.toBeNull();
  });
});

describe('incidents: only a kill at the contact line or while climbing answers', () => {
  it('closes as answered when the first enemy of the queue (attacking) is killed', () => {
    const state = emptyState();
    const enemy = addEnemy(state, { window: 0, phase: 'attacking', timer: 89 });
    runTicks(state, 11);
    expect(state.incidents[0]?.startTick).toBe(0);
    state.tick = 20;
    runTicks(state, 1, input({ fireEdge: true }), hitAll(enemy.id, true));
    const incident = state.incidents[0];
    expect(enemy.phase).toBe('dead');
    expect(incident).toMatchObject({ outcome: 'answered', endTick: 20 });
    expect(getWindow(state, 0).incident).toBeNull();
    expect(state.events).toContainEqual({ type: 'IncidentClosed', window: 0, answered: true });
  });

  it('closes as answered when a climbing enemy is killed', () => {
    const state = emptyState();
    setBoards(state, 1, 0);
    state.tick = 3;
    openIncident(state, 1);
    const enemy = addEnemy(state, { window: 1, phase: 'climbing' });
    state.tick = 10;
    killEnemy(state, enemy, false);
    expect(state.incidents[0]).toMatchObject({ outcome: 'answered', startTick: 3, endTick: 10 });
  });

  it('stays open when an enemy that is walking is killed', () => {
    const state = emptyState();
    openIncident(state, 0);
    const walking = addEnemy(state, { window: 0, phase: 'walking' });
    killEnemy(state, walking, false);
    expect(getWindow(state, 0).incident).not.toBeNull();
    expect(state.incidents[0]?.outcome).toBe('open');
  });

  it('stays open when an enemy queued behind the first one is killed', () => {
    const state = emptyState();
    openIncident(state, 0);
    addEnemy(state, { window: 0, phase: 'attacking' });
    const queued = addEnemy(state, { window: 0, phase: 'queued' });
    killEnemy(state, queued, true);
    expect(getWindow(state, 0).incident).not.toBeNull();
    expect(state.stats.kills).toBe(1);
  });

  it('stays open when an enemy inside is killed', () => {
    const state = emptyState();
    openIncident(state, 0);
    const inside = addEnemy(state, { window: 0, phase: 'inside' });
    killEnemy(state, inside, false);
    expect(getWindow(state, 0).incident).not.toBeNull();
  });

  it('stays open when the enemy killed is at another window', () => {
    const state = emptyState();
    openIncident(state, 0);
    const other = addEnemy(state, { window: 1, phase: 'attacking' });
    killEnemy(state, other, false);
    expect(getWindow(state, 0).incident).not.toBeNull();
  });

  it('still gives the kill points for an approaching enemy', () => {
    const state = emptyState();
    const walking = addEnemy(state, { window: 0, phase: 'walking' });
    killEnemy(state, walking, false);
    expect(state.score).toBe(100);
  });

  it('answers through a shot in the same tick as the resolver result', () => {
    const state = emptyState();
    openIncident(state, 0);
    const enemy = addEnemy(state, { window: 0, phase: 'attacking' });
    resolveShots(state, { weapon: 'sentinel', pellets: 1, spread: 0 }, [
      { target: 'enemy', enemyId: enemy.id, head: true },
    ]);
    expect(state.incidents[0]?.outcome).toBe('answered');
  });
});

describe('incidents: repair and entry', () => {
  it('closes as answered when a repair finishes at that window, reaction = tick difference', () => {
    const state = emptyState();
    setBoards(state, 0, 1);
    openIncident(state, 0);
    runTicks(state, 60, input({ repairWindow: 0 }));
    expect(state.incidents[0]).toMatchObject({ outcome: 'answered', startTick: 0, endTick: 59 });
    expect(getMetrics(state).reactionSeconds).toBeCloseTo(59 / 60, 10);
  });

  it('does not close an incident at another window when a repair finishes', () => {
    const state = emptyState();
    setBoards(state, 0, 1);
    setBoards(state, 1, 1);
    openIncident(state, 1);
    runTicks(state, 60, input({ repairWindow: 0 }));
    expect(getWindow(state, 1).incident).not.toBeNull();
  });

  it('closes as missed when an enemy gets inside', () => {
    const state = emptyState();
    setBoards(state, 2, 0);
    openIncident(state, 2);
    const enemy = addEnemy(state, { window: 2, phase: 'climbing', timer: 77 });
    runTicks(state, 1);
    expect(enemy.phase).toBe('inside');
    expect(state.incidents[0]).toMatchObject({ outcome: 'missed', endTick: 0 });
    expect(state.events).toContainEqual({ type: 'IncidentClosed', window: 2, answered: false });
  });

  it('does not open an incident when a board is only placed', () => {
    const state = emptyState();
    setBoards(state, 0, 1);
    runTicks(state, 60, input({ repairWindow: 0 }));
    expect(state.incidents).toHaveLength(0);
  });
});

describe('metrics', () => {
  it('shows N/A with no data', () => {
    const state = emptyState();
    expect(getMetrics(state)).toEqual({
      aim: 'N/A',
      reactionSeconds: 'N/A',
      awareness: 'N/A',
      attended: 0,
      incidents: 0,
    });
  });

  it('gives aim as hits over shots', () => {
    const state = emptyState();
    state.stats.shots = 2;
    state.stats.hits = 1;
    expect(getMetrics(state).aim).toBe(0.5);
    state.stats.hits = 0;
    expect(getMetrics(state).aim).toBe(0);
  });

  it('gives aim 1/2 after one hit and one miss through the firing API', () => {
    const state = emptyState();
    const enemy = addEnemy(state, { window: 0, phase: 'attacking', kind: 'brute' });
    step(state, input({ fireEdge: true }), hitAll(enemy.id));
    state.tick = 20;
    step(state, input({ fireEdge: true }), missAll);
    expect(getMetrics(state).aim).toBe(0.5);
  });

  it('gives the median reaction in seconds of the answered incidents', () => {
    const state = emptyState();
    incidentAt(state, 0, 0, 10);
    incidentAt(state, 1, 100, 120);
    incidentAt(state, 2, 200, 240);
    expect(getMetrics(state).reactionSeconds).toBeCloseTo(20 / 60, 10);
  });

  it('averages the two middle reactions when the count is even', () => {
    const state = emptyState();
    incidentAt(state, 0, 0, 10);
    incidentAt(state, 1, 100, 120);
    expect(getMetrics(state).reactionSeconds).toBeCloseTo(15 / 60, 10);
  });

  it('gives awareness as answered over all incidents, and counts the open ones', () => {
    const state = emptyState();
    incidentAt(state, 0, 0, 10);
    incidentAt(state, 1, 100, null);
    incidentAt(state, 2, 200, null);
    state.tick = 210;
    closeIncident(state, 2, 'missed');
    const metrics = getMetrics(state);
    expect(metrics.incidents).toBe(3);
    expect(metrics.attended).toBe(1);
    expect(metrics.awareness).toBeCloseTo(1 / 3, 10);
  });

  it('has awareness 0 and reaction N/A when incidents happened but none was answered', () => {
    const state = emptyState();
    incidentAt(state, 0, 0, null);
    const metrics = getMetrics(state);
    expect(metrics.awareness).toBe(0);
    expect(metrics.reactionSeconds).toBe('N/A');
  });
});
