// A* na siatce pól, 8 kierunków, bez ścinania rogów przez przeszkody.
// Wersja na tablicach typowanych: te same obliczenia i ta sama kolejność kopca co dawniej,
// więc trasy są identyczne bit w bit (sprawdza to scripts/verify-simulation-parity.ts).
import { TERRAIN } from '../content/terrain';
import type { GameState } from './types';
import { derived, gateOpen, hostile } from './world';

let gScore = new Float32Array(0);
let came = new Int32Array(0);
let stamp = new Uint32Array(0);
let closed = new Uint32Array(0);
let gen = 1;

// kopiec binarny na tablicach typowanych (priorytet w podwójnej precyzji jak dawniej)
let heapKey = new Int32Array(4096);
let heapPri = new Float64Array(4096);
let heapLen = 0;

function heapPush(k: number, p: number): void {
  if (heapLen === heapKey.length) {
    const nk = new Int32Array(heapLen * 2);
    const np = new Float64Array(heapLen * 2);
    nk.set(heapKey);
    np.set(heapPri);
    heapKey = nk;
    heapPri = np;
  }
  const a = heapKey;
  const b = heapPri;
  let i = heapLen++;
  a[i] = k;
  b[i] = p;
  while (i > 0) {
    const par = (i - 1) >> 1;
    if (b[par] <= b[i]) break;
    const tk = a[par];
    a[par] = a[i];
    a[i] = tk;
    const tp = b[par];
    b[par] = b[i];
    b[i] = tp;
    i = par;
  }
}

function heapPop(): number {
  const a = heapKey;
  const b = heapPri;
  const top = a[0];
  heapLen--;
  if (heapLen > 0) {
    a[0] = a[heapLen];
    b[0] = b[heapLen];
    let i = 0;
    for (;;) {
      const l = i * 2 + 1;
      const r = l + 1;
      let m = i;
      if (l < heapLen && b[l] < b[m]) m = l;
      if (r < heapLen && b[r] < b[m]) m = r;
      if (m === i) break;
      const tk = a[m];
      a[m] = a[i];
      a[i] = tk;
      const tp = b[m];
      b[m] = b[i];
      b[i] = tp;
      i = m;
    }
  }
  return top;
}

const PASS = new Uint8Array(TERRAIN.length);
const COST = new Float64Array(TERRAIN.length);
for (const t of TERRAIN) {
  PASS[t.id] = t.passable ? 1 : 0;
  COST[t.id] = t.cost;
}

const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];
const DC = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];

// odległości między polami liczone raz przez Math.hypot (te same wartości co w każdym wywołaniu)
let hyp = new Float64Array(0);
let hypW = 0;
let hypH = 0;
function hypTable(w: number, h: number): Float64Array {
  if (hypW !== w || hypH !== h) {
    hyp = new Float64Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) hyp[y * w + x] = Math.hypot(x, y);
    hypW = w;
    hypH = h;
  }
  return hyp;
}

// wrogość wobec właścicieli murów i otwarte bramy, liczone raz na wywołanie
let hostileTo = new Uint8Array(16);
let openTo = new Uint8Array(16);

/**
 * Zwraca listę indeksów pól (bez startowego). Pusta tablica = brak drogi.
 * avoidMist: zalane pola są droższe (dla jednostek, które mgła rani).
 * mover: frakcja idącej jednostki. Mury i wieże zamykają pola: własne i neutralne zawsze (bramy przepuszczają
 * właściciela i tych, z którymi ma pokój), wrogie można skruszyć, jeśli breach > 0 (to dodatkowy koszt pola,
 * czyli ile pól objazdu jednostka woli od kruszenia). Bez murów na mapie wynik jest taki sam jak dawniej.
 */
export function findPath(s: GameState, sx: number, sy: number, tx: number, ty: number, avoidMist: boolean, maxNodes = 9000, mover = -1, breach = 0): number[] {
  const { w, h, terrain, elev } = s.map;
  const n = w * h;
  if (gScore.length !== n) {
    gScore = new Float32Array(n);
    came = new Int32Array(n);
    stamp = new Uint32Array(n);
    closed = new Uint32Array(n);
  }
  gen++;
  const d = derived(s);
  const anchor = d.anchor;
  const level = s.tide.level;
  const H = hypTable(w, h);
  const walls = d.wallCount > 0;
  const wallOwner = d.wallOwner;
  const wallGate = d.wallGate;
  if (walls) {
    if (hostileTo.length < s.factions.length) {
      hostileTo = new Uint8Array(s.factions.length * 2);
      openTo = new Uint8Array(s.factions.length * 2);
    }
    for (let f = 0; f < s.factions.length; f++) {
      hostileTo[f] = hostile(s, mover, f) ? 1 : 0;
      openTo[f] = gateOpen(s, mover, f) ? 1 : 0;
    }
  }
  /** 0: wolne, 1: zamknięte, 2: wrogi mur do skruszenia */
  const block = (i: number): number => {
    const o = wallOwner[i];
    if (o < 0) return 0;
    if (hostileTo[o] === 1) return 2;
    return wallGate[i] === 1 && openTo[o] === 1 ? 0 : 1;
  };
  const ok = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h || PASS[terrain[y * w + x]] !== 1) return false;
    if (!walls) return true;
    const b = block(y * w + x);
    return b === 0 || (b === 2 && breach > 0);
  };
  if (!ok(tx, ty)) {
    // cel nieosiągalny: najbliższe przejezdne pole obok
    let found = false;
    for (let r = 1; r <= 3 && !found; r++)
      for (let dy = -r; dy <= r && !found; dy++)
        for (let dx = -r; dx <= r && !found; dx++)
          if (ok(tx + dx, ty + dy)) {
            tx += dx;
            ty += dy;
            found = true;
          }
    if (!found) return [];
  }
  const start = sy * w + sx;
  const goal = ty * w + tx;
  if (start === goal) return [];
  heapLen = 0;
  gScore[start] = 0;
  stamp[start] = gen;
  came[start] = -1;
  heapPush(start, 0);
  let expanded = 0;
  let bestNode = start;
  let bestH = Infinity;
  const mistLevel = level + 0.02;
  while (heapLen > 0) {
    const cur = heapPop();
    if (closed[cur] === gen) continue;
    closed[cur] = gen;
    if (cur === goal) break;
    if (++expanded > maxNodes) break;
    const cx = cur % w;
    const cy = (cur / w) | 0;
    const hh = H[Math.abs(cy - ty) * w + Math.abs(cx - tx)];
    if (hh < bestH) {
      bestH = hh;
      bestNode = cur;
    }
    const gCur = gScore[cur];
    for (let k = 0; k < 8; k++) {
      const dx = DX[k];
      const dy = DY[k];
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (PASS[terrain[ni]] !== 1) continue;
      // przekątna: oba sąsiednie pola muszą być przejezdne (pola w mapie, bo nx i ny są)
      if (dx && dy && (PASS[terrain[cy * w + nx]] !== 1 || PASS[terrain[ny * w + cx]] !== 1)) continue;
      if (closed[ni] === gen) continue;
      let extra = 0;
      if (walls) {
        const b = block(ni);
        if (b === 1 || (b === 2 && breach <= 0)) continue;
        if (b === 2) extra = wallGate[ni] === 1 ? breach * 0.7 : breach;
        // między dwoma odcinkami muru stykającymi się rogami nie da się przecisnąć
        if (dx && dy && (block(cy * w + nx) !== 0 || block(ny * w + cx) !== 0)) continue;
      }
      let c = COST[terrain[ni]] * DC[k] + extra;
      if (avoidMist && elev[ni] < mistLevel && anchor[ni] === 0) c += 4;
      const g = gCur + c;
      if (stamp[ni] === gen && g >= gScore[ni]) continue;
      stamp[ni] = gen;
      gScore[ni] = g;
      came[ni] = cur;
      heapPush(ni, g + H[Math.abs(ny - ty) * w + Math.abs(nx - tx)]);
    }
  }
  let end = closed[goal] === gen ? goal : bestNode;
  const out: number[] = [];
  while (end !== start && end >= 0) {
    out.push(end);
    end = came[end];
  }
  return out.reverse();
}
