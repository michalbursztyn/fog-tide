// Zakłady osady w panelach: miejsca według poziomu, poziom i sposób pracy zakładu, koszt, wymagania
// i efekt rozbudowy oraz powód blokady przed kliknięciem. Liczy to samo co symulacja (sim/works.ts).
import { SPECS } from '../content/specs';
import { WORK_PLOTS, WORK_TIERS, type WorkTier } from '../content/works';
import { buildingYield } from '../sim/economy';
import { factionBuilding } from '../sim/factions/buildings';
import type { Building, GameState, Settlement } from '../sim/types';
import { buildingName, formatTime, LEVELS } from '../sim/world';
import { floodReach, forestReach, isWork, nextTier, plotsUsed, settlementOf, tierOf, tierRules, tiersOf, upgradeCost, upgradeWorkError, workLands, workName, workPlots, worksIn, worksRules, workTier, workWorkers } from '../sim/works';

import { button, cost, costText, costTime, esc, fold, kv, meter, RES_GEN } from './kit/html';
import { mineCardStatus } from './mines';
const num = (v: number, d = 2) => v.toFixed(d).replace('.', ',');
const RES = RES_GEN as Record<string, string>;

/** obrazek zakładu danego poziomu (UiCtx.sprite) */
export interface WorkIcons {
  work(type: string, tier: number, origin?: string): string;
}

/** znaczniki poziomu: ◆ za każdy poziom ponad pierwszy */
const pips = (tier: number) => (tier > 1 ? ` <i class="tier">${'◆'.repeat(tier - 1)}</i>` : '');
const foreignWork = (s: GameState, b: Building) => !!b.origin && b.origin !== s.factions[b.faction].defId;

/** opis kolejnego poziomu do dymka: nazwa, koszt, czas, efekty, wymaganie i powód blokady */
function nextTip(s: GameState, b: Building, next: WorkTier, err: string | null): string {
  const lines = [`Rozbudowa: ${workName(s, b)} → ${next.name}`, `Koszt: ${costText(upgradeCost(s, b))} · ${next.time} s`, next.desc, ...next.gives.map((g) => `• ${g}`)];
  if (next.spec) lines.push(`Wymaga osady o specjalizacji ${SPECS[next.spec].name}${next.minLevel ? ` na poziomie ${LEVELS[next.minLevel - 1].name}` : ''}.`);
  lines.push(`Wygląd: ${next.look}`);
  if (err) lines.push(`(${err})`);
  return lines.join('\n');
}

/** krótki stan zakładu do karty: obsada i produkcja albo trwająca rozbudowa */
function workStatus(s: GameState, b: Building): string {
  if (b.progress < 1) return `<span class="muted">w budowie ${Math.floor(b.progress * 100)}%</span>`;
  if (b.upgrade) return `<span class="up">▲ ${esc(WORK_TIERS[b.type][b.upgrade.tier - 2].name)} · ${Math.ceil(b.upgrade.left)} s</span>`;
  const mine = mineCardStatus(s, b);
  if (mine) return mine;
  const y = Object.entries(buildingYield(s, b, b.workers)).find(([, v]) => (v ?? 0) > 0);
  const out = y ? `+${num(y[1]!)} ${RES[y[0]]}/s` : 'stoi';
  const full = b.workers >= workWorkers(s, b);
  return `<span class="${full ? 'ok' : 'warn'}">${b.workers}/${workWorkers(s, b)}</span> <span class="muted">${out}</span>`;
}

/**
 * Blok panelu osady: miejsca zakładów i karty zakładów. Kliknięcie karty zaznacza zakład,
 * którego panel ma przycisk rozbudowy z kosztem, wymaganiami i efektem.
 */
export function worksBlock(s: GameState, st: Settlement, icons: WorkIcons): string {
  if (!worksRules(s, st.faction)) return '';
  const works = worksIn(s, st).sort((a, b) => a.type.localeCompare(b.type) || (b.tier ?? 1) - (a.tier ?? 1) || a.id - b.id);
  const used = plotsUsed(s, st);
  const plots = workPlots(st);
  const tip = (`Zakłady osady\nPola, Wyręby, Skraplacze, Sieci i Pracownia zajmują miejsca zakładów: Osada ${WORK_PLOTS[0]}, Gród ${WORK_PLOTS[1]}, Warownia ${WORK_PLOTS[2]}. Zakład w budowie też zajmuje miejsce.\nZamiast kolejnej kopii rozbuduj istniejący zakład: Pola w Zagrodę, Wyrąb w Leśniczówkę, Skraplacz w Skraplarnię. Trzeci poziom ma tylko osada o pasującej specjalizacji.\nRozbiórka zwalnia miejsce, ale nie zwraca kosztów.`);
  const cards = works.map((b) => {
    const tier = workTier(s, b);
    const foreign = foreignWork(s, b);
    const next = foreign ? undefined : nextTier(b.type, b.tier ?? 1);
    const err = next ? upgradeWorkError(s, b) : null;
    const can = !!next && !err && !b.upgrade;
    const tip = `${workName(s, b)}${tier > 1 ? ` (poziom ${tier})` : ''}\n${tierOf(s, b)?.desc ?? factionBuilding(s, b.faction, b.type, b.origin).desc}\n${foreign ? 'Przejęta budowla zachowuje własne działanie; nie korzysta z ludzkich poziomów.' : next ? nextTip(s, b, next, err) : WORK_TIERS[b.type] ? 'Najwyższy poziom zakładu.' : 'Ten zakład się nie rozbudowuje.'}\nKliknij, aby zaznaczyć zakład.`;
    return `<button class="faccard workcard have${can ? ' can' : ''}${b.upgrade ? ' raising' : ''}" data-act="work-select" data-id="${b.id}" data-tip="${esc(tip)}"><span class="fc-pic">${icons.work(b.type, tier, b.origin)}</span><span class="fc-tx"><b>${esc(workName(s, b))}${pips(tier)}</b>${workStatus(s, b)}${can ? ' <span class="up">▲</span>' : ''}</span></button>`;
  });
  const free = plots - used;
  if (free > 0) cards.push(`<div class="faccard dim workfree"><span class="fc-tx"><b>${free === 1 ? 'Wolne miejsce' : `Wolne miejsca: ${free}`}</b><span class="muted">${s.flags.mines ? 'Pola, Wyrąb, Kopalnia…' : 'Pola, Wyrąb, Skraplacz…'}</span></span></div>`);
  const lvl = st.level ?? 1;
  const line = st.spec ? Object.entries(WORK_TIERS).find(([, t]) => t[1]?.spec === st.spec) : undefined;
  const hint = used >= plots
    ? `Wszystkie miejsca zajęte. Rozbuduj zakład${lvl < LEVELS.length ? ` albo osadę (${LEVELS[lvl].name}: ${WORK_PLOTS[lvl]} miejsc)` : ''}.`
    : line
      ? `${SPECS[st.spec!].name}: ${buildingName(s, st.faction, line[0])} rozbudujesz tu do poziomu 3 (${line[1][1].name}).`
      : lvl < 2
        ? 'Specjalizacja Grodu otworzy trzeci poziom jednego rodzaju zakładu.'
        : '';
  return fold('settlement.works', 'Zakłady', `<div class="facgrid works">${cards.join('')}</div>${hint ? `<p class="hint">${esc(hint)}</p>` : ''}`, { open: true, value: `${used}/${plots}`, tone: used >= plots ? 'warn' : '', tip });
}

/** wiersze panelu zaznaczonego zakładu: poziom, miejsce w osadzie i sposób pracy */
export function workRows(s: GameState, b: Building): string {
  if (!worksRules(s, b.faction) || !isWork(b.type)) return '';
  const st = settlementOf(s, b);
  const tier = workTier(s, b);
  const top = 1 + (WORK_TIERS[b.type]?.length ?? 0);
  let out = '';
  if (WORK_TIERS[b.type] && !foreignWork(s, b)) out += kv('Poziom', `${esc(workName(s, b))} · ${tier} z ${top}`, 'up');
  if (st) out += kv('Zakłady osady', `${esc(st.name)}: ${plotsUsed(s, st)} / ${workPlots(st)} miejsc`);
  const t = tierOf(s, b);
  if (b.type === 'farm' && t?.fields) out += kv('Łany', `${workLands(s, b).length} wolnych pól wokół (liczy się do ${t.fields} z polami obok)`, 'field');
  if (b.type === 'lumber' && t) out += kv('Las', `zasięg ${forestReach(s, b)} pola, odrasta ${t.regrow ?? 1}× szybciej`);
  if (b.type === 'condenser' && t) out += kv('Mgła', `zalane pola w promieniu ${floodReach(s, b)}${t.stilts ? ', pracuje pod mgłą' : ''}`, 'mist');
  if (t?.storage) out += kv('Magazyn', Object.entries(t.storage).map(([k, v]) => `+${v} ${RES[k]}`).join(', '), 'storage');
  return out;
}

/** blok rozbudowy w panelu zakładu: trwająca rozbudowa, przycisk z kosztem i efektem albo powód blokady */
export function workUpgradeBlock(s: GameState, b: Building): string {
  if (foreignWork(s, b)) return '';
  const tiers = tiersOf(b.type);
  if (!tiers || !tierRules(s, b.faction, b.type)) return '';
  if (b.upgrade) {
    const u = b.upgrade;
    const next = tiers[u.tier - 2];
    const done = Math.max(0, Math.min(1, 1 - u.left / u.total));
    return `<div class="growth f-card raising"><div class="gh2"><span class="gt">Rozbudowa: ${esc(next.name)}</span><span class="num">${formatTime(Math.max(0, u.left))}</span></div>
      ${meter(done, 'lantern')}
      <p class="hint">Zakład w rusztowaniach pracuje dalej. Po ukończeniu: ${esc(next.gives.join(', '))}.</p></div>`;
  }
  const next = nextTier(b.type, b.tier ?? 1);
  if (!next) return `<p class="hint">Najwyższy poziom ${b.type === 'stables' ? 'Stajni' : b.type === 'mine' ? 'kopalni' : b.type === 'tower' ? 'wieży' : 'zakładu'}.</p>`;
  const err = upgradeWorkError(s, b);
  const st = settlementOf(s, b);
  const fits = st?.spec === next.spec && (st?.level ?? 1) >= (next.minLevel ?? 1);
  const reqLine = next.spec ? `<p class="hint${fits ? '' : ' warn'}">Wymaga: osada o specjalizacji ${esc(SPECS[next.spec].name)}${next.minLevel ? ` na poziomie ${esc(LEVELS[next.minLevel - 1].name)}` : ''}${st ? ` (${esc(st.name)}: ${esc(LEVELS[(st.level ?? 1) - 1].name)}, ${st.spec ? esc(SPECS[st.spec].name) : 'bez specjalizacji'})` : ''}.</p>` : '';
  return `<div class="growth f-card"><div class="gh2"><span class="gt">Rozbudowa → ${esc(next.name)}</span>${cost(upgradeCost(s, b), s.factions[b.faction]?.res, [costTime(next.time)])}</div>
    <p class="hint">${esc(next.desc)}</p>
    <ul class="gains">${next.gives.map((g) => `<li>${esc(g)}</li>`).join('')}</ul>${reqLine}
    <div class="row">${button({ act: 'work-upgrade', label: `Rozbuduj → ${esc(next.name)}`, tone: err ? '' : 'primary', icon: 'up', data: { id: b.id }, blocked: err, tip: nextTip(s, b, next, null) })}${err ? `<span class="hint warn">${esc(err)}</span>` : ''}</div></div>`;
}

/** dopiski dymka zakładu na pasku budowy: miejsca w osadach i ścieżka rozbudowy */
export function workCardLines(s: GameState, type: string): string[] {
  if (!worksRules(s, 0) || !isWork(type)) return [];
  const mine = s.settlements.filter((st) => st.faction === 0);
  const out = [`<div class="kv2"><span>Miejsca zakładów</span><span>${esc(mine.map((st) => `${st.name} ${plotsUsed(s, st)}/${workPlots(st)}`).join(', '))}</span></div>`];
  if (mine.length && mine.every((st) => plotsUsed(s, st) >= workPlots(st)))
    out.push(`<div class="need-line">Każda osada ma zajęte miejsca zakładów. Rozbuduj zakład albo osadę.</div>`);
  const tiers = WORK_TIERS[type];
  if (tiers) out.push(`<div class="kv2"><span>Rozbudowa</span><span>${esc(tiers.map((t) => `${t.name}${t.spec ? ` (${SPECS[t.spec].name})` : ''}`).join(' → '))}</span></div>`);
  return out;
}

/** podpowiedź przy wskazywaniu pola w trybie budowy */
export function workPlotHint(s: GameState, st: Settlement | null, type: string): string | null {
  if (!st || !worksRules(s, 0) || !isWork(type)) return null;
  return `Zakłady w osadzie ${st.name}: ${plotsUsed(s, st)}/${workPlots(st)}`;
}

/** czy jakakolwiek własna osada przyjmie jeszcze zakład (doradca nie poleca budowy przy pełnych miejscach) */
export function anyPlotFree(s: GameState): boolean {
  if (!worksRules(s, 0)) return true;
  return s.settlements.some((st) => st.faction === 0 && plotsUsed(s, st) < workPlots(st));
}

/** najlepszy kandydat do rozbudowy w osadzie (doradca): dostępny teraz, najniższy poziom */
export function upgradeCandidate(s: GameState, st: Settlement): Building | null {
  if (!worksRules(s, st.faction)) return null;
  return worksIn(s, st).filter((b) => !upgradeWorkError(s, b)).sort((a, b) => (a.tier ?? 1) - (b.tier ?? 1) || a.id - b.id)[0] ?? null;
}
