// Górny pasek: stan państwa (zapasy, ludność, władza, wojsko, dowodzenie), mgła i czas, nawigacja.
// Pięć pojęć państwa ma osobne ikony i dymki z rozbiciem: nie mieszamy liczby żołnierzy z punktami dowodzenia.
import { game } from '../../game';
import { DISCOVERY_ORDER } from '../../content/discoveries';
import { SITES } from '../../content/sites';
import { TIDE_FLAVORS } from '../../content/tides';
import { UNITS } from '../../content/units';
import { authority, authoritySources, governed, isBeyondAuthority, settlersPending } from '../../sim/realm';
import { commandBreakdown, commandCap, commandUsed, ironCap, storageCap } from '../../sim/specs';
import { buildingYield } from '../../sim/economy';
import { resonates, siteResonance } from '../../sim/resonance';
import { supplyOn } from '../../sim/supply-rules';
import { minesOn } from '../../sim/mines-rules';
import { ironRate, mineRate } from '../../sim/mines';
import { STALLS } from '../../content/mines';
import { workName } from '../../sim/works';
import { penUpkeep } from '../../sim/herds-rules';
import { researchError } from '../../sim/commands';
import { TIDE_LOW, flavor, tideRising } from '../../sim/tide';
import type { GameState } from '../../sim/types';
import { buildingName, derived, fdef, formatTime, hasEffect, housing, unitName } from '../../sim/world';
import { isSoldier } from '../hotkeys';
import { essenceNag, freeWorkers } from '../advisor';
import { sound } from '../../audio/sound';
import { esc, fmt, ico, kbd, num, rate } from '../kit/html';

type ResKey = 'food' | 'mat' | 'ess';
const RES: Record<ResKey, string> = { food: 'Żywność', mat: 'Materiały', ess: 'Esencja' };

export interface TopbarState { forces: boolean; levy: boolean; multiplayer: boolean }

const soldiers = (s: GameState) => s.units.filter((u) => u.faction === 0 && isSoldier(u)).length;

/** HTML całego paska (jedna aktualizacja, patchPanel zachowuje węzły) */
export function topbarHtml(s: GameState, st: TopbarState): string {
  const f = s.factions[0];
  const r = derived(s).rates[0] ?? { food: 0, mat: 0, ess: 0 };
  const mine = s.settlements.filter((x) => x.faction === 0);
  const pop = mine.reduce((a, b) => a + b.pop, 0);
  const cap = mine.reduce((a, b) => a + housing(s, b), 0);
  const cls = (v: number) => (v < -0.05 ? 'neg' : v > 0.05 ? 'pos' : '');
  const res = (k: ResKey) => {
    const full = k !== 'ess' && f.res[k] >= storageCap(s, 0, k) - 1;
    return `<div class="hs res-${k}${full ? ' full' : ''}" data-tipfn="res:${k}" aria-label="${RES[k]}">${ico(k)}${num(fmt(f.res[k]))}<small class="rate ${cls(r[k])}">${rate(r[k])}</small></div>`;
  };
  const used = commandUsed(s, 0), capC = commandCap(s, 0);
  const realm = governed(s, 0)
    ? `<div class="hs${mine.some((st) => isBeyondAuthority(s, st)) ? ' full' : ''}" data-tipfn="realm" aria-label="Osady / limit administracji">${ico('realm')}<small>Osady</small>${num(mine.length)}<small class="${mine.length + settlersPending(s, 0) >= authority(s, 0) ? 'neg' : ''}">/${authority(s, 0)}</small></div>`
    : '';
  // żelazo (sim/mines): wspólny zapas państwa w światach z kopalniami, obok pozostałych zasobów
  const iron = minesOn(s)
    ? `<div class="hs res-iron${(f.res.iron ?? 0) >= ironCap(s, 0) - 1e-6 && ironCap(s, 0) > 0 ? ' full' : ''}" data-tipfn="res:iron" aria-label="Żelazo">${ico('iron')}${num(fmt(f.res.iron ?? 0))}<small class="rate ${cls(ironRate(s, 0))}">${rate(ironRate(s, 0))}</small></div>`
    : '';
  const state = `<div class="hud-state f-plaque">
      ${res('food')}${res('mat')}${res('ess')}${iron}<i class="hs-sep"></i>
      <div class="hs" data-tipfn="pop" aria-label="Ludność">${ico('pop')}${num(Math.floor(pop))}<small class="${pop >= cap - 0.05 ? 'neg' : ''}">/${cap}</small></div>${realm}<i class="hs-sep"></i>
      <div class="hs" data-tipfn="army" aria-label="Wojsko">${ico('army')}${num(soldiers(s))}</div>
      <div class="hs" data-tipfn="command" aria-label="Punkty wojska i wież">${ico('command')}<small>Limit</small>${num(used)}<small class="${used >= capC ? 'neg' : ''}">/${capC}</small></div>
    </div>`;

  const affordable = s.showcase ? 0 : DISCOVERY_ORDER.filter((id) => !researchError(s, id)).length;
  const nag = s.showcase ? null : essenceNag(s, affordable);
  const nav = `<div class="hud-nav f-plaque">
      <div class="nav-group" role="group" aria-label="Dowództwo">
        <button class="btn nav${st.forces ? ' on' : ''}" data-act="army" data-tip="${esc('Dowództwo · Wojska (J)\nOddziały według miejsca, rodzaje jednostek, ranni w mgle i bezczynni cywile.')}">${ico('swords')}<span class="nl">Wojska</span>${kbd('J')}</button>
        <button class="btn nav${st.levy ? ' on' : ''}" data-act="recruit" data-tip="${esc('Dowództwo · Pobór (R)\nPlan armii całego państwa: zamówienia, stały skład, ochrona zaplecza, zbiórka i udział osad.')}">${ico('drum')}<span class="nl">Pobór</span>${kbd('R')}</button>
      </div>
      <button class="btn nav${nag ? ' nag' : ''}" data-act="discoveries" data-tip="${esc(`Odkrycia (O)\n${nag ?? 'Badania za Esencję: nowe budowle, wojsko i sposoby na mgłę.'}`)}">${ico('discoveries')}<span class="nl">Odkrycia</span>${affordable ? `<span class="badge">${affordable}</span>` : kbd('O')}</button>
      <button class="btn nav" data-act="diplomacy" data-tip="${esc('Kontakty (K)\nSpołeczności świata i inni gracze: relacje, umowy, dostawy.')}">${ico('contacts')}<span class="nl">Kontakty</span>${kbd('K')}</button>
      <button class="btn nav btn-icon" data-act="mute" data-tip="${esc(sound.muted ? 'Włącz dźwięk (M)' : 'Wycisz (M)')}" aria-label="Dźwięk">${ico(sound.muted ? 'bell-off' : 'bell')}</button>
      <button class="btn nav" data-act="menu" data-tip="${esc(st.multiplayer ? 'Menu sesji (Esc)\nGracze, zapis, link powrotu, ustawienia, wyjście.' : 'Menu (Esc)\nZapis, wczytanie, ustawienia, pomoc.')}">${ico('menu')}<span class="nl">Menu</span></button>
    </div>`;
  return `${state}${tideHtml(s, st.multiplayer)}${nav}`;
}

/** mgła, prognoza i czas; tempo gry tylko poza multiplayerem */
function tideHtml(s: GameState, multiplayer: boolean): string {
  const lvl = s.tide.level;
  const scale = (v: number) => Math.max(0, Math.min(100, ((v - TIDE_LOW) / 0.28) * 100));
  const rising = tideRising(s);
  const great = s.tide.peaks[0] > 0.47 && rising;
  let state = rising ? 'wzbiera' : lvl > 0.31 ? 'opada' : 'spokojna';
  if (s.tide.calmUntil > s.time) state = 'cisza';
  const fl = flavor(s);
  const kind = fl.id !== 'common' && (rising || lvl > 0.31) ? fl.name : '';
  let forecast = '';
  if (hasEffect(s, 0, 'tideForecast')) {
    const word = (p: number, i: number) => {
      const nm = TIDE_FLAVORS[s.tide.flavors[i + 1]]?.name;
      const k = p > 0.47 ? 'WIELKI' : p > 0.4 ? 'wysoki' : 'niski';
      return nm && nm !== 'zwykła' ? `${k} (${nm})` : k;
    };
    forecast = `\nNastępne przypływy: ${s.tide.peaks.slice(1, 3).map(word).join(', ')}.`;
  }
  const tip = `Mgła · ${great ? 'WIELKI PRZYPŁYW' : state}${kind ? ` (${kind})` : ''}\nPoziom przypływu. Kreski: niziny i łąki. Zalane pola nie pracują, a mgła rani jednostki bez odporności.${forecast}`;
  const speeds: [number, 'pause' | 'play' | 'fast' | 'faster', string][] = [[0, 'pause', 'Pauza (Spacja)'], [1, 'play', 'Normalnie (1)'], [2, 'fast', 'Szybko (2)'], [4, 'faster', 'Bardzo szybko (3)']];
  const speed = multiplayer ? '' : `<div class="speed" role="group" aria-label="Tempo gry">${speeds.map(([v, i, t]) => `<button class="btn btn-icon btn-s${game.speed === v ? ' on' : ''}" data-act="speed" data-v="${v}" data-tip="${t}" aria-label="${t}">${ico(i)}</button>`).join('')}</div>`;
  return `<div class="hud-tide f-plaque${great ? ' great' : rising ? ' rising' : ''}" data-tip="${esc(tip)}">
      ${ico('mist')}<div class="tide-gauge"><i style="width:${scale(lvl).toFixed(1)}%"></i><b style="left:${scale(0.3)}%"></b><b style="left:${scale(0.42)}%"></b></div>
      <span class="tide-state">${great ? 'WIELKI PRZYPŁYW' : state}${rising ? ' ↑' : lvl > 0.31 && state === 'opada' ? ' ↓' : ''}${kind ? ` · ${esc(kind)}` : ''}</span>
      <span class="clock num">${formatTime(s.time)}</span>${speed}
    </div>`;
}

// ------------------------------------------------------------- dymki stanu państwa

/** opis źródeł dochodu */
function breakdown(s: GameState): Record<ResKey, [string, number][]> {
  const acc: Record<ResKey, Map<string, number>> = { food: new Map(), mat: new Map(), ess: new Map() };
  const add = (k: ResKey, label: string, v: number) => acc[k].set(label, (acc[k].get(label) ?? 0) + v);
  for (const b of s.buildings) {
    if (b.faction !== 0) continue;
    const y = buildingYield(s, b, b.workers);
    for (const [k, v] of Object.entries(y)) if (v) add(k as ResKey, buildingName(s, b.faction, b.type), v);
  }
  const pop = s.settlements.filter((x) => x.faction === 0).reduce((a, b) => a + b.pop, 0);
  add('food', 'Ludność', -pop * 0.1 * fdef(s, 0).mods.foodUse);
  const up = s.units.filter((u) => u.faction === 0 && u.hp > 0).reduce((a, u) => a + UNITS[u.type].upkeep, 0);
  if (up) add('food', 'Wojsko', -up);
  if (penUpkeep(s, 0)) add('food', 'Bladorogi w Stajniach', -penUpkeep(s, 0));
  const food = s.network?.food ?? derived(s).food[0];
  if (food?.growth) add('food', 'Wzrost ludności', -food.growth);
  for (const site of s.sites) {
    const echo = siteResonance(s, site.type, 0)?.income;
    if (echo && !(supplyOn(s) && site.type === 'amber_nest') && resonates(s, site, 0)) add(echo.res, SITES[site.type].name, echo.rate);
  }
  return { food: [...acc.food], mat: [...acc.mat], ess: [...acc.ess] };
}

const line = (k: string, v: string, warn = false) => `<div class="kv2"><span>${k}</span><span class="${warn ? 'warn' : ''}">${v}</span></div>`;

/** dymek żelaza: kopalnie i ich wydobycie, magazyn, na co się zużywa */
function ironCard(s: GameState): string {
  const rows: string[] = [];
  for (const b of s.buildings) {
    if (b.faction !== 0 || b.type !== 'mine' || b.progress < 1) continue;
    const st = s.settlements.find((x) => x.id === b.settlementId);
    const v = b.stall ? 0 : mineRate(s, b);
    rows.push(line(esc(`${workName(s, b)} · ${st?.name ?? '?'}`), b.stall ? STALLS[b.stall].label : `+${(v * 60).toFixed(1).replace('.', ',')}/min`, !!b.stall));
  }
  const cap = ironCap(s, 0), have = s.factions[0].res.iron ?? 0;
  return `<b>Żelazo</b><div>Wydobywają je kopalnie na złożach rudy. Trafia prosto do wspólnego zapasu państwa; zużywa się przy szkoleniu katapult i przebudowie wież w miotające.</div><div class="sep"></div>
    ${rows.join('') || '<div class="keys">Brak kopalń. Złoża rudy leżą na wzgórzach, zwykle u stóp turni.</div>'}
    ${line('Magazyn', `${Math.floor(have)} / ${cap}`, have >= cap - 1e-6)}<div class="keys">Rośnie z każdym poziomem osad, w Gwarectwie bardziej. Przy pełnym magazynie kopalnie stoją.</div>`;
}

export function resCard(s: GameState, k: ResKey | 'iron'): string {
  if (k === 'iron') return ironCard(s);
  const info = {
    food: 'Utrzymuje mieszkańców i wojsko. Nadwyżka pozwala osadom rosnąć, a gdy spichlerze są puste, ludzie odchodzą.',
    mat: 'Potrzebne do każdej budowy, rozbudowy osad i szkolenia jednostek.',
    ess: 'Waluta wiedzy: za nią badasz odkrycia. Potrzebna też do zaawansowanych budynków i jednostek.',
  }[k];
  const rows = breakdown(s)[k].map(([l, v]) => line(esc(l), `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2).replace('.', ',')}/s`, v < 0));
  if (k === 'food') {
    const f = s.network?.food ?? derived(s).food[0];
    if (f) {
      rows.length = 0;
      const n = (v: number) => `${v.toFixed(2).replace('.', ',')}/s`;
      rows.push(line('Produkcja i miejsca', `+${n(f.production)}`), line('Mieszkańcy', `−${n(f.population)}`), line('Wojsko i cywile', `−${n(f.army)}`), line('Bladorogi w Stajniach', `−${n(f.mounts)}`), line('Wzrost ludności', `−${n(f.growth)}`));
      const net = f.production - f.population - f.army - f.mounts - f.growth;
      rows.push(line('Bilans po wszystkich wydatkach', `${net >= 0 ? '+' : '−'}${n(Math.abs(net))}`, net < 0));
      const deficits = f.settlements.filter(x => x.population > x.production + 0.05).sort((a,b) => (b.population-b.production)-(a.population-a.production)).slice(0,3);
      for (const x of deficits) {
        const name = s.settlements.find(st => st.id === x.id)?.name ?? 'Osada';
        rows.push(line(esc(`${name}: produkcja / mieszkańcy`), `${n(x.production)} / ${n(x.population)}`, true));
      }
      if (net < 0) rows.push('<div class="need-line">W osadzie wybierz priorytet Żywność. Rozbuduj Pola lub Sieci; podczas niedoboru wolno je rozbudować także w placówce i przy niepokoju. Wzrost zużywa nadwyżki — nie trzeba burzyć domów.</div>');
    }
  }
  const capLine = k === 'ess' ? '' : `${line('Magazyny', `${Math.floor(s.factions[0].res[k])} / ${storageCap(s, 0, k)}`, s.factions[0].res[k] >= storageCap(s, 0, k) - 1)}<div class="keys">Rosną z każdym poziomem osad. Nadwyżka ponad pojemność przepada.</div>`;
  return `<b>${RES[k]}</b><div>${info}</div><div class="sep"></div>${rows.join('') || '<div class="keys">Brak źródeł.</div>'}${capLine}`;
}

export function popCard(s: GameState): string {
  const mine = s.settlements.filter((x) => x.faction === 0);
  const pop = mine.reduce((a, b) => a + b.pop, 0);
  const cap = mine.reduce((a, b) => a + housing(s, b), 0);
  const free = mine.reduce((a, st) => a + freeWorkers(s, st), 0);
  const full = mine.filter((st) => st.pop >= housing(s, st) - 0.05).map((st) => st.name);
  return `<b>Ludność</b><div>Mieszkańcy osad: robotnicy, siła garnizonów i rekruci. Każdy zjada żywność. Więcej ludzi to większe ziemie osady.</div><div class="sep"></div>
    ${line('Mieszkańcy / miejsca w Chatach', `${Math.floor(pop)} / ${cap}`)}${line('Bez pracy (rekruci Poboru)', String(free))}
    ${full.length ? `<div class="need-line">Bez miejsc: ${esc(full.join(', '))}. Postaw Chaty, żeby znów rosły.</div>` : ''}<div class="keys">To nie jest liczba wojska — żołnierze są osobno.</div>`;
}

export function realmCard(s: GameState): string {
  const mine = s.settlements.filter((x) => x.faction === 0).length;
  const limit = authority(s, 0);
  const over = s.settlements.filter((st) => st.faction === 0 && isBeyondAuthority(s, st));
  const settlers = settlersPending(s, 0);
  return `<b>Władza nad osadami</b><div>Ilu osadom państwo w pełni przewodzi. Rośnie z poziomem stolicy (Gród +1, Warownia +2) i z każdą obsadzoną Strażnicą. Osada ponad władzą jest placówką: pracuje słabiej, rośnie powoli, nie daje dowodzenia ani magazynów. Rozbudowa czeka na władzę; wyjątkiem są własne Pola i Sieci podczas niedoboru żywności.</div><div class="sep"></div>
    ${authoritySources(s, 0).map((x) => line(esc(x.label), `+${x.value}`)).join('')}
    ${line(`Osady${settlers ? ` (+${settlers} w drodze)` : ''}`, `${mine} / ${limit}`, mine + settlers >= limit)}
    ${over.length ? `<div class="need-line">Placówki ponad władzą: ${esc(over.map((st) => st.name).join(', '))}.</div>` : ''}`;
}

export function commandCard(s: GameState): string {
  const n = commandBreakdown(s, 0), total = n.army + n.queued + n.towers;
  return `<b>Limit wojska i wież · ${total} / ${commandCap(s, 0)} pkt</b><div>Gdy zabraknie punktów, szkolenie czeka. Wojsko, kolejki i wieże korzystają z tego samego limitu. Liczbę żywych żołnierzy pokazuje osobna ikona Wojsko; machina może kosztować kilka punktów.</div><div class="sep"></div>
    ${line(`Wojsko w polu (${n.soldiers} jedn.)`, `${n.army} pkt`)}${line('Zarezerwowane w kolejkach', `${n.queued} pkt`)}${line('Wieże, także w budowie', `${n.towers} pkt`)}
    <div class="keys">Osada objęta władzą daje 8 pkt, każdy dalszy poziom +5; specjalizacja może dodać premię. Osadnicy i Zielarki nie zajmują dowodzenia.</div>`;
}

export function armyCard(s: GameState): string {
  const mine = s.units.filter((u) => u.faction === 0 && u.hp > 0);
  const sol = mine.filter(isSoldier);
  const civil = mine.length - sol.length;
  const types = new Map<string, number>();
  for (const u of sol) types.set(u.type, (types.get(u.type) ?? 0) + 1);
  return `<b>Wojsko · ${sol.length} żołnierzy</b><div>Liczba żywych żołnierzy w polu. Ile z dowodzenia zajmują, pokazuje znak obok (sztandar).</div><div class="sep"></div>
    ${[...types].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t, n]) => line(esc(unitName(s, 0, t)), String(n))).join('') || '<div class="keys">Brak wojska.</div>'}
    ${civil ? line('Cywile (osadnicy, zielarki)', String(civil)) : ''}<div class="keys">J: przegląd wojsk · R: Pobór · Q: zaznacz całą armię</div>`;
}
