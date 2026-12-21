// Przegląd świata: obszar „Hodowla i zaopatrzenie jazdy” (sim/herds). Każdy etap zabudowy Stajni
// i istotne stany łańcucha obok siebie: pastwisko z odłowem w toku, puste i zapełnione Stajnie Osady,
// Stajnie Hodowlane z parą, młodym i porodem, rozbudowa w toku, pełny Dwór Stadniny, stada w drodze
// (z pastwiska, z Dworu i od Orków) oraz jeźdźcy. W trybie oglądania czas stoi; w próbie działania
// wszystko żyje według zwykłych reguł.
import { DRIVE, HERDS, STABLE_TIERS, STUD } from '../content/herds';
import { T } from '../content/terrain';
import { UNITS } from '../content/units';
import { spawnUnit } from './build';
import type { Building, GameState, Settlement, ShowcaseItem, Site, Unit } from './types';
import { newId } from './world';
import { settle } from './wildlife/common';

export interface HerdsShowcaseApi {
  add(item: ShowcaseItem): ShowcaseItem;
  district(id: string, name: string, x: number, y: number, description: string): ShowcaseItem;
  patch(cx: number, cy: number, rx: number, ry: number, terrain: number): void;
  settlement(f: number, x: number, y: number, level: number, name: string, d: string): Settlement;
  building(type: string, st: Settlement, x: number, y: number, d: string, progress?: number): Building;
  unit(type: string, f: number, x: number, y: number, d: string): Unit;
}

export function herdsShowcase(s: GameState, orc: number, raw: HerdsShowcaseApi, origin={x:66,y:318}): void {
  const dx=origin.x-66,dy=origin.y-318;
  const api:HerdsShowcaseApi={...raw,
    district:(id,name,x,y,desc)=>raw.district(id,name,x+dx,y+dy,desc),
    patch:(x,y,rx,ry,t)=>raw.patch(x+dx,y+dy,rx,ry,t),
    settlement:(f,x,y,l,n,d)=>raw.settlement(f,x+dx,y+dy,l,n,d),
    building:(t,st,x,y,d,p)=>raw.building(t,st,x+dx,y+dy,d,p),
    unit:(t,f,x,y,d)=>raw.unit(t,f,x+dx,y+dy,d),
  };
  s.flags.mounts = 1;
  const d = 'herds';
  const area = api.district(d, 'Hodowla i zaopatrzenie jazdy', 96, 316, `Łańcuch wierzchowców Ludzi: dzikie stado na pastwisku → odłów → przeprowadzane stado → wybieg Stajni → ujeżdżanie → Jeździec na Bladorogu. Trzy etapy Stajni: Osada (wybieg na ${HERDS.pen[0]}), Gród Stadniny (Stajnie Hodowlane: rozród, ${HERDS.pen[1]} miejsc) i Warownia Stadniny (Dwór Stadniny: ${HERDS.pen[2]} miejsc i rozsyłanie wierzchowców). Kliknij Stajnie, aby zobaczyć wybieg, rezerwacje i braki.`);
  area.bounds = { x: origin.x, y: origin.y-3, w: 62, h: 53 };
  api.patch(96, 340, 29, 22, T.MEADOW);
  const note = (b: Building | Unit, name: string, description: string) => {
    const item = s.showcase!.items.find((i) => i.entityId === b.id);
    if (item) Object.assign(item, { name, description });
  };
  const pen = (b: Building, ready: number, prep = 0, young = 0, breed?: number) => {
    b.pen = { ready, prep: Array(prep).fill(30), young: Array(young).fill(45), ...(breed !== undefined ? { breed } : {}) };
    b.workers = 3;
  };

  // pastwisko: dzikie stado, dwie sztuki zaganiane do odłowu
  const pasture: Site = { id: newId(s), type: 'pasture', x: 75+dx, y: 326+dy, visited: false, data: { ls: 0, n: 5 }, hp: 0, hold: { f: 0, p: 1, held: true, by: -1, quiet: false } };
  s.sites.push(pasture);
  api.add({ id: `site.${pasture.id}`, name: 'Pastwisko Bladorogów · do odłowu', category: 'site', district: d, x: pasture.x, y: pasture.y, entityId: pasture.id,
    description: `Pastwisko trzymane przez gracza. Panel pastwiska zleca odłów: do ${HERDS.capture.batch} bladorogów za ${HERDS.capture.cost.food} żywności, pastusi zaganiają je ${HERDS.capture.time} s, a para zostaje, żeby stado odrastało. Polowanie, wypas i odłów biorą te same zwierzęta.` });
  for (const [dx, dy, mode] of [[-2, -1, 'graze'], [2, -2, 'graze'], [-1, 2, 'graze'], [1, 1, 'home'], [0, -1, 'home']] as const) {
    const u = settle(s, pasture, 'palehorn', pasture.x + dx + 0.5, pasture.y + dy + 0.5, mode);
    u.wild!.until = 0;
  }

  // Osada: puste nowe Stajnie oraz Stajnie z ujeżdżanym i gotowym wierzchowcem
  const village = api.settlement(0, 84, 340, 1, 'Osada · Stajnie', d);
  api.building('barracks', village, 86, 336, d);
  const stable = api.building('stables', village, 88, 339, d);
  pen(stable, 1, 1);
  note(stable, 'Stajnie · wybieg 2/2', `Poziom 1 w każdej osadzie: wybieg na ${HERDS.pen[0]} bladorogi. Jeden gotowy pod siodło, drugi w ujeżdżaniu (${HERDS.breakIn} s). Każdy jeździec zużywa jednego. Bez rozrodu.`);
  const empty = api.settlement(0, 78, 354, 1, 'Osada · nowe Stajnie', d);
  api.building('barracks', empty, 80, 351, d);
  const bare = api.building('stables', empty, 82, 354, d);
  note(bare, 'Stajnie · pusty wybieg', 'Nowe Stajnie stoją puste: nie ma darmowej pary. Zwierzęta przeprowadza się z pastwiska, kupuje u Orków albo dostaje z Dworu Stadniny. Tu idzie stado z pastwiska i zajmuje oba miejsca już w drodze.');

  // Gród Stadniny: Stajnie Hodowlane z parą, gotowym, młodym i porodem w toku
  const grod = api.settlement(0, 100, 330, 2, 'Gród · Stadnina', d);
  grod.spec = STUD;
  api.building('barracks', grod, 102, 327, d);
  const breeding = api.building('stables', grod, 104, 330, d);
  breeding.tier = 2;
  pen(breeding, 2, 0, 1, 60);
  note(breeding, `${STABLE_TIERS[0].name} · rozród`, `${STABLE_TIERS[0].desc} Para rozpłodowa nie idzie pod siodło; młode dorasta ${HERDS.mature} s, kolejny poród co ${HERDS.breedEvery[1]} s za ${HERDS.breedFood} żywności. Ostatnie miejsce zajmuje wierzchowiec w drodze z Dworu. Wygląd: ${STABLE_TIERS[0].look}`);
  const raising = api.settlement(0, 100, 352, 2, 'Gród · rozbudowa Stajni', d);
  raising.spec = STUD;
  api.building('barracks', raising, 102, 349, d);
  const up = api.building('stables', raising, 104, 352, d);
  pen(up, 0);
  up.upgrade = { tier: 2, left: 14, total: STABLE_TIERS[0].time };
  note(up, `Stajnie → ${STABLE_TIERS[0].name} · rozbudowa w toku`, 'Rozbudowa w miejscu, jak zakłady osad: Stajnie pracują dalej w rusztowaniach, a po ukończeniu wybieg rośnie i rusza rozród.');

  // Warownia Stadniny: pełny Dwór, który rozsyła wierzchowce
  const manor = api.settlement(0, 117, 342, 3, 'Warownia · Stadnina', d);
  manor.spec = STUD;
  api.building('barracks', manor, 119, 338, d);
  const court = api.building('stables', manor, 121, 342, d);
  court.tier = 3;
  pen(court, 6, 0, 2);
  note(court, `${STABLE_TIERS[1].name} · pełny wybieg`, `${STABLE_TIERS[1].desc} Wygląd: ${STABLE_TIERS[1].look}`);
  for (const [x, y] of [[113, 348], [115, 349]] as const) note(api.unit('rider', 0, x, y, d), UNITS.rider.name, `${UNITS.rider.desc} Wierzchowiec pochodzi z wybiegu Stajni osady, w której szkolono jeźdźca.`);

  // stada w drodze: z pastwiska (dzikie, do ujeżdżenia), z Dworu Stadniny i od Orków (ujeżdżone)
  const drive = (owner: number, x: number, y: number, n: number, name: string, text: string) => {
    x+=dx;y+=dy;
    const u = spawnUnit(s, DRIVE, owner, x + 0.5, y + 0.5);
    u.herd = n;
    u.stance = 'defensive';
    u.bound = true;
    api.add({ id: `unit.${u.id}`, name, category: 'unit', district: d, x, y, entityId: u.id, description: `${text} ${UNITS[DRIVE].desc}` });
    return u;
  };
  const wild = drive(0, 80, 345, 2, 'Przeprowadzane stado · z pastwiska', 'Dzikie bladorogi z odłowu idą do nowych Stajni; na wybiegu trzeba je ujeżdżać.');
  const sent = drive(0, 111, 334, 1, 'Przeprowadzane stado · z Dworu Stadniny', 'Dwór Stadniny sam rozsyła nadwyżkę gotowych wierzchowców do Stajni, w których ich brakuje.');
  const bought = drive(orc, 91, 358, 2, 'Stado od Orków', `Ograniczona oferta Popielnego Kła w czasie rozejmu: ${HERDS.orcs.batch} ujeżdżone bladorogi za ${HERDS.orcs.cost.food} żywności i ${HERDS.orcs.cost.mat} materiałów.`);
  s.deliveries ??= [];
  s.deliveries.push(
    { id: newId(s), customer: 0, supplier: 0, cargo: 'mounts', origin: 'wild', stableId: bare.id, settlementId: empty.id, amount: 2, unitId: wild.id, status: 'travelling', startedAt: 0, at: [wild.x, wild.y] },
    { id: newId(s), customer: 0, supplier: 0, cargo: 'mounts', origin: 'stud', fromId: court.id, stableId: breeding.id, settlementId: grod.id, amount: 1, unitId: sent.id, status: 'travelling', startedAt: 0, at: [sent.x, sent.y] },
    { id: newId(s), customer: 0, supplier: orc, cargo: 'mounts', origin: 'orcs', stableId: up.id, settlementId: raising.id, amount: 2, unitId: bought.id, status: 'travelling', startedAt: 0, at: [bought.x, bought.y] },
  );
}
