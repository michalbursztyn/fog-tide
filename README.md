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

![A siege: the red army fights in a breach next to the gate](docs/screenshots/siege.jpg)

> **Work in progress.** This branch is a new version of [Fog Tide](https://github.com/michalbursztyn/fog-tide/tree/main), rebuilt from scratch in 3D. The 2D game stays on `main`. The game is in Polish and is made for a desktop browser with a mouse.

## The game

- **One rule for winning:** the last player with a settlement wins. Matches between bots last about 45 minutes.
- **Five lands.** A river valley, a fork of two rivers, a mountain pass, a lake with an island and a great marsh. Something else divides the players in each, so each is defended and attacked differently. You pick the land in the menu.
- **Towns that follow the land.** The map has eight biomes on five terrain levels. A town can spread over several terraces joined by stairs. Fields yield more below the main building, towers hit harder above it.
- **Tidy towns without fiddling.** Buildings line up with their neighbours on their own, and one drag of the mouse places a whole row. Fields that share an edge grow into one big field with a common fence and yield more. Glowing ground shows where a building fits and where it works best, and when you found a settlement the whole map lights up.
- **Walls shaped by the town.** A palisade is not a circle: it wraps around the houses, workshops and towers, follows the terraces, leaves the fields outside and moves outwards when the town grows. It is made of separate sections with gates on the roads. A siege is about the one section you point at: when it falls, the breach is the way in, for as long as nobody repairs it.
- **Raids and fire.** A small squad with torches can set fields and houses outside the wall alight, grab what it finds and run before the garrison opens the gate. Troops that break into a town burn whatever they pass, so even a failed assault leaves scars. Fire spreads to buildings that stand close together. People drop their work and come running with buckets, and burnt buildings are rebuilt for free, but it takes time. A well keeps fire from spreading, a granary halves what robbers take, and an inn brings news of places nobody has seen yet.
- **Seasons.** Winter freezes the river, so an army can cross it anywhere, but fields yield nothing and towns live on their stores. In spring the water floods half of the fords, in summer everything dries out and burns easily, and autumn brings a double harvest and a fog that hides troops marching through the valleys. Every change is announced in advance and shows on the whole map.
- **Four directions:** Food, Crafts, War and Trade. Each one changes the main building and what the town can do. There is no limit on settlements, but every next one costs more and slows down growth everywhere.
- **Eight branches.** At the last level each direction splits in two, and each branch brings something nobody else has: fishing harbours, war aurochs, digging up old weapons, catapults that shoot over walls, tamed beasts, a second wall, exchange and a hired company, or passages through the fog. Most of them work best in particular lands. Each one can also raise a building of its own: a pen where aurochs grow by themselves, a shaft with treasures in it, a tar works that sets catapult shots on fire, cages for beasts from every land, a trebuchet that breaks distant walls, a counting house with a company of veterans, or a gate in the fog that lets an army out at the rival's doorstep.
- **Every building can be upgraded in one of two ways.** A cottage becomes a longhouse, or a guard house whose people shoot from the windows. A woodcutter turns into a sawmill that fells the wood down to the last tree, or a forester's lodge that plants a new one and hides your troops in it. A tower gets a ballista for siege engines and bosses, or a lantern that spots even those in hiding. The choice is permanent, and you can see it on the building from afar.
- **Places worth leaving home for:** ruins to rebuild, seven treasures that change the economy, herds to tame, and one great place in each wild biome.
- **Squads with a history.** The squad that has survived the most battles earns its own sign and pennant. From then on its veterans train newcomers, so pulling it back and refilling it pays off more than losing it.
- **Stores you can see.** The woodpile and the haystack by the main building grow with your stores, and so do your rival's. A scout can tell whether a raid is worth it.
- **Trophies on the main building.** Every settlement has three empty places: for a treasure, for the head of a beast and for a deed. Each one unlocks something for good, and each direction gets something else: a brewery and a harvest feast, archers on the walls, a field kitchen and a war banner, a fair or a bridge of your own. A squad has to carry the treasure or the head home across the map, and the rival can take it on the way.
- **Your army is in your hands.** Drag a rectangle over your soldiers and right-click where they should go. They march in squads, split in half with one key, remember groups, and line up along a line you draw: shields in front, archers behind, riders on the wings. A charge into the flank, spears standing still and a hill above the enemy decide battles in the open field as much as numbers do.
- **Fog of war.** You see only what your towns and soldiers see. The rest of the map lies under clouds until someone walks there, and enemy soldiers show up only where somebody of yours is looking. The computer rival has the same rules: it scouts, searches for your towns and can be surprised.
- **Fighting with a purpose.** Beasts guard their lairs and leave loot. Archers need a tower, armoured soldiers need iron, riders need horses, and hunters need a beaten lair.
- **Two peoples to win over or to conquer.** The Gwarkowie are miners in a stone village; the Mglarze live on stilts in the swamp fog. Gifts and favours earn their trust, trust brings trade and then an alliance: they defend your towns, join your attacks, teach you a unit nobody else can train, dig under walls or blind enemy towers with fog. Beat them instead and you choose between a steady tribute and one big plunder that leaves only ruins.
- **The fog brings bosses.** Whoever claims a great place first wakes one. It gathers strength and then marches on a town. Beating it leaves a trophy that lasts for the whole match.
- **No mopping up.** A side with no chance left asks for peace. At the end a chronicle shows the strength of both sides through the whole match.
- **Alone or against a friend.** Three computer rivals of different strength, or a match over the internet: one player sends an invitation code, the other sends a code back, and the two browsers connect directly.
- **Nothing gets lost.** A match saves itself, also when the connection drops, and both players can pick it up later. A finished match can be watched again from any angle.
- **A tutorial inside a real match.** Twelve short steps with an arrow showing where to click, and then the match simply goes on.
- **No hidden odds.** Before every fight the game shows an estimate, worked out from the same numbers that will run the battle. How you position your squads can still turn it around.

![Nine buildings, each beside its two upgrades](docs/screenshots/upgrades.jpg)

![A trading town that has earned its trophies: a fair inside the wall and its own bridge above a waterfall](docs/screenshots/trophies.jpg)

![A night raid: torches among burning fields below the town](docs/screenshots/raid.jpg)

| | |
| --- | --- |
| ![A boss gathering strength in the fog at night](docs/screenshots/boss.jpg) | ![A walled town on a terrace](docs/screenshots/town.jpg) |

![Watching a finished match: a walled town and the replay bar](docs/screenshots/replay.jpg)

| A village of the Mglarze at night | The village of the Gwarkowie |
| --- | --- |
| ![Reed houses on stilts, lit by green lanterns](docs/screenshots/mglarze.jpg) | ![Stone halls and a mine shaft behind a stone wall](docs/screenshots/gwarkowie.jpg) |

## How it's built

- **The simulation knows nothing about graphics.** `src/gra/stan.ts` and its neighbours run in fixed 0.25 s steps, with no randomness and no DOM. The same orders always give the same match.
- **One way in.** The player, the computer rival and the balance scripts all send the same typed orders. `czemuNie(order)` returns the reason an order is refused, and the interface shows exactly that sentence.
- **Every number in one file.** Panels, hints and bots read `src/gra/zasady.ts`, so a description on the screen cannot drift away from what the game calculates.
- **Balance is measured.** `scripts/` plays whole matches between bots without graphics, on both sides of each map, and reports who wins, how long it takes and what happened on the way.
- **A match is a map number and a list of orders.** Because the rules never roll dice, replaying the list gives the same match down to the last bit. Saves, replays and online play all rest on that: a whole match takes 60 to 340 kB, and forty-five minutes of play are replayed in under twenty seconds, with a percentage on screen.
- **Online play without a game server.** Both browsers run the same match in lockstep over WebRTC and exchange only orders, four small packets a second. They compare a checksum of the whole state every ten seconds and can rebuild it from the orders. Trigonometry and roots of sums are written in `src/mapa/liczby.ts`, because the built-in functions may differ in the last digit between browsers.
- **Everything is made in code.** The world comes from a seed; terrain, buildings, soldiers and beasts are built from simple shapes, and every sound is synthesised. The scene is drawn at a low resolution, which gives real 3D light and shadow a pixel-art look.
- **It ships as one HTML file** that also works offline against the computer.

| Folder | What is inside |
| --- | --- |
| `src/mapa/` | the world: generator, scattering of trees and rocks, materials, camera and light |
| `src/gra/stan.ts`, `lokacje.ts`, `wojna.ts`, `walka.ts` | the rules: settlements, places outside them, sieges and bosses, the forecast of a fight |
| `src/gra/palisada.ts` | the line of a town wall: its shape, gates, sections and breaches |
| `src/gra/pole.ts`, `szyk.ts`, `mgla.ts` | squads in the field, formations, and what each player can see |
| `src/gra/ludy.ts` | the peoples: trust, requests, alliances, tribute and plunder |
| `src/gra/bot.ts`, `dowodca.ts`, `dyplomata.ts` | the computer rival: economy, war and diplomacy |
| `src/gra/partia.ts`, `wspolna.ts`, `lacze.ts` | a match as a list of orders, the shared clock and the direct connection |
| `src/gra/dzwiek.ts`, `syntezator.ts` | sound and music |
| `src/gra/widok*.ts`, `modele*.ts`, `mury.ts` | what you see: models, crowds, walls, battles |
| `src/gra/main.ts`, `panel*.ts`, `menu.ts`, `samouczek.ts` | input, panels, alerts, hints, menu and tutorial |
| `scripts/` | matches without graphics: balance, map fairness, how sieges go, value of each treasure |

## Run it

Requires Node.js 24 or newer.

```bash
npm ci
npm run dev        # http://localhost:5199
npm run build      # one file: dist/index.html
npm run balance -- 13,22 75 rozwoj:zwr/rozwoj:szr   # maps, minutes, plans
npm run balance:all  # 64 matches in parallel and one summary
npm run sync         # two simulated computers with lag and dropped connections must end in the same match
```

Plans are written as a style and the directions of the next settlements: `z` Food, `r` Crafts, `w` War, `s` Trade.

## Playing with a friend

Both players need the same version of the file. One chooses "Zaproś" (Invite) and sends the code by any messenger; the other chooses "Mam zaproszenie" (I have an invitation), pastes it and sends back the reply code. The codes contain the network address of the computer, so send them only to people you know. The game asks public STUN servers what that address is; the match itself goes straight between the two computers. Some company and mobile networks block direct connections, and then the match will not start.

## What's next

Matches between people, an English version and a link that opens the game right away.

## About

Made by **Michał Bursztyn**, Computer Engineering student at Wrocław University of Science and Technology.
