// Ekran nowej gry: ustawienia partii w jednym oknie, każda opcja z krótkim dymkiem.
import { DEFAULT_RACE, isPlayerRace, type RaceId } from '../content/races';
import { createMatch, normalizeSetup, seedFrom, SETUP, type MatchSetup, type SetupKey } from '../sim/setup';
import type { GameState } from '../sim/types';

const KEY = 'przyplyw.setup';
const RACE_KEY = 'przyplyw.race';

/** ostatnio wybrana rasa gracza (wygoda: zapamiętana w przeglądarce) */
export function lastRace(): RaceId { return DEFAULT_RACE; }

const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** ostatnio wybrane ustawienia (wygoda: zapamiętane w przeglądarce) */
export function lastSetup(): MatchSetup {
  try {
    return normalizeSetup(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return normalizeSetup(null);
  }
}

function remember(setup: MatchSetup): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(setup));
  } catch {
    /* prywatne okno: bez zapamiętywania */
  }
}

/** races: karta ludu gracza (ui/races.ts) obok ustawień partii; start zawsze widoczny */
export function newGameHtml(setup: MatchSetup, races = ''): string {
  const rows = setupRows(setup);
  return `<div class="modal f-panel f-brass newgame screen-newgame">
    <header class="screen-head"><div class="sh-title"><span class="ico ico-l ico-house"></span><div><h1 class="title">Nowa gra</h1><p class="sub">Najedź na opcję, żeby zobaczyć, co zmienia</p></div></div></header>
    <div class="ng-grid">
      <section class="ng-setup"><div class="sec">Ustawienia partii</div><div class="setup">${rows}</div>
        <div class="setup-row"><span class="setup-title">Ziarno świata</span><input id="seed" class="seed field-input" placeholder="puste = losowy świat; liczba lub słowo" maxlength="40"></div>
        <p class="hint setup-hint">To samo ziarno z tymi samymi ustawieniami daje ten sam świat.</p></section>
      <aside class="ng-side">${races ? `<div class="sec">Twój lud</div>${races}` : ''}</aside>
    </div>
    <footer class="screen-foot"><button class="btn btn-ghost" data-act="back">Wróć</button><button class="btn btn-primary btn-l" data-act="start">Rozpocznij partię</button></footer></div>`;
}

export function setupRows(setup:MatchSetup):string {
  return SETUP.map(
    (g) => `<div class="setup-row"><span class="setup-title">${g.title}</span><div class="opts seg">${g.options
      .map((o, i) => `<button class="btn btn-s ${setup[g.key] === i ? 'on' : ''}" data-act="setup" data-k="${g.key}" data-i="${i}" data-tip="${esc(`${o.name}
${o.tip}`)}">${o.name}</button>`)
      .join('')}</div></div>`,
  ).join('');

}

/** kliknięcie karty rasy: podświetla wybór w otwartym oknie */
export function pickRace(root: ParentNode, target: HTMLElement): void {
  for (const b of root.querySelectorAll<HTMLElement>('[data-act="race"]')) {
    b.classList.toggle('on', b === target);
    b.querySelector('.race-mine')?.remove();
  }
  target.insertAdjacentHTML('beforeend', '<span class="race-mine">Twój wybór</span>');
}

/** kliknięcie opcji: podświetla wybór w otwartym oknie i go zapamiętuje */
export function pickOption(root: ParentNode, target: HTMLElement): void {
  const k = target.dataset.k as SetupKey;
  for (const b of root.querySelectorAll<HTMLElement>(`[data-act="setup"][data-k="${k}"]`)) b.classList.toggle('on', b === target);
}

/** odczytuje ustawienia z okna i tworzy świat */
export function startFromScreen(root: ParentNode): GameState {
  const setup = normalizeSetup(null);
  for (const b of root.querySelectorAll<HTMLElement>('[data-act="setup"].on')) setup[b.dataset.k as SetupKey] = Number(b.dataset.i);
  remember(setup);
  const picked = root.querySelector<HTMLElement>('[data-act="race"].on')?.dataset.race;
  const race = isPlayerRace(picked) ? picked : lastRace();
  try {
    localStorage.setItem(RACE_KEY, race);
  } catch {
    /* prywatne okno: bez zapamiętywania */
  }
  const text = (root.querySelector('#seed') as HTMLInputElement | null)?.value.trim() ?? '';
  const seed = text ? seedFrom(text) : (Math.random() * 1e9) | 0;
  return createMatch(seed, setup, race);
}
