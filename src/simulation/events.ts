import type { GoldBoxReward } from '../config';
import type { RunStatus, WeaponId, WindowId } from './types';

export type GameEvent =
  | { readonly type: 'WaveStart'; readonly wave: number }
  | { readonly type: 'Spawn'; readonly enemyId: number; readonly window: WindowId }
  | { readonly type: 'Shot'; readonly weapon: WeaponId }
  | { readonly type: 'ReloadStart'; readonly weapon: WeaponId }
  | { readonly type: 'ReloadEnd'; readonly weapon: WeaponId }
  | {
      readonly type: 'Kill';
      readonly enemyId: number;
      readonly window: WindowId;
      readonly points: number;
      readonly head: boolean;
    }
  | {
      readonly type: 'BoardBroken';
      readonly window: WindowId;
      readonly boards: number;
      readonly enemyId: number;
    }
  | { readonly type: 'BoardPlaced'; readonly window: WindowId; readonly boards: number }
  | { readonly type: 'ClimbStart'; readonly enemyId: number; readonly window: WindowId }
  | { readonly type: 'EnemyInside'; readonly enemyId: number; readonly window: WindowId }
  | {
      readonly type: 'PlayerHit';
      readonly enemyId: number;
      readonly damage: number;
      readonly hp: number;
    }
  | { readonly type: 'IncidentOpened'; readonly window: WindowId }
  | { readonly type: 'IncidentClosed'; readonly window: WindowId; readonly answered: boolean }
  | { readonly type: 'GoldBoxAppeared'; readonly window: WindowId }
  | { readonly type: 'GoldBoxCollected'; readonly reward: GoldBoxReward }
  | { readonly type: 'GoldBoxExpired' }
  | { readonly type: 'BlockEnd'; readonly wave: number; readonly cleared: boolean }
  | { readonly type: 'RunEnd'; readonly status: RunStatus };
