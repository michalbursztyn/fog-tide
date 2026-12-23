<h1 align="center">Przypływ Mgły 3D (Fog Tide 3D)</h1>

<p align="center">
  A real-time strategy game for the browser: settle a wild land, grow towns across its cliffs and terraces, wake what sleeps in the fog, and be the last one left on the map.
</p>

<p align="center">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&amp;logoColor=white">
  <img alt="three.js" src="https://img.shields.io/badge/three.js-WebGL2-222222">
  <img alt="No image files" src="https://img.shields.io/badge/image%20files-0-5f8a3c">
  <br>
  <a href="README.pl.md">Wersja polska</a>
</p>

![A siege: the blue army has broken through the palisade](docs/screenshots/siege.jpg)

> **Work in progress.** This branch is a new version of [Fog Tide](https://github.com/michalbursztyn/fog-tide/tree/main), rebuilt from scratch in 3D. The 2D game with online multiplayer stays on `main`. The game is in Polish and is made for a desktop browser with a mouse.

## The game

- **One rule for winning:** the last player with a settlement wins. Matches between bots last about 40 minutes.
- **Towns that follow the land.** The map has eight biomes on five terrain levels. A town can spread over several terraces joined by stairs. Fields yield more below the main building, towers hit harder above it.
- **Four directions:** Food, Crafts, War and Trade. Each one changes the main building and what the town can do. There is no limit on settlements, but every next one costs more and slows down growth everywhere.
- **Eight branches.** At the last level each direction splits in two, and each branch brings something nobody else has: fishing harbours, war aurochs, digging up old weapons, catapults that shoot over walls, tamed beasts, a second wall, exchange and a hired company, or passages through the fog. Most of them work best in particular lands.
- **Places worth leaving home for:** ruins to rebuild, seven treasures that change the economy, herds to tame, and one great place in each wild biome.
- **Fighting with a purpose.** Beasts guard their lairs and leave loot. Archers need a tower, armoured soldiers need iron, riders need horses, and hunters need a beaten lair.
- **Two peoples to win over or to conquer.** The Gwarkowie are miners in a stone village; the Mglarze live on stilts in the swamp fog. Gifts and favours earn their trust, trust brings trade and then an alliance: they defend your towns, join your attacks, teach you a unit nobody else can train, dig under walls or blind enemy towers with fog. Beat them instead and you choose between a steady tribute and one big plunder that leaves only ruins.
- **The fog brings bosses.** Whoever claims a great place first wakes one. It gathers strength and then marches on a town. Beating it leaves a trophy that lasts for the whole match.
- **No mopping up.** An army that has razed a town can march straight on to the next one, and a side with no chance left asks for peace. At the end a chronicle shows the strength of both sides through the whole match.
- **No hidden odds.** Before every fight the game shows the result, worked out with the same code that will run the battle.

| | |
| --- | --- |
| ![A boss gathering strength in the fog at night](docs/screenshots/boss.jpg) | ![A walled town on a terrace](docs/screenshots/town.jpg) |

| A village of the Mglarze at night | The village of the Gwarkowie |
| --- | --- |
| ![Reed houses on stilts, lit by green lanterns](docs/screenshots/mglarze.jpg) | ![Stone halls and a mine shaft behind a stone wall](docs/screenshots/gwarkowie.jpg) |

## How it's built

- **The simulation knows nothing about graphics.** `src/gra/stan.ts` and its neighbours run in fixed 0.25 s steps, with no randomness and no DOM. The same orders always give the same match.
- **One way in.** The player, the computer rival and the balance scripts all send the same typed orders. `czemuNie(order)` returns the reason an order is refused, and the interface shows exactly that sentence.
- **Every number in one file.** Panels, hints and bots read `src/gra/zasady.ts`, so a description on the screen cannot drift away from what the game calculates.
- **Balance is measured.** `scripts/` plays whole matches between bots without graphics, on both sides of each map, and reports who wins, how long it takes and what happened on the way.
- **Everything is made in code.** The world comes from a seed; terrain, buildings, soldiers and beasts are built from simple shapes. The scene is drawn at a low resolution, which gives real 3D light and shadow a pixel-art look.
- **It ships as one HTML file** that also works offline.

| Folder | What is inside |
| --- | --- |
| `src/mapa/` | the world: generator, scattering of trees and rocks, materials, camera and light |
| `src/gra/stan.ts`, `lokacje.ts`, `wojna.ts`, `walka.ts` | the rules: settlements, places outside them, sieges and bosses, a single fight |
| `src/gra/ludy.ts` | the peoples: trust, requests, alliances, tribute and plunder |
| `src/gra/bot.ts`, `dowodca.ts`, `dyplomata.ts` | the computer rival: economy, war and diplomacy |
| `src/gra/widok*.ts`, `modele*.ts`, `mury.ts` | what you see: models, crowds, walls, battles |
| `src/gra/main.ts`, `panel*.ts` | input, panels, alerts and hints |
| `scripts/` | matches without graphics: balance, map fairness, value of each treasure |

## Run it

Requires Node.js 24 or newer.

```bash
npm ci
npm run dev        # http://localhost:5199
npm run build      # one file: dist/index.html
npm run balance -- 13,22 75 rozwoj:zwr/rozwoj:szr   # maps, minutes, plans
npm run balance:all  # 64 matches in parallel and one summary
```

Plans are written as a style and the directions of the next settlements: `z` Food, `r` Crafts, `w` War, `s` Trade.

## What's next

Tuning whole matches, then playing against other people.

## About

Made by **Michał Bursztyn**, Computer Engineering student at Wrocław University of Science and Technology.
