// Gdzie stoi mur osady: okrąg z kawałków, który omija wodę, urwiska i cudze budynki, a nad drogami ma bramy.
import { dlugosc, naDrodze } from './teren';
import { granica, type Osada, type Stan } from './stan';
import { obrysBudynku, odObrysu } from './obrys';
import { opis } from './lokacje';

interface Kawalek { x: number; y: number; z: number; kat: number }
const KROK = 1.6, STROMO = 1.7, CO_BASZTE = 11;
const odl = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** Układ muru wokół osady. `klucz` zmienia się tylko wtedy, gdy zmienia się kształt. */
export function mur(s: Stan, o: Osada) {
  const R = granica(o.poziom), n = Math.round((2 * Math.PI * R) / KROK), { teren } = s, { swiat } = teren;
  const sasiedzi = s.osady.filter((q) => q !== o && odl(q, o) < R * 2 + 4), umocnieni = sasiedzi.filter((q) => q.mur), obce = sasiedzi.flatMap((q) => s.budynkiOsady(q.id));
  // Bramy stoją tam, gdzie okrąg przecinają drogi do ważnych miejsc: drugiej Polany i siedmiu znaków
  const bramy: { x: number; z: number; kat: number; a: number }[] = [];
  for (const cel of [...swiat.starty, ...swiat.znaki.slice(0, 7)]) {
    const d = teren.droga(s.dojscia(o), cel.x, cel.z), L = dlugosc(d);
    for (let t = 0; t < Math.min(L, 160); t += 1) {
      const p = naDrodze(d, t);
      if (odl(p, o) < R) continue;
      const a = Math.atan2(p.z - o.z, p.x - o.x);
      if (!bramy.some((b) => Math.abs(Math.atan2(Math.sin(b.a - a), Math.cos(b.a - a))) * R < 7)) bramy.push({ x: o.x + Math.cos(a) * R, z: o.z + Math.sin(a) * R, kat: a, a });
      break;
    }
  }
  const kawalki: (Kawalek & { nr: number })[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI, x = o.x + Math.cos(a) * R, z = o.z + Math.sin(a) * R, tx = -Math.sin(a) * KROK * 0.5, tz = Math.cos(a) * KROK * 0.5;
    if (x < 6 || z < 6 || x > 378 || z > 378 || teren.woda(x, z) > 0.5) continue;
    const h = [swiat.wys(x - tx, z - tz), swiat.wys(x, z), swiat.wys(x + tx, z + tz), swiat.wys(x - Math.cos(a), z - Math.sin(a)), swiat.wys(x + Math.cos(a), z + Math.sin(a))], y = Math.min(...h);
    // Skalna ściana sama broni osady
    if (Math.max(...h) - y > STROMO) continue;
    const p = { x, z };
    if (bramy.some((b) => odl(b, p) < 2.6) || umocnieni.some((q) => odl(q, p) < granica(q.poziom) - 0.5) || sasiedzi.some((q) => odl(q, p) < 9) || obce.some((b) => odObrysu(obrysBudynku(b), x, z) < 1)) continue;
    if (s.kraina.lokacje.some((l) => odl(l, p) < opis(l).r + 0.8 && opis(l).rodzaj !== 'stado')) continue;
    kawalki.push({ x, y, z, kat: a, nr: i });
  }
  return {
    promien: R, kawalki, klucz: `${o.poziom}|${bramy.length}|${kawalki.length}|${umocnieni.length}`,
    /** Co z czego zbudować: `etap` to ułamek muru, który ma już następny poziom. */
    uloz(poziom: number, etap: number, runal: boolean): Map<string, Kawalek[]> {
      const out = new Map<string, Kawalek[]>(), daj = (nazwa: string, p: Kawalek) => (out.get(nazwa) ?? out.set(nazwa, []).get(nazwa)!).push(p);
      for (const p of kawalki) {
        const nowy = p.nr / n < etap, m = nowy ? poziom + 1 : poziom;
        if (!m) continue;
        if (runal && !nowy && (p.nr * 7) % 5 < 2) daj(`wylom${m}`, p);
        else daj(m === 2 && p.nr % CO_BASZTE === 0 ? 'baszta' : `mur${m}_${p.nr % 3}`, p);
      }
      for (const b of bramy) {
        const m = b.a / (2 * Math.PI) + (b.a < 0 ? 1 : 0) < etap ? poziom + 1 : poziom, y = swiat.wys(b.x, b.z);
        if (m && teren.woda(b.x, b.z) < 0.5) daj(`brama${m}`, { x: b.x, y, z: b.z, kat: b.kat });
      }
      return out;
    },
  };
}
