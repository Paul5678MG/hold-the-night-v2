# HOLD THE NIGHT

A first-person arcade survival game for an event booth. Four windows, one cabin, less than three minutes. Shoot the zombies, rebuild the boards and beat the record on the big screen.

Built for **Category 3 (Event Mini Game)** of [Cloud9 x JetBrains: Sky's The Limit Hackathon 2026](https://cloud9.devpost.com).

![A zombie attacks window A while the player defends the cabin](docs/images/hud.png)

## How it meets the category

| The booth needs | What the game does |
|---|---|
| Short sessions | A run lasts at most 170 seconds, or 135 in the mouse only mode |
| Controls without a tutorial | Move, aim, shoot, place boards. On-screen hints appear when they matter |
| A complete loop | Lobby, game, results with a nickname, and back to the lobby |
| A skill that helps gamers | Aim, reaction time and awareness are measured and shown after each run |
| A live leaderboard on a second monitor | A separate screen shows the top 10, the record and the last run, and updates by itself |
| No Wi-Fi | After the first load, the game and the leaderboard open with no network |
| A clean start for every visitor | After 25 seconds of inactivity it returns to the lobby and resets the nickname and settings |

## Play

| Mode | Time | Player |
|---|---|---|
| **FREE MOVE** (main) | 170 s | Walks around the cabin and must be close to a window to repair it |
| **MOUSE ONLY** | 135 s | Stays in the centre and only needs the mouse |

| Control | Action |
|---|---|
| W A S D or arrow keys | Move (FREE MOVE) |
| Mouse | Aim |
| Left click | Fire |
| Hold E or right click on a window | Place a board |
| R | Reload early (FREE MOVE). Reloading is automatic when the magazine is empty |

Survive five waves of walkers, runners and brutes. Headshots deal double damage, kills in a row build a combo, and a gold box after each of the first four waves gives a new weapon or health.

![The lobby, with both modes and the local records](docs/images/lobby.png)

## Run it

You need [Node.js](https://nodejs.org) 22.13 or later in the 22 line, or 24, and a desktop browser with WebGL 2. It is tested in Chromium.

```sh
git clone https://github.com/Paul5678MG/hold-the-night-v2.git
cd hold-the-night-v2
npm ci
npm run build
npm run preview -- --port 4173
```

Open <http://localhost:4173>. If you opened an older build before, reload the page once.

## Set up a booth

1. Open the game on the main monitor and press F11 for full screen.
2. Press **LIVE BOARD** in the lobby and move that window to the second monitor. Use the same browser profile, because the records are shared through it. The board for MOUSE ONLY is at `/leaderboard/?sprint`.
3. Set the volume and sensitivity in **SETTINGS**. They return to their defaults when the game is idle.

Records are stored only in that browser. There is no account, server or tracking.

## How it is built

TypeScript, [Babylon.js](https://www.babylonjs.com), Vite and plain HTML and CSS. All models, textures and sounds are generated in code, so the repository contains no third-party art or audio.

| Folder | What it owns |
|---|---|
| `src/config` | Every tuning number |
| `src/simulation` | Game rules at a fixed 60 ticks per second, independent of graphics and time |
| `src/render` | 3D scene, zombies, weapons and input |
| `src/ui` | Lobby, HUD, results and nickname |
| `src/audio` | Sound effects |
| `src/persistence` | Local records and settings |
| `src/leaderboard` | Second screen |

The full rules are in [docs/SPEC.md](docs/SPEC.md).

## Tests

372 unit tests cover the rules, and 32 browser tests cover both modes, offline use, the leaderboard window and 30 runs in a row per mode.

```sh
npm run typecheck
npm run lint
npm test
npx playwright install chromium
npm run test:e2e
```

## Built with JetBrains tools

Most of the game (over 80% of the code, by lines added) was written with Junie in WebStorm: rules, 3D scene, combat, screens, live leaderboard and offline mode. Claude Code and Codex helped with planning, testing and final polish. Paul and Caleb directed the work, made the decisions and playtested.

Full history: [development log](docs/DEVELOPMENT_LOG.md) and [provenance](docs/PROVENANCE.md). Junie's plans are in [.junie/plans](.junie/plans).

## License

[MIT](LICENSE). Dependencies keep their own licenses.

This is an independent hackathon project. It is not owned or endorsed by Cloud9 or JetBrains.
