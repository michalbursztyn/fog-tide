// Pokojowa część bota: komu zawieźć dary, czyją prośbę spełnić i kiedy się wymienić.
import { opisLudu, type Lud, type Sprawa } from './ludy';
import type { Osada, Stan } from './stan';
import { DAR, POSLOW, SOJUSZ, SOJUSZ_DO, UMOWA } from './zasady';

export class Dyplomata {
  private mysliOd: number;
  constructor(private readonly gracz: number) { this.mysliOd = 60 + gracz; }

  /** Jeden namysł; `wolno` to materiały, których bot nie odłożył na nic innego. Zwraca to, co trzeba odłożyć na dar. */
  krok(s: Stan, osady: Osada[], wolno: number): number {
    if (s.czas < this.mysliOd) return 0;
    let odloz = 0;
    for (const l of s.ludy.lista) if (s.ludy.wolny(l)) odloz += this.poselstwo(s, osady, wolno - odloz, l);
    if (!odloz) this.mysliOd = s.czas + 4;
    return odloz;
  }
  private poselstwo(s: Stan, osady: Osada[], wolno: number, l: Lud): number {
    const g = this.gracz, { zywnosc, bilans } = s.gracze[g], op = opisLudu(l), ludzi = osady.reduce((n, o) => n + s.mieszkancy(o), 0);
    // Posłowie nie mogą zabrać tego, czego zaraz zabraknie w domu
    const zapas = op.chce === 'zywnosc' ? (bilans.zywnosc > 0 ? zywnosc - 40 - ludzi * 0.5 : 0) : wolno - 40, lubia = l.przychylnosc[g];
    let sprawa: Sprawa | null = null;
    if (l.prosba?.rodzaj === 'dowoz' && l.prosba.ile <= zapas) sprawa = 'prosba';
    else if (lubia < SOJUSZ + DAR.daje && (s.ludy.dar(g, l)[op.chce] ?? 0) <= zapas * (lubia < UMOWA || lubia >= SOJUSZ_DO ? 0.6 : 0.4)) sprawa = 'dar';
    else if (lubia >= UMOWA && op.wymiana[0] <= zapas * 0.4 && (op.daje === 'zywnosc' ? zywnosc < 120 : wolno < 60)) sprawa = 'wymiana';
    // Na sojusz warto przez chwilę oszczędzać, ale dopiero wtedy, gdy osada już sama się utrzyma
    if (!sprawa) { const cena = s.ludy.dar(g, l).material ?? 0; return cena && cena <= 130 && lubia < SOJUSZ && s.czas > 300 && osady.some((o) => o.poziom && o.wolni >= POSLOW) ? cena + 40 : 0; }
    const dal = (o: Osada) => s.dojscia(o).koszt[s.teren.najblizsze(l.miejsce.x, l.miejsce.z)] * (sprawa === 'dar' && o.kierunek === 'szlaki' ? 0.5 : 1);
    for (const o of osady.filter((q) => q.wolni >= POSLOW).sort((a, b) => dal(a) - dal(b))) if (!s.rozkaz(g, { typ: 'posel', osada: o.id, lokacja: l.miejsce.id, sprawa })) return 0;
    return 0;
  }
}
