import { worldRole } from './roles';
import { STORY_ACTIONS, storyContactError, actStoryContact, type StoryAction } from './storyContacts';
import { orderUnit } from '../units';
import { FACTIONS } from '../../content/factions';
import { spawnUnit, freeTileNear } from '../build';
import { humanIds, playerId } from '../player';
import type { GameState } from '../types';
import { canAfford, dist, log, newId, pay, passable, buildingAt } from '../world';
import { canReach } from '../regions';
import { factionRelation } from './relations';
import { amberTradeError, orderAmberTrade } from '../supply';
import { hasContact } from './known';
export { hasContact } from './known';
import { orcMountsError, orderOrcMounts } from '../herds';

export type ContactAction = 'charter' | 'delivery' | 'amber_delivery' | 'mounts' | 'ransom' | StoryAction;
export const CONTACT_ACTIONS = ['charter', 'delivery', 'amber_delivery', 'mounts', 'ransom',...STORY_ACTIONS] as const;
export const CHARTER_COST = { food: 60, ess: 10 };
export const DELIVERY_COST = { food: 50 };
export const RANSOM_COST = { food: 70, mat: 30 };
export const CHARTER_TIME = 600;
export const DELIVERY_AMOUNT = 80;

function departure(s: GameState, home: {x:number;y:number;faction:number}): [number,number] | null {
  // Wyjazd od frontu: wóz jest widoczny, zamiast powstawać pod sprite'em siedziby.
  for(const dy of [3,2,4])for(const dx of [0,-1,1,-2,2]) {
    const x=home.x+dx,y=home.y+dy;
    if(passable(s,x,y)&&!buildingAt(s,x,y)&&canReach(s,home.faction,false,x,y,home.x,home.y))return [x,y];
  }
  return freeTileNear(s,home.x,home.y,3);
}


export function contactError(s: GameState, target: number, action: ContactAction, settlementId?: number): string | null {
  const actor = playerId(s), f = s.factions[target], me = s.factions[actor];
  if (!f?.alive || !f.ai || !me?.alive || s.outcome) return 'Kontakt jest niedostępny.';
  if (!hasContact(s, actor, target)) return 'Najpierw odkryj siedzibę tej frakcji.';
  if (action === 'amber_delivery') return amberTradeError(s, actor, target, settlementId ?? 0);
  if (action === 'mounts') return orcMountsError(s, actor, target, settlementId ?? 0);
  if((STORY_ACTIONS as readonly string[]).includes(action))return storyContactError(s,target,action as StoryAction,settlementId);
  const rel = factionRelation(s, actor, target);
  if (action === 'ransom') {
    if (FACTIONS[f.defId].ai?.mode !== 'raider' || rel !== 'war') return 'Okup można uzgodnić z wrogimi łupieżcami.';
    return canAfford(me, RANSOM_COST) ? null : 'Okup wymaga 70 żywności i 30 materiałów.';
  }
  if (FACTIONS[f.defId].ai?.mode !== 'merchant') return 'Ta frakcja nie oferuje takich umów.';
  if (rel === 'war') return 'Najpierw zakończ wojnę z klanem.';
  if (action === 'charter') {
    if ((f.flags[`charter.${actor}`] ?? 0) > s.time) return 'Przymierze kupieckie już obowiązuje.';
    return canAfford(me, CHARTER_COST) ? null : 'Umowa wymaga 60 żywności i 10 Esencji.';
  }
  if ((f.flags[`charter.${actor}`] ?? 0) <= s.time) return 'Najpierw zawrzyj przymierze kupieckie.';
  if (s.deliveries?.some(d => d.customer === actor && d.supplier === target && d.status === 'travelling')) return 'Poprzedni transport jest jeszcze w drodze.';
  if ((f.flags[`deliveryAt.${actor}`] ?? 0) > s.time) return 'Klan przygotowuje następny transport.';
  const home = s.settlements.find(st => st.faction === target && st.isCapital);
  const dest = s.settlements.find(st => st.id === settlementId && st.faction === actor);
  if (!home || !dest) return 'Wybierz własną osadę jako miejsce dostawy.';
  if (!s.network && !canReach(s, target, false, home.x, home.y, dest.x, dest.y)) return 'Brak przejezdnej drogi do tej osady.';
  if (!s.network && !departure(s, home)) return 'Wyjazd z siedziby jest zablokowany.';
  if ((s.network && f.flags.deliveryReady === 0) || (!s.network && f.res.mat < DELIVERY_AMOUNT)) return 'Klan nie ma jeszcze 80 materiałów na dostawę.';
  return canAfford(me, DELIVERY_COST) ? null : 'Transport kosztuje 50 żywności.';
}

export function actContact(s: GameState, target: number, action: ContactAction, settlementId?: number): string | null {
  const error = contactError(s, target, action, settlementId);
  if (error) return error;
  if (action === 'amber_delivery') return orderAmberTrade(s, playerId(s), target, settlementId ?? 0);
  if (action === 'mounts') return orderOrcMounts(s, playerId(s), target, settlementId ?? 0);
  if((STORY_ACTIONS as readonly string[]).includes(action))return actStoryContact(s,target,action as StoryAction,settlementId);
  const actor = playerId(s), f = s.factions[target], me = s.factions[actor];
  if (action === 'ransom') {
    pay(me, RANSOM_COST); f.res.food += RANSOM_COST.food; f.res.mat += RANSOM_COST.mat;
    f.truce[actor] = me.truce[target] = s.time + 360;
    log(s, 'Łupieżcy przyjęli okup. Przez 6 minut nie zaatakują twoich ziem.', 'good', undefined, undefined, true, [actor]);
  } else if (action === 'charter') {
    pay(me, CHARTER_COST); f.res.food += CHARTER_COST.food; f.res.ess += CHARTER_COST.ess;
    f.flags[`charter.${actor}`] = s.time + CHARTER_TIME;
    log(s, 'Kamienny Próg zawarł z tobą przymierze kupieckie na 10 minut. Możesz zamawiać dostawy do swoich osad.', 'good', undefined, undefined, true, [actor]);
  } else {
    const home = s.settlements.find(st => st.faction === target && st.isCapital)!;
    const dest = s.settlements.find(st => st.id === settlementId && st.faction === actor)!;
    const pos = departure(s, home)!;
    const u = spawnUnit(s, 'dwarf_caravan', target, pos[0] + 0.5, pos[1] + 0.5);
    orderUnit(s, u, { kind: 'move', x: dest.x, y: dest.y + 1 }); u.stance = 'defensive';
    pay(me, DELIVERY_COST); f.res.food += DELIVERY_COST.food; f.res.mat -= DELIVERY_AMOUNT;
    f.flags[`deliveryAt.${actor}`] = s.time + 90;
    (s.deliveries ??= []).push({ id: newId(s), supplier: target, customer: actor, unitId: u.id, settlementId: dest.id, amount: DELIVERY_AMOUNT, status: 'travelling', startedAt: s.time });
    log(s, `Wóz z 80 materiałami wyruszył do osady ${dest.name}. Odszukaj go przy siedzibie klanu i eskortuj wojskiem.`, 'good', undefined, undefined, true, [actor]);
  }
  return null;
}

/** Kontakt nie zatrzymuje świata; powiadomienie otrzymuje tylko gracz, który odkrył siedzibę. */
export function contactsTick(s: GameState): void {
  if (!s.flags.worldFactions) return;
  for (const actor of humanIds(s)) {
    for (const f of s.factions) {
      if (!f.ai || !worldRole(s,f.id) || !hasContact(s, actor, f.id)) continue;
      const key = `contact.${f.id}`, flags = s.factions[actor].flags;
      if (flags[key]) continue;
      flags[key] = 1;
      const text:Record<string,string>={raider:'Straże Popielnego Kła ostrzegają: te ziemie należą do łupieżców. W Kontaktach możesz uzgodnić okup.',merchant:'Wysłannik Kamiennego Progu zaprasza do rozmów. W Kontaktach zawrzesz przymierze i zamówisz dostawy.',warden:'Strażnicy Starego Boru witają przybysza. Wyrąb drzew w ich gaju wywołuje ostrzeżenie, a dalszy wyrąb wojnę. W Kontaktach uzgodnisz przejście i wynajmiesz przewodnika.',pilgrim:'Szklani Pielgrzymi zapraszają do umowy. W Kontaktach zamówisz pielgrzymkę i obrzęd ochrony przed mgłą.',mycelium:'Odkryto siedzibę Grzybni. Niszczenie Ognisk Zarodni wygasza miejscowy rozrost. Pieśń Zarodników otwiera możliwość symbiozy w Kontaktach.'};
      log(s,text[worldRole(s,f.id)!],'info',undefined,undefined,true,[actor]);
    }
  }
  for (const d of s.deliveries ?? []) {
    // bursztyn i wierzchowce mają własne rozliczenie (sim/supply, sim/herds)
    if (d.cargo || d.status !== 'travelling') continue;
    const u = s.units.find(u => u.id === d.unitId && u.hp > 0);
    const dest = s.settlements.find(st => st.id === d.settlementId && st.faction === d.customer);
    if (!u || !dest || factionRelation(s, d.supplier, d.customer) === 'war' || s.time - d.startedAt > 600) {
      d.status = 'lost'; d.endedAt = s.time; if (u) u.hp = 0;
      log(s, 'Transport Kamiennego Progu przepadł. Klan nie zwraca zapłaty za utracony ładunek.', 'bad', undefined, undefined, true, [d.customer]);
    } else if (dist(u.x, u.y, dest.x + 0.5, dest.y + 0.5) <= 2.5) {
      s.factions[d.customer].res.mat += d.amount; d.status = 'delivered'; d.endedAt = s.time; u.hp = 0;
      log(s, `Dostawa dotarła do osady ${dest.name}: +${d.amount} materiałów.`, 'good', dest.x, dest.y, true, [d.customer]);
    } else if (!u.order) orderUnit(s, u, { kind: 'move', x: dest.x, y: dest.y + 1 });
  }
  // Historia ostatnich dostaw, bez nieograniczonego wzrostu zapisu.
  s.deliveries = (s.deliveries ?? []).filter(d => d.status === 'travelling' || d.status === 'preparing' || s.time - (d.endedAt ?? s.time) < 900);
}
