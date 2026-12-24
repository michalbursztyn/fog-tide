// Próby bitew w otwartym polu: `npx tsx scripts/pole.ts [ile bitew]`. Sprawdza, czy ustawienie i manewr decydują o wyniku,
// czy obie strony pola są równe i ile kosztuje policzenie walki.
import { N } from '../src/mapa/swiat';
import { hash } from '../src/mapa/szum';
import { Pole, srodek, type CelRoty, type Forteca, type Otoczenie, type Premie, type Rota } from '../src/gra/pole';
import { ustaw } from '../src/gra/szyk';
import type { Ktokolwiek } from '../src/gra/zasady';
import { nowyTeren } from './mecz';

const teren = nowyTeren(13), ILE = Number(process.argv[2] ?? 40);
/** Najrówniejsze miejsce na mapie: nic nie przeszkadza w promieniu 26 metrów. */
const rowno = (() => { let best = { x: 0, z: 0 }, naj = 1e9; for (let z = 40; z < N - 40; z += 4) for (let x = 40; x < N - 40; x += 4) { let zle = 0; for (let b = -26; b <= 26; b += 3) for (let a = -26; a <= 26; a += 3) if (Math.hypot(a, b) < 27) { if (!teren.prosto(x, z, x + a, z + b)) zle++; zle += teren.poziom(x + a, z + b) !== teren.poziom(x, z) ? 1 : 0; if (teren.woda(x + a, z + b) > 0) zle++; } if (zle < naj) { naj = zle; best = { x, z }; } } return { ...best, zle: naj }; })();
export const bezPremii: Premie = { atak: 1, zycie: 1, calun: false, miecz: false, luska: false, predkosc: 1 };
export function swiat(forty: Forteca[] = []): Pole {
  let id = 1;
  const o: Otoczenie = { teren, fortece: () => forty, premie: () => bezPremii, wrogie: (a, b) => a.gracz !== b.gracz, wrogaForteca: (a, f) => a.gracz !== f.gracz, trafil: () => {}, padl: () => {}, runal: () => {} };
  return new Pole(o, () => id++);
}
export interface Oddz { kto: Ktokolwiek; ile: number; /** Co robi zamiast iść prosto. */ manewr?: 'bok' | 'czeka'; pozniej?: number }
const ile = (p: Pole, g: number) => p.roty.reduce((n, q) => n + (q.gracz === g ? q.ludzie.length : 0), 0);
/** Wartość wojska: ilu zostało, z wagą rodzaju. */
export function bitwa(A: Oddz[], B: Oddz[], nr: number, luzem = [false, false]): [number, number, number] {
  const p = swiat(), wymiana = nr % 2, kat = hash(nr, 1, 5) * 6.283, D = 21, armie = wymiana ? [B, A] : [A, B];
  const roty: { q: Rota; o: Oddz; g: number }[] = [];
  for (const g of nr % 4 < 2 ? [0, 1] : [1, 0]) {
    const s = g ? 1 : -1, baza = { x: rowno.x + Math.cos(kat) * D * s, z: rowno.z + Math.sin(kat) * D * s }, patrzy = g ? kat + Math.PI : kat, luz = luzem[wymiana ? 1 - g : g];
    const gdzie = ustaw(armie[g].map((o, i) => ({ id: i, kto: o.kto, ile: o.ile })), baza, patrzy);
    armie[g].forEach((o, i) => {
      const m = gdzie.get(i)!, bok = o.manewr === 'bok' ? { x: rowno.x + Math.cos(kat) * D * s * 0.2 - Math.sin(kat) * 25, z: rowno.z + Math.sin(kat) * D * s * 0.2 + Math.cos(kat) * 25 } : null;
      const tyl = luz ? { x: m.x + (hash(nr, i, 8) - 0.5) * 10, z: m.z + (hash(nr, i, 9) - 0.5) * 10 } : m;
      roty.push({ q: p.postaw(g, o.kto, o.ile, 0, { ...(bok ?? tyl), kat: patrzy }), o, g });
    });
  }
  const naCel = (r: { q: Rota; o: Oddz; g: number }, t: number) => {
    if (!p.roty.includes(r.q) || r.o.manewr === 'czeka') return;
    if ((r.o.pozniej ?? 0) > t || r.q.faza !== 'stoi') return;
    // Skrzydło rusza dopiero wtedy, gdy piechota zwiąże wroga walką
    if (r.o.manewr === 'bok' && !roty.some((q) => q.g === r.g && q.o.manewr !== 'bok' && q.q.faza === 'walczy') && p.roty.some((q) => q.gracz === r.g && q.kto !== r.q.kto)) return;
    const wrogie = p.roty.filter((q) => q.gracz !== r.g), s = srodek(r.q);
    const cel = r.o.manewr === 'bok' ? wrogie.find((q) => q.kto === 'lucznik') ?? wrogie[0] : [...wrogie].sort((a, b) => Math.hypot(srodek(a).x - s.x, srodek(a).z - s.z) - Math.hypot(srodek(b).x - s.x, srodek(b).z - s.z))[0];
    if (!cel) return;
    const c = srodek(cel), wsk: CelRoty | null = r.o.manewr === 'bok' ? { co: 'rota', id: cel.id } : null;
    p.poslij(r.q, { ...c, kat: r.q.kat }, wsk);
  };
  let t = 0;
  for (; t < 150 && ile(p, 0) && ile(p, 1); t += 0.25) { if (process.env.SLAD && t % 2 === 0) console.log(t, p.roty.map((q) => `${q.gracz}${q.kto.slice(0, 3)}${q.ludzie.length} ${q.faza}${q.cel ? '>' + q.cel.id : ''} ${q.ludzie.reduce((n, u) => n + u.hp, 0).toFixed(0)}hp (${(srodek(q).x - rowno.x).toFixed(0)},${(srodek(q).z - rowno.z).toFixed(0)})`).join(' | ')); if ((t * 4) % 4 === 0) for (const r of roty) naCel(r, t); p.krok(); }
  return wymiana ? [ile(p, 1), ile(p, 0), t] : [ile(p, 0), ile(p, 1), t];
}
function seria(nazwa: string, A: Oddz[], B: Oddz[], luzem?: [boolean, boolean]): void {
  let a = 0, b = 0, wa = 0, wb = 0, czas = 0, lewa = 0;
  for (let i = 0; i < ILE; i++) { const [x, y, t] = bitwa(A, B, i, luzem); a += x; b += y; czas += t; if (x > y) { wa++; if (i % 2) lewa++; } else if (y > x) { wb++; if (!(i % 2)) lewa++; } }
  console.log(nazwa.padEnd(58), `${wa} do ${wb}`.padEnd(10), `zostaje ${(a / ILE).toFixed(1)} do ${(b / ILE).toFixed(1)}`.padEnd(24), `${(czas / ILE).toFixed(0)} s, strona prawa ${lewa}`);
}
const w = (n = 8, r: Partial<Oddz> = {}): Oddz => ({ kto: 'wojownik', ile: n, ...r }), l = (n = 8, r: Partial<Oddz> = {}): Oddz => ({ kto: 'lucznik', ile: n, ...r }), k = (n = 8, r: Partial<Oddz> = {}): Oddz => ({ kto: 'konny', ile: n, ...r });
if (process.argv[1]?.endsWith('pole.ts')) {
  console.log('miejsce', rowno);
  seria('kontrola: 16 wojowników na to samo', [w(), w()], [w(), w()]);
  seria('kontrola: wojownicy i łucznicy na to samo', [w(), l()], [w(), l()]);
  seria('16 wojowników na 8 i 8 spóźnionych o 15 s', [w(), w()], [w(), w(8, { pozniej: 15 })]);
  seria('łucznicy za tarczami na samych łuczników', [w(), l()], [l(), l()]);
  seria('sami wojownicy na wojowników z łucznikami', [w(), w()], [w(), l()]);
  const linia = [w(8, { manewr: 'czeka' }), w(8, { manewr: 'czeka' }), l(8, { manewr: 'czeka' })];
  seria('szyk (16 w, 8 ł) broni się, konni i wojownicy od czoła', [w(), w(), k()], linia);
  seria('  ten sam szyk, konni zza skrzydła na łuczników', [w(), w(), k(8, { manewr: 'bok' })], linia);
  seria('szyk broni się, a atak bez konnych, sami wojownicy', [w(), w(), w()], linia);
  seria('konni na samych łuczników', [k()], [l()]);
  seria('konni od przodu na wojowników, którzy stoją', [k()], [w(8, { manewr: 'czeka' })]);
  seria('konni od przodu na wojowników w marszu', [k()], [w()]);
  seria('8 konnych i 8 łuczników na 16 wojowników', [k(), l()], [w(), w()]);
  seria('zbrojni (6) na wojowników (8)', [{ kto: 'zbrojny', ile: 6 }], [w()]);
  seria('szyk na rozproszonych', [w(), w(), l()], [w(), w(), l()], [false, true]);
  for (const n of [40, 100, 200, 400]) {
    const p = swiat(), T0 = 40;
    for (let i = 0; i < n / 8; i++) { const g = i % 2, kat = g ? Math.PI : 0; p.postaw(g, (['wojownik', 'lucznik'] as const)[(i >> 1) % 2], 8, 0, { x: rowno.x + (g ? 4 : -4) + (g ? 1 : -1) * ((i >> 1) % 2) * 3, z: rowno.z + ((i >> 2) - n / 64) * 6, kat }); }
    for (const q of p.roty) for (const u of q.ludzie) u.hp = 1e9;
    for (let i = 0; i < T0; i++) p.krok();
    const a = performance.now(); for (let i = 0; i < T0; i++) p.krok();
    console.log(`${n} walczących: ${((performance.now() - a) / T0).toFixed(2)} ms na krok co 250 ms`);
  }
}
