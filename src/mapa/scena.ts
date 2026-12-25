import * as THREE from 'three';
import { BRYLY } from './bryly';
import { atlas } from './duszki';
import { MALUNEK, U, WODA, cienRzeczy, drobiny, malowanie, mgla, naEkran, obraz, rzecz, teren, trawa, woda } from './material';
import { rozsyp } from './rozsyp';
import { G, N, lin, wDolinie, wzdluz, type Swiat } from './swiat';
import { hash, ramp } from './szum';

const half = THREE.DataUtils.toHalfFloat, DALEKO = 920, ODSUN = 450, BLISKO = 1;
type RGB = [number, number, number];
interface Pora { nazwa: string; kat: RGB; slonce: RGB; niebo: RGB; dol: RGB; chmury: number; swiec: number; haze: RGB; hz: number; mgSl: RGB; mgCi: RGB; mgGl: RGB; cienie: RGB; swiatla: RGB; eksp: number; nas: number }
export const PORY: Pora[] = [
  { nazwa: 'Pochmurno', kat: [-0.5, 0.78, 0.2], slonce: [1.05, 1.02, 0.95], niebo: [0.78, 0.88, 0.97], dol: [0.34, 0.33, 0.30], chmury: 0.75, swiec: 0.45, haze: [0.20, 0.235, 0.25], hz: 0.017, mgSl: [0.24, 0.24, 0.235], mgCi: [0.24, 0.275, 0.29], mgGl: [0.055, 0.068, 0.075], cienie: [0.95, 1.0, 1.03], swiatla: [1.02, 1.0, 0.95], eksp: 0.95, nas: 0.70 },
  { nazwa: 'Niskie słońce', kat: [-0.80, 0.46, 0.16], slonce: [2.65, 1.86, 1.12], niebo: [0.42, 0.52, 0.64], dol: [0.25, 0.225, 0.195], chmury: 0.6, swiec: 0.5, haze: [0.135, 0.128, 0.125], hz: 0.015, mgSl: [0.34, 0.245, 0.165], mgCi: [0.105, 0.12, 0.14], mgGl: [0.028, 0.032, 0.040], cienie: [0.90, 0.98, 1.08], swiatla: [1.05, 0.99, 0.90], eksp: 0.92, nas: 0.70 },
  { nazwa: 'Noc', kat: [0.55, 0.66, -0.12], slonce: [0.40, 0.56, 0.84], niebo: [0.115, 0.165, 0.27], dol: [0.05, 0.06, 0.09], chmury: 0.5, swiec: 1.25, haze: [0.022, 0.034, 0.055], hz: 0.017, mgSl: [0.09, 0.125, 0.18], mgCi: [0.032, 0.046, 0.072], mgGl: [0.010, 0.014, 0.024], cienie: [0.92, 1.0, 1.12], swiatla: [0.98, 1.0, 1.04], eksp: 1.25, nas: 0.76 },
];
const v3 = (a: RGB) => new THREE.Vector3(...a);
/** Gdzie jesienią leży mgła, z miękkim brzegiem. */
function doliny(w: Swiat): Float32Array {
  let a = new Float32Array(N * N); for (let i = 0; i < N * N; i++) a[i] = wDolinie(w, i) ? 1 : 0;
  const R = 3; for (const [dx, dz] of [[1, 0], [0, 1]]) { const b = new Float32Array(N * N); for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { let s = 0; for (let k = -R; k <= R; k++) s += a[Math.min(N - 1, Math.max(0, z + dz * k)) * N + Math.min(N - 1, Math.max(0, x + dx * k))]; b[z * N + x] = s / (2 * R + 1); } a = b; } return a;
}

export class Scena {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.OrthographicCamera(-1, 1, 1, -1, BLISKO, DALEKO);
  cel = { x: N / 2, z: N / 2, widok: 60, obrot: -0.5, nachyl: 0.68 }; jest = { ...this.cel, y: 6 }; swiat!: Swiat; mglaCel = 0.6; mglaJest = 0.6; pora = 1; k = 3; ile = { sztuk: 0, traw: 0 };
  private grupa = new THREE.Group(); private trawy: THREE.Mesh[] = []; private znaczniki = new THREE.Group(); private sRT!: THREE.WebGLRenderTarget; private fRT!: THREE.WebGLRenderTarget; private oRT!: THREE.WebGLRenderTarget; private cRT: THREE.WebGLRenderTarget; private gRT: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh; private qs = new THREE.Scene(); private qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private pyl!: THREE.Points; private box = { value: new THREE.Vector4(N / 2, N / 2, 0, 60) }; private ph: number[] = [0, 0];
  private F = { tDepth: { value: null as THREE.Texture | null }, uInv: { value: new THREE.Matrix4() }, uFwd: { value: new THREE.Vector3() }, uMgSl: { value: new THREE.Vector3() }, uMgCi: { value: new THREE.Vector3() }, uMgGl: { value: new THREE.Vector3() }, uMgla: { value: 0.6 }, uOpar: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 1, -99)) } };
  private O = { tScene: { value: null as THREE.Texture | null }, tFog: { value: null as THREE.Texture | null }, tDepth: this.F.tDepth, uInv: this.F.uInv, uPx: { value: new THREE.Vector2() }, uHaze: { value: new THREE.Vector3() }, uCienie: { value: new THREE.Vector3() }, uSwiatla: { value: new THREE.Vector3() }, uZakres: { value: DALEKO - BLISKO }, uEksp: { value: 1 }, uNas: { value: 0.9 }, uTy: { value: 6 }, uHz: { value: 0.015 }, uMgSl: this.F.uMgSl, uMgCi: this.F.uMgCi, uMgGl: this.F.uMgGl, tWojna: { value: null as THREE.DataTexture | null }, uWojna: { value: 0 } };
  /** Mgła wojny: co widać i co odkryto, w siatce o boku `bok`. Obraz dochodzi do niej płynnie. */
  private wojna = { bok: 0, cel: new Float32Array(0), jest: new Float32Array(0), tex: new Uint8Array(0), rusza: false }; private wojnaCel = 0;
  private E = { t: { value: null as THREE.Texture | null }, uE: { value: new THREE.Vector2() }, uR: { value: new THREE.Vector2() }, uO: { value: new THREE.Vector2() }, uSkala: { value: 3 }, uGladko: { value: 0 } };
  private mM = mgla(this.F); private mO = obraz(this.O); private mE = naEkran(this.E); readonly mat = { teren: teren(), kol: rzecz(true), stoi: rzecz(false), zywe: rzecz(false, true), cien: cienRzeczy(), trawa: trawa(), woda: woda(), gleba: new THREE.MeshBasicMaterial() }; private geo = new Map<string, THREE.BufferGeometry>();
  /** Rzeczy i kępy traw w koszykach 8×8 pól, żeby dało się je usunąć w wybranym miejscu. */
  private spis = new Map<number, { id: string; x: number; z: number; m: THREE.InstancedMesh; i: number }[]>(); private kepy = new Map<number, { x: number; z: number; g: THREE.InstancedBufferGeometry; i: number }[]>();
  private maska = new Uint8Array(0); private blask = { baza: new Float32Array(0), gl: new Uint16Array(0) }; private mMal!: THREE.ShaderMaterial; private slonce: { c: THREE.OrthographicCamera; d: THREE.Vector3 } | null = null;
  constructor(public canvas: HTMLCanvasElement) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' })); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.setClearColor(0x000000, 0);
    U.tAtlas.value = atlas(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mM); this.quad.frustumCulled = false; this.qs.add(this.quad); this.scene.add(this.grupa, this.znaczniki);
    const dt = new THREE.DepthTexture(4096, 4096); dt.type = THREE.UnsignedIntType; dt.minFilter = dt.magFilter = THREE.NearestFilter; this.cRT = new THREE.WebGLRenderTarget(4096, 4096, { depthTexture: dt, format: THREE.RedFormat }); U.tShadow.value = dt;
    this.gRT = new THREE.WebGLRenderTarget(MALUNEK, MALUNEK, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.NearestFilter }); U.tGround.value = this.gRT.texture;
    const n = 1500, a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = hash(i, 5, 5); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aR', new THREE.BufferAttribute(a, 4)); const p = new THREE.Points(g, drobiny(this.box)); p.frustumCulled = false; p.userData.bezCienia = true; this.scene.add(p); this.pyl = p;
    this.rozmiar(); addEventListener('resize', () => this.rozmiar());
  }
  /** Czy wielkość punktu obrazu zależy od przybliżenia: z bliska o kilka procent większy, z daleka drobniejszy. */
  zmiennePunkty = false; private stopien = 1;
  private dopasujPunkty(): void {
    const w = this.jest.widok, chce = !this.zmiennePunkty ? 1 : w < 38 ? Math.min(1.1, 1 + (0.1 * Math.log(38 / w)) / Math.log(38 / 18)) : Math.max(0.8, 1 - (0.2 * Math.log(w / 38)) / Math.log(130 / 38)), s = Math.round(chce * 20) / 20;
    // Punkty niecałej wielkości mają brzegi zmieszane z sąsiadem, inaczej jedne byłyby szersze od drugich
    this.E.uGladko.value = this.zmiennePunkty ? 1 : 0;
    if (s !== this.stopien && (Math.abs(chce - this.stopien) > 0.032 || !this.zmiennePunkty)) { this.stopien = s; this.rozmiar(); }
  }
  rozmiar(): void {
    const d = Math.min(2, devicePixelRatio), W = Math.round(innerWidth * d), H = Math.round(innerHeight * d); this.renderer.setPixelRatio(1); this.renderer.setSize(W, H, false); this.k = Math.max(2, Math.round(H / 460)) * this.stopien; const w = Math.ceil(W / this.k) + 2, h = Math.ceil(H / this.k) + 2;
    for (const t of [this.sRT, this.fRT, this.oRT]) { t?.depthTexture?.dispose(); t?.dispose(); } const near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const, dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType;
    this.sRT = new THREE.WebGLRenderTarget(w, h, { ...near, type: THREE.HalfFloatType, depthTexture: dt }); this.fRT = new THREE.WebGLRenderTarget(w, h, { ...near, type: THREE.HalfFloatType, depthBuffer: false }); this.oRT = new THREE.WebGLRenderTarget(w, h, { ...near, depthBuffer: false });
    this.F.tDepth.value = dt; this.O.tScene.value = this.sRT.texture; this.O.tFog.value = this.fRT.texture; this.O.uPx.value.set(1 / w, 1 / h); this.E.t.value = this.oRT.texture; this.E.uE.value.set(W, H); this.E.uR.value.set(w, h); this.E.uSkala.value = this.k; this.ph = [w, h];
  }

  rozsypane!: ReturnType<typeof rozsyp>;
  ustaw(w: Swiat): void {
    this.swiat = w; for (const gr of [this.grupa, this.znaczniki]) { gr.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); if (m instanceof THREE.InstancedMesh) m.dispose(); }); gr.clear(); } this.trawy = []; this.spis.clear(); this.kepy.clear(); this.sadzone.clear(); this.padaja = [];
    const R = (this.rozsypane = rozsyp(w)); this.tekstury(w, R); this.ziemia(w); this.wody(w); this.rzeczy(R); this.trawnik(R); this.oznacz(w); this.mMal?.dispose(); this.mMal = malowanie(new THREE.Vector3(w.znaki[5].x, w.znaki[5].z, 0)); this.quadPass(this.mMal, this.gRT); this.ustawPore(this.pora);
  }
  private tekstury(w: Swiat, R: ReturnType<typeof rozsyp>): void {
    const S = N * 2, H = new Uint16Array(S * S * 4), dol = doliny(w), hf = new Float32Array(S * S), M = new Uint8Array(S * S * 4), li = new Float32Array(S * S); for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) { const h = w.wys((x + 0.5) / 2, (z + 0.5) / 2); hf[z * S + x] = h; const i = (z * S + x) * 4; H[i] = half(h); H[i + 1] = half(Math.max(h, w.wodaH[z * G + x])); H[i + 2] = half(dol[(z >> 1) * N + (x >> 1)]); }
    for (const q of R.sciolka) { const r = q.r * 2; for (let z = Math.max(0, (q.z * 2 - r) | 0); z < Math.min(S, q.z * 2 + r); z++) for (let x = Math.max(0, (q.x * 2 - r) | 0); x < Math.min(S, q.x * 2 + r); x++) { const d = Math.hypot(x + 0.5 - q.x * 2, z + 0.5 - q.z * 2) / r; if (d < 1) li[z * S + x] += q.sila * (1 - d * d) * 0.85; } }
    const B = 7, sat = new Float64Array((S + 1) * (S + 1)); for (let z = 0; z < S; z++) { let s = 0; for (let x = 0; x < S; x++) { s += hf[z * S + x]; sat[(z + 1) * (S + 1) + x + 1] = sat[z * (S + 1) + x + 1] + s; } }
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) { const i = z * S + x, a = Math.max(0, x - B), b = Math.min(S, x + B + 1), c = Math.max(0, z - B), d = Math.min(S, z + B + 1), sr = (sat[d * (S + 1) + b] - sat[c * (S + 1) + b] - sat[d * (S + 1) + a] + sat[c * (S + 1) + a]) / ((b - a) * (d - c)), wd = w.wodaH[z * G + x], sc = Math.min(1, li[i]); M[i * 4] = sc * 255; M[i * 4 + 1] = Math.min(1, lin(w.szlak, (x + 0.5) / 2, (z + 0.5) / 2) * 1.5) * 255; M[i * 4 + 2] = wd > -50 ? ramp(0.75, 0.05, hf[i] - wd) * 255 : 0; M[i * 4 + 3] = Math.max(0.42, 1 - Math.max(0, sr - hf[i]) * 0.2) * (1 - sc * 0.22) * 255; }
    const gl = new Uint16Array(N * N * 4), gf = new Float32Array(N * N * 4); for (const q of R.swiatla) for (let z = Math.max(0, (q.z - q.r) | 0); z < Math.min(N, q.z + q.r); z++) for (let x = Math.max(0, (q.x - q.r) | 0); x < Math.min(N, q.x + q.r); x++) { const d = Math.hypot(x + 0.5 - q.x, z + 0.5 - q.z) / q.r; if (d < 1) { const v = (1 - d * d) ** 2, i = (z * N + x) * 4; for (let c = 0; c < 3; c++) gf[i + c] += q.kol[c] * v; gf[i + 3] = q.y / 40; } } for (let i = 0; i < gl.length; i++) gl[i] = half(gf[i]); this.maska = M; this.blask = { baza: gf, gl };
    const T = (u: { value: THREE.Texture | null }, d: BufferSource, n: number, f: THREE.PixelFormat, t: THREE.TextureDataType, flt: THREE.MagnificationTextureFilter) => { u.value?.dispose(); const x = new THREE.DataTexture(d as never, n, n, f, t); x.minFilter = x.magFilter = flt; x.unpackAlignment = 1; x.needsUpdate = true; u.value = x; };
    const bi = new Uint8Array(N * N * 4); w.biom.forEach((b, i) => (bi[i * 4] = b)); T(U.tBiom, bi, N, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.NearestFilter); T(U.tH, H, S, THREE.RGBAFormat, THREE.HalfFloatType, THREE.LinearFilter); T(U.tMask, M, S, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter); T(U.tGlow, gl, N, THREE.RGBAFormat, THREE.HalfFloatType, THREE.LinearFilter);
  }
  private ziemia(w: Swiat): void {
    const h = w.h, H = (x: number, z: number) => h[Math.min(G - 1, Math.max(0, z)) * G + Math.min(G - 1, Math.max(0, x))], Q = 64;
    for (let cz = 0; cz < (G - 1) / Q; cz++) for (let cx = 0; cx < (G - 1) / Q; cx++) {
      const p = new Float32Array((Q + 1) ** 2 * 3), n = new Float32Array((Q + 1) ** 2 * 3), ix = new Uint16Array(Q * Q * 6); let k = 0;
      for (let z = 0; z <= Q; z++) for (let x = 0; x <= Q; x++) { const X = cx * Q + x, Z = cz * Q + z, i = (z * (Q + 1) + x) * 3, a = H(X - 1, Z) - H(X + 1, Z), b = H(X, Z - 1) - H(X, Z + 1), l = Math.hypot(a, 2, b); p[i] = X / 2; p[i + 1] = H(X, Z); p[i + 2] = Z / 2; n[i] = a / l; n[i + 1] = 2 / l; n[i + 2] = b / l; }
      for (let z = 0; z < Q; z++) for (let x = 0; x < Q; x++) { const a = z * (Q + 1) + x, b = a + 1, c = a + Q + 1, d = c + 1; ix.set(Math.abs(p[a * 3 + 1] - p[d * 3 + 1]) < Math.abs(p[b * 3 + 1] - p[c * 3 + 1]) ? [a, c, d, a, d, b] : [a, c, b, b, c, d], k); k += 6; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); const m = new THREE.Mesh(g, this.mat.teren); m.userData.cien = this.mat.gleba; this.grupa.add(m);
    }
    const sp: number[] = [], sn: number[] = [], D = -16, bok = (x: (i: number) => number, z: (i: number) => number, nx: number, nz: number, odw: boolean) => { for (let i = 0; i < G - 1; i++) { const a = [x(i) / 2, H(x(i), z(i)), z(i) / 2], b = [x(i + 1) / 2, H(x(i + 1), z(i + 1)), z(i + 1) / 2], c = [a[0], D, a[2]], d = [b[0], D, b[2]]; sp.push(...(odw ? [...a, ...b, ...c, ...b, ...d, ...c] : [...a, ...c, ...b, ...b, ...c, ...d])); for (let q = 0; q < 6; q++) sn.push(nx, 0, nz); } };
    bok((i) => i, () => G - 1, 0, 1, false); bok((i) => i, () => 0, 0, -1, true); bok(() => G - 1, (i) => i, 1, 0, true); bok(() => 0, (i) => i, -1, 0, false); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(sn, 3)); const m = new THREE.Mesh(g, this.mat.teren); m.userData.cien = this.mat.gleba; this.grupa.add(m);
  }
  private wody(w: Swiat): void {
    const id = new Int32Array(G * G).fill(-1), p: number[] = [], f: number[] = [], ton: number[] = [], ix: number[] = [];
    // Woda przechodzi z jednego biomu w drugi stopniowo: barwa i przejrzystość to średnia z okolicy
    const odcien = (X: number, Z: number): number[] => { const s = [0, 0, 0, 0, 0]; for (let i = 0; i < 19; i++) { const a = i * 2.39996, r = Math.sqrt(i / 19) * 15, b = w.biomAt(Math.min(N - 1, Math.max(0, X + Math.cos(a) * r)), Math.min(N - 1, Math.max(0, Z + Math.sin(a) * r))); WODA[b].forEach((v, j) => { s[j] += v / 19; }); if (b === 2) s[4] += 1 / 19; } return s; };
    const v = (x: number, z: number) => { const i = z * G + x; if (id[i] < 0) { id[i] = p.length / 3; const X = x / 2, Z = z / 2; p.push(X, w.wodaH[i], Z); let a = 0, b = 0; const r = lin(w.rzeka, X, Z); if (r < 7 && !(w.jezioro && Math.hypot(X - w.jezioro.x, Z - w.jezioro.z) < w.jezioro.r)) { let bd = 1e9, bk = 0; w.nurt.forEach((q, k) => { const d = (q.x - X) ** 2 + (q.z - Z) ** 2; if (d < bd) { bd = d; bk = k; } }); const [s, e] = wzdluz(w.nurt, bk, 2), l = Math.hypot(e.x - s.x, e.z - s.z) || 1, sl = ramp(7, 4, r); a = ((e.x - s.x) / l) * sl; b = ((e.z - s.z) / l) * sl; } const o = odcien(X, Z); f.push(a, b, o[4]); ton.push(o[0], o[1], o[2], o[3]); } return id[i]; };
    for (let z = 0; z < G - 1; z++) for (let x = 0; x < G - 1; x++) { const q = [z * G + x, z * G + x + 1, (z + 1) * G + x, (z + 1) * G + x + 1]; if (q.some((i) => w.wodaH[i] < -50) || !q.some((i) => w.h[i] < w.wodaH[i] + 0.05)) continue; const a = v(x, z), b = v(x + 1, z), c = v(x, z + 1), d = v(x + 1, z + 1); ix.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aBieg', new THREE.Float32BufferAttribute(f, 3)); g.setAttribute('aTon', new THREE.Float32BufferAttribute(ton, 4)); g.setIndex(ix); const m = new THREE.Mesh(g, this.mat.woda); m.userData.bezCienia = true; m.frustumCulled = false; this.grupa.add(m);
  }
  private rzeczy(R: ReturnType<typeof rozsyp>): void {
    const K = 4, KR = N / K, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color(); let n = 0;
    for (const [id, lista] of R.sztuki) {
      const wzory = BRYLY[id], kos = new Map<string, typeof lista>(); lista.forEach((s, i) => { const k = `${Math.floor(hash(i, 41, this.swiat.seed) * wzory.length)}|${(s.x / KR) | 0}|${(s.z / KR) | 0}`; (kos.get(k) ?? kos.set(k, []).get(k)!).push(s); }); n += lista.length;
      for (const [k, sz] of kos) {
        const w = Number(k.split('|')[0]), klucz = `${id}/${w}`; let g0 = this.geo.get(klucz); if (!g0) { g0 = wzory[w]().geometria(); g0.computeBoundingSphere(); g0.boundingSphere!.radius += 1.5; this.geo.set(klucz, g0); }
        const g = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'aCol', 'aCard', 'aInfo']) g.setAttribute(a, g0.getAttribute(a)); g.boundingSphere = g0.boundingSphere; const t = new Float32Array(sz.length * 3), cap = new Float32Array(sz.length * 4), m = new THREE.InstancedMesh(g, sz[0].tint !== '#ffffff' && sz[0].tint !== '#fff' ? this.mat.kol : this.mat.stoi, sz.length);
        sz.forEach((s, i) => { q.setFromAxisAngle(up, -s.obr); m.setMatrixAt(i, m4.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(s.s, s.sy, s.s))); c.set(s.tint); t.set([c.r * s.jas, c.g * s.jas, c.b * s.jas], i * 3); c.set(s.cap); cap.set([c.r, c.g, c.b, s.ile], i * 4); if (id[0] !== 'Z') { const kk = ((s.z / 8) | 0) * 1000 + ((s.x / 8) | 0); (this.spis.get(kk) ?? this.spis.set(kk, []).get(kk)!).push({ id, x: s.x, z: s.z, m, i }); } });
        g.setAttribute('aTint', new THREE.InstancedBufferAttribute(t, 3)); g.setAttribute('aCap', new THREE.InstancedBufferAttribute(cap, 4)); m.computeBoundingSphere(); m.userData.cien = this.mat.cien; this.grupa.add(m);
      }
    }
    this.ile.sztuk = n;
  }
  private trawnik(R: ReturnType<typeof rozsyp>): void {
    const K = 12, KR = N / K, kos: (typeof R.trawa)[] = Array.from({ length: K * K }, () => []), c = new THREE.Color(); for (const t of R.trawa) kos[((t.z / KR) | 0) * K + ((t.x / KR) | 0)].push(t); this.ile.traw = R.trawa.length;
    kos.forEach((l, i) => { if (!l.length) return; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = l.length; const p = new Float32Array(l.length * 3), t = new Float32Array(l.length * 3), d = new Float32Array(l.length * 4); let y = 0; l.forEach((s, k) => { p.set([s.x, s.y, s.z], k * 3); c.set(s.tint); t.set([c.r, c.g, c.b], k * 3); d.set([s.w, s.h, s.kafel, s.jas], k * 4); y += s.y / l.length; const kk = ((s.z / 8) | 0) * 1000 + ((s.x / 8) | 0); (this.kepy.get(kk) ?? this.kepy.set(kk, []).get(kk)!).push({ x: s.x, z: s.z, g, i: k }); }); g.setAttribute('aPos', new THREE.InstancedBufferAttribute(p, 3)); g.setAttribute('aTint', new THREE.InstancedBufferAttribute(t, 3)); g.setAttribute('aD', new THREE.InstancedBufferAttribute(d, 4)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(((i % K) + 0.5) * KR, y, (((i / K) | 0) + 0.5) * KR), KR * 0.71 + 14); const m = new THREE.Mesh(g, this.mat.trawa); m.userData.bezCienia = true; this.trawy.push(m); this.grupa.add(m); });
  }
  /** Znaczniki do widoku poziomów: obręcze to miejsca pod lokacje, jasne pasy to podejścia. */
  private oznacz(w: Swiat): void {
    const mk = (kol: string) => new THREE.MeshBasicMaterial({ color: kol, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.9 }), a = mk('#e8dcc0'), b = mk('#ffb347'), c = mk('#a9b7a0');
    for (const [l, mt, gr] of [[w.miejsca, c, 0.45], [w.osady, a, 0.9], [w.starty, a, 1.3], [w.znaki, b, 0.55]] as const) for (const p of l) { const m = new THREE.Mesh(new THREE.RingGeometry(p.r - gr, p.r, 48).rotateX(-Math.PI / 2), mt); m.position.set(p.x, w.wys(p.x, p.z) + 0.4, p.z); this.znaczniki.add(m); }
    for (const p of w.podejscia) { const g = new THREE.BufferGeometry(), v: number[] = [], n = 8; for (let i = 0; i < n; i++) for (const [t, s] of [[i, -1], [i, 1], [i + 1, -1], [i + 1, -1], [i, 1], [i + 1, 1]]) { const l = (t / n - 0.5) * p.dl, x = p.x + p.nx * l - p.nz * s * 0.8, z = p.z + p.nz * l + p.nx * s * 0.8; v.push(x, w.wys(x, z) + 0.3, z); } g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); this.znaczniki.add(new THREE.Mesh(g, a)); }
    this.znaczniki.traverse((o) => (o.userData.bezCienia = true));
  }

  /** Pora roku w obrazie: ile w nim wiosny, lata, jesieni i zimy. Cienie zmieniają się dopiero, gdy pora już nadeszła, bo wtedy drzewa są gołe albo znów w liściach. */
  poraRoku(p: readonly number[]): void {
    const u = U.uPory.value; if (u.x === p[0] && u.y === p[1] && u.z === p[2] && u.w === p[3]) return;
    const lisci = u.w; u.set(p[0], p[1], p[2], p[3]); if (lisci !== p[3] && (p[3] === 0 || p[3] === 1)) this.ustawPore(this.pora);
  }
  /** Brody, które zalewa wiosenna woda. */
  zalewane(l: { x: number; z: number }[], r: number): void { U.uZalane.value.forEach((v, i) => (l[i] ? v.set(l[i].x, l[i].z, r, 1) : v.set(0, 0, 1, 0))); }

  ustawPore(i: number): void {
    this.pora = i; const p = PORY[i], d = v3(p.kat).normalize(); U.uSunDir.value.copy(d); U.uSunCol.value.set(...p.slonce); U.uSkyCol.value.set(...p.niebo); U.uGndCol.value.set(...p.dol); U.uChmury.value = p.chmury; U.uSwiec.value = p.swiec; this.O.uHaze.value.set(...p.haze); this.O.uHz.value = p.hz; this.O.uCienie.value.set(...p.cienie); this.O.uSwiatla.value.set(...p.swiatla); this.O.uEksp.value = p.eksp; this.O.uNas.value = p.nas; this.F.uMgSl.value.set(...p.mgSl); this.F.uMgCi.value.set(...p.mgCi); this.F.uMgGl.value.set(...p.mgGl); this.cienie(d);
  }
  // ───────── Zmiany na mapie w trakcie gry ─────────
  private wKole<T extends { x: number; z: number }>(m: Map<number, T[]>, x: number, z: number, r: number, f: (q: T) => void): void { for (let b = ((z - r) / 8) | 0; b <= (((z + r) / 8) | 0); b++) for (let a = ((x - r) / 8) | 0; a <= (((x + r) / 8) | 0); a++) for (const q of m.get(b * 1000 + a) ?? []) if ((q.x - x) ** 2 + (q.z - z) ** 2 < r * r) f(q); }
  /** Usuwa z koła rośliny i głazy, wszystkie albo tylko podane rodzaje. */
  przerzedz(x: number, z: number, r: number, rodzaje?: Set<string>): void { const zero = new THREE.Matrix4().makeScale(0, 0, 0); this.wKole(this.spis, x, z, r, (q) => { if (rodzaje && !rodzaje.has(q.id)) return; q.m.setMatrixAt(q.i, zero); q.m.instanceMatrix.needsUpdate = true; }); }
  /** Rośliny, które przybyły w trakcie gry: za każdym razem cała lista, bo rosną i bywają ścinane. */
  sadz(l: { id: string; w: number; x: number; y: number; z: number; obr: number; s: number; tint: string }[]): void {
    const kos = new Map<string, typeof l>(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    for (const s of l) { const k = `${s.id}/${s.w % BRYLY[s.id].length}`; (kos.get(k) ?? kos.set(k, []).get(k)!).push(s); }
    for (const [k, m] of this.sadzone) if (!kos.has(k)) m.count = 0;
    for (const [k, sz] of kos) {
      let m = this.sadzone.get(k);
      if (!m || m.instanceMatrix.count < sz.length) {
        if (m) { this.grupa.remove(m); m.dispose(); }
        const [id, w] = k.split('/'), ile = Math.ceil(sz.length / 32) * 32; let g0 = this.geo.get(k); if (!g0) { g0 = BRYLY[id][Number(w)]().geometria(); g0.computeBoundingSphere(); this.geo.set(k, g0); }
        const g = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'aCol', 'aCard', 'aInfo']) g.setAttribute(a, g0.getAttribute(a));
        g.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(ile * 3), 3)); g.setAttribute('aCap', new THREE.InstancedBufferAttribute(new Float32Array(ile * 4), 4));
        m = new THREE.InstancedMesh(g, sz[0].tint !== '#ffffff' ? this.mat.kol : this.mat.stoi, ile); m.frustumCulled = false; m.userData.cien = this.mat.cien; this.sadzone.set(k, m); this.grupa.add(m);
      }
      const t = m.geometry.getAttribute('aTint') as THREE.InstancedBufferAttribute;
      sz.forEach((s, i) => { q.setFromAxisAngle(up, -s.obr); m.setMatrixAt(i, m4.compose(new THREE.Vector3(s.x, s.y, s.z), q, new THREE.Vector3(s.s, s.s, s.s))); c.set(s.tint); t.setXYZ(i, c.r, c.g, c.b); });
      m.count = sz.length; m.instanceMatrix.needsUpdate = true; t.needsUpdate = true;
    }
  }
  private sadzone = new Map<string, THREE.InstancedMesh>();
  /** Ścięte drzewo najpierw się przewraca, a dopiero potem znika. */
  private padaja: { m: THREE.InstancedMesh; p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3; os: THREE.Vector3; t: number }[] = [];
  zetnij(x: number, z: number, rodzaje: Set<string>, widac: boolean): void {
    this.wKole(this.spis, x, z, 0.4, (r) => {
      if (!rodzaje.has(r.id)) return;
      const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); r.m.getMatrixAt(r.i, m4); m4.decompose(p, q, s);
      if (widac && s.x > 0.01) {
        const g = new THREE.BufferGeometry(), a = hash(r.i, 3, 41) * 6.283; for (const [n, d] of Object.entries(r.m.geometry.attributes)) g.setAttribute(n, n === 'aTint' || n === 'aCap' ? new THREE.InstancedBufferAttribute((d.array as Float32Array).slice(r.i * d.itemSize, (r.i + 1) * d.itemSize), d.itemSize) : d);
        const m = new THREE.InstancedMesh(g, r.m.material, 1); m.frustumCulled = false; m.userData.bezCienia = true; m.setMatrixAt(0, m4); this.grupa.add(m); this.padaja.push({ m, p, q, s, os: new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), t: 0 });
      }
      r.m.setMatrixAt(r.i, new THREE.Matrix4().makeScale(0, 0, 0)); r.m.instanceMatrix.needsUpdate = true;
    });
  }
  /** Przesuwa w czasie drzewa, które właśnie się przewracają. */
  przewracaj(dt: number): void {
    this.padaja = this.padaja.filter((d) => {
      d.t += dt; if (d.t > 4) { this.grupa.remove(d.m); d.m.dispose(); return false; }
      const k = Math.min(1, d.t / 1.5), q = new THREE.Quaternion().setFromAxisAngle(d.os, k * k * k * 1.5).multiply(d.q);
      d.m.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(d.p.x, d.p.y - Math.max(0, d.t - 2.4) * 0.5, d.p.z), q, d.s)); d.m.instanceMatrix.needsUpdate = true;
      return true;
    });
  }
  /** Usuwa drzewa, głazy i trawę w kole. */
  oczysc(x: number, z: number, r: number): void { this.przerzedz(x, z, r + 1); this.wykos(x, z, r); }
  /** Usuwa w kole samą trawę i trzciny. */
  wykos(x: number, z: number, r: number): void {
    this.wKole(this.kepy, x, z, r, (q) => { const a = q.g.getAttribute('aD') as THREE.InstancedBufferAttribute; a.setXY(q.i, 0, 0); a.needsUpdate = true; });
  }
  /** Wydeptana ziemia wzdłuż odcinka; siła 0,6 to goła ścieżka. */
  udepcz(ax: number, az: number, bx: number, bz: number, r: number, sila: number): void {
    const S = N * 2, M = this.maska, dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; for (let z = Math.max(0, ((Math.min(az, bz) - r) * 2) | 0); z <= Math.min(S - 1, (Math.max(az, bz) + r) * 2); z++) for (let x = Math.max(0, ((Math.min(ax, bx) - r) * 2) | 0); x <= Math.min(S - 1, (Math.max(ax, bx) + r) * 2); x++) { const X = (x + 0.5) / 2, Z = (z + 0.5) / 2, t = Math.min(1, Math.max(0, ((X - ax) * dx + (Z - az) * dz) / l2)), d = Math.hypot(X - ax - dx * t, Z - az - dz * t); if (d < r) { const i = (z * S + x) * 4 + 1; M[i] = Math.max(M[i], ramp(r, r * 0.45, d) * sila * 255); } }
  }
  /** Światła budynków: okna i ogniska, dodane do świateł mapy. */
  ustawSwiatla(l: { x: number; z: number; y: number; r: number; kol: RGB }[]): void {
    const f = this.blask.baza.slice(), { gl } = this.blask; for (const q of l) for (let z = Math.max(0, (q.z - q.r) | 0); z < Math.min(N, q.z + q.r); z++) for (let x = Math.max(0, (q.x - q.r) | 0); x < Math.min(N, q.x + q.r); x++) { const d = Math.hypot(x + 0.5 - q.x, z + 0.5 - q.z) / q.r; if (d < 1) { const v = (1 - d * d) ** 2, i = (z * N + x) * 4; for (let c = 0; c < 3; c++) f[i + c] += q.kol[c] * v; f[i + 3] = q.y / 40; } }
    for (let i = 0; i < gl.length; i++) gl[i] = half(f[i]); U.tGlow.value!.needsUpdate = true;
  }
  /** Maluje ziemię od nowa po `udepcz`. */
  przemaluj(): void { U.tMask.value!.needsUpdate = true; this.quadPass(this.mMal, this.gRT); }
  /** Cienie tylko wokół zmienionego miejsca: reszta mapy zostaje, jak była. */
  cienieW(x: number, z: number, r: number): void {
    if (!this.slonce) return; const { c, d } = this.slonce, S = this.cRT.width, p = new THREE.Vector3(x, this.swiat.wys(x, z) + 4, z).project(c), px = ((p.x + 1) / 2) * S, py = ((1 - p.y) / 2) * S, R = Math.ceil((r / (c.right - c.left)) * S), a = Math.max(0, Math.floor(px - R)), b = Math.max(0, Math.floor(py - R)), w = Math.min(S, Math.ceil(px + R)) - a, h = Math.min(S, Math.ceil(py + R)) - b; if (w > 0 && h > 0) this.cienie(d, [a, b, w, h]);
  }
  /** Piksele ekranu na punkt obrazu w skali kamery i z powrotem. */
  private naObraz(ex: number, ey: number): THREE.Vector2 { const d = innerWidth ? this.E.uE.value.x / innerWidth : 1, [w, h] = this.ph, o = this.E.uO.value, k = this.k; return new THREE.Vector2((((ex * d - this.E.uE.value.x / 2) / k + w / 2 + o.x) / w) * 2 - 1, (((this.E.uE.value.y / 2 - ey * d) / k + h / 2 + o.y) / h) * 2 - 1); }
  /** Punkt mapy pod kursorem albo null, gdy kursor jest poza mapą. */
  punkt(ex: number, ey: number): { x: number; y: number; z: number } | null {
    const n = this.naObraz(ex, ey), o = new THREE.Vector3(n.x, n.y, -1).unproject(this.camera), d = new THREE.Vector3(); this.camera.getWorldDirection(d); let t = (46 - o.y) / d.y; const nad = (q: number) => { const X = o.x + d.x * q, Z = o.z + d.z * q; return X < 0 || Z < 0 || X > N || Z > N ? 1 : o.y + d.y * q - this.swiat.wys(X, Z); };
    for (const k = (-6 - o.y) / d.y; t < k; t += 0.6) if (nad(t) <= 0) { let a = t - 0.6, b = t; for (let i = 0; i < 8; i++) { const m = (a + b) / 2; if (nad(m) <= 0) b = m; else a = m; } return { x: o.x + d.x * b, y: o.y + d.y * b, z: o.z + d.z * b }; } return null;
  }
  naEkranie(x: number, y: number, z: number): { x: number; y: number } { const p = new THREE.Vector3(x, y, z).project(this.camera), d = this.E.uE.value.x / innerWidth, [w, h] = this.ph, o = this.E.uO.value, k = this.k; return { x: ((((p.x + 1) / 2) * w - w / 2 - o.x) * k + this.E.uE.value.x / 2) / d, y: (this.E.uE.value.y / 2 - (((p.y + 1) / 2) * h - h / 2 - o.y) * k) / d }; }

  /** Cienie liczone raz na porę dnia, od razu dla całej mapy; `w` ogranicza je do wycinka tekstury. */
  private cienie(d: THREE.Vector3, w?: [number, number, number, number]): void {
    const c = new THREE.OrthographicCamera(), o = new THREE.Vector3(N / 2, 8, N / 2), min = new THREE.Vector3(1e9, 1e9, 1e9), max = min.clone().negate(), q = new THREE.Vector3(); c.position.copy(o).addScaledVector(d, 450); c.lookAt(o); c.updateMatrixWorld(); for (const x of [0, N]) for (const y of [-4, 46]) for (const z of [0, N]) { q.set(x, y, z).applyMatrix4(c.matrixWorldInverse); min.min(q); max.max(q); }
    c.left = min.x; c.right = max.x; c.bottom = min.y; c.top = max.y; c.near = -max.z; c.far = -min.z; c.updateProjectionMatrix(); U.uSunRight.value.setFromMatrixColumn(c.matrixWorld, 0); U.uSunUp.value.setFromMatrixColumn(c.matrixWorld, 1); U.uSunM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.slonce = { c, d: d.clone() };
    const zm: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [], uk: THREE.Object3D[] = []; this.scene.traverse((x) => { const m = x as THREE.Mesh; if (x.userData.bezCienia) { if (x.visible) { uk.push(x); x.visible = false; } } else if (x.userData.cien) { zm.push([m, m.material]); m.material = x.userData.cien; } });
    U.tShadow.value = null; const S = this.cRT.width; if (w) { this.cRT.viewport.set(w[0], S - w[1] - w[3], w[2], w[3]); this.cRT.scissor.copy(this.cRT.viewport); this.cRT.scissorTest = true; c.setViewOffset(S, S, w[0], w[1], w[2], w[3]); } else { this.cRT.viewport.set(0, 0, S, S); this.cRT.scissorTest = false; }
    this.renderer.setRenderTarget(this.cRT); this.renderer.clear(); this.renderer.render(this.scene, c); this.renderer.setRenderTarget(null); c.clearViewOffset(); U.tShadow.value = this.cRT.depthTexture; zm.forEach(([m, a]) => (m.material = a)); uk.forEach((x) => (x.visible = true));
  }
  private quadPass(m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null): void { this.quad.material = m; this.renderer.setRenderTarget(t); this.renderer.render(this.qs, this.qc); }

  /** Podaje nową mgłę wojny albo ją zdejmuje. Brzegi rozmywa, żeby nie było widać kratek; `odRazu` pomija płynne przejście. */
  mglaWojny(widac: Uint8Array | null, odkryte: Uint8Array | null = null, bok = 0, odRazu = false): void {
    this.wojnaCel = widac ? 1 : 0; if (odRazu) this.O.uWojna.value = this.wojnaCel; if (!widac || !odkryte) return;
    const w = this.wojna;
    if (w.bok !== bok) { w.bok = bok; w.cel = new Float32Array(bok * bok * 2); w.jest = new Float32Array(bok * bok * 2); w.tex = new Uint8Array(bok * bok * 4); this.O.tWojna.value?.dispose(); const t = (this.O.tWojna.value = new THREE.DataTexture(w.tex as never, bok, bok)); t.minFilter = t.magFilter = THREE.LinearFilter; odRazu = true; }
    for (let z = 0; z < bok; z++) for (let x = 0; x < bok; x++) { let a = 0, b = 0, n = 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Z = z + dz; if (X < 0 || Z < 0 || X >= bok || Z >= bok) continue; const k = (dx ? 1 : 2) * (dz ? 1 : 2), i = Z * bok + X; a += widac[i] * k; b += odkryte[i] * k; n += k; } const i = (z * bok + x) * 2; w.cel[i] = a / n; w.cel[i + 1] = b / n; }
    if (odRazu) w.jest.set(w.cel); w.rusza = true;
  }
  private plynnaWojna(dt: number): void {
    const u = this.O.uWojna, w = this.wojna; u.value += (this.wojnaCel - u.value) * (1 - Math.exp(-dt * 3)); if (Math.abs(this.wojnaCel - u.value) < 0.005) u.value = this.wojnaCel; if (!w.rusza) return;
    const k = 1 - Math.exp(-dt * 4.5); let naj = 0; for (let i = 0; i < w.cel.length; i++) { const d = w.cel[i] - w.jest[i]; if (d) { w.jest[i] += d * k; if (Math.abs(d) > naj) naj = Math.abs(d); w.tex[(i >> 1) * 4 + (i & 1)] = w.jest[i] * 255; } else w.tex[(i >> 1) * 4 + (i & 1)] = w.cel[i] * 255; }
    if (naj < 0.004) { w.jest.set(w.cel); w.rusza = false; } this.O.tWojna.value!.needsUpdate = true;
  }

  /** Miejsca, w których mgła podnosi się sama: środek, promień i wysokość nad ziemią. Najwyżej cztery naraz. */
  opary(l: { x: number; z: number; r: number; h: number }[]): void { this.F.uOpar.value.forEach((v, i) => { const q = l[i]; if (q) v.set(q.x, q.z, q.r, this.swiat.wys(q.x, q.z) + q.h); else v.set(0, 0, 1, -99); }); }

  /** Ile świata mieści się w jednym pikselu ekranu. */
  get skalaEkranu(): number { return this.jest.widok / innerHeight; }
  skocz(): void { Object.assign(this.jest, this.cel); this.jest.y = this.grunt(); this.mglaJest = this.mglaCel; }
  private grunt(): number { const w = this.swiat, j = this.jest; let s = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) s += w.wys(j.x + a * 7, j.z + b * 7) / 9; return s; }
  klatka(dt: number): void {
    const j = this.jest, c = this.cel, k = 1 - Math.exp(-dt * 6.5), r = this.renderer; this.dopasujPunkty(); const [w, h] = this.ph; U.uTime.value += dt; for (const q of ['x', 'z', 'widok', 'obrot', 'nachyl'] as const) { j[q] += (c[q] - j[q]) * k; if (Math.abs(c[q] - j[q]) < 1e-4) j[q] = c[q]; } j.y += (this.grunt() - j.y) * (1 - Math.exp(-dt * 2.2)); this.mglaJest += (this.mglaCel - this.mglaJest) * (1 - Math.exp(-dt * 3)); this.plynnaWojna(dt);
    const cp = Math.cos(j.nachyl), fwd = new THREE.Vector3(-Math.sin(j.obrot) * cp, -Math.sin(j.nachyl), -Math.cos(j.obrot) * cp), cel = new THREE.Vector3(j.x, j.y, j.z), cam = this.camera; cam.position.copy(cel).addScaledVector(fwd, -ODSUN); cam.lookAt(cel); cam.updateMatrixWorld();
    const rt = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1), tx = j.widok / (h - 2), a = cel.dot(rt) / tx, b = cel.dot(up) / tx, ra = Math.round(a), rb = Math.round(b);
    cam.position.addScaledVector(rt, (ra - a) * tx).addScaledVector(up, (rb - b) * tx); cam.updateMatrixWorld(); cam.left = (-w * tx) / 2; cam.right = (w * tx) / 2; cam.top = (h * tx) / 2; cam.bottom = (-h * tx) / 2; cam.updateProjectionMatrix(); this.E.uO.value.set(a - ra, b - rb);
    U.uRight.value.copy(rt); U.uUp.value.copy(up); U.uTexel.value = tx; this.pyl.visible = tx < 0.36; this.F.uFwd.value.copy(fwd); this.F.uInv.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); this.F.uMgla.value = this.mglaJest; this.O.uTy.value = j.y; this.box.value.set(j.x, j.z, 0, Math.min(150, j.widok * 1.6));
    const blisko = tx < 0.62; for (const t of this.trawy) t.visible = blisko; this.znaczniki.visible = U.uPoz.value > 0.5; r.info.reset();
    r.setRenderTarget(this.sRT); r.clear(); r.render(this.scene, cam); this.quadPass(this.mM, this.fRT); this.quadPass(this.mO, this.oRT); this.quadPass(this.mE, null);
  }
}
