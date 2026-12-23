// Który sposób gry wygrywa: każdy plan gra z obu stron mapy przeciwko temu samemu przeciwnikowi.
// npx tsx scripts/style.ts <układ> <minuty> [plany]
import { nowyStan, plan, rozegraj } from './mecz';

const [u, minuty] = [Number(process.argv[2]), Number(process.argv[3])], plany = process.argv[4]?.split(',') ?? ['rozwoj:zrs', 'rozwoj:rzs', 'rozwoj:szr', 'rozwoj:wzr', 'rozwoj:zwr', 'spam:zrs', 'jedna:z', 'rozwoj:zrs-'];
const wzor = plan('rozwoj:zrs');
for (const p of plany) {
  const a = rozegraj(nowyStan(u), [plan(p), wzor], minuty), b = rozegraj(nowyStan(u), [wzor, plan(p)], minuty);
  console.log(`${u} ${p} ${a[0].punkty} ${a[1].punkty} ${b[1].punkty} ${b[0].punkty}`);
}
