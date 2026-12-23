// Czy poziomy rywala naprawdę różnią się siłą: każdy gra z obu stron mapy przeciwko Zwykłemu.
// npx tsx scripts/rywale.ts <układy> <najwięcej minut> [plan]
import { RYWALE } from '../src/gra/bot';
import { nowyStan, plan, rozegraj } from './mecz';

const minuty = Number(process.argv[3] ?? 75), p = process.argv[4] ?? 'rozwoj:zwr', zwykly = RYWALE[1];
for (const u of process.argv[2].split(',').map(Number)) for (const r of [RYWALE[0], RYWALE[2]]) for (const strona of [0, 1]) {
  const s = nowyStan(u), obaj = strona ? [zwykly, r] : [r, zwykly];
  obaj.forEach((q, g) => { s.gracze[g].zbiera = q.zbiera; });
  rozegraj(s, [{ ...plan(p), atakOd: obaj[0].atakOd }, { ...plan(p), atakOd: obaj[1].atakOd }], minuty);
  console.log(`${u} ${r.nazwa} ${s.wygral === null ? 'bez rozstrzygnięcia' : s.wygral === strona ? 'wygrał' : 'przegrał'} ${(s.czas / 60).toFixed(1)}`);
}
