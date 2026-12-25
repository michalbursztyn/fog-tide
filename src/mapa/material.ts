import * as THREE from 'three';
import { AKCENT } from './duszki';
import { hash } from './szum';
import { N, POZIOMY } from './swiat';

/** Bok tekstury ziemi: osiem punktów na pole. */
export const MALUNEK = N * 8;
const c3 = (h: string) => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); };
/** Ziemia każdego biomu: ciemna, zwykła, jasna, łata, ścieżka, ściółka. */
const ZIEMIA = [
  ['#2c2e1b', '#3b3d25', '#4a482c', '#5a5232', '#4c3d2b', '#554628'], // Łęgi
  ['#1d2317', '#293020', '#363c25', '#3d4a26', '#3a2f22', '#3a2b1d'], // Stary Bór
  ['#1e2018', '#2a2c1d', '#363822', '#3d4424', '#302819', '#282116'], // Topielisko
  ['#322d25', '#433c2f', '#514836', '#4a3a41', '#51453a', '#43382c'], // Wrzosowiska
  ['#373a38', '#484b47', '#575952', '#949ca4', '#514e47', '#4c422b'], // Turnie
  ['#1a1716', '#272322', '#353030', '#443d3a', '#3c3531', '#120f0e'], // Popielisko
  ['#5f5644', '#756b54', '#867b62', '#6b6242', '#908570', '#5b513d'], // Kościska
  ['#2a321d', '#363f25', '#434b2c', '#505431', '#554d34', '#453c27'], // Polana
];
/** Ściany skalne: szczelina, cień, skała, wychodnia. */
const SKALA = [['#2b231a', '#4a3b2a', '#614d36', '#75603f'], ['#1b1c19', '#34362f', '#4a4b41', '#5a5b4c'], ['#17140f', '#2b251b', '#3b3324', '#4a402b'], ['#2b2727', '#4a4441', '#625a54', '#766c62'], ['#23262a', '#41464b', '#5b6166', '#757b7f'], ['#0f0d0e', '#201d1f', '#322d2f', '#474042'], ['#4d4335', '#716752', '#8d826a', '#a39880'], ['#26241d', '#444036', '#5b5648', '#6f6a59']];

function szumTex(): THREE.DataTexture {
  const S = 256, d = new Uint8Array(S * S * 4), sm = (t: number) => t * t * (3 - 2 * t);
  const per = (f: number, s: number, okt: number) => { const o = new Float32Array(S * S); let amp = 0.5, sum = 0; for (let k = 0; k < okt; k++, f *= 2, amp *= 0.5) { sum += amp; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = (x / S) * f, v = (y / S) * f, a = u | 0, b = v | 0, p = sm(u - a), q = sm(v - b), h = (i: number, j: number) => hash(i % f, j % f, s + k * 13); o[y * S + x] += amp * ((h(a, b) * (1 - p) + h(a + 1, b) * p) * (1 - q) + (h(a, b + 1) * (1 - p) + h(a + 1, b + 1) * p) * q); } } return o.map((v) => Math.min(1, Math.max(0, (v / sum - 0.5) * 1.5 + 0.5))); };
  const a = per(8, 1, 4), b = per(24, 2, 3), g = per(16, 5, 2); for (let i = 0; i < S * S; i++) { d[i * 4] = a[i] * 255; d[i * 4 + 1] = b[i] * 255; d[i * 4 + 2] = hash(i, 3, 9) * 255; d[i * 4 + 3] = (1 - Math.abs(g[i] * 2 - 1)) * 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
function szum3(): THREE.Data3DTexture {
  const S = 48, d = new Uint8Array(S * S * S * 2), sm = (t: number) => t * t * (3 - 2 * t);
  for (let c = 0; c < 2; c++) { const acc = new Float32Array(S * S * S); let amp = 0.5, sum = 0; for (const f of [4, 8, 16]) { const h = (x: number, y: number, z: number) => hash((x % f) + (y % f) * f, z % f, f * 7 + c); for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const X = (x / S) * f, Y = (y / S) * f, Z = (z / S) * f, i = X | 0, j = Y | 0, k = Z | 0, u = sm(X - i), v = sm(Y - j), w = sm(Z - k), p = (q: number) => (h(i, j, q) * (1 - u) + h(i + 1, j, q) * u) * (1 - v) + (h(i, j + 1, q) * (1 - u) + h(i + 1, j + 1, q) * u) * v; acc[(z * S + y) * S + x] += amp * (p(k) * (1 - w) + p(k + 1) * w); } sum += amp; amp *= 0.5; } for (let q = 0; q < acc.length; q++) d[q * 2 + c] = Math.max(0, Math.min(255, ((acc[q] / sum - 0.5) * 1.5 + 0.5) * 255)); }
  const t = new THREE.Data3DTexture(d, S, S, S); t.format = THREE.RGFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

/** Wspólne wartości wszystkich materiałów: zmiana w jednym miejscu działa wszędzie. */
export const U = {
  uTime: { value: 0 }, uRight: { value: new THREE.Vector3(1, 0, 0) }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uSunRight: { value: new THREE.Vector3() }, uSunUp: { value: new THREE.Vector3() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Vector3() }, uSkyCol: { value: new THREE.Vector3() }, uGndCol: { value: new THREE.Vector3() }, uSunM: { value: new THREE.Matrix4() }, uChmury: { value: 0.5 }, uSwiec: { value: 1 },
  tNoise: { value: szumTex() }, tShadow: { value: null as THREE.Texture | null }, tGlow: { value: null as THREE.Texture | null }, tGround: { value: null as THREE.Texture | null }, tBiom: { value: null as THREE.Texture | null }, tH: { value: null as THREE.Texture | null }, tAtlas: { value: null as THREE.Texture | null }, tMask: { value: null as THREE.Texture | null }, tN3: { value: szum3() },
  uZ: { value: ZIEMIA.flat().map(c3) }, uK: { value: SKALA.flat().map(c3) }, uAcc: { value: Array.from({ length: 64 }, (_, i) => c3(AKCENT[i] ?? '#000000')) }, uPoz: { value: 0 }, uLv: { value: POZIOMY }, uTexel: { value: 0.15 },
  /** Ile jest teraz w obrazie wiosny, lata, jesieni i zimy, i brody, które zalewa wiosna: miejsce, promień, 1. */
  uPory: { value: new THREE.Vector4(0, 0, 0, 0) }, uZalane: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 1, 0)) },
};
const WSP = `
precision highp float; precision highp sampler3D;
uniform sampler2D tNoise, tShadow, tGlow, tGround, tBiom, tH, tAtlas, tMask; uniform vec3 uSunDir, uSunCol, uSkyCol, uGndCol, uRight, uUp, uSunRight, uSunUp; uniform mat4 uSunM; uniform float uTime, uChmury, uSwiec, uPoz, uTexel; uniform vec3 uZ[48], uK[32], uAcc[64]; uniform float uLv[5]; uniform vec4 uPory;
const float N = ${N}.0;
float cien(vec3 p, float b){ vec3 s = (uSunM * vec4(p, 1.0)).xyz * 0.5 + 0.5; if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0) return 1.0; return step(s.z - b, texture2D(tShadow, s.xy).r); }
float chmury(vec2 p){ float n = texture2D(tNoise, p * 0.0032 + uTime * vec2(0.0016, 0.0009)).r * 0.75 + texture2D(tNoise, p * 0.011 - uTime * vec2(0.001, 0.002)).g * 0.25; return mix(1.0, smoothstep(0.40, 0.58, n), uChmury); }
float stopnie(float x){ return x < 0.10 ? 0.0 : x < 0.34 ? 0.34 : x < 0.62 ? 0.66 : 1.0; }
vec3 oswietl(vec3 alb, vec3 n, vec3 wp, float sh, float prz){
  float nl = dot(n, uSunDir), l = stopnie(clamp(nl * (1.0 - prz) + prz, 0.0, 1.0) * sh * (0.35 + 0.65 * chmury(wp.xz)));
  vec3 amb = mix(uGndCol, uSkyCol, clamp(n.y * 0.5 + 0.5, 0.0, 1.0)); vec4 g = texture2D(tGlow, wp.xz / N); float dy = wp.y - g.a * 40.0;
  return alb * (uSunCol * l + amb + g.rgb * uSwiec * 4.0 * exp(-dy * dy * 0.05)); }
`;
/** Pory roku na ziemi, roślinach i dachach. */
const PORY_ROKU = `
float jasno(vec3 c){ return dot(c, vec3(0.3, 0.59, 0.11)); }
// Śnieg kładzie się najpierw łatami, a na końcu na wszystkim, co nie jest strome; \`mniej\` zostawia gołe ścieżki.
vec3 snieg(vec3 c, vec3 p, float ny, float mniej){
  if (uPory.w <= 0.0) return c;
  float a = texture2D(tNoise, p.xz / 37.0).g, b = texture2D(tNoise, floor(p.xz * 5.0 + p.y * 2.0) / 256.0 * 3.0).b;
  float ile = ny * 0.95 + (a - 0.5) * 0.4 + (b - 0.5) * 0.2 + (uPory.w - 1.0) * 1.15 - mniej;
  return ile > 0.55 ? vec3(0.40, 0.44, 0.50) * (0.84 + 0.30 * texture2D(tNoise, p.xz / 23.0).r) * (b > 0.9 ? 1.1 : 1.0) : ile > 0.48 ? mix(c, vec3(0.34, 0.38, 0.44), 0.5) : c; }
// Trawiasta ziemia: wiosną soczysta, latem wypalona łatami, jesienią ruda.
vec3 naZiemi(vec3 c, vec3 p, int b, float ny, float mniej){
  if (uPory.x + uPory.y + uPory.z + uPory.w <= 0.0) return c;
  if (b != 2 && b != 4 && b != 5 && b != 6) {
    float j = jasno(c), n = texture2D(tNoise, p.xz / 58.0).r + (texture2D(tNoise, p.xz / 13.0).g - 0.5) * 0.45;
    c = mix(c, c * vec3(0.86, 1.16, 0.78), uPory.x * 0.7);
    c = mix(c, j * vec3(1.95, 1.32, 0.52), uPory.y * (n > 0.55 ? 0.62 : n > 0.48 ? 0.34 : 0.10));
    c = mix(c, j * vec3(1.75, 1.02, 0.42), uPory.z * (n > 0.52 ? 0.55 : 0.28)); }
  return snieg(c, p, ny, mniej); }
`;
const mat = (vs: string, fs: string, extra: THREE.ShaderMaterialParameters = {}, u: Record<string, THREE.IUniform> = {}) => new THREE.ShaderMaterial({ uniforms: { ...U, ...u } as never, vertexShader: WSP + vs, fragmentShader: WSP + fs, ...extra });

// ───────── Ziemia ─────────
/** Kolor ziemi malowany raz do dużej tekstury; korzystają z niej teren i trawa. */
export const malowanie = (krater: THREE.Vector3) => mat('varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', `
varying vec2 vUv; uniform vec3 uKrater;
vec4 sz(vec2 p){ return texture2D(tNoise, p / 256.0); }
void main(){
  vec2 p = (floor(vUv * ${MALUNEK}.0) + 0.5) / ${MALUNEK}.0 * N; vec4 m = texture2D(tMask, p / N);
  vec2 w = vec2(sz(p * 9.0).r - 0.5, sz(p * 9.0 + 77.0).r - 0.5) * 5.0 + (vec2(sz(p * 47.0).b, sz(p * 47.0 + 31.0).b) - 0.5) * 1.6;
  int b = int(texture2D(tBiom, (p + w) / N).r * 255.0 + 0.5); float h = texture2D(tH, p / N).r;
  float duze = sz(p * 2.2).r, sr = sz(p * 7.0 + 40.0).g, dr = sz(p * 25.0 + 9.0).g, bi = sz(p * 101.0 + 3.0).b; float v = duze * 0.42 + sr * 0.34 + dr * 0.24 + (bi - 0.5) * 0.10;
  int o = b * 6; vec3 c = v < 0.40 ? uZ[o] : v < 0.545 ? uZ[o + 1] : uZ[o + 2]; float sw = 0.0;
  float lata = sz(p * 4.1 + 120.0).r + (dr - 0.5) * 0.35;
  if (b == 0) { if (lata > 0.60) c = mix(uZ[3], c, step(0.72, bi)); }
  else if (b == 1) { if (lata > 0.56) c = mix(uZ[o + 3], c, step(0.8, bi)); }
  else if (b == 2) { if (lata > 0.58) c = uZ[o + 3]; c *= mix(0.62, 1.0, smoothstep(-0.5, 0.35, h)); }
  else if (b == 3) { if (lata > 0.5) c = mix(uZ[o + 3], uZ[o + 3] * 1.3, step(0.62, dr)); }
  else if (b == 4) { float sn = lata * 0.75 + (h - 17.0) * 0.035 + (sr - 0.5) * 0.2; if (sn > 0.56) c = uZ[o + 3] * (sn > 0.64 ? 1.0 : 0.8); else if (bi > 0.86) c *= 1.35; }
  else if (b == 5) { float r = sz(p * 5.3 + w * 3.0).a, r2 = sz(p * 11.0 + 50.0).a; if (r > 0.945) { c = uZ[o] * 0.5; if (r > 0.972 && lata > 0.56) sw = 0.5 + 0.5 * smoothstep(0.972, 0.995, r); } else if (r2 > 0.95) c = uZ[o] * 0.6; else if (lata > 0.6) c = uZ[o + 3]; { float kd = length(p - uKrater.xy) + (sr - 0.5) * 7.0, q = max(sz(p * 9.0 + w * 2.0).a, sz(p * 17.0 + 21.0).a); if (kd < 11.0) { c = uZ[o] * (q > 0.86 ? 0.5 : 0.85); if (q > 0.93 - 0.10 * smoothstep(11.0, 3.0, kd)) sw = 0.55 + 0.45 * smoothstep(0.9, 0.98, q); } } }
  else if (b == 6) { float r = sz(p * 8.0 + w).a; if (lata > 0.60) c = uZ[o + 3]; else if (r > 0.945) c *= 0.72; }
  else { if (lata > 0.57) c = mix(uZ[o + 3], c, step(0.78, bi)); else if (lata < 0.30) c = mix(uZ[o], c, step(0.6, dr)); }
  if (bi > 0.965) c *= 1.28; else if (bi < 0.035) c *= 0.74;
  if (m.r + (dr - 0.5) * 0.75 + (bi - 0.5) * 0.25 > 0.46) { c = mix(uZ[o + 5], uZ[o + 5] * 1.3, step(0.55, bi)); sw *= 0.6; }
  if (m.b + (dr - 0.5) * 0.5 > 0.52) c = mix(c, uZ[o + 4] * 0.6, 0.65);
  if (m.g + (dr - 0.5) * 0.7 + (bi - 0.5) * 0.3 > 0.44) { c = uZ[o + 4] * (bi > 0.86 ? 1.32 : dr < 0.42 ? 0.82 : 1.0); sw = 0.0; }
  gl_FragColor = vec4(sqrt(c), sw);
}`, { depthTest: false, depthWrite: false }, { uKrater: { value: krater } });

const SCIANA = `
vec3 skala(int b, vec3 p, vec3 n, out float ton){
  int o = b * 4; vec3 q = floor(p * 5.0) / 5.0; float g = texture2D(tNoise, vec2(q.x + q.z * 0.7, q.y * 1.3 + q.z * 0.4) / 40.0).g, d = texture2D(tNoise, vec2(q.x - q.z, q.y * 1.7) / 14.0).g, bi = texture2D(tNoise, vec2(q.x * 3.1 + q.z * 5.3, q.y * 4.7) / 256.0 * 5.0).b;
  if (b == 5) { vec2 k = floor(q.xz / 0.8 + 0.3 * g); float t = texture2D(tNoise, (k + 0.5) / 256.0).b; float s = fract(q.x / 0.8 + 0.3 * g) < 0.25 || fract(q.z / 0.8 + 0.3 * g) < 0.25 ? 0.55 : 1.0; ton = t; return mix(uK[o + 1], uK[o + 3], floor(t * 3.0) / 3.0) * s * (0.8 + 0.4 * d); }
  if (b == 6 || b == 0) { float s = texture2D(tNoise, vec2(floor((p.y + (g - 0.5) * 1.6) * 2.4) * 0.137, 0.31)).b; ton = s; vec3 c = s < 0.22 ? uK[o] : s < 0.5 ? uK[o + 1] : s < 0.82 ? uK[o + 2] : uK[o + 3]; if (b == 0 && s < 0.22) c = uK[o + 1] * 0.8; return c * (d > 0.62 ? 1.14 : d < 0.4 ? 0.84 : 1.0); }
  float v = g * 0.6 + d * 0.4 + (bi - 0.5) * 0.12, r = texture2D(tNoise, vec2(q.x * 0.8 + q.z, q.y * 0.55) / 22.0).a; ton = v; if (r > 0.94) return uK[o]; return v < 0.42 ? uK[o + 1] : v < 0.58 ? uK[o + 2] : uK[o + 3]; }
`;
export const teren = () => mat(`
varying vec3 vP, vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`, SCIANA + PORY_ROKU + `
varying vec3 vP, vN;
void main(){
  vec3 n = normalize(vN), f = normalize(cross(dFdx(vP), dFdy(vP))); if (f.y < 0.0) f = -f; vec4 g = texture2D(tGround, vP.xz / N); vec3 c = g.rgb * g.rgb; vec4 m = texture2D(tMask, vP.xz / N); float ao = m.a, em = g.a, bi = texture2D(tNoise, floor(vP.xz * 5.0) / 256.0 * 3.0).b; float str = min(n.y, f.y + 0.12);
  vec2 q = floor(vP.xz * 4.0) / 4.0; int b = int(texture2D(tBiom, (q + (vec2(bi, texture2D(tNoise, q / 90.0).g) - 0.5) * 3.0) / N).r * 255.0 + 0.5);
  if (vP.x < 0.02 || vP.z < 0.02 || vP.x > N - 0.02 || vP.z > N - 0.02) { float s = texture2D(tNoise, vec2((vP.x + vP.z) / 60.0, vP.y / 18.0)).g; c = (s < 0.42 ? uK[b * 4] : s < 0.6 ? uK[b * 4 + 1] : uK[b * 4 + 2]) * 0.55; n = f; em = 0.0; }
  else if (str < 0.70 + (bi - 0.5) * 0.08) {
    float top = 60.0; for (int i = 1; i < 5; i++) if (uLv[i] > vP.y + 0.05) { top = uLv[i]; break; }
    float ton, zw = b == 1 || b == 2 ? 2.1 : b == 4 || b == 5 ? 0.5 : 1.1, jag = texture2D(tNoise, vec2(vP.x + vP.z * 0.6, vP.z - vP.x * 0.4) / 9.0).g; vec3 r = skala(b, vP, f, ton);
    if (top - vP.y < jag * zw * 1.5 - 0.25) c = c * 0.86; else { c = r; n = normalize(mix(f, n, 0.3)); em *= 0.0; if (b == 4 && f.y > 0.52 && ton > 0.45) c = uZ[27] * 0.85; ao = mix(ao, 1.0, 0.5) * mix(0.72, 1.0, smoothstep(0.0, 3.0, fract(0.0) + vP.y - (top - 5.5))); }
  }
  else if (em < 0.05) c = naZiemi(c, vP, b, n.y, m.g * 0.62);
  if (str < 0.70 && em < 0.05) c = snieg(c, vP, n.y + 0.12, 0.0);
  float sh = cien(vP + n * 0.22, 0.0012); vec3 col = oswietl(c * ao, n, vP, sh, 0.0); col += em * vec3(2.6, 0.55, 0.08) * (0.75 + 0.25 * sin(uTime * 1.4 + vP.x * 0.6 + vP.z * 0.4)) * mix(0.55, 1.0, uSwiec);
  if (uPoz > 0.5) { float lv = 0.0; for (int i = 1; i < 5; i++) lv += smoothstep(uLv[i] - 1.3, uLv[i] - 0.7, vP.y); vec3 K = lv < 0.5 ? vec3(0.10, 0.19, 0.30) : lv < 1.5 ? vec3(0.13, 0.30, 0.20) : lv < 2.5 ? vec3(0.42, 0.36, 0.12) : lv < 3.5 ? vec3(0.45, 0.20, 0.09) : vec3(0.55, 0.52, 0.50); float ch = texture2D(tMask, vP.xz / N).b; col = mix(col, K * (0.5 + 0.7 * dot(n, uSunDir)), str < 0.70 ? 0.25 : 0.72); }
  gl_FragColor = vec4(col, 1.0);
}`);

// ───────── Drzewa, skały, kości ─────────
const VS_RZECZ = (cien: boolean) => `
attribute vec3 aCol, aTint; attribute vec4 aCard, aCap; attribute vec2 aInfo; varying vec3 vC, vN, vP; varying vec2 vUv; varying vec4 vCap; varying vec2 vI;
#ifndef RUCH
float traf(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
#endif
#ifdef RUCH
// Ciało: staw (oś obrotu i wysokość kolana) i to, jak mocno kończynę rusza krok, zamach, druga poza i oddech. aCap niesie chwilę ruchu tej sztuki.
attribute vec4 aStaw, aSila;
void obroc(inout vec2 p, inout vec2 n, vec2 o, float a){ float c = cos(a), s = sin(a); p -= o; p = o + vec2(p.x * c - p.y * s, p.x * s + p.y * c); n = vec2(n.x * c - n.y * s, n.x * s + n.y * c); }
#endif
void main(){
  vec3 q = position, m = normal;
  #ifdef RUCH
  float a0 = aSila.x * sin(aCap.x) * aCap.y + aSila.y * aCap.z + aSila.z * aCap.w + aSila.w * sin(uTime * 1.6 + aCap.x);
  if (aStaw.w > 1.5) obroc(q.xz, m.xz, aStaw.xy, a0); else if (abs(aStaw.w) > 0.5) obroc(q.zy, m.zy, aStaw.xy, a0 * aStaw.w); else {
    if (aStaw.z > -50.0) obroc(q.xy, m.xy, aStaw.xz, -smoothstep(aStaw.z + 0.08, aStaw.z - 0.08, q.y) * (max(0.0, sign(aSila.x) * cos(aCap.x)) * 1.5 + 0.12) * aCap.y);
    obroc(q.xy, m.xy, aStaw.xy, a0); }
  #endif
  vec4 p = instanceMatrix * vec4(q, 1.0); float sk = length(instanceMatrix[1].xyz); vN = normalize(mat3(instanceMatrix) * m);
  ${cien ? '' : `#ifdef KOLYSZ
  float a = position.y * position.y * 0.0022 * (aInfo.x >= 0.0 || aInfo.y == 1.0 ? 1.0 : 0.5); p.x += a * (sin(uTime * 1.1 + instanceMatrix[3].x * 0.2 + instanceMatrix[3].z * 0.15) + 0.35 * sin(uTime * 2.7 + p.y + p.x));
  #endif`}
  vec4 karta = aCard; vec3 barwa = aInfo.y == 1.0 || aInfo.y == 5.0 ? aCol * aTint : aCol;
  #ifndef RUCH
  // Drzewa liściaste jesienią się złocą, a na zimę gubią liście; zboże rośnie z roku na rok od nowa
  bool opada = aInfo.y == 1.0 && (aInfo.x == 0.0 || aInfo.x == 1.0 || aInfo.x == 4.0 || aInfo.x == 6.0 || aInfo.x == 8.0 || aInfo.x == 9.0); float spada = 0.0;
  if (opada) {
    float d = traf(vec3(instanceMatrix[3].xz, 1.0)), l = traf(position), j = dot(barwa, vec3(0.3, 0.59, 0.11)); if (l < uPory.w * (aInfo.x == 4.0 ? 0.97 : 0.86)) spada = 1.0;
    vec3 zl = d < 0.38 ? vec3(1.72, 0.98, 0.20) : d < 0.66 ? vec3(1.98, 0.76, 0.17) : d < 0.78 ? vec3(1.95, 0.50, 0.20) : vec3(1.30, 1.05, 0.34);
    if (barwa.r > barwa.g) barwa = mix(barwa, j * vec3(1.02, 1.13, 0.26), (uPory.x + uPory.y) * 0.72); barwa = mix(barwa, barwa * vec3(1.05, 1.24, 0.72), uPory.x * 0.75); barwa = mix(barwa, j * zl * (0.95 + l * 0.35), uPory.z * step(l, 0.90)); barwa = mix(barwa, (j * 1.5 + 0.02) * vec3(1.35, 0.95, 0.66), uPory.w); }
  else if (aInfo.y == 3.0 && (aInfo.x == 18.0 || aInfo.x == 34.0 || aInfo.x == 35.0)) {
    float ile = uPory.x + uPory.y + uPory.z + uPory.w, h = uPory.x * 0.42 + uPory.y * 0.82 + uPory.z * 1.12 + uPory.w * 0.16 + 1.0 - ile, j = dot(barwa, vec3(0.3, 0.59, 0.11)); karta.y *= h; karta.x *= mix(1.0, 0.85, uPory.w);
    barwa = mix(barwa, j * vec3(0.72, 1.35, 0.32), uPory.x * 0.85); barwa = mix(barwa, barwa * vec3(0.95, 1.08, 0.75), uPory.y * 0.6); if (aInfo.x == 18.0) barwa = mix(barwa, j * vec3(2.1, 1.28, 0.32), uPory.z * 0.75); barwa = mix(barwa, j * vec3(1.6, 1.05, 0.55), uPory.w * 0.8); }
  #endif
  if (aInfo.x >= 0.0) { ${cien ? 'p.xyz += (uSunRight * karta.x + uSunUp * karta.y) * sk;' : 'p.xyz += (uRight * karta.x + uUp * karta.y) * sk + cross(uRight, uUp) * 0.25;'} }
  vC = barwa; vP = p.xyz; vUv = aInfo.x < 0.0 ? aCard.zw : (vec2(mod(aInfo.x, 8.0), floor(aInfo.x / 8.0)) + clamp(aCard.zw, 0.01, 0.99)) / 8.0; vCap = aCap; vI = aInfo; gl_Position = projectionMatrix * viewMatrix * p;
  #ifndef RUCH
  if (spada > 0.5) gl_Position = vec4(9.0);
  #endif
}`;
/** `kolysz`: wiatr rusza liśćmi. `ruch`: ciało z żywymi kończynami. */
export const rzecz = (kolysz: boolean, ruch = false) => mat(VS_RZECZ(false), PORY_ROKU + `
varying vec3 vC, vN, vP; varying vec2 vUv; varying vec4 vCap; varying vec2 vI;
#ifndef RUCH
float los(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// Rysunek ściany w metrach: u.x wzdłuż, u.y w górę albo w górę dachu. px to wielkość punktu ekranu, k gasi rysunek, gdy robi się od niego drobniejszy.
vec3 kamienie(vec3 c, vec2 u, float px, float k){
  float h = 0.4, r = floor(u.y / h), w = mix(0.5, 0.92, los(vec2(r, 3.0))); vec2 g = vec2(u.x / w + los(vec2(r, 9.0)), u.y / h), id = floor(g), q = fract(g); float a = los(id), b = los(id + 7.7);
  float s = mix(0.72, 1.24, a) * (q.y > 1.0 - max(0.2, px / h) ? 1.13 : 1.0); vec3 z = c * s * (b > 0.82 ? vec3(0.84, 0.98, 0.76) : b < 0.16 ? vec3(1.1, 0.98, 0.86) : vec3(1.0));
  if (q.y < max(0.12, px / h * 0.8) || q.x < max(0.08, px / w * 0.8)) z = c * 0.56; return mix(c, z, k); }
vec3 lico(vec3 c, float f, vec2 u, float px){
  float k = 1.0 - 0.8 * smoothstep(0.1, 0.24, px); vec4 t = texture2D(tNoise, u * 0.045); vec3 z = c;
  if (f == -2.0) { z = kamienie(c, u, px, k); z *= mix(1.0, texture2D(tNoise, vec2(u.x * 0.06, u.y * 0.008)).g > 0.62 ? 0.84 : 1.0, 0.9); }
  else if (f == -3.0) { float h = 0.36, w = 0.32, r = floor(u.y / h); vec2 g = vec2(u.x / w + 0.5 * mod(r, 2.0), u.y / h), id = floor(g), q = fract(g); float a = los(id), b = los(id + 3.3);
    z = c * mix(0.7, 1.28, a) * (b > 0.9 ? vec3(0.72, 0.8, 0.78) : b < 0.12 ? vec3(1.22, 1.0, 0.72) : vec3(1.0)); if (q.y > 1.0 - max(0.2, px / h)) z *= 0.58; else if (q.y < 0.34 && abs(q.x - 0.5) > 0.36) z *= 0.66; else if (q.y < max(0.2, px / h)) z *= 1.16; z = mix(c, z, k); if (t.g > 0.68) z = mix(z, c * vec3(0.62, 0.86, 0.5), 0.55); }
  else if (f == -4.0) { float w = 0.24, kol = floor(u.x / w), h = 0.5; vec2 g = vec2(u.x / w, u.y / h + (los(vec2(kol, 5.0)) - 0.5) * 0.34), id = floor(g), q = fract(g); float a = los(id);
    z = c * mix(0.68, 1.34, a); if (q.y > 1.0 - max(0.16, px / h)) z *= 0.55; else if (q.x < max(0.12, px / w * 0.7)) z *= 0.76; z = mix(c, z, k); if (t.g > 0.66) z = mix(z, c * vec3(0.7, 0.92, 0.62), 0.6); }
  else if (f == -5.0) { float kol = floor(u.x / 0.13), y = u.y / 0.8 + (los(vec2(kol, 2.0)) - 0.5) * 0.3 + 0.2 * t.g, r = floor(y), q = fract(y);
    z = c * mix(0.74, 1.24, los(vec2(kol, r))); if (q > 0.86) z *= 0.62; else if (q < 0.14) z *= 1.14; z = mix(c, z, k); if (t.r > 0.6) z = mix(z, c * vec3(0.78, 0.84, 0.68), 0.6); }
  else if (f == -6.0) { float s = floor(u.y / 0.085); z = c * mix(0.76, 1.2, los(vec2(s, floor(u.x * 0.8 + los(vec2(s, 1.0)) * 9.0)))); z = mix(c, z, k); }
  else if (f == -7.0) { float h = 0.36, r = floor(u.y / h), q = fract(u.y / h), a = los(vec2(r, 4.0)), x = u.x / 2.3 + a * 5.0, s = floor(u.y / 0.09); z = c * mix(0.78, 1.22, los(vec2(r, floor(x)))) * mix(0.9, 1.1, los(vec2(s, floor(u.x * 0.9 + los(vec2(s, 1.0)) * 9.0)))); if (q < max(0.12, px / h * 0.8) || fract(x) < px / 2.3) z *= 0.6; z = mix(c, z, k); }
  else if (f == -8.0) { z = c * (t.r > 0.56 ? 0.88 : t.r < 0.4 ? 1.07 : 1.0) * (texture2D(tNoise, vec2(u.x * 0.09, u.y * 0.012)).g > 0.62 ? 0.85 : 1.0); float d = texture2D(tNoise, u * 0.07 + 0.3).g; if (d > 0.7) z = kamienie(c * vec3(0.62, 0.52, 0.42), u * 1.35, px, k); else if (d > 0.67) z *= 0.74; }
  return z; }
#endif
void main(){
  vec3 c = vC, n = normalize(vN); float fl = 1.0, prz = 0.0, b = 0.1;
  if (vI.x >= 0.0) { vec4 s = texture2D(tAtlas, vUv); if (s.a < 0.5) discard; c *= 0.42 + s.r * 1.02; if (s.g > 0.5) c = uAcc[int(vI.x + 0.5)] * (0.5 + s.r * 0.8); fl = 0.5; prz = 0.12; b = 0.75; }
  else if (vI.y == 1.0) { fl = 0.5; prz = 0.05; b = 0.3; }
  // Cienkie płótno prześwituje, więc od strony cienia nie jest czarne
  else if (vI.y == 6.0) { prz = 0.6; b = 0.3; }
  if (!gl_FrontFacing && vI.x < 0.0) n = -n;
  // Dym: postrzępiony na brzegach; im jaśniejszy, tym rzadszy, niebieskawy to para, a zielonkawy to lekki dym z komina. Płomień: żółty w środku, czerwony na brzegach i u góry.
  if (vI.y == 5.0) { vec3 V = cross(uRight, uUp); float rz = smoothstep(0.015, 0.09, vC.r), f = abs(dot(n, V)); bool komin = vC.g > vC.r * 1.3 && vC.g > vC.b * 1.3; vec2 q = vec2(dot(vP, uRight), dot(vP, uUp) - uTime * 0.7) * (komin ? 5.5 : 1.0); float s = texture2D(tNoise, q / 26.0).r * 0.62 + texture2D(tNoise, q / 9.0 + 0.37).g * 0.38; if (f * f * 0.62 + (s - 0.5) * 2.6 < (komin ? mix(0.34, 1.0, rz) : vC.b > vC.r * 1.12 ? 0.42 : mix(0.13, 0.86, rz))) discard;
    c = mix(vec3(0.010, 0.0085, 0.008), vec3(0.082, 0.078, 0.076), rz) * (0.45 + s * 1.1); if (komin) c = vec3(0.150, 0.146, 0.142) * (0.7 + s * 0.6); else if (vC.b > vC.r * 1.12) c = vec3(0.21, 0.23, 0.24) * (0.6 + s * 0.8); gl_FragColor = vec4(oswietl(c, n, vP, 1.0, 0.3), 0.2); return; }
  if (vI.y == 4.0) { float f = abs(dot(n, cross(uRight, uUp))), g = smoothstep(0.25, 0.95, f) * vC.r; gl_FragColor = vec4(mix(mix(vec3(0.5, 0.035, 0.006), vec3(1.15, 0.2, 0.012), smoothstep(0.0, 0.4, g)), vec3(1.7, 0.72, 0.1), smoothstep(0.45, 0.95, g)), 0.2); return; }
  if (vI.y == 2.0) { gl_FragColor = vec4(c * (1.3 + 1.7 * uSwiec) * (0.85 + 0.15 * sin(uTime * 1.7 + vP.x)), 1.0); return; }
  if (vI.x < 0.0 && vI.y == 0.0) { vec3 q = floor(vP * 5.0); float z = texture2D(tNoise, vec2(q.x + q.y * 3.0, q.z + q.y * 7.0) / 256.0 * 3.0).b, g = texture2D(tNoise, vec2(vP.x + vP.y, vP.z - vP.y) / 12.0).g; c *= z > 0.88 ? 1.13 : z < 0.14 ? 0.88 : 1.0; 
    #ifndef RUCH
    if (vI.x < -1.0) { vec2 dx = dFdx(vUv), dy = dFdy(vUv); c = lico(c, vI.x, vUv, max(length(dx), length(dy)));
      // Przy ziemi każda ściana jest zachlapana błotem i omszała
      float nad = vP.y - texture2D(tH, vP.xz / N).r; if (vI.x != -3.0 && nad < 0.25 + g * 1.5) c = mix(c, c * vec3(0.66, 0.68, 0.5), 0.8); }
    if (vCap.w > 0.0 && n.y > 1.05 - vCap.w + (g - 0.5) * 0.7) c = vCap.rgb * (z > 0.6 ? 1.12 : 0.92);
    #endif
  }
  #ifndef RUCH
  c = snieg(c, vP, vI.x < 0.0 ? n.y : vI.y == 3.0 ? 0.62 : n.y * 0.92 + 0.06, 0.0);
  #endif
  gl_FragColor = vec4(oswietl(c, n, vP, cien(vP + uSunDir * b + n * 0.1, 0.0009), prz), fl);
}`, { side: THREE.DoubleSide, defines: { ...(kolysz ? { KOLYSZ: 1 } : {}), ...(ruch ? { RUCH: 1 } : {}) } });
export const cienRzeczy = () => mat(VS_RZECZ(true), `varying vec3 vC, vN, vP; varying vec2 vUv; varying vec4 vCap; varying vec2 vI; void main(){ if (vI.x >= 0.0 && texture2D(tAtlas, vUv).a < 0.5) discard; gl_FragColor = vec4(1.0); }`, { side: THREE.DoubleSide });

// ───────── Trawa ─────────
export const trawa = () => mat(PORY_ROKU + `
attribute vec3 aPos, aTint; attribute vec4 aD; varying vec2 vUv; varying vec3 vT, vG, vP; varying float vY, vK;
void main(){
  float t = aD.z; vec3 p = aPos; vec2 c = position.xy;
  if (t == 28.0) p += vec3((c.x) * aD.x, 0.02, (0.5 - c.y) * aD.x); else { float a = sin(uTime * 1.5 + aPos.x * 0.32 + aPos.z * 0.21) * 0.6 + sin(uTime * 3.1 + aPos.x) * 0.22 + chmury(aPos.xz * 3.0) * 0.4; p += uRight * c.x * aD.x + normalize(vec3(0.0, 1.0, 0.0) + uUp * 0.7) * c.y * aD.y; p.x += a * 0.16 * c.y * c.y * aD.y; }
  vec4 g = textureLod(tGround, aPos.xz / N, 1.0); vG = naZiemi(g.rgb * g.rgb, aPos, int(textureLod(tBiom, aPos.xz / N, 0.0).r * 255.0 + 0.5), 1.0, textureLod(tMask, aPos.xz / N, 0.0).g * 0.75); vT = aTint * aD.w;
  { float j = jasno(vT); vT = mix(vT, vT * vec3(0.85, 1.2, 0.7), uPory.x * 0.6); vT = mix(vT, j * vec3(1.9, 1.3, 0.5), uPory.y * 0.38); vT = mix(vT, j * vec3(1.75, 1.05, 0.42), uPory.z * 0.6); vT = mix(vT, j * vec3(1.7, 1.25, 0.8), uPory.w * 0.85); } vY = c.y; vK = t; vP = vec3(aPos.x, aPos.y + 0.3, aPos.z); vUv = (vec2(mod(t, 8.0), floor(t / 8.0)) + vec2(clamp(c.x + 0.5, 0.01, 0.99), clamp(c.y, 0.01, 0.99))) / 8.0; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  // Zimą spod śniegu wystają tylko nieliczne suche źdźbła
  if (fract(sin(dot(aPos.xz, vec2(12.9898, 78.233))) * 43758.5453) < uPory.w * 0.74) gl_Position = vec4(9.0); }`, `
varying vec2 vUv; varying vec3 vT, vG, vP; varying float vY, vK;
void main(){ vec4 s = texture2D(tAtlas, vUv); if (s.a < 0.5) discard; vec3 c = mix(vG * 1.05, vT, clamp(0.35 + vY * 0.9, 0.0, 1.0)) * (0.45 + s.r * 0.95); if (s.g > 0.5) c = mix(uAcc[int(vK + 0.5)], vT, max(uPory.w, vK > 22.5 ? uPory.z * 0.7 : 0.0)) * (0.45 + s.r * 0.85);
  if (uPoz > 0.5) discard; gl_FragColor = vec4(oswietl(c, vec3(0.0, 1.0, 0.0), vP, cien(vP + uSunDir * 0.35, 0.0009), 0.06), 0.0); }`, { side: THREE.DoubleSide });

// ───────── Woda ─────────
/** Barwa głębi i przejrzystość wody w każdym biomie: w Turniach widać każdy kamień na dnie, w Topielisku nic. */
export const WODA: [number, number, number, number][] = [[0.013, 0.034, 0.026, 0.55], [0.026, 0.030, 0.012, 0.35], [0.022, 0.025, 0.010, 0.04], [0.018, 0.034, 0.042, 0.55], [0.004, 0.066, 0.076, 1], [0.022, 0.020, 0.020, 0.3], [0.060, 0.100, 0.084, 0.5], [0.010, 0.040, 0.036, 0.65]];
export const woda = () => mat(`attribute vec3 aBieg; attribute vec4 aTon; uniform vec4 uZalane[6]; varying vec3 vP, vB; varying vec4 vT; varying float vZ;
void main(){ vP = position; vB = aBieg; vT = aTon; vZ = 0.0; for (int i = 0; i < 6; i++) vZ = max(vZ, uZalane[i].w * (1.0 - smoothstep(uZalane[i].z * 0.75, uZalane[i].z * 1.35, distance(uZalane[i].xy, position.xz)))); vZ *= uPory.x; vP.y += vZ * 0.22; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`, PORY_ROKU + `
varying vec3 vP, vB; varying vec4 vT; varying float vZ;
float los(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// Szum niesiony prądem. Dwie kopie na zmianę ruszają od nowa, więc wzór nie rozciąga się bez końca tam, gdzie rzeka skręca.
vec4 niesie(vec2 p, vec2 v, float s, float tempo){ float a = fract(uTime * tempo), b = fract(a + 0.5); return mix(texture2D(tNoise, (p - v * (a - 0.5) / tempo) / s), texture2D(tNoise, (p - v * (b - 0.5) / tempo) / s + 0.37), abs(a * 2.0 - 1.0)); }
// Najbliższy kamyk na dnie albo liść na wodzie: numer i odległość od środka.
vec3 ziarno(vec2 p){ vec2 i = floor(p), f = fract(p); vec3 o = vec3(9.0, 0.0, 0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), h = vec2(los(i + g), los(i + g + 31.7)); float d = length(g + 0.2 + h * 0.6 - f); if (d < o.x) o = vec3(d, los(i + g + 5.1), los(i + g + 9.4)); } return o; }
// Lód narasta krami: najpierw przy brzegu, na końcu nad głębią. Zwraca, ile brakuje do zamarznięcia, i rysunek kry.
bool kra(vec3 p, float gl, float L, out vec3 lod){
  if (uPory.w <= 0.0) return false;
  vec3 k = ziarno(p.xz / 2.6 + 11.0); float brak = k.y * 0.55 + clamp(gl, 0.0, 3.0) * 0.09 + min(L, 1.5) * 0.08 + 0.04, szpara = mix(0.42, 1.2, smoothstep(0.55, 1.0, uPory.w));
  if (brak > uPory.w || k.x > szpara) return false;
  vec2 q = floor(p.xz * 5.0) / 5.0; float a = texture2D(tNoise, q / 60.0).g, r = texture2D(tNoise, q / 21.0).a, r2 = texture2D(tNoise, q / 9.0 + 0.3).a;
  lod = mix(vec3(0.085, 0.165, 0.235), vec3(0.19, 0.29, 0.36), a < 0.44 ? 0.0 : a < 0.54 ? 0.5 : 1.0) * (0.88 + 0.24 * k.z); if (r > 0.93 || r2 > 0.965) lod = vec3(0.42, 0.52, 0.58); else if (k.x > szpara - 0.07) lod *= 1.35;
  lod = snieg(lod, p, 0.40, 0.0); return true; }
void main(){
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); if (n.y < 0.0) n = -n;
  vec2 q = floor(vP.xz * 6.0 + 0.5) / 6.0; float t = uTime, gl = vP.y - texture2D(tH, vP.xz / N).r, L = length(vB.xy); vec3 lod;
  if (n.y >= 0.86 && uPoz < 0.5 && kra(vP, gl, L, lod)) { gl_FragColor = vec4(oswietl(lod, vec3(0.0, 1.0, 0.0), vP, cien(vP + vec3(0.0, 0.1, 0.0), 0.001), 0.0), 1.0); return; }
  gl += vZ * 1.5; bool mroz = uPory.w > 0.6; vec2 k = L > 0.05 ? vB.xy / L : vec2(0.8, 0.6);
  vec3 V = cross(uRight, uUp); float sh = cien(vP + vec3(0.0, 0.1, 0.0), 0.001) * chmury(vP.xz), blisko = smoothstep(0.55, 0.2, uTexel), czyst = vT.a, sm = texture2D(tNoise, q / 52.0).r;
  bool bag = vB.z + (sm - 0.5) * 0.5 > 0.5;
  // Smugi prądu: szum rozmazany wzdłuż nurtu
  float s1 = 0.0; for (int i = -4; i <= 4; i++) s1 += niesie(vP.xz + k * float(i) * 0.55, vB.xy * 1.5, 31.0, 0.17).g; s1 /= 9.0;
  vec4 a = niesie(q, vB.xy * 1.1 + 0.12, 47.0, 0.13), a2 = niesie(q.yx + 9.0, vB.yx * 1.9 - 0.1, 21.0, 0.2); vec2 fala = vec2(a.g, a2.g) - 0.5;
  vec3 swN = uSkyCol + uSunCol * sh * 0.5, c; float f = 0.0;
  if (n.y < 0.86) {
    // Wodospad: spadające smugi, im niżej, tym więcej piany
    if (mroz) t = 0.0;
    float u = dot(vP.xz, vec2(-k.y, k.x)), s = texture2D(tNoise, vec2(u / 13.0, (vP.y * 0.5 + t * 3.2) / 60.0)).g, d = texture2D(tNoise, vec2(u / 6.5, (vP.y * 0.6 + t * 4.4) / 34.0)).g, dol = smoothstep(2.4, 0.2, vP.y - texture2D(tH, (vP.xz + k * 1.8) / N).g);
    f = s * 0.65 + d * 0.35 + dol * 0.22; f = f > 0.56 ? 1.0 : f > 0.48 ? 0.72 : f > 0.42 ? 0.42 : 0.16;
    c = mix(vT.rgb * 1.5 + 0.02, vec3(0.50, 0.56, 0.56), f) * swN; if (mroz) c = mix(vec3(0.20, 0.30, 0.37), vec3(0.50, 0.57, 0.62), f) * swN; gl_FragColor = vec4(c + texture2D(tGlow, vP.xz / N).rgb * uSwiec * 0.25, 0.96); return;
  }
  // Dno: łachy i głębie, a w czystej wodzie kamienie i światło tańczące na nich
  float glab = max(0.0, gl * mix(0.4, 1.25, smoothstep(0.36, 0.62, sm)));
  vec2 d = vP.xz - V.xz / V.y * glab * 0.55 + fala * 0.32 * min(glab, 1.0); glab += (los(q * 6.0) - 0.5) * 0.14; glab = max(0.0, mix(glab, floor(glab * 5.0 + 0.5) / 5.0, 0.75)); vec3 g = texture2D(tGround, d / N).rgb, dno = g * g * 1.25 + 0.012, zi = ziarno(d / 0.8);
  float kam = step(0.52, zi.y * 0.8 + texture2D(tNoise, d / 23.0).r * 0.75), brzeg = zi.x > 0.42 ? 0.45 : zi.x < 0.22 ? 1.2 : 0.95; dno = mix(dno * (0.85 + 0.3 * a2.b), mix(dno, vec3(0.24, 0.24, 0.22), 0.25 + 0.55 * czyst) * mix(0.4, 1.9, zi.z) * brzeg, kam * smoothstep(0.25, 0.7, czyst));
  float ka = texture2D(tNoise, (d + vec2(t * 0.32, -t * 0.2)) / 19.0).a * texture2D(tNoise, (d.yx + vec2(-t * 0.25, t * 0.3)) / 14.0).a; ka = ka > 0.74 ? 1.0 : ka > 0.62 ? 0.4 : 0.0;
  vec3 T = exp(-mix(vec3(4.2, 3.2, 4.0), vec3(0.85, 0.19, 0.15), smoothstep(0.0, 1.0, czyst)) * glab), swD = uSkyCol + uSunCol * sh * (0.42 + ka * 0.75 * czyst * blisko);
  c = dno * swD * T + vT.rgb * (uSkyCol * 1.25 + uSunCol * sh * 0.42) * (1.0 - T);
  // Wiosenna woda na brodzie jest mętna i nie widać przez nią dna
  if (vZ > 0.0) c = mix(c, vec3(0.085, 0.075, 0.045) * (uSkyCol * 1.25 + uSunCol * sh * 0.42), vZ * 0.62);
  // Odbicie: niebo, a pod urwiskiem ciemna skała
  vec3 od = uSkyCol; for (int i = 1; i <= 6; i++) { float s = float(i) * 1.15; vec2 p = vP.xz - V.xz * s + fala * 0.5 * float(i) * 0.4; if (texture2D(tH, p / N).r > vP.y + V.y * s) { vec3 r = texture2D(tGround, p / N).rgb; od = r * r * (uSkyCol * 0.7 + uSunCol * 0.25); break; } }
  float smuga = abs(s1 - 0.5) < 0.007 && a2.g > 0.5 ? 0.75 : s1 > 0.565 ? 0.55 : 0.0; c = mix(c, od, bag ? 0.05 + 0.05 * smuga : 0.07 + 0.09 * smuga); if (s1 < 0.45) c *= 0.9;
  c += (uSkyCol * 0.035 + uSunCol * sh * 0.028) * smuga * (0.3 + L) * (bag ? 0.2 : 1.0);
  // Iskry słońca na grzbietach fal
  if (a.g * a2.g > 0.31 && los(floor(vec2(vP.x + vP.z, vP.x - vP.z) * 4.3) + floor(t * 2.5)) > 0.975) c += uSunCol * sh * 0.30 * blisko * (bag ? 0.3 : 1.0);
  if (bag) {
    // Rzęsa i grążele
    float rz = sm + (a2.r - 0.5) * 0.06 + (texture2D(tNoise, q / 19.0).g - 0.5) * 0.5; vec3 li = ziarno(vP.xz / 1.15 + 4.0); vec2 qn = floor(vP.xz * 6.0);
    if (rz > 0.50 && li.x < 0.26 + li.y * 0.18 && gl > 0.12) { c = oswietl(mix(vec3(0.050, 0.075, 0.020), vec3(0.090, 0.098, 0.030), li.z) * (li.x < 0.1 ? 1.35 : li.x > 0.24 + li.y * 0.16 ? 0.7 : 1.0), vec3(0.0, 1.0, 0.0), vP, sh, 0.0); if (li.x < 0.12 && li.y > 0.86) c = vec3(0.42, 0.36, 0.33) * swN; gl_FragColor = vec4(c, 1.0); return; }
    if (rz > 0.57 && gl > 0.06 && los(qn) > 0.35) { gl_FragColor = vec4(oswietl(vec3(0.052, 0.068, 0.018) * (los(qn + 3.0) > 0.7 ? 1.45 : 1.0), vec3(0.0, 1.0, 0.0), vP, sh, 0.0), 1.0); return; }
  }
  // Piana: przy brzegu, w szybkim nurcie i tam, gdzie spada wodospad
  float lap = gl + (a.g - 0.5) * 0.22 + 0.03 * sin(t * 1.4 + a2.r * 9.0), kipi = 0.0; for (int i = 1; i <= 4; i++) kipi = max(kipi, step(0.7, texture2D(tH, (vP.xz - k * float(i) * 1.3) / N).g - vP.y) * (1.15 - float(i) * 0.2)); kipi *= step(0.05, L);
  if (lap < 0.10) f = bag ? 0.12 : 0.5; else if (lap < 0.17 && !bag) f = 0.2 * L;
  if (kipi > 0.0) { float p = a2.g * 0.6 + a.g * 0.4 + kipi * 0.28; f = max(f, p > 0.70 ? 0.9 : p > 0.62 ? 0.55 : p > 0.56 ? 0.25 : 0.0); }
  if (L > 0.5 && s1 > 0.585 && a2.g > 0.56) f = max(f, 0.18);
  if (vZ > 0.15 && s1 > mix(0.60, 0.545, vZ) && a2.g > 0.44) f = max(f, 0.55 * vZ);
  c = mix(c, vec3(0.42, 0.48, 0.47) * swN * (bag ? 0.4 : 1.0), f); if (uPoz > 0.5) c = mix(c, vec3(0.03, 0.09, 0.16), 0.7);
  gl_FragColor = vec4(c + texture2D(tGlow, vP.xz / N).rgb * uSwiec * 0.25, max(f, mix(mix(0.75, 0.35, czyst), 0.98, smoothstep(0.0, 0.3, gl)))); }`,
  { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor });

// ───────── Drobinki w powietrzu ─────────
export const drobiny = (box: THREE.IUniform) => mat(`
attribute vec4 aR; uniform vec4 uBox; varying vec4 vC;
void main(){
  vec3 v = vec3(0.35, 0.0, 0.12) * (0.5 + aR.w); vec2 c0 = uBox.xy, S = vec2(uBox.w); vec2 xz = c0 + (fract(aR.xz + v.xz * uTime * 0.6 / S - c0 / S) - 0.5) * S; int b = int(texture2D(tBiom, xz / N).r * 255.0 + 0.5); float g = texture2D(tH, xz / N).r, k = aR.y, y; vec3 c; float al = 1.0, px = 1.0; xz += vec2(sin(uTime * 0.7 + aR.w * 40.0), cos(uTime * 0.6 + aR.x * 40.0)) * 0.7;
  if (b == 0) { y = g + fract(k - uTime * 0.05) * 7.0; c = vec3(0.42, 0.27, 0.06); al = step(aR.w, 0.35); }
  else if (b == 1) { y = g + k * 6.0; c = vec3(0.30, 0.30, 0.16); al = step(aR.w, 0.25) * (0.4 + 0.6 * sin(uTime + k * 30.0)); }
  else if (b == 2) { y = g + 0.6 + k * 1.8 + sin(uTime * 0.8 + k * 20.0) * 0.3; c = vec3(0.35, 1.0, 0.62) * (0.4 + 1.8 * uSwiec); al = step(aR.w, 0.13) * smoothstep(0.1, 0.7, sin(uTime * 0.9 + k * 50.0)); px = 2.0; }
  else if (b == 3) { y = g + k * 4.0; c = vec3(0.42, 0.34, 0.30); al = step(aR.w, 0.2); }
  else if (b == 4) { y = g + fract(k - uTime * 0.09) * 14.0; c = vec3(0.62, 0.68, 0.75); al = step(aR.w, 0.75); }
  else if (b == 5) { bool z = aR.w < 0.28; y = z ? g + fract(k + uTime * 0.13) * 9.0 : g + fract(k - uTime * 0.05) * 10.0; c = z ? vec3(2.6, 0.62, 0.10) : vec3(0.16, 0.15, 0.15); al = step(aR.w, 0.8); }
  else if (b == 6) { y = g + k * 3.0; c = vec3(0.50, 0.44, 0.32); al = step(aR.w, 0.35); }
  else { y = g + 0.4 + k * 3.2 + sin(uTime * 0.5 + k * 30.0) * 0.4; c = vec3(0.46, 0.45, 0.36); al = step(aR.w, 0.22); }
  // Pory roku: płatki kwiatów, spadające liście i śnieg
  if (uPory.w > 0.0 && b != 5 && aR.w < 0.8 * min(1.0, uPory.w * 2.0)) { y = g + fract(k - uTime * (0.07 + 0.05 * aR.x)) * 15.0; c = vec3(0.62, 0.68, 0.75); al = 1.0; px = aR.x > 0.72 ? 2.0 : 1.0; }
  else if (b != 5 && b != 4 && b != 6 && aR.w < 0.34 * uPory.z) { y = g + fract(k - uTime * 0.05) * 8.0; c = aR.x < 0.4 ? vec3(0.55, 0.30, 0.05) : aR.x < 0.75 ? vec3(0.55, 0.17, 0.04) : vec3(0.42, 0.07, 0.03); al = 1.0; px = 2.0; }
  else if (b != 5 && b != 4 && b != 6 && b != 2 && aR.w < 0.12 * uPory.x) { y = g + fract(k - uTime * 0.035) * 6.0; c = aR.x < 0.6 ? vec3(0.60, 0.55, 0.52) : vec3(0.60, 0.36, 0.38); al = 1.0; }
  if (xz.x < 1.0 || xz.y < 1.0 || xz.x > N - 1.0 || xz.y > N - 1.0 || uPoz > 0.5) al = 0.0; vC = vec4(c * (b == 2 || (b == 5 && aR.w < 0.28) ? vec3(1.0) : uSunCol * 0.5 + uSkyCol), al); gl_Position = projectionMatrix * viewMatrix * vec4(xz.x, y, xz.y, 1.0); gl_PointSize = px; if (al < 0.05) gl_Position = vec4(9.0); }`, `varying vec4 vC; void main(){ if (vC.a < 0.3) discard; gl_FragColor = vec4(vC.rgb, 0.0); }`, {}, { uBox: box });

// ───────── Mgła i obraz końcowy ─────────
const PELNY = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export const mgla = (u: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ uniforms: { ...U, ...u } as never, depthTest: false, depthWrite: false, vertexShader: PELNY, fragmentShader: `
precision highp float; precision highp sampler3D; varying vec2 vUv; uniform sampler2D tDepth, tH, tGlow; uniform sampler3D tN3; uniform mat4 uInv; uniform vec3 uFwd, uSunDir, uMgSl, uMgCi, uMgGl; uniform float uTime, uMgla, uSwiec; uniform vec4 uOpar[4], uPory; const float N = ${N}.0;
// Wysokość ziemi albo wody i to, jak głęboko w dolinie leży to miejsce
vec2 ziemia(vec2 p){ vec2 e = max(abs(p - N * 0.5) - N * 0.5, 0.0); return e.x + e.y > 0.0 ? vec2(-14.0, 0.0) : texture2D(tH, p / N).gb; }
float gest(vec3 p, out float top){ vec2 e = max(abs(p.xz - N * 0.5) - N * 0.5, 0.0); float out1 = clamp((e.x + e.y) * 0.4, 0.0, 1.0), F = mix(uMgla, max(uMgla - 1.0, -4.5), out1); vec2 zi = ziemia(p.xz); float g = zi.x; if (uPory.z > 0.0) F = max(F, g - 0.6 + zi.y * uPory.z * 3.0); for (int i = 0; i < 4; i++) { if (uOpar[i].w < -50.0) break; float d = length(p.xz - uOpar[i].xy) / uOpar[i].z; if (d < 1.0) F = max(F, mix(g - 1.0, uOpar[i].w, 1.0 - smoothstep(0.35, 1.0, d))); } vec3 w = vec3(uTime * 0.012, uTime * 0.004, -uTime * 0.016);
  vec2 a = texture(tN3, p * vec3(0.022, 0.034, 0.022) + w).rg, b = texture(tN3, p * vec3(0.062, 0.09, 0.062) - w * 1.6).rg, c = texture(tN3, p * vec3(0.17, 0.21, 0.17) + w * 2.4).rg; float n = a.r * 0.6 + b.g * 0.4, m = b.r * 0.55 + c.g * 0.45;
  top = F + (n - 0.5) * 4.6 * clamp((F - g) * 0.35, 0.15, 1.0) * (1.0 - out1 * 0.65); return clamp((top - p.y) * 0.7, 0.0, 1.0) * smoothstep(0.0, 1.8, F - g + 0.3) * (0.18 + 1.35 * smoothstep(0.33, 0.7, m)); }
void main(){
  vec4 h = uInv * vec4(vUv * 2.0 - 1.0, texture2D(tDepth, vUv).r * 2.0 - 1.0, 1.0), o = uInv * vec4(vUv * 2.0 - 1.0, -1.0, 1.0); vec3 hit = h.xyz / h.w, or = o.xyz / o.w; float far = dot(hit - or, uFwd), gora = uMgla + 3.0; gora = max(gora, -1.5);
  for (int i = 0; i < 4; i++) { if (uOpar[i].w < -50.0) break; vec3 q = or + uFwd * ((uOpar[i].w - or.y) / uFwd.y); if (length(q.xz - uOpar[i].xy) < uOpar[i].z * 1.7) gora = max(gora, uOpar[i].w + 2.0); }
  // Jesienna mgła leży na każdej wysokości, więc szuka się jej tuż nad ziemią
  float t1 = min(far, (-15.0 - or.y) / uFwd.y), t0 = max(0.0, (gora - or.y) / uFwd.y); if (uPory.z > 0.0) t0 = min(t0, max(0.0, t1 - 13.0)); vec3 col = vec3(0.0); float tr = 1.0;
  if (t1 > t0) { float len = min(t1 - t0, 34.0), st = len / 22.0, t = t0 + st * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    for (int i = 0; i < 22; i++) { if (tr < 0.02) break; vec3 p = or + uFwd * t; float top, r = gest(p, top); if (r > 0.004) { float tt, sh = exp(-gest(p + uSunDir * 1.4, tt) * 1.3 - gest(p + uSunDir * 3.4, tt) * 1.6), deep = clamp((top - p.y) * 0.2, 0.0, 1.0); vec3 c = mix(uMgCi, uMgGl, deep) + uMgSl * sh * (1.0 - deep * 0.7); { vec2 q = max(abs(p.xz - N * 0.5) - N * 0.5, 0.0); float ql = length(q); c = mix(c, uMgGl * 0.55, ql > 0.0 ? 0.72 + 0.28 * smoothstep(0.0, 10.0, ql) : 0.0); } vec2 e = step(vec2(0.0), p.xz) * step(p.xz, vec2(N)); c += texture2D(tGlow, p.xz / N).rgb * e.x * e.y * uSwiec * 0.8; float a = 1.0 - exp(-r * st * 0.5); col += tr * a * c; tr *= 1.0 - a; } t += st; } }
  if (far > 890.0) { col += tr * uMgGl * 0.6; tr = 0.0; }
  gl_FragColor = vec4(col, tr); }` });

export const obraz = (u: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ uniforms: { ...U, ...u } as never, depthTest: false, depthWrite: false, vertexShader: PELNY, fragmentShader: `
precision highp float; varying vec2 vUv; uniform sampler2D tScene, tFog, tDepth, tWojna, tNoise; uniform mat4 uInv; uniform vec2 uPx; uniform vec3 uHaze, uCienie, uSwiatla, uMgSl, uMgCi, uMgGl, uSunDir; uniform float uZakres, uTexel, uEksp, uNas, uTy, uHz, uWojna, uTime; const float N = ${N}.0;
// Kłęby mgły nad tym, czego gracz jeszcze nie odkrył
float kleby(vec2 p){ vec2 w = uTime * vec2(0.42, 0.24); float dal = smoothstep(0.2, 0.8, uTexel); return texture2D(tNoise, (p.yx + w * 0.7) / 460.0).r * 0.45 * dal + texture2D(tNoise, (p + w) / 210.0).r * (0.50 - 0.12 * dal) + texture2D(tNoise, (p.yx - w * 1.5) / 84.0).r * (0.32 - 0.20 * dal) + texture2D(tNoise, (p + w * 2.2) / 31.0).g * (0.18 - 0.13 * dal); }
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float bayer(vec2 p){ vec2 q = mod(floor(p), 4.0); float a = mod(q.x + q.y * 2.0, 4.0), b = mod(floor(q.x * 0.5) + q.y, 2.0); return (a * 0.25 + b * 0.125) - 0.45; }
void main(){
  vec4 s4 = texture2D(tScene, vUv); vec3 s = s4.rgb; float d0 = texture2D(tDepth, vUv).r * uZakres, e = 0.0, fl = s4.a, sila = smoothstep(1.5, 0.35, uTexel);
  vec2 o[4]; o[0] = vec2(1, 0); o[1] = vec2(-1, 0); o[2] = vec2(0, 1); o[3] = vec2(0, -1); float q[4];
  for (int i = 0; i < 4; i++) { q[i] = texture2D(tDepth, vUv + o[i] * uPx).r * uZakres; float pr = (fl > 0.75 ? 0.75 : 2.6) + uTexel * 1.6; if (fl > 0.25) e = max(e, smoothstep(pr, pr * 1.6, q[i] - d0)); }
  float wyp = max(q[0] + q[1], q[2] + q[3]) - 2.0 * d0; float jas = fl > 0.75 ? smoothstep(0.12 + uTexel * 0.6, 0.3 + uTexel * 1.4, wyp) * (1.0 - e) : 0.0; s *= mix(vec3(1.0), vec3(0.30, 0.29, 0.34), e * 0.8 * sila); s *= 1.0 + 0.30 * jas * sila;
  vec4 h = uInv * vec4(vUv * 2.0 - 1.0, texture2D(tDepth, vUv).r * 2.0 - 1.0, 1.0); float y = h.y / h.w; if (d0 < uZakres * 0.98) s = mix(s, uHaze, clamp((uTy + 6.0 - y) * uHz, 0.0, 0.42));
  vec4 f = texture2D(tFog, vUv); vec2 m = h.xz / h.w, km = m; float zakryte = 0.0, k0 = 0.0, sciana = 0.0;
  if (uWojna > 0.01 && d0 < uZakres * 0.98) {
    // Mgła wojny: r mówi, co teraz widać, g, co już odkryto. Tam, gdzie nikt nie patrzy, barwy gasną, a nieznane przykrywają kłęby
    // Kłęby leżą na płaszczyźnie nad ziemią: liczone po drzewach i skałach spływałyby po nich w pasy i zdradzały, co zakrywają
    vec4 bl = uInv * vec4(vUv * 2.0 - 1.0, -1.0, 1.0); vec3 skad = bl.xyz / bl.w, kier = h.xyz / h.w - skad; km = skad.xz + kier.xz * ((12.0 - skad.y) / min(kier.y, -0.001));
    vec2 e = abs(m - N * 0.5) - N * 0.5; sciana = smoothstep(-0.5, -0.15, max(e.x, e.y)); k0 = kleby(km); e = max(e, 0.0); vec4 w = texture2D(tWojna, (m + (vec2(k0, texture2D(tNoise, m / 37.0).g) - 0.5) * 9.0) / N); float brzeg = 1.0 - clamp((e.x + e.y) * 0.5, 0.0, 1.0), ciemno = (1.0 - smoothstep(0.3, 0.7, w.r)) * uWojna * brzeg;
    float sz = dot(s, vec3(0.3, 0.59, 0.11)); s = mix(s, mix(s, vec3(sz) * vec3(0.88, 0.98, 1.10), 0.42) * 0.66, ciemno); f.rgb *= 1.0 - 0.35 * ciemno;
    zakryte = smoothstep(0.34, 0.80, 1.0 - w.g + (k0 - 0.5) * 0.55) * uWojna * brzeg;
  }
  vec3 c = s * f.a + f.rgb;
  if (zakryte > 0.0) { float k1 = kleby(km + uSunDir.xz * (5.0 + 5.0 * smoothstep(0.2, 0.8, uTexel))), sw = clamp(0.42 + (k0 - k1) * 5.5, 0.0, 1.0), g = smoothstep(0.36, 0.64, k0); c = mix(c, mix(uMgGl * 1.5, uMgCi * 0.92, 0.25 + 0.75 * g) + uMgSl * sw * (0.30 + 0.55 * g), zakryte) * (1.0 - 0.45 * sciana * zakryte); }
  c *= uEksp; vec2 v = vUv - 0.5; c *= 1.0 - dot(v, v) * 0.75; c = aces(c); float l = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(l), c, uNas); c *= mix(uCienie, uSwiatla, smoothstep(0.02, 0.5, l)); c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  c = floor(c * 30.0 + 0.5 + bayer(gl_FragCoord.xy) * 0.5) / 30.0; gl_FragColor = vec4(c, 1.0); }` });
export const naEkran = (u: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: PELNY, fragmentShader: 'precision highp float; uniform sampler2D t; uniform vec2 uE, uR, uO; uniform float uSkala, uGladko; void main(){ vec2 p = (gl_FragCoord.xy - uE * 0.5) / uSkala + uR * 0.5 + uO; if (uGladko < 0.5) { gl_FragColor = texture2D(t, (floor(p) + 0.5) / uR); return; } vec2 i = floor(p - 0.5), f = clamp((p - 1.0 - i) * uSkala + 0.5, 0.0, 1.0); gl_FragColor = mix(mix(texture2D(t, (i + 0.5) / uR), texture2D(t, (i + vec2(1.5, 0.5)) / uR), f.x), mix(texture2D(t, (i + vec2(0.5, 1.5)) / uR), texture2D(t, (i + 1.5) / uR), f.x), f.y); }' });
