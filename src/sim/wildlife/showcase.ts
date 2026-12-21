// Przegląd świata: dzielnica „Życie między osadami”. Każde legowisko stoi w swoim środowisku razem
// z mieszkańcami w różnych stanach, obok oswojone stworzenia gracza i przejęta Psiarnia. W trybie
// oglądania czas stoi; w próbie działania stworzenia żyją według zwykłych reguł (flaga wildlife).
import { B } from '../../content/biomes';
import { T } from '../../content/terrain';
import { TREANT as TREANT_RULES, TROLL as TROLL_RULES } from '../../content/wildlife';
import { UNITS } from '../../content/units';
import { spawnUnit } from '../build';
import type { GameState, ShowcaseItem, Site } from '../types';
import { newId, unitName } from '../world';
import { settle } from './lairs';
import { AMBER, AUROCHS, CRAG, CRAWLER, DEN, GROVE, HOUND, LAIR_EMPTY, LAIR_OCCUPIED, LAIR_SERVING, LURKER, PACK_MOTHER, PALEHORN, PASTURE, SNARE, STRIDER, TREANT, TROLL, type WildMode } from './state';
import { SITES } from '../../content/sites';

interface ShowcaseApi {
  add(item: ShowcaseItem): ShowcaseItem;
  district(id: string, name: string, x: number, y: number, description: string): ShowcaseItem;
  patch(cx: number, cy: number, rx: number, ry: number, terrain: number, habitat?: number): void;
}

export function wildlifeShowcase(s: GameState, raw: ShowcaseApi, origins={life:{x:122,y:258},rim:{x:4,y:258}}): void {
  const pos=(x:number,y:number)=>{const o=x<100?origins.rim:origins.life;return {x:x-(x<100?4:122)+o.x,y:y-258+o.y};};
  const rect=(x:number,y:number,w:number,h:number)=>({...pos(x,y),w,h});
  const api:ShowcaseApi={...raw,district:(id,name,x,y,desc)=>{const p=pos(x,y);return raw.district(id,name,p.x,p.y,desc);},patch:(x,y,rx,ry,t,b)=>{const p=pos(x,y);raw.patch(p.x,p.y,rx,ry,t,b);}};
  s.flags.wildlife = 1;
  s.flags.wildSeed ??= 0x5eed;
  let d = 'wildlife';
  const area = api.district(d, 'Życie między osadami', 159, 258, 'Dzikie stworzenia i ich legowiska w czterech środowiskach: pastwisko na łące, nora w borze, gniazdo na wzgórzach i sidła na szkle, a także wędrowny Omszały Tur. W sąsiednim obszarze Rubieży Głazowiska z trollami do wynajęcia i Śpiące Gaje z drzewcami, dzikie i pozyskane. Lewy klik pokazuje, co można spróbować, czym się ryzykuje i jaki będzie skutek. W próbie działania stworzenia żyją według zwykłych reguł.');
  area.bounds = rect(122,258,76,58);
  api.patch(132, 282, 9, 7, T.MEADOW);
  api.patch(153, 280, 8, 6, T.FOREST);
  api.patch(175, 280, 8, 6, T.HILLS);
  api.patch(184, 302, 9, 6, T.GLASS);
  api.patch(142, 304, 10, 6, T.MEADOW);
  const lair = (type: string, x: number, y: number, data: Record<string, number>, name = SITES[type].name, desc = SITES[type].desc): Site => {
    const p=pos(x,y);x=p.x;y=p.y;
    const site: Site = { id: newId(s), type, x, y, visited: false, data: { ls: LAIR_OCCUPIED, ...data }, hp: 0 };
    s.sites.push(site);
    api.add({ id: `site.${site.id}`, name, category: 'site', district: d, x, y, entityId: site.id, description: desc });
    return site;
  };
  const resident = (site: Site, type: string, x: number, y: number, mode: WildMode, label?: string) => {
    const p=pos(x,y);x=p.x;y=p.y;
    const u = settle(s, site, type, x + 0.5, y + 0.5, mode);
    u.wild!.until = 0;
    if (label) api.add({ id: `unit.${u.id}`, name: label, category: 'unit', district: d, x, y, entityId: u.id, description: UNITS[type].desc });
    return u;
  };
  const count = (site: Site) => (site.data.n = s.units.filter((u) => u.wild?.home === site.id).length);

  // łąka: pastwisko i pasące się stado
  const pasture = lair(PASTURE, 132, 282, {});
  resident(pasture, PALEHORN, 129, 280, 'graze', 'Bladoróg · stado przy pastwisku');
  resident(pasture, PALEHORN, 135, 279, 'graze');
  resident(pasture, PALEHORN, 128, 285, 'home');
  resident(pasture, PALEHORN, 136, 285, 'graze');
  count(pasture);
  // bór: nora pod korzeniami i odpoczywająca sfora z Wadera
  const den = lair(DEN, 153, 280, { mother: 1 });
  resident(den, PACK_MOTHER, 151, 282, 'rest', 'Stara Wadera · przewodniczka sfory');
  resident(den, HOUND, 155, 282, 'rest', 'Ogar Zmierzchu · sfora z nory');
  resident(den, HOUND, 150, 279, 'graze');
  resident(den, HOUND, 156, 279, 'rest');
  count(den);
  // wzgórza: gniazdo, część pełzaczy śpi w żwirze, jeden wychodzi, jeden broni kręgu
  const nest = lair(AMBER, 175, 280, {});
  resident(nest, CRAWLER, 172, 282, 'buried', 'Żwirołaz · zakopany (widać go tylko w przeglądzie)');
  resident(nest, CRAWLER, 178, 282, 'buried');
  resident(nest, CRAWLER, 173, 278, 'rise');
  resident(nest, CRAWLER, 177, 278, 'guard', 'Żwirołaz · broni kręgu gniazda');
  count(nest);
  // szkło: sidła z uwięzionym Szczudlarzem i czające się odłamniki
  const snare = lair(SNARE, 184, 302, {});
  resident(snare, LURKER, 181, 304, 'buried', 'Odłamnik · pod szkłem (widać go tylko w przeglądzie)');
  resident(snare, LURKER, 187, 304, 'rise');
  resident(snare, LURKER, 186, 299, 'guard', 'Odłamnik · po wyjściu spod szkła');
  count(snare);
  // wędrowny olbrzym: spokojny i rozjuszony
  const tur = spawnUnit(s, AUROCHS, 3, pos(138.5,304.5).x, pos(138.5,304.5).y);
  tur.bound = true; tur.stance = 'defensive'; tur.wild = { home: -1, mode: 'graze', until: 0 };
  api.add({ id: `unit.${tur.id}`, name: 'Omszały Tur · spokojny', category: 'unit', district: d, ...pos(138,304), entityId: tur.id, description: UNITS[AUROCHS].desc });
  const rage = spawnUnit(s, AUROCHS, 3, pos(147.5,305.5).x, pos(147.5,305.5).y);
  rage.bound = true; rage.stance = 'defensive'; rage.wild = { home: -1, mode: 'rage', until: 60, foe: 0 };
  api.add({ id: `unit.${rage.id}`, name: 'Omszały Tur · rozjuszony', category: 'unit', district: d, ...pos(147,305), entityId: rage.id, description: 'Zraniony Tur szarżuje na cywilizację, która go zraniła, i rozbija jej zabudowania, dopóki nie ochłonie.' });
  // przejęta Psiarnia i oswojone stworzenia gracza: obroża i uprząż w jego barwie
  const kennel = lair(DEN, 164, 302, { ls: LAIR_EMPTY }, 'Psiarnia · przejęta nora', 'Pusta nora objęta wojskiem albo granicą osady. Co jakiś czas daje oswojonego ogara.');
  kennel.hold = { f: 0, p: 1, held: true, by: -1, quiet: false };
  kennel.data.n = 0;
  for (const [type, x, y] of [[HOUND, 161, 305], [HOUND, 167, 305], [STRIDER, 170, 300]] as const) {
    const p=pos(x,y);
    const u = spawnUnit(s, type, 0, p.x + 0.5, p.y + 0.5);
    u.stance = 'defensive'; u.bound = true;
    api.add({ id: `unit.${u.id}`, name: `${unitName(s, 0, type)} · oswojony`, category: 'unit', district: d, ...p, entityId: u.id, description: UNITS[type].desc });
  }

  // Rubieże: wzgórza Kamiennej Kotliny z Głazowiskami i skraj Starego Boru ze Śpiącymi Gajami.
  // Każde siedlisko pokazuje inny stan: dziki, rozjuszony, na służbie gracza i opustoszały.
  const rimArea=api.district('wildlife-rim','Rubieże Kotliny i Boru',36,258,'Głazowiska i Śpiące Gaje w różnych stanach.');rimArea.bounds=rect(4,258,66,56);
  api.patch(36, 271, 31, 8, T.HILLS, B.HIGHLANDS);
  api.patch(36, 298, 31, 9, T.FOREST, B.ELDERWOOD);
  for (const x of [12, 28, 44]) api.patch(x, 298, 2, 2, T.MEADOW, B.ELDERWOOD);
  api.patch(58, 300, 4, 3, T.MEADOW, B.ELDERWOOD);
  const tame = (type: string, x: number, y: number, label: string) => {
    const p=pos(x,y);
    const u = spawnUnit(s, type, 0, p.x + 0.5, p.y + 0.5);
    u.stance = 'defensive'; u.bound = true;
    api.add({ id: `unit.${u.id}`, name: label, category: 'unit', district: d, ...p, entityId: u.id, description: UNITS[type].desc });
    return u;
  };
  d='wildlife-rim';
  const restCrag = lair(CRAG, 12, 270, {});
  resident(restCrag, TROLL, 12, 271, 'rest', 'Troll Głazownik · siedzi przy Głazowisku');
  count(restCrag);
  const angryCrag = lair(CRAG, 28, 270, {}, 'Głazowisko · rozjuszony troll');
  const angry = resident(angryCrag, TROLL, 29, 272, 'guard', 'Troll Głazownik · rozjuszony tłumem');
  angry.wild!.foe = 0; angry.wild!.until = 60;
  angry.guardX = pos(28.5,270.5).x; angry.guardY = pos(28.5,270.5).y;
  count(angryCrag);
  const kept = lair(CRAG, 44, 270, { ls: LAIR_SERVING, n: 0 }, 'Głazowisko · troll na twojej służbie');
  const hired = tame(TROLL, 47, 274, 'Troll Głazownik · najęty (twój)');
  hired.stance = 'aggressive';
  Object.assign(s.factions[0].flags, { trollId: hired.id, trollCrag: kept.id, trollUntil: s.time + TROLL_RULES.service });
  lair(CRAG, 60, 270, { ls: LAIR_EMPTY, n: 0, back: s.time + TROLL_RULES.back }, 'Głazowisko · opustoszałe');
  const sleepGrove = lair(GROVE, 12, 297, {});
  resident(sleepGrove, TREANT, 12, 298, 'rooted', 'Drzewiec · śpi w gaju');
  count(sleepGrove);
  const wrathGrove = lair(GROVE, 28, 297, {}, 'Śpiący Gaj · drzewiec w gniewie');
  const wrath = resident(wrathGrove, TREANT, 28, 298, 'guard', 'Drzewiec · obudzony w gniewie');
  wrath.wild!.foe = 0; wrath.wild!.until = 60;
  count(wrathGrove);
  const woken = lair(GROVE, 44, 297, { ls: LAIR_EMPTY, n: 0, grow: s.time + TREANT_RULES.regrow }, 'Śpiący Gaj · po przebudzeniu');
  const root = tame(TREANT, 44, 301, 'Drzewiec · zakorzeniony (twój)');
  root.wild = { home: woken.id, mode: 'rooted', until: 0 };
  // drzewiec w barwie innego gracza: tak wygląda cudzy drzewiec w marszu, zanim zapuści korzenie
  const other = s.factions.find((f) => f.defId === 'kin' && f.id !== 0)?.id ?? 0;
  const walker = spawnUnit(s, TREANT, other, pos(58.5,300.5).x, pos(58.5,300.5).y);
  walker.stance = 'defensive'; walker.bound = true;
  walker.wild = { home: -1, mode: 'graze', until: 0 };
  api.add({ id: `unit.${walker.id}`, name: 'Drzewiec · w marszu (inny gracz)', category: 'unit', district: d, ...pos(58,300), entityId: walker.id, description: UNITS[TREANT].desc });
}
