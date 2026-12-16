import { describe, expect, it } from 'vitest';
import { BLOCK_TICKS, RUN_TICKS, UI } from '../config';
import { windowYaw } from '../render/look';
import { addEnemy, emptyState, setBoards } from '../simulation/testing';
import {
  buildHudView,
  dangerArrow,
  flashesForTick,
  helpText,
  hudWarnings,
  secondsLeft,
  waveAt,
  weaponText,
  windowCards,
  wrapAngle,
} from './hudModel';

describe('clock and wave', () => {
  it('counts down from 2:15 and never goes below zero', () => {
    expect(secondsLeft(0)).toBe(135);
    expect(buildHudView(emptyState(), { yaw: 0 }, null).clock).toBe('2:15');
    expect(secondsLeft(RUN_TICKS)).toBe(0);
    expect(secondsLeft(RUN_TICKS + 500)).toBe(0);
  });

  it('shows the wave from the block the tick belongs to', () => {
    expect(waveAt(0)).toBe(1);
    expect(waveAt(BLOCK_TICKS - 1)).toBe(1);
    expect(waveAt(BLOCK_TICKS)).toBe(2);
    expect(waveAt(RUN_TICKS)).toBe(5);
  });
});

describe('dangerArrow', () => {
  it('is empty without a danger', () => {
    const state = emptyState();
    addEnemy(state, { window: 1, phase: 'walking' });
    expect(dangerArrow(state, 0)).toBeNull();
  });

  it('points toward the window, clockwise from straight ahead', () => {
    const state = emptyState();
    addEnemy(state, { window: 1, phase: 'attacking' });
    expect(dangerArrow(state, 0)?.angle).toBeCloseTo(Math.PI / 2);
    expect(dangerArrow(state, windowYaw(2))?.angle).toBeCloseTo(-Math.PI / 2);
  });

  it('wraps behind the player to the shortest turn', () => {
    const state = emptyState();
    addEnemy(state, { window: 3, phase: 'attacking' });
    expect(dangerArrow(state, 0)?.angle).toBeCloseTo(-Math.PI / 2);
    expect(wrapAngle(3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(wrapAngle(-3 * Math.PI)).toBeCloseTo(Math.PI);
  });

  it('prefers inside over climbing over at-window, then the closest', () => {
    const state = emptyState();
    addEnemy(state, { window: 0, phase: 'attacking' });
    addEnemy(state, { window: 1, phase: 'climbing' });
    expect(dangerArrow(state, 0)?.window).toBe(1);
    addEnemy(state, { window: 2, phase: 'inside' });
    expect(dangerArrow(state, 0)?.window).toBe(2);
    expect(dangerArrow(state, 0)?.kind).toBe('INSIDE');
  });

  it('hides while the danger is already near the view centre', () => {
    const state = emptyState();
    addEnemy(state, { window: 0, phase: 'attacking' });
    expect(dangerArrow(state, UI.hud.arrowHideAngle / 2)).toBeNull();
    expect(dangerArrow(state, UI.hud.arrowHideAngle * 2)).not.toBeNull();
  });
});

describe('warnings', () => {
  it('lists the worst first, once per kind and window, with the window letter', () => {
    const state = emptyState();
    addEnemy(state, { window: 0, phase: 'attacking' });
    addEnemy(state, { window: 0, phase: 'attacking' });
    addEnemy(state, { window: 1, phase: 'climbing' });
    addEnemy(state, { window: 3, phase: 'inside' });
    expect(hudWarnings(state).map((warning) => warning.text)).toEqual([
      'INSIDE · D',
      'CLIMBING · B',
      'AT WINDOW · A',
    ]);
  });

  it('is capped', () => {
    const state = emptyState();
    for (const window of [0, 1, 2, 3] as const) addEnemy(state, { window, phase: 'attacking' });
    expect(hudWarnings(state)).toHaveLength(UI.hud.maxWarnings);
  });
});

describe('window cards', () => {
  it('shows boards, an open window and the alert mark', () => {
    const state = emptyState();
    setBoards(state, 0, 0);
    setBoards(state, 1, 2);
    addEnemy(state, { window: 0, phase: 'attacking' });
    const cards = windowCards(state, 1);
    expect(cards.map((card) => card.text)).toEqual(['A OPEN !', 'B ██·', 'C ███', 'D ███']);
    expect(cards.map((card) => card.selected)).toEqual([false, true, false, false]);
  });
});

describe('flashesForTick', () => {
  it('shows a head, kill, hit and damage flash, and not a plain hit on a kill', () => {
    expect(
      flashesForTick([{ type: 'Kill', enemyId: 1, window: 0, points: 100, head: true }], 1),
    ).toEqual(['head']);
    expect(
      flashesForTick([{ type: 'Kill', enemyId: 1, window: 0, points: 100, head: false }], 1),
    ).toEqual(['kill']);
    expect(flashesForTick([], 1)).toEqual(['hit']);
    expect(flashesForTick([{ type: 'PlayerHit', enemyId: 2, damage: 10, hp: 90 }], 0)).toEqual([
      'damage',
    ]);
    expect(flashesForTick([], 0)).toEqual([]);
  });
});

describe('help and weapon text', () => {
  it('explains the broken window being looked at', () => {
    const state = emptyState();
    expect(helpText(state, 0)).toBeNull();
    setBoards(state, 0, 1);
    expect(helpText(state, 0)).toBe('WINDOW A · HOLD RIGHT TO PLACE WOOD');
    expect(helpText(state, 2)).toBeNull();
  });

  it('shows reload time, repair progress and the gold box in that order', () => {
    const state = emptyState();
    state.goldBox = { window: 2, expiresTick: 10, rewardIndex: 0 };
    expect(helpText(state, null)).toBe('GOLD BOX AT WINDOW C · SHOOT IT');
    state.player.repair = { window: 0, progress: 30 };
    expect(helpText(state, null)).toBe('PLACING WOOD · 50%');
    state.player.reload = 72;
    expect(helpText(state, null)).toBe('RELOADING · 1.2 S');
  });

  it('names the weapon and its ammo', () => {
    const state = emptyState();
    expect(weaponText(state)).toBe('SENTINEL · 8');
    state.player.reload = 10;
    expect(weaponText(state)).toBe('SENTINEL · RELOADING');
  });
});
