// Przegląd świata: obszary „Kopalnie i Gwarectwo” (sim/mines) oraz „Oblężenie z żelazem” (sim/siege).
// Górny pas: pasmo turni ze złożami u stóp i trzy osady gracza: zwykła Osada z pierwszą kopalnią, kopalnią
// w budowie, wolnym złożem i bogatym złożem poza ziemiami; Gród Gwarectwa z Kopalniami Szybowymi (praca,
// brak górników, rozbudowa w Głęboki Szyb w toku) i Warownia Gwarectwa z Głębokimi Szybami (bogate złoże,
// wróg przy kopalni). Obok osada innej barwy z pełnym magazynem żelaza. Dolny pas: umocniony Gród obrońców
// z wieżą zwykłą, miotającą i przebudową w toku, a przed nim katapulty (z rdzeniem i bez), taran, eskorta
// i kamienie w locie. W trybie oglądania czas stoi; w próbie działania wszystko działa według zwykłych reguł.
import { IRON, MINING } from '../content/mines';
import { CATAPULT, THROWER, TOWER_TIERS } from '../content/siege';
import { SPECS } from '../content/specs';
import { T } from '../content/terrain';
import { UNITS } from '../content/units';
import { WORK_TIERS } from '../content/works';
import { spawnUnit } from './build';
import { flightTime } from './siege';
import { ironCap } from './specs';
import type { Building, Deposit, GameState, Settlement, ShowcaseItem, Unit } from './types';
import { dist, newId } from './world';

export interface MinesShowcaseApi {
  add(item: ShowcaseItem): ShowcaseItem;
  district(id: string, name: string, x: number, y: number, description: string): ShowcaseItem;
  patch(cx: number, cy: number, rx: number, ry: number, terrain: number): void;
  settlement(f: number, x: number, y: number, level: number, name: string, d: string): Settlement;
  building(type: string, st: Settlement, x: number, y: number, d: string, progress?: number): Building;
  unit(type: string, f: number, x: number, y: number, d: string): Unit;
}

const perMin = (v: number) => (v * 60).toFixed(0);

/**
 * Obszar 94 × 54 pól; `origin` to lewy górny róg. `other`: druga barwa ludzi (pełny magazyn żelaza),
 * `foe`: ludzie bez pokoju z graczem, obrońcy umocnień w próbie oblężenia.
 */
export function minesShowcase(s: GameState, api: MinesShowcaseApi, origin: { x: number; y: number }, other: number, foe: number): void {
  const ox = origin.x, oy = origin.y;
  s.flags.mines = 1;
  s.deposits ??= [];
  const d = 'mines';
  const area = api.district(d, 'Kopalnie i Gwarectwo', ox + 47, oy, 'Złoża rudy leżą na wzgórzach, zwykle u stóp turni; bogate dają o połowę więcej żelaza. Kopalnię stawia się tylko na złożu w ziemiach osady i zajmuje ona miejsce zakładu. Poziom 2 (Kopalnia Szybowa) ma każda osada, poziom 3 (Głęboki Szyb) tylko Gwarectwo. Żelazo trafia prosto do wspólnego zapasu państwa; magazyn rośnie z poziomem osad, a w Gwarectwie bardziej. Kliknij kopalnię, aby zobaczyć obsadę, wydobycie i powód postoju.');
  area.bounds = { x: ox, y: oy, w: 94, h: 26 };
  // łąka, a nad nią pasmo turni z wzgórzami u stóp: złoża leżą na wzgórzu tuż pod ścianą turni
  api.patch(ox + 47, oy + 27, 46, 26, T.MEADOW);
  api.patch(ox + 47, oy + 3, 45, 1, T.MOUNT);
  api.patch(ox + 47, oy + 5, 45, 0, T.MOUNT);
  api.patch(ox + 47, oy + 6, 45, 0, T.HILLS);
  for (let x = ox + 2; x <= ox + 92; x += 3) api.patch(x, oy + 7, 0, 0, T.HILLS);
  const deposit = (x: number, y: number, rich = false, name?: string, description?: string): Deposit => {
    const dep: Deposit = { id: s.deposits!.length + 1, x, y, ...(rich ? { rich: 1 as const } : {}) };
    s.deposits!.push(dep);
    if (name) api.add({ id: `deposit.${dep.id}`, name, category: 'terrain', district: d, x, y, description: description ?? '' });
    return dep;
  };
  const note = (b: Building | Unit, name: string, description: string) => {
    const item = s.showcase!.items.find((i) => i.entityId === b.id);
    if (item) Object.assign(item, { name, description });
  };
  const tierText = (tier: number) => (tier > 1 ? `${WORK_TIERS.mine[tier - 2].desc} Wygląd: ${WORK_TIERS.mine[tier - 2].look}` : 'Sztolnia w obudowie z belek wykuta u stóp turni. Górnik wywozi urobek taczką na plac przed wejściem.');
  /** kopalnia na złożu: poziom, obsada i postój */
  const mine = (st: Settlement, x: number, y: number, tier: number, opts: { rich?: boolean; workers?: number; stall?: Building['stall']; progress?: number } = {}) => {
    deposit(x, y, !!opts.rich);
    const b = api.building('mine', st, x, y, d, opts.progress ?? 1);
    if (tier > 1) b.tier = tier;
    b.workers = opts.workers ?? [2, 3, 4][tier - 1];
    if (opts.stall) b.stall = opts.stall;
    return b;
  };
  const yard = (st: Settlement) => {
    api.building('huts', st, st.x - 2, st.y + 1, d);
    api.building('huts', st, st.x + 2, st.y + 1, d);
  };

  // Osada: pierwsza kopalnia, kopalnia w budowie, wolne złoże i bogate złoże poza ziemiami
  const village = api.settlement(0, ox + 14, oy + 9, 1, 'Osada · pierwsze kopalnie', d);
  yard(village);
  const first = mine(village, ox + 11, oy + 6, 1);
  note(first, 'Kopalnia · poziom 1', `Zwykła osada przy złożu. 2 górników, ok. ${perMin(IRON.perWorker * 2)} żelaza na minutę. ${tierText(1)}`);
  const building = mine(village, ox + 14, oy + 6, 1, { progress: 0.55, workers: 0 });
  note(building, 'Kopalnia · w budowie', 'Kopalnia w rusztowaniach zajmuje już miejsce zakładu. Wydobycie ruszy po ukończeniu, gdy osada ma wolnych mieszkańców.');
  deposit(ox + 17, oy + 6, false, 'Złoże rudy · wolne', 'Odkryte złoże w ziemiach osady. Wybierz Kopalnię w pasku budowy (Gospodarka) i wskaż złoże: tylko tu da się ją postawić. Na złożu nie stanie inny budynek ani osada.');
  deposit(ox + 24, oy + 6, true, 'Bogate złoże · poza ziemiami', 'Bogate złoże daje o połowę więcej żelaza. Leży poza ziemiami osady: trzeba założyć przy nim osadę albo rozbudować tę, żeby objęła złoże.');

  // Gród Gwarectwa: Kopalnie Szybowe przy pracy i bez górników, rozbudowa w Głęboki Szyb
  const grod = api.settlement(0, ox + 42, oy + 9, 2, `Gród · ${SPECS[MINING].name}`, d);
  grod.spec = MINING;
  yard(grod);
  const shaft = mine(grod, ox + 38, oy + 6, 2);
  note(shaft, `${WORK_TIERS.mine[0].name} · poziom 2`, `Każda osada rozbuduje Kopalnię w Kopalnię Szybową. 3 górników, ok. ${perMin(IRON.perWorker * 3 * 1.35)} żelaza na minutę, w Gwarectwie o 20% więcej. ${tierText(2)}`);
  const idle = mine(grod, ox + 46, oy + 6, 2, { workers: 0, stall: 'staff' });
  note(idle, `${WORK_TIERS.mine[0].name} · brak górników`, 'Postój: osada nie ma wolnych mieszkańców. Postaw Chaty albo ustaw w osadzie priorytet pracy „Żelazo”, żeby kopalnie dostawały górników przed innymi zakładami.');
  const up = mine(grod, ox + 42, oy + 6, 2);
  up.upgrade = { tier: 3, left: WORK_TIERS.mine[1].time / 2, total: WORK_TIERS.mine[1].time };
  note(up, `${WORK_TIERS.mine[0].name} → ${WORK_TIERS.mine[1].name} · rozbudowa w toku`, 'Poziom 3 wymaga osady o specjalizacji Gwarectwo; innych wymagań poziomu osady nie ma. Kopalnia w rusztowaniach kopie dalej.');

  // Warownia Gwarectwa: Głębokie Szyby, bogate złoże i wróg przy kopalni
  const fort = api.settlement(0, ox + 74, oy + 9, 3, `Warownia · ${SPECS[MINING].name}`, d);
  fort.spec = MINING;
  yard(fort);
  api.building('huts', fort, fort.x, fort.y + 2, d);
  const deep = mine(fort, ox + 69, oy + 6, 3, { rich: true });
  note(deep, `${WORK_TIERS.mine[1].name} · bogate złoże`, `Tylko Gwarectwo. 4 górników, bogate złoże daje o połowę więcej, a Warownia Gwarectwa dokłada 32%. ${tierText(3)}`);
  const raided = mine(fort, ox + 79, oy + 6, 3, { stall: 'enemy' });
  note(raided, `${WORK_TIERS.mine[1].name} · wróg przy kopalni`, `Postój: wrogie wojsko bliżej niż ${IRON.threat} pola. Górnicy chowają się w sztolni do czasu przepędzenia napastników.`);
  const beast = spawnUnit(s, 'mistbeast', 3, raided.x + 1.5, raided.y + 2.4);
  beast.bound = true;
  beast.stance = 'defensive';

  // inna barwa: kopalnia stoi, bo magazyn żelaza państwa jest pełny
  const full = api.settlement(other, ox + 88, oy + 9, 1, 'Osada · magazyn żelaza pełny', d);
  const stalled = mine(full, ox + 88, oy + 6, 2, { stall: 'full' });
  s.factions[other].res.iron = ironCap(s, other);
  note(stalled, `${WORK_TIERS.mine[0].name} · magazyn pełny`, `Postój: wspólny zapas żelaza osiągnął pojemność magazynów (${ironCap(s, other)}). Kopalnia ruszy, gdy żelazo trafi do katapult albo wież miotających. Plac zasypany urobkiem.`);
  s.factions[0].res.iron = Math.min(150, ironCap(s, 0));

  // --------------------------------------------------------- oblężenie z żelazem
  const g = 'siege';
  const sy = oy + 27;
  const siege = api.district(g, 'Oblężenie z żelazem', ox + 47, sy, `Katapulta zastępuje Róg Echa: kosztuje ${UNITS[CATAPULT].cost.iron} żelaza, sięga ${UNITS[CATAPULT].range} pól i kruszy umocnienia, ale jest powolna, strzela co ${String(UNITS[CATAPULT].cooldown).replace('.', ',')} s i sama nie broni się przed wojskiem. Wieża Miotająca to przebudowa zwykłej wieży za ${TOWER_TIERS[0].cost.iron} żelaza: ciężki ostrzał obszarowy na ${THROWER.range} pól, ale z bliska nie trafia. Kamienie lecą łukiem i spadają tam, gdzie celowano: maszerujący zdążą zejść z miejsca uderzenia. Taran nadal nie wymaga żelaza.`);
  siege.bounds = { x: ox, y: sy, w: 94, h: 27 };
  // umocniony Gród obrońców: mur z bramą i trzy wieże (zwykła, miotająca, przebudowa w toku)
  const foeTown = api.settlement(foe, ox + 47, sy + 5, 2, 'Gród obrońców', g);
  const wallY = sy + 10;
  const towers: Record<number, Building> = {};
  for (let x = ox + 37; x <= ox + 57; x++) {
    const kind = x === ox + 40 || x === ox + 47 || x === ox + 54 ? 'tower' : x === ox + 44 ? 'gate' : 'wall';
    const b = api.building(kind, foeTown, x, wallY, g);
    if (kind === 'tower') towers[x - ox] = b;
  }
  note(towers[40], 'Wieża · zwykła', 'Strzały co 1,2 s na 4,5 pola (na wzgórzu 5,5). Dobrze trafia pojedynczy, ruchomy cel, ale katapulta i Wieża Miotająca sięgają dalej.');
  const thrower = towers[47];
  thrower.tier = 2;
  note(thrower, `${TOWER_TIERS[0].name}`, `${TOWER_TIERS[0].desc} Wygląd: ${TOWER_TIERS[0].look}`);
  const upgrading = towers[54];
  upgrading.upgrade = { tier: 2, left: TOWER_TIERS[0].time / 2, total: TOWER_TIERS[0].time };
  note(upgrading, `Wieża → ${TOWER_TIERS[0].name} · przebudowa w toku`, `Przebudowa kosztuje ${TOWER_TIERS[0].cost.iron} żelaza i nie zajmuje nowego miejsca: obie wersje liczą się do tego samego limitu wież osady.`);
  // oblegający: katapulty poza zasięgiem wieży miotającej, taran przy murze i eskorta
  const plain = api.unit(CATAPULT, 0, ox + 47, sy + 18, g);
  note(plain, 'Katapulta', `${UNITS[CATAPULT].desc} Stoi ${UNITS[CATAPULT].range} pól od Wieży Miotającej, poza jej zasięgiem (${THROWER.range} pól, na wzgórzu ${THROWER.range + 1}).`);
  const cored = api.unit(CATAPULT, 0, ox + 40, sy + 18, g);
  cored.amberCore = true;
  note(cored, 'Katapulta · bursztynowy rdzeń', 'Opcjonalne doposażenie z bursztynu przy Warsztacie Machin: kamienie uderzają w budowle o 30% mocniej. Bez rdzenia katapulta działa w pełni.');
  const ram = api.unit('ram', 0, ox + 51, wallY + 1, g);
  note(ram, 'Taran · bez żelaza', `${UNITS.ram.desc} Przy murze stoi bliżej niż ${THROWER.minRange} pola od Wieży Miotającej, więc jej kamienie go nie dosięgną.`);
  for (const x of [ox + 43, ox + 45, ox + 50]) api.unit('warden', 0, x, sy + 16, g);
  // kamienie w locie: z katapulty w Wieżę Miotającą i z wieży w eskortę
  const shell = (from: 'unit' | 'tower', src: number, x0: number, y0: number, x: number, y: number, dmg: number, unitDmg: number, radius: number, arc: number, lob: { flight: number; perTile: number }, amber = false, siegeShell = false) => {
    const t = lob.flight + lob.perTile * dist(x0, y0, x, y);
    (s.shells ??= []).push({ id: newId(s), faction: from === 'unit' ? 0 : foe, from, sourceId: src, x0, y0, x, y, t0: -t * 0.45, t1: t * 0.55, dmg, unitDmg, radius, arc, ...(siegeShell ? { siege: 1 as const } : {}), ...(amber ? { amber: 1 as const } : {}) });
  };
  const lob = UNITS[CATAPULT].lob!;
  shell('unit', plain.id, plain.x, plain.y - 0.3, thrower.x + 0.5, thrower.y + 0.5, UNITS[CATAPULT].dmg * (UNITS[CATAPULT].siege ?? 1), UNITS[CATAPULT].dmg * lob.unitMult, lob.radius, lob.arc, lob, false, true);
  shell('tower', thrower.id, thrower.x + 0.5, thrower.y - 1.1, ox + 44.5, sy + 16.5, THROWER.dmg, THROWER.dmg, THROWER.lob.radius, THROWER.lob.arc, THROWER.lob);
  api.add({ id: 'shell.flight', name: 'Kamienie w locie', category: 'appearance', district: g, x: ox + 46, y: sy + 13, description: `Pocisk leci ${flightTime(lob, 8).toFixed(1).replace('.', ',')} s na 8 pól. Cień na ziemi pokazuje miejsce uderzenia: oddział, który z niego zejdzie, nie odniesie ran.` });
}
