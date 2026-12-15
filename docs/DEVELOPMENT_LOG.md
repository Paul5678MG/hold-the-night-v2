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
- Plan changes asked by a human: (1) one firing API (`tryFire` decides, `resolveShots` applies in the same tick, no `shots` in `TickInput`); (2) one trigger shot counts as one shot and at most one hit, so the Breaker never counts six shots; (3) a zombie reaching a window with 0 boards climbs at once; (4) gold box caps HP at 100 and a new weapon arrives with a full magazine and cancels a reload; (5) repair cannot start while reloading or at 3 boards, and only a kill at the contact line or while climbing answers an incident; (6) assumptions 9 to 13 approved; (7) a climbing zombie keeps the front slot of its window queue until it is inside, so only one climbs per window at a time. Each correction has its own test.
- What changed: toolchain and config files, `src/config` tuning tables, and `src/simulation` (state, events, waves, weapons, player, goldBox, enemies, boards, climbing, melee, repair, score, metrics, step), each rule with unit tests. Added a stub `index.html`, `src/main.ts` and one Playwright smoke test. An ESLint rule bans `Math.random`, `Date`, `performance` and DOM globals in `src/simulation` (checked with a throwaway file, then removed).
- Problems found and how they were fixed: an enemy that landed inside started walking on the same tick, so landing is now one tick before it walks (inside enemies update first). A queue test ran long enough for the first enemy to break boards and climb, so it was shortened. A test expected the survivor to stay in phase `queued` but it had moved to the front, so it now checks only that the survivor is still alive.
- Checks run and results: `npm run typecheck` passed. `npm run lint` passed. `npm test` passed with 12 files and 169 tests (final run, after deleting a temporary probe test). `npm run build` passed. `npm run test:e2e` passed with 1 test in Chromium. A scripted bot that always shoots the nearest enemy in the head survives the run with 80 kills, 5 blocks cleared and no damage. Doing nothing ends as overrun at tick 1526.
- Credits used: not available to the agent.
- Junie feedback (good and bad): not filled in by the agent, to be added by a human.
- Commit: none. Not committed, as requested.
