// Boty grają bez obrazu tymi samymi regułami co człowiek. Balans ma wynikać z pomiaru, nie z wrażenia.
// npx tsx scripts/gra.ts <układy po przecinku> <minuty> <plany po przecinku> [opis|przebieg]
// Dwa plany złączone znakiem / grają przeciwko sobie, na przykład rozwoj:zrs/rozwoj:zrs-.
import { SKARBOW } from '../src/gra/zasady';
import { nowyStan, plan, rozegraj } from './mecz';

const [ukl, minuty, plany, opis] = [process.argv[2].split(',').map(Number), Number(process.argv[3]), process.argv[4].split(','), process.argv[5]];

for (const u of ukl) {
  for (const p of plany) {
    const t0 = performance.now(), s = nowyStan(u), kiedy: string[][] = [[], []], cz = () => `${Math.floor(s.czas / 60)}:${String(Math.floor(s.czas % 60)).padStart(2, '0')}`;
    let glodne = 0;
    const wyniki = rozegraj(s, [plan(p.split('/')[0]), plan(p.split('/')[1] ?? p)], minuty, (z) => {
      if (z.typ === 'ulepszona') { const o = s.osada(z.osada); kiedy[o.gracz].push(`${o.nazwa} ${o.poziom + 1} (${o.kierunek}) ${cz()}`); }
      if (z.typ === 'zalozona' && s.czas > 1) { const o = s.osada(z.osada); kiedy[o.gracz].push(`NOWA ${o.nazwa} b${o.biom} ${cz()}`); }
      if (z.typ === 'teren' && z.co !== 'wyruszyli' && z.co !== 'wrocili') kiedy[z.gracz].push(`${z.co} ${s.kraina.lokacja(z.lokacja)!.typ} ${cz()}`);
      if (z.typ === 'glod') glodne++;
    }, () => {
      if (opis !== 'przebieg' || s.czas % 60) return;
      const g = s.gracze[0];
      console.log(`   ${cz()} żywność ${g.zywnosc.toFixed(0)} (${g.bilans.zywnosc.toFixed(0)}), materiały ${g.material.toFixed(0)} (${g.bilans.material.toFixed(0)}), ${s.osadyGracza(0).map((o) => `${o.nazwa}: poz ${o.poziom + 1}, ludzie ${s.mieszkancy(o)}/${s.miejsc(o)}, wolni ${o.wolni}, poza ${s.kraina.poza(o.id).ludzie}, woj ${s.wojskaOsady(o)}, bud ${s.budynkiOsady(o.id).map((b) => b.rodzaj[0] + (b.budowa ? '.' : '')).join('')}`).join(' | ')}`);
    });
    console.log(`u${u} ${p} ${minuty} min: ` + wyniki.map((r, g) => `[${r.punkty}] osad ${s.osadyGracza(g).length}, ludzi ${r.ludzi}, żyw ${r.zywnosc.toFixed(0)}, mat ${r.material.toFixed(0)}, zapas ${s.gracze[g].zywnosc.toFixed(0)}/${s.gracze[g].material.toFixed(0)}, skarby ${SKARBOW.filter((q) => s.kraina.ma(g, q)).join(' ') || 'brak'}`).join('  ||  ') + `  głód ${glodne}, ${(performance.now() - t0).toFixed(0)} ms`);
    if (opis) kiedy.forEach((k, g) => console.log(`   ${g}: ${k.join(', ')}`));
  }
}
