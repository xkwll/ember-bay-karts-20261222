# Ember Bay Karts

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/xkwll/ember-bay-karts-20261222/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/xkwll/ember-bay-karts-20261222/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A top-down kart racer on a sunset island circuit: 8 karts (you plus 7 AI rivals), 3 laps, drifting with mini-turbo boosts, glowing item crates (Turbo Boost, Bubble Shield, Slick Drop and a homing Comet), and a dirt shortcut with boost pads that cuts the hairpin. Race the pack, grab comeback items when you're behind, and cross the checker line first.

## How to play

- **Drive:** WASD or arrow keys — or hold the left/right side of the screen to steer (mouse/touch)
- **Drift:** hold Shift or Space while steering; sparks turn blue → yellow → orange, release for a mini-turbo
- **Item:** press E (or click the centre of the screen) after grabbing a glowing ★ crate
- **Pause:** P · **Restart:** R · **Mute:** M
- The dirt **SHORTCUT** is shorter but slower — hit its orange boost pads. Off-road grass and sand slow you down, and a hit spins you exactly once (a Bubble Shield blocks one hit).
- Best lap and best total time are saved in your browser.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a browser. No build step and no dependencies — plain canvas + WebAudio synth, split into `game/src/track.js`, `karts.js`, `items.js`, `render.js`, `audio.js` and `main.js`.

<sub>Entered on [make.fun](https://make.fun/?ref=rxs7gybf&utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
