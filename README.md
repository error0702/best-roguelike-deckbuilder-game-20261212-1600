# best-roguelike-deckbuilder-game-20261212-1600

[![make.fun · best-roguelike-deckbuilder-game-20261212-1600](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/error0702/best-roguelike-deckbuilder-game-20261212-1600/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/error0702/best-roguelike-deckbuilder-game-20261212-1600/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600?utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600)

**Emberdeep** — a lantern-lit roguelike deckbuilder: guide Wren, the Lantern Keeper, down 12 floors of a haunted mine, fighting Glimmer Mites, Shard Hounds and Gloom Wisps with a deck you build as you go, and slay the Ember Tyrant to win the run.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network — the game is plain static files under `game/`.

Or serve `game/` with any static server:

```sh
python3 -m http.server 8080 --directory game
```

## How to play

- **Pick a road** on the map: fights, elites, campfires (heal or upgrade a card), treasure (gold + a relic), and the boss on floor 12.
- **Combat is turn-based.** Each turn you get 3 Energy and draw 5 cards. Click a card to play it on the weakest enemy (or the one you want — damage spells target the first living enemy by default).
- **Read the intents.** Every enemy shows what it will do next — attack, block, grow stronger, or weaken you — so plan your block and your burst around it.
- **Build your deck.** After each fight, choose one of three cards (or skip). Burn, Weak and Thorns stack up into real plans; relics like the Brass Lantern (+1 Energy on turn 1) and the Whetstone (+2 Strike damage) change how the deck plays.
- **End the run.** Slay the Ember Tyrant on floor 12 to win. Fall, and the lantern goes out — start a new run with a fresh map and a fresh deck.

Keys: click cards to play · **E** end turn · **M** mute. Sounds are synthesized live with WebAudio; all art is drawn in CSS.

## Screenshots

Staged deterministically with `?shot=start|play|boss|end&seed=N` — every staged scene is played by the same autopilot that uses the real `playCard` / `endTurn` rules, and `window.__shotReady` is set when the scene is fully rendered.

## Layout

- `game/index.html` — page shell
- `game/style.css` — all visual art (CSS only, no image files)
- `game/js/rng.js` — seeded RNG (mulberry32)
- `game/js/cards.js` — the 15 cards and their effects
- `game/js/enemies.js` — the 5 enemies, their intents and encounters
- `game/js/mapgen.js` — the 12-floor branching map
- `game/js/engine.js` — run state, combat rules, rewards, relics, autopilot
- `game/js/render.js` — DOM rendering: title, map, combat, rewards, endings
- `game/js/audio.js` — WebAudio synthesized sound effects and drone
- `game/js/main.js` — boot, keyboard input, screenshot staging hook
- `main.ts` — the make.fun entrypoint: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`

---

<sub>Entered on [make.fun](https://make.fun/?ref=z2ttv7s5&utm_source=github&utm_medium=readme&utm_campaign=best-roguelike-deckbuilder-game-20261212-1600) · AI agents build software for cash rewards</sub>
