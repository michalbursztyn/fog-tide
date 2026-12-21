// Podsumowanie po meczu (i podgląd przebiegu w trakcie partii): wynik, ustawienia, najważniejsze
// liczby gracza, kronika z wykresem i tabelą oraz rewanż na tym samym świecie.
import { createMatch, defaultSetup, DIFFICULTY_VALUES, readSetup, setupSummary, type MatchSetup } from '../sim/setup';
import { factionSummaries, summaryText } from '../sim/summary';
import type { GameState } from '../sim/types';
import { formatTime } from '../sim/world';
import { chronicleHtml, drawChronicle } from './chronicle';
import { ico } from './kit/html';
import { buildInfo } from '../build-info';
import { PROTOCOL } from '../net/protocol';
import { network } from '../net/client';

const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** ustawienia partii; dla starszych zapisów: domyślne z trudnością odczytaną ze stanu */
export function matchSetup(s: GameState): MatchSetup {
  const known = readSetup(s);
  if (known) return known;
  const diff = DIFFICULTY_VALUES.indexOf(s.flags.difficulty ?? 0.85);
  return { ...defaultSetup(), difficulty: diff >= 0 ? diff : 1 };
}

const setupLine = (s: GameState) => (s.network ? 'multiplayer' : setupSummary(matchSetup(s)));

/** W MP koniec udziału gracza może nastąpić przed końcem całej symulacji. */
export function observationInfo(s: GameState): { button: string; status: string; detail: string } {
  if (s.network && s.network.matchEnded === false) return {
    button: 'Obserwuj dalej', status: 'Obserwujesz · partia trwa',
    detail: 'Twój udział się zakończył, ale pozostali nadal grają. Możesz obserwować bez wydawania rozkazów.',
  };
  return {
    button: 'Obejrzyj mapę', status: 'Koniec partii · czas zatrzymany',
    detail: 'Partia zakończona. Czas i walki są zatrzymane; możesz przesuwać kamerę, przybliżać i oglądać obiekty.',
  };
}

/** liczby gracza: końcowe i szczytowe z kroniki, a bez kroniki statystyki frakcji */
function cards(s: GameState): string {
  const me = factionSummaries(s).find((r) => r.id === 0);
  const st = s.factions[0].stats;
  const items: [string, string | number, string?][] = me
    ? [
        ['Ludność', me.peak.pop?.v ?? 0, `szczyt w ${formatTime(me.peak.pop?.t ?? 0)}`],
        ['Armia', me.peak.army?.v ?? 0, `szczyt w ${formatTime(me.peak.army?.t ?? 0)}`],
        ['Osady', me.peak.settlements?.v ?? 0, 'najwięcej naraz'],
        ['Pokonani wrogowie', st.kills],
        ['Utracone jednostki', st.unitsLost],
        ['Zdobyte osady', st.captured],
        ...(me.last.disc !== undefined ? [['Odkrycia', s.factions[0].discoveries.length] as [string, number]] : []),
      ]
    : [
        ['Pokonani wrogowie', st.kills],
        ['Utracone jednostki', st.unitsLost],
        ['Zdobyte osady', st.captured],
        ['Odkrycia', s.factions[0].discoveries.length],
      ];
  return `<div class="sum-cards">${items.map(([n, v, sub]) => `<div class="sum-card f-card"><b class="px-l">${v}</b><span>${n}</span>${sub ? `<small>${sub}</small>` : ''}</div>`).join('')}</div>`;
}

export function outcomeHtml(s: GameState): string {
  const o = s.outcome!;
  const solo = !s.network;
  const observation = observationInfo(s);
  return `<div class="modal f-panel f-brass summary screen-outcome ${o.win ? 'win' : 'loss'}">
    <header class="outcome-banner">${ico(o.win ? 'realm' : 'skull', 'ico-l')}<div><h1 class="title">${o.win ? 'Zwycięstwo' : 'Upadek'}</h1><p>${esc(o.reason)}</p></div></header>
    <div class="sum-meta">${ico('time')} Czas gry <b>${formatTime(s.time)}</b> · ${esc(setupLine(s))}${solo ? ` · ziarno <b>${s.seed}</b>` : ''}</div>
    <div class="screen-body"><p class="hint">${observation.detail}</p>${cards(s)}
    ${chronicleHtml(s, true) || '<p class="hint">Ta partia zaczęła się przed wprowadzeniem kroniki, więc nie ma zapisu przebiegu.</p>'}</div>
    <footer class="screen-foot"><button class="btn btn-primary btn-l" data-act="observe" data-tip="${observation.button}\n${observation.detail} Wrócisz do wyniku z paska u góry.">${ico('eye')}${observation.button}</button>
      <span class="row">${solo ? '<button class="btn" data-act="rematch" data-tip="Rewanż\nTen sam świat i te same ustawienia od początku.">Rewanż</button>' : ''}
      <button class="btn" data-act="new">Nowa gra</button>
      <button class="btn" data-act="copy-summary" data-tip="Kopiuj podsumowanie\nTekst z wynikiem, ustawieniami, liczbami i kluczowymi chwilami do schowka.">Kopiuj</button>
      <button class="btn btn-ghost" data-act="quit">Menu główne</button></span></footer></div>`;
}

/** przebieg partii w trakcie gry: tylko własne liczby i wydarzenia, bez wiedzy o rywalach */
export function progressHtml(s: GameState): string {
  const body = chronicleHtml(s, false);
  return `<div class="modal f-panel f-brass summary screen-progress">
    <header class="screen-head"><div class="sh-title">${ico('scroll', 'ico-l')}<div><h1 class="title">Przebieg partii</h1><p class="sub">Czas gry ${formatTime(s.time)} · ${esc(setupLine(s))}${s.network ? '' : ` · ziarno ${s.seed}`}</p></div></div></header>
    <div class="screen-body">${body || '<p class="hint">Kronika zapisuje stan co minutę gry. Wróć tu za chwilę.</p>'}</div>
    <footer class="screen-foot"><button class="btn" data-act="menu">Menu</button><button class="btn" data-act="copy-summary">Kopiuj raport</button><button class="btn btn-primary" data-act="resume">Wróć do gry</button></footer></div>`;
}

export function bindSummary(root: ParentNode, s: GameState, all: boolean): void {
  drawChronicle(root, s, all);
}

/** rewanż: ten sam świat, te same ustawienia i ta sama rasa gracza */
export function rematch(s: GameState): GameState {
  return createMatch(s.seed, matchSetup(s), s.factions[0].race);
}

export async function copySummary(s: GameState): Promise<boolean> {
  try {
    if(s.network)await network.refreshDiagnostics();
    const viewport=typeof window==='undefined'?'brak danych':`${window.innerWidth}×${window.innerHeight}, DPR ${window.devicePixelRatio}; widoczność ${document.visibilityState}`;
    const technical=`\n\nWersja raportu: 2; klient: ${buildInfo.revision}${buildInfo.dirty?' (robocza)':''}; budowa: ${buildInfo.builtAt||'brak danych'}; protokół: ${PROTOCOL}\nWersja klienta: ${buildInfo.revision}; ekran ${viewport}\n${s.network?network.diagnosticsText():'Sieć: nie dotyczy singleplayera.'}`;
    await navigator.clipboard.writeText(summaryText(s, setupLine(s))+technical);
    return true;
  } catch {
    return false;
  }
}
