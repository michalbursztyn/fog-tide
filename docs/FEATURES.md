# Stan funkcji — dowody w aktualnym kodzie

Poniżej są wdrożenia, a nie lista rzeczy do zrobienia. Obecność plików kontroluje
manifest, a zachowanie sprawdzają testy. Samo istnienie commita nie dowodzi, że
jego funkcja nadal działa; po zmianach obowiązują świeże testy.

| Funkcja | Moduły | Sprawdzenie |
| --- | --- | --- |
| Etap D: automatyczna oś opóźnień w „Kopiuj”, klatki bez F8, pierwsze/całe plany grupy, własne przyczyny odmów i świeże pomiary hosta | [klient](../src/net/diagnostics.ts), [histogramy](../src/net/diagnostic-stats.ts), [host](../server/diagnostics.ts) | [latency-diagnostics](../tests/latency-diagnostics.test.ts), [client-diagnostics](../tests/client-diagnostics.test.ts), network, verify:dedicated-host; raport D |
| Etap B wydajności marszu: wspólne korytarze, krótkie porcje planowania, zastępowanie zamiaru bez zatrzymania starego marszu, wysłanie przed prognozą, wznowienie oczekującego celu | [navigation](../src/sim/navigation.ts), [army-orders](../src/sim/army-orders.ts), [host](../server/army-planner.ts), [trajectory](../src/net/trajectory.ts) | [army-orders](../tests/army-orders.test.ts), [client-motion](../tests/client-motion.test.ts), measure:army-orders; raport B |
| Etap A wydajności mapy: łączone odmalowania małych obszarów, pamięć dróg i rekwizytów, odkrywanie po ukończeniu obrazu | [WorldLayers](../src/render/WorldLayers.ts), [redrawQueue](../src/render/redrawQueue.ts), [townChanges](../src/render/townChanges.ts), [townInfluence](../src/render/townInfluence.ts) | [world-redraw](../tests/world-redraw.test.ts), [terrain-chunks](../tests/terrain-chunks.test.ts), verify:layers z dokładną bazą; [zasady wydajności](PERFORMANCE.md) |
| Ludzie dla graczy i dawne rasy w zapisach | [mapgen](../src/sim/mapgen.ts), [factions](../src/content/factions.ts) | [faction-options](../tests/faction-options.test.ts), [races](../tests/races.test.ts) |
| Rozwój osad i zaplecze Koszar | [military](../src/sim/military.ts), [settlement](../src/ui/settlement.ts) | [military](../tests/military.test.ts) |
| Zakłady osad Ludzi (nowe światy): miejsca 4/6/8 i rozbudowa Pól, Wyrębów, Skraplaczy w miejscu | [works](../src/sim/works.ts), [liczby](../src/content/works.ts), [panele](../src/ui/works.ts), [oprawa](../src/render/races/humans/works.ts) | [works](../tests/works.test.ts), npm run verify:works, verify:showcase |
| Hodowla wierzchowców (nowe światy): odłów z pastwiska → stado w drodze → wybieg Stajni → ujeżdżanie → Jeździec na Bladorogu; Stadnina z rozrodem i Dworem Stadniny, Orkowie | [herds](../src/sim/herds.ts), [reguły](../src/sim/herds-rules.ts), [liczby](../src/content/herds.ts), [panele](../src/ui/herds.ts), [oprawa](../src/render/races/humans/herds.ts) | [mounts](../tests/mounts.test.ts), npm run verify:mounts, verify:showcase |
| Kopalnie i żelazo (nowe światy): złoże rudy → Kopalnia → górnicy → żelazo we wspólnym zapasie; trzy poziomy, Gwarectwo z Głębokim Szybem; katapulta zamiast Rogu Echa, Wieża Miotająca, pociski lecące łukiem | [mines](../src/sim/mines.ts), [reguły](../src/sim/mines-rules.ts), [złoża](../src/sim/mines-placement.ts), [oblężenie](../src/sim/siege.ts), [liczby](../src/content/mines.ts), [machiny](../src/content/siege.ts), [panele](../src/ui/mines.ts), [oprawa](../src/render/races/humans/mines.ts) | [mines](../tests/mines.test.ts), [siege-iron](../tests/siege-iron.test.ts), npm run verify:mines, npm run balance:siege |
| Pobór i ochrona zaplecza | [recruit](../src/sim/recruit.ts), [panel](../src/ui/command/levy.ts) | [recruit](../tests/recruit.test.ts) |
| Nowsze mury, bramy i wieże | [fortificationArt](../src/render/fortificationArt.ts), [towerArt](../src/render/towerArt.ts), [regions](../src/sim/regions.ts) | [fortifications](../tests/fortifications.test.ts), [walls-edge](../tests/walls-edge.test.ts) |
| Władza, ziemie według poziomu, umocnienia za granicą i Opuszczone Strażnice (nowe światy) | [realm](../src/sim/realm.ts), [strongholds](../src/sim/strongholds.ts), [build](../src/sim/build.ts), [strongholdArt](../src/render/strongholdArt.ts) | [realm](../tests/realm.test.ts), [siege](../tests/siege.test.ts), [balance](../tests/balance.test.ts) |
| Miejsca mocy i Śpiący Legion | [resonance](../src/sim/resonance.ts), [creatures](../src/sim/creatures.ts), [sites](../src/content/sites.ts) | [creatures](../tests/creatures.test.ts), [sites](../tests/sites.test.ts) |
| Kontury i spójne materiały 21 starszych lokacji, cztery większe sylwetki; nowe mapy 107×107 z rzadszymi, opcjonalnymi typami starszych miejsc | [siteArt](../src/render/siteArt.ts), [textures](../src/render/textures.ts), [mapgen](../src/sim/mapgen.ts) | [site-generation](../tests/site-generation.test.ts), npm run verify:sites |
| Bohaterowie, rytuały (gracze tylko w dawnych światach, UI-04), Dźwigacz i karawana | [heroes](../src/sim/heroes.ts), [rituals](../src/sim/rituals.ts), [creatures](../src/sim/creatures.ts) | [heroes](../tests/heroes.test.ts), [rituals](../tests/rituals.test.ts), [creatures](../tests/creatures.test.ts) |
| Rozszerzony świat i Lewiatan | [events](../src/sim/events.ts), [leviathan](../src/sim/leviathan.ts) | [world-next](../tests/world-next.test.ts) |
| Życie między osadami: stada, sfory, gniazda, sidła, Tur i udziały w Lewiatanie (nowe światy) | [wildlife](../src/sim/wildlife/index.ts), [liczby](../src/content/wildlife.ts), [wildlifeArt](../src/render/wildlifeArt.ts), [lairArt](../src/render/lairArt.ts), [wildlife-info](../src/ui/wildlife-info.ts) | [wildlife](../tests/wildlife.test.ts), npm run verify:wildlife |
| Nora pod wykrotem, skalna nisza trolla, gaj z drzew Starego Boru i żyła bursztynu ze żwirowiskiem; 11 wariantów stanów siedlisk | [lairHabitats](../src/render/lairHabitats.ts), [elderwoodArt](../src/render/elderwoodArt.ts) | npm run verify:habitats |
| Nowa sylwetka Trolla Głazownika i Drzewca z twarzą, brodą i ramionami; po siedem póz i barwy właściciela | [elderCreatures](../src/render/elderCreatures.ts), [wildlifeArt](../src/render/wildlifeArt.ts) | npm run verify:elder-creatures |
| Kontakty, najazdy i fizyczne dostawy | [factions](../src/sim/factions/contacts.ts), [regionalAI](../src/sim/factions/regionalAI.ts) | [world-factions](../tests/world-factions.test.ts) |
| Strategiczne zaopatrzenie (nowe światy): Gniazdo lub Krasnoludy → wóz → bursztynowy rdzeń Rogu Echa (w światach z żelazem katapulty) | [supply](../src/sim/supply.ts), [liczby](../src/content/supply.ts), [panel](../src/ui/supply.ts), [oprawa](../src/render/supplyArt.ts) | [supply](../tests/supply.test.ts), npm run verify:supply |
| Ogar-tropiciel, najemny Troll Głazownik i Drzewiec: dwa siedliska, służba, korzenie i powroty | [allies](../src/sim/wildlife/allies.ts), [tracker](../src/sim/wildlife/tracker.ts), [oprawa](../src/render/wildlifeArt.ts) | [wildlife-allies](../tests/wildlife-allies.test.ts), [network](../tests/network.test.ts), verify:wildlife, verify:showcase |
| Wspólny budżet konwersji oraz słabsza praca Ognisk i Pracowni w placówkach / niepokoju | [economy](../src/sim/economy.ts) | [supply](../tests/supply.test.ts), npm run measure:economy (pułap produkcji, nie balans meczu) |
| Nowe światy bez neutralnej karawany i starego handlu; dokładny zegar okresów, zgodność dawnych zapisów | [creatures](../src/sim/creatures.ts), [events](../src/sim/events.ts), [sim](../src/sim/sim.ts) | [caravan-retirement](../tests/caravan-retirement.test.ts), [simulation-clock](../tests/simulation-clock.test.ts) |
| Powtarzalny pomiar płatnego rozwoju osad, Poboru i narzuconych strat | [narzędzie](../scripts/measure-economy-development.ts) | npm run measure:economy:development; kontrola bilansu, 30/60/120 min; nie zastępuje partii ludzi |
| Cztery biomy siedzib | [biomes](../src/content/biomes.ts), [homelands](../src/sim/factions/homelands.ts), [myceliumArt](../src/render/myceliumArt.ts) | [biomes](../tests/biomes.test.ts), [terrain-chunks](../tests/terrain-chunks.test.ts) |
| Dopracowane turnie: osiem sylwetek, większe grzbiety w gęstych pasmach, szczeliny i rumowiska w paletach krajobrazów | [uplandArt](../src/render/uplandArt.ts), [terrainArt](../src/render/terrainArt.ts) | [terrain-chunks](../tests/terrain-chunks.test.ts), npm run verify:mountains |
| Pięć społeczności i osobiste umowy | [zachowania](../src/sim/factions/stories.ts), [kontrakty](../src/sim/factions/storyContacts.ts), [oprawa Szklanych](../src/render/glass/index.ts) | [faction-stories](../tests/faction-stories.test.ts), verify:world-factions |
| Stała pracownia i swobodny edytor | [showcase](../src/sim/showcase.ts), [showcase-edit](../src/sim/showcase-edit.ts) | [showcase](../tests/showcase.test.ts), npm run verify:showcase |
| Autorytatywny multiplayer i własny płynny ruch | [server](../server/index.ts), [view](../server/view.ts), [owned-motion](../src/net/owned-motion.ts) | [network](../tests/network.test.ts), [owned-motion](../tests/owned-motion.test.ts) |
| Etap C: mniejsze dane ruchu, osobne kolejki i dekoder poza UI, edycje obiektów oraz bariera migawek | [codec](../src/net/frame-codec.ts), [worker](../src/net/worker-decoder.ts), [inbox](../src/net/motion-inbox.ts), [transport](../server/transport.ts) | [streams](../tests/streams.test.ts), [entity-edits](../tests/entity-edits.test.ts), [adaptive-motion](../tests/adaptive-motion.test.ts), measure:perf:wire; raport C |
| Ustawienia, zakończenie i kronika meczu | [setup](../src/sim/setup.ts), [chronicle](../src/sim/chronicle.ts) | [match-setup](../tests/match-setup.test.ts), [match-summary](../tests/match-summary.test.ts) |
| Powiązane umocnienia Strażnic i zmiana ich właściciela | [strongholds](../src/sim/strongholds.ts), [build](../src/sim/build.ts) | [realm](../tests/realm.test.ts), verify:dedicated-host |
| Stabilne panele, wspólne okna gry/sesji i oglądanie końca partii | [modal](../src/ui/modal.ts), [patch-panel](../src/ui/patch-panel.ts), [ui](../src/ui/ui.ts) | verify:ui, verify:dedicated-host |
| Wspólna oprawa interfejsu: krój pikselowy, ikony, materiały, skala UI; Dowództwo, atlas Odkryć, Kontakty, decyzje; MP bez sterowania czasem | [kit](../src/ui/kit/kit.ts), [style](../src/ui/styles/tokens.css), [opis](UI.md) | [ui-kit](../tests/ui-kit.test.ts), verify:ui, verify:ui-layout, verify:dedicated-host |
| Wspólna zbiórka ręcznej rekrutacji i Poboru, jawne składniki dowodzenia | [build](../src/sim/build.ts), [specs](../src/sim/specs.ts) | [recruit](../tests/recruit.test.ts), [command-budget](../tests/command-budget.test.ts) |
| Klatki animacji przygotowane przy ładowaniu świata | [WorldScene](../src/render/WorldScene.ts), [textures](../src/render/textures.ts) | verify:pixel-textures z zachowaną bazą, measure:battle:render |

## Kontrola historii przy porządkach 17.10.2026

Wszystkie zastane lokalne i zdalne gałęzie oraz cztery paczki bundle mają końce
w historii pełnej bazy dda2b81. Kopia Poboru i snapshot-after z dawnego audytu
są zgodne ze źródłami zintegrowanego 9677146 po normalizacji końców linii.
Sprawdzono również reflogi i sześć nieosiągalnych wcześniej commitów.

Dwa z nich są identycznymi zmianami późniejszych wdrożeń świata i Koszar,
a szkic lasu różni się od scalonej wersji wyłącznie dwiema liniami narzędzia testowego.
Trzy dawne commity pomocy interfejsu nie były scalone wprost; ich rolę pełni
nowszy system opisów budowli, ludności i zakotwiczonych dymków. Nie przywracano
starego interfejsu. Wszystkie sześć zachowano pod refs/archive/2026-10-17.

Śpiący Legion jest obecny w katalogu lokacji, generatorze mapy, grafice,
symulacji budzenia i pracowni. Jego działanie sprawdza tests/creatures.test.ts.
Dokładny zapis audytu: raport porządków.
