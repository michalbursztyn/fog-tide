// Symulacja bez przeglądarki: sprawdza, czy świat żyje i czy rywale rosną.
// Użycie: npm run simulate -- [seed] [minuty]
declare const process: { argv: string[] };
import { FACTIONS } from '../src/content/factions';
import { createWorld } from '../src/sim/mapgen';
import { prime, tick, TICK } from '../src/sim/sim';
import { formatTime } from '../src/sim/world';

const seed = Number(process.argv[2] ?? 12345);
const minutes = Number(process.argv[3] ?? 30);
const auto = process.argv.includes('--auto');
const diffArg = process.argv.find((a) => a.startsWith('--diff='));
const s = createWorld(seed, diffArg ? Number(diffArg.slice(7)) : 0.85);
if (auto) {
  // gracz sterowany przez to samo AI co rywale (test balansu)
  FACTIONS.kin.ai = { aggression: 0.9, maxSettlements: 4, army: [{ unit: 'warden', weight: 2 }, { unit: 'slinger', weight: 2 }], playerBias: 0 };
  s.factions[0].ai = { thinkAt: 3, attackAt: 600, attacks: 0, targetSettlementId: null, lastExpand: 0, sporeAt: 1e9, demandAt: 1e9, expedition: null, diploAt: 1e9 };
}
prime(s);
const t0 = Date.now();
let lastReport = 0;
const steps = Math.round((minutes * 60) / TICK);
for (let i = 0; i < steps; i++) {
  // zdarzenia gracza rozstrzygamy pierwszym wyborem, żeby gra szła dalej
  if (s.events.length) s.events = [];
  tick(s);
  if (s.outcome) break;
  if (s.time - lastReport >= 120) {
    lastReport = s.time;
    const rows = s.factions.map((f) => {
      const st = s.settlements.filter((x) => x.faction === f.id);
      const pop = st.reduce((a, b) => a + b.pop, 0);
      const units = s.units.filter((u) => u.faction === f.id).length;
      const owned = s.map.owner.filter((o) => o === f.id).length;
      return `${f.name.padEnd(20)} osady ${st.length} lud ${pop.toFixed(0).padStart(3)} jedn ${String(units).padStart(3)} ziemia ${String(owned).padStart(4)} | jedz ${f.res.food.toFixed(0)} mat ${f.res.mat.toFixed(0)} ess ${f.res.ess.toFixed(0)}`;
    });
    console.log(`--- ${formatTime(s.time)} przypływ ${s.tide.level.toFixed(3)}`);
    for (const r of rows) console.log('  ' + r);
  }
}
console.log('wynik:', s.outcome ?? 'brak', 'czas', formatTime(s.time), `(${Date.now() - t0} ms)`);
console.log('ostatnie wpisy:');
for (const l of s.log.slice(-12)) console.log(`  [${formatTime(l.t)}] ${l.text}`);
