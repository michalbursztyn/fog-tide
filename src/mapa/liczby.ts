// Matematyka, która w każdej przeglądarce daje co do bitu ten sam wynik. Zwykłe Math.sin czy Math.hypot mogą się
// różnić na ostatnim miejscu, a w grze przez internet z takiej różnicy po chwili robią się dwie różne partie.
// Dodawanie, mnożenie, dzielenie i Math.sqrt są dokładne wszędzie, więc reszta jest zbudowana tylko z nich.
export const kw = (v: number): number => v * v;
export const hypot = (a: number, b: number): number => Math.sqrt(a * a + b * b);
/** Potęga o wykładniku całkowitym. */
export function potega(a: number, n: number): number { let w = 1; for (let i = 0; i < n; i++) w *= a; return w; }

const PI2 = 1.57079632673412561417, PI2_RESZTA = 6.07710050650619224932e-11, INV = 6.36619772367581382433e-1;
/** Sinus i cosinus dla kąta najwyżej ćwierć pełnego obrotu; `y` to reszta poniżej dokładności `x`. */
function maly(x: number, y: number): number {
  const z = x * x, v = z * x, r = 8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)));
  return x - (z * (0.5 * y - v * r) - y - v * -1.66666666666666324348e-1);
}
function malyCos(x: number, y: number): number {
  const z = x * x, w = z * z, r = z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * 2.48015872894767294178e-5)) + w * w * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 + z * -1.13596475577881948265e-11));
  const h = 0.5 * z, u = 1 - h;
  return u + (1 - u - h + (z * r - x * y));
}
function obrot(x: number, cwiartka: number): number {
  const n = Math.round(x * INV), r = x - n * PI2, w = n * PI2_RESZTA, a = r - w, b = r - a - w;
  const q = (n + cwiartka) & 3, v = q & 1 ? malyCos(a, b) : maly(a, b);
  return q & 2 ? -v : v;
}
export const sin = (x: number): number => obrot(x, 0);
export const cos = (x: number): number => obrot(x, 1);

const AT = [3.33333333333329318027e-1, -1.99999999998764832476e-1, 1.42857142725034663711e-1, -1.11111104054623557880e-1, 9.09088713343650656196e-2, -7.69187620504482999495e-2, 6.66107313738753120669e-2, -5.83357013379057348645e-2, 4.97687799461593236017e-2, -3.65315727442169155270e-2, 1.62858201153657823623e-2];
/** Arcus tangens liczby nieujemnej. */
function atan(x: number): number {
  let baza = 0, t = x;
  if (x >= 2.4375) { baza = 1.57079632679489655800; t = -1 / x; } else if (x >= 1.1875) { baza = 9.82793723247329054082e-1; t = (x - 1.5) / (1 + 1.5 * x); } else if (x >= 0.6875) { baza = 7.85398163397448278999e-1; t = (x - 1) / (x + 1); } else if (x >= 0.4375) { baza = 4.63647609000806093515e-1; t = (2 * x - 1) / (2 + x); }
  const z = t * t;
  let s = 0;
  for (let i = 10; i >= 0; i--) s = AT[i] + z * s;
  return baza - (t * (z * s) - t);
}
export function atan2(y: number, x: number): number {
  if (!x && !y) return 0;
  const a = x ? atan(Math.abs(y / x)) : Math.PI / 2, k = x < 0 ? Math.PI - a : a;
  return y < 0 ? -k : k;
}
/** Potęga liczby e dla argumentów ujemnych; mapa używa jej do przenikania krain. */
export function exp(x: number): number {
  if (x < -700) return 0;
  const n = Math.round(x * 1.44269504088896338700), hi = x - n * 6.93147180369123816490e-1, lo = n * 1.90821492927058770002e-10, r = hi - lo, t = r * r;
  const c = r - t * (1.66666666666666019037e-1 + t * (-2.77777777770155933842e-3 + t * (6.61375632143793436117e-5 + t * (-1.65339022054652515390e-6 + t * 4.13813679705723846039e-8))));
  let y = 1 - (lo - (r * c) / (2 - c) - hi);
  for (let i = 0; i < n; i++) y *= 2;
  for (let i = 0; i > n; i--) y /= 2;
  return y;
}
/** `v` do potęgi około 1,3, z samych pierwiastków. */
export function troche(v: number): number { const a = Math.sqrt(Math.sqrt(v)), b = Math.sqrt(Math.sqrt(Math.sqrt(a))); return v * a * b * Math.sqrt(b); }
