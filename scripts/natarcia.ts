// Jak idą szturmy w całych partiach botów: ile się udaje, jak często trafia szacunek i jak długo trwają. Gdy partie się
// nie kończą, tu widać, czy zawodzą liczby, czy sposób, w jaki bot prowadzi wojsko.
// npx tsx scripts/natarcia.ts [mapa] [pary planów] [najwięcej minut]
import { Bot } from '../src/gra/bot';
import type { Rota } from '../src/gra/pole';
import { ile, przewidz } from '../src/gra/walka';
import { nowyStan, plan } from './mecz';

interface Misja { co: string; id: number; faza: string; roty: number[] }
interface Natarcie { gracz: number; cel: number; od: number; trwa: number; ilu: number; obrona: number; szacunek: boolean; kamien: boolean; udane: boolean | null }
const mapa = Number(process.argv[2] ?? 13), pary = (process.argv[3] ?? 'zwr/zsr').split(','), minuty = Number(process.argv[4] ?? 72), wszystkie: Natarcie[] = [], konce: string[] = [];

for (const para of pary) for (const plany of [para.split('/'), para.split('/').reverse()]) {
  const s = nowyStan(mapa), boty = plany.map((p, g) => new Bot(g, plan(`rozwoj:${p}`))), trwaja = new Map<Misja, Natarcie>();
  const misje = (g: number) => (boty[g] as unknown as { dowodca: { misje: Misja[] } }).dowodca.misje;
  while (s.czas < minuty * 60 && s.wygral === null) {
    for (const b of boty) b.krok(s);
    s.krok(); s.zdarzenia.length = 0;
    if (Math.floor(s.czas * 4) % 4) continue;
    for (const g of [0, 1]) for (const m of misje(g)) {
      if (m.co !== 'osada' || m.faza !== 'marsz' || trwaja.has(m)) continue;
      const o = s.osady.find((q) => q.id === m.id), roty = m.roty.map((i) => s.wojna.pole.rota(i)).filter((q): q is Rota => !!q);
      if (!o || !roty.length) continue;
      const wojsko = s.wojna.sklad(roty);
      trwaja.set(m, { gracz: g, cel: o.id, od: s.czas, trwa: 0, ilu: ile(wojsko), obrona: ile(s.wojna.wojsko(o)), szacunek: przewidz(s.wojna.starcie(o.id, { gracz: g, wojsko })!).wygrana, kamien: o.mur > 1, udane: null });
    }
    for (const [m, q] of trwaja) if (q.udane === null) {
      const stoi = s.osady.some((o) => o.id === q.cel);
      if (!stoi || !misje(q.gracz).includes(m)) { q.udane = !stoi; q.trwa = s.czas - q.od; }
    }
  }
  konce.push(s.wygral === null ? 'bez końca' : `${Math.round(s.czas / 60)} min`);
  wszystkie.push(...[...trwaja.values()].filter((q) => q.udane !== null));
}
const opisz = (nazwa: string, l: Natarcie[]): void => {
  const sr = (f: (q: Natarcie) => number) => l.reduce((n, q) => n + f(q), 0) / l.length, proc = (f: (q: Natarcie) => boolean) => `${Math.round(sr((q) => Number(f(q))) * 100)}%`;
  if (l.length) console.log(`${nazwa}: natarć ${l.length}, udanych ${proc((q) => !!q.udane)}, szacunek obiecuje ${proc((q) => q.szacunek)}, trafia ${proc((q) => q.szacunek === q.udane)}, średnio ${sr((q) => q.ilu).toFixed(0)} na ${sr((q) => q.obrona).toFixed(0)}, trwa ${sr((q) => q.trwa).toFixed(0)} s`);
};
console.log(`mapa ${mapa}: ${konce.join(', ')}`);
opisz('wszystkie', wszystkie); opisz('do 35. minuty', wszystkie.filter((q) => q.od < 2100)); opisz('później', wszystkie.filter((q) => q.od >= 2100)); opisz('na kamienny mur', wszystkie.filter((q) => q.kamien));
