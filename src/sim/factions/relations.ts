import { PACT_KEYS, worldRole } from './roles';
import { FACTIONS } from '../../content/factions';
import type { GameState } from '../types';

export type Relation = 'war' | 'truce' | 'peace' | 'neutral' | 'alliance';

// Klucze zależą od numeru frakcji, nie od świata. Wynik relacji nadal czytamy
// z bieżącego stanu, także po zmianie umowy w tej samej chwili symulacji.
const pactKeys: string[][] = [];
const warKeys: string[] = [];
const keysFor = (f: number) => pactKeys[f] ??= PACT_KEYS.map(prefix => prefix + f);

/** Jedno źródło prawdy dla walki i dyplomacji; dawne światy zachowują dawne relacje. */
export function factionRelation(s: GameState, a: number, b: number): Relation {
  const fa = s.factions[a], fb = s.factions[b];
  if (a === b) return 'peace';
  if (fa.peace[b] || fb.peace[a]) return 'peace';
  if (Math.max(fa.truce[b] ?? 0, fb.truce[a] ?? 0) > s.time) return 'truce';
  const ak = keysFor(a), bk = keysFor(b);
  for (let i = 0; i < ak.length; i++) if ((fa.flags[bk[i]] ?? 0) > s.time || (fb.flags[ak[i]] ?? 0) > s.time) return 'alliance';
  if (s.flags.worldFactions) {
    const aw = warKeys[a] ??= `war.${a}`, bw = warKeys[b] ??= `war.${b}`;
    if (!fa.flags[bw] && !fb.flags[aw]) {
      if (fa.ai && fb.ai && (worldRole(s, fa.id) || worldRole(s, fb.id))) return 'neutral';
      if (FACTIONS[fa.defId]?.initialRelation === 'neutral' && (fa.defId !== 'glass' || s.flags.factionStories && fa.ai) ||
          FACTIONS[fb.defId]?.initialRelation === 'neutral' && (fb.defId !== 'glass' || s.flags.factionStories && fb.ai)) return 'neutral';
    }
  }
  return 'war';
}

/** Neutralna siedziba może pozostać w świecie po zwycięstwie. Chwilowy okup nie usuwa zagrożenia. */
export function peacefulNeighbor(s:GameState,actor:number,target:number):boolean {
  const relation=factionRelation(s,actor,target);
  if(!s.flags.factionStories)return relation!=='war';
  if(relation==='peace')return true;
  const role=worldRole(s,target);
  return (role==='merchant'||role==='warden'||role==='pilgrim')&&(relation==='neutral'||relation==='alliance');
}
