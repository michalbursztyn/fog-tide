# Przypływ Mgły (Fog Tide)

A real-time strategy game for the browser: found settlements, grow them into towns, explore a world that breathes fog and fight for it with friends in online multiplayer for 2–4 players. Written in TypeScript, with all of the pixel art drawn in code.

**[▶ Play in the browser](https://michalbursztyn.github.io/fog-tide/)** · [Wersja polska](README.pl.md)

[![Tests](https://github.com/michalbursztyn/fog-tide/actions/workflows/tests.yml/badge.svg)](https://github.com/michalbursztyn/fog-tide/actions/workflows/tests.yml)

![Gameplay: a young settlement, fields and a pasture of wild creatures](docs/screenshots/gameplay.jpg)

> The game is in Polish. Best played in a desktop browser with a mouse and keyboard.

## Made for multiplayer

Fog Tide is designed first of all as a game between people. The five computer-controlled communities of the world are deliberately restrained: they live their own lives, offer services and defend their homes, but they do not try to take the game away from the players. Against other people the game is at its best. Solo, it is a good way to learn the economy, explore the world and see the content, but not a full challenge.

The browser version above is single-player plus the World Overview. Hosting a multiplayer session runs a small server on one computer (see [Run it locally](#run-it-locally)).

## What's in the game

- **Settlements that grow on the map:** Settlement → Stronghold → Fortress, with specializations, fields, lumber yards, mines, stables and barracks laid out tile by tile.
- **Economy and military:** food, materials, Essence and iron; conscription, army plans, attack-moves and formations.
- **Fortifications and sieges:** palisades rebuilt into walls, gates, towers and catapults.
- **A living world:** five communities with their own buildings, units and landscapes (the Whispering Mycelium, the Glass Pilgrims, the Orcs of the Ash Fang, the Dwarves of the Stone Threshold and the Elves of the Old Forest), wild creatures and their lairs, places of power and hidden locations.
- **Fog:** it rises and falls, hides the map and brings creatures with it.
- **World Overview:** an exhibition of all current content and a regular generated world, both with a free editor, building levels, undo and live tests.
- **Seeds:** the same seed and settings always generate the same world.

## How it's built

- **One simulation for both modes.** `src/sim` is a deterministic simulation with a fixed 0.1 s step and no dependency on the DOM or Phaser. In single-player it runs in the browser; in multiplayer the same code runs on the server, which is the only source of truth.
- **The server decides.** Every command from a client is treated as untrusted and checked for ownership, visibility and game rules before it runs.
- **Fog of war enforced on the server.** Each player receives only what they can see. Snapshots and the 10 Hz movement stream follow the same hiding rules, including forests and buried creatures.
- **A network protocol built for latency.** Versioned protocol, compact frames on separate streams for state and movement, decoding in a Web Worker, march corridors planned in small budgeted chunks, and a latency timeline that players can copy into a bug report.
- **Hosting from home.** The multiplayer launcher starts a Cloudflare Quick Tunnel, so friends join through a link without port forwarding. The downloaded binary is checked against its SHA-256.
- **Incremental rendering.** Phaser 3 draws the world in chunks; towns and terrain are redrawn incrementally within a frame budget.
- **Saves** live in the browser (autosave plus three slots); multiplayer sessions are saved on the host.

| | |
| --- | --- |
| TypeScript (game and server) | ~46,000 lines in 271 files |
| Automated tests | 510 tests (`node:test`), plus type checks and a simulation smoke test |
| Graphics | no image files: every sprite, building and terrain tile is drawn in code |
| Stack | TypeScript · Phaser 3 · Vite · Node.js · WebSocket (`ws`) · Cloudflare Tunnel · GitHub Actions |

Technical documentation (in Polish): [architecture](ARCHITECTURE.md), [network](docs/NETWORK.md), [multiplayer](docs/MULTIPLAYER.md), [performance](docs/PERFORMANCE.md), [features](docs/FEATURES.md).

## Screenshots

![Main menu](docs/screenshots/menu.jpg)

![World Overview: the siege exhibit with the editor panel](docs/screenshots/world-overview.jpg)

## Run it locally

Requires Node.js 24 or newer.

```bash
npm ci
npm start             # single-player and World Overview at http://localhost:5174
npm test              # type checks, simulation smoke test and 510 tests
npm run build         # static build in dist/
```

Multiplayer for 2–4 players: run `graj-multiplayer.bat` (or `npm run multiplayer`) on the host computer and send the invite link to your friends. The host launcher currently supports Windows; details are in [docs/MULTIPLAYER.md](docs/MULTIPLAYER.md).

### Controls

| Input | Action |
| --- | --- |
| Left click / drag | select a unit or a group; Shift adds to the selection |
| Right click | move, attack, investigate a place or escort |
| Ctrl + right click or F | attack-move |
| WASD / arrows / middle button | camera |
| Mouse wheel | zoom |
| Space / 1, 2, 3 | pause / speed (single-player and World Overview only) |
| H / Tab | capital / next settlement |
| J / R | command: armies / conscription |
| O / K | discoveries / contacts |
| Esc | cancel, close a window, deselect, menu |

## About

Made by **Michał Bursztyn**, Computer Engineering student at Wrocław University of Science and Technology. I built it with the help of AI tools (Claude Code, Codex). My main project is [Imprezograf](https://github.com/michalbursztyn/imprezograf), a shared photo album for parties with a live show on the TV.

This repository is a public snapshot of the last tested playable version (27 October 2026). The development history is kept in a private repository.

[LinkedIn](https://www.linkedin.com/in/michal-bursztyn/)

## License

Copyright © 2026 Michał Bursztyn. All rights reserved. The code is public so you can read it and play the game; it may not be copied, modified or reused without permission. See [LICENSE](LICENSE).
