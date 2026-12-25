// Stosy przy głównym budynku, które rosną razem z zapasami, i proporczyki doświadczonych oddziałów.
import { hex, type Bryla, type V } from '../mapa/bryly';
import { hash } from '../mapa/szum';
import { Budowla, GRACZ, KOL, MODELE, razy } from './modele';
import { Cialo, DLON } from './modeleCialo';
import { K } from './modeleWojska';
import { ZNAKI_ODDZIALOW } from './napisyZnakow';

const LEN = hex('#a89a78'), PLOTNO = hex('#e6dcc0');
const worek = (b: Budowla, x: number, z: number, k: number, y = 0): Budowla => { const kol = razy(LEN, 0.8 + hash(Math.round(x * 9), Math.round(z * 9), 701) * 0.4); b.rura([[x, y, z], [x, y + 0.3 * k, z], [x, y + 0.6 * k, z], [x, y + 0.7 * k, z], [x, y + 0.8 * k, z]], [0.3 * k, 0.38 * k, 0.22 * k, 0.09 * k, 0.16 * k], 7, () => kol); return b; };
/** Drewno i kamień: każdy stopień dokłada warstwę bali, a od trzeciego także ciosane bloki i deski. */
function drewno(n: number): Budowla {
  const b = new Budowla(702), rzedy = Math.min(4, n), W = 0.31;
  for (const x of [-0.8, 0.8]) b.blok(x, -0.15, -0.1, 0.16, 0.25, rzedy * 0.66 + 0.5, KOL.belka);
  for (let r = 0; r < rzedy; r++) for (let i = 0; i < rzedy + 1 - r; i++) { const z = -0.1 + (i - (rzedy - r) / 2) * W * 2, y = 0.1 + W + r * W * 1.72, k = razy(i % 2 ? KOL.belka : KOL.deska, 0.85 + hash(i, r, 702) * 0.5), o = (hash(i, r, 703) - 0.5) * 0.24; b.drag([-1.15 + o, y, z], [1.15 + o, y, z], W * 0.94, k); for (const e of [-1, 1]) b.rura([[e * 1.15 + o, y, z], [e * 1.17 + o, y, z]], [W * 0.88, W * 0.02], 7, () => KOL.slomka); }
  const ciosy = [0, 0, 3, 6, 10][n - 1];
  for (let i = 0; i < ciosy; i++) { const p = i < 5 ? 0 : i < 8 ? 1 : 2, w = p === 0 ? i : p === 1 ? i - 5 : i - 8; b.kostka(-1.75 - (p === 0 && w > 2 ? 0.52 : 0), p * 0.42, (w % 3) * 0.6 - 0.6 + p * 0.25, 0.5, 0.42, 0.56, razy(KOL.kamien, 0.95 + hash(i, 4, 702) * 0.35)); }
  if (n > 3) for (let i = 0; i < (n - 3) * 3; i++) b.blok(1.85, i * 0.13, -0.1 + (i % 2) * 0.05, 0.75, 0.1, 2.1, razy(KOL.jasna, 0.85 + (i % 3) * 0.12));
  return b;
}
/** Zboże: worki i snopy, a od trzeciego stopnia stóg pod daszkiem. */
function zboze(n: number): Budowla {
  const b = new Budowla(704), W: [number, number, number, number][] = [[0.2, 0.7, 1, 0], [-0.55, 0.85, 0.95, 0], [0.95, 0.75, 1.05, 0], [-0.15, 0.85, 0.9, 0.62], [0.55, 0.75, 0.9, 0.66], [1.6, 0.6, 1, 0], [-1.25, 0.8, 1, 0], [1.25, 0.65, 0.85, 0.66]];
  for (const [x, z, k, y] of W.slice(0, [2, 4, 5, 7, 8][n - 1])) worek(b, x, z, k, y);
  if (n > 1) b.snopek(-1.1, -0.1, 0.95).snopek(1.2, -0.25, 1);
  if (n < 3) return n > 1 ? b.beczka(0.2, -0.35, 0.9) : b;
  const r = n === 3 ? 0.85 : n === 4 ? 1.05 : 1.25, h = n === 3 ? 1.1 : n === 4 ? 1.6 : 2.2;
  b.rura([[0, -0.1, -0.6], [0, h * 0.6, -0.6], [0, h, -0.6]], [r * 0.86, r, r * 0.92], 9, (t) => razy(KOL.slomka, 0.85 + t * 0.25)); b.daszek(0, h - 0.04, -0.6, r * 1.12, r * 1.05, KOL.strzecha, 9, 0).slup(0, h + r * 0.8, -0.6, 0.6, 0.09, KOL.belka);
  return b;
}
/** Proporczyk oddziału: jasne płótno z wyciętym końcem i znak w barwie gracza po obu stronach. */
function znak(nr: number): Cialo {
  const b = new Cialo(710 + nr), [x, , z] = [DLON[0], DLON[1], DLON[2]];
  b.drag([x, 0.1, z], [x, 3.5, z], 0.045, KOL.jasna).daszek(x, 3.45, z, 0.09, 0.36, K.ostrze, 4, 0);
  b.staw({ os: 'pion', x, z, luz: 0.2, chod: 0.22 }, () => {
    const plat = (w: [number, number][], d: number, kol: V, tryb: number): void => { for (const s of [1, -1]) for (let i = 1; i + 1 < w.length; i++) { const P = ([u, v]: [number, number]): V => [x + s * d, 2.8 + v, z + 0.05 + u], q: [V, V, V] = [P(w[0]), P(w[i]), P(w[i + 1])], pole = (w[i][0] - w[0][0]) * (w[i + 1][1] - w[0][1]) - (w[i + 1][0] - w[0][0]) * (w[i][1] - w[0][1]); if (pole * s > 0) b.tri(q[0], q[2], q[1], kol, tryb); else b.tri(q[0], q[1], q[2], kol, tryb); } };
    plat([[0, -0.5], [1.05, -0.5], [1.05, 0.5], [0, 0.5]], 0.015, PLOTNO, 6); plat([[1.05, -0.5], [1.55, -0.5], [1.05, 0]], 0.015, PLOTNO, 6); plat([[1.05, 0], [1.55, 0.5], [1.05, 0.5]], 0.015, PLOTNO, 6);
    plat([[0, -0.5], [0.09, -0.5], [0.09, 0.5], [0, 0.5]], 0.028, GRACZ, 1);
    for (const w of ZNAKI_ODDZIALOW[nr].ksztalt) plat(w.map(([u, v]): [number, number] => [0.62 + u * 0.4, v * 0.4]), 0.03, GRACZ, 1);
  });
  return b;
}
export const STOPNI = 5;
export const PROPORCZYKI = ZNAKI_ODDZIALOW.map((_, i) => `znak${i + 1}`);
Object.assign(MODELE, {
  ...Object.fromEntries(Array.from({ length: STOPNI }, (_, i) => [[`stosDrewna${i + 1}`, () => drewno(i + 1)], [`stosZboza${i + 1}`, () => zboze(i + 1)]] as const).flat()),
  ...Object.fromEntries(PROPORCZYKI.map((k, i) => [k, () => znak(i)])),
} satisfies Record<string, () => Bryla>);
