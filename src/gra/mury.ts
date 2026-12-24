// Jak wygląda mur osady. Którędy biegnie i co się w nim zawaliło, wie `palisada.ts`; tutaj ta linia zamienia się w kawałki
// ustawione na ziemi: pale albo kamień, bramy, baszty na załomach, przechylone pale tam, gdzie mur słabnie, i gruz w wyłomie.
import type { Osada, Stan } from './stan';
import { naMurze, przed, srodekOdcinka, type Obwod, type Odcinek } from './palisada';

export interface KawalekMuru { x: number; y: number; z: number; kat: number; sy?: number; sz?: number; /** Przechył na zewnątrz albo do środka. */ wznosi?: number }
/** Długość jednego kawałka, największa różnica gruntu pod nim, połowa szerokości bramy i co ile metrów stoi baszta. */
const KROK = 1.6, STROMO = 1.7, W_BRAMIE = 2.15, CO_BASZTE = 15;
const zMuru = (n: number): number => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };

/** Numery linii muru, żeby było widać, że któraś się przesunęła. */
const numery = new WeakMap<Obwod, number>(); let nastepny = 1;
/** 0 cały, 1 naruszony, 2 ledwo stoi, 3 wyłom. */
export const stanOdcinka = (s: Stan, o: Osada, q: Odcinek): 0 | 1 | 2 | 3 => { const c = q.zycie / s.zycieOdcinka(o, q.brama); return c <= 0 ? 3 : c < 0.36 ? 2 : c < 0.72 ? 1 : 0; };
/** Zmienia się tylko wtedy, gdy mur ma wyglądać inaczej. */
export function kluczMuru(s: Stan, o: Osada): string {
  const w = o.obwod!, etap = o.umacnia ? Math.floor((1 - o.umacnia.praca / o.umacnia.razem) * w.odcinki.length) : -1;
  let nr = numery.get(w);
  if (!nr) numery.set(w, (nr = nastepny++));
  let k = `${nr}|${o.mur}|${etap}|${o.mur && s.wojna.bitwa(o.id) ? 'z' : ''}|`;
  if (o.mur) for (const q of w.odcinki) k += stanOdcinka(s, o, q);
  return k;
}

/** Co z czego zbudować: nazwa modelu i miejsca, w których stoi. */
export function ulozMur(s: Stan, o: Osada): Map<string, KawalekMuru[]> {
  const w = o.obwod!, { teren } = s, { swiat } = teren, out = new Map<string, KawalekMuru[]>(), ile = w.odcinki.length;
  const daj = (nazwa: string, p: KawalekMuru) => { (out.get(nazwa) ?? out.set(nazwa, []).get(nazwa)!).push(p); };
  const gotowe = o.umacnia ? Math.floor((1 - o.umacnia.praca / o.umacnia.razem) * ile) : 0, zamkniete = !!o.mur && !!s.wojna.bitwa(o.id);
  /** Kładzie kawałek od `a` do `b`; na uskoku tarasu dzieli go na krótsze, żeby żaden nie wisiał w powietrzu. */
  const poloz = (a: number, b: number, co: (p: KawalekMuru, dl: number) => void): void => {
    const p = naMurze(w, a), q = naMurze(w, b), x = (p.x + q.x) / 2, z = (p.z + q.z) / 2, h = [swiat.wys(p.x, p.z), swiat.wys(x, z), swiat.wys(q.x, q.z)], y = Math.min(...h), dl = b - a;
    if (teren.woda(x, z) > 0.5) return;
    if (Math.max(...h) - y > STROMO) { if (dl > 0.5) { poloz(a, a + dl / 2, co); poloz(a + dl / 2, b, co); } return; }
    co({ x, y, z, kat: Math.atan2(-(q.x - p.x), q.z - p.z), sz: (Math.hypot(q.x - p.x, q.z - p.z) / KROK) * 1.03 }, dl);
  };
  const rowno = (od: number, dl: number, co: (p: KawalekMuru, i: number, n: number, los: number) => void): void => { const n = Math.max(1, Math.round(dl / KROK)); for (let i = 0; i < n; i++) poloz(od + (i * dl) / n, od + ((i + 1) * dl) / n, (p) => co(p, i, n, zMuru(od + i * 3.7))); };
  const nowy = (i: number) => i < gotowe;
  const poziom = (i: number) => (nowy(i) ? o.mur + 1 : o.mur), jaki = (i: number): number => (nowy(i) || !o.mur ? 0 : stanOdcinka(s, o, w.odcinki[i]));
  w.odcinki.forEach((q, nr) => {
    const m = poziom(nr), stan = jaki(nr), c = srodekOdcinka(q);
    if (!m) { rowno(q.od, q.dl, (p) => { if (!q.brama || Math.hypot(p.x - q.x, p.z - q.z) > W_BRAMIE - 0.4) daj('palik', p); }); return; }
    const stoi = (p: KawalekMuru, i: number, _n: number, los: number) => {
      if (stan === 1 && i % 2 === nr % 2) p.wznosi = (los - 0.5) * 0.3;
      if (stan === 2) { p.wznosi = (los < 0.5 ? -1 : 1) * (0.14 + los * 0.22); p.y -= 0.15 + los * 0.45; }
      daj(`mur${m}_${(i + nr) % 3}`, p);
    };
    const gruz = (p: KawalekMuru, i: number, n: number, los: number) => {
      daj(`wylom${m}`, { ...p, kat: p.kat + (los - 0.5) * 0.5 });
      // Na brzegach wyłomu sterczą resztki
      if (i === 0 || i === n - 1) daj(`mur${m}_${i % 3}`, { ...p, sy: 0.3 + los * 0.25, wznosi: (los < 0.5 ? -1 : 1) * 0.28 });
    };
    if (!q.brama) { rowno(q.od, q.dl, stan === 3 ? gruz : stoi); return; }
    const p = naMurze(w, c), y = Math.min(swiat.wys(p.x, p.z), ...[-1.8, 1.8].map((d) => { const e = naMurze(w, c + d); return swiat.wys(e.x, e.z) + 0.5; }));
    daj(stan === 3 ? `bramaR${m}` : zamkniete ? `bramaZ${m}` : `brama${m}`, { x: p.x, y, z: p.z, kat: p.kat });
    for (const od of [q.od, c + W_BRAMIE]) rowno(od, q.dl / 2 - W_BRAMIE, stoi);
  });
  // Kamienny mur dostaje baszty: najpierw na załomach, a na długich prostych co kilkanaście metrów
  let ostatnia = -99;
  const pierwsza = w.odcinki[0].od;
  w.odcinki.forEach((q, nr) => {
    const przedtem = (nr + ile - 1) % ile;
    if (poziom(nr) !== 2 || poziom(przedtem) !== 2 || jaki(nr) === 3 || jaki(przedtem) === 3 || q.brama || w.odcinki[przedtem].brama) return;
    const a = naMurze(w, q.od - 3).kat, b = naMurze(w, q.od + 3).kat, zalom = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))), tu = (q.od - pierwsza + w.dl) % w.dl, p = naMurze(w, q.od), [e, f] = [przed(p, 1), przed(p, -1)], h = [p, e, f].map((k) => swiat.wys(k.x, k.z));
    if (tu - ostatnia < (zalom > 0.45 ? 6 : CO_BASZTE) || Math.max(...h) - Math.min(...h) > STROMO || teren.woda(p.x, p.z) > 0.3) return;
    ostatnia = tu; daj('baszta', { x: p.x, y: Math.min(...h), z: p.z, kat: p.kat });
  });
  return out;
}
