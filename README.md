# Sunset Grand Prix — a top-down circuit racer

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Naonweh22/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Naonweh22/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

An entry for the [best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000) on make.fun.

**Sunset Grand Prix** is an original top-down circuit racer that runs entirely offline in
a desktop browser. You drive the red Comet (#7) around the Sunset Loop — a hand-built
circuit with a hairpin, a set of S-curves and a long start/finish straight — against four
AI rivals in distinct cars (Vortex, Jolt, Ember, Nova), three laps, checkpoint-validated
so cutting a corner never counts. Brake early for the corners: the racing line rewards
it, and the AI does the same, so the field stays close. Drift through the S-curves and
you'll leave skid marks; run wide and the grass slows you down; kiss the edge and you'll
throw sparks.

## How to play

- **↑ / W** — accelerate · **↓ / S** — brake and reverse
- **← → / A D** — steer (steering bites harder at low speed, so the hairpin is makeable)
- **Space / Enter or click** — start, resume, race again
- **P / Esc** — pause · **M** — mute · **R** — restart the race

The countdown lights go out and the race is on. The HUD shows your lap (1/3), position
(1/5), speed in km/h, race and best-lap times, and a live minimap. The first car to
complete three laps wins; your best lap is remembered between visits.

Sounds are synthesised live with WebAudio — engine note, skid noise, countdown beeps,
lap chime and finish fanfare. No audio files, no network requests, no downloads.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to the
output directory and writes `dossier.json`.

## Layout

- `main.ts` — the entry program: copies the game and screenshots, builds the dossier
- `serve.ts` — tiny static server for local play
- `game/index.html` — the page
- `game/src/config.js` — tuning, circuit points, cars, palette
- `game/src/random.js` — seeded RNG (mulberry32)
- `game/src/track.js` — the Sunset Loop circuit (Catmull-Rom spline, lap distance, curvature)
- `game/src/car.js` — arcade car physics: grip, drift, off-track slowdown, wall scrape
- `game/src/ai.js` — the autopilot rivals drive by (early braking, racing line, rubber-banding)
- `game/src/world.js` — the race: grid, countdown, checkpoint-validated laps, positions, results
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — WebAudio-synthesised engine, skid, beeps and fanfare
- `game/src/render.js` — track, cars, skid marks, particles, HUD, minimap, screens
- `game/src/shots.js` — the deterministic screenshot scenes (`?shot=start|corner|drift|finish&seed=N`)
- `game/src/main.js` — boot and the fixed-step game loop
- `screenshots/` — four real renders of the game (the first is the cover)
- `vendor/makefun-game.ts` — the make.fun library, copied from the kit unchanged
