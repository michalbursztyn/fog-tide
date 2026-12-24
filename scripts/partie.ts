// Całe partie do zwycięstwa: ile trwają, kto wygrywa i co się w nich dzieje. Każda para planów gra z obu stron mapy.
// npx tsx scripts/partie.ts <układy> <najwięcej minut> [plan/plan,...] [opis]
import { ile } from '../src/gra/walka';
import type { Zdarzenie } from '../src/gra/stan';
import { nowyStan, plan, rozegraj } from './mecz';

const minuty = Number(process.argv[3]), pary = (process.argv[4] ?? 'rozwoj:zrs/rozwoj:zrs').split(',').map((t) => t.split('/')), opisuj = process.argv[5] === 'opis';
const czas = (t: number) => `${String(Math.floor(t / 60)).padStart(2)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
for (const u of process.argv[2].split(',').map(Number)) for (const [a, b] of pary) for (const [l, p] of a === b ? [[a, b]] : [[a, b], [b, a]]) {
  const s = nowyStan(u), ilosc: Record<string, number> = {}, licz = (k: string) => (ilosc[k] = (ilosc[k] ?? 0) + 1);
  let nast = 0;
  const zdarzenie = (z: Zdarzenie) => {
    if (z.typ === 'lud') { if (z.co !== 'prosi') licz(z.co); if ((z.co === 'umowa' || z.co === 'sojusz') && !ilosc[`${z.co}Od`]) ilosc[`${z.co}Od`] = Math.round(s.czas / 60); if (opisuj && z.co !== 'prosi') console.log(`  ${czas(s.czas)} ${z.lud} ${z.co} ${z.gracz < 0 ? '' : s.gracze[z.gracz].nazwa} [${s.ludy.lud(z.lokacja)!.przychylnosc.map(Math.round)}]`); return; }
    if (z.typ !== 'wojna') return;
    if (z.co === 'wynik') licz(!z.miejsce ? 'pole' : s.osady.some((o) => o.id === z.miejsce) || !s.kraina.lokacja(z.miejsce) ? 'szturmy' : z.na < 0 ? 'bestie' : 'lokacje');
    if (['zburzona', 'budzi', 'padl', 'spladrowal'].includes(z.co)) licz(z.co);
    if (opisuj && z.co !== 'idzie' && z.co !== 'walka') console.log(`  ${czas(s.czas)} ${z.co} kto ${z.kto} na ${z.na} ${z.nazwa ?? s.wojna.nazwa(z.miejsce)} ${z.wygrana ?? ''} ${z.polegli ? z.polegli.map(ile).join('/') : ''} ${z.lup ? JSON.stringify(z.lup) : ''} ${z.boss ?? ''}`);
  };
  rozegraj(s, [plan(l), plan(p)], minuty, zdarzenie, () => {
    if (!opisuj || s.czas < nast) return;
    nast += 300;
    console.log(`${czas(s.czas)} ` + s.gracze.map((g) => `${g.nazwa}: osad ${s.osadyGracza(g.id).length}, ludzi ${s.osadyGracza(g.id).reduce((n, o) => n + s.mieszkancy(o), 0)}, wojska ${s.osadyGracza(g.id).reduce((n, o) => n + s.wojskaOsady(o), 0)}/${s.osadyGracza(g.id).reduce((n, o) => n + s.miejscWojownikow(o), 0)}, mury ${s.osadyGracza(g.id).map((o) => o.mur).join('')}, zywnosc ${Math.round(g.zywnosc)} ${Math.round(g.bilans.zywnosc)}, mat ${Math.round(g.material)} +${Math.round(g.bilans.material)}, trofea ${g.trofea.length}`).join(' | '));
  });
  const w = s.wygral === null ? 'nikt' : s.wygral ? p : l;
  console.log(`${u} ${l} ${p} wygral ${s.wygral === null ? '-' : s.gracze[s.wygral].nazwa} ${w} ${(s.czas / 60).toFixed(1)} ${Object.entries(ilosc).map(([k, n]) => `${k} ${n}`).join(' ')}`);
}
