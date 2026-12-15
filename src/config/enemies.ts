export type EnemyKind = 'walker' | 'runner' | 'brute';

export interface EnemyConfig {
  readonly hp: number;
  readonly speed: number;
  readonly damage: number;
  readonly attackTicks: number;
  readonly boardTicks: number;
  readonly points: number;
  readonly cloth: string;
}

export const ENEMY_KINDS: readonly EnemyKind[] = ['walker', 'runner', 'brute'];

export const ENEMIES: Readonly<Record<EnemyKind, EnemyConfig>> = {
  walker: {
    hp: 80,
    speed: 1.6,
    damage: 10,
    attackTicks: 90,
    boardTicks: 90,
    points: 100,
    cloth: '#427477',
  },
  runner: {
    hp: 60,
    speed: 3.2,
    damage: 15,
    attackTicks: 72,
    boardTicks: 72,
    points: 150,
    cloth: '#bf5638',
  },
  brute: {
    hp: 180,
    speed: 1.0,
    damage: 25,
    attackTicks: 120,
    boardTicks: 60,
    points: 250,
    cloth: '#796095',
  },
};

export const ENEMY_SKIN = '#94bc9a';
export const ENEMY_EYES = '#ff6b29';
