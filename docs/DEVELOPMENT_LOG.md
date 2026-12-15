# Development log

One entry per task, newest at the bottom. Template:

```
## Task N · title · YYYY-MM-DD
- Tool and model:
- Request:
- Plan changes asked by a human:
- What changed:
- Problems found and how they were fixed:
- Checks run and results:
- Credits used:
- Junie feedback (good and bad):
- Commit:
```

## Task 0 · Specification · 2026-12-15
- Tool and model: Claude Code, directed by Paul.
- Request: describe the existing prototype so that Junie can build a new version from a specification.
- What changed: SPEC.md, AGENTS.md, PROVENANCE.md and five reference screenshots. No game code.
- Checks run and results: none, there is no code yet.
- Commit: f263, made by Paul in WebStorm.

## Task 1 · Project setup and game rules · 2026-12-15
- Tool and model: Junie, claude-sonnet-5-5.
- Request: set up Vite, strict TypeScript, Babylon.js, Vitest, Playwright, ESLint and Prettier with the npm scripts dev, build, preview, typecheck, lint, test and test:e2e. Then implement `src/config` and `src/simulation` for section 3 of the spec, with unit tests. No rendering.
- Plan changes asked by a human: (1) one firing API (`tryFire` decides, `resolveShots` applies in the same tick, no `shots` in `TickInput`); (2) one trigger shot counts as one shot and at most one hit, so the Breaker never counts six shots; (3) a zombie reaching a window with 0 boards climbs at once; (4) gold box caps HP at 100 and a new weapon arrives with a full magazine and cancels a reload; (5) repair cannot start while reloading or at 3 boards, and only a kill at the contact line or while climbing answers an incident; (6) assumptions 9 to 13 approved; (7) a climbing zombie keeps the front slot of its window queue until it is inside, so only one climbs per window at a time. Each correction has its own test. A code review with Claude Code found two more issues, and Paul asked Junie for a failing test first for each: (8) two zombies hitting on the same tick, where the first hit kills the player, gave two `PlayerHit` and two `RunEnd` events, and after the run ends nothing else may happen; (9) the results screen needs the best combo of the run, so `bestCombo` is added to the stats.
- What changed: toolchain and config files, `src/config` tuning tables, and `src/simulation` (state, events, waves, weapons, player, goldBox, enemies, boards, climbing, melee, repair, score, metrics, step), each rule with unit tests. Added a stub `index.html`, `src/main.ts` and one Playwright smoke test. An ESLint rule bans `Math.random`, `Date`, `performance` and DOM globals in `src/simulation` (checked with a throwaway file, then removed). Review fixes: `damagePlayer` in `melee.ts` returns at once when the run is not running, and `updateEnemies` in `enemies.ts` stops as soon as the run ends, so there is exactly one `RunEnd`, no `PlayerHit` with 0 damage and no enemy moves after the run ended on that tick. `Stats.bestCombo` (types, state) is raised in `registerKill` in `score.ts` and survives combo resets.
- Problems found and how they were fixed: an enemy that landed inside started walking on the same tick, so landing is now one tick before it walks (inside enemies update first). A queue test ran long enough for the first enemy to break boards and climb, so it was shortened. A test expected the survivor to stay in phase `queued` but it had moved to the front, so it now checks only that the survivor is still alive. Review fixes: the double hit tests failed first (two `RunEnd` events, and a walker still moved after the run ended) and so did the four `bestCombo` tests (the field did not exist), 6 red tests in total, then all passed after the fixes.
- Checks run and results: final run after the review fixes: `npx prettier --check src e2e` passed. `npm run typecheck` passed. `npm run lint` passed. `npm test` passed with 12 files and 175 tests (169 before, plus 2 for the double hit and 4 for `bestCombo`). `npm run build` passed. `npm run test:e2e` passed with 1 test in Chromium. Earlier in the task: a scripted bot that always shoots the nearest enemy in the head survives the run with 80 kills, 5 blocks cleared and no damage, and doing nothing ends as overrun at tick 1526.
- Credits used: not available to the agent.
- Junie feedback (good and bad): not filled in by the agent, to be added by a human.
- Commit: none. Not committed, as requested.

## Task 2 · Cabin scene rendering · 2026-12-15
- Tool and model: Junie, gpt-6-luna.
- Request: build the static cabin scene with four boarded windows, lanterns, moonlight, forest, fog, rain and mouse look; capture each window in Playwright, compare with the references, and do not commit.
- Plan changes asked by a human: keep each window's glass as a separate mesh; expose `setBoards(window, count)` to toggle existing board meshes and update its existing moonlight patch without creating meshes or materials; cap device pixel ratio at 1.5 and report draw calls and active meshes per window.
- What changed: added the Babylon renderer, pointer-lock look, procedural shared materials/textures, cabin and props, four independent glass/window assemblies, dynamic moonlight patches, lantern and moon lights, fogged low-poly forest, rain particles, and four-window screenshot/diagnostic tests. Added deterministic look/RNG/moon-patch/board-toggle tests. Screenshots are saved to `test-results/windows/window-A.png` through `window-D.png`.
- Problems found and how they were fixed: made angular assertions tolerant of floating-point rounding; used a runtime canvas type guard in Playwright; avoided adding Node types by relying on Playwright's screenshot path handling; widened the procedural rain streak after visual review showed it was subpixel. Remaining visual differences: the cabin and forest remain deliberately simple low-poly geometry, and the reference HUD, weapon, zombies, and simulation are out of scope.
- Checks run and results: `npx prettier --check src e2e playwright.config.ts index.html` passed; `npm run typecheck` passed; `npm run lint` passed; `npm test` passed with 16 files and 186 tests; `npm run build` passed with the existing large-chunk advisory; `npm run test:e2e` passed with 3 tests and no console/page errors. DPR 2 produced a 1.5 backing-store ratio. Window metrics: A 40 draw calls/36 active meshes; B 35/31; C 34/30; D 34/30.
- Credits used: not available to the agent.
- Junie feedback (good and bad): not filled by the agent, to be added by a human.
- Commit: none. Not committed, as requested.
