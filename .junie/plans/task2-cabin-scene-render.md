---
sessionId: session-261215-122743-19z6
---

# Requirements

### Overview & Goals
Build the static night scene in `src/render` (SPEC §2 and §6): the cabin, four windows with boards and glass, lantern light, moonlight, forest, fog and rain, seen from the centre with mouse look. Match `docs/reference/*.png` as closely as possible. This task has no zombies, weapon, HUD or simulation wiring.

### Scope
**In scope**
- Cabin 14 x 14 x ~5.5: horizontal brown plank walls, posts, beams, braces, plank floor, ceiling.
- Windows A (ahead, +z), B (right, +x), C (behind), D (left). Each has a frame, sill, header, tinted glass with diagonal highlight streaks, 3 boards from `WORLD.boards` with dark nails at both ends, and a stencilled letter sign (`#ffce82` on dark).
- A lantern to the right of each window at (2.36, 2.34) with a warm point light, and a pinned map to the left of each window.
- Crates, shelves, two sealed double doors (X-braced), and red and teal flags on a string.
- Cold blue moonlight falling through each window onto the floor, with stripes left by the boards.
- Outside: blue fog, layered low-poly fir trees, light rain, and a moon behind window A.
- Camera at (0, 1.65, 0), FOV 1.01 rad, near plane 0.03. Free 360° yaw, pitch clamped to ±1 rad, pointer lock on click.
- Keep each window's glass as a separate mesh so a later task can shatter and restore it.
- Expose `setBoards(window, count)` to show or hide the existing board meshes and update that window's existing moonlight patch without creating meshes or materials.
- Cap the renderer's device pixel ratio at 1.5 and report draw calls and active meshes for each window view.
- A Playwright test that loads the page with no console errors and saves one screenshot per window. Then a visual comparison with the references and fixes for the biggest differences.

**Out of scope**
- Zombies, weapon, HUD, lobby UI, audio, and linking boards to simulation state. Board meshes are only exposed so a later task can hide or show them.
- The board preview from `repair.png`.

### Functional Requirements
- `npm run dev` and the preview show a full-screen canvas on `#09121c` with the scene and no console errors.
- At 1280x720, looking at A with pitch 0, the glass covers about x 512–768 and y 222–383. The lantern centre is near x 860 and the map near x 420, as in `attack.png`.
- The palette is warm orange around the lanterns and cold blue through the glass and on the floor.
- Moving the mouse while the pointer is locked turns the view. Pitch never goes past ±1 rad.
- A URL parameter `?view=A|B|C|D` sets the starting yaw toward that window, so the screenshots are reproducible.

# Technical Design

### Current Implementation
- `src/config/world.ts` already holds `PLAYER` (eye 1.65, fov 1.01, near 0.03, pitchLimit 1) and `WORLD` (cabin, opening, boards, sign colour, lantern position).
- `src/main.ts` is a stub that writes the title. `index.html` has `<main id="app">`.
- `e2e/smoke.spec.ts` expects `#app` to contain the title text, so it must change. `playwright.config.ts` runs Desktop Chrome against `vite preview` on port 4173.
- `@babylonjs/core` 9.40 is installed, so no new dependency is needed.

### Key Decisions
- **One window assembly, rotated four times.** Each window is built once in local space facing +z and parented to a `TransformNode` with yaw `i·π/2`. In Babylon's left-handed axes, π/2 maps +z to +x, so B ends up on the right. Board meshes are kept per window in a `boards[window][index]` array.
- **Fake moonlight patches instead of shadow maps.** Each floor patch is a translucent additive blue quad whose shape is the opening, projected along the moon direction, with gaps where the boards are. The shape is computed by a pure function. This keeps the frame cheap (60 FPS target) and gives the board stripes seen in `lobby.png`.
- **Real lights:** one dim hemispheric fill light, four warm `PointLight` lanterns, and one blue `DirectionalLight` from the moon. Shared `StandardMaterial`s set `maxSimultaneousLights = 6`.
- **Fog only outside:** `FOGMODE_EXP2` in blue, with `fogEnabled = false` on interior materials so the cabin stays clear.
- **Procedural textures made once in code** with `DynamicTexture`: wood grain and knots, the block-pixel sign letters (a 5x7 bitmap, not a font), the map paper with a red path and X, and a rain streak sprite. No external art or fonts.
- **Static geometry built once:** meshes merged or instanced per material, then `freezeWorldMatrix()`. Placement uses a seeded PRNG in render, so screenshots are the same on every run.
- **Mouse look:** pure `applyLook(state, dx, dy, sensitivity)` in `look.ts` (unit tested), plus a small DOM binding for pointer lock and `mousemove`. The listener is added once.
- **Headless WebGL:** `playwright.config.ts` adds `--use-angle=swiftshader` and `--enable-unsafe-swiftshader` and sets the viewport to 1280x720 to match the references.

### Data Models / Contracts
```ts
// src/config/scene.ts  (all tuning numbers; exported from src/config/index.ts)
export const SCENE = { palette: {...}, lantern: { color, intensity, range }, moon: { direction, color, intensity, discPosition, discSize },
  fog: { color, density }, rain: { perWindow, speed }, forest: { rings, minRadius, maxRadius, seed }, look: { sensitivity } } as const;

// src/render/look.ts
export interface LookState { yaw: number; pitch: number }
export function applyLook(s: LookState, dx: number, dy: number, sens: number): LookState; // pitch clamped to ±PLAYER.pitchLimit
export function windowYaw(index: number): number;          // i * PI/2
export function parseView(search: string): number | null; // '?view=B' -> 1

// src/render/moonPatch.ts
export function moonPatchQuads(dir: Vec3, opening, boards, count): Quad[]; // floor rectangles for the visible-board state

// src/render/createRenderer.ts
export interface Renderer { scene: Scene; boards: Mesh[][]; glass: Mesh[]; setBoards(window: number, count: number): void; setLook(s: LookState): void; dispose(): void }
export function createRenderer(canvas: HTMLCanvasElement, initialYaw: number): Renderer;
// after the first frames: canvas.dataset.ready = 'true' (used by Playwright)
```

### File Structure
```
src/config/scene.ts            NEW  palette, light, fog, rain, forest, look numbers
src/config/index.ts            MOD  export scene
src/render/createRenderer.ts   NEW  engine, scene, camera, loop, resize, ready flag
src/render/look.ts (+.test)    NEW  pure look math and view parsing
src/render/input.ts            NEW  pointer lock and mousemove binding
src/render/rng.ts (+.test)     NEW  seeded PRNG for placement
src/render/materials.ts        NEW  shared materials and procedural textures
src/render/cabin.ts            NEW  walls with openings, floor, ceiling, posts, beams, braces
src/render/windows.ts          NEW  frame, sill, header, glass, streaks, boards, nails, sign
src/render/props.ts            NEW  lanterns, maps, crates, shelves, doors, flags
src/render/lighting.ts         NEW  hemispheric, lantern, moon lights and floor patches
src/render/moonPatch.ts (+.test) NEW pure patch geometry
src/render/outside.ts          NEW  forest, moon disc, fog, ground, clear colour
src/render/rain.ts             NEW  particle rain outside each window
src/main.ts                    MOD  create canvas, call createRenderer
index.html                     MOD  full-screen canvas CSS, #09121c
playwright.config.ts           MOD  viewport 1280x720, swiftshader args
e2e/smoke.spec.ts              MOD  check the canvas instead of the #app text
e2e/windows.spec.ts            NEW  no console errors, screenshot per window
docs/DEVELOPMENT_LOG.md        MOD  Task 2 entry
```

### Architecture Diagram
```mermaid
graph LR
  main[main.ts] --> R[createRenderer]
  R --> Cab[cabin]
  R --> Win[windows]
  R --> Props[props]
  R --> Light[lighting]
  R --> Out[outside]
  R --> Rain[rain]
  R --> Input[input]
  Input --> Look[look.ts]
  Light --> Patch[moonPatch]
  Cab --> Mat[materials]
  Win --> Mat
  Props --> Mat
  Cfg[src/config] --> R
```

### Risks
- **Headless swiftshader** may be slow or render lights slightly differently. Mitigation: wait for `data-ready`, and use generous timeouts.
- **Light limit:** StandardMaterial uses 4 lights by default. Mitigation: set `maxSimultaneousLights` to 6 on the shared materials.
- **Rain behind walls:** rain particles inside the cabin would show. Mitigation: emitters sit only in boxes outside each window.
- **What can be compared:** the references contain HUD, weapon and zombies, so only the cabin, window, lighting and framing are compared. The comparison is a visual review by the agent, not a pixel diff.

# Testing

### Validation Approach
- Unit tests are written first for the pure helpers: `applyLook` clamping and wrapping, `windowYaw` and `parseView`, `moonPatchQuads` (patches lie on the floor, there is one gap per board, and nothing appears when the light points away), and PRNG determinism.
- Run `npx prettier --check src e2e`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `npm run test:e2e`, and report the real results.

### Key Scenarios
- `e2e/windows.spec.ts`: for each of A–D, open `/?view=X`, wait for `canvas[data-ready=true]`, collect `console` errors and `pageerror`, and save `test-results/windows/window-X.png` at 1280x720. The test fails if there is any error.
- `e2e/smoke.spec.ts`: the title is correct and the canvas is visible.
- Visual comparison: open each screenshot next to `attack.png`, `inside.png`, `lobby.png` and `repair.png`. Check the framing numbers (glass at about 512–768 x 222–383, lantern near x 860, map near x 420), the warm and cold palette, the board stripes on the floor, the moon behind A, and the forest, fog and rain. Fix the biggest differences, re-shoot, and list what still differs in the log.

### Edge Cases
- Pitch input beyond ±1 rad is clamped. Yaw wraps without drift.
- An invalid `?view=` value falls back to A.
- Resizing the window keeps the aspect ratio correct and does not rebuild meshes.

# Delivery Steps

### ✓ Step 1: Config, pure helpers and renderer skeleton with mouse look
The page shows a full-screen Babylon canvas with a camera at the centre and working pointer-lock mouse look.
- Add `src/config/scene.ts` (palette, lights, fog, rain, forest, look sensitivity) and export it from `src/config/index.ts`.
- Write tests first, then implement `src/render/look.ts` (`applyLook`, `windowYaw`, `parseView`) and `src/render/rng.ts`.
- Add `src/render/createRenderer.ts`: engine, scene, UniversalCamera (eye 1.65, fov 1.01, minZ 0.03), resize handling, DPR capped at 1.5, and `data-ready` set after the first frames.
- Add `src/render/input.ts`: pointer lock on click and a single `mousemove` listener.
- Wire `src/main.ts`, add full-screen canvas CSS to `index.html`, and update `e2e/smoke.spec.ts`.

### ✓ Step 2: Cabin, windows with boards and glass, and props
The interior matches the reference composition at all four windows.
- Add `src/render/materials.ts`: shared materials, plus procedural wood grain, sign letter and map textures.
- Add `src/render/cabin.ts`: plank walls with openings, posts, beams, braces, plank floor and ceiling, all merged and frozen.
- Add `src/render/windows.ts`: one assembly rotated four times, with frame, sill, header, a separate glass mesh and streaks, boards from `WORLD.boards` with nails, and the letter sign. Expose glass and board meshes per window.
- Add `src/render/props.ts`: lanterns at (2.36, 2.34), maps, crates, shelves, two X-braced double doors and the flag string.

### ✓ Step 3: Lighting, moonlight patches, outside forest, fog and rain
Warm lantern light inside, cold moonlight through the glass, and a misty forest with rain and a moon behind A.
- Add `src/render/lighting.ts`: dim hemispheric fill, four lantern PointLights, blue moon DirectionalLight, and `maxSimultaneousLights = 6`.
- Write the test first, then implement `src/render/moonPatch.ts` and additive floor patches with board stripes. Prebuild patch geometry/materials and update the existing window patch when `setBoards(window, count)` changes board visibility; do not create meshes or materials during toggles.
- Add `src/render/outside.ts`: seeded layered fir rings, ground, moon disc behind A, and blue EXP2 fog on outside materials only.
- Add `src/render/rain.ts`: a particle system with a code-generated streak texture, emitting only outside each window.

### ✓ Step 4: Playwright window screenshots, reference comparison and fixes
A test saves a clean screenshot of each window, and the biggest visual differences from the references are fixed.
- Update `playwright.config.ts`: viewport 1280x720 and swiftshader launch args.
- Add `e2e/windows.spec.ts`: fail on any console error or page error, save `test-results/windows/window-{A..D}.png` for `?view=A..D`, and report draw calls and active mesh counts per view.
- Compare the screenshots with `docs/reference` (framing pixels, palette, floor stripes, forest, fog, rain, moon). Tune `src/config/scene.ts` and the geometry, then re-shoot.
- Run prettier, typecheck, lint, unit tests, build and e2e, and record the real results.
- Add a Task 2 entry to `docs/DEVELOPMENT_LOG.md` listing the remaining differences. Do not commit.

### ✓ Step 5: Visual pass toward attack.png (review feedback)
Window A has the composition and mood of `attack.png` without HUD, zombie and weapon.
- Fix sign orientation (all four letters) and double the sign size.
- Solid dark backing behind the wall planks; lantern light moved off the wall with a warm falloff pool; dim fill.
- Brown textured planks with grain and knots; darker floor planks running away from A.
- Thick posts, beam above each window, diagonal braces, wide header and sill with metal plates.
- Clear foggy lighter-blue corridor in front of each window, dark firs on both sides, moon visible behind A.
- Soft-edged, blue, wider moon patches starting under the window (setBoards still updates them in place).
- One large X per double door, stacked framed crates right of A, bigger hanging lantern with bracket, muted flags on a sagging string.
- Screenshots after each group; keep setBoards, separate glass, under 120 draw calls.

### ✓ Step 6: Modular Babylon imports, checks and log
- Import Babylon from specific module paths and report the new bundle size.
- Run prettier, typecheck, lint, unit tests, build and e2e; update the Task 2 log entry with the real model and remaining differences. Do not commit.