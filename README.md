# Astral Survey

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/hongvi8876/astral-survey/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/hongvi8876/astral-survey/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Entered in the [best space exploration game bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200) on [make.fun](https://make.fun/).

A 2D top-down space exploration game. Pilot a survey ship across a star
map, scan 8 sites, and dock at Harborlight Station before the 180-second
mission clock runs out. Scanning the First Light Beacon reveals a hidden
9th site — the Whisper Rift, worth 50 ORE.

## How to play

- **WASD / arrow keys** — thrust (the ship turns smoothly toward the
  direction you push, with Newtonian drift)
- **Click** — set a waypoint; the ship steers itself there
- **SPACE or E** — hold to scan a site in range (2 s channel)
- **P** — pause, **M** — mute

Fuel burns while thrusting (6/s) and refills while docked at a station or
depot (45/s). Docking needs speed under 60 near a station. Run out of fuel
and drift to a stop, or let the clock hit zero, and the mission fails.

Score = ORE + time left (seconds) + fuel / 2. Your best score is kept in
localStorage.

## Run it

```
node serve.ts --port 8080
```

Then open http://localhost:8080 in a desktop browser. No build step, no
network: the game is static files under `game/`, all art is drawn on a
canvas and all sounds are synthesised with WebAudio.

## Hand in

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the kit's `buildDossier`.

## Screenshots

The four renders in `screenshots/` are staged by `game/src/shots.js`
through `?shot=start|play|scan|end&seed=1`: the title screen, mid-flight
after 18 s of autopilot, the moment Halo is surveyed, and the win screen
after the autopilot completes the mission (8/8 sites, 210 ORE).
