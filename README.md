<p align="center">
  <img src="docs/art/troll.gif" width="240" height="220" alt="Boulder Troll: animated pixel art, drawn entirely in code">
</p>

<h1 align="center">Przypływ Mgły (Fog Tide)</h1>

<p align="center">
  A real-time strategy game for the browser: found settlements, grow them into towns, explore a world that breathes fog and fight for it with friends in online multiplayer for 2–4 players. Written in TypeScript, with every sprite drawn in code.
</p>

<p align="center">
  <a href="https://michalbursztyn.github.io/fog-tide/"><img alt="Play in the browser" src="https://img.shields.io/badge/%E2%96%B6%20play-in%20the%20browser-5f8a3c?style=for-the-badge"></a>
</p>

<p align="center">
  <a href="https://github.com/michalbursztyn/fog-tide/actions/workflows/tests.yml"><img alt="Tests" src="https://github.com/michalbursztyn/fog-tide/actions/workflows/tests.yml/badge.svg"></a>
  <img alt="510 automated tests" src="https://img.shields.io/badge/tests-510-2f7d4a">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&amp;logoColor=white">
  <img alt="Phaser 3" src="https://img.shields.io/badge/Phaser-3-6b4fbb">
  <img alt="Multiplayer: 2–4 players" src="https://img.shields.io/badge/multiplayer-2%E2%80%934%20players-b5762e">
  <br>
  <a href="README.pl.md">Wersja polska</a>
</p>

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

## Creatures of the fog

There are no image files in the game. Every creature is drawn in code, frame by frame, and these clips were rendered straight from that drawing code, without a background.

The giants get the most attention: every troll and every treant you meet has its own look, and each of them walks, swings, throws, roars and rests with its own set of frames. *(The troll and treant art below is the newest version from development; the playable build still uses the previous drawings.)*

<table>
  <tr>
    <td align="center" valign="bottom"><img src="docs/art/troll-0.gif" width="144" height="132" alt="Troll Głazownik"><br><sub><b>Głazownik</b><br>slate growths, stone maul</sub></td>
    <td align="center" valign="bottom"><img src="docs/art/troll-1.gif" width="144" height="132" alt="Troll Mszarz"><br><sub><b>Mszarz</b><br>moss, ferns, log club</sub></td>
    <td align="center" valign="bottom"><img src="docs/art/troll-2.gif" width="144" height="132" alt="Troll Żyłowiec"><br><sub><b>Żyłowiec</b><br>amber crystals</sub></td>
    <td align="center" valign="bottom"><img src="docs/art/troll-3.gif" width="144" height="132" alt="Troll Siwy"><br><sub><b>Siwy</b><br>the old one, with a boulder</sub></td>
  </tr>
  <tr>
    <td align="center" valign="bottom"><img src="docs/art/treant-0.gif" width="126" height="132" alt="Treant Bladokory"><br><sub><b>Bladokory</b><br>pale, twisted bark</sub></td>
    <td align="center" valign="bottom"><img src="docs/art/treant-1.gif" width="126" height="132" alt="Treant Brzozowiec"><br><sub><b>Brzozowiec</b><br>birch, elven gardens</sub></td>
    <td align="center" valign="bottom"><img src="docs/art/treant-2.gif" width="126" height="132" alt="Treant Mchobrody"><br><sub><b>Mchobrody</b><br>old bark under moss</sub></td>
    <td align="center" valign="bottom"><img src="docs/art/treant-3.gif" width="126" height="132" alt="Treant Wierzbiec"><br><sub><b>Wierzbiec</b><br>silver willow</sub></td>
  </tr>
</table>

And the rest of the wildlife living between the settlements:

<table>
  <tr>
    <td align="center" valign="bottom"><img src="docs/art/palehorn.gif" width="84" height="80" alt="Bladoróg"><br><sub><b>Bladoróg</b><br>Palehorn</sub></td>
    <td align="center" valign="bottom"><img src="docs/art/dusk_hound.gif" width="80" height="68" alt="Ogar Zmierzchu"><br><sub><b>Ogar Zmierzchu</b><br>Dusk Hound</sub></td>
    <td align="center" valign="bottom"><img src="docs/art/pack_mother.gif" width="108" height="88" alt="Stara Wadera"><br><sub><b>Stara Wadera</b><br>Pack Mother</sub></td>
    <td align="center" valign="bottom"><img src="docs/art/moss_aurochs.gif" width="126" height="99" alt="Omszały Tur"><br><sub><b>Omszały Tur</b><br>Moss Aurochs</sub></td>
  </tr>
  <tr>
    <td align="center" valign="bottom"><img src="docs/art/gravel_crawler.gif" width="76" height="56" alt="Żwirołaz"><br><sub><b>Żwirołaz</b><br>Gravel Crawler</sub></td>
    <td align="center" valign="bottom"><img src="docs/art/glass_lurker.gif" width="80" height="76" alt="Odłamnik"><br><sub><b>Odłamnik</b><br>Glass Lurker</sub></td>
    <td align="center" valign="bottom"><img src="docs/art/stilt_strider.gif" width="105" height="141" alt="Szczudlarz"><br><sub><b>Szczudlarz</b><br>Stilt Strider</sub></td>
    <td></td>
  </tr>
</table>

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
