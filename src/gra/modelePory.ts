// Rzeczy, które stoją przy rzece z powodu pór roku: tyczki przy brodach, które zalewa wiosna, i tratwa przewoźników.
import { hex, type Bryla } from '../mapa/bryly';
import { hash } from '../mapa/szum';
import { Budowla, KOL, MODELE, razy } from './modele';

const SLOMA = hex('#cbb060'), SZMATA = hex('#b03a28'), SZNUR = hex('#8d7a55');

/** Tyczka z wiechą: do zaznaczonych kresek sięga woda po roztopach. */
function tyczka(): Budowla {
  const b = new Budowla(781);
  b.drag([0, -0.6, 0], [0.12, 3.3, 0.05], 0.09, KOL.jasna);
  for (const [y, k] of [[0.75, 0.6], [1.05, 1.7], [1.35, 0.6]] as const) b.rura([[0.03, y, 0.01], [0.04, y + 0.14, 0.02]], [0.125, 0.125], 6, () => razy(KOL.tynk, k));
  for (let i = 0; i < 9; i++) { const a = i * 2.4; b.drag([0.1, 2.75, 0.04], [0.1 + Math.cos(a) * (0.28 + hash(i, 1, 78) * 0.14), 3.25 + hash(i, 2, 78) * 0.35, 0.04 + Math.sin(a) * 0.32], 0.045, SLOMA); }
  b.rura([[0.09, 2.62, 0.04], [0.1, 2.8, 0.04]], [0.15, 0.15], 6, () => SZNUR);
  return b.blok(0.5, 2.05, 0.04, 0.78, 0.46, 0.05, SZMATA, { kat: 0.1 });
}
/** Osiem bali związanych sznurem; wóz stoi na nich w całości. */
function tratwa(): Budowla {
  const b = new Budowla(782);
  for (let i = 0; i < 8; i++) { const z = (i - 3.5) * 0.36, d = 0.12 * hash(i, 1, 82); b.rura([[-2.1 - d, 0, z], [0, 0.02, z], [2.1 + d, 0, z]], [0.19, 0.2, 0.18], 6, () => razy(i % 3 ? KOL.belka : KOL.deska, 0.9 + 0.3 * hash(i, 2, 82))); }
  for (const x of [-1.4, 1.4]) b.drag([x, 0.2, -1.45], [x, 0.2, 1.45], 0.09, KOL.jasna);
  for (const e of [-1, 1]) b.drag([1.75, 0.15, e * 1.3], [1.75, 1.05, e * 1.3], 0.07, KOL.belka);
  return b.drag([-2.2, 0.5, 1.5], [-3.6, -0.5, 1.9], 0.06, KOL.jasna);
}
Object.assign(MODELE, { tyczka, tratwa } satisfies Record<string, () => Bryla>);
