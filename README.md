# Comet Cup Kart GP — eight karts, three circuits, one chequered line

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/zeromix555/comet-cup-kart-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/zeromix555/comet-cup-kart-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

An original kart racer that plays in a desktop browser from static files with no network requests. You start at the back of an eight-kart grid under the Comet Cup gantry, hunt down seven rivals with names, colours and tempers of their own, and cross the chequered finish first over three laps. Item boxes roll you a chili turbo, a soap-bubble shield, a homing comet seeker or an ink slick; drifting the hairpins charges a release boost; the standings tower, minimap, lap counter and speedometer never leave the screen.

Entry for the make.fun bounty: https://make.fun/bounty/best-kart-racer-game-20261222-1600

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

`↑`/`W` accelerate, `↓`/`S` brake, `←` `→`/`A` `D` steer, `Shift` drift (release for the boost), `Space` or click uses your item, hold the mouse to steer toward it, `P` pauses, `M` mutes, `R` restarts. On the title screen `←` `→` pick a circuit and `Enter` races.

## The cup

- **Three circuits:** Sunset Bay (palm straights, a lighthouse hairpin, a downhill run to the gantry), Neon Canyon Run (tight S-bends between glowing mesas) and Pine Peak Climb (a mountain climb, a blind crest, the long fall home) — each with its own sky, kerbs, roadside dressing and racing line.
- **A real grid and a real finish:** start lights, eight karts on the grid, checkpoint gates around the loop so laps are earned, lap timing with best lap, final-lap call, confetti at the line and a full results table.
- **Items that make comebacks:** drive through a `?` box and the roulette rolls weighted by your place — the further back you are, the likelier a chili turbo or comet seeker. Shields pop exactly once, seekers home and spin their target exactly once, ink slicks wait where you dropped them.
- **Rivals who race:** seven AI karts follow the curvature's racing line, brake for hairpins, wander, rubber-band gently so the pack stays a race, pick up and use items, and wear name plates so you know who just spun you.
- **Feel:** drift with sparks that change colour as the charge builds, boost flames, grass that slows you and throws dirt, kart-to-kart nudges, screen shake on a spin, and procedural WebAudio — an engine hum that follows your speed, drift squeal, countdown beeps, item jingles and a victory fanfare. No image or audio files at all; every kart, palm, billboard and grandstand is painted in code.

## Layout

- `game/index.html` — the page shell; `game/style.css` — the full-window stage.
- `game/src/track.js` — the three circuits as segment roads: curves, hills, item-box rows, checkpoint gates, minimap outline.
- `game/src/sprites.js` — every picture painted in code: karts, item boxes, palms, cacti, pines, billboards, grandstands, balloons, item icons.
- `game/src/audio.js` — procedural WebAudio engine, drift, jingles and fanfare.
- `game/src/main.js` — race state, rival brains, items, drifting, the pseudo-3D road renderer, HUD, menus and screenshot staging.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` via `vendor/makefun-game.ts`.
- `screenshots/` — four real renders of the game (the grid under the gantry, lap 2 chasing the pack through item boxes, final lap inside a bubble shield, crossing the finish first).

## License

MIT — see `LICENSE`.
