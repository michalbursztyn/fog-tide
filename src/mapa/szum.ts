// Losowość z ziarna: ten sam numer mapy daje zawsze ten sam świat.
export function hash(x: number, y: number, s: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const sm = (t: number) => t * t * (3 - 2 * t);
export function noise(x: number, y: number, s: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export const fbm = (x: number, y: number, s: number) => noise(x, y, s) * 0.55 + noise(x * 2.1, y * 2.1, s + 1) * 0.3 + noise(x * 4.3, y * 4.3, s + 2) * 0.15;
/** Gładkie przejście 0..1; działa też, gdy a > b. */
export const ramp = (a: number, b: number, v: number) => sm(Math.min(1, Math.max(0, (v - a) / (b - a))));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Generator kolejnych liczb do budowania brył. */
export function dice(seed: number): (a?: number, b?: number) => number { let i = 0; return (a = 0, b = 1) => a + (b - a) * hash(++i, seed * 7 + 3, 911); }
