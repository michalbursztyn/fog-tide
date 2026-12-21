import { actContact, CONTACT_ACTIONS, hasContact, type ContactAction } from '../src/sim/factions/contacts';
import { BUILDINGS, BUILD_MENU } from '../src/content/buildings';
import { DISCOVERIES, DISCOVERY_ORDER } from '../src/content/discoveries';
import { UNITS } from '../src/content/units';
import { SPEC_LIST } from '../src/content/specs';
import * as commands from '../src/sim/commands';
import { surrender } from '../src/sim/units';
import { garrisonOf, isStronghold, manned } from '../src/sim/strongholds';
import { castRitual, ritualError } from '../src/sim/rituals';
import { declareWar, demandTribute, giveGift, proposePeace, proposeTruce, relation, setTruce } from '../src/sim/diplomacy';
import { resolveEvent } from '../src/sim/events';
import { exploredFor, humanIds, withPlayer } from '../src/sim/player';
import type { Building, GameState, Settlement, Unit } from '../src/sim/types';
import { derived, hostile, inMap, log } from '../src/sim/world';
import { isCommandKind, unhandledCommand } from '../src/contracts/commands';

/** największy oddział w jednym rozkazie (dawniej 100: większa armia nie słuchała rozkazów) */
export const MAX_ORDER_UNITS = 600;

export interface Offer { id: number; from: number; to: number; kind: 'truce' | 'peace' | 'tribute'; expires: number }
export interface ActionContext { offers: Offer[]; nextOffer: number }
export function applyAction(s: GameState, actor: number, value: unknown, context: ActionContext): string {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Nieprawidłowy rozkaz');
  const c = value as Record<string, unknown>;
  if (!s.factions[actor]?.alive || s.outcome) throw Error('Twoja rozgrywka zakończyła się');
  const id = (v: unknown): number => { if (!Number.isSafeInteger(v) || Number(v) < 1) throw Error('Nieprawidłowy identyfikator'); return Number(v); };
  const text = (v: unknown): string => { if (typeof v !== 'string' || v.length > 40) throw Error('Nieprawidłowa wartość'); return v; };
  const point = (integer = false): [number, number] => {
    if (typeof c.x !== 'number' || typeof c.y !== 'number' || !Number.isFinite(c.x) || !Number.isFinite(c.y) || !inMap(s, c.x, c.y) || (integer && (!Number.isInteger(c.x) || !Number.isInteger(c.y)))) throw Error('Nieprawidłowe miejsce');
    return [c.x, c.y];
  };
  const own = <T extends { id: number; faction: number }>(entities: T[], value: unknown): T => {
    const entity = entities.find(e => e.id === id(value) && e.faction === actor);
    if (!entity) throw Error('Nieprawidłowy cel rozkazu');
    return entity;
  };
  const units = (): Unit[] => {
    if (!Array.isArray(c.units) || !c.units.length || c.units.length > MAX_ORDER_UNITS) throw Error('Nieprawidłowy oddział');
    if (new Set(c.units).size !== c.units.length) throw Error('Powtórzone jednostki');
    const mine = new Map<number, Unit>();
    for (const u of s.units) if (u.faction === actor) mine.set(u.id, u);
    return c.units.map(v => { const u = mine.get(id(v)); if (!u) throw Error('Nieprawidłowy cel rozkazu'); return u; });
  };
  const st = (): Settlement => own(s.settlements, c.id);
  const visible = (x: number, y: number): boolean => !!derived(s).visions[actor]?.[Math.floor(y) * s.map.w + Math.floor(x)];
  const known = (x: number, y: number): boolean => !!exploredFor(s, actor)[Math.floor(y) * s.map.w + Math.floor(x)];
  return withPlayer(s, actor, () => {
    let error: string | null = null;
    const kind = c.kind;
    if (!isCommandKind(kind)) throw Error('Nieznany rozkaz');
    switch (kind) {
      case 'move': { const p = point(); commands.cmdMove(s, units(), ...p, c.attackMove === true); break; }
      case 'escort': error = commands.cmdEscort(s, units(), id(c.targetId)); break;
      case 'attack': {
        const targets = [...s.units, ...s.buildings, ...s.settlements, ...s.sites];
        const target = targets.find(t => t.id === id(c.targetId));
        if (!target || !visible(target.x, target.y) || ('faction' in target && !hostile(s, actor, target.faction))) throw Error('Nieprawidłowy cel rozkazu');
        // Strażnicę atakuje się tylko wtedy, gdy obsadza ją wróg (ruiny i własnej nie ma czego kruszyć)
        if ('visited' in target && isStronghold(target) && !(manned(target) && hostile(s, actor, garrisonOf(target)))) throw Error('Nieprawidłowy cel rozkazu');
        commands.cmdAttack(s, units(), target.id); break;
      }
      case 'visit': {
        const site = s.sites.find(t => t.id === id(c.siteId));
        if (!site || !known(site.x, site.y)) throw Error('Nieprawidłowy cel rozkazu');
        commands.cmdVisit(s, units(), site.id); break;
      }
      case 'found': { const p = point(true); if (!known(...p)) throw Error('Najpierw zbadaj to miejsce'); error = commands.cmdFound(s, own(s.units, c.id), ...p); break; }
      case 'stop': commands.cmdStop(s, units()); break;
      case 'stance': {
        if (c.stance !== 'aggressive' && c.stance !== 'defensive') throw Error('Nieprawidłowa postawa');
        commands.cmdStance(units(), c.stance); break;
      }
      case 'rally': commands.cmdRally(st(), ...point(), s); break;
      case 'focus': {
        if (c.focus !== null && !['food', 'mat', 'ess', 'ore'].includes(String(c.focus))) throw Error('Nieprawidłowy priorytet');
        commands.cmdFocus(st(), c.focus as 'food' | 'mat' | 'ess' | 'ore' | null, s); break;
      }
      case 'upgrade': {
        const spec=c.spec===undefined?undefined:text(c.spec);
        if(spec!==undefined&&!SPEC_LIST.some(s=>s.id===spec))throw Error('Nieznana specjalizacja');
        error=commands.cmdUpgrade(s,st(),spec);break;
      }
      case 'chooseSpec': {
        const spec=text(c.spec);if(!SPEC_LIST.some(s=>s.id===spec))throw Error('Nieznana specjalizacja');
        error=commands.cmdChooseSpec(s,st(),spec);break;
      }
      case 'build': {
        const type = text(c.type), p = point(true);
        if (!BUILD_MENU.includes(type) || !BUILDINGS[type] || !known(...p)) throw Error('Nieprawidłowe miejsce lub budynek');
        error = commands.cmdBuild(s, type, ...p); break;
      }
      case 'buildLine': {
        const type = text(c.type), p = point(true);
        const x0 = c.x0, y0 = c.y0;
        if (typeof x0 !== 'number' || typeof y0 !== 'number' || !Number.isInteger(x0) || !Number.isInteger(y0) || !inMap(s, x0, y0)) throw Error('Nieprawidłowe miejsce');
        if (!BUILD_MENU.includes(type) || !BUILDINGS[type]?.line || !known(x0, y0) || !known(...p)) throw Error('Nieprawidłowe miejsce lub budynek');
        error = commands.cmdBuildLine(s, type, x0, y0, ...p); break;
      }
      case 'demolish': commands.cmdDemolish(s, own<Building>(s.buildings, c.id)); break;
      case 'upgradeWork': error = commands.cmdUpgradeWork(s, own<Building>(s.buildings, c.id)); break;
      case 'train': { const type = text(c.type); if (!UNITS[type]) throw Error('Nieprawidłowa jednostka'); error = commands.cmdTrain(s, st(), type); break; }
      case 'extractAmber': error = commands.cmdExtractAmber(s, id(c.siteId), id(c.settlementId)); break;
      case 'fitCore': error = commands.cmdFitCore(s, id(c.unitId)); break;
      case 'herd': {
        const op = text(c.op);
        const flag = (v: unknown): boolean => { if (typeof v !== 'boolean') throw Error('Nieprawidłowa wartość'); return v; };
        let change: commands.HerdChange;
        if (op === 'capture') change = { op, siteId: id(c.siteId), stableId: own<Building>(s.buildings, c.stableId).id, ...(c.repeat === undefined ? {} : { repeat: flag(c.repeat) }) };
        else if (op === 'standing') change = { op, siteId: id(c.siteId), stableId: c.stableId === null || c.stableId === undefined ? null : own<Building>(s.buildings, c.stableId).id };
        else if (op === 'breed' || op === 'forward') change = { op, id: own<Building>(s.buildings, c.id).id, on: flag(c.on) };
        else throw Error('Nieznane polecenie hodowli');
        error = commands.cmdHerd(s, change); break;
      }
      case 'cancel': {
        if (!Number.isInteger(c.index) || Number(c.index) < 0 || Number(c.index) > 4) throw Error('Nieprawidłowa kolejka');
        commands.cmdCancelTraining(s, st(), Number(c.index)); break;
      }
      case 'plan': {
        const op = text(c.op);
        const change = { ...c, op } as unknown as commands.PlanChange;
        if (op === 'order' || op === 'keep') { const unit = text(c.unit); if (!UNITS[unit] || !Number.isInteger(c.delta)) throw Error('Nieprawidłowa zmiana planu'); }
        if (op === 'settlement') { st(); if (typeof c.on !== 'boolean') throw Error('Nieprawidłowa zmiana planu'); }
        if (op === 'rally') point();
        error = commands.planError(s, change) ?? commands.cmdPlan(s, change);
        break;
      }
      case 'research': {
        const discovery = text(c.id);
        if (!DISCOVERIES[discovery] || !DISCOVERY_ORDER.includes(discovery)) throw Error('Nieprawidłowe odkrycie');
        error = commands.cmdResearch(s, discovery); break;
      }
      case 'event': {
        const ev = s.events.find(e => e.id === id(c.id) && (e.faction ?? 0) === actor);
        if (!ev || !Number.isInteger(c.choice) || Number(c.choice) < 0 || Number(c.choice) > 12) throw Error('Nieprawidłowa decyzja');
        const result = resolveEvent(s, ev.id, Number(c.choice));
        if (!result) throw Error('Ten wybór jest teraz niedostępny');
        return result;
      }
      case 'contact': {
        if (typeof c.faction !== 'number' || !Number.isInteger(c.faction) || typeof c.action !== 'string' || !(CONTACT_ACTIONS as readonly string[]).includes(c.action)) throw Error('Nieprawidłowa rozmowa');
        if (c.settlementId !== undefined) id(c.settlementId);
        const error = actContact(s, c.faction, c.action as ContactAction, c.settlementId as number | undefined);
        if (error) throw Error(error);
        break;
      }
      case 'diplo': {
        if(typeof c.faction!=='number')throw Error('Nieprawidłowa propozycja');
        const target = c.faction, kind = text(c.action);
        if (s.flags.worldFactions && s.factions[target]?.ai && !hasContact(s, actor, target)) throw Error('Najpierw odkryj siedzibę tej frakcji');
        if (!Number.isInteger(target) || target === actor || !s.factions[target]?.alive || target === 3 || !['truce','peace','tribute','war','food','mat','ess'].includes(kind)) throw Error('Nieprawidłowa propozycja');
        if (humanIds(s).includes(target) && ['truce','peace','tribute'].includes(kind)) {
          if(kind==='truce'&&relation(s,actor,target)!=='war')throw Error('Nie toczycie wojny');
          if(kind==='peace'&&relation(s,actor,target)!=='truce')throw Error('Pokój można zawrzeć tylko w czasie rozejmu');
          if (context.offers.some(o => o.from === actor && o.to === target && o.expires>s.time)) throw Error('Najpierw poczekaj na odpowiedź');
          context.offers.push({ id: context.nextOffer++, from: actor, to: target, kind: kind as Offer['kind'], expires: s.time + 90 });
          return 'Propozycja została wysłana';
        }
        const result = kind === 'war' ? declareWar(s,target) : kind === 'truce' ? proposeTruce(s,target) : kind === 'peace' ? proposePeace(s,target) : kind === 'tribute' ? demandTribute(s,target) : giveGift(s,target,kind as 'food');
        if (!result.ok) throw Error(result.text);
        return result.text;
      }
      case 'offer': {
        const offer = context.offers.find(o => o.id === id(c.id) && o.to === actor && o.expires > s.time);
        if (!offer || typeof c.accept !== 'boolean'||!s.factions[offer.from].alive) throw Error('Nieaktualna propozycja');
        if(c.accept&&offer.kind==='peace'&&relation(s,actor,offer.from)!=='truce')throw Error('Rozejm już nie obowiązuje');
        context.offers.splice(context.offers.indexOf(offer), 1);
        if (c.accept) {
          if (offer.kind === 'truce') setTruce(s, actor, offer.from, 300);
          if (offer.kind === 'peace') { s.factions[actor].peace[offer.from] = true; s.factions[offer.from].peace[actor] = true; }
          if (offer.kind === 'tribute') {
            for(const resource of ['mat','ess'] as const){const amount=Math.floor(s.factions[actor].res[resource]*.2);
              s.factions[actor].res[resource]-=amount;s.factions[offer.from].res[resource]+=amount;}
          }
        }
        log(s, c.accept ? 'Propozycja dyplomatyczna przyjęta.' : 'Propozycja dyplomatyczna odrzucona.', 'info', undefined, undefined, true, [actor, offer.from]);
        break;
      }
      case 'ritual': {
        const ritual = text(c.id);
        const rx = typeof c.x === 'number' ? c.x : undefined, ry = typeof c.y === 'number' ? c.y : undefined;
        error = ritualError(s, actor, ritual, rx, ry);
        if (!error) castRitual(s, actor, ritual, rx, ry);
        break;
      }
      case 'surrender': {
        if (c.confirm !== true) throw Error('Potwierdź poddanie');
        surrender(s, actor);
        break;
      }
      default: return unhandledCommand(kind);
    }
    if (error) throw Error(error);
    return '';
  });
}
