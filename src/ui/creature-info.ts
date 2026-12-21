import { caravanGoods, MASK_CURSE, passiveTarget, shellbackHarvest, SHELLBACK_BOUNTY, SHELLBACK_FULL_ESCORT, SHELLBACK_MIN_ESCORT, SHELLBACK_REACH, SHELLBACK_YIELD } from '../sim/creatures';
import { LEVIATHAN_FLEE, LEVIATHAN_REWARD, LEVIATHAN_ROAR, leviathanShare } from '../sim/leviathan';
import { UNITS } from '../content/units';
import { wildlifeOn } from '../sim/wildlife/state';
import { coreMachineName } from '../sim/supply-rules';
import type { GameState, Unit } from '../sim/types';
import { exploredFor } from '../sim/player';
import { wildlifeInfo, type CreatureKind } from './wildlife-info';

/** Siedlisko znane graczowi; jednostka nie ujawnia lokacji schowanej pod mgłą. */
export function creatureHome(s: GameState, u: Unit): { id: number; label: string } | null {
  const labels: Record<string, string> = { palehorn: 'Pastwisko · odłów do Stajni', boulder_troll: 'Głazowisko · najem Trolla', treant: 'Śpiący Gaj · przebudzenie' };
  const types: Record<string, string> = { palehorn: 'pasture', boulder_troll: 'troll_crag', treant: 'treant_grove' };
  if (!labels[u.type] || !u.wild) return null;
  const site = s.sites.find((site) => site.id === u.wild!.home && site.type === types[u.type]);
  return site && exploredFor(s, 0)[site.y * s.map.w + site.x] ? { id: site.id, label: labels[u.type] } : null;
}

/** Wyłącznie informacje z widoku gracza; bez szukania jednostek pod mgłą. */
export function creatureInfo(s: GameState, u: Unit): { kind?: CreatureKind; role: string; state: string; label: string; action: string; instruction: string; detail: string; warning: string; tone: string } | null {
  const wild = wildlifeInfo(s, u);
  if (wild) return wild;
  if (u.type === 'supply_cart') {
    const delivery=s.deliveries?.find(d=>d.unitId===u.id&&d.customer===0);
    const dest=delivery&&s.settlements.find(st=>st.id===delivery.settlementId);
    return {kind:'logistics',role:'Transport strategiczny',state:dest?`${delivery!.amount} bursztynu do osady ${dest.name}`:'Wóz z bursztynem',
      label:'Bursztyn · transport',action:'Eskortuj transport',instruction:'Zaznacz wojsko i kliknij wóz prawym przyciskiem. Oddział będzie podążać za nim i bronić go.',
      detail:`Bursztyn trafia do magazynu dopiero po dotarciu do osady. Służy do rdzeni ${coreMachineName(s).gen} przy Warsztacie Machin.`,warning:'Zniszczony wóz traci cały ładunek.',tone:'calm'};
  }
  if (u.type === 'herd_drive') {
    const delivery = s.deliveries?.find(d => d.unitId === u.id && d.customer === 0);
    const dest = delivery && s.settlements.find(st => st.id === delivery.settlementId);
    const n = u.herd ?? delivery?.amount ?? 0;
    return { kind: 'logistics', role: 'Przeprowadzane stado', state: dest ? `${n} bladorogi do osady ${dest.name}` : `Poganiacz z bladorogami (${n})`, label: 'Stado · prawy klik: eskorta', action: 'Eskortuj stado',
      instruction: 'Zaznacz wojsko i kliknij stado prawym przyciskiem. Oddział podąża za nim i go broni.', detail: 'Zwierzęta trafiają na wybieg Stajni dopiero po dotarciu.', warning: 'Rozbite stado ucieka na najbliższe pastwisko; nikt go nie przejmuje.', tone: 'calm' };
  }
  if (u.type === 'dwarf_caravan') {
    const delivery = s.deliveries?.find(d => d.unitId === u.id);
    const dest = delivery && s.settlements.find(st => st.id === delivery.settlementId);
    return { kind: 'logistics', role: 'Transport Kamiennego Progu', state: dest ? `Dostawa do osady ${dest.name}` : 'Opancerzony wóz klanu', label: 'Wóz klanu · prawy klik: eskorta', action: 'Eskortuj transport', instruction: 'Prawy klik oddziałem: eskorta i obrona wozu. Po dojechaniu 80 materiałów trafia do zamawiającego.', detail: 'Ładunek pochodzi z zapasów Krasnoludów. Zniszczony transport przepada.', warning: '', tone: 'calm' };
  }
  if (u.type === 'shellback') {
    const status = shellbackHarvest(s, u);
    const count = status.counts.get(0) ?? 0;
    const contested = s.network ? s.flags.shellbackContested === 1 : status.contested;
    const owner = s.network ? s.flags.shellbackClaimant ?? -1 : status.owner;
    const factor = owner === 0 ? Math.min(1, count / SHELLBACK_FULL_ESCORT) : 0;
    const left = Math.max(0, Math.ceil((s.flags.shellbackRestUntil ?? 0) - s.time));
    const state = !left ? 'Wędruje · plon dopiero na postoju' : contested ? `Spór o plon · postój ${left} s` : owner === 0 ? `Zbierasz plon · postój ${left} s` : `Postój ${left} s · podejdź z eskortą`;
    const yieldText = (k: number) => `${(SHELLBACK_YIELD.food * k * 60).toFixed(0)} żyw. · ${(SHELLBACK_YIELD.mat * k * 60).toFixed(0)} mat. · ${(SHELLBACK_YIELD.ess * k * 60).toFixed(0)} es. / min`;
    return { kind: 'great', role: 'Łagodny wędrowiec', state, label: !left ? 'Dźwigacz · wędruje' : contested ? 'Dźwigacz · spór o plon' : owner === 0 ? `Dźwigacz · plon ${Math.round(factor * 100)}%` : 'Dźwigacz · plon czeka',
      action: 'Eskortuj i zbieraj',
      instruction: `Wybierz co najmniej ${SHELLBACK_MIN_ESCORT} wojowników i kliknij Dźwigacza prawym przyciskiem albo użyj „Eskortuj i zbieraj”. Oddział podąża za nim. Plon zbiera automatycznie tylko na postoju, w promieniu ${SHELLBACK_REACH.toString().replace('.', ',')} pola; ${SHELLBACK_FULL_ESCORT} wojowników daje pełny plon. Zysk trafia od razu do twoich zasobów, bez dodatkowego odbioru.`,
      detail: `Twoi wojownicy w kręgu: ${count} / ${SHELLBACK_FULL_ESCORT}.${count < SHELLBACK_MIN_ESCORT ? ` Brakuje ${SHELLBACK_MIN_ESCORT - count} do rozpoczęcia zbioru.` : ''} ${contested ? 'Zbiór blokuje obecność co najmniej dwóch wojowników innej cywilizacji.' : `Teraz: ${yieldText(factor)}. Pełny plon: ${yieldText(1)}.`}`,
      warning: `Zabicie: +${SHELLBACK_BOUNTY.mat} mat. i +${SHELLBACK_BOUNTY.ess} es., ale 60 s zalania w promieniu 6 pól i do sześciu Mgławców.`,
      tone: contested ? 'danger' : owner === 0 ? 'good' : 'calm' };
  }
  if (u.type === 'caravan') {
    const goal = s.settlements.find(st => st.id === s.flags.caravanGoal);
    const goods = caravanGoods(s);
    return { kind: 'logistics', role: 'Neutralni kupcy', state: goal ? `Dostawa: ${goal.name}${goal.faction === 0 ? ' · twoja stolica' : ''}` : 'W drodze do nieodkrytej stolicy',
      label: 'Karawana · prawy klik: eskorta', action: 'Eskortuj karawanę',
      instruction: 'Prawy klik oddziałem: podążaj za karawaną i broń jej przed pobliskimi napastnikami. Dostawa trafia automatycznie do wyznaczonej stolicy; nie trzeba klikać handlu.',
      detail: `Dostawa: ${goods.food} żyw. · ${goods.mat} mat. · ${goods.ess} es. Towary otrzymuje wyłącznie stolica, do której idzie karawana.`,
      warning: `Napad: 80% towarów dla zabójcy i Klątwa Masek na ${MASK_CURSE / 60} min (−15% ataku całej armii).`, tone: 'calm' };
  }
  if (u.type === 'leviathan' && wildlifeOn(s)) {
    const hp = u.hp / UNITS.leviathan.hp;
    const share = Math.round(s.network ? s.flags.levShare ?? 0 : leviathanShare(s, 0) * 100);
    const fleeing = hp <= LEVIATHAN_FLEE, roared = hp <= LEVIATHAN_ROAR;
    return { kind: 'boss', role: 'olbrzym z głębi', state: fleeing ? 'Ranny, ucieka ku głębi!' : roared ? 'Rozjuszony: ryk przywołał Mgławce' : 'Idzie na najbliższą osadę',
      label: fleeing ? 'Lewiatan · ucieka w głębiny' : 'Lewiatan · zagrożenie', action: 'Zaatakuj',
      instruction: 'Możesz: związać go odpornymi jednostkami i ostrzeliwać z dystansu. Przy połowie zdrowia ryczy i przywołuje Mgławce; przy ćwierci zawraca do brzegu, z którego wyszedł. Odetnij mu drogę albo dobij go, zanim dotrze.',
      detail: `Skutek: ${LEVIATHAN_REWARD} Esencji dzielone według zadanych ran między tych, którzy zadali co najmniej piątą część; Łuska Lewiatana dla tego, kto zadał najwięcej. Twój udział: ${share}%. Po śmierci zostaje truchło do zbadania.`,
      warning: 'Ryzyko: kruszy umocnienia i ciężko rani wojsko. Jeśli ranny dotrze do brzegu, ucieknie bez łupu dla nikogo.', tone: 'danger' };
  }
  if (u.type === 'leviathan') return { kind: 'boss', role: 'Wrogie stworzenie · oblężenie', state: 'Atakuje osady i umocnienia', label: 'Lewiatan · zagrożenie', action: 'Zaatakuj',
    instruction: 'Prawy klik wojskiem: atak. Zwiąż go odpornymi jednostkami i ostrzeliwuj z dystansu; zadaje zwiększone obrażenia budowlom.',
    detail: `Ostatni cios daje ${LEVIATHAN_REWARD} Esencji i Łuskę Lewiatana. Po śmierci pozostaje truchło do zbadania.`, warning: '', tone: 'danger' };
  if (u.type === 'warden_of_deep') return { kind: 'mist', role: 'Wrogi strażnik miejsca', state: u.bound ? 'Pilnuje okolicy · nie jest dekoracją' : 'Wrogie stworzenie', label: 'Strażnik Głębi · wróg', action: 'Zaatakuj',
    instruction: 'Prawy klik wojskiem: atak. Regeneruje zdrowie w mgle. Przy Śpiącym Legionie pokonaj wszystkich strażników, potem pozostaw wojowników przy kręgu, aby go przejąć. Granica osady też przejmuje krąg, ale wolniej.',
    detail: 'Sam strażnik nie daje dochodu. Kamiennych Wojowników budzi dopiero przejęty krąg Legionu.', warning: '', tone: 'danger' };
  if (u.faction === 3 && !passiveTarget(u)) return { kind: 'mist', role: 'Wrogie stworzenie', state: 'Atakuje twoje wojsko', label: '', action: 'Zaatakuj',
    instruction: 'Zaznacz walczące jednostki i kliknij stworzenie prawym przyciskiem, aby zaatakować.', detail: '', warning: '', tone: 'danger' };
  return null;
}
