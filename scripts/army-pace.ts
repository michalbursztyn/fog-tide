// Tempo wystawiania wojska przy zapleczu Koszar: ile jeźdźców (i piechoty) daje państwo w zależności
// od liczby osad ze Stajniami. Państwo z audytu Poboru (scripts/recruit-fixture.ts): sześć Grodów
// z Koszarami, polami i wyrębem, Jeździectwo zbadane, Pobór ze stałym składem, front zabiera każdą
// nową jednostkę (straty są stale uzupełniane). „Stajnie wszędzie” odpowiada dawnym zasadom, w których
// każda osada z Koszarami szkoliła jeźdźców od razu po badaniu.
//   npx tsx scripts/army-pace.ts [--minutes=5] [--json=test-results/army-pace.json]
import { writeFileSync } from 'node:fs';
import { cmdPlan } from '../src/sim/commands';
import { makeBuilding } from '../src/sim/build';
import { withPlayer } from '../src/sim/player';
import { tick } from '../src/sim/sim';
import { BUILDINGS } from '../src/content/buildings';
import { UNITS } from '../src/content/units';
import { fxQueue, rebuildIndex } from '../src/sim/world';
import { realm } from './recruit-fixture';

const arg = (name: string, fallback: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const MIN = Number(arg('minutes', '5'));
const JSON_OUT = arg('json', '');

interface Row { label: string; stables: number; spec: string; riders: number; wardens: number; perMin: number; infra: string }

function chamber(label: string, stables: number, spec: string, mix: boolean): Row {
  const s = realm([6, 1], { specs: [spec, 'port'], standing: 0 });
  const f = s.multiplayer!.humans[0];
  s.factions[f].discoveries.push('riding');
  const mine = s.settlements.filter((st) => st.faction === f);
  for (const st of mine.slice(0, stables)) s.buildings.push(makeBuilding(s, 'stables', f, st.id, st.x - 3, st.y + 2, 1));
  rebuildIndex(s);
  withPlayer(s, f, () => {
    cmdPlan(s, { op: 'keep', unit: 'rider', delta: 300 });
    if (mix) cmdPlan(s, { op: 'keep', unit: 'warden', delta: 300 });
  });
  const seen = new Set(s.units.map((u) => u.id));
  let riders = 0;
  let wardens = 0;
  for (let i = 0; i < MIN * 600; i++) {
    tick(s);
    fxQueue.length = 0;
    // front: każda nowa jednostka odchodzi i ginie, plan uzupełnia stan
    for (const u of s.units) {
      if (u.faction !== f || seen.has(u.id)) continue;
      seen.add(u.id);
      if (u.type === 'rider') riders++;
      if (u.type === 'warden') wardens++;
    }
    s.units = s.units.filter((u) => u.faction !== f);
    // zasoby jak w audycie: magazyny pełne, żeby mierzyć zaplecze, a nie gospodarkę
    if (i % 600 === 0) s.factions[f].res = { food: 3000, mat: 3000, ess: 2000 };
  }
  const cost = BUILDINGS.stables.cost;
  return { label, stables, spec, riders, wardens, perMin: Math.round((riders / MIN) * 10) / 10, infra: stables ? `${stables} × (${cost.mat} mat., ${cost.food} żyw., 1 obsada)` : '—' };
}

const rows: Row[] = [
  chamber('bez Stajni', 0, 'port', false),
  chamber('jedna osada ze Stajniami', 1, 'port', false),
  chamber('jedna, Spichlerz (pasująca)', 1, 'granary', false),
  chamber('dwie osady ze Stajniami', 2, 'port', false),
  chamber('Stajnie wszędzie (dawne zasady)', 6, 'port', false),
  chamber('dwie Stajnie, jeźdźcy i piechota', 2, 'port', true),
];
console.log(`Tempo w ${MIN} min (6 Grodów, front zabiera każdą jednostkę; czas szkolenia jeźdźca ${UNITS.rider.trainTime} s):`);
for (const r of rows) console.log(`${r.label.padEnd(36)} jeźdźcy ${String(r.riders).padStart(4)} (${r.perMin}/min)  piechota ${String(r.wardens).padStart(4)}  zaplecze: ${r.infra}`);
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify({ minutes: MIN, rows }, null, 2));
