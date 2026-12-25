// Sprawdza to, na czym stoi gra przez internet, zapis i powtórka: te same rozkazy muszą zawsze dać tę samą partię.
// Udaje dwa komputery z różną szybkością, opóźnieniami i zrywającym się łączem. Za ludzi grają boty, które wydają
// rozkazy przez sieć. Po drodze jeden z komputerów bez przerwy o coś pyta, jak panel, który gracz ma otwarty.
// Uruchomienie: npm run sync -- [mapy po przecinku]
import { readFileSync, readdirSync } from 'node:fs';
import { hash } from '../src/mapa/szum';
import { Bot } from '../src/gra/bot';
import { budynekGrodu, podOstrzalem, radaGrodu, rzedyGrodu } from '../src/gra/panelOdnog';
import { oferty, panelTrofeum, radaTrofeow, rzedyNagrody, trofeaOsady, trofeaRywala } from '../src/gra/panelTrofeow';
import { kalendarz, opisPola, radaPory, spichlerz } from '../src/gra/panelPory';
import { radaUlepszen, ulepszenie } from '../src/gra/panelUlepszen';
import { Partia, Powtorka, odcisk, type Zapis } from '../src/gra/partia';
import type { Rozkaz, Stan } from '../src/gra/stan';
import { Wspolna, powitanie } from '../src/gra/wspolna';
import { GABLOTY, TIK, doWyboru, type Rodzaj } from '../src/gra/zasady';
import { nowyTeren, plan } from './mecz';

const mapy = (process.argv[2] ?? '13,342,22').split(',').map(Number);
let zle = 0;
const sprawdz = (co: string, ok: boolean, szczegol = ''): void => { if (!ok) zle++; console.log(`${ok ? 'ok ' : 'ZLE'} ${co}${szczegol ? `: ${szczegol}` : ''}`); };

// Zasady i mapa nie mogą używać funkcji, które w różnych przeglądarkach dają różne ostatnie cyfry
const niedokladne = ['src/mapa/swiat.ts', 'src/mapa/rozsyp.ts', 'src/mapa/szum.ts', ...readdirSync('src/gra').filter((f) => /^(bot|dowodca|dyplomata|grody|lokacje|ludy|mgla|obrys|ogien|palisada|partia|pole|stan|szyk|teren|trofea|ukladanie|walka|wojna|wspolna|zasady)\.ts$/.test(f)).map((f) => `src/gra/${f}`)]
  .flatMap((f) => readFileSync(f, 'utf8').split('\n').flatMap((l, i) => (/Math\.(sin|cos|tan|atan2?|exp|log\w*|pow|hypot|cbrt|random)\b|\w \*\* \w|Date\.now/.test(l) ? [`${f}:${i + 1}`] : [])));
sprawdz('zasady używają tylko dokładnej matematyki', !niedokladne.length, niedokladne.join(' '));

/** Pytania, które zadaje ekran: żadne nie może niczego zmienić w partii. */
function pytaj(s: Stan, n: number): void {
  const los = (k: number, ile: number) => Math.floor(hash(n, k, 77) * ile), g = los(0, 2), os = s.osadyGracza(g), o = os[los(1, os.length)], cel = s.osady[los(2, s.osady.length)], l = s.kraina.lokacje[los(3, s.kraina.lokacje.length)];
  if (!o) return;
  const x = o.x + los(4, 80) - 40, z = o.z + los(5, 80) - 40, b = s.budynki[los(6, s.budynki.length)];
  for (const rodzaj of ['pole', 'drwal', 'schody', 'przystan', 'studnia', 'spichlerz', 'karczma', 'browar', 'most', 'trebusz', 'wrota'] as Rodzaj[]) { s.czemuNie(g, { typ: 'buduj', osada: o.id, rodzaj, x, z, obrot: 0 }); s.ocena(o, rodzaj, x, z, 0); }
  s.czemuNie(g, { typ: 'osadnicy', osada: o.id, x: x * 1.5, z: z * 1.5 }); s.miejscNadWoda(o); s.sila(g); const w = s.wojna, moi = w.rotyGracza(g), ich = w.rotyGracza(1 - g), ids = moi.slice(0, 3).map((q) => q.id); w.starcie(cel.id, { gracz: g, wojsko: w.wojsko(o) }); w.prognoza(g, w.wojsko(o), cel.id); if (moi.length && ich.length) w.wPolu(moi, ich);
  for (const r of [{ typ: 'marsz', roty: ids, x, z, kat: 1, szer: 9 }, { typ: 'podziel', roty: ids }, { typ: 'polacz', roty: ids }, { typ: 'dodomu', roty: ids }, { typ: 'zbiorka', osada: o.id, x, z }] as Rozkaz[]) s.czemuNie(g, r);
  const q = { x, z, kat: 1, a: 2, b: 2, rodzaj: 'chata' as const }; s.zaMurem(o, q); s.planMuru(o, [q]); s.planMuru(cel); s.najslabszy(cel); w.ogien(cel, { x, z }); s.drogaOd(o, x, z); w.prognoza(g, w.wojsko(o), cel.id, 50);
  if (b) { s.ogien.lup(b); s.ogien.obok(b); s.ogien.wrog(b); s.ogien.studnia(g, b); s.czemuNie(g, { typ: 'marsz', roty: ids, x: b.x, z: b.z, kat: 0, szer: 0, naBudynek: b.id }); if (n % 5 === 1) w.dojdzie(b, o, g); }
  // Karta ulepszenia liczy, co by było po zmianie, i na chwilę udaje, że ta zmiana już zaszła
  if (b) { ulepszenie(s, s.osada(b.osada).gracz, b); s.zasieg(b); s.rakDo(b); for (const na of doWyboru(b.rodzaj)) s.czemuNie(s.osada(b.osada).gracz, { typ: 'przerob', budynek: b.id, na }); }
  radaUlepszen(s, g, os); s.strzelcy(cel); s.wLesie(g, { x, z }); for (const q of ich) s.mgla.widziRote(g, q);
  s.mgla.czesc(g); s.mgla.widzi(g, cel); w.straz(l); w.wrogowie(o.id); w.nazwa(0, o);
  s.czemuNie(g, { typ: 'zajmij', osada: o.id, lokacja: l.id, roty: [] }); s.kraina.potrzeba(o, l, 'zajmij'); s.daleko(o, l.x, l.z);
  // Karty trofeów szukają drogi do skarbu i miejsca na most, a przycisk pyta, kto to uniesie
  for (const co of GABLOTY) trofeaOsady(s, o, co, moi.slice(0, 2));
  oferty(s, o); trofeaRywala(cel); radaTrofeow(s, g, os); if (n % 5 === 2) { s.trofea.przeprawa(o); s.grody.gdzieWrota(o); }
  s.grody.przejscia(g); s.grody.bezSkarbu(g); s.grody.wolnych(o); if (b) s.grody.cel(o, b);
  for (const t of s.trofea.lista) { panelTrofeum(s, g, t, moi.slice(0, 2)); s.czemuNie(g, { typ: 'przynies', trofeum: t.id, osada: o.id, roty: ids }); }
  if (b) { const p = s.osada(b.osada); rzedyNagrody(s, p, b.rodzaj, b); rzedyGrodu(s, p, b.rodzaj, b); }
  kalendarz(s); spichlerz(s, g); radaPory(s, g); opisPola(s); s.pory.naZime(g); s.pory.naRok(g); s.pory.wObrazie(); s.wrocaNaPola(o);
  budynekGrodu(s, o); podOstrzalem(s, o); radaGrodu(s, g, os); for (const r of ['trebusz', 'wrota'] as Rodzaj[]) rzedyGrodu(s, o, r, { x, z });
  // Pytanie o rozebranie schodów na chwilę zamyka drogi i liczy je od nowa: najłatwiej tu o ślad w stanie gry
  if (b && n % 5 === 0) s.czemuNie(s.osada(b.osada).gracz, { typ: 'rozbierz', budynek: b.id });
}
/** Bot w roli człowieka: czyta prawdziwy stan, a rozkazy oddaje tam, gdzie oddaje je mysz. */
const czlowiek = (s: Stan, wydaj: (r: Parameters<Stan['rozkaz']>[1]) => string | null): Stan => new Proxy(s, { get: (t, k) => (k === 'rozkaz' ? (_: number, r: Parameters<Stan['rozkaz']>[1]) => wydaj(r) : Reflect.get(t, k, t)) });
const odtworz = (z: Zapis): Partia => { const p = new Partia(z.id, z.mapa, nowyTeren(z.mapa)), q = new Powtorka(p, z); while (q.tik()); return p; };
const kopia = (z: Zapis): Zapis => JSON.parse(JSON.stringify(z)) as Zapis;

for (const mapa of mapy) {
  // ───────── Zapis i powtórka partii z botem ─────────
  {
    const p = new Partia('a', mapa, nowyTeren(mapa)), ja = new Bot(0, plan(process.env.PLAN ?? 'rozwoj:zrs')), sterowany = czlowiek(p.stan, (r) => p.rozkaz(0, r)), slady: number[] = [];
    p.wpuscBota({ gracz: 1, od: 0, trudnosc: 1 });
    while (p.stan.wygral === null && p.tiki < 14000) { ja.krok(sterowany); p.krok(); if (p.tiki % 40 === 0) slady.push(odcisk(p.stan)); }
    const z = kopia(p.zapis(0)), q = new Partia('a', mapa, nowyTeren(mapa)), film = new Powtorka(q, z);
    let rozne = -1;
    while (film.tik()) { if (q.tiki % 3 === 0) pytaj(q.stan, q.tiki); if (q.tiki % 40 === 0 && rozne < 0 && odcisk(q.stan) !== slady[q.tiki / 40 - 1]) rozne = q.tiki; }
    sprawdz(`mapa ${mapa}: powtórka jest taka sama`, rozne < 0 && odcisk(q.stan) === odcisk(p.stan) && q.stan.wygral === p.stan.wygral, rozne < 0 ? `${Math.round(p.stan.czas / 60)} min, ${z.rozkazy.length} rozkazów, ${Math.round(JSON.stringify(z).length / 1024)} kB` : `różni się od tiku ${rozne}`);
  }
  // ───────── Dwa komputery ─────────
  {
    interface Komputer { w: Wspolna; bot: Bot; s: Stan; reszta: number; klatka: number; nast: number; skrzynka: { kiedy: number; t: string }[]; zapis: Zapis | null; stoi: number }
    let teraz = 0, lacze = true, nr = 0, zerwan = 0, rozjazdow = 0, czekal = 0, maxZapas = 0;
    const los = () => hash(++nr, mapa, 5), k: Komputer[] = [];
    const nadaj = (g: number) => (t: string) => { if (!lacze || !k[1 - g]) return; const s = k[1 - g].skrzynka, kiedy = teraz + 30 + los() * (mapa % 2 ? 60 : 260); s.push({ kiedy: Math.max(kiedy, s[s.length - 1]?.kiedy ?? 0), t }); };
    const nowy = (g: number, p: Partia): Komputer => { const w = new Wspolna(p, g, nadaj(g), (co) => { if (co === 'rozjazd') rozjazdow++; }, () => teraz); w.mojeTempo = g ? 2 : 4; return { w, bot: new Bot(g, plan(g ? 'rozwoj:rzw' : 'rozwoj:zrs')), s: czlowiek(p.stan, (r) => w.rozkaz(r)), reszta: 0, klatka: g ? 48 : 16, nast: 0, skrzynka: [], zapis: null, stoi: 0 }; };
    k.push(nowy(0, new Partia('b', mapa, nowyTeren(mapa)))); k.push(nowy(1, new Partia('b', mapa, nowyTeren(mapa))));
    k[0].w.witaj();
    let zerwij = 200000, wroci = Infinity;
    const koniec = () => k.every((q) => q.w.partia.stan.wygral !== null || q.w.partia.tiki >= 12000) && k[0].w.partia.tiki === k[1].w.partia.tiki;
    while (!koniec() && teraz < 4e6) {
      teraz += 4;
      if (teraz >= zerwij && lacze) { lacze = false; zerwan++; for (const q of k) q.skrzynka = []; zerwij = Infinity; wroci = teraz + 3000; }
      if (teraz >= wroci) {
        // Raz wraca z tym, co miał w pamięci, raz z zapisu sprzed chwili, a raz z pustymi rękami
        const co = zerwan % 3, z = k[1].zapis;
        if (co === 2 && z) k[1] = nowy(1, odtworz(kopia(z)));
        if (co === 0) k[1] = nowy(1, new Partia('b', mapa, nowyTeren(mapa)));
        lacze = true; for (const g of [0, 1]) k[g].w.podlacz(nadaj(g));
        k[0].w.witaj(); wroci = Infinity; zerwij = teraz + 180000;
      }
      for (const q of k) {
        while (q.skrzynka[0]?.kiedy <= teraz) { const { t } = q.skrzynka.shift()!, p = powitanie(t); if (p) { if (!p.odp) q.w.witaj(true); q.w.przywitany(p.ile); } else q.w.odbierz(t); }
        if (teraz < q.nast) continue;
        q.nast = teraz + q.klatka;
        const { partia: p } = q.w;
        if (teraz % 2000 < q.klatka) q.w.pinguj();
        if (teraz % 5000 < q.klatka) q.zapis = kopia(p.zapis(q.w.ja));
        if (q === k[0] && teraz % 400 < q.klatka) pytaj(p.stan, teraz);
        const przedtem = p.tiki;
        q.reszta = q.w.uplynelo(q.reszta, q.klatka / 1000, () => q.bot.krok(q.s));
        if (lacze && q.reszta >= TIK && p.tiki === przedtem) q.stoi += q.klatka;
        maxZapas = Math.max(maxZapas, q.w.zapas);
      }
    }
    czekal = k[0].stoi / teraz;
    const [a, b] = k.map((q) => q.w.partia), rowne = odcisk(a.stan) === odcisk(b.stan) && JSON.stringify(a.rozkazy) === JSON.stringify(b.rozkazy);
    sprawdz(`mapa ${mapa}: dwa komputery kończą tą samą partią`, rowne && !rozjazdow && a.tiki > 2000, `${Math.round(a.stan.czas / 60)} min gry w ${Math.round(teraz / 60000)} min, ${a.rozkazy.length} rozkazów, zerwań ${zerwan}, rozjazdów ${rozjazdow}, czekania ${Math.round(czekal * 100)}%, zapas do ${maxZapas} tików, wygrał ${a.stan.wygral}`);
  }
}
process.exit(zle ? 1 : 0);
