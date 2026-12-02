[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/xuqian193/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/xuqian193/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# COPPERLINE RIDGE GP

A top-down circuit racer built for the [make.fun](https://make.fun/bounty/best-racing-game-20261202-2000) best racing game bounty. Eight cars, three laps, one sunset mountain-ridge circuit — out-brake the field into the hairpin, ride the boost pads, and take the chequered flag on Copperline Ridge.

## How to play

- **Drive:** Arrow keys or WASD — Up/W accelerate, Down/S brake and reverse, Left/Right (or A/D) steer.
- **Handbrake / drift:** Space — tap it to slide the hairpin, but it bleeds speed.
- **Pause:** P or Esc. **Restart:** R. **Mute:** M. **Start:** Enter or click START RACE.
- **Mouse:** clickable menu buttons (Start Race, How to Play) and a car-colour picker on the title screen.
- **Goal:** finish 3 laps ahead of 7 rivals. Stay on the asphalt — the dirt runoff slows you hard and the rock wall scrubs your speed. Cyan chevrons are boost pads. Wrong-way driving flashes a warning.

## Features

- A hand-designed closed circuit with a climbing right-hander, a tight ridge hairpin, a fast S-bend and a final corner onto the start straight, built from a Catmull-Rom centerline spline with checkpoints.
- 7 AI rivals with distinct colours, names, skill levels and racing lines, gentle rubber-banding, and overtaking behaviour — the field stays close for the whole race.
- Real race structure: 3-lap races, live position (1st–8th), lap counter, current/last/best lap times, race timer, speed in km/h, minimap with live dots, 3-2-1 countdown lights, and a full results table (position, total time, best lap, lap 1) at the finish.
- Arcade handling with speed-sensitive steering, handbrake drift, skid marks, off-track dust, wall sparks, boost flames and speed lines.
- Procedural sunset art only — no external assets: mountain ridge, trees, rocks, crowd grandstands, checkered start line, kerbs and boost pads, all drawn in canvas.
- Synthesised WebAudio: engine hum pitched by speed, skid noise, boost whoosh, countdown beeps, finish fanfare and a quiet chord-loop soundtrack. Mute with M; audio starts only after a user gesture.
- Deterministic seeded racing: `?shot=start|play|battle|finish&seed=N` stages exact frames for screenshots (`window.__shotReady` signals readiness).

## How to run

```sh
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` directly in a desktop browser. No build step, no network requests — the game is static files under `game/`.

## Tests

```sh
node --test tests/sim.test.mjs   # pure-simulation tests (laps, wrong way, boost, AI, finish)
node tests/smoke.mjs             # live headless-Chrome play test (drive, pause, mute, restart)
node shoot.mjs                   # re-render the 4 screenshots in screenshots/
```

## Layout

- `game/index.html` + `game/src/` — the game (config, random, track, sim, ai, audio, input, render, main, shots)
- `main.ts` — submission program: copies `game/` and `screenshots/` to the output dir and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, verbatim
- `screenshots/` — 4 real renders of the game (start grid, mid-race, boost-pad battle, results)
- `tests/` — sim tests and the live smoke test
