// Jak często boty korzystają ze schodów i kilku poziomów. npx tsx scripts/schody.ts <układy> <minuty>
import { rozsyp } from '../src/mapa/rozsyp';
import { stworz } from '../src/mapa/swiat';
import { Bot } from '../src/gra/bot';
import { Stan } from '../src/gra/stan';
import { Teren } from '../src/gra/teren';
for (const u of process.argv[2].split(',').map(Number)) {
  const w = stworz(u), s = new Stan(new Teren(w, rozsyp(w, true).sztuki), ['Zachód', 'Wschód']);
  const boty = [0, 1].map((g) => new Bot(g, { styl: 'rozwoj', kierunki: ['zywnosc', 'rzemioslo', 'szlaki'] }));
  // Ile miejsc na chatę widzi gracz na początku i na ilu poziomach leżą
  const start = s.osady.map((o) => { let ok = 0, dalej = 0, sch = 0; const poz = new Set<number>(); for (let i = 0; i < 400; i++) { const a = i * 2.39996, d = 8 + 21 * Math.sqrt(i / 400), x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d, p = s.czemuNieTu({ ...o, poziom: 1 }, 'chata', x, z, 0); if (!p) { ok++; poz.add(s.wyzej(o, x, z)); } else if (p.startsWith('Nie ma tu')) dalej++; if (!s.czemuNieTu({ ...o, poziom: 1 }, 'schody', x, z, 0)) sch++; } return `wolne ${ok / 4}% na poziomach ${[...poz].sort()}, odcięte ${dalej / 4}%, miejsc na schody ${sch / 4}%`; });
  while (s.czas < Number(process.argv[3]) * 60) { for (const b of boty) b.krok(s); s.krok(); s.zdarzenia.length = 0; }
  console.log(`u${u} start: ${start.join(' || ')}`);
  for (const o of s.osady) { const b = s.budynkiOsady(o.id), n: Record<string, number> = {}; for (const q of b) if (!q.schody) { const k = s.wyzej(o, q.x, q.z); n[k] = (n[k] ?? 0) + 1; } console.log(`   ${o.gracz} ${o.nazwa} b${o.biom} poz ${o.poziom + 1}: budynki według poziomu ${JSON.stringify(n)}, schody ${b.filter((q) => q.schody).length}, pola niżej ${b.filter((q) => q.rodzaj === 'pole' && s.wyzej(o, q.x, q.z) < 0).length}/${b.filter((q) => q.rodzaj === 'pole').length}`); }
}
