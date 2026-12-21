import { factionRelation, type Relation } from './factions/relations';
export type { Relation } from './factions/relations';
import { playerId, isHuman, humanIds } from './player';
import { queueEvent } from './events';
// Dyplomacja: nastawienie frakcji, rozejmy, pokój, dary, trybut i sojusze z rozsądku.
import { BEAST_FACTION, FACTIONS } from '../content/factions';
import { UNITS } from '../content/units';
import { rand } from './rng';
import type { Faction, FactionId, GameState } from './types';
import { canAfford, dist, log, newId, pay } from './world';

/** bazowe nastawienie, do którego wraca opinia z czasem */
const BASE: Record<string, number> = { spore: -30, glass: -5, kin: 0 };

export const TRUCE_TIME = 300;

export function opinion(s: GameState, of: FactionId, toward: FactionId): number {
  const f = s.factions[of];
  return f.opinion[toward] ?? BASE[f.defId] ?? 0;
}

export function changeOpinion(s: GameState, of: FactionId, toward: FactionId, delta: number): void {
  const f = s.factions[of];
  if (!f || of === toward || of === BEAST_FACTION) return;
  f.opinion[toward] = Math.max(-100, Math.min(100, opinion(s, of, toward) + delta));
}

export function opinionWord(v: number): string {
  return v > 45 ? 'przyjazne' : v > 15 ? 'życzliwe' : v > -20 ? 'obojętne' : v > -55 ? 'nieufne' : 'wrogie';
}

/** siła militarna: zdrowie i obrażenia wojska plus garnizony */
export function power(s: GameState, f: FactionId): number {
  let p = 0;
  for (const u of s.units) {
    if (u.faction !== f) continue;
    const d = UNITS[u.type];
    if (!d.dmg) continue;
    p += (d.hp / 40 + d.dmg / 3) * (0.4 + 0.6 * (u.hp / d.hp));
  }
  for (const st of s.settlements) if (st.faction === f) p += st.garrison / 50;
  return p;
}

/** wynik ogólny: do wykrywania lidera, przeciw któremu inni się jednoczą */
export function score(s: GameState, f: FactionId): number {
  let sc = power(s, f);
  for (const st of s.settlements) if (st.faction === f) sc += 6 + st.pop * 0.4;
  return sc;
}


export function relation(s: GameState, a: FactionId, b: FactionId): Relation {
  return factionRelation(s, a, b);
}

export function setTruce(s: GameState, a: FactionId, b: FactionId, seconds: number): void {
  const until = s.time + seconds;
  s.factions[a].truce[b] = Math.max(s.factions[a].truce[b] ?? 0, until);
  s.factions[b].truce[a] = Math.max(s.factions[b].truce[a] ?? 0, until);
  // wojska wracają z wypraw przeciw nowemu partnerowi
  for (const [x, y] of [
    [a, b],
    [b, a],
  ]) {
    const ai = s.factions[x].ai;
    if (ai?.expedition) {
      const t = s.settlements.find((st) => st.id === ai.expedition!.targetId);
      if (t && t.faction === y) recallExpedition(s, x);
    }
  }
}

export function recallExpedition(s: GameState, f: FactionId): void {
  const ai = s.factions[f].ai;
  if (!ai?.expedition) return;
  const home = s.settlements.find((st) => st.faction === f && st.isCapital) ?? s.settlements.find((st) => st.faction === f);
  for (const u of s.units) {
    if (!ai.expedition.units.includes(u.id) || !home) continue;
    u.order = { kind: 'move', x: home.x, y: home.y + 2 };
    u.autoTarget = null;
    u.path = [];
    u.pathIdx = 0;
    u.guardX = home.x + 0.5;
    u.guardY = home.y + 2.5;
  }
  ai.expedition = null;
  ai.targetSettlementId = null;
}

/** czy z tą frakcją w ogóle da się rozmawiać */
export function canTalk(s: GameState, f: FactionId): boolean {
  const def = FACTIONS[s.factions[f].defId];
  if (def.id === 'spore') return !!s.factions[playerId(s)].flags.sporesong;
  return true;
}

/** strach: jak bardzo frakcja boi się gracza (-1..1.5) */
function fear(s: GameState, f: FactionId): number {
  const mine = power(s, f) + 1;
  const theirs = power(s, playerId(s)) + 1;
  return Math.max(-1, Math.min(1.5, theirs / mine - 1));
}

function willingness(s: GameState, f: FactionId): number {
  const busy = s.factions.some((o) => o.id !== f && o.id !== playerId(s) && o.id !== BEAST_FACTION && o.alive && relation(s, f, o.id) === 'war') ? 12 : 0;
  return opinion(s, f, playerId(s)) + fear(s, f) * 35 + busy;
}

export interface DiploResult {
  ok: boolean;
  text: string;
}

function cooldown(s: GameState, f: FactionId): string | null {
  const until = s.factions[f].diploCooldown[playerId(s)] ?? 0;
  if (until > s.time) return `Posłowie wrócą z odpowiedzią dopiero za ${Math.ceil(until - s.time)} s.`;
  return null;
}

export function proposeTruce(s: GameState, f: FactionId): DiploResult {
  const fac = s.factions[f];
  if (!canTalk(s, f)) return { ok: false, text: 'Grzybnia nie rozumie słów.' };
  if (relation(s, playerId(s), f) !== 'war') return { ok: false, text: 'Nie toczycie wojny.' };
  const cd = cooldown(s, f);
  if (cd) return { ok: false, text: cd };
  if (willingness(s, f) > 5) {
    setTruce(s, playerId(s), f, TRUCE_TIME);
    changeOpinion(s, f, playerId(s), 5);
    log(s, `${fac.name} przyjmują rozejm na 5 minut.`, 'good', undefined, undefined, true);
    return { ok: true, text: 'Rozejm przyjęty.' };
  }
  fac.diploCooldown[playerId(s)] = s.time + 90;
  changeOpinion(s, f, playerId(s), -3);
  return { ok: false, text: `${fac.name} odrzucają rozejm. Najpierw musisz ich przekonać albo przestraszyć.` };
}

export function proposePeace(s: GameState, f: FactionId): DiploResult {
  const fac = s.factions[f];
  if (!canTalk(s, f)) return { ok: false, text: 'Grzybnia nie rozumie słów.' };
  if (relation(s, playerId(s), f) !== 'truce') return { ok: false, text: 'Pokój można zawrzeć tylko w czasie rozejmu.' };
  const cd = cooldown(s, f);
  if (cd) return { ok: false, text: cd };
  if (opinion(s, f, playerId(s)) + fear(s, f) * 20 > 40) {
    fac.peace[playerId(s)] = true;
    s.factions[playerId(s)].peace[f] = true;
    log(s, `Zawarto pokój z frakcją ${fac.name}.`, 'good', undefined, undefined, true);
    return { ok: true, text: 'Pokój zawarty.' };
  }
  fac.diploCooldown[playerId(s)] = s.time + 120;
  return { ok: false, text: `${fac.name} nie ufają ci jeszcze na tyle, by zawrzeć trwały pokój.` };
}

export const GIFTS = [
  { id: 'food', label: '80 żywności', cost: { food: 80 } },
  { id: 'mat', label: '60 materiałów', cost: { mat: 60 } },
  { id: 'ess', label: '30 Esencji', cost: { ess: 30 } },
] as const;

export function giveGift(s: GameState, f: FactionId, gift: (typeof GIFTS)[number]['id']): DiploResult {
  const fac = s.factions[f];
  const me = s.factions[playerId(s)];
  const g = GIFTS.find((x) => x.id === gift)!;
  if (!canAfford(me, g.cost)) return { ok: false, text: 'Nie stać cię na ten dar.' };
  pay(me, g.cost);
  for (const [k, v] of Object.entries(g.cost)) fac.res[k as 'food' | 'mat' | 'ess'] += v as number;
  // kolejne dary w krótkim czasie cieszą mniej
  const recent = (fac.flags[`lastGift.${playerId(s)}`] ?? -999) > s.time - 120;
  fac.flags[`lastGift.${playerId(s)}`] = s.time;
  const gain = (fac.defId === 'glass' && gift === 'ess' ? 18 : 12) * (recent ? 0.4 : 1);
  changeOpinion(s, f, playerId(s), gain);
  return { ok: true, text: `${fac.name} przyjmują dar. Nastawienie: ${opinionWord(opinion(s, f, playerId(s)))}.` };
}

export function demandTribute(s: GameState, f: FactionId): DiploResult {
  const fac = s.factions[f];
  if (!canTalk(s, f)) return { ok: false, text: 'Grzybnia nie rozumie słów.' };
  const cd = cooldown(s, f);
  if (cd) return { ok: false, text: cd };
  fac.diploCooldown[playerId(s)] = s.time + 180;
  if (fear(s, f) > 0.6 && opinion(s, f, playerId(s)) > -70) {
    const mat = Math.floor(fac.res.mat * 0.2);
    const ess = Math.floor(fac.res.ess * 0.2);
    fac.res.mat -= mat;
    fac.res.ess -= ess;
    s.factions[playerId(s)].res.mat += mat;
    s.factions[playerId(s)].res.ess += ess;
    changeOpinion(s, f, playerId(s), -15);
    log(s, `${fac.name} płacą trybut: ${mat} materiałów i ${ess} Esencji.`, 'good', undefined, undefined, true);
    return { ok: true, text: 'Trybut zapłacony, choć niechętnie.' };
  }
  changeOpinion(s, f, playerId(s), -20);
  if (fac.ai) fac.ai.attackAt = Math.min(fac.ai.attackAt, s.time + 45);
  return { ok: false, text: `${fac.name} wyśmiewają twoje żądanie. To ich nie przestraszyło, tylko rozgniewało.` };
}

export function declareWar(s: GameState, f: FactionId): DiploResult {
  const fac = s.factions[f];
  const actor = playerId(s);
  const rel = relation(s, actor, f);
  if (rel === 'war') return { ok: false, text: 'Już toczycie wojnę.' };
  fac.flags[`war.${actor}`] = 1;
  for(const prefix of ['charter.','passage.','pilgrimPact.','sporePact.']) delete fac.flags[prefix+actor];
  fac.truce[playerId(s)] = 0;
  s.factions[playerId(s)].truce[f] = 0;
  fac.peace[playerId(s)] = false;
  s.factions[playerId(s)].peace[f] = false;
  changeOpinion(s, f, playerId(s), -45);
  // złamane słowo zapamiętują wszyscy
  for (const o of s.factions) if (o.ai && o.id !== f) changeOpinion(s, o.id, playerId(s), -12);
  log(s, `Wypowiedzenie wojny: ${s.factions[playerId(s)].name} przeciw frakcji ${fac.name}.`, 'war', undefined, undefined, true);
  return { ok: true, text: 'Wojna wypowiedziana.' };
}

/** okresowe decyzje dyplomatyczne AI, co ok. 20 s */
export function diplomacyTick(s: GameState, f: Faction): void {
  const ai = f.ai!;
  const actor=playerId(s), key=`diploAt.${actor}`;
  const due=s.multiplayer?(f.flags[key]??0):ai.diploAt;
  if(s.time<due)return;
  if(s.multiplayer)f.flags[key]=s.time+20;else ai.diploAt=s.time+20;
  const base = BASE[f.defId] ?? 0;

  // opinia powoli wraca do natury frakcji
  if(!s.multiplayer || actor===humanIds(s)[0]) for (const o of s.factions) {
    if (o.id === f.id || o.id === BEAST_FACTION) continue;
    const cur = opinion(s, f.id, o.id);
    let drift = (base - cur) * 0.04;
    if (relation(s, f.id, o.id) !== 'war') drift += 0.8;
    changeOpinion(s, f.id, o.id, drift);
  }
  // Grzybnia nie lubi sąsiadów, którzy rosną przy jej granicach
  if (f.defId === 'spore' && borderContact(s, f.id, playerId(s))) changeOpinion(s, f.id, playerId(s), -1.5);

  const rivals = s.factions.filter((o) => o.ai && o.alive && o.id !== f.id);
  const scores = new Map<number, number>();
  for (const o of s.factions) if (o.alive && o.id !== BEAST_FACTION) scores.set(o.id, score(s, o.id));
  const myScore = scores.get(f.id) ?? 0;
  const playerScore = scores.get(playerId(s)) ?? 0;

  // koalicja: gdy gracz wyraźnie prowadzi, rywale godzą się między sobą
  for (const o of rivals) {
    if (o.id < f.id) continue;
    if (relation(s, f.id, o.id) !== 'war') continue;
    if (playerScore > 1.6 * Math.max(myScore, scores.get(o.id) ?? 0) && s.time > 600 && rand(s) < 0.5) {
      setTruce(s, f.id, o.id, 420);
      f.flags.coalitionUntil = s.time + 420;
      o.flags.coalitionUntil = s.time + 420;
      log(s, `Posłańcy krążą między frakcjami ${f.name} i ${o.name}. Zawierają rozejm i patrzą w twoją stronę.`, 'war', undefined, undefined, true);
    }
  }

  if (!s.factions[playerId(s)].alive || relation(s, f.id, playerId(s)) !== 'war' || !canTalk(s, f.id)) return;
  if (s.events.some((e) => (e.faction??0)===actor && (e.eventId === 'plea' || e.eventId === 'pact'))) return;
  if ((f.flags[`lastOffer.${playerId(s)}`] ?? -999) > s.time - 240) return;

  // prośba o rozejm, gdy przegrywa z graczem
  const p0 = power(s, playerId(s));
  const pf = power(s, f.id);
  if (s.time > 400 && pf < p0 * 0.45 && (f.stats.unitsLost > 6 || s.settlements.filter((x) => x.faction === f.id).length < 2)) {
    f.flags[`lastOffer.${playerId(s)}`] = s.time;
    queueEvent(s, { id: newId(s), eventId: 'plea', siteId: null, vars: { f: f.id, amount: Math.max(20, Math.floor(f.res.ess * 0.3 + f.res.mat * 0.2)) } });
    return;
  }
  // wróg mojego wroga: gdy inny rywal dominuje, proponuje graczowi sojusz z rozsądku
  for (const o of rivals) {
    const os = scores.get(o.id) ?? 0;
    if (s.time > 500 && relation(s, f.id, o.id) === 'war' && os > 1.5 * myScore && os > 1.2 * playerScore && opinion(s, f.id, playerId(s)) > -60) {
      f.flags[`lastOffer.${playerId(s)}`] = s.time;
      queueEvent(s, { id: newId(s), eventId: 'pact', siteId: null, vars: { f: f.id, enemy: o.id } });
      return;
    }
  }
}

export function borderContact(s: GameState, a: FactionId, b: FactionId): boolean {
  const { w, h, owner } = s.map;
  for (let y = 1; y < h - 1; y += 2)
    for (let x = 1; x < w - 1; x += 2) {
      const i = y * w + x;
      if (owner[i] !== a) continue;
      if (owner[i + 1] === b || owner[i - 1] === b || owner[i + w] === b || owner[i - w] === b) return true;
    }
  return false;
}

/** na potrzeby AI: wybór celu z uwzględnieniem siły i nastawienia */
export function targetScore(s: GameState, f: FactionId, from: { x: number; y: number }, target: { x: number; y: number; faction: number; garrison: number }, playerBias: number): number {
  let sc = dist(target.x, target.y, from.x, from.y) + target.garrison * 0.05;
  const op = opinion(s, f, target.faction);
  sc *= 1 + op / 200;
  if (isHuman(s, target.faction)) sc *= 1 - playerBias * 0.5;
  if ((s.factions[f].flags.coalitionUntil ?? 0) > s.time && isHuman(s, target.faction)) sc *= 0.6;
  return sc;
}
