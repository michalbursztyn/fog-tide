// Małe, narastające liczniki do analizy meczu. Bez losowania, timerów i zmian zasad.
import type { MineStall } from '../content/mines';
import type { FoodBalance, GameState } from './types';
import { commandCap, commandUsed } from './specs';

export interface EconomyAudit {
  since: number; seconds: number; starving: number; deficit: number; foodMin: number; worstRate: number | null;
  produced: number; population: number; army: number; mounts: number; growth: number; lostPopulation: number;
  ironMined: number; mineSeconds: Record<MineStall | 'working', number>;
  rosterPeaks: Record<string, { v: number; t: number }>;
  samples: number; fullCommandSamples: number; beyondSamples: number;
  captures: { t: number; name: string; from: string; pop: number; food: number; before?: number; after?: number; afterAt?: number }[];
}
export interface MatchAudit { v: 1; factions: Record<number, EconomyAudit> }

function auditFor(s: GameState, faction: number): EconomyAudit {
  const c = s.chronicle ??= { samples: [], events: [] };
  const a = c.audit ??= { v: 1, factions: {} };
  return a.factions[faction] ??= {
    since: s.time, seconds: 0, starving: 0, deficit: 0, foodMin: s.factions[faction].res.food, worstRate: null,
    produced: 0, population: 0, army: 0, mounts: 0, growth: 0, lostPopulation: 0,
    ironMined: 0, mineSeconds: { working: 0, staff: 0, full: 0, enemy: 0, flood: 0 },
    rosterPeaks: {}, samples: 0, fullCommandSamples: 0, beyondSamples: 0, captures: [],
  };
}

export function recordFoodAudit(s: GameState, faction: number, food: FoodBalance, net: number, starving: boolean, lostPopulation: number, dt: number): void {
  if (!(dt > 0) || s.showcase) return;
  const a = auditFor(s, faction);
  if (!a.seconds) a.since = Math.max(0, s.time - dt);
  a.seconds += dt;
  if (starving) a.starving += dt;
  if (net < -0.05) a.deficit += dt;
  a.foodMin = Math.min(a.foodMin, s.factions[faction].res.food);
  a.worstRate = a.worstRate === null ? net : Math.min(a.worstRate, net);
  a.produced += food.production * dt; a.population += food.population * dt;
  a.army += food.army * dt; a.mounts += food.mounts * dt; a.growth += food.growth * dt;
  a.lostPopulation += lostPopulation;
  for (const capture of a.captures) if (capture.after === undefined) { capture.after = net; capture.afterAt = s.time; }
}

export function recordMineAudit(s: GameState, faction: number, stall: MineStall | null, amount: number): void {
  if (s.showcase) return;
  const a = auditFor(s, faction);
  a.mineSeconds[stall ?? 'working']++;
  a.ironMined += Math.max(0, amount);
}

export function recordCaptureAudit(s: GameState, faction: number, name: string, from: string, pop: number, before?: number): void {
  if (s.showcase) return;
  const a = auditFor(s, faction);
  a.captures.push({ t: s.time, name, from, pop, food: s.factions[faction].res.food, ...(before === undefined ? {} : { before }) });
  if (a.captures.length > 12) a.captures.shift();
}

/** Próbki minutowe i końcowa: szczyty składu, bez udawania dokładnego czasu rekrutacji. */
export function recordRosterAudit(s: GameState, faction: number, counts: Record<string, number>): void {
  if (s.showcase) return;
  const a = auditFor(s, faction);
  for (const [type, n] of Object.entries(counts)) if (n > (a.rosterPeaks[type]?.v ?? 0)) a.rosterPeaks[type] = { v: n, t: s.time };
  a.samples++;
  const cap = commandCap(s, faction);
  if (cap > 0 && commandUsed(s, faction) >= cap) a.fullCommandSamples++;
  if (s.settlements.some(st => st.faction === faction && s.factions[faction].flags[`beyond${st.id}`] !== undefined)) a.beyondSamples++;
}

/** Raport MP dostaje wyłącznie własne dodatkowe dane, także po własnej porażce. */
export function privateAudit(s: GameState, actor: number): MatchAudit | undefined {
  const own = s.chronicle?.audit?.factions[actor];
  return own ? { v: 1, factions: { 0: structuredClone(own) } } : undefined;
}
