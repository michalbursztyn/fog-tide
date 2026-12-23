// Czy któraś strona mapy jest lepsza: ten sam plan gra z obu stron, udział Zachodu ma być bliski 0,5.
// npx tsx scripts/strony.ts <układy> <minuty> [plany]
import { nowyStan, plan, rozegraj } from './mecz';

const minuty = Number(process.argv[3]), plany = process.argv[4]?.split(',') ?? ['rozwoj:zrs', 'rozwoj:rzw'];
for (const u of process.argv[2].split(',').map(Number)) for (const p of plany) {
  const [a, b] = rozegraj(nowyStan(u), [plan(p), plan(p)], minuty);
  console.log(`${u} ${p} ${a.punkty} ${b.punkty} ${(a.punkty / (a.punkty + b.punkty)).toFixed(3)}`);
}
