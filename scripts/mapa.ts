// Sprawdza mapy bez grafiki: czy wszędzie da się dojść i czy w każdym biomie jest miejsce do gry.
import { BIOMOW, N, NAZWY, POZIOMY, pole, stworz } from '../src/mapa/swiat';
const od = Number(process.argv[2] ?? 1), doo = Number(process.argv[3] ?? od), rysuj = process.argv[4] === 'rysuj'; let zle = 0;
for (let seed = od; seed <= doo; seed++) {
  const t0 = performance.now(), w = stworz(seed), ms = performance.now() - t0, vis = new Uint8Array(N * N), st = [pole(w.znaki[0].x, w.znaki[0].z + 6)]; vis[st[0]] = 1;
  while (st.length) { const i = st.pop()!, x = i % N; for (const j of [x ? i - 1 : i, x < N - 1 ? i + 1 : i, i - N, i + N]) if (j >= 0 && j < N * N && !vis[j] && w.chodliwe[j]) { vis[j] = 1; st.push(j); } }
  const ile = Array(BIOMOW).fill(0), chodz = Array(BIOMOW).fill(0), dost = Array(BIOMOW).fill(0), lv = [0, 0, 0, 0, 0]; for (let i = 0; i < N * N; i++) { ile[w.biom[i]]++; lv[w.poziom[i]]++; if (w.chodliwe[i]) { chodz[w.biom[i]]++; if (vis[i]) dost[w.biom[i]]++; } }
  const near = (p: { x: number; z: number }) => { for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) if (vis[pole(p.x + a, p.z + b)]) return true; return false; };
  const zn = w.znaki.filter((p) => !near(p)).map((p) => NAZWY[p.biom]), mi = w.miejsca.filter((p) => !near(p)).length, malo = ile.map((n, b) => [n, dost[b] / n, w.miejsca.filter((m) => m.biom === b).length]);
  const problem = zn.length || malo.some(([n, d, m]) => n < 4500 || d < 0.45 || m < 2); if (problem) zle++;
  if (od === doo || problem) { console.log(`mapa ${seed}: ${ms.toFixed(0)} ms, podejść ${w.podejscia.length}, miejsc ${w.miejsca.length} (bez dojścia ${mi}), znaki bez dojścia: ${zn.join(', ') || 'brak'}; poziomy % ${lv.map((n) => (n / N / N * 100).toFixed(0)).join('/')}`); malo.forEach(([n, d, m], b) => console.log('  ', NAZWY[b].padEnd(12), `${(n / N / N * 100).toFixed(0)}% mapy`.padEnd(10), `dostępne ${(d * 100).toFixed(0)}%`.padEnd(15), `miejsc ${m}`)); }
  if (rysuj) for (let z = 0; z < N; z += 6) console.log(Array.from({ length: N / 3 | 0 }, (_, i) => { const p = pole(i * 3, z); return w.podejscia.some((q) => Math.hypot(q.x - i * 3, q.z - z) < 3) ? '#' : w.rzeka[p] < 3 ? '~' : 'LBTWGPK'[w.biom[p]].toLowerCase() === 'x' ? '' : String(w.poziom[p]); }).join('') + '  ' + Array.from({ length: N / 6 | 0 }, (_, i) => 'LBTWGPK'[w.biom[pole(i * 6, z)]]).join(''));
}
console.log(`mapy ${od}..${doo}: z problemem ${zle}`); void POZIOMY;
