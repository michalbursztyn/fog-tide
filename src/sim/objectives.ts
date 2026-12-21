import { objectivesFor, playerId } from './player';
import { OBJECTIVES } from '../content/objectives';
import type { GameState } from './types';
import { log } from './world';

export const VISIBLE_OBJECTIVES = 3;

export function activeObjectives(s: GameState) {
  return OBJECTIVES.filter((o) => !objectivesFor(s).includes(o.id)).slice(0, VISIBLE_OBJECTIVES);
}

/** raz na sekundę: sprawdza aktywne cele i wypłaca nagrody */
export function updateObjectives(s: GameState): void {
  for (const o of activeObjectives(s)) {
    if (!o.check(s)) continue;
    objectivesFor(s).push(o.id);
    const f = s.factions[playerId(s)];
    f.res.food += o.reward.food ?? 0;
    f.res.mat += o.reward.mat ?? 0;
    f.res.ess += o.reward.ess ?? 0;
    const parts = [o.reward.food && `+${o.reward.food} żywności`, o.reward.mat && `+${o.reward.mat} materiałów`, o.reward.ess && `+${o.reward.ess} Esencji`].filter(Boolean);
    log(s, `Cel osiągnięty: ${o.title} (${parts.join(', ')})`, 'good', undefined, undefined, true);
  }
}
