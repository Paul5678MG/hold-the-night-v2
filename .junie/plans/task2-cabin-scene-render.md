---
sessionId: session-261215-122743-19z6
---

# Requirements

### Overview & Goals
Task 3: connect `src/simulation` to the Task 2 scene (SPEC §2, §3, §6). Add animated zombies, a first-person weapon in three versions, ray aiming with separate head and body hits, board breaking, glass shattering, climbing, a repair preview and the gold box. First, four cabin fixes judged against `attack.png`. Match `attack.png`, `inside.png` and `repair.png` (only the translucent board preview).

### Scope
**In scope**
- Cabin fixes:
  1. The lantern side becomes saturated orange that fades to brown, not yellow-green.
  2. The crate faces toward the player are lit, so their frames and diagonals read clearly.
  3. About a third as many wall knots, with lower contrast.
  4. Layered dark blue-green firs with a lighter blue ground fog, so a zombie stands out in the corridor.
- A fixed 60 Hz loop that calls `step(state, input, resolve)` and keeps the scene in sync with `GameState` and its events.
- Mouse:
  - The first click captures the mouse and starts the run without firing.
  - Left click fires; the Arc Rifle keeps firing while held.
  - Holding right click repairs the window the player is looking at.
  - The context menu is blocked, and losing the pointer lock clears all input.
- Zombies: three kinds (walker, runner, brute) as jointed blocky figures. Pale green skin `#94bc9a`, dark hair, glowing orange eyes `#ff6b29`, ragged cloth in the kind's colour; the runner is lean, the brute bulky. They walk, queue, reach for the boards, vault the sill (78 ticks), walk inside, swing, flinch and fall. No gore.
- Weapon: Sentinel, Arc Rifle and Breaker, each with its own silhouette, in blue-grey with gold and cyan details. Recoil and a muzzle flash; the weapon lowers while reloading or repairing.
- Aiming: a ray from the screen centre (with spread for the Breaker's 6 pellets) hits a zombie's head, its body, the gold box, or nothing.
- Windows:
  - A board flies off when it breaks.
  - The glass shatters into shards when the last board goes, and comes back when a board is placed.
  - A translucent board preview shows while repairing (as in `repair.png`).
  - A glowing gold box sits in its window while it is active.
- Models, materials and listeners are created once and reused between runs.
- Browser tests for firing, repairing and a zombie getting inside. Under 120 draw calls with zombies on screen.

**Out of scope**
- HUD, lobby, results, audio, persistence, focus loss with Resume, and the idle reset (later tasks).
- Changes to the rules in `src/simulation`.

### Functional Requirements
- Looking at A with zombies queued gives the composition of `attack.png`: the zombie is visible through the gaps between the boards and stands out against the lighter fog. A zombie inside matches `inside.png`.
- A head hit sends `head: true` to the simulation, so the shot does double damage and counts as a headshot.
- Shots pass through boards and glass, but walls block them.
- Board meshes, glass and the floor moonlight always match `state.windows[i].boards`, including when a new run starts.
- After the run ends, the next click starts a new run with the same meshes.
- `?debug=1` adds a test hook, `window.__htn`, for the browser tests. It is not present without that flag.

# Technical Design

### Current Implementation
- **Simulation:**
  - `step(state, input, resolve)` in `src/simulation/step.ts` is the only per-tick entry point.
  - `createGameState()` in `state.ts` builds a fresh run.
  - `TickInput` has `fire`, `fireEdge` and `repairWindow`.
  - `ShotResolver(request) => PelletResult[]` is the hook that render must implement.
  - `Enemy` has `phase` (walking, queued, attacking, climbing, inside or dead), `distance` along the window axis, and `timer`.
  - `state.events` (`Spawn`, `Shot`, `Kill{head}`, `BoardBroken`, `BoardPlaced`, `ClimbStart`, `EnemyInside`, `PlayerHit`, `GoldBox*`, `RunEnd`) is cleared every tick. There is no event for a non-lethal hit.
- **Render (Task 2):**
  - `createRenderer.ts` builds the static scene and returns `setBoards`, `glass[]`, `boards[][]` and `setLook`. It writes `data-draw-calls` and `data-active-meshes` to the canvas.
  - `input.ts` only handles pointer lock and mouse look. `main.ts` creates the renderer and the look input.
- **Config:**
  - `WORLD.waitZ` 7.48, the inside landing z 5.88, `SPAWN_Z`, `QUEUE_SPACING`.
  - `ENEMY_KINDS[kind].cloth`, and `WEAPONS` with pellets and spread.
  - `SCENE.lantern`, `SCENE.wood.knot`, `SCENE.palette.crateTint` and `foliage`, and `SCENE.forest` / `fog`, which hold the numbers behind the four cabin fixes.

### Key Decisions
- **The scene syncs from state every frame; events only trigger one-off effects.** Pose, visibility and board count are derived from `GameState` each frame, so a new run or a missed event can never leave the scene out of sync. Events start the short effects: board fly-off, glass shards, muzzle flash and death fall.
- **The fixed-step loop lives in render.** `runLoop.ts` adds up the frame time and runs whole 60 Hz ticks, at most 8 per frame. It builds `TickInput` from the mouse state and calls `step`. Rendering interpolates zombie poses between ticks. `main.ts` stays a thin wiring file.
- **Zombies use a pool of instanced rigs.** Each rig is a skeleton of `TransformNode`s: pelvis, torso, head, two arms and two legs. Each box part is an `InstancedMesh` of one source mesh per material (skin, cloth, hair, eyes). Cloth colour is a per-instance colour buffer, so all three kinds share one cloth source. There are 24 rigs, which is the alive cap, built once; unused rigs are disabled. This adds about 4–6 draw calls however many zombies are on screen.
- **Pure pose functions.** `zombiePose(enemy, laneIndex, tick)` returns the root position, yaw and joint angles for each phase; `tick` may be fractional, for interpolation. The phases are: walk cycle, queue idle, reaching arms, a vault arc from `waitZ` over the sill to 5.88 across 78 ticks, inside walk and swing. Flinch and fall are driven by per-rig timers set from HP drops and `Kill` events. These functions are unit tested.
- **Aiming uses Babylon picking with metadata.** Head and body parts carry `metadata = { enemyId, head }`, and the gold box carries `{ goldBox: true }`. `aim.ts` casts one ray per pellet from the camera. Pellets follow a fixed, deterministic spread pattern of up to 6 directions within `spread` (the pure `pelletDirections`). Walls, doors and props block shots; boards, glass and the moon patches are not pickable.
- **Window effects reuse the Task 2 meshes.**
  - Board count goes through the existing `setBoards` (which also updates the moonlight patch).
  - A broken board is shown by one flying copy per window that is reused every time.
  - Glass shatters through a pool of shard instances per window, and the separate glass mesh is hidden. The glass comes back when `boards > 0`.
  - The repair preview is one translucent board mesh, shared and moved to the next board slot. Its alpha grows with `repair.progress / 60`.
  - The gold box is one emissive mesh that bobs in its window.
- **The weapon is three models parented to the camera**, built once, and only the active one is enabled. `weaponPose(player, tick, lastShotTick)` (pure, tested) gives recoil, the lowered pose while reloading or repairing, and the flash timing. The flash is an emissive quad, with no extra light. The weapon uses `renderingGroupId = 1` so walls never cut through it.
- **Input rules:** the first click only captures the mouse and starts the run (`captured` is set even if pointer lock is refused in headless). The right button is held, and `contextmenu` is blocked. Losing the pointer lock clears the buttons. `lookedWindow(yaw, pitch)` (pure, tested) returns the window whose opening the centre ray points at, or `null`.
- **Cabin fixes are mostly config:**
  - Orange lantern colour and lower blue fill near the lantern (fill diffuse closer to neutral brown).
  - Glow texture from saturated orange to brown.
  - A small fill light or emissive lift on the crate material, plus stronger frame and diagonal contrast.
  - Knots: about a third of the count, with a lighter knot colour.
  - Fir tiers in dark blue-green with a lighter blue-grey EXP2 fog colour and density, plus a low ground fog plane in the corridor.
- **Test hook:** with `?debug=1`, `window.__htn` exposes `advance(ticks)` (runs ticks without waiting), `snapshot()` (boards, enemies, stats, player and events seen) and `aimAt(window, part)`. Playwright can then reach a broken board or an entry in seconds.

### Data Models / Contracts
```ts
// src/config/actors.ts (new; exported from src/config/index.ts)
export const ACTORS = { zombie: { skin: '#94bc9a', eyes: '#ff6b29', hair, scale: { walker, runner, brute }, gait, laneOffsets },
  weapon: { body, gold, cyan, models: { sentinel, arcRifle, breaker }, recoil, lowered, flashTicks },
  effects: { shards, boardFly, previewAlpha, goldBox }, loop: { maxTicksPerFrame: 8 } } as const;

// src/render/input.ts
export interface MouseState { captured: boolean; left: boolean; leftEdge: boolean; right: boolean }
export function bindInput(canvas, look, onLook, onFirstCapture): { read(): MouseState; consumeEdge(): void; dispose(): void };

// src/render/look.ts (added)
export function lookedWindow(yaw: number, pitch: number): WindowId | null;

// src/render/zombiePose.ts
export interface ZombiePose { x: number; y: number; z: number; yaw: number; joints: Record<Joint, number> }
export function zombiePose(enemy: Enemy, laneIndex: number, tick: number): ZombiePose;

// src/render/weaponPose.ts
export function weaponPose(player: PlayerState, tick: number, lastShotTick: number | null): { offset: Vec3; pitch: number; flash: boolean };

// src/render/aim.ts
export function pelletDirections(pellets: number, spread: number): { yaw: number; pitch: number }[];
export function createShotResolver(scene: Scene, camera: Camera): ShotResolver;

// src/render/runLoop.ts
export function createRunLoop(renderer: Renderer, input: InputBinding, views: SceneViews): { start(): void; frame(dtMs: number): void; debug?: DebugHook };
```

### File Structure
```
src/config/scene.ts               MOD  lantern, fill, knot, crate, forest and fog numbers
src/config/actors.ts              NEW  zombie, weapon, effects and loop numbers
src/config/index.ts               MOD  export actors
src/render/materials.ts           MOD  fewer, softer knots; orange glow; crate contrast
src/render/lighting.ts            MOD  lantern and fill colours, crate fill
src/render/outside.ts             MOD  blue-green fir tiers, ground fog plane
src/render/input.ts               MOD  buttons, first-click capture, context menu, lock loss
src/render/look.ts (+.test)       MOD  lookedWindow
src/render/runLoop.ts (+.test)    NEW  fixed 60 Hz stepping, input to TickInput, debug hook
src/render/aim.ts (+.test)        NEW  pelletDirections, picking ShotResolver
src/render/zombiePose.ts (+.test) NEW  pure pose per phase, flinch and fall curves
src/render/zombies.ts             NEW  24 instanced rigs, sync from state
src/render/weaponPose.ts (+.test) NEW  pure recoil, lower and flash
src/render/weapon.ts              NEW  three weapon models and muzzle flash
src/render/windowEffects.ts       NEW  board fly-off, glass shards, repair preview, gold box
src/render/createRenderer.ts      MOD  expose camera; build actor views once
src/main.ts                       MOD  wire renderer, input and run loop
e2e/combat.spec.ts                NEW  firing, repairing, zombie entering, draw calls
docs/DEVELOPMENT_LOG.md           MOD  Task 3 entry
```

### Architecture Diagram
```mermaid
graph LR
  main[main.ts] --> Loop[runLoop]
  Input[input] --> Loop
  Loop --> Step[simulation step]
  Step --> Aim[aim resolver]
  Aim --> Scene[Babylon scene]
  Loop --> Zom[zombies]
  Loop --> Wpn[weapon]
  Loop --> Fx[windowEffects]
  Fx --> R[renderer setBoards glass]
  Zom --> Pose[zombiePose]
  Wpn --> WPose[weaponPose]
```

### Risks
- **Instance picking:** picking an `InstancedMesh` returns the instance, and its metadata must be set per instance. A unit test covers the resolver mapping, and the e2e test checks a real head hit.
- **Pointer lock in headless Chrome** may be refused. Mitigation: `captured` is set on the first click anyway, and the tests drive the buttons with `page.mouse`.
- **Spiral of death** on slow frames. Mitigation: at most 8 ticks per frame; the extra time is dropped.
- **Draw calls:** shards, flash and preview add meshes. Mitigation: shared materials and instances; the count is read from `data-draw-calls` with zombies on screen.
- **Lighting the zombies:** they stand outside with fog. They must stand out against the lighter fog without fog washing them out (lower fog on actor materials).

# Testing

### Validation Approach
- Unit tests are written first for the pure helpers:
  - `lookedWindow`: the centre of each window, the edges, and a wall gives `null`.
  - `pelletDirections`: the count, everything within `spread`, and the same result on every call.
  - `zombiePose`: position for each phase, the vault arc ends at 5.88, the lane follows the queue index, and an inside zombie faces the player.
  - `weaponPose`: recoil decays, the weapon is lowered while reloading or repairing, and the flash lasts `flashTicks`.
  - `runLoop`: ticks per elapsed time, the 8-tick cap, the first click never fires, and a fire edge is used only once.
- Run `npx prettier --check src e2e`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `npm run test:e2e`, and report the real results.
- Screenshots of A (zombie at the boards), of the inside view and of the repair preview are compared with `attack.png`, `inside.png` and `repair.png`, before and after the cabin fixes.

### Key Scenarios
All browser tests in `e2e/combat.spec.ts` open `/?view=A&debug=1` and fail on any console error or page error.
- **Firing:**
  - The first click does not fire: `stats.shots` stays 0 and `captured` is true.
  - Advance until a zombie is queued at A, then `aimAt(0, 'head')` and click.
  - Expect `shots` to be 1 and `hits` to be 1, with a head hit (a headshot, or the HP drop of a head hit).
  - Save `combat-fire.png`.
- **Repairing:**
  - Advance until `BoardBroken` at A, then hold the right button.
  - The preview is visible. After at least 60 ticks, boards go up by 1 and `stats.repairs` is 1.
  - Save `combat-repair.png` while the preview shows.
- **Zombie entering:**
  - Advance until `EnemyInside` at A. The glass is hidden and the shards have played.
  - Look at the zombie inside and save `combat-inside.png`.
- **Draw calls:** with at least 3 zombies on screen, `data-draw-calls` is under 120. The count and active meshes are reported.
- The existing `windows.spec.ts` and `smoke.spec.ts` still pass, and the window screenshots are retaken after the cabin fixes.

### Edge Cases
- Right button held while looking at a wall: `repairWindow` is null, so there is no progress.
- Repairing at the same time as a board breaks: the scene follows the state (the simulation resolves the repair first).
- A board placed during a climb: the climber stays in its lane, and the glass comes back.
- When a run ends and a new one starts, the scene count stays the same (no new meshes or materials), and all boards and glass come back.
- Losing the pointer lock while firing stops automatic fire.

# Delivery Steps

### ✓ Step 1: Four cabin fixes against attack.png
The lantern side is orange fading to brown, the crates read clearly, the knots are subtle, and the forest is layered blue-green with lighter ground fog.
- `src/config/scene.ts` and `lighting.ts`:
  - A saturated orange lantern colour.
  - A fill diffuse that no longer tints the lantern side green.
  - A glow gradient from orange to brown.
- `materials.ts` and `props.ts`: a light lift on the crate faces toward the player, with stronger contrast on the frames and diagonals.
- `materials.ts`: about a third as many knots, in a lighter, lower-contrast colour.
- `outside.ts`:
  - Dark blue-green fir tiers in layers.
  - A lighter blue fog colour and density.
  - A low ground fog plane in each corridor.
- Retake the window screenshots and compare them with `attack.png`; draw calls stay the same.

### ✓ Step 2: Run loop, mouse buttons and aiming
The simulation runs at 60 Hz from the page. Clicks fire and right-hold repairs. Shots resolve head, body, gold box or miss by raycast.
- Add `src/config/actors.ts` and export it.
- Write tests first, then add `lookedWindow` to `look.ts`, `pelletDirections` to `aim.ts`, and the pure stepping core of `runLoop.ts`.
- Extend `src/render/input.ts`:
  - Track the left and right buttons and the fire edge.
  - The first click captures and starts the run without firing.
  - Block the context menu; losing the pointer lock clears the buttons.
- `aim.ts`: `createShotResolver` uses picking with metadata. Walls block shots; boards and glass do not.
- `runLoop.ts`:
  - Accumulate frame time and run at most 8 ticks per frame.
  - Each frame, sync the boards through `setBoards`.
  - A new run on the next click after `RunEnd`.
  - The `?debug=1` hook `window.__htn`.
- Wire `main.ts`, and expose the camera from `createRenderer.ts`.

### ✓ Step 3: Animated zombies (three kinds, climbing, flinch and fall)
A pool of 24 instanced, jointed zombies follows the simulation: walking, queueing, reaching, vaulting, walking inside, swinging, flinching and falling.
- Write tests first, then implement `zombiePose.ts`: lane offsets from the queue index, a walk cycle, reaching, a 78-tick vault arc to 5.88, inside walk and swing.
- `zombies.ts`:
  - One source mesh each for skin, cloth (per-instance colour), hair and glowing eyes.
  - 24 rigs of `TransformNode`s with `InstancedMesh` parts, plus head and body pick metadata.
  - Kind proportions: lean runner, bulky brute.
- Sync each frame from `state.enemies`, with interpolation. A flinch on an HP drop, and a fall on `Kill` that keeps the rig for a short time after removal.
- Fog and lighting tuned on the actor materials so zombies stand out against the corridor.

### ✓ Step 4: First-person weapon in three versions
The weapon shows the active model, with recoil and muzzle flash, and is lowered while reloading or repairing.
- Write tests first, then implement `weaponPose.ts`: recoil decay, the lowered pose, and the flash window.
- `weapon.ts`:
  - Sentinel, Arc Rifle and Breaker built once from boxes, in blue-grey with gold and cyan details and different silhouettes.
  - Parented to the camera, with `renderingGroupId = 1`.
  - An emissive flash quad.
- Switch models when `player.weapon` changes (gold box rewards).

### ✓ Step 5: Board breaking, glass shattering, repair preview and gold box
Window events play their effects and the scene always matches the board count, the glass state, the repair progress and the gold box.
- `windowEffects.ts`:
  - One reusable board that flies off per window on `BoardBroken`.
  - A pool of glass shard instances per window. When boards reach 0, the separate glass mesh is hidden; it is restored when boards are above 0.
  - One translucent preview board, moved to the next slot, with alpha from `repair.progress`.
  - A single emissive bobbing gold box, pickable with `{ goldBox: true }`.
- Reset all effects when a new run starts, without creating meshes or materials.

### * Step 6: Browser tests, reference comparison, checks and log
Firing, repairing and a zombie entering are covered by browser tests, the draw calls stay under 120 with zombies on screen, and all checks are reported.
- Add `e2e/combat.spec.ts` for the firing, repairing, entering and draw-call scenarios, with screenshots in `test-results/combat/`.
- Compare the screenshots with `attack.png`, `inside.png` and `repair.png`, and fix the biggest differences.
- Run prettier, typecheck, lint, unit tests, build and e2e, and report the real results, including draw calls and active meshes.
- Add a Task 3 entry to `docs/DEVELOPMENT_LOG.md` with the real model and what still differs. Do not commit.