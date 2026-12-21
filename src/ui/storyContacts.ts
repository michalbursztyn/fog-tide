// Warunki współpracy Elfów, Szklanych i Grzybni jako karty ofert: koszt z danych umów (STORY_COSTS),
// skutek, trwający stan i działanie. Teksty mówią, co gracz dostaje, bez powtarzania mechaniki w akapitach.
import type { GameState, Faction } from '../sim/types';
import { formatTime } from '../sim/world';
import { worldRole } from '../sim/factions/roles';
import { STORY_COSTS } from '../sim/factions/storyContacts';
import type { ContactAction } from '../sim/factions/contacts';
import { esc } from './kit/html';
import { shipState, type ContactTerms } from './contacts';

type Button = (action: ContactAction, label: string, dest?: number) => string;

export function storyContactTerms(s: GameState, f: Faction, btn: Button): ContactTerms | null {
  const role = worldRole(s, f.id), left = (prefix: string) => (f.flags[prefix + '0'] ?? 0) - s.time;
  const timer = (seconds: number) => (seconds > 0 ? formatTime(seconds) : '');
  const towns = s.settlements.filter((st) => st.faction === 0);
  if (role === 'warden') {
    const guide = s.factionStories?.guides.find((g) => g.customer === 0 && g.supplier === f.id && g.until > s.time);
    const warning = left('forestWarn.');
    return {
      law: { title: 'Prawo Starego Boru', text: 'Przez otwarty las przejdziesz swobodnie. Wyrąb w elfim borze wywoła ostrzeżenie, a dalszy wyrąb oznacza wojnę. Umowa nie daje prawa niszczenia drzew.', alert: warning > 0 ? `Zatrzymaj wyrąb: ${formatTime(warning)}` : '' },
      offers: [
        { title: 'Przejście', icon: 'gate', cost: STORY_COSTS.passage, gives: '10 minut przejścia przez elfie bramy i dostęp do przewodnika.', active: timer(left('passage.')) && `Przejście otwarte: ${timer(left('passage.'))}`, actions: left('passage.') > 0 ? '' : btn('passage', 'Uzgodnij przejście') },
        { title: 'Przewodnik', icon: 'eye', cost: STORY_COSTS.guide, gives: 'Przez 8 minut dowodzisz elfim zwiadowcą: widzi 9 pól, ze wzgórz 11. Odbierz go przy siedzibie.', active: guide ? `Służba przewodnika: ${formatTime(guide.until - s.time)}` : '', actions: guide ? '' : btn('guide', 'Wynajmij przewodnika') },
        { title: 'Zadośćuczynienie', icon: 'scroll', cost: STORY_COSTS.atonement, gives: 'Naprawia zaufanie po konflikcie o bór.', actions: btn('atonement', 'Przekaż zadośćuczynienie') },
      ],
      moving: [],
    };
  }
  if (role === 'pilgrim') {
    const journeys = (s.factionStories?.pilgrimages ?? []).filter((p) => p.customer === 0 && p.supplier === f.id).slice(-3);
    const pact = left('pilgrimPact.');
    return {
      offers: [
        { title: 'Umowa pielgrzymia', icon: 'scroll', cost: STORY_COSTS.pilgrim_pact, gives: '10 minut współpracy i przejścia przez szklane bramy.', active: timer(pact) && `Umowa: ${timer(pact)}`, actions: pact > 0 ? '' : btn('pilgrim_pact', 'Zawrzyj umowę') },
        { title: 'Pielgrzymka do osady', icon: 'glass', cost: STORY_COSTS.pilgrimage, gives: 'Relikwiarz wędruje do wybranej osady. Po 30-sekundowym obrzędzie mgła ustępuje w promieniu 7 pól na 3 minuty.', note: 'Eskortuj relikwiarz i osłaniaj obrzęd; zniszczona pielgrzymka nie daje ochrony. Kolejna najwcześniej po 10 minutach, droga musi być przejezdna.', actions: pact > 0 ? towns.map((st) => btn('pilgrimage', `Zaproś do ${st.name}`, st.id)).join('') : '<p class="hint">Najpierw umowa pielgrzymia.</p>' },
        { title: 'Zadośćuczynienie', icon: 'scroll', cost: STORY_COSTS.atonement, gives: 'Naprawia zaufanie po konflikcie.', actions: btn('atonement', 'Przekaż zadośćuczynienie') },
      ],
      moving: journeys.map((p) => `<p class="contact-shipment ${p.status}">${shipState(p.status, ({ travelling: 'W drodze', ritual: 'Obrzęd trwa', completed: 'Ochrona udzielona', lost: 'Pielgrzymka utracona' })[p.status])} · ${esc(s.settlements.find((st) => st.id === p.settlementId)?.name ?? 'dawna osada')}${p.status === 'ritual' ? ` · ${formatTime(Math.max(0, (p.ritualAt ?? s.time) - s.time))}` : ''}</p>`),
    };
  }
  if (role === 'mycelium') return {
    law: { title: 'Ogniska i rozrost', text: `Ogniska Zarodni rodzą obrońców i zarastają wolną ziemię do 3 pól. Zniszczone nie odrastają. Czynnych źródeł: ${f.flags.nestsAlive ?? 'nieznana liczba'}. Grzybnia rozumie cię dopiero po poznaniu Pieśni Zarodników w Szepczącym Kręgu.`, alert: '' },
    offers: [
      { title: 'Symbioza', icon: 'spore', cost: STORY_COSTS.spore_pact, gives: '10 minut współpracy z Grzybnią.', active: timer(left('sporePact.')) && `Symbioza: ${timer(left('sporePact.'))}`, actions: left('sporePact.') > 0 ? '' : btn('spore_pact', 'Uzgodnij symbiozę') },
      { title: 'Wymiana plonów', icon: 'ess', cost: STORY_COSTS.spore_exchange, gives: '20 Esencji z zapasów Grzybni. Kolejna porcja dojrzewa 3 minuty.', actions: btn('spore_exchange', 'Wymień plony') },
    ],
    moving: [],
  };
  return null;
}
