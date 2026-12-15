import { GOLD_BOX, PLAYER, WEAPONS } from '../config';
import type { GoldBoxReward } from '../config';
import type { GameState } from './types';
import { toWindowId } from './windows';

/** Appears at the end of blocks 1 to 4 in window (wave - 1) mod 4. */
export function spawnGoldBox(state: GameState, wave: number): void {
  if (!GOLD_BOX.rewards[wave - 1]) return;
  const window = toWindowId(wave - 1);
  state.goldBox = {
    window,
    expiresTick: state.tick + GOLD_BOX.lifetimeTicks,
    rewardIndex: wave - 1,
  };
  state.events.push({ type: 'GoldBoxAppeared', window });
}

export function expireGoldBox(state: GameState): void {
  if (state.goldBox && state.tick >= state.goldBox.expiresTick) {
    state.goldBox = null;
    state.events.push({ type: 'GoldBoxExpired' });
  }
}

/** A weapon always arrives with a full magazine, no reload and no cooldown, even if already held. */
export function applyReward(state: GameState, reward: GoldBoxReward): void {
  const player = state.player;
  if (reward.kind === 'health') {
    player.hp = Math.min(PLAYER.maxHp, player.hp + reward.amount);
    return;
  }
  player.weapon = reward.weapon;
  player.ammo = WEAPONS[reward.weapon].magazine;
  player.reload = null;
  player.nextShotTick = 0;
}

export function collectGoldBox(state: GameState): void {
  const box = state.goldBox;
  if (!box) return;
  const reward = GOLD_BOX.rewards[box.rewardIndex];
  state.goldBox = null;
  if (!reward) return;
  applyReward(state, reward);
  state.events.push({ type: 'GoldBoxCollected', reward });
}
