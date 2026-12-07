# meadow-kickoff

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/ifulchina-ops/meadow-kickoff/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/ifulchina-ops/meadow-kickoff/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Meadow Kickoff** is an original 5-a-side soccer game for the browser: the Harbor Foxes
against the Summit Owls on a striped meadow pitch, played with keyboard and mouse. It is a
complete match — kickoff, two halves with sides swapped, throw-ins, corners, goal kicks,
free kicks, penalties, golden goal if level, and a full-time stats screen.

Shape a move instead of chasing the ball: lead passes find a teammate's run, through balls
thread the space behind the defence, and a held shot climbs as it is struck harder.
Sprinting spends stamina, tired legs shoot weaker, and a tackle through the man is a foul.
Keepers set themselves for shots, dive, parry hard ones into danger, and come for loose
balls in the box. The crowd murmurs, oohs at saves and roars with confetti when the ball
crosses the line — every sound synthesized live, no audio files.

## How to play

- **Move** — WASD or arrow keys
- **Pass** — Z, or a quick mouse click (aims at the mouse)
- **Through ball** — X
- **Shoot** — hold Space or the mouse to charge, release to strike
- **Sprint** — Shift (drains stamina)
- **Tackle / press** — C (hold to send a teammate pressing)
- **Switch player** — Tab · **Pause** — P or Esc · **Mute** — M

Modes: Quick Match against the computer (Casual / Pro / Legend), or Watch Demo with both
teams computer-controlled. Half length and golden goal are set on the menu.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. The game is plain static files under `game/` with no
build step and no network request; any static HTTP server can serve it.

To hand the entry in (copies `game/` and `screenshots/` to the output and writes
`dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` + `game/style.css` — the page shell
- `game/js/match.js` — the match state machine (kickoffs, goals, restarts, halves)
- `game/js/ai.js` — team shape, pressing, marking, support runs, keeper positioning
- `game/js/actions.js` — passing, through balls, shooting, tackling
- `game/js/ball.js`, `game/js/players.js` — ball physics and player bodies/stamina
- `game/js/render-pitch.js`, `render-players.js`, `render-hud.js`, `crowd.js` — drawing
- `game/js/input.js`, `audio.js` — keyboard/mouse control frames, synthesized sound
- `game/js/shots.js` — the staged screenshot scenes (`?shot=kickoff|attack|goal|fulltime`)
- `main.ts` — the hand-in program; `vendor/makefun-game.ts` — the kit's dossier library

---

<sub>Entered on [make.fun](https://make.fun/?ref=noble-beacon-95&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
