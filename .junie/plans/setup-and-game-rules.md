---
sessionId: session-261215-110707-1s64
---

# Requirements

### Overview & Goals
Task 1 of HOLD THE NIGHT. The repo only has `AGENTS.md` and `docs/`. This task adds the toolchain and the full rules from SPEC section 3 as a deterministic, headless simulation with unit tests. No rendering, UI, audio or persistence.

### In Scope
- Tooling: Vite, strict TypeScript, `@babylonjs/core`, Vitest, Playwright, ESLint, Prettier.
- npm scripts: `dev`, `build`, `preview`, `typecheck`, `lint`, `test`, `test:e2e`.
- `src/config`: every tuning number from SPEC sections 2 and 3.
- `src/simulation`: player, weapons, enemies, windows and boards, repair, climbing, waves, score and combo, gold box, metrics.
- Unit tests for waves, weapons, boards, repair, climbing, score, combo, gold box and metrics.
- A minimal `index.html` and `src/main.ts` stub so `build` works, and one trivial Playwright smoke test so `test:e2e` runs.
- Entry in `docs/DEVELOPMENT_LOG.md`.

### Out of Scope
- Babylon scene, models, HUD, lobby, results, audio, persistence, leaderboard, booth behaviour (section 5).
- Commits, pushes, deploys.
- Anything from the earlier prototype folder (not opened).

### Assumptions 1 to 8 (approved)
1. The simulation has no geometry. Render will do the ray casting later. Each tick the input carries only the fire edge and hold, and the window being looked at while right click is held (or none). When a shot happens, the simulation asks the caller to resolve its pellets and applies the results (see Firing API below). Damage, ammo and score come from those results.
2. "Contact line" is the zombie wait position (z 7.48), so spawn is at z 14.13. Queue slots are 1.18 m apart behind the first. Lane distances are 1-D along each window axis.
3. Fractional shot interval 7.5 ticks (Arc Rifle) uses a cooldown accumulator so the average is exactly 7.5 ticks, in whole 60 Hz ticks.
4. Combo counts the current kill, so the first kill gets +0 and the second +10, capped at +40.
5. Run length is 8100 ticks (135 s). Block k starts at (k-1)*1620 ticks. Spawn tick formula uses the SPEC literals (300 and (27-8)*60).
6. The run ends as overrun when HP reaches 0, or survived at tick 8100 (+500).
7. "Cleared" means blocks whose enemies were all dead at block end (earning +200).
8. Seeded randomness is not needed (waves are fully deterministic). If any is needed later it will use a seeded PRNG in `src/simulation`.

### Corrections from review (all approved, each gets its own test)
1. **One firing API.** `tryFire` decides whether a shot happens. `resolveShots` applies its hits in the same tick. `shots` is removed from `TickInput`.
2. **Accuracy.** One trigger shot is one shot, and one hit if at least one pellet connects with an enemy. The Breaker never counts six shots.
3. **No boards on arrival.** A zombie that reaches the front of a window with 0 boards starts climbing at once, without waiting a board interval.
4. **Gold box.** HP is capped at 100. A new weapon arrives with a full magazine and cancels any reload in progress.
5. **Repair and incidents.** Repair cannot start while reloading or when the window already has 3 boards. It can start on a window with 0 boards. For incidents, only a kill at the contact line or while climbing counts as a response. A kill on a zombie still approaching (walking or queued behind the first) does not.

### Assumptions 9 to 14 (approved)
9. `step` stays the only per-tick entry point. It takes a `resolve` callback that render will implement with ray casting. `step` calls `tryFire`, then the callback, then `resolveShots`, all in the same tick. Tests pass a stub callback. `tryFire` and `resolveShots` are also exported and tested directly.
10. If any pellet of a shot hits the gold box, the box is collected and that trigger shot is not counted for accuracy (no shot, no hit). Pellets of the same shot that hit enemies still deal damage.
11. At the contact line means the enemy is the first of the window queue (phase `attacking`, shooting at the boards or arrived at a window with 0 boards). Enemies in phase `waiting`, `walking` or `queued` are approaching. Enemies `inside` are not a response either, and an entry closes the incident as missed.
12. If right click is still held when a reload ends, repair starts then (progress from 0). A repair attempt on a full window is ignored, does not block firing and has no progress. Firing is blocked only while repair progress is active.
13. A new weapon from the gold box is also given if the player already has it (Breaker after block 4). The magazine is refilled, the reload cancelled and the shot cooldown cleared. The Sentinel is never given back.
14. (Approved correction) A climbing zombie keeps the front slot of its window queue until it is inside. The next zombie waits 1.18 m behind and only moves to the front after that, so only one zombie climbs per window at a time.

### Acceptance
`typecheck`, `lint`, `test` and `build` all pass. `test:e2e` runs the smoke test. I will report the real results.

# Technical Design

### Current Implementation
Empty repo: `AGENTS.md`, `docs/SPEC.md`, `docs/DEVELOPMENT_LOG.md`, `docs/PROVENANCE.md`, reference images, `.gitignore`. No `package.json` yet.

### Key Decisions
- **Pure step function.** `step(state, input): void` mutates one `GameState` per fixed tick. It has no clock, DOM, Babylon or `Math.random`. Same inputs give identical states, so tests are plain tick loops.
- **Events out.** `step` pushes typed events (`Kill`, `BoardBroken`, `BoardPlaced`, `ClimbStart`, `EnemyInside`, `PlayerHit`, `WaveStart`, `GoldBoxAppeared`, and so on) to `state.events`, cleared each tick, for the future render, audio and HUD.
- **Data-driven config.** `src/config` exports `as const` readonly tables. Nothing numeric is hard-coded in simulation, which only holds the formulas.
- **Small modules per rule**, each a pure function over state, called in a fixed order inside `step`.
- **Tooling.** ESLint flat config with `typescript-eslint` strict and no-explicit-any. Prettier config. A `tsconfig` with `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`. Playwright runs Chromium against `vite preview`. Vitest runs in node, no DOM. An ESLint rule bans `Math.random`, `Date`, `performance` and DOM globals in `src/simulation` via `no-restricted-globals` and `no-restricted-properties`.
- **New dependencies** (all named in the task; versions pinned when installed): `vite`, `typescript`, `@babylonjs/core`, `vitest`, `@playwright/test`, `eslint`, `typescript-eslint`, `@eslint/js`, `globals`, `prettier`, `eslint-config-prettier`. No others.

### Tick order inside `step`
1. Clear events.
2. Wave spawner: enqueue due spawns (cap 24 alive; extras wait in order).
3. Player: weapon cooldown and reload timers, then `tryFire`. If it returns a `FireRequest`, call `resolve`, then `resolveShots` (gold box pellets first, then enemy hits, kills, score, accuracy and incident responses).
4. Repair: start check (not reloading, boards below 3), progress, then resolve (repair before breaks on the same tick).
5. Enemies: walk, queue, attack boards, climb, walk inside, melee.
6. Block end: +200 bonus, gold box spawn.
7. Combo timeout, metrics, end-of-run check.

### Data Models / Contracts
```ts
type WindowId = 0 | 1 | 2 | 3; // A B C D
type EnemyKind = 'walker' | 'runner' | 'brute';
type WeaponId = 'sentinel' | 'arc' | 'breaker';
type EnemyPhase = 'waiting' | 'walking' | 'queued' | 'attacking' | 'climbing' | 'inside' | 'dead';

interface TickInput {
  fire: boolean;                 // left button held
  fireEdge: boolean;             // pressed this tick (Sentinel, Breaker)
  repairWindow: WindowId | null; // right held and looking at that window
}                                // no `shots` field
interface FireRequest { weapon: WeaponId; pellets: number; spread: number; }
type PelletResult =
  | { target: 'miss' }
  | { target: 'goldBox' }
  | { target: 'enemy'; enemyId: number; head: boolean };
type ShotResolver = (request: FireRequest) => readonly PelletResult[]; // one result per pellet

function createGameState(): GameState;
function tryFire(state: GameState, input: TickInput): FireRequest | null;
function resolveShots(state: GameState, request: FireRequest, pellets: readonly PelletResult[]): void;
function step(state: GameState, input: TickInput, resolve: ShotResolver): void;
function buildWave(wave: 1|2|3|4|5): { tick: number; window: WindowId; kind: EnemyKind }[];
```

### Firing API
- `tryFire` is the only place that decides a shot happens. It checks the weapon cooldown, the magazine, reload, repair and the trigger mode (edge for Sentinel and Breaker, hold for Arc Rifle). When a shot happens it spends one round, sets the cooldown, may start the auto reload, and returns a `FireRequest`. Otherwise it returns `null`.
- `resolveShots` applies the pellet results from the same tick. Head hit is double damage. Kills give score, combo and incident responses. `stats.shots` goes up by 1 per request and `stats.hits` by 1 if at least one pellet has target `enemy`. If a pellet has target `goldBox`, the box reward is applied and that request is not counted at all.
- `step` calls them in that order within one tick, so a shot is never lost and no state carries over to the next tick.

### Rules touched by the corrections
- **Arrival with no boards:** in `enemies.ts`, when an enemy arrives at the front slot of its window queue and `boards === 0`, it goes straight to `climbing` (event `ClimbStart`) with no board timer.
- **Front slot while climbing:** a climbing enemy keeps the front slot of its window queue (z 7.48) until it is `inside`. The next enemy stays in its queue slot 1.18 m behind and only advances to the front after the climber is `inside`. So only one enemy climbs per window at a time. If the front enemy dies, the slot is released at once.
- **Gold box reward:** `applyReward` caps HP at `min(100, hp + 25)`. Weapon rewards set `weapon`, `ammo = magazine`, `reload = null` and `cooldown = 0`.
- **Repair start:** `canRepair(state, window)` is false while `player.reload !== null` or `windows[w].boards === 3`. It is true at 0 boards. Not holding or a failed check resets progress to 0.
- **Incident response:** `registerKill(state, enemy)` closes the incident of `enemy.window` as answered only if `enemy.phase` is `attacking` or `climbing` at the time of death. Other phases only update kill score.

`GameState` holds: `tick`, `player` (hp, weapon, ammo, cooldown, reload, repair progress and window), `windows[4]` (boards 0-3, queue, incident), `enemies[]`, `spawnQueue`, `score`, `combo`, `lastKillTick`, `goldBox`, `stats` (kills, headshots, shots, hits, damage, repairs, cleared), `metrics`, `status` (`running | survived | overrun`).

### File Structure
```
package.json, tsconfig.json, vite.config.ts, vitest config (in vite.config.ts)
eslint.config.js, .prettierrc, .prettierignore, playwright.config.ts
index.html
e2e/smoke.spec.ts
src/main.ts                        stub
src/config/{world,weapons,enemies,waves,scoring,index}.ts
src/simulation/
  types.ts  state.ts  step.ts  events.ts
  waves.ts  weapons.ts  player.ts  boards.ts  repair.ts
  enemies.ts  climbing.ts  score.ts  goldBox.ts  metrics.ts
  *.test.ts   (next to each rule module)
docs/DEVELOPMENT_LOG.md            new Task 1 entry
```
`.gitignore` is extended only if `dist`, `node_modules`, `test-results` and `playwright-report` are missing.

### Risks
- **Spec ambiguities** (listed in Requirements, Assumptions) could be wrong. They live in config or isolated functions so changes are cheap.
- **Float drift in 1-D positions.** Positions use per-tick speed (m/s / 60). Tests assert with tolerance and use tick counts for timing.
- **Same-tick ordering** (repair vs. break, last board vs. climb start). Fixed `step` order plus explicit tests.
- **Playwright browser download** needs network. If unavailable I will report it rather than fake the result.

# Testing

### Validation Approach
Tests are written first for each rule (red, then green). I run `npm run typecheck`, `lint`, `test`, `build` and `test:e2e`, and report the real output.

### Key Scenarios
- **Waves:** totals 8/12/16/20/24 per block (80 total). Kinds per block match 8/0/0, 8/4/0, 9/5/2, 10/7/3, 10/9/5. Spawn tick, window and kind formulas are checked against hand-computed values. The 24 alive cap holds and extras spawn in order. Survivors persist across blocks.
- **Weapons:** damage, magazine, cooldown, reload ticks for all three. Arc Rifle averages 7.5 ticks between shots. Breaker fires 6 pellets of 18, and a head hit deals double. Auto reload on an empty magazine. Firing is blocked while repairing or reloading. Sentinel does not fire when held.
- **Boards:** each board interval removes one board per enemy kind (90/72/60). Only the first in the queue attacks. Queue spacing is 1.18 m. The last board breaks the glass and the climb starts at once.
- **Repair:** 60 ticks restore one board. Release or window change resets progress. Repair resolves first on a tick shared with a break.
- **Climbing:** 78 ticks. The lane is kept even if a board is placed. The enemy then walks to 1.55 m and hits on each attack interval. Player HP drops and the run ends as overrun at 0.
- **Score and combo:** points per kind, +25 headshot, combo bonus capped at 40, reset after more than 5 s or on a player hit, +200 for a cleared block, +500 for survival.
- **Gold box:** appears at the end of blocks 1-4, in window (wave-1) mod 4, lasts 12 s. Rewards: Arc, Breaker, +25 HP, Breaker. The shot is not counted for accuracy.
- **Metrics:** incident open and close (repair, kill outside at that window, entry means missed). Median reaction. Awareness ratio. `N/A` when there is no data. Aim ratio.
- **Determinism:** two runs with the same scripted input and the same stub resolver end in deep-equal state.

### Tests for the five corrections
Each is a separate named test, written first:
1. **Firing API** (`player.test.ts`): `TickInput` has no `shots` (type check via `expectTypeOf`). `tryFire` returns `null` on cooldown, empty magazine, reload and repair, and a `FireRequest` otherwise. `step` with a stub resolver applies damage in the same tick that the shot happens. The resolver is not called when no shot happens. Two shots at the correct cooldown ticks call the resolver twice.
2. **Accuracy** (`weapons.test.ts`): a Breaker shot with 6 pellets hitting one enemy gives `shots = 1`, `hits = 1`. A Breaker shot with all pellets missing gives `shots = 1`, `hits = 0`. A Breaker shot where 2 of 6 pellets hit gives `hits = 1`. Aim equals hits over shots (for example 1/2 after one hit and one miss).
3. **No boards on arrival** (`climbing.test.ts`): with `boards = 0`, a Walker that reaches the front gets `ClimbStart` on the same tick, not after 90 ticks. With `boards = 1`, the normal board interval is still used.
3b. **One climber per window** (`climbing.test.ts`): a climbing enemy keeps the front slot until it is inside. The next enemy stays 1.18 m behind (phase `queued`) and does not climb during the 78 ticks. It moves to the front only after the climber is `inside`, then (with 0 boards) climbs at once on arrival. A kill of the climber frees the slot. Two windows can have one climber each at the same time.
4. **Gold box** (`goldBox.test.ts`): HP 90 plus 25 gives 100. HP 70 plus 25 gives 95. A weapon reward during a reload sets `reload = null` and a full magazine with the new weapon. A Breaker reward when already holding a Breaker with 2 rounds refills to 5. Shot cooldown is cleared.
5. **Repair and incidents** (`repair.test.ts`, `metrics.test.ts`): holding right click during a reload makes no progress, and progress starts after the reload ends. Holding on a window with 3 boards does nothing and firing stays allowed. Repair on a window with 0 boards restores board 1 after 60 ticks. A kill on a walking or queued enemy leaves the incident open. A kill of the first enemy (`attacking`) closes it as answered, and so does a kill of a `climbing` enemy. The reaction time is the tick difference.

### Edge Cases
- Gold box shot on the same trigger pull as enemy pellets (assumption 10).
- Repair held through the end of a reload (assumption 12).
- Enemy dies on the same tick it becomes first in the queue.
- A window with 0 boards and an empty queue followed by a new arrival.
- Two incidents in different windows at the same time.
- Kill on the same tick as the last board breaking.
- Run ending exactly at tick 8100.

### Test Changes
New `*.test.ts` files in `src/simulation` and one `e2e/smoke.spec.ts`. No existing tests.

# Delivery Steps

### ✓ Step 1: Set up tooling and npm scripts
The repo builds, lints, typechecks and runs empty test suites via the seven required npm scripts.

- Create `package.json` with scripts `dev`, `build`, `preview`, `typecheck`, `lint`, `test`, `test:e2e`.
- Add strict `tsconfig.json`, `vite.config.ts` (with Vitest), `eslint.config.js`, `.prettierrc`, and `playwright.config.ts`.
- Add ESLint restrictions that ban `Math.random`, `Date`, `performance` and DOM globals in `src/simulation`.
- Add `index.html`, a small `src/main.ts` stub that imports `@babylonjs/core` modularly or just a placeholder, and `e2e/smoke.spec.ts`.
- Install the dependencies named in the task and run all scripts.

### ✓ Step 2: Add src/config tuning tables
Every number from SPEC sections 2 and 3 lives in typed readonly tables under `src/config`.

- `world.ts`: window geometry, spawn, wait, land and inside distances, queue spacing, tick rate and run length.
- `weapons.ts`: Sentinel, Arc Rifle and Breaker stats.
- `enemies.ts`: Walker, Runner and Brute stats.
- `waves.ts`: block length, prep time and the kind counts per wave.
- `scoring.ts`: points, bonuses, combo cap and window, gold box timing and rewards, repair and climb ticks.
- Add a `index.ts` barrel and a test of the totals (80 enemies, 8100 ticks).

### ✓ Step 3: Implement waves, weapons, player and gold box
The state, wave spawner, firing and reload and the gold box work and are tested.

- Write `types.ts`, `state.ts`, `events.ts` and the skeleton of `step.ts`.
- `waves.ts`: `buildWave` per spec formulas and the spawner with a 24 alive cap and a FIFO wait list.
- `weapons.ts` and `player.ts`: cooldown accumulator, magazine, auto reload, pellets and headshot double damage.
- `tryFire` and `resolveShots` as the single firing API, with `step` taking a `ShotResolver` and `TickInput` having no `shots`. Accuracy counts one shot per trigger pull and one hit if any pellet connects with an enemy.
- `goldBox.ts`: appearance at block end, 12 s lifetime and rewards, with HP capped at 100 and a new weapon arriving with a full magazine and no reload in progress.
- Tests first for waves, weapons, the firing API, accuracy and the gold box corrections.

### ✓ Step 4: Implement enemies, boards, repair and climbing
Enemies walk, queue, break boards, climb and attack inside, and the player can repair; all of it is tested.

- `enemies.ts`: walk, queue spacing 1.18 m, only the first attacks, melee inside at 1.55 m.
- `boards.ts`: board removal per interval and the glass break.
- `climbing.ts`: 78 tick climb, a kept lane, an immediate climb for a zombie that reaches the front of a window with 0 boards, and the front slot kept by the climber until it is inside (one climber per window; the next enemy waits 1.18 m behind).
- `repair.ts`: 60 tick progress, resets, no start while reloading or at 3 boards, start allowed at 0 boards, and repair before break ordering.
- Wire them into `step` in the fixed order.
- Tests first for boards, repair and climbing, including the same-tick cases and the no-boards arrival and repair start corrections.

### ✓ Step 5: Implement score, combo and metrics, then verify and log
Score, combo and metrics are complete, all checks pass and the log entry is written.

- `score.ts`: kill points, headshot bonus, capped combo bonus, combo reset, block-clear and survival bonuses, and run end states.
- `metrics.ts`: aim, incidents, median reaction, awareness and `N/A`. Only a kill in phase `attacking` or `climbing` (or a finished repair) answers an incident. A kill on an approaching zombie does not. Test each case.
- Add a determinism test and a short full-run scripted test.
- Run `typecheck`, `lint`, `test`, `build` and `test:e2e`, and fix what fails.
- Add the Task 1 entry to `docs/DEVELOPMENT_LOG.md` with the real results. No commit.