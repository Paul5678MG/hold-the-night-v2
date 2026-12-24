# HOLD THE NIGHT · Game specification

First-person arcade survival for an event booth. The player defends a wooden cabin at night with four windows (A, B, C, D) against zombies until the timer ends. In the main mode, Free Move, the player walks with WASD, places boards with E and plays for at most 170 seconds. Sprint is a second mode, mouse only and 135 seconds, for visitors who do not use a keyboard.

Look and layout references: [lobby](reference/lobby.png), [window attack](reference/attack.png), [zombie inside](reference/inside.png), [placing wood](reference/repair.png), [results](reference/results.png). Match their mood, composition, palette and UI. The repair image comes from an older build: use it only for the translucent board preview and the window, and ignore its HUD and "WASD" label. Measurements of models, light and motion: [LOOK.md](LOOK.md), with close images in `reference/detail/`. The result should look and play the same as those references. Origin of this design: [PROVENANCE.md](PROVENANCE.md).

## 1. Stack

Vite, strict TypeScript, Babylon.js (`@babylonjs/core`, modular imports, WebGL 2), plain HTML/CSS, Web Audio, localStorage, Vitest, Playwright, ESLint, Prettier. No backend, no CDN at runtime, no external art or audio files. Geometry and sound are generated in code.

| Folder | Owns |
|---|---|
| `src/config` | All tuning numbers |
| `src/simulation` | Rules at a fixed 60 ticks per second. No DOM, no Babylon, no clock, no `Math.random` |
| `src/render` | Babylon scene, models, aiming rays |
| `src/ui` | Lobby, HUD, results, nickname |
| `src/audio` | Sound effects |
| `src/persistence` | Local records and settings |
| `src/leaderboard` | Second screen |

Keep `main.ts` small: it only wires modules together.

## 2. World (metres)

- Cabin 14 x 14, wall plane at 7 from the centre, ceiling about 5.5. Player eye at the centre, height 1.65. Field of view 1.01 rad, near plane 0.03.
- One window in the middle of each wall. A is ahead, B right, C behind, D left (90 degrees apart). Opening: half width 1.4, sill 1.4, top 3.15.
- Three boards per window at z 6.45, size 3.29 x 0.162 x 0.105, heights 2.91 / 2.36 / 1.88, tilts -0.063 / 0.091 / -0.044 rad, colours `#c38350` `#b47647` `#c88a53`, dark nail at each end.
- Zombies wait at z 7.48 outside, and land at z 5.88 inside.
- A stencilled wooden sign with the window letter hangs above each window, pale yellow `#ffce82` on dark.

## 3. Rules

### Player
100 HP. Fixed position in Sprint, free 360 degree look, pitch limited to +-1 rad. Left click fires. Holding right click or E on a window places wood, in both modes. Firing is blocked while repairing or reloading. Reload is automatic when the magazine is empty. In Free Move, R reloads earlier if the magazine is not full. Reserve ammo is unlimited.

| Weapon | Damage | Magazine | Ticks between shots | Reload ticks | Notes |
|---|---|---|---|---|---|
| Sentinel (start) | 40 | 8 | 20 | 72 | One shot per click |
| Arc Rifle | 24 | 25 | 7.5 | 96 | Automatic while held |
| Breaker | 18 per pellet | 5 | 50 | 108 | 6 pellets, spread 0.026 rad |

Head hits deal double damage.

### Enemies
| Kind | HP | Speed m/s | Damage | Attack ticks | Board ticks | Points | Cloth |
|---|---|---|---|---|---|---|---|
| Walker | 80 | 1.6 | 10 | 90 | 90 | 100 | `#427477` |
| Runner | 60 | 3.2 | 15 | 72 | 72 | 150 | `#bf5638` |
| Brute | 180 | 1.0 | 25 | 120 | 60 | 250 | `#796095` |

1. Spawn 6.65 m beyond the contact line and walk to the window. At most 24 alive; extra spawns wait in order.
2. Enemies queue 1.18 m apart per window. Only the first one attacks.
3. Each board interval removes one board. Removing the last one breaks the glass and that enemy starts climbing at once.
4. Climbing lasts 78 ticks. The climber keeps its lane even if a board is placed meanwhile.
5. Once inside it walks to 1.55 m from the player and hits every attack interval.

### Repair
60 ticks of holding the repair button on one window restores one board. Releasing, looking at another window or reloading loses the partial progress. When a repair and a board break fall on the same tick, the repair resolves first.

### Waves
Five equal blocks of 27 s (135 s / 5). Each block starts with 5 s of preparation. Walkers / runners / brutes: 8/0/0, 8/4/0, 9/5/2, 10/7/3, 10/9/5 (80 in total).

With `kinds` as the flat list of a wave (walkers, then runners, then brutes), `n` its length and `i` the spawn index:
- spawn tick = block start + 300 + floor(i * (27 - 8) * 60 / n)
- window = (i + wave - 1 + floor(i / 4) * 2) mod 4
- kind = kinds[(i * (n - 1) + wave) mod n]

Surviving enemies stay when a block ends.

### Score
- Kill: enemy points, +25 for a headshot, + min(40, 10 * (combo - 1)).
- Combo grows per kill and resets after more than 5 s without one, or when the player is hit.
- +200 at the end of a block if none of its enemies remain. +500 for surviving to the end.

### Gold box
At the end of blocks 1 to 4 a gold box appears in window (wave - 1) mod 4 for 12 s. Shooting it gives: Arc Rifle after block 1, Breaker after block 2, +25 HP after block 3, Breaker after block 4. The shot does not count for accuracy.

### Metrics
- **Aim:** shots that hit / shots fired.
- **Incident:** starts when a window loses a board and no incident is open there. Closed by finishing a repair there or killing an enemy outside at that window. An entry closes it as missed.
- **Reaction:** median time from start to response. **Awareness:** answered / total incidents. Show `N/A` with no data.

### Free Move (main mode)
Everything not listed here is the same as in Sprint, and the rules of Sprint must not change.
- 170 s, so five blocks of 34 s. The spawn spacing uses (34 - 8). Windows start with two boards.
- **Walk:** WASD or the arrow keys, 3.55 m/s relative to the view. Diagonals are not faster. The position is limited to 5.04 m from the centre on each axis. The simulation owns the position.
- **Build:** look at a window that is missing boards, be within 3.5 m of its centre measured on the floor, and hold E. Right click also works. Walking is allowed while building. Releasing, looking away or leaving the range loses the partial progress.
- **Help text**, when the player looks at a window that is missing boards: `HOLD E · PLACE BOARD` in range, `GET CLOSER` out of range.
- **R** starts a normal reload if the magazine is not full and the player is not reloading or building.
- Enemies inside chase the player and stop at 1.36 m. They hit from up to 1.65 m, also while the player moves: the attack recharges during the chase, and the last 0.4 s only counts within reach, so stepping away in time dodges it.
- The player cannot walk through an enemy inside: at least 0.8 m stay between them, and the player slides around.
- Aiming and the danger arrow use the player's position.
- It has its own records and its own live board.

## 4. Screens

- **Lobby:** title HOLD THE / NIGHT, "170 seconds. Four windows. One record.", a large START · FREE MOVE button for Free Move, its controls (WASD move, mouse aim, left click fire, E or right click place board, R reload), MOUSE ONLY · 135 S as a second, smaller button for Sprint, local top 10 of the selected mode, settings (sensitivity 0.25-2, volume 0-1), link to the live board.
- **Mode names:** there are exactly two modes. Visitors see FREE MOVE and MOUSE ONLY on every screen (start buttons, record tabs, results, live board). Sprint is only the internal name of MOUSE ONLY.
- **HUD:** wave, countdown and score on top; HP, four windows with their boards, weapon at the bottom; an ammo counter; crosshair with hit feedback; an arrow around the crosshair toward the nearest danger; warnings "AT WINDOW", "CLIMBING", "INSIDE" with the letter; contextual help in the lower centre (reload time, repair progress, gold box).
- **Ammo counter:** bottom right, large enough to read without looking away from the crosshair, as bullets left / magazine size, for example `6 / 8`. At 25 % or less it turns `#ff6540` and shows `LOW AMMO`. While reloading it shows `RELOADING` and a bar that fills up. Same in both modes.
- **Results:** score, survived or overrun, and Wave, Kills, Headshots, Aim, Reaction, Awareness, Attended, Combo, Time, Damage, Repairs, Cleared, record and place. Then a nickname, save, play again.
- **Nickname:** 2 to 12 letters, digits, spaces, "-" or "_", typed with the keyboard. A ready-made one such as GUEST-042 is already filled in, so anyone saves with one click. Trimmed, always shown as plain text, checked against a short built-in list of offensive words, and never carried over to the next visitor. Typing never triggers game keys. Older records with initials still load.
- **Live board** at `/leaderboard/` for Free Move and `/leaderboard/?sprint` for Sprint: top 10, record and last score, updates by itself on a second monitor in the same browser profile.

Style: background `#09121c`, text `#fcf4df`, accent `#ffb350`, danger `#ff6540`, HP `#89ecca`, ammo `#67d7ee`. Title in Impact, skewed -6 degrees. Labels in bold monospace capitals. Flat dark panels with a 3 px accent line on top.

## 5. Booth behaviour

- The first click captures the mouse and starts the run without firing.
- The clock never pauses. Losing focus clears all input at once, movement keys included, and offers Resume for 20 s, then the run is abandoned and not saved.
- After 25 s without activity on any screen outside a run, return to the lobby **with Free Move selected and the operator's default volume and sensitivity**. Nothing from one visitor may reach the next.
- Each run is saved once. Ranking: score, then blocks cleared, then less damage, then accuracy.
- Works offline after the first load, reload included.
- Targets: 60 FPS, start under 10 s, next run under 2 s.

## 6. Art direction

Low-poly boxes, warm lantern inside against cold blue moonlight outside. No gore.
- **Cabin:** horizontal plank walls in brown tones, posts, beams, braces, plank floor with moonlight falling through each window, a lantern to the right of each window at (2.36, 2.34), a pinned map to its left, crates, shelves, two sealed double doors, small red and teal flags on a string.
- **Outside:** blue fog, layered fir trees, light rain, a moon behind window A.
- **Zombies:** jointed blocky figures, pale green skin `#94bc9a`, dark hair, glowing orange eyes `#ff6b29`, ragged cloth in the colour of their kind. They walk, reach for boards, vault the sill, swing, flinch and fall.
- **Weapon:** chunky blue-grey sidearm with gold and cyan details, recoil, muzzle flash, lowered while reloading or repairing. Arc Rifle and Breaker have different silhouettes.

## 7. Out of scope

Shop, accounts, backend, online ranking, multiplayer, extra maps, runtime AI. The Endless mode is not part of this version.
