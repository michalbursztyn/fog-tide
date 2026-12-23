// Ile naprawdę daje każdy skarb: jedna strona dostaje go za darmo w zadanej minucie, a wynik porównujemy z tym samym meczem bez skarbów.
// Konie mierz osobno: npx tsx scripts/skarby.ts 13,12 8 18 konie
// npx tsx scripts/skarby.ts <układy> <minuta dostania> <koniec> [skarby]
import { SKARBOW, type Skarb } from '../src/gra/zasady';
import { nowyStan, plan, rozegraj } from './mecz';

const [ukl, od, koniec] = [process.argv[2].split(',').map(Number), Number(process.argv[3]), Number(process.argv[4])], ktore = (process.argv[5]?.split(',') ?? SKARBOW.filter((k) => k !== 'konie')) as Skarb[], plany = ['rozwoj:zrs', 'rozwoj:rzw'];
const gra = (u: number, p: string, skarb: Skarb | null) => {
  const s = nowyStan(u);
  const zwykle = s.kraina.ma.bind(s.kraina), dostal = (g: number, k: Skarb) => g === 0 && k === skarb && s.czas >= od * 60;
  // Konie pomagają zdobywać inne skarby, więc przy nich reszta musi działać normalnie
  s.kraina.ma = (g, k) => dostal(g, k) || (ktore.includes('konie') && zwykle(g, k));
  return rozegraj(s, [plan(p), plan(p)], koniec)[0].punkty;
};
for (const u of ukl) for (const p of plany) {
  const bez = gra(u, p, null);
  console.log(`${u} ${p} bez ${bez} ` + ktore.map((k) => `${k} ${((gra(u, p, k) / bez - 1) * 100).toFixed(1)}`).join(' '));
}
