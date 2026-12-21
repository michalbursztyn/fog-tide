// Bloki panelu własnej osady: rozbudowa (także trwająca), zaplecze Koszar i szkolenie z powodami blokad.
// Wszystko liczą te same funkcje co symulacja (sim/military.ts, sim/build.ts), więc panel mówi
// dokładnie to, co gra zrobi: co otwiera państwo, co ta osada, czego brakuje i co da następny krok.
import { BUILDINGS } from '../content/buildings';
import { SPECS, CAPSTONE_FACTOR, type SpecDef } from '../content/specs';
import { UNITS } from '../content/units';
import { trainError, upgradeError } from '../sim/build';
import { affinityOf, developed, FACILITIES, FACILITY_REACH, FACILITY_SLOTS, facilitySlots, facilityState, facilityUnlocked, slotsUsed, barracksOf, hasReadyBarracks, localTrainBlock, recruitXp, trainTimeFor } from '../sim/military';
import { COMMAND_PER_LEVEL, specAffinity, specList, specWar } from '../sim/specs';
import { stableChip } from './herds';
import { workWorkers } from '../sim/works';
import { mountsOn } from '../sim/herds-rules';
import { discoveryText, trainableFor } from '../sim/siege';
import type { Building, GameState, Settlement } from '../sim/types';
import { buildingName, formatTime, hasDisc, LEVELS, raceOf, unitName } from '../sim/world';
import { RANKS } from '../sim/units';
import { unitTitle } from './races';
import { button, cost, costPop, costText, costTime, esc, fold, ico, kv, meter, sec } from './kit/html';

/** obrazki do bloków: gotowe znaczniki sprite'ów (UiCtx.sprite) */
export interface PanelIcons {
  building(type: string): string;
  unit(type: string): string;
}

/** co daje wejście na dany poziom (2 = Gród, 3 = Warownia), z tych samych liczb co zasady */
export function levelGains(s: GameState, level: number): string[] {
  const out = ['ziemie osady o pole dalej', `garnizon ×${String(1 + 0.5 * (level - 1)).replace('.', ',')} zamiast ×${String(1 + 0.5 * (level - 2)).replace('.', ',')}`, '3 miejsca więcej na Chaty', `dowodzenie +${COMMAND_PER_LEVEL}`];
  if (developed(s, 0)) {
    out.push(`${FACILITY_SLOTS[level - 1]}. miejsce zaplecza Koszar`);
    const opens = FACILITIES.filter((t) => BUILDINGS[t].minLevel === level).map((t) => buildingName(s, 0, t));
    if (opens.length) out.push(`zaplecze: ${opens.join(', ')}`);
  }
  const units = trainableFor(s, 0).filter((u) => UNITS[u].minLevel === level).map((u) => unitName(s, 0, u));
  if (units.length) out.push(`szkolenie: ${units.join(', ')}`);
  if (level === 3) out.push(`premie specjalizacji ×${String(CAPSTONE_FACTOR).replace('.', ',')}`);
  return out;
}

/** korzyści następnego poziomu: zwinięte, bo przy każdym zaznaczeniu osady zajmowałyby pół panelu */
const gainsFold = (gains: string[], title: string): string =>
  fold('settlement.gains', title, `<ul class="gains">${gains.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>`);

/** blok rozwoju osady: wybór specjalizacji przy Grodzie, trwająca rozbudowa, potem Warownia */
export function growthBlock(s: GameState, st: Settlement): string {
  const lvl = st.level ?? 1;
  const next = LEVELS[lvl];
  const war = developed(s, 0);
  const have = s.factions[0].res;
  if (st.raise) {
    const r = st.raise;
    const done = Math.max(0, Math.min(1, 1 - r.left / r.total));
    const spec = r.spec ? SPECS[r.spec] : null;
    return `<div class="growth f-card raising"><div class="gh2"><span class="gt">Rozbudowa: ${LEVELS[r.level - 1].name}${spec ? ` <small style="color:${spec.color}">${spec.name}</small>` : ''}</span><span class="num">${formatTime(Math.max(0, r.left))}</span></div>
      ${meter(done, 'lantern')}
      <p class="hint">Wokół ogniska stoją rusztowania; osada pracuje i szkoli dalej. Po ukończeniu: ${esc(levelGains(s, r.level).join(', '))}.</p></div>`;
  }
  const specCard = (sp: SpecDef, act: string, err: string | null) => {
    const free = specAffinity(s, sp);
    const aff = war && free ? buildingName(s, 0, free) : '';
    const tip = `${sp.name}\n${sp.tagline}\n${sp.perks.map((p) => '• ' + p).join('\n')}${war ? `\n• ${specWar(s, sp)}` : ''}\n${sp.hint}${err ? `\n(${err})` : ''}`;
    return `<button class="btn speccard${err ? ' dis' : ''}" style="--spec:${sp.color}" data-act="${act}" data-s="${st.id}" data-v="${sp.id}" data-tip="${esc(aff ? `${tip}\n★ ${aff} bez miejsca zaplecza` : tip)}"><b>${sp.name}</b><small>${esc(sp.tagline)}</small></button>`;
  };
  const time = (lv: number) => (war && LEVELS[lv].time ? [costTime(LEVELS[lv].time!)] : []);
  if (lvl === 1 && next) {
    const base = upgradeError(s, st, 'granary');
    return `<div class="growth f-card"><div class="gh2"><span class="gt">Rozbudowa w Gród</span>${cost(next.cost, have, [costPop(next.pop), ...time(1)])}</div>
      ${gainsFold(levelGains(s, 2), 'Co daje Gród')}<p class="hint">Wybierz specjalizację, aby rozpocząć:</p>
      <div class="specgrid">${specList(s).map((sp) => specCard(sp, 'upgrade', base)).join('')}</div>${base && base !== 'Wybierz specjalizację' ? `<p class="hint warn">${esc(base)}</p>` : ''}</div>`;
  }
  if (!st.spec) {
    return `<div class="growth f-card"><div class="gh2"><span class="gt">Wybierz specjalizację</span></div><p class="hint">Ten Gród jeszcze jej nie ma. Wybór jest darmowy i trwały.</p>
      <div class="specgrid">${specList(s).map((sp) => specCard(sp, 'choose-spec', null)).join('')}</div></div>`;
  }
  if (next) {
    const err = upgradeError(s, st);
    const gains = levelGains(s, lvl + 1);
    return `<div class="growth f-card"><div class="gh2"><span class="gt">Rozbudowa w ${next.into}</span>${cost(next.cost, have, [costPop(next.pop), ...time(lvl)])}</div>
      ${gainsFold([...gains, SPECS[st.spec].capstone], `Co daje ${next.name}`)}
      <div class="row">${button({ act: 'upgrade', label: `Rozbuduj w ${next.into}`, tone: err ? '' : 'primary', icon: 'up', data: { s: st.id }, blocked: err, tip: `${next.name}\n${gains.map((g) => '• ' + g).join('\n')}\n${SPECS[st.spec].capstone}` })}${err ? `<span class="hint warn">${esc(err)}</span>` : ''}</div></div>`;
  }
  return '';
}

/** krótki powód, dla którego jednostki nie da się szkolić w tej osadzie (null: dostępna) */
function unitLock(s: GameState, st: Settlement, unit: string): string | null {
  const d = UNITS[unit];
  if (d.requires && !hasDisc(s, 0, d.requires)) return `badanie: ${discoveryText(s, d.requires).name}`;
  return localTrainBlock(s, st, unit);
}

/**
 * Zaplecze Koszar osady: miejsca, stan każdej budowli i to, co przyniesie postawienie kolejnej.
 * Przycisk włącza tryb budowy tej budowli (pole wskazuje się przy Koszarach).
 */
export function militaryBlock(s: GameState, st: Settlement, icons: PanelIcons): string {
  if (!developed(s, 0)) return '';
  const bar = barracksOf(s, st);
  const slots = facilitySlots(st);
  const used = slotsUsed(s, st);
  const aff = affinityOf(s, st);
  const tip = `Zaplecze Koszar\nBudowle przy Koszarach (najwyżej ${FACILITY_REACH} pola od nich), które otwierają w tej osadzie specjalne wojsko. Badanie otwiera budowlę w całym państwie, a zaplecze szkolenie w jednej osadzie.\nMiejsca: Osada ${FACILITY_SLOTS[0]}, Gród ${FACILITY_SLOTS[1]}, Warownia ${FACILITY_SLOTS[2]}. Zaplecze pasujące do specjalizacji nie zajmuje miejsca.`;
  if (!bar) return fold('settlement.facilities', 'Zaplecze Koszar', `<p class="hint">Najpierw Koszary: przy nich stanie zaplecze, które otworzy w tej osadzie jeźdźców, uzdrowicieli, weteranów, machiny i wojowników mgły.</p>`, { value: `${used}/${slots}`, tip });
  const cards = FACILITIES.map((type) => {
    const d = BUILDINGS[type];
    const fac = d.facility!;
    const name = buildingName(s, 0, type);
    const state = facilityState(s, st, type);
    const free = aff === type;
    const units = fac.units.filter((u) => trainableFor(s, 0).includes(u)).map((u) => unitName(s, 0, u));
    const gives = fac.drill ? `weterani: ${free ? 'druga' : 'pierwsza'} ranga` : units.join(', ');
    let status: string;
    let cls = '';
    let act = '';
    if (state === 'ready') {
      status = `<span class="ok">${ico('check')} ${esc(gives)}</span>${type === 'stables' ? stableChip(s, st) : ''}`;
      cls = 'have';
    } else if (state === 'building') {
      const b = s.buildings.find((x) => x.settlementId === st.id && x.type === type)!;
      status = `<span class="muted">w budowie ${Math.floor(b.progress * 100)}%</span>`;
      cls = 'have';
    } else if (state === 'idle') {
      status = '<span class="warn">bez obsady</span>';
      cls = 'have';
    } else {
      const why = !facilityUnlocked(s, 0, type)
        ? `badanie: ${discoveryText(s, d.requires!).name}`
        : d.minLevel && (st.level ?? 1) < d.minLevel
          ? `od poziomu ${LEVELS[d.minLevel - 1].name}`
          : !free && used >= slots
            ? (st.level ?? 1) < LEVELS.length ? 'brak miejsca: rozbuduj osadę' : 'brak miejsca'
            : null;
      status = why ? `<span class="muted">${esc(why)}</span>` : cost(d.cost, s.factions[0].res);
      cls = why ? 'dim' : 'can';
      if (!why) act = `data-act="build" data-id="${type}"`;
    }
    const tipCard = `${name}${free ? ' (bez miejsca: pasuje do specjalizacji)' : ''}\n${(mountsOn(s) && d.mountsText?.desc) || (d.cultureText?.kin?.desc ?? d.desc)}\n${(mountsOn(s) && d.mountsText?.role) || d.role}\nKoszt: ${costText(d.cost)} · obsada ${d.workers}\n${(mountsOn(s) && d.mountsText?.placement) || d.placement || ''}${act ? '\nKliknij i wskaż pole przy Koszarach.' : ''}`;
    return `<button class="faccard ${cls}${free ? ' aff' : ''}" ${act} data-id="${type}" data-tip="${esc(tipCard)}"><span class="fc-pic">${icons.building(type)}</span><span class="fc-tx"><b>${esc(name)}${free ? ' <i>★</i>' : ''}</b>${status}</span></button>`;
  }).join('');
  const hint = aff ? `<p class="hint">★ ${esc(buildingName(s, 0, aff))} pasuje do specjalizacji ${SPECS[st.spec!].name}: nie zajmuje miejsca i działa lepiej.</p>` : (st.level ?? 1) < 2 ? '<p class="hint">Specjalizacja Grodu doda jedno zaplecze bez miejsca.</p>' : '';
  // dopóki gracz sam nie zwinie sekcji, jest otwarta, gdy można tu coś postawić
  return fold('settlement.facilities', 'Zaplecze Koszar', `<div class="facgrid">${cards}</div>${hint}`, { value: `${used}/${slots}`, tone: used >= slots ? 'warn' : '', tip, open: cards.includes('faccard can') });
}

/** dopiski do dymka budowli zaplecza na pasku budowy: co otwiera i w których osadach ma miejsce */
export function facilityCardLines(s: GameState, type: string): string[] {
  const d = BUILDINGS[type];
  const fac = d.facility!;
  const units = fac.units.filter((u) => trainableFor(s, 0).includes(u)).map((u) => unitName(s, 0, u));
  const out = [`<div class="kv2"><span>Otwiera</span><span>${esc(fac.drill ? 'weteranów w osadzie' : `${units.join(', ')} w tej osadzie`)}</span></div>`];
  const mine = s.settlements.filter((st) => st.faction === 0);
  const fits = mine.filter((st) => {
    if (!barracksOf(s, st) || facilityState(s, st, type) !== 'none') return false;
    if (d.minLevel && (st.level ?? 1) < d.minLevel) return false;
    return affinityOf(s, st) === type || slotsUsed(s, st) < facilitySlots(st);
  });
  const have = mine.filter((st) => facilityState(s, st, type) !== 'none');
  if (have.length) out.push(`<div class="kv2"><span>Masz</span><span>${esc(have.map((st) => st.name).join(', '))}</span></div>`);
  out.push(
    fits.length
      ? `<div class="kv2"><span>Miejsce</span><span>${esc(fits.map((st) => `${st.name}${affinityOf(s, st) === type ? ' ★' : ''}`).join(', '))}</span></div>`
      : `<div class="need-line">Żadna osada z Koszarami nie ma teraz wolnego miejsca zaplecza${d.minLevel ? ` na poziomie ${LEVELS[d.minLevel - 1].name}` : ''}.</div>`,
  );
  return out;
}

/** wiersze panelu postawionej budowli zaplecza */
export function facilityRows(s: GameState, b: { settlementId: number; type: string; workers: number; progress: number }): string {
  const st = s.settlements.find((x) => x.id === b.settlementId);
  if (!st) return '';
  const d = BUILDINGS[b.type];
  const fac = d.facility!;
  const state = facilityState(s, st, b.type);
  const units = fac.units.filter((u) => trainableFor(s, st.faction).includes(u)).map((u) => unitName(s, st.faction, u));
  const free = affinityOf(s, st) === b.type;
  let out = kv('Zaplecze', `${esc(st.name)}${free ? ` · <span class="ok">★ ${esc(SPECS[st.spec!].name)}: bez miejsca</span>` : ''}`);
  out += kv('Otwiera', esc(fac.drill ? `weteranów: ${free ? 'druga' : 'pierwsza'} ranga dla wojska z tej osady` : units.join(', ')));
  if (b.progress >= 1) out += kv('Obsada', `<span class="${state === 'idle' ? 'warn' : ''}">${b.workers} / ${workWorkers(s, b as Building)}${state === 'idle' ? ' · bez obsady nie szkoli' : ''}</span>`);
  if (!hasReadyBarracks(s, st)) out += kv('Koszary', '<span class="warn">brak: zaplecze nie działa</span>');
  return out;
}

/** wiersze panelu Koszar: zaplecze tej osady i miejsca */
export function barracksRows(s: GameState, b: { settlementId: number }): string {
  const st = s.settlements.find((x) => x.id === b.settlementId);
  if (!st || !developed(s, st.faction)) return '';
  const have = FACILITIES.filter((t) => facilityState(s, st, t) !== 'none').map((t) => buildingName(s, st.faction, t));
  return kv('Zaplecze', `${have.length ? esc(have.join(', ')) : 'brak'} · miejsca ${slotsUsed(s, st)} / ${facilitySlots(st)}`);
}

/** szkolenie w osadzie: wszystkie rodzaje kultury, zablokowane z krótkim powodem */
export function trainingBlock(s: GameState, st: Settlement, icons: PanelIcons, queue = ''): string {
  if (!hasReadyBarracks(s, st)) {
    const bar = barracksOf(s, st);
    return `${sec('Szkolenie')}<p class="hint">${bar ? `Koszary w budowie (${Math.floor(bar.progress * 100)}%).` : 'Zbuduj tu Koszary, aby szkolić wojsko i osadników.'}</p>`;
  }
  // najpierw to, co osada może szkolić; zablokowane niżej, z krótkim powodem
  const shown = trainableFor(s, st.faction).filter((u) => !UNITS[u].requires || hasDisc(s, 0, UNITS[u].requires!) || developed(s, 0))
    .map((u, i) => ({ u, i, locked: !!unitLock(s, st, u) })).sort((a, b) => Number(a.locked) - Number(b.locked) || a.i - b.i).map((x) => x.u);
  const veteran = shown.some((u) => recruitXp(s, st, u) > 0);
  const have = s.factions[0].res;
  const buttons = shown
    .map((u) => {
      const ud = UNITS[u];
      const err = trainError(s, st, u);
      const lock = unitLock(s, st, u);
      const name = unitName(s, 0, u);
      const look = raceOf(s, 0)?.units[u]?.look;
      const time = trainTimeFor(s, st, u);
      const xp = recruitXp(s, st, u);
      const stars = xp ? `<i class="stars">${'★'.repeat(xp >= RANKS[1] ? 2 : 1)}</i>` : '';
      const line = lock ? `<span class="c lock">${esc(lock)}</span>` : `<span class="c">${cost(ud.cost, have, [costPop(ud.pop), costTime(time)])}</span>`;
      const tip = `${unitTitle(name, u)}\n${ud.desc}${look ? `\nWygląd: ${look}` : ''}\nSzkolenie: ${Math.round(time)} s${xp ? `, wychodzi z rangą weterana (${xp >= RANKS[1] ? 2 : 1})` : ''}${err ? `\n(${err})` : ''}`;
      return `<button class="unitbtn${err ? ' dis' : ''}${lock ? ' locked' : ''}" data-act="train" data-id="${u}" data-s="${st.id}" data-tip="${esc(tip)}"><span class="ub-pic">${icons.unit(u)}</span><span class="ub-tx"><b>${esc(name)}${stars}</b>${line}</span></button>`;
    })
    .join('');
  return `${sec('Szkolenie', veteran ? 'weterani z Placu Ćwiczeń' : '', veteran ? 'ok' : '')}${queue}<div class="traingrid">${buttons}</div>`;
}
