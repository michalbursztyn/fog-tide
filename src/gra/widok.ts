// Pokazuje stan gry na mapie. Niczego nie rozstrzyga: czyta Stan i ustawia modele, ludzi, dym i światła.
import * as THREE from 'three';
import { BOR, KOSCI, LEGI, POLANA, POPIEL, TOPIEL, TURNIE, WRZOS, pole, wzdluz, type Punkt } from '../mapa/swiat';
import { hash } from '../mapa/szum';
import type { Scena } from '../mapa/scena';
import { opis, przeswit, type Lokacja } from './lokacje';
import { opisLudu, rozmiar, type Lud } from './ludy';
import type { Ruch } from './modeleCialo';
import { PODNIESIONY } from './modeleUlepszen';
import { DYM, FACHY, modelBudynku, modelDworu, modelPola, schody as modelSchodow, type Fach } from './modele';
import { OS_TREBUSZA } from './modeleGrodow';
import { TURKUS } from './modeleOdnog';
import { zbuduj } from './modeleOgnia';
import { DYM_LOKACJI, ZWIERZETA, modelLokacji } from './modeleLokacji';
import { bieg, dogon, krokow, praca, skrec } from './widokRuchu';
import { BARWA_LUDU, DYM_LUDOW, OSADA_LUDU } from './modeleLudow';
import { NA_POLCE, NOSZONE, PRZESLO, most as modelMostu, pamiatka } from './modeleTrofeow';
import { PROPORCZYKI, STOPNI } from './modeleZapasow';
import { TROFEUM, WALCZACY } from './modeleWalki';
import { kluczMuru, ulozMur, type KawalekMuru } from './mury';
import { naMurze, odMuru, srodekOdcinka, type Obwod, type Odcinek } from './palisada';
import { obrys, obrysBudynku, odObrysu, styk, type Miejsce, type Obrys } from './obrys';
import { PROMIEN_DWORU, type Budynek, type Osada, type Stan } from './stan';
import { DRZEWA, dlugosc, naDrodze, type Schody } from './teren';
import { samObrot } from './ukladanie';
import { WidokKrainy } from './widokKrainy';
import { WidokOgnia } from './widokOgnia';
import { PO_SCHODACH, Podswietlenie, WOLNE } from './widokStawiania';
import { OCZEK } from './mgla';
import { BALISTA, BUDYNKI, DLUGIE_SMIGI, LATARNIA, MOST, OS_OSADY, SKARBOW, STRAZNICY, WIEZA_SIEGA, WROTA, type Ktokolwiek, type Rodzaj, type Ulepszenie } from './zasady';

/** Barwy graczy na chorągwiach i ubraniach wojowników. */
export const BARWY = ['#c2452b', '#4a82ad'];
/** Główny budynek patrzy w stronę, z której na początku patrzy gracz. */
/** Zielonkawa barwa mówi obrazowi, że to lekki dym z komina, a nie z pożaru; im jaśniejsza, tym rzadszy. */
const DYM_Z_KOMINA = '#466a46';
export const OBROT_DWORU = OS_OSADY;
const FACH: Partial<Record<Rodzaj, Fach>> = { pole: 'rolnik', drwal: 'drwal', kamieniolom: 'kamieniarz', mlyn: 'rzemieslnik', warsztat: 'rzemieslnik', targ: 'rzemieslnik', przystan: 'rolnik', karczma: 'rzemieslnik', browar: 'rolnik', psiarnia: 'drwal', cegielnia: 'kamieniarz', platnerz: 'rzemieslnik', kuchnia: 'rolnik', plac: 'wolny', jarmark: 'rzemieslnik', gosciniec: 'wolny', zagroda: 'rolnik', szyb: 'kamieniarz', smolarnia: 'drwal', klatki: 'drwal', trebusz: 'kamieniarz', kantor: 'rzemieslnik', wrota: 'wolny' };
/** Stojak na trofea stoi z prawej strony wejścia, a skarby państwa leżą od wejścia w lewo. */
const STOJAK = { kat: 0.74, r: 6.75, obrot: 0.42 }, SKARBY_OD = -1.6;
/** Od ilu żywności albo materiałów stos przy głównym budynku jest o stopień wyższy. */
const PROGI_STOSU = [25, 90, 200, 400, 800].slice(0, STOPNI);
const NAJWIECEJ = 420, NAJWIECEJ_KREGOW = 500;
const CHOD = 2.1, Z_WIADREM = 4.4;
const GORA = new THREE.Vector3(0, 1, 0), BOK = new THREE.Vector3(0, 0, 1);

interface Ludek {
  osada: number; fach: Fach | Ktokolwiek; /** Budynek, w którym pracuje; 0, gdy wolny. */ praca: number;
  x: number; z: number; kat: number; droga: Punkt[]; przeszedl: number; razem: number; czeka: number; wPracy: boolean; nr: number;
  /** Chwila kroku, jak szeroko teraz idzie i dokąd zwrócony jest na ekranie: skręca, a nie przeskakuje. */ faza: number; chod: number; zwrot: number;
}
type Wymien = (id: string, klucz: string, x: number, z: number, r: number, zrob: () => Postawiony, cien?: number) => void;
/** Jeden egzemplarz powtarzanego modelu, w razie potrzeby rozciągnięty. */
interface Kawalek { x: number; y: number; z: number; kat: number; sx?: number; sy?: number; sz?: number; wznosi?: number }
/** Ile ziemia opada pod budynkiem najbardziej, przy jakiej wysokości pale zastępują podmurówkę, i grubość jednej jej warstwy. */
const NAJWIEKSZY_SPADEK = 3.7, NA_PALE = 1.35, WARSTWA = 0.42;
interface Postawiony { klucz: string; rzeczy: THREE.Object3D[]; y: number; smigla?: THREE.InstancedMesh; dym: THREE.Vector3[] }

/** Wykute w zboczu albo porzucone na ziemi: nie potrzebują podmurówki. */
const WTOPIONE = new Set(['kopalnia', 'spizarnia', 'zbrojownia', 'woz', 'tulacze']);

export class Widok {
  private readonly grupa = new THREE.Group();
  private readonly geo = new Map<string, THREE.BufferGeometry>();
  private readonly stoi = new Map<string, Postawiony>();
  private readonly ludzie = new Map<number, Ludek[]>();
  private readonly tlum = new Map<string, { m: THREE.InstancedMesh; ile: number; ruch: THREE.InstancedBufferAttribute | null }>();
  readonly kraina: WidokKrainy;
  private readonly pozary: WidokOgnia;
  private wersja = -1;
  private odLudzi = 0;
  private nr = 0;
  private czasDymu = 0;
  private readonly podglad = new THREE.Group();
  private readonly punkty: THREE.InstancedMesh;
  readonly swiatlo = new Podswietlenie(() => this.s);
  /** Okręgi pod zaznaczonymi i strzałki w miejscach, w których staną. */
  private readonly kregi: THREE.InstancedMesh; private readonly strzalki: THREE.InstancedMesh;
  private wersjaMgly = -1; private znanych = -1;
  private readonly m4 = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();

  constructor(private readonly scena: Scena, private readonly s: Stan) {
    this.podglad.userData.bezCienia = true;
    scena.scene.add(this.grupa, this.podglad);
    this.tyczki = this.zrobTyczki();
    this.kraina = new WidokKrainy(s, this.rysuj.bind(this), BARWY, (b) => this.stoi.get(`b${b.id}`)?.y ?? s.teren.podNogami(b.x, b.z), (p) => this.naTratwie(p));
    this.pozary = new WidokOgnia(s, this.rysuj.bind(this));
    for (const f of [...FACHY, ...WALCZACY, 'strzala', 'belt', 'pocisk', 'smola', 'glaz', 'trebuszRamie', 'tyczka', 'tratwa', 'slad', 'woz', 'klab', 'plomien', 'kopec', ...NOSZONE, ...PROPORCZYKI, ...ZWIERZETA, 'ptak', 'ptakSiedzi']) {
      const g = this.zNazwa(f, NAJWIECEJ), m = new THREE.InstancedMesh(g, this.material(g), NAJWIECEJ);
      m.frustumCulled = false; m.count = 0; m.userData.bezCienia = true;
      this.grupa.add(m); this.tlum.set(f, { m, ile: 0, ruch: g.hasAttribute('aStaw') ? (g.getAttribute('aCap') as THREE.InstancedBufferAttribute) : null });
    }
    const g = new THREE.CircleGeometry(0.34, 6).rotateX(-Math.PI / 2);
    this.punkty = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ depthTest: false, transparent: true, opacity: 0.8 }), 900);
    this.punkty.count = 0; this.punkty.frustumCulled = false; this.punkty.userData.bezCienia = true; this.punkty.renderOrder = 4;
    this.punkty.setColorAt(0, new THREE.Color());
    this.grupa.add(this.punkty, this.swiatlo.siatka);
    const plaskie = (geo: THREE.BufferGeometry, op: number) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false }), NAJWIECEJ_KREGOW); m.count = 0; m.frustumCulled = false; m.userData.bezCienia = true; m.renderOrder = 4; m.setColorAt(0, new THREE.Color()); this.grupa.add(m); return m; };
    this.kregi = plaskie(new THREE.RingGeometry(0.8, 1, 18).rotateX(-Math.PI / 2), 0.95);
    const v = new THREE.BufferGeometry(); v.setAttribute('position', new THREE.Float32BufferAttribute([0.46, 0, 0, -0.32, 0, 0.3, -0.12, 0, 0, 0.46, 0, 0, -0.12, 0, 0, -0.32, 0, -0.3], 3));
    this.strzalki = plaskie(v, 0.92);
    this.sciete = new Uint8Array(s.teren.drzewa.length);
    for (const l of s.kraina.lokacje) {
      const r = przeswit(l.typ) + 1;
      scena.przerzedz(l.x, l.z, r, DRZEWA);
      if (opis(l).rodzaj === 'stado') scena.cienieW(l.x, l.z, r + 6);
    }
  }
  usun(): void {
    this.scena.scene.remove(this.grupa, this.podglad);
    this.grupa.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
    this.geo.forEach((g) => g.dispose()); this.swiatlo.zwolnij();
  }

  // ───────── Mgła wojny ─────────
  /** Czyimi oczami patrzy ekran; `null` pokazuje wszystko. */
  get oczy(): number | null { return this.kraina.oczy; }
  set oczy(g: number | null) { if (this.kraina.oczy === g) return; this.kraina.oczy = g; this.wersjaMgly = -1; this.wersja = -1; }
  /** Czy to miejsce teraz widać i czy gracz już tam był. */
  private readonly tyczki: { x: number; y: number; z: number; kat: number }[];
  widzi(p: Punkt): boolean { return this.kraina.widzi(p); }
  zna(p: Punkt): boolean { return this.kraina.zna(p); }
  /** Czy gracz wie, że stoi tu ta osada albo ten budynek. Swoje zna zawsze. */
  znana(gracz: number, co: { id: number }): boolean { return this.oczy === null || gracz === this.oczy || this.s.mgla.zna(this.oczy, co); }
  /** Kto według wiedzy gracza trzyma to miejsce: czego teraz nie widać, to zostaje takie, jak było ostatnio. */
  trzyma(l: Lokacja): number | null {
    const g = l.zaloga?.gracz ?? null, bylo = this.pamieta.get(l.id);
    if (this.oczy !== null && bylo !== undefined && bylo !== this.oczy && g !== this.oczy && !this.widzi(l)) return bylo;
    this.pamieta.set(l.id, g);
    return g;
  }
  private readonly pamieta = new Map<number, number | null>();
  /** Odcinek muru runął: przez chwilę widać kurz. */
  runal(o: Osada, p: Punkt): void { if (o.obwod) this.kraina.runal(o.obwod.odcinki.reduce((a, b) => (Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a))); }
  zaznaczone(ids: ReadonlySet<number>, wskazany: number): void { this.kraina.zaznaczone = ids; this.kraina.wskazany = wskazany; }
  /** Podaje ekranowi nową mgłę. Zwraca `true`, gdy gracz odkrył coś, co trzeba teraz postawić na mapie. */
  private nowaMgla(odRazu: boolean): boolean {
    const { mgla, kraina } = this.s, g = this.oczy;
    if (this.wersjaMgly === mgla.wersja) return false;
    this.wersjaMgly = mgla.wersja;
    if (g === null) this.scena.mglaWojny(null, null, 0, odRazu); else this.scena.mglaWojny(mgla.widac[g], mgla.odkryte[g], OCZEK, odRazu);
    // Suma tego, co gracz zna i na co właśnie patrzy: gdy się zmieni, coś mogło się pojawić albo odświeżyć
    let n = g === null ? 1 : mgla.poznane[g].size * 7;
    if (g !== null) { for (const [i, l] of kraina.lokacje.entries()) n += (this.zna(l) ? 1009 : 0) + (this.widzi(l) ? i + 1 : 0) * 31; for (const o of this.s.osady) if (o.gracz !== g && this.widzi(o)) n += o.id * 131; }
    const inne = n !== this.znanych; this.znanych = n;
    return inne;
  }

  // ───────── Modele ─────────
  /** Kształt z miejscem na barwę każdej sztuki. */
  private zNazwa(nazwa: string, ile = 1, barwa?: string): THREE.BufferGeometry {
    const klucz = `${nazwa}|${ile}|${barwa ?? ''}`;
    let g = this.geo.get(klucz);
    if (!g) this.geo.set(klucz, (g = this.ubierz(zbuduj(nazwa).geometria(), ile, barwa)));
    return g;
  }
  private ubierz(g: THREE.BufferGeometry, ile: number, barwa = '#ffffff'): THREE.BufferGeometry {
    const c = new THREE.Color(barwa), t = new Float32Array(ile * 3);
    for (let i = 0; i < ile; i++) t.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('aTint', new THREE.InstancedBufferAttribute(t, 3));
    g.setAttribute('aCap', new THREE.InstancedBufferAttribute(new Float32Array(ile * 4), 4));
    return g;
  }
  /** Ciała mają stawy, więc rusza nimi osobny materiał. */
  private material(g: THREE.BufferGeometry): THREE.Material { return g.hasAttribute('aStaw') ? this.scena.mat.zywe : this.scena.mat.stoi; }
  private ustaw(x: number, y: number, z: number, obrot: number, sx = 1, sy = 1, sz = 1, wznosi = 0): THREE.Matrix4 {
    this.q.setFromAxisAngle(GORA, -obrot);
    if (wznosi) this.q.multiply(new THREE.Quaternion().setFromAxisAngle(BOK, wznosi));
    return this.m4.compose(new THREE.Vector3(x, y, z), this.q, new THREE.Vector3(sx, sy, sz));
  }
  private jeden(g: THREE.BufferGeometry, cien = true): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(g, this.material(g), 1);
    if (cien) m.userData.cien = this.scena.mat.cien; else m.userData.bezCienia = true;
    return m;
  }
  /**
   * Najniższy i najwyższy grunt pod budynkiem, ale tylko ten, na którym on stoi. Ściana tarasu to nie jest nierówność:
   * fundament nie schodzi po niej na niższy poziom, tylko trzyma się tego, na którym jest większość budynku.
   */
  private grunt(x: number, z: number, r: number, najwyzej: number, q?: Obrys): [number, number] {
    const { wys } = this.s.teren.swiat, probki: number[] = [];
    if (q) { const c = Math.cos(q.kat), k = Math.sin(q.kat); for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const u = (q.a * i) / 3, w = (q.b * j) / 3; probki.push(wys(x + u * c - w * k, z + u * k + w * c)); } }
    else for (let b = -r; b <= r; b += r / 3) for (let a = -r; a <= r; a += r / 3) if (Math.hypot(a, b) <= r * 1.05) probki.push(wys(x + a, z + b));
    // Pod samą ścianą przymierza się na jej szczycie, bo na dole skała by go zakryła
    const srodek = wys(x, z), y0 = probki.filter((y) => y > srodek + najwyzej).length > probki.length * 0.3 ? Math.max(...probki) : srodek;
    probki.push(srodek);
    const blisko = probki.filter((y) => Math.abs(y - y0) <= najwyzej), gora = Math.max(...blisko);
    return [Math.max(gora - najwyzej, Math.min(...blisko)), gora];
  }
  /**
   * Model ustawiony na ziemi. Na nierównym mały budynek trochę wcina się w stok, a resztę wyrównuje niska podmurówka;
   * gdy spadek jest większy, stoi na palach, z których każdy sięga dokładnie do ziemi pod sobą.
   */
  private postaw(nazwa: string, x: number, z: number, r: number, obrot: number, gracz: number, sy = 1, barwa = BARWY[gracz], mur = 0.4, najwyzej = NAJWIEKSZY_SPADEK, pod?: Obrys): { rzeczy: THREE.InstancedMesh[]; y: number } {
    const [dol, gora] = this.grunt(x, z, r * 0.85, najwyzej, pod), rowno = gora - dol <= mur, y = rowno ? (gora + dol) / 2 : gora - 0.05 - (r < 4 ? Math.min(0.6, (gora - dol) * 0.3) : 0);
    const m = this.jeden(this.zNazwa(nazwa, 1, barwa));
    m.setMatrixAt(0, this.ustaw(x, y, z, obrot, 1, sy, 1));
    const rzeczy = [m], bok = pod ? pod.a * 2 : r * 1.75, dl = pod ? pod.b * 2 : r * 1.6;
    if (!rowno && y - dol > NA_PALE && r < 4) {
      const c = Math.cos(obrot), k = Math.sin(obrot), pale: Kawalek[] = [];
      for (const u of [-0.44, 0, 0.44]) for (const w of [-0.44, 0, 0.44]) { const X = x + u * bok * c - w * dl * k, Z = z + u * bok * k + w * dl * c, ziemia = Math.max(dol, Math.min(y - 0.2, this.s.teren.swiat.wys(X, Z))) - 0.35; pale.push({ x: X, y: ziemia, z: Z, kat: obrot, sy: y - ziemia }); }
      rzeczy.push(this.wiele('pal', pale, '#ffffff'), this.wiele('pomost', [{ x, y: y - 0.26, z, kat: obrot, sx: bok, sy: 0.3, sz: dl }], '#ffffff'));
    } else if (!rowno) {
      const n = Math.max(1, Math.ceil((y - dol + 0.25) / WARSTWA));
      rzeczy.push(this.wiele('podmurowka', Array.from({ length: n }, (_, i) => ({ x, y: y + 0.04 - (i + 1) * WARSTWA, z, kat: obrot + (i % 2) * Math.PI, sx: bok * (1 + i * 0.025), sy: WARSTWA, sz: dl * (1 + i * 0.025) })), '#ffffff'));
    }
    for (const q of rzeczy) q.computeBoundingSphere();
    return { rzeczy, y };
  }
  /** Wiele takich samych rzeczy naraz, na przykład kawałki muru. */
  private wiele(nazwa: string, gdzie: Kawalek[], barwa: string): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(this.ubierz(zbuduj(nazwa).geometria(), gdzie.length, barwa), this.scena.mat.stoi, gdzie.length);
    m.userData.cien = this.scena.mat.cien; m.userData.wlasne = true;
    gdzie.forEach((p, i) => m.setMatrixAt(i, this.ustaw(p.x, p.y, p.z, p.kat, p.sx, p.sy, p.sz, p.wznosi)));
    m.computeBoundingSphere();
    return m;
  }
  private most(s: Schody, gracz: number, r = 1): THREE.InstancedMesh {
    const srodek = this.s.teren.swiat.wys((s.dol.x + s.gora.x) / 2, (s.dol.z + s.gora.z) / 2), m = this.jeden(this.ubierz(modelMostu(s.dlugosc, s.yGora - s.yDol, Math.max(1.4, (s.yDol + s.yGora) / 2 - srodek + 0.4)).geometria(), 1, BARWY[gracz]));
    m.setMatrixAt(0, this.ustaw(s.dol.x, s.yDol, s.dol.z, s.kat, r < 1 ? r : 1, 1, 1));
    m.computeBoundingSphere();
    return m;
  }
  private schody(s: Schody, r = 1): THREE.InstancedMesh {
    const m = this.jeden(this.ubierz(modelSchodow(s.dlugosc, s.yGora - s.yDol).geometria(), 1));
    m.setMatrixAt(0, this.ustaw(s.dol.x, s.yDol - 0.05, s.dol.z, s.kat, 1, r, 1));
    m.computeBoundingSphere();
    return m;
  }

  /** Do którego łanu należy każde pole i którymi bokami styka się z następnymi. Liczy się od nowa tylko po zmianie. */
  /** Osady, w których trwają dożynki: ich pola są skoszone. */
  private kosza = '';
  private lanyBylo = { klucz: '', mapa: new Map<number, { nr: number; boki: number }>() };
  lany(): Map<number, { nr: number; boki: number }> {
    const { s } = this, klucz = `${s.wersja}|${this.znanych}|${this.oczy}|${s.budynki.length}`;
    if (this.lanyBylo.klucz === klucz) return this.lanyBylo.mapa;
    const pola = s.budynki.filter((b) => b.rodzaj === 'pole' && this.znana(s.osada(b.osada).gracz, b)).map((b) => ({ b, q: obrysBudynku(b), g: s.osada(b.osada).gracz })), mapa = new Map(pola.map(({ b }) => [b.id, { nr: b.id, boki: 0 }]));
    const obok = new Map<number, number[]>(pola.map(({ b }) => [b.id, []]));
    for (const p of pola) for (const q of pola) {
      if (p === q || p.g !== q.g || Math.abs(p.q.x - q.q.x) + Math.abs(p.q.z - q.q.z) > 12) continue;
      const k = styk(p.q, q.q);
      if (k >= 0) { mapa.get(p.b.id)!.boki |= 1 << k; obok.get(p.b.id)!.push(q.b.id); }
    }
    // Cały łan dostaje numer najstarszego pola, więc dołożone przejmuje jego uprawę
    const byly = new Set<number>();
    for (const { b } of [...pola].sort((x, y) => x.b.id - y.b.id)) {
      const stos = byly.has(b.id) ? [] : [b.id];
      while (stos.length) { const id = stos.pop()!; if (byly.has(id)) continue; byly.add(id); mapa.get(id)!.nr = b.id; stos.push(...obok.get(id)!); }
    }
    this.lanyBylo = { klucz, mapa };
    return mapa;
  }

  // ───────── Zmiany w osadach ─────────
  /** Doprowadza mapę do zgodności ze stanem; robi coś tylko wtedy, gdy zmieniło się coś widocznego. */
  odswiez(): void {
    const { s, scena } = this, jest = new Set<string>(), zmiany: { x: number; z: number; r: number }[] = [];
    const wymien: Wymien = (id, klucz, x, z, r, zrob, cien = r + 6) => {
      jest.add(id);
      const byl = this.stoi.get(id);
      // Czego teraz nie widać, to wygląda tak, jak gracz widział to ostatnio
      if (byl && (byl.klucz === klucz || !this.widzi({ x, z }))) return;
      if (byl) this.zdejmij(byl);
      const nowy = zrob();
      if (nowy.rzeczy.length) this.grupa.add(...nowy.rzeczy);
      this.stoi.set(id, nowy);
      if (!byl && r >= 0) scena.oczysc(x, z, r + 0.7);
      zmiany.push({ x, z, r: cien });
    };
    const osady = s.osady.filter((o) => this.znana(o.gracz, o));
    for (const o of osady) {
      const model = modelDworu(o.kierunek, o.poziom, o.odnoga, this.padlDrugi(o)), r = PROMIEN_DWORU[o.poziom];
      wymien(`o${o.id}`, `${model}${o.ulepsza ? '+' : ''}`, o.x, o.z, PROMIEN_DWORU[2], () => {
        const p = this.postaw(model, o.x, o.z, r, OBROT_DWORU, o.gracz);
        if (o.ulepsza) { const m = this.jeden(this.zNazwa('rusztowanieDuze')); m.setMatrixAt(0, this.ustaw(o.x, p.y, o.z, OBROT_DWORU)); p.rzeczy.push(m); m.computeBoundingSphere(); }
        return { klucz: `${model}${o.ulepsza ? '+' : ''}`, ...p, dym: this.kominy(model, o.x, p.y, o.z, OBROT_DWORU) };
      });
    }
    const lany = this.lany();
    for (const b of s.budynki) {
      if (!this.znana(s.osada(b.osada).gracz, b)) continue;
      const o = s.osada(b.osada), op = BUDYNKI[b.rodzaj], lan = lany.get(b.id), caly = b.schody ? 'schody' : lan ? modelPola(lan.nr, lan.boki, b.id, b.ulepszenie) : modelBudynku(b.rodzaj, o.poziom, b.id, s.kraina.ma(o.gracz, 'wapno'), b.ulepszenie);
      // Im więcej spłonęło, tym czarniejszy; w miarę odbudowy wraca do dawnego wyglądu
      const spalony = !b.spalone && !b.ogien ? 0 : b.budowa ? Math.min(3, Math.ceil(b.budowa / op.praca)) : Math.min(3, Math.round(b.spalone * 3)), model = spalony ? `${caly}~${spalony}` : caly;
      const etap = b.budowa && !b.spalone ? 1 + Math.floor((1 - b.budowa / op.praca) * 3) : 4, skoszone = b.rodzaj === 'pole' && b.ulepszenie !== 'pastwisko' && !b.budowa && !b.ogien && s.trofea.dozynki(o), klucz = `${model}|${etap}|${b.ogien ? 'o' : b.budowa ? 'b' : b.przerabia ? 'u' : ''}${skoszone ? 's' : ''}`;
      wymien(`b${b.id}`, klucz, b.x, b.z, op.r, () => {
        if (b.schody) {
          for (const q of [b.schody.dol, b.schody.gora]) { scena.oczysc(q.x, q.z, 2.4); if (b.schody.most) scena.przerzedz(q.x, q.z, 6); }
          return { klucz, rzeczy: [b.schody.most ? this.most(b.schody, o.gracz, etap / 4) : this.schody(b.schody, etap / 4)], y: b.schody.yDol, dym: [] };
        }
        // Pomost wychodzi poza obrys budynku, więc trzciny znikają też nad wodą
        if (b.rodzaj === 'przystan') { const c = Math.cos(b.obrot), k = Math.sin(b.obrot); for (const d of [2.5, 5]) scena.oczysc(b.x + c * d, b.z + k * d, 2); scena.przerzedz(b.x, b.z, 6); }
        const p = this.postaw(model, b.x, b.z, op.r, b.obrot, o.gracz, skoszone ? 0.3 : etap < 4 ? 0.12 + etap * 0.2 : spalony === 3 && !lan ? 0.6 : 1, undefined, b.rodzaj === 'przystan' ? 9 : undefined, undefined, lan ? obrysBudynku(b) : undefined), wynik: Postawiony = { klucz, ...p, dym: b.budowa || b.ogien ? [] : this.kominy(model, b.x, p.y, b.z, b.obrot) };
        if (b.budowa && b.rodzaj !== 'pole') { const m = this.jeden(this.zNazwa('rusztowanie')), k = op.r / 2.4; m.setMatrixAt(0, this.ustaw(b.x, p.y, b.z, b.obrot, k, 1, k)); m.computeBoundingSphere(); wynik.rzeczy.push(m); }
        // Ulepszany budynek dalej pracuje, a dookoła stoi rusztowanie; na polu leżą tylko deski i narzędzia
        if (b.przerabia && !b.budowa && !b.ogien) { const pole = b.rodzaj === 'pole', m = this.jeden(this.zNazwa(pole ? 'materialy' : 'rusztowanie')), k = pole ? 1 : (op.r / 2.4) * 1.12; m.setMatrixAt(0, this.ustaw(b.x, p.y, b.z, b.obrot, k, b.rodzaj === 'mlyn' || b.rodzaj === 'wieza' ? 2.1 : k, k)); m.computeBoundingSphere(); wynik.rzeczy.push(m); }
        if (b.rodzaj === 'mlyn' && !b.budowa && spalony < 2) { wynik.smigla = this.jeden(this.zNazwa(b.ulepszenie === 'smigi' ? 'smiglaDluga' : 'smigla', 1, BARWY[o.gracz]), false); wynik.smigla.frustumCulled = false; wynik.rzeczy.push(wynik.smigla); }
        return wynik;
      });
    }
    for (const l of s.kraina.lokacje) {
      if (!this.zna(l)) continue;
      const op = opis(l);
      if (op.rodzaj === 'lud') { this.osadaLudu(s.ludy.lud(l.id)!, wymien); continue; }
      const znalezisko = op.rodzaj === 'znalezisko', wBudowie = !!l.budowa, model = modelLokacji(l.typ, znalezisko ? !l.pusta : op.rodzaj === 'stado' ? l.budowa !== null : op.rodzaj === 'legowisko' ? !l.pusta : l.budowa === 0);
      if (!model) continue;
      const obrot = this.obrotLokacji(l), r = op.rodzaj === 'stado' ? 1 : op.r, etap = wBudowie ? 1 + Math.floor((1 - l.budowa! / op.praca) * 3) : 4, klucz = `${model}|${op.rodzaj === 'stado' ? etap : wBudowie}|${l.zaloga?.gracz ?? ''}`;
      wymien(`l${l.id}`, klucz, l.x, l.z, op.r, () => {
        const p = this.postaw(model, l.x, l.z, r, obrot, l.zaloga?.gracz ?? 0, op.rodzaj === 'stado' ? 0.25 + etap * 0.1875 : 1, undefined, WTOPIONE.has(l.typ) ? 9 : op.rodzaj === 'legowisko' || op.rodzaj === 'wielkie' ? 1.8 : 0.9), wynik: Postawiony = { klucz, ...p, dym: l.budowa === 0 && l.zaloga ? this.kominy(model, l.x, p.y, l.z, obrot, DYM_LOKACJI[l.typ]) : [] };
        if (wBudowie && op.rodzaj !== 'stado') { const m = this.jeden(this.zNazwa('rusztowanieDuze')), k = op.r / 4.4; m.setMatrixAt(0, this.ustaw(l.x, p.y, l.z, obrot, k, 1, k)); m.computeBoundingSphere(); wynik.rzeczy.push(m); }
        if (l.zaloga) wynik.rzeczy.push(...this.postaw('maszt', l.x + Math.cos(obrot - 0.75) * op.r, l.z + Math.sin(obrot - 0.75) * op.r, 0.3, obrot, l.zaloga.gracz).rzeczy);
        return wynik;
      });
    }
    // Każdy skarb leży pod głównym budynkiem każdej osady właściciela, zawsze w tym samym miejscu
    for (const o of osady) SKARBOW.forEach((k, i) => {
      if (!s.kraina.ma(o.gracz, k)) return;
      const a = OBROT_DWORU + SKARBY_OD + i * 0.3, x = o.x + Math.cos(a) * 6.7, z = o.z + Math.sin(a) * 6.7, zywy = k === 'woly' ? 'tur' : k === 'konie' ? 'kon' : null;
      wymien(`s${o.id}${k}`, k, x, z, 0.4, () => ({ klucz: k, dym: [], ...this.postaw(zywy ?? `skarb_${k}`, x, z, 0.7, zywy ? a + 1.2 : a, o.gracz, 1, zywy === 'tur' ? '#8a765c' : zywy ? '#6b4a30' : undefined) }));
    });
    // Trofea bossów stoją z boku i z tyłu, gdzie nie przeszkadzają skarbom ani stojakowi
    for (const o of osady) for (const [i, boss] of s.gracze[o.gracz].trofea.entries()) {
      const a = OBROT_DWORU + [2.4, -2.5, 2.9][i], x = o.x + Math.cos(a) * 6.8, z = o.z + Math.sin(a) * 6.8;
      wymien(`t${o.id}${boss}`, boss, x, z, 0.4, () => ({ klucz: boss, dym: [], ...this.postaw(TROFEUM[boss], x, z, 0.7, a, o.gracz) }));
    }
    for (const o of osady) this.stojak(o, wymien);
    // Materiały leżą z jednej strony głównego budynku, a zboże z drugiej
    for (const o of osady) for (const [i, [nazwa, kat]] of ([['stosDrewna', 1.9], ['stosZboza', -2]] as const).entries()) {
      const n = this.naStosie.get(o.id)?.[i] ?? 0, a = OBROT_DWORU + kat, x = o.x + Math.cos(a) * 6.75, z = o.z + Math.sin(a) * 6.75;
      if (n) wymien(`q${o.id}${nazwa}`, String(n), x, z, 1.6, () => ({ klucz: String(n), dym: [], ...this.postaw(`${nazwa}${n}`, x, z, 1.4, a + (i ? -Math.PI / 2 : Math.PI / 2), o.gracz) }));
    }
    this.bruk(wymien);
    s.zgliszcza.forEach((q, i) => {
      if (!this.zna(q) || s.osady.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 34)) return;
      wymien(`z${i}`, 'z', q.x, q.z, 3.4, () => { const p = this.postaw('zgliszcza', q.x, q.z, 3, i * 1.7, 0, 1, undefined, 9); return { klucz: 'z', ...p, dym: this.kominy('', q.x, p.y, q.z, 0, [[0.8, 0.6, 0.5], [-1.1, 0.6, -0.7]]) }; });
    });
    for (const o of osady) {
      if (!o.obwod) continue;
      const klucz = kluczMuru(s, o), linia = klucz.slice(0, klucz.indexOf('|'));
      wymien(`m${o.id}`, klucz, o.x, o.z, -1, () => {
        const czesci = ulozMur(s, o);
        if (this.linie.get(o.id) !== linia) { this.linie.set(o.id, linia); for (const l of czesci.values()) for (const p of l) { scena.przerzedz(p.x, p.z, 2.6); scena.oczysc(p.x, p.z, 0.8); } }
        return { klucz, y: 0, dym: [], rzeczy: [...czesci].map(([nazwa, gdzie]: [string, KawalekMuru[]]) => this.wiele(nazwa, gdzie, BARWY[o.gracz])) };
      }, o.obwod.najdalej + 5);
      if (s.trofea.naMurze(o)) wymien(`g${o.id}`, klucz, o.x, o.z, -1, () => ({ klucz, y: 0, dym: [], rzeczy: this.ganek(o) }), o.obwod.najdalej + 5);
    }
    for (const [id, p] of this.stoi) if (!jest.has(id)) { this.zdejmij(p); this.stoi.delete(id); zmiany.push({ x: p.rzeczy[0].position.x, z: p.rzeczy[0].position.z, r: 0 }); }
    if (!zmiany.length) return;
    this.sciezki();
    this.swiatla();
    // Pierwsze ustawienie i duże zmiany liczą cień raz dla całej mapy, drobne tylko wokół siebie
    if (zmiany.length > 6 || zmiany.some((q) => !q.r)) scena.ustawPore(scena.pora);
    else for (const q of zmiany) scena.cienieW(q.x, q.z, q.r + 6);
  }
  /** Jak wysokie są stosy w każdej osadzie, którą gracz widzi. Cudze zmieniają się tylko na jego oczach. */
  private readonly naStosie = new Map<number, [number, number]>();
  private stosy = ''; private odStosow = 0;
  private policzStosy(): string {
    for (const o of this.s.osady) {
      if (this.oczy !== null && o.gracz !== this.oczy && !this.widzi(o)) continue;
      const g = this.s.gracze[o.gracz], bylo = this.naStosie.get(o.id) ?? [0, 0], ile = (v: number, k: number): number => { const n = PROGI_STOSU.filter((p) => v >= p).length; return n < k && v >= PROGI_STOSU[k - 1] * 0.85 ? k : n; };
      this.naStosie.set(o.id, [ile(g.material, bylo[0]), ile(g.zywnosc, bylo[1])]);
    }
    return [...this.naStosie.values()].join(';');
  }
  /** Stojak z trzema miejscami na trofea stoi przed każdym głównym budynkiem od początku: puste miejsca widać z daleka. */
  private stojak(o: Osada, wymien: Wymien): void {
    const { skarb, bestia, czyn } = o.trofea, a = OBROT_DWORU + STOJAK.kat, kat = OBROT_DWORU + STOJAK.obrot, x = o.x + Math.cos(a) * STOJAK.r, z = o.z + Math.sin(a) * STOJAK.r, klucz = `${skarb ?? ''}|${bestia ?? ''}|${czyn ? o.kierunek : ''}`;
    wymien(`w${o.id}`, klucz, x, z, 2.2, () => {
      const p = this.postaw('stojak', x, z, 2, kat, o.gracz, 1, undefined, 0.5, 1.2), c = Math.cos(kat), k = Math.sin(kat);
      const wieszaj = (nazwa: string, [u, h, w]: readonly [number, number, number], skala: number) => { const m = this.jeden(this.zNazwa(nazwa, 1, BARWY[o.gracz])); m.setMatrixAt(0, this.ustaw(x + u * c - w * k, p.y + h, z + u * k + w * c, kat, skala, skala, skala)); m.computeBoundingSphere(); p.rzeczy.push(m); };
      if (skarb) wieszaj(pamiatka('skarb', skarb), [NA_POLCE[0] + 0.22, NA_POLCE[1], -PRZESLO], 1.25);
      if (bestia) wieszaj(pamiatka('bestia', bestia), [0.1, 1.12, 0], 1.3);
      if (czyn && o.kierunek) wieszaj(`czyn_${o.kierunek}`, [0.3, 0.95, PRZESLO], 1.2);
      return { klucz, ...p, dym: [] };
    });
  }
  /** Bruk gościńców. Cudzy widać tylko tam, gdzie gracz już był. */
  private bruk(wymien: Wymien): void {
    const { s, scena } = this, { teren } = s;
    for (const { id: g } of s.gracze) {
      const drogi = s.trofea.brukowane(g), zajete = new Set<number>(), gdzie: Kawalek[][] = [[], [], []];
      if (!drogi.length || (this.oczy !== null && g !== this.oczy && !s.osadyGracza(g).some((o) => this.znana(g, o)))) continue;
      for (const droga of drogi) {
        const ile = dlugosc(droga);
        for (let d = 8.5; d < ile - 3; d += 1.5) {
          const p = naDrodze(droga, d), pole = Math.round(p.z / 1.4) * 1000 + Math.round(p.x / 1.4), [x0, z0, x1, z1] = [p.x - Math.cos(p.kat) * 0.7, p.z - Math.sin(p.kat) * 0.7, p.x + Math.cos(p.kat) * 0.7, p.z + Math.sin(p.kat) * 0.7], a = teren.swiat.wys(x0, z0), b = teren.swiat.wys(x1, z1);
          if (zajete.has(pole) || teren.woda(p.x, p.z) > 0.02 || Math.abs(a - b) > 1.1 || (g !== this.oczy && !this.zna(p)) || Math.abs(teren.podNogami(p.x, p.z) - teren.swiat.wys(p.x, p.z)) > 0.05) continue;
          zajete.add(pole); gdzie[zajete.size % 3].push({ x: p.x, y: (a + b) / 2, z: p.z, kat: p.kat, wznosi: Math.atan2(b - a, 1.4) });
        }
      }
      const srodek = drogi[0][Math.floor(drogi[0].length / 2)], klucz = `${zajete.size}|${drogi.map((q) => `${q.length}:${Math.round(q[q.length - 1].x)}`).join()}`;
      wymien(`r${g}`, klucz, srodek.x, srodek.z, -1, () => {
        for (const l of gdzie) for (const p of l) scena.oczysc(p.x, p.z, 1.1);
        return { klucz, y: 0, dym: [], rzeczy: gdzie.flatMap((l, i) => (l.length ? [this.wiele(`bruk${i}`, l, '#ffffff')] : [])) };
      }, 0);
    }
  }
  /** Ganek za całym murem, z którego strzelają łucznicy, i co kilkanaście metrów drabina. */
  private ganek(o: Osada): THREE.InstancedMesh[] {
    const deski: Kawalek[] = [], drabiny: Kawalek[] = [];
    for (const [nazwa, l] of ulozMur(this.s, o)) if (nazwa.startsWith(`mur${o.mur}_`)) for (const p of l) if (!p.sy) deski.push({ ...p, wznosi: 0 });
    deski.forEach((p, i) => { if (i % 9 === 4) drabiny.push({ ...p, sz: 1 }); });
    return [...(deski.length ? [this.wiele(`ganek${o.mur}`, deski, '#ffffff')] : []), ...(drabiny.length ? [this.wiele(`drabina${o.mur}`, drabiny, '#ffffff')] : [])];
  }
  /** Osada ludu: każdy dom stoi na swoim kawałku ziemi, a z dobrobytem przybywa kolejnych. */
  private osadaLudu(l: Lud, wymien: Wymien): void {
    const { s } = this, m = l.miejsce, gracz = m.zaloga?.gracz ?? l.sojusznik, barwa = m.zaloga ? BARWY[m.zaloga.gracz] : BARWA_LUDU[l.typ], obrot = this.obrotLokacji(m), stoi = this.uklad(l);
    if (m.pusta) {
      if (s.osady.some((o) => Math.hypot(o.x - m.x, o.z - m.z) < 20)) return;
      for (const [i, q] of stoi.slice(0, 4).entries()) wymien(`l${m.id}r${i}`, 'z', q.x, q.z, 2.6, () => { const p = this.postaw('zgliszcza', q.x, q.z, 2.6, i * 1.7, 0, 1, undefined, 9); return { klucz: 'z', ...p, dym: i ? [] : this.kominy('', q.x, p.y, q.z, 0, [[0.8, 0.6, 0.5]]) }; });
      return;
    }
    for (const [i, q] of stoi.entries()) {
      if (q.od > rozmiar(l)) continue;
      const klucz = `${q.co}|${barwa}`;
      wymien(`l${m.id}${i ? `d${i}` : ''}`, klucz, q.x, q.z, q.r, () => { const p = this.postaw(q.co, q.x, q.z, q.r, q.kat, 0, 1, barwa, 1.1); return { klucz, ...p, dym: this.kominy('', q.x, p.y, q.z, q.kat, DYM_LUDOW[q.co] ?? []) }; });
    }
    // Chorągiew sojusznika albo tego, komu płacą hołd
    if (gracz !== null) wymien(`l${m.id}f`, `${gracz}`, m.x + Math.cos(obrot + 0.5) * 5, m.z + Math.sin(obrot + 0.5) * 5, 0.4, () => ({ klucz: `${gracz}`, dym: [], ...this.postaw('maszt', m.x + Math.cos(obrot + 0.5) * 5, m.z + Math.sin(obrot + 0.5) * 5, 0.3, obrot, gracz) }));
    if (!opisLudu(l).mur || m.zaloga) return;
    const caly = l.mur > opisLudu(l).mur * 0.35, n = 17, yS = s.teren.swiat.wys(m.x, m.z), kawalki: { x: number; y: number; z: number; kat: number }[] = [];
    for (let i = 0; i < n; i++) {
      const a = obrot + ((i + 0.5) / n) * 6.2832, x = m.x + Math.cos(a) * 9.6, z = m.z + Math.sin(a) * 9.6, y = s.teren.swiat.wys(x, z);
      if (i > 0 && i < n - 1 && Math.abs(y - yS) < 3.5 && s.teren.woda(x, z) <= 0) kawalki.push({ x, y, z, kat: a });
    }
    if (kawalki.length) wymien(`l${m.id}m`, `${caly}`, m.x, m.z, -1, () => { for (const k of kawalki) { this.scena.przerzedz(k.x, k.z, 2.2); this.scena.oczysc(k.x, k.z, 0.8); } return { klucz: `${caly}`, y: 0, dym: [], rzeczy: [this.wiele(caly ? 'murek1' : 'murek0', kawalki, barwa)] }; }, 15);
  }
  private readonly uklady = new Map<number, { co: string; r: number; od: number; x: number; z: number; kat: number }[]>();
  /** Rozstawia domy dookoła placu tam, gdzie ziemia jest dość równa; od przodu zostaje wejście. */
  private uklad(l: Lud): { co: string; r: number; od: number; x: number; z: number; kat: number }[] {
    const m = l.miejsce, { teren } = this.s, gotowy = this.uklady.get(m.id), obrot = this.obrotLokacji(m);
    if (gotowy) return gotowy;
    const [dom, ...reszta] = OSADA_LUDU[l.typ], out = [{ ...dom, x: m.x, z: m.z, kat: obrot }], y0 = teren.swiat.wys(m.x, m.z);
    for (const [i, q] of reszta.entries()) {
      let best: Punkt | null = null, naj = 9;
      for (let k = 0; k < 90; k++) {
        const a = obrot + k * 2.39996 + i, d = 5.7 + hash(k, i, m.id) * 2.6, x = m.x + Math.cos(a) * d, z = m.z + Math.sin(a) * d, [dol, gora] = teren.zakres(x, z, q.r * 0.8), wprost = Math.abs(Math.atan2(Math.sin(a - obrot), Math.cos(a - obrot)));
        if (wprost < 0.42 || teren.woda(x, z) > 0 || gora - dol > 2.3 || Math.abs((dol + gora) / 2 - y0) > 3.4 || out.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + q.r - 0.1)) continue;
        const w = (gora - dol) * 2 + hash(k, i, 77);
        if (w < naj) { naj = w; best = { x, z }; }
      }
      if (best) out.push({ ...q, ...best, kat: OBROT_DWORU + (hash(i, 5, m.id) - 0.5) * 1.5 });
    }
    this.uklady.set(m.id, out);
    return out;
  }
  private zdejmij(p: Postawiony): void {
    this.grupa.remove(...p.rzeczy);
    for (const m of p.rzeczy) if (m.userData.wlasne) { (m as THREE.InstancedMesh).geometry.dispose(); (m as THREE.InstancedMesh).dispose(); }
  }
  /** Każda lokacja jest trochę inaczej obrócona, ale przodem do gracza. */
  private obrotLokacji(l: Lokacja): number { return OBROT_DWORU + (hash(l.id, 3, 8) - 0.5) * 1.3; }
  private kominy(model: string, x: number, y: number, z: number, obrot: number, skad = DYM[model] ?? []): THREE.Vector3[] {
    const c = Math.cos(obrot), k = Math.sin(obrot);
    return skad.map(([a, b, d]) => new THREE.Vector3(x + a * c - d * k, y + b, z + a * k + d * c));
  }
  /** Wydeptana ziemia przy budynkach i na drogach, którymi ludzie chodzą do pracy. */
  private sciezki(): void {
    const { s, scena } = this;
    for (const o of s.osady) {
      if (!this.znana(o.gracz, o)) continue;
      scena.udepcz(o.x, o.z, o.x, o.z, PROMIEN_DWORU[o.poziom] + 3, 0.62);
      for (const b of s.budynkiOsady(o.id)) {
        if (b.schody || !this.znana(o.gracz, b)) continue;
        scena.udepcz(b.x, b.z, b.x, b.z, BUDYNKI[b.rodzaj].r + 1, b.rodzaj === 'pole' ? 0.35 : 0.5);
        const d = this.droga(o, b);
        for (let i = 2; i < d.length; i += 2) scena.udepcz(d[i - 2].x, d[i - 2].z, d[i].x, d[i].z, 1.3, 0.5);
      }
    }
    scena.przemaluj();
  }
  private swiatla(): void {
    const l: { x: number; z: number; y: number; r: number; kol: [number, number, number] }[] = [];
    for (const o of this.s.osady) if (this.znana(o.gracz, o)) l.push({ x: o.x, z: o.z, y: this.s.teren.swiat.wys(o.x, o.z) + 2, r: 10 + o.poziom * 2, kol: o.odnoga === 'latarnicy' ? [TURKUS[0] * 0.8, TURKUS[1] * 0.8, TURKUS[2] * 0.8] : o.kierunek === 'rzemioslo' ? [1, 0.36, 0.07] : [0.8, 0.38, 0.1] });
    // Pożary obok siebie świecą razem, więc każdy z osobna słabiej
    const razem = (b: Budynek): number => 1.1 / (0.6 + this.s.budynki.reduce((n, q) => n + (q.ogien && Math.hypot(q.x - b.x, q.z - b.z) < 15 ? 0.55 : 0), 0));
    for (const b of this.s.budynki) if (!b.budowa && this.znana(this.s.osada(b.osada).gracz, b) && (b.ogien || ['chata', 'warsztat', 'koszary', 'targ', 'wieza', 'karczma', 'browar', 'cegielnia', 'platnerz', 'kuchnia', 'jarmark', 'gosciniec', 'smolarnia', 'szyb', 'kantor', 'wrota', 'klatki', 'zagroda'].includes(b.rodzaj) || b.ulepszenie === 'piekarnia')) l.push({ x: b.x, z: b.z, y: this.s.teren.swiat.wys(b.x, b.z) + (b.ogien ? 2.2 : b.ulepszenie === 'latarnia' ? 5 : 1), r: b.ogien ? (b.rodzaj === 'pole' ? 10 : 13) : b.ulepszenie === 'latarnia' ? 15 : b.rodzaj === 'karczma' || b.rodzaj === 'cegielnia' || b.rodzaj === 'platnerz' || b.rodzaj === 'kuchnia' || b.rodzaj === 'smolarnia' || b.ulepszenie === 'kuznia' ? 7 : b.rodzaj === 'wrota' ? 10 : 5.5, kol: b.rodzaj === 'wrota' && !b.ogien ? [TURKUS[0] * 0.6, TURKUS[1] * 0.6, TURKUS[2] * 0.6] : b.ogien ? (([1.05, 0.4, 0.07] as const).map((v) => v * razem(b)) as [number, number, number]) : b.ulepszenie === 'latarnia' ? [1, 0.52, 0.13] : b.ulepszenie === 'kuznia' ? [0.85, 0.3, 0.06] : [0.42, 0.2, 0.05] });
    for (const q of this.s.kraina.lokacje) {
      if (!this.zna(q)) continue;
      const swieci = q.budowa === 0 && q.zaloga ? { smolarnia: 7, popielarnia: 7, wapiennik: 8, kopalnia: 6, straznica: 12, zielarka: 6 }[q.typ as string] ?? 9 : q.typ === 'tulacze' && !q.pusta ? 7 : 0;
      if (swieci) l.push({ x: q.x, z: q.z, y: this.s.teren.swiat.wys(q.x, q.z) + (q.typ === 'straznica' ? 5 : 1.4), r: swieci, kol: [0.85, 0.36, 0.08] });
    }
    for (const { typ, miejsce: q } of this.s.ludy.lista) if (!q.pusta && this.zna(q)) l.push({ x: q.x, z: q.z, y: this.s.teren.swiat.wys(q.x, q.z) + 2.4, r: 12, kol: typ === 'mglarze' ? [0.2, 0.62, 0.52] : [0.9, 0.42, 0.1] });
    this.scena.ustawSwiatla(l);
  }

  // ───────── Ludzie ─────────
  /** Mur runął albo ktoś go właśnie podniósł; to dzieje się bez rozkazu, więc trzeba pilnować samemu. */
  private murSieZmienil(): boolean {
    let n = '';
    for (const o of this.s.osady) { if (o.obwod) n += kluczMuru(this.s, o); if (o.odnoga === 'twierdza') n += this.padlDrugi(o) ? 'p' : 's'; }
    for (const l of this.s.ludy.lista) n += l.mur < opisLudu(l).mur * 0.35 ? 'p' : 's';
    const inny = n !== this.stanMurow; this.stanMurow = n;
    return inny;
  }
  private stanMurow = '';
  /** Pod którą linią muru wycięto już drzewa. */
  private readonly linie = new Map<number, string>();
  private padlDrugi(o: Osada): boolean { return o.drugiMur < this.s.zycieDrugiegoMuru(o) * 0.35; }
  /** Droga z osady do budynku, przez bramę. Liczy się od nowa dopiero wtedy, gdy zmieni się teren albo linia muru. */
  private droga(o: Osada, b: Punkt): Punkt[] {
    const d = this.s.dojscia(o), mur = this.s.murOsady(o), klucz = `${o.id}|${b.x}|${b.z}`, bylo = this.drogi.get(klucz);
    if (bylo && bylo.d === d && bylo.mur === mur) return bylo.droga;
    const droga = this.s.drogaOd(o, b.x, b.z);
    if (this.drogi.size > 1500) this.drogi.clear();
    this.drogi.set(klucz, { d, mur, droga });
    return droga;
  }
  private readonly drogi = new Map<string, { d: object; mur: Obwod | null; droga: Punkt[] }>();
  /** Liczba i zajęcia figurek zgodne z tym, ilu ludzi naprawdę gdzie pracuje. */
  private przydziel(): void {
    for (const id of this.ludzie.keys()) if (!this.s.osady.some((o) => o.id === id)) this.ludzie.delete(id);
    for (const o of this.s.osady) {
      const mam = this.ludzie.get(o.id) ?? [], trzeba: { fach: Ludek['fach']; praca: number }[] = [];
      for (const b of this.s.budynkiOsady(o.id)) for (let i = 0; i < b.pracuje; i++) trzeba.push({ fach: FACH[b.rodzaj] ?? 'wolny', praca: b.id });
      // Najpierw do pożaru, potem na budowę
      const plac = this.s.budynkiOsady(o.id).filter((b) => b.budowa || (b.przerabia && !b.ogien)), gasza = this.s.budynkiOsady(o.id).flatMap((b) => Array<number>(b.ogien ? b.gasi : 0).fill(b.id));
      for (let i = 0; i < Math.max(o.wolni, gasza.length); i++) trzeba.push({ fach: 'wolny', praca: gasza[i] ?? (plac.length ? plac[i % plac.length].id : 0) });
      const zostaje: Ludek[] = [], brak: typeof trzeba = [], wolne = [...mam];
      for (const t of trzeba) { const i = wolne.findIndex((l) => l.praca === t.praca && l.fach === t.fach); if (i >= 0) zostaje.push(...wolne.splice(i, 1)); else brak.push(t); }
      for (const t of brak) {
        const l = wolne.pop();
        if (l) { Object.assign(l, t); l.wPracy = false; if (!l.droga.length) l.czeka = Math.min(l.czeka, 1); zostaje.push(l); }
        else { const nr = ++this.nr, a = hash(nr, 1, 3) * 6.283; zostaje.push({ osada: o.id, ...t, x: o.x + Math.cos(a) * (6.5 + hash(nr, 3, 3) * 5), z: o.z + Math.sin(a) * (6.5 + hash(nr, 3, 3) * 5), kat: a, droga: [], przeszedl: 0, razem: 0, czeka: hash(nr, 2, 3) * 4, wPracy: false, nr, faza: nr, chod: 0, zwrot: a }); }
      }
      this.ludzie.set(o.id, zostaje);
    }
  }
  private idz(l: Ludek, droga: Punkt[]): void { l.droga = [{ x: l.x, z: l.z }, ...droga]; l.przeszedl = 0; l.razem = dlugosc(l.droga); }
  /** Następne zajęcie: z domu do pracy, w pracy po polu albo do drzewa, co jakiś czas z powrotem. */
  private dalej(l: Ludek): void {
    const { s } = this, o = s.osada(l.osada), los = hash(l.nr, Math.floor(s.czas * 4) + 7, 11), kat = hash(l.nr, Math.floor(s.czas * 4), 12) * 6.283;
    const b = l.praca ? s.budynek(l.praca) : undefined, obok = (p: Punkt, r: number): Punkt => ({ x: p.x + Math.cos(kat) * r, z: p.z + Math.sin(kat) * r });
    if (!l.wPracy) {
      if (b?.ogien) { l.wPracy = true; l.czeka = 0; const d = this.prosto(l, b) ? [{ x: l.x, z: l.z }, b] : this.droga(o, b), ile = dlugosc(d) - BUDYNKI[b.rodzaj].r - 0.9 + los * 0.7; if (ile > 0.5) this.idz(l, [naDrodze(d, ile * 0.5), naDrodze(d, ile)]); return; }
      const gdzie = b ?? s.budynkiOsady(o.id)[Math.floor(los * s.budynkiOsady(o.id).length)];
      l.wPracy = true; l.czeka = 1 + los * 3;
      if (!gdzie) { const p = obok(o, PROMIEN_DWORU[2] + 1 + los * 4); if (this.wolno(p)) this.idz(l, [p]); return; }
      const d = this.droga(o, gdzie);
      if (d.length) this.idz(l, d);
      return;
    }
    if (b?.ogien) {
      // Chlusnął z wiadra, więc biegnie po wodę: do studni, a gdy jej nie ma, pod główny budynek
      const w = s.ogien.studnia(o.gracz, b) ?? o, d = this.prosto(l, w) ? [{ x: l.x, z: l.z }, w] : [...this.droga(o, l)].reverse(), ile = Math.min(dlugosc(d) - 1.4, 16);
      l.wPracy = false; l.czeka = 0.3 + los * 0.5; if (ile > 1) this.idz(l, [naDrodze(d, ile * 0.5), naDrodze(d, ile)]);
      return;
    }
    if (b && !b.budowa && (los < 0.72 || (b.przerabia && l.fach === 'wolny'))) {
      l.czeka = 2 + los * 5;
      if (b.rodzaj === 'pole') { this.idz(l, [obok(b, 0.6 + los * 2.6)]); return; }
      if (b.rodzaj === 'drwal') {
        const { teren } = s, r = BUDYNKI.drwal.zasieg!, nowe = s.posadzone.filter((p) => Math.hypot(p.x - b.x, p.z - b.z) < r), w = b.ulepszenie === 'lesniczowka' && nowe.length ? nowe : [...teren.drzewaW(b.x, b.z, r).filter((i) => !s.wyciete[i]).map((i) => teren.drzewa[i]), ...nowe], t = w.length ? w[Math.floor(hash(l.nr, Math.floor(s.czas), 13) * w.length)] : null;
        if (t && this.prosto(l, t)) { const k = Math.atan2(l.z - t.z, l.x - t.x); this.idz(l, [{ x: t.x + Math.cos(k) * 0.9, z: t.z + Math.sin(k) * 0.9 }]); return; }
      }
      const p = obok(b, BUDYNKI[b.rodzaj].r * 0.85 + 0.5);
      if (this.wolno(p) && this.prosto(l, p)) { this.idz(l, [p]); return; }
    }
    if (b?.budowa) { l.czeka = 1 + los * 3; const p = obok(b, BUDYNKI[b.rodzaj].r * 0.9); if (this.wolno(p)) this.idz(l, [p]); return; }
    // Z powrotem pod główny budynek tą samą drogą
    l.wPracy = false; l.czeka = 1 + los * 4;
    const d = [...this.droga(o, l)].reverse();
    if (d.length) this.idz(l, [...d, obok(o, PROMIEN_DWORU[o.poziom] + 1.5)]);
  }
  private wolno(p: Punkt): boolean { return !!this.s.teren.chodliwe[pole(p.x, p.z)]; }
  /** Czy da się tam dojść po linii prostej. */
  private prosto(a: Punkt, b: Punkt): boolean {
    const n = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z));
    for (let i = 1; i < n; i++) if (!this.wolno({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n })) return false;
    return true;
  }
  /** Na czym stoi wóz: przez bród zalany wiosną przeprawia go tratwa. */
  naTratwie(p: Punkt & { kat: number }): number {
    const { teren, pory } = this.s;
    if (!pory.powodz || teren.woda(p.x, p.z) < 0.05 || !pory.wZalewanym(p)) return teren.podNogami(p.x, p.z);
    const y = teren.lustro(p.x, p.z) + 0.24; this.rysuj('tratwa', p.x, y, p.z, p.kat, 1); return y + 0.2;
  }
  /** Tyczki z wiechą po obu stronach każdego brodu, który zalewa wiosna. */
  private zrobTyczki(): { x: number; y: number; z: number; kat: number }[] {
    const { teren, pory } = this.s, { nurt } = teren.swiat;
    // Bród ma być widać: trzciny rosną obok, a nie na samym przejściu
    for (const b of teren.swiat.brody) if (b.kat === undefined) this.scena.wykos(b.x, b.z, 6.5); else for (let d = -18; d <= 18; d += 4) this.scena.wykos(b.x - Math.sin(b.kat) * d, b.z + Math.cos(b.kat) * d, 5.5);
    return pory.zalewane.flatMap((b) => {
      const i = nurt.reduce((n, q, k) => (Math.hypot(q.x - b.x, q.z - b.z) < Math.hypot(nurt[n].x - b.x, nurt[n].z - b.z) ? k : n), 0), [a, c] = wzdluz(nurt, i, 2), kat = b.kat ?? Math.atan2(c.z - a.z, c.x - a.x), out: { x: number; y: number; z: number; kat: number }[] = [];
      for (const strona of [-1, 1]) for (const bok of [-3.4, 3.4]) for (let d = 1; d < (b.kat === undefined ? 16 : 34); d += 0.4) {
        const x = b.x + Math.cos(kat) * bok - Math.sin(kat) * strona * d, z = b.z + Math.sin(kat) * bok + Math.cos(kat) * strona * d;
        if (teren.woda(x, z) > 0) continue;
        this.scena.oczysc(x, z, 1.6); out.push({ x, y: teren.swiat.wys(x, z), z, kat: kat + (strona * Math.PI) / 2 }); break;
      }
      return out;
    });
  }
  private rysuj(co: string, x: number, y: number, z: number, kat: number, skala = 1, barwa?: string, jasnosc = 1, wznosi = 0, ruch?: Ruch): void {
    const t = this.tlum.get(co)!;
    if (t.ile >= NAJWIECEJ) return;
    t.m.setMatrixAt(t.ile, this.ustaw(x, y, z, kat, skala, skala, skala, wznosi));
    if (barwa) { const c = kolor(barwa); (t.m.geometry.getAttribute('aTint') as THREE.InstancedBufferAttribute).setXYZ(t.ile, c.r * jasnosc, c.g * jasnosc, c.b * jasnosc); }
    if (t.ruch) t.ruch.setXYZW(t.ile, ruch?.faza ?? 0, ruch?.chod ?? 0, ruch?.cios ?? 0, ruch?.poza ?? 0);
    t.ile++;
  }

  /** Jedna klatka obrazu. `dt` to upływ czasu gry, `reszta` to czas od ostatniego kroku symulacji. */
  klatka(dt: number, reszta: number, odRazu = false): void {
    const { s } = this, odkryto = this.nowaMgla(odRazu);
    // Zburzona osada znika od razu razem ze swoimi ludźmi
    const zmiana = this.wersja !== s.wersja, kosza = s.osady.filter((o) => s.trofea.dozynki(o)).map((o) => o.id).join();
    if ((this.odStosow -= dt) <= 0 || odRazu) { this.odStosow = 0.7; const l = this.policzStosy(); if (l !== this.stosy) { this.stosy = l; this.wersja = -1; } }
    if (odkryto || kosza !== this.kosza || this.wersja !== s.wersja || s.budynki.some((b) => b.budowa || b.ogien) || s.osady.some((o) => o.umacnia) || s.kraina.lokacje.some((l) => l.budowa) || this.murSieZmienil()) { this.wersja = s.wersja; this.kosza = kosza; this.odswiez(); }
    if ((this.odLudzi -= dt) <= 0 || zmiana) { this.odLudzi = 0.5; this.przydziel(); }
    this.tlum.forEach((t) => (t.ile = 0));
    const blisko = this.scena.jest.widok < 230;
    for (const lista of this.ludzie.values()) for (const l of lista) {
      const idzie = l.droga.length > 0, skala = 1.15, bud = l.praca ? s.budynek(l.praca) : undefined, tempo = bud?.ogien ? Z_WIADREM : CHOD;
      l.chod = dogon(l.chod, idzie ? (bud?.ogien ? 1.35 : 1) : 0, dt * 6); if (idzie) l.faza += krokow(l.fach, skala, dt * tempo);
      if (idzie) {
        l.przeszedl += dt * tempo;
        const p = naDrodze(l.droga, l.przeszedl);
        l.x = p.x; l.z = p.z; if (l.razem > 0.2) l.kat = p.kat;
        if (l.przeszedl >= l.razem) { l.droga = []; if (bud?.ogien && l.wPracy) { l.czeka = 1.4; l.kat = Math.atan2(bud.z - l.z, bud.x - l.x); } }
      } else if ((l.czeka -= dt) <= 0) this.dalej(l);
      if (!blisko || !this.widzi(l)) continue;
      l.zwrot = skrec(l.zwrot, l.kat, dt * 7);
      const b = l.praca ? this.stoi.get(`b${l.praca}`) : undefined;
      let y = s.teren.podNogami(l.x, l.z);
      if (b && bud && bud.rodzaj === 'pole' && Math.hypot(bud.x - l.x, bud.z - l.z) < 3.2) y = Math.max(y, b.y + 0.1);
      // Przy swoim miejscu pracy macha narzędziem, dopóki nie pójdzie dalej
      const robi = bud && l.wPracy && !idzie && Math.hypot(bud.x - l.x, bud.z - l.z) < (BUDYNKI[bud.rodzaj].zasieg ?? 0) + 5, ruch: Ruch = { faza: l.faza, chod: l.chod, cios: robi ? praca(this.czasDymu * 0.62 + l.nr * 0.37) : 0 };
      if (bud?.ogien && robi) this.pozary.woda(l.x, l.z, bud, l.nr);
      this.rysuj(l.fach, l.x, y - bieg(l.fach, skala, ruch), l.z, l.zwrot, skala, BARWY[s.osada(l.osada).gracz], 1, 0, ruch);
    }
    for (const w of s.wyprawy) {
      const ile = w.przeszla + s.kraina.predkosc(w.gracz) * reszta, woz = naDrodze(w.droga, ile);
      if (!this.widzi(woz)) continue;
      this.rysuj('woz', woz.x, this.naTratwie(woz), woz.z, woz.kat, 1.1, BARWY[w.gracz], 1, 0, { faza: krokow('woz', 1.1, ile), chod: 0.5, poza: ile / 1.1 });
      for (let i = 0; i < w.ludzie; i++) {
        const p = naDrodze(w.droga, Math.max(0, ile - 3.4 - Math.floor(i / 2) * 1.3)), b = (i % 2 ? 0.6 : -0.6) + (hash(i, w.id, 4) - 0.5) * 0.5, x = p.x - Math.sin(p.kat) * b, z = p.z + Math.cos(p.kat) * b, ruch: Ruch = { faza: krokow('osadnik', 1.15, ile) + i * 1.3, chod: 1 };
        this.rysuj('osadnik', x, s.teren.podNogami(x, z) - bieg('osadnik', 1.15, ruch), z, p.kat, 1.15, BARWY[w.gracz], 1, 0, ruch);
      }
    }
    // Przewoźnicy mają trzy wozy na każdym szlaku zamiast dwóch
    const wozow = new Map(s.szlaki.map((q) => [q.z, s.budynki.some((b) => b.osada === q.z && b.ulepszenie === 'przewoznicy') ? 3 : 2]));
    for (const sz of s.szlaki) for (let i = 0, n = wozow.get(sz.z)!; i < n; i++) {
      if (sz.dlugosc < 4) continue;
      const t = ((s.czas + reszta) * 3 + (i * sz.dlugosc * 2) / n) % (sz.dlugosc * 2), tam = t < sz.dlugosc, p = naDrodze(sz.droga, tam ? t : sz.dlugosc * 2 - t);
      if (!this.widzi(p)) continue;
      this.rysuj('woz', p.x, this.naTratwie(p), p.z, p.kat + (tam ? 0 : Math.PI), 1, BARWY[s.osada(sz.z).gracz], 1, 0, { faza: krokow('woz', 1, t), chod: 0.5, poza: t });
    }
    for (const q of this.tyczki) if (this.zna(q)) this.rysuj('tyczka', q.x, q.y, q.z, q.kat, 1.2);
    this.las(dt, zmiana || odkryto);
    this.kraina.klatka(dt, reszta, blisko);
    this.pokazKregi();
    this.scena.opary(this.kraina.opary);
    this.czasDymu += dt;
    this.pozary.klatka(dt, this.scena.jest.widok, (p) => this.widzi(p), (b) => this.stoi.get(`b${b.id}`)?.y);
    for (const p of this.stoi.values()) {
      if (blisko) p.dym.forEach((d, i) => { for (let k = 0; k < 6; k++) { const t = (this.czasDymu * 0.13 + k / 6 + i * 0.13) % 1; this.rysuj('kopec', d.x + t * t * 3 + Math.sin(t * 7 + k) * 0.18, d.y + t * 4.6, d.z + t * 1.1, k * 2 + t, 0.2 + Math.sqrt(t) * 0.62, DYM_Z_KOMINA, 0.3 + t * 0.95); } });
    }
    for (const b of s.budynki) {
      const p = this.stoi.get(`b${b.id}`);
      if (b.rodzaj === 'trebusz' && p && !b.budowa && !b.spalone) this.rysuj('trebuszRamie', b.x + Math.cos(b.obrot) * OS_TREBUSZA.x, p.y + OS_TREBUSZA.y, b.z + Math.sin(b.obrot) * OS_TREBUSZA.x, b.obrot, 1, undefined, 1, this.kraina.ramie(b));
      if (!p?.smigla) continue;
      const c = Math.cos(b.obrot), k = Math.sin(b.obrot);
      this.m4.compose(new THREE.Vector3(b.x + c * 1.62, p.y + 4.1 + (b.ulepszenie === 'smigi' ? PODNIESIONY : 0), b.z + k * 1.62), this.q.setFromAxisAngle(GORA, -b.obrot).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), this.czasDymu * (0.25 + b.wydajnosc))), new THREE.Vector3(1, 1, 1));
      p.smigla.setMatrixAt(0, this.m4); p.smigla.instanceMatrix.needsUpdate = true;
    }
    // Do karty graficznej jadą tylko te sztuki, które naprawdę widać
    this.tlum.forEach((t) => {
      t.m.count = t.ile;
      if (t.ile) for (const a of [t.m.instanceMatrix, t.m.geometry.getAttribute('aTint') as THREE.InstancedBufferAttribute, t.ruch]) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, t.ile * a.itemSize); a.needsUpdate = true; }
    });
  }

  // ───────── Las ─────────
  /** Które drzewa z mapy ekran już ściął i jakie nowe pokazuje. Gdzie gracz teraz nie patrzy, tam las wygląda tak jak ostatnio. */
  private readonly sciete: Uint8Array;
  private readonly nowe = new Map<string, Punkt & { od: number; wzrost: number }>();
  private pniaki: Punkt[] = [];
  private odLasu = 0;
  private lasStoi = false;
  private las(dt: number, zmiana: boolean): void {
    const { s, scena } = this;
    scena.przewracaj(dt);
    if ((this.odLasu -= dt) > 0 && !zmiana) return;
    this.odLasu = 1.5;
    let inny = false;
    const cienie: Punkt[] = [], tartaki = s.budynki.filter((b) => b.ulepszenie === 'tartak');
    for (let i = 0; i < this.sciete.length; i++) {
      if (!s.wyciete[i] || this.sciete[i]) continue;
      const p = s.teren.drzewa[i];
      if (!this.widzi(p)) continue;
      this.sciete[i] = 1;
      // Po tartaku zostają pnie; pod nowym domem albo murem drzewo znika całe
      const tartak = this.lasStoi && tartaki.some((b) => Math.hypot(b.x - p.x, b.z - p.z) <= BUDYNKI.drwal.zasieg!) && !this.zabudowane(p);
      scena.zetnij(p.x, p.z, DRZEWA, tartak); cienie.push(p);
      if (tartak) { this.pniaki.push(p); inny = true; }
    }
    const sa = new Set<string>();
    for (const d of s.posadzone) {
      const k = `${d.x}|${d.z}`, wzrost = Math.min(4, Math.floor((s.czas - d.od) / 22)), byl = this.nowe.get(k);
      sa.add(k);
      if (byl?.wzrost === wzrost || !this.widzi(d)) continue;
      this.nowe.set(k, { ...d, wzrost }); inny = true; cienie.push(d);
    }
    for (const [k, d] of this.nowe) if (!sa.has(k) && this.widzi(d)) { this.nowe.delete(k); inny = true; cienie.push(d); if (tartaki.some((b) => Math.hypot(b.x - d.x, b.z - d.z) <= BUDYNKI.drwal.zasieg!) && !this.zabudowane(d)) this.pniaki.push(d); }
    const stoja = this.pniaki.filter((p) => !this.zabudowane(p) && !this.nowe.has(`${p.x}|${p.z}`));
    if (stoja.length !== this.pniaki.length) { this.pniaki = stoja; inny = true; }
    this.lasStoi = true;
    for (const p of cienie.slice(0, 6)) scena.cienieW(p.x, p.z, 3);
    if (!inny) return;
    const { swiat } = s.teren, roslina = (p: Punkt, id: string, tint: string[], skala: number) => { const h = (n: number) => hash(Math.round(p.x * 10), Math.round(p.z * 10), n); return { id, w: Math.floor(h(1) * 5), x: p.x, y: swiat.wys(p.x, p.z) - 0.06, z: p.z, obr: h(2) * 6.283, s: skala * (0.88 + h(3) * 0.3), tint: tint[Math.floor(h(4) * tint.length)] }; };
    scena.sadz([...[...this.nowe.values()].map((d) => roslina(d, ...SADZONKI[swiat.biomAt(d.x, d.z)], 0.32 + d.wzrost * 0.17)), ...this.pniaki.map((p) => roslina(p, 'pniak', ['#ffffff'], 1))]);
  }
  private zabudowane(p: Punkt): boolean { return this.s.budynki.some((b) => Math.abs(b.x - p.x) + Math.abs(b.z - p.z) < 12 && odObrysu(obrysBudynku(b), p.x, p.z) < 0.7) || this.s.osady.some((o) => o.obwod && Math.abs(odMuru(o.obwod, p.x, p.z)) < 1.6); }

  /** Okręgi pod nogami; z daleka robią się większe, żeby dalej było widać, kto jest zaznaczony. */
  private pokazKregi(): void {
    const l = this.kraina.kregi, k = Math.max(1, this.scena.jest.widok / 95), n = Math.min(l.length, NAJWIECEJ_KREGOW);
    for (let i = 0; i < n; i++) { const q = l[i]; this.kregi.setMatrixAt(i, this.ustaw(q.x, q.y + 0.14, q.z, 0, q.r * k, 1, q.r * k)); this.kregi.setColorAt(i, kolor(q.kolor)); }
    this.kregi.count = n;
    if (n) { this.kregi.instanceMatrix.needsUpdate = true; this.kregi.instanceColor!.needsUpdate = true; }
  }
  /** Strzałki na ziemi: gdzie stanie każdy żołnierz i w którą stronę będzie patrzył. */
  pokazSzyk(l: { x: number; z: number; kat: number; kolor: string; skala?: number }[]): void {
    const k = Math.max(1, this.scena.jest.widok / 80), n = Math.min(l.length, NAJWIECEJ_KREGOW);
    for (let i = 0; i < n; i++) { const q = l[i], s = (q.skala ?? 1) * k; this.strzalki.setMatrixAt(i, this.ustaw(q.x, this.s.teren.podNogami(q.x, q.z) + 0.18, q.z, q.kat, s, 1, s)); this.strzalki.setColorAt(i, kolor(q.kolor)); }
    if (!n && !this.strzalki.count) return;
    this.strzalki.count = n; this.strzalki.instanceMatrix.needsUpdate = true; this.strzalki.instanceColor!.needsUpdate = true;
  }

  // ───────── Podgląd stawiania i zaznaczenie ─────────
  czyscPodglad(): void {
    for (const o of this.podglad.children) if (o.userData.wlasne) (o as THREE.Mesh).geometry.dispose();
    this.podglad.clear();
  }
  private obrecz(x: number, z: number, r: number, kolor: string, gr = 0.28): void {
    // Obręcz kładzie się na terenie, więc widać, które miejsce na którym tarasie obejmuje; mała nie spada z urwiska
    const n = 72, v: number[] = [], ix: number[] = [], { wys } = this.s.teren.swiat, y0 = wys(x, z);
    for (let i = 0; i <= n; i++) for (const d of [r - gr, r]) { const a = (i / n) * 6.2832, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; v.push(X, (r < 9 ? Math.max(y0 - 1, Math.min(y0 + 2, wys(X, Z))) : wys(X, Z)) + 0.3, Z); }
    for (let i = 0; i < n; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
    this.naZiemi(g, kolor);
  }
  /** Prostokąt na ziemi dokładnie tam, gdzie kończy się miejsce budynku. */
  private ramka(q: Obrys, kolor: string, gr = 0.24, poza = 0.1): void {
    const { wys } = this.s.teren.swiat, c = Math.cos(q.kat), k = Math.sin(q.kat), y0 = wys(q.x, q.z), a = q.a + poza, b = q.b + poza, v: number[] = [], ix: number[] = [];
    const punkt = (u: number, w: number) => { const x = q.x + u * c - w * k, z = q.z + u * k + w * c; v.push(x, Math.max(y0 - 1, Math.min(y0 + 2, wys(x, z))) + 0.34, z); };
    const rogi = [[1, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
    for (let i = 0; i < 4; i++) for (let t = 0; t <= 8; t++) { const e = rogi[i][0] + ((rogi[i + 1][0] - rogi[i][0]) * t) / 8, f = rogi[i][1] + ((rogi[i + 1][1] - rogi[i][1]) * t) / 8; punkt(e * (a - gr), f * (b - gr)); punkt(e * a, f * b); }
    for (let i = 0; i < 35; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
    this.naZiemi(g, kolor);
  }
  private naZiemi(g: THREE.BufferGeometry, kolor: string): THREE.Mesh {
    const m = new THREE.Mesh(g, OBRECZ.get(kolor) ?? OBRECZ.set(kolor, new THREE.MeshBasicMaterial({ color: kolor, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.85 })).get(kolor)!);
    m.frustumCulled = false; m.renderOrder = 5; m.userData.wlasne = true; m.userData.bezCienia = true;
    this.podglad.add(m);
    return m;
  }
  /** Pas na ziemi wzdłuż muru, od `od` na długości `dl`. */
  private pas(w: Obwod, od: number, dl: number, gr: number, kolor: string): THREE.Mesh {
    const n = Math.max(2, Math.ceil(dl / 0.9)), v: number[] = [], ix: number[] = [], { wys } = this.s.teren.swiat;
    for (let i = 0; i <= n; i++) { const p = naMurze(w, od + (Math.min(i, n) * dl) / n - (dl >= w.dl && i === n ? 0.001 : 0)); for (const d of [-gr / 2, gr / 2]) { const x = p.x + Math.cos(p.kat) * d, z = p.z + Math.sin(p.kat) * d; v.push(x, wys(x, z) + 0.34, z); } }
    for (let i = 0; i < n; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix);
    return this.naZiemi(g, kolor);
  }
  /** Którędy pobiegnie mur i gdzie staną w nim bramy. */
  podgladMuru(w: Obwod): void {
    const gr = this.scena.jest.widok > 110 ? 0.8 : 0.4;
    this.pas(w, 0, w.dl, gr, '#e0b25c');
    for (const q of w.odcinki) if (q.brama) this.pas(w, srodekOdcinka(q) - 1.8, 3.6, gr * 3.4, '#f4ecd6');
  }
  /** Odcinek cudzego muru pod kursorem: tu powstanie wyłom. */
  wskazOdcinek(w: Obwod | null, q: Odcinek | null): void {
    const klucz = w && q ? `${q.x}|${q.z}|${q.zycie > 0}` : '';
    if (klucz === this.wskazanyMur.klucz) return;
    if (this.wskazanyMur.m) { this.podglad.remove(this.wskazanyMur.m); this.scena.scene.remove(this.wskazanyMur.m); this.wskazanyMur.m.geometry.dispose(); }
    this.wskazanyMur = { klucz, m: null };
    if (!w || !q) return;
    const m = this.pas(w, q.od, q.dl, 1.1, q.zycie > 0 ? '#e0603a' : '#9fc46a');
    // Nie należy do podglądu, który czyści się przy każdym ruchu myszy
    this.podglad.remove(m); this.scena.scene.add(m); this.wskazanyMur.m = m;
  }
  private wskazanyMur: { klucz: string; m: THREE.Mesh | null } = { klucz: '', m: null };
  /** Zaznaczony budynek; przy polu widać cały łan, do którego należy. */
  zaznaczBudynek(b: Budynek, zasieg = 0): void {
    if (b.schody) { if (b.schody.most) for (const q of [b.schody.dol, b.schody.gora]) this.zaznacz(q.x, q.z, 1.6); else this.zaznacz(b.x, b.z, BUDYNKI.schody.r + 0.6); return; }
    const lany = this.lany(), lan = lany.get(b.id), gr = this.scena.jest.widok > 110 ? 0.6 : 0.24;
    if (lan) for (const q of this.s.budynki) if (q !== b && lany.get(q.id)?.nr === lan.nr) this.ramka(obrysBudynku(q), '#c9a45a', gr * 0.6, 0);
    this.ramka(obrysBudynku(b), '#e8dcc0', gr, 0.2); if (zasieg) this.obrecz(b.x, b.z, zasieg, '#c9a45a', 0.18);
  }
  zaznacz(x: number, z: number, r: number, zasieg = 0): void { this.obrecz(x, z, r, '#e8dcc0', this.scena.jest.widok > 110 ? 0.9 : 0.28); if (zasieg) this.obrecz(x, z, zasieg, '#c9a45a', 0.18); }
  /** Przymiarka jednego budynku albo całego rzędu. `ok` mówi, czy stanie: tak, nie, czy dopiero gdy będzie z czego. */
  podgladBudynkow(o: Osada, rodzaj: Rodzaj, miejsca: (Miejsce & { ok: 'tak' | 'nie' | 'drogo' })[]): void {
    const pola = rodzaj === 'pole' ? miejsca.filter((m) => m.ok !== 'nie').map((m) => obrys('pole', m.x, m.z, m.kat)) : [], lany = pola.length ? this.lany() : null;
    for (const [i, m] of miejsca.entries()) {
      const wolno = m.ok !== 'nie', q = obrys(rodzaj, m.x, m.z, m.kat);
      let model: string | undefined;
      if (lany && wolno) {
        // Pole przymierza się od razu z miedzą i uprawą łanu, do którego dołączy
        let boki = this.s.miedze(o.gracz, q, -1, true), nr = -1;
        for (const p of pola) { const k = Math.abs(p.x - q.x) + Math.abs(p.z - q.z) > 12 ? -1 : styk(q, p); if (k >= 0) boki |= 1 << k; }
        for (const b of this.s.budynki) if (nr < 0 && b.rodzaj === 'pole' && miejsca.some((w) => w.ok !== 'nie' && Math.abs(b.x - w.x) + Math.abs(b.z - w.z) < 12 && styk(obrys('pole', w.x, w.z, w.kat), obrysBudynku(b)) >= 0)) nr = lany.get(b.id)?.nr ?? -1;
        model = modelPola(Math.max(0, nr), boki, i);
      }
      this.podgladBudynku(o, rodzaj, m.x, m.z, m.kat, wolno, model, m.ok === 'drogo' ? '#d9a24c' : undefined, !i);
    }
  }
  private podgladBudynku(o: Osada, rodzaj: Rodzaj, x: number, z: number, obrot: number, wolno: boolean, model?: string, barwa?: string, pierwszy = true): void {
    // Tam, gdzie i tak nie stanie, przymierza się bez wysokich fundamentów
    const op = BUDYNKI[rodzaj], kolor = barwa ?? (wolno ? '#9fc46a' : '#c4523a'), q = obrys(rodzaj, x, z, obrot);
    if (rodzaj === 'schody' || rodzaj === 'most') {
      const s = rodzaj === 'most' ? this.s.teren.most(x, z) : this.s.teren.schody(x, z);
      if (typeof s === 'string') { this.obrecz(x, z, 1.5, kolor); return; }
      const m = s.most ? this.most(s, o.gracz) : this.schody(s); m.userData.wlasne = true; m.userData.bezCienia = true; delete m.userData.cien; this.podglad.add(m);
      this.obrecz(s.dol.x, s.dol.z, 1.1, kolor); this.obrecz(s.gora.x, s.gora.z, 1.1, kolor);
      return;
    }
    const p = this.postaw(model ?? modelBudynku(rodzaj, o.poziom, 0, this.s.kraina.ma(o.gracz, 'wapno')), x, z, op.r, obrot, o.gracz, 1, undefined, rodzaj === 'przystan' ? 9 : undefined, wolno ? undefined : 0.7, rodzaj === 'pole' ? q : undefined);
    for (const m of p.rzeczy) { m.userData.bezCienia = true; delete m.userData.cien; }
    this.podglad.add(...p.rzeczy); this.ramka(q, kolor);
    if (op.zasieg && pierwszy && rodzaj !== 'kamieniolom') this.obrecz(x, z, op.zasieg, '#c9a45a', 0.18);
  }
  /** Pokazuje na próbę inny główny budynek w miejscu obecnego. */
  podgladDworu(o: Osada, model: string | null, poziom = 1): void {
    const p = this.stoi.get(`o${o.id}`);
    if (p) for (const m of p.rzeczy) m.visible = !model;
    if (!model) return;
    const n = this.postaw(model, o.x, o.z, PROMIEN_DWORU[poziom], OBROT_DWORU, o.gracz);
    for (const m of n.rzeczy) { m.userData.bezCienia = true; delete m.userData.cien; }
    this.podglad.add(...n.rzeczy);
  }
  /** Pokazuje na próbę ulepszony budynek w miejscu obecnego; `null` przywraca zwykły wygląd. */
  podgladUlepszenia(b: Budynek, u: Ulepszenie | null): void {
    const { s } = this, p = this.stoi.get(`b${b.id}`), o = s.osada(b.osada), lan = this.lany().get(b.id), op = BUDYNKI[b.rodzaj];
    if (p) for (const m of p.rzeczy) m.visible = !u;
    this.kraina.naProbe = u === 'pastwisko' ? b.id : 0;
    if (!u) return;
    const n = this.postaw(lan ? modelPola(lan.nr, lan.boki, b.id, u) : modelBudynku(b.rodzaj, o.poziom, b.id, s.kraina.ma(o.gracz, 'wapno'), u), b.x, b.z, op.r, b.obrot, o.gracz, 1, undefined, undefined, undefined, lan ? obrysBudynku(b) : undefined);
    if (u === 'smigi' || u === 'piekarnia') { const m = this.jeden(this.zNazwa(u === 'smigi' ? 'smiglaDluga' : 'smigla', 1, BARWY[o.gracz])), c = Math.cos(b.obrot), k = Math.sin(b.obrot); m.setMatrixAt(0, this.ustaw(b.x + c * 1.62, n.y + 4.1 + (u === 'smigi' ? PODNIESIONY : 0), b.z + k * 1.62, b.obrot)); m.frustumCulled = false; n.rzeczy.push(m); }
    for (const m of n.rzeczy) { m.userData.bezCienia = true; delete m.userData.cien; }
    this.podglad.add(...n.rzeczy);
    if (u === 'lesniczowka' || u === 'smigi') this.obrecz(b.x, b.z, u === 'smigi' ? DLUGIE_SMIGI : op.zasieg!, '#9fc46a', 0.24);
    if (u === 'latarnia') this.obrecz(b.x, b.z, LATARNIA.widzi, '#e0b25c', 0.4);
    if (u === 'balista' || u === 'straznicy') this.obrecz(b.x, b.z, u === 'balista' ? WIEZA_SIEGA + BALISTA.dalej : STRAZNICY.siega, '#e08466', 0.24);
  }
  /** Cel dla osadników: zielona obręcz, gdy można tam iść. */
  cel(x: number, z: number, r: number, stan: 'tak' | 'nie' | 'mozliwy'): void { this.obrecz(x, z, r, stan === 'tak' ? '#9fc46a' : stan === 'nie' ? '#c4523a' : '#e8dcc0', 0.6); }

  /** Droga, którą pójdą ludzie, zaznaczona kropkami. */
  pokazDroge(droga: Punkt[]): void {
    const c = new THREE.Color('#e8dcc0'), ile = dlugosc(droga);
    let n = 0;
    for (let d = 3; d < ile && n < 900; d += 2.4) { const p = naDrodze(droga, d); this.punkty.setMatrixAt(n, this.ustaw(p.x, this.s.teren.podNogami(p.x, p.z) + 0.3, p.z, 0)); this.punkty.setColorAt(n++, c); }
    this.punkty.count = n; this.punkty.instanceMatrix.needsUpdate = true;
    if (this.punkty.instanceColor) this.punkty.instanceColor.needsUpdate = true;
  }

  schowajDroge(): void { this.punkty.count = 0; }
  /** Rzeka, przez którą da się przerzucić most. Najjaśniej świeci tam, gdzie i tak przeprawiają się własne wozy. */
  private przeprawy(o: Osada): void {
    const { s } = this, { nurt } = s.teren.swiat, krok = 2, r = MOST.odOsady, n = Math.ceil((r * 2) / krok), x0 = o.x - r, z0 = o.z - r, ile = new Map<number, number>(), szlaki = s.szlaki.filter((q) => s.osada(q.z).gracz === o.gracz);
    for (let i = 4; i < nurt.length - 4; i += 2) {
      const p = nurt[i];
      if (Math.hypot(p.x - o.x, p.z - o.z) > r || s.czemuNieTu(o, 'most', p.x, p.z, 0)) continue;
      const w = szlaki.some((q) => q.droga.some((d) => Math.hypot(d.x - p.x, d.z - p.z) < 10)) ? 1 : 0.55;
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const u = Math.floor((p.x - x0) / krok) + a, v = Math.floor((p.z - z0) / krok) + b; if (u >= 0 && v >= 0 && u < n && v < n) ile.set(v * n + u, Math.max(w, ile.get(v * n + u) ?? 0)); }
    }
    this.swiatlo.rysuj(x0, z0, krok, n, (i, j) => { const w = ile.get(j * n + i); return w === undefined ? null : { barwa: WOLNE, moc: w }; });
  }
  /** Gdzie mogą stanąć wrota: im bliżej najlepszego miejsca pod bokiem rywala, tym jaśniej. */
  private podWrota(o: Osada): void {
    const { s } = this, krok = 4, r = WROTA.odOsady, n = Math.ceil((r * 2) / krok), x0 = o.x - r, z0 = o.z - r, naj = s.grody.gdzieWrota(o);
    this.swiatlo.rysuj(x0, z0, krok, n, (i, j) => {
      const p = { x: x0 + (i + 0.5) * krok, z: z0 + (j + 0.5) * krok };
      if (s.czemuNieTu(o, 'wrota', p.x, p.z, Math.atan2(o.z - p.z, o.x - p.x))) return null;
      return { barwa: WOLNE, moc: naj ? Math.max(0.3, 1 - Math.hypot(p.x - naj.x, p.z - naj.z) / 45) : 0.5 };
    });
  }
  /** Podświetlona ziemia: na zielonej budynek stanie od razu, na pomarańczowej najpierw trzeba schodów. Im jaśniej, tym lepsze miejsce. */
  pokazMiejsca(o: Osada, rodzaj: Rodzaj, promien: number, kat: number | null): void {
    this.punkty.count = 0;
    if (rodzaj === 'most') { this.przeprawy(o); return; }
    if (rodzaj === 'wrota') { this.podWrota(o); return; }
    const krok = 1.5, n = Math.ceil((promien * 2) / krok), x0 = o.x - (n * krok) / 2, z0 = o.z - (n * krok) / 2, ile = new Map<number, number>(), { s } = this;
    let naj = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const p = { x: x0 + (i + 0.5) * krok, z: z0 + (j + 0.5) * krok };
      if (Math.hypot(p.x - o.x, p.z - o.z) > promien) continue;
      const k = kat ?? samObrot(s, o, rodzaj, p), zle = s.czemuNieTu(o, rodzaj, p.x, p.z, k);
      if (zle) { if (zle.startsWith('Nie ma tu bliskiej')) ile.set(j * n + i, -1); continue; }
      const w = rodzaj === 'pole' || rodzaj === 'drwal' || rodzaj === 'kamieniolom' || rodzaj === 'przystan' ? s.ocena(o, rodzaj, p.x, p.z, k).ile : rodzaj === 'wieza' || rodzaj === 'mlyn' ? (s.wyzej(o, p.x, p.z) > 0 ? 1 : 0.55) : 1;
      ile.set(j * n + i, w); naj = Math.max(naj, w);
    }
    this.swiatlo.rysuj(x0, z0, krok, n, (i, j) => { const w = ile.get(j * n + i); return w === undefined ? null : w < 0 ? { barwa: PO_SCHODACH, moc: 0.3 } : { barwa: WOLNE, moc: (w / (naj || 1)) ** 2 }; });
  }
}
/** Co sadzi leśniczy: takie drzewa, jakie rosną w tej krainie. */
const SADZONKI: [string, string[]][] = [];
SADZONKI[LEGI] = ['brzoza', ['#6b6131', '#5f5c30', '#555830']]; SADZONKI[BOR] = ['swierk', ['#26352a', '#2b3a2a', '#334029']]; SADZONKI[TOPIEL] = ['olcha', ['#4a4f30', '#525238', '#40472e']]; SADZONKI[WRZOS] = ['sosna', ['#33422c', '#2c3c2c', '#3d482c']];
SADZONKI[TURNIE] = ['modrzew', ['#6e5730', '#625832', '#545334']]; SADZONKI[POPIEL] = ['brzoza', ['#5f5c30', '#555830']]; SADZONKI[KOSCI] = ['akacja', ['#6f6a38', '#7d6d3a', '#5f6135']]; SADZONKI[POLANA] = ['swierk', ['#2b3a2a', '#334029', '#3a4a2e']];
const KOLORY = new Map<string, THREE.Color>();
const kolor = (barwa: string): THREE.Color => KOLORY.get(barwa) ?? KOLORY.set(barwa, new THREE.Color(barwa)).get(barwa)!;
const OBRECZ = new Map<string, THREE.MeshBasicMaterial>();
