# SKYLINE EXPRESS — courier flight

[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/WuYuanJie-211/flight-20261219-entry/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/WuYuanJie-211/flight-20261219-entry/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200)

A bright arcade courier flight game for the browser. You fly mail and cargo
along an 8.2 km route — valley floor, ridge climb, canyon thread, summit
approach — threading 24 numbered rings against three rival couriers, scooping
fuel pods, and finishing with a precision stop on the summit platform.

## Play

Open `game/index.html` in a desktop browser, or serve it locally:

```
node serve.ts
# http://localhost:8080
```

- **W/S** throttle · **A/D** roll · **mouse** steer · **SPACE** airbrake ·
  **SHIFT** afterburner · **R** restart · **H** autopilot demo · **M** sound ·
  **P** pause/help
- Title screen: pick one of **12 campaign shifts** (weather, delivery window
  and cargo grow per shift) and one of **6 aircraft** with different top
  speed, agility and fuel tank.
- Rings pay 100, perfect centre passes 160; consecutive hits build a
  multiplier up to ×3.25. Near misses pay 15. The settlement adds landing
  precision, time, fuel and cargo bonuses and grades you S–D.
- **4 weathers** (clear, crosswind, golden hour, bright squall) push the
  plane sideways; **48 named landmarks** and **12 fuel pods** line the route.
- Rivals Mira, Jun and Petra race the same route on fixed pace curves; live
  ±second deltas ride the HUD and the full-width route bar.

## Build / hand-in

Static files only — no build step, no network, no libraries. `game/` holds
the game (`index.html` + ES modules under `src/`). `main.ts` (Node 22) copies
`game/` and `screenshots/` to the output directory and writes `dossier.json`
with the vendored make.fun library:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are staged from one real autopilot flight of the game's own
deterministic simulation via `?shot=cover|ridge|canyon|settle&seed=3`
(see `shots.json`).

Entered in [Make the best flight game](https://make.fun/c/best-flight-game-20261219-1200) on make.fun.
