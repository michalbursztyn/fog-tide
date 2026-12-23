// Sprawdza rozstawienie lokacji: czy każdy gracz ma to samo w podobnej odległości.
// npx tsx scripts/lokacje.ts <układy po przecinku> [opis]
import { rozsyp } from '../src/mapa/rozsyp';
import { NAZWY, stworz } from '../src/mapa/swiat';
import { Stan } from '../src/gra/stan';
import { Teren } from '../src/gra/teren';

for (const u of process.argv[2].split(',').map(Number)) {
  const w = stworz(u), teren = new Teren(w, rozsyp(w, true).sztuki), t0 = performance.now(), s = new Stan(teren, ['Zachód', 'Wschód']), czas = performance.now() - t0;
  const wg = new Map<string, { moje: number; obce: number; strona: string; opis: string }[]>();
  for (const l of s.kraina.lokacje) {
    const [a, b] = s.osady.map((o) => Math.round(s.dojscia(o).koszt[teren.najblizsze(l.x, l.z)]));
    (wg.get(l.typ) ?? wg.set(l.typ, []).get(l.typ)!).push({ moje: Math.min(a, b), obce: Math.max(a, b), strona: a < b ? 'Z' : 'W', opis: `${NAZWY[l.biom]} p${l.poziom}` });
  }
  const suma = (g: string) => [...wg.values()].flat().filter((q) => q.strona === g).reduce((n, q) => n + q.moje, 0);
  console.log(`u${u}: ${s.kraina.lokacje.length} miejsc, ${czas.toFixed(0)} ms, droga do swoich razem: ${suma('Z')} i ${suma('W')}`);
  if (process.argv[3]) for (const [t, v] of wg) console.log('  ', t.padEnd(12), v.map((q) => `${q.strona} ${q.moje} (obcy ${q.obce}) ${q.opis}`).join(' | '));
}
