// Duży pomiar: wiele całych partii w osobnych procesach i jedno podsumowanie. Mówi, które plany wygrywają, ile trwa partia
// i jej końcówka, kiedy osady rosną, gdzie gracze się osiedlają i z czego korzystają.
// npx tsx scripts/balans.ts [układy] [pary planów] [najwięcej minut] [procesów]
import { spawn } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
import { MGLA, opis } from '../src/gra/lokacje';
import type { Zdarzenie } from '../src/gra/stan';
import { nowyStan, plan, rozegraj } from './mecz';
import { ULEPSZENIA } from '../src/gra/zasady';
import { NAZWY } from '../src/mapa/swiat';

interface Partia { mapa: number; plany: [string, string]; wygral: number | null; czas: number; koncowka: number; druga: number[]; trzeci: number[]; osady: Record<string, number>; ulepszenia: Record<string, number>; uzyte: Record<string, number>; ile: Record<string, number> }
const UKLADY = '13,312,121,137,209,342,229,260', PARY = 'zwr/rzs,wzr/szr,zwr/zsr,wzr/zrs';

/** Jedna partia z zapisem tego, co w niej ważne. */
function partia(mapa: number, plany: [string, string], minuty: number): Partia {
  const s = nowyStan(mapa), osady: Partia['osady'] = {}, uzyte: Partia['uzyte'] = {}, ile: Partia['ile'] = {}, ulepszenia: Partia['ulepszenia'] = {}, ukryte = new Set<number>(), druga = [0, 0], trzeci = [0, 0], udzial: number[] = [];
  const licz = (w: Record<string, number>, k: string) => { w[k] = (w[k] ?? 0) + 1; };
  const naZdarzenie = (z: Zdarzenie) => {
    if (z.typ === 'zalozona' && s.czas > 1) { const o = s.osada(z.osada); licz(osady, NAZWY[o.biom]); druga[o.gracz] ||= s.czas; }
    if (z.typ === 'ulepszona') { const o = s.osada(z.osada); if (o.poziom === 2) { trzeci[o.gracz] ||= s.czas; licz(ile, `gród ${(o as { odnoga?: string }).odnoga ?? o.kierunek}`); } }
    if (z.typ === 'teren' && z.co === 'odbudowali') licz(uzyte, NAZWY[s.kraina.lokacja(z.lokacja)!.biom]);
    if (z.typ === 'lud' && ['sojusz', 'podbity', 'zlupiony'].includes(z.co)) licz(ile, z.co);
    if (z.typ === 'wojna' && ['zburzona', 'padl', 'spladrowal'].includes(z.co)) licz(ile, z.co);
    if (z.typ === 'ogien') licz(ile, z.co === 'plonie' ? (z.przeskok ? 'ogień przeskoczył' : z.kto === MGLA ? 'podpalił boss' : z.szturm ? 'podpalone w szturmie' : z.lup && s.budynek(z.budynek)?.rodzaj === 'pole' ? 'podpalone pole' : 'podpalony budynek') : z.co === 'zgaszony' ? 'ugaszone' : 'spłonęło');
    if (z.typ === 'plotka') licz(ile, 'plotka');
    if (z.typ === 'trofeum' && (z.co === 'zawieszone' || z.co === 'czyn')) licz(ile, `${z.trofeum?.co ?? 'czyn'} ${s.osada(z.osada!).kierunek}`);
    if (z.typ === 'trofeum' && z.co === 'odbite') licz(ile, 'trofeum odebrane rywalowi');
    if (z.typ === 'przerobiony') { const u = s.budynek(z.budynek)?.ulepszenie; if (u) licz(ulepszenia, ULEPSZENIA[u].nazwa); }
    if (z.typ === 'bezLasu') licz(ile, 'las się skończył');
    if (z.typ === 'gotowe') { const b = s.budynek(z.budynek); if (b && ['studnia', 'spichlerz', 'karczma'].includes(b.rodzaj)) licz(ile, b.rodzaj); }
    if (z.typ === 'wojna' && z.co === 'mur' && z.gdzie) licz(ile, z.brama ? 'wyłamana brama' : 'wyłom w murze');
    if (z.typ === 'wojna' && z.co === 'wynik' && z.na < 0 && opis(s.kraina.lokacja(z.miejsce) ?? s.kraina.lokacje[0]).rodzaj === 'legowisko' && z.wygrana) licz(uzyte, NAZWY[s.kraina.lokacja(z.miejsce)!.biom]);
  };
  let nast = 0;
  rozegraj(s, [plan(`rozwoj:${plany[0]}`), plan(`rozwoj:${plany[1]}`)], minuty, naZdarzenie, () => {
    if (s.czas < nast) return;
    nast += 15;
    // Zasadzka: oddział, który krył się w lesie, a przy następnym sprawdzeniu już się bije
    for (const q of s.wojna.pole.roty) if (q.ukryta) { if (!ukryte.has(q.id)) { ukryte.add(q.id); licz(ile, 'oddział ukryty'); } } else if (q.faza === 'walczy' && ukryte.delete(q.id)) licz(ile, 'zasadzka');
    const sila = [0, 1].map((g) => s.osadyGracza(g).reduce((n, o) => n + s.mieszkancy(o) + s.wojskaOsady(o) * 2 + o.poziom * 10, 0));
    udzial.push(sila[0] / Math.max(1, sila[0] + sila[1]));
  });
  // Końcówka: od chwili, gdy przegrany po raz ostatni miał ponad jedną trzecią sił na mapie
  const przegrany = s.wygral === null ? 0 : 1 - s.wygral, ost = udzial.findLastIndex((u) => (przegrany ? 1 - u : u) > 1 / 3);
  return { mapa, plany, wygral: s.wygral, czas: s.czas / 60, koncowka: s.wygral === null ? 0 : (s.czas - ost * 15) / 60, druga: druga.map((t) => t / 60), trzeci: trzeci.map((t) => t / 60), osady, uzyte, ile, ulepszenia };
}

if (process.argv[2] === 'jedna') {
  const [, , , mapa, pary, minuty] = process.argv;
  for (const [a, b] of pary.split(',').map((t) => t.split('/'))) for (const p of [[a, b], [b, a]] as [string, string][]) console.log(JSON.stringify(partia(Number(mapa), p, Number(minuty))));
} else {
  const mapy = (process.argv[2] ?? UKLADY).split(',').map(Number), pary = (process.argv[3] ?? PARY).split(','), minuty = process.argv[4] ?? '75', naraz = Number(process.argv[5] ?? 10);
  const zadania = mapy.flatMap((m) => pary.map((p) => [String(m), p, minuty])), wyniki: Partia[] = [];
  const robotnik = async (): Promise<void> => {
    for (let z = zadania.shift(); z; z = zadania.shift()) {
      const q = z;
      await new Promise<void>((gotowe) => {
        const p = spawn(process.execPath, [...process.execArgv, process.argv[1], 'jedna', ...q], { stdio: ['ignore', 'pipe', 'inherit'] });
        let t = '';
        p.stdout.on('data', (d) => (t += d));
        p.on('close', (kod) => { if (kod) console.log(`!! ${q.join(' ')} zakończone kodem ${kod}`); for (const w of t.split('\n').filter(Boolean)) { wyniki.push(JSON.parse(w)); if (process.env.WYNIKI) appendFileSync(process.env.WYNIKI, `${w}\n`); } gotowe(); });
      });
    }
  };
  // Z WYNIKI=plik każda partia trafia tam zaraz po końcu, więc widać, jak idzie
  if (process.env.WYNIKI) writeFileSync(process.env.WYNIKI, '');
  await Promise.all(Array.from({ length: naraz }, robotnik));
  const f = (n: number) => n.toFixed(1), srodek = (w: number[]) => { const q = [...w].sort((a, b) => a - b); return q.length ? q[Math.floor(q.length / 2)] : 0; }, srednia = (w: number[]) => w.reduce((a, b) => a + b, 0) / Math.max(1, w.length);
  const skonczone = wyniki.filter((w) => w.wygral !== null), plany = new Map<string, [number, number]>(), dopisz = (k: string, wygrana: boolean) => { const q = plany.get(k) ?? plany.set(k, [0, 0]).get(k)!; q[1]++; if (wygrana) q[0]++; };
  for (const w of skonczone) w.plany.forEach((p, g) => { dopisz(p, w.wygral === g); dopisz(p.includes('w') ? 'z Wojną' : 'bez Wojny', w.wygral === g); dopisz(`zaczyna ${p[0].toUpperCase()}`, w.wygral === g); });
  console.log(`partii ${wyniki.length}, bez rozstrzygnięcia ${wyniki.length - skonczone.length}, wygrywa Zachód ${skonczone.filter((w) => w.wygral === 0).length}`);
  console.log([...plany].sort((a, b) => b[1][0] / b[1][1] - a[1][0] / a[1][1]).map(([k, [a, b]]) => `${k} ${Math.round((a / b) * 100)}% (${a}/${b})`).join(', '));
  if (!skonczone.length) { console.log('żadna partia nie skończyła się w tym czasie'); process.exit(); }
  const czasy = skonczone.map((w) => w.czas).sort((a, b) => a - b), kon = skonczone.map((w) => w.koncowka).sort((a, b) => a - b);
  console.log(`czas: mediana ${f(srodek(czasy))}, średnia ${f(srednia(czasy))}, od ${f(czasy[0])} do ${f(czasy.at(-1)!)}, w 30–60 min ${czasy.filter((c) => c >= 30 && c <= 60).length}`);
  console.log(`końcówka: mediana ${f(srodek(kon))}, średnia ${f(srednia(kon))}, najdłuższa ${f(kon.at(-1)!)}, ponad 8 min ${kon.filter((c) => c > 8).length}`);
  const pierwsze = (w: 'druga' | 'trzeci') => wyniki.flatMap((q) => q[w]).filter(Boolean);
  console.log(`druga osada: mediana ${f(srodek(pierwsze('druga')))}, pierwszy gród: mediana ${f(srodek(pierwsze('trzeci')))} (ma go ${pierwsze('trzeci').length} z ${wyniki.length * 2})`);
  for (const [nazwa, k] of [['osady założone', 'osady'], ['lokacje użyte', 'uzyte'], ['na partię', 'ile'], ['ulepszenia', 'ulepszenia']] as const) {
    const suma = new Map<string, number>();
    for (const w of wyniki) for (const [q, n] of Object.entries(w[k])) suma.set(q, (suma.get(q) ?? 0) + n);
    console.log(`${nazwa}: ${[...suma].sort((a, b) => b[1] - a[1]).map(([q, n]) => `${q} ${(n / wyniki.length).toFixed(2)}`).join(', ')}`);
  }
}
