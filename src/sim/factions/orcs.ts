import { humanIds } from '../player';
import { rand } from '../rng';
import type { Faction, GameState, Settlement, Unit } from '../types';
import { dist, hostile, log } from '../world';
import { orderUnit } from '../units';
import { canReach } from '../regions';

/** Wyprawy Popielnego Kła, bez wpływu na planowanie innych frakcji. */
export function orcRaid(s: GameState, f: Faction, home: Settlement, army: Unit[]): void {
  const ai = f.ai!;
  let raid = ai.raid;
  if (raid) {
    const goal = s.settlements.find(st => st.id === raid!.targetId);
    const troops = army.filter(u => raid!.units.includes(u.id));
    if (raid.stage === 'warning' && goal && hostile(s, f.id, goal.faction) && s.time >= raid.at) {
      raid.stage = 'outbound'; raid.until = s.time + 180;
      for (const u of troops) orderUnit(s, u, { kind: 'amove', x: goal.x, y: goal.y + 2 });
    }
    const retreat = !goal || !hostile(s, f.id, goal.faction) || troops.length < Math.max(2, raid.units.length * 0.4) || s.time >= raid.until;
    if (raid.stage === 'outbound' && goal && !retreat && troops.some(u => dist(u.x, u.y, goal.x, goal.y) < 3.5)) {
      const victim = s.factions[goal.faction];
      raid.food = Math.min(45, Math.floor(Math.max(0, victim.res.food) * 0.15));
      raid.mat = Math.min(30, Math.floor(Math.max(0, victim.res.mat) * 0.12));
      victim.res.food -= raid.food; victim.res.mat -= raid.mat;
      log(s, `Łupieżcy zabrali z okolicy osady ${goal.name} ${raid.food} żywności i ${raid.mat} materiałów. Wracają do obozu — możesz przechwycić oddział.`, 'bad', goal.x, goal.y, true, [goal.faction]);
      raid.stage = 'returning';
    }
    if (retreat && raid.stage !== 'returning') raid.stage = 'returning';
    if (raid.stage === 'returning') {
      for (const u of troops) if (!u.order || u.order.kind !== 'move') orderUnit(s, u, { kind: 'move', x: home.x, y: home.y + 2 });
      if (!troops.length || troops.some(u => dist(u.x, u.y, home.x, home.y) < 4)) {
        if (troops.length) { f.res.food += raid.food; f.res.mat += raid.mat; }
        delete ai.raid; ai.attackAt = s.time + 240 + rand(s) * 120;
      }
    }
    return;
  }
  if (s.time < Math.max(ai.attackAt, 660 / (s.flags.difficulty ?? 1)) || army.length < 6) return;
  const candidates = s.settlements.filter(st => humanIds(s).includes(st.faction) && hostile(s, f.id, st.faction) && dist(st.x, st.y, home.x, home.y) < Math.max(s.map.w, s.map.h)*.9 && canReach(s, f.id, false, home.x, home.y, st.x, st.y));
  candidates.sort((a, b) => dist(a.x, a.y, home.x, home.y) - dist(b.x, b.y, home.x, home.y));
  const goal = candidates[0];
  if (!goal) { ai.attackAt = s.time + 45; return; }
  const troops = army.filter(u => !u.order && !u.autoTarget).slice(0, Math.min(8, army.length - 2));
  if (troops.length < 4) return;
  raid = ai.raid = { targetId: goal.id, units: troops.map(u => u.id), stage: 'warning', at: s.time + 45, until: s.time + 225, food: 0, mat: 0 };
  log(s, `Bębny Popielnego Kła: łupieżcy szykują najazd na osadę ${goal.name}. Wymarsz za 45 sekund. Przygotuj obronę lub uzgodnij okup w Kontaktach po odkryciu obozu.`, 'war', goal.x, goal.y, true, [goal.faction]);
}
