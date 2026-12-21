import { isHuman } from './player';
import { heartHolder } from './units';
import { beaconWard } from './resonance';
// Przypływ mgły: cykliczne zalewanie nizin, osadzanie mułu i budzenie Mgławców.
import { BEAST_FACTION } from '../content/factions';
import { FLAVOR_LIST, TIDE_FLAVORS, type TideFlavor } from '../content/tides';
import { T, TERRAIN } from '../content/terrain';
import { spawnUnit } from './build';
import { rand } from './rng';
import type { GameState } from './types';
import { derived, dist, flooded, idx, inMap, log, passable } from './world';

export const TIDE_PERIOD = 150;
export const TIDE_LOW = 0.28;

export function genPeak(s: GameState, cycle: number): number {
  const bonus = s.flags.relicTaken ? 0.04 : 0;
  if (cycle === 0) return 0.355;
  if (cycle % 4 === 3) return 0.49 + rand(s) * 0.05 + bonus;
  return 0.36 + rand(s) * 0.06 + bonus;
}

export function genFlavor(s: GameState, cycle: number): string {
  if (cycle < 2) return 'common';
  // rzadkie rodzaje dopiero w dalszej części partii; zawsze jedno losowanie, jak wcześniej
  const list = FLAVOR_LIST.filter((f) => cycle >= (f.from ?? 0));
  const total = list.reduce((a, f) => a + f.weight, 0);
  let r = rand(s) * total;
  for (const f of list) {
    r -= f.weight;
    if (r <= 0) return f.id;
  }
  return 'common';
}

/** rodzaj mgły w bieżącym cyklu */
export function flavor(s: GameState): TideFlavor {
  return TIDE_FLAVORS[s.tide.flavors?.[0] ?? 'common'] ?? TIDE_FLAVORS.common;
}

export function tidePhase(s: GameState): number {
  return (s.tide.clock % TIDE_PERIOD) / TIDE_PERIOD;
}

export function tideRising(s: GameState): boolean {
  const p = tidePhase(s);
  return p > 0.2 && p < 0.55;
}

export function updateTide(s: GameState, dt: number): void {
  const tide = s.tide;
  if (tide.calmUntil > s.time) return;
  const prevPhase = tidePhase(s);
  tide.clock += dt;
  const cycle = Math.floor(tide.clock / TIDE_PERIOD);
  if (cycle !== tide.cycle) {
    tide.cycle = cycle;
    tide.peaks.shift();
    tide.flavors.shift();
    while (tide.peaks.length < 4) {
      tide.flavors.push(genFlavor(s, cycle + tide.peaks.length));
      tide.peaks.push(genPeak(s, cycle + tide.peaks.length));
    }
  }
  const phase = tidePhase(s);
  const peak = tide.peaks[0];
  tide.level = TIDE_LOW + (peak - TIDE_LOW) * (0.5 - 0.5 * Math.cos(2 * Math.PI * phase));
  if (prevPhase < 0.28 && phase >= 0.28) {
    const fl = flavor(s);
    if (peak > 0.47) log(s, `${fl.id === 'common' ? 'Mgła wzbiera szybciej niż zwykle.' : fl.omen} Nadchodzi Wielki Przypływ!`, 'tide', undefined, undefined, true);
    else log(s, fl.omen, 'tide', undefined, undefined, true);
  }
  if (prevPhase < 0.75 && phase >= 0.75) log(s, 'Mgła opada.', 'tide');
}

/** Raz na sekundę: muł na polach, z których ustąpiła mgła. */
export function depositSilt(s: GameState): void {
  const { silt, elev } = s.map;
  const was = s.tide.wasFlooded;
  const anchor = derived(s).anchor;
  for (let i = 0; i < silt.length; i++) {
    const now = elev[i] < s.tide.level && anchor[i] === 0 ? 1 : 0;
    if (was[i] && !now && s.map.terrain[i] !== T.DEEP) silt[i] = Math.min(1, silt[i] + 0.6 * flavor(s).siltMult);
    else if (silt[i] > 0) silt[i] = Math.max(0, silt[i] - 0.002);
    was[i] = now;
  }
}

/** Mgławce rodzą się na zalanych brzegach w szczycie przypływu. */
export function spawnBeasts(s: GameState): void {
  const phase = tidePhase(s);
  if ((s.flags.eclipseUntil ?? 0) > s.time) {
    eclipseSpawn(s);
    return;
  }
  if (s.tide.level < 0.345 || phase < 0.35 || phase > 0.72) return;
  const beasts = s.units.filter((u) => u.faction === BEAST_FACTION && !u.bound).length;
  const bm = flavor(s).beastMult;
  const cap = Math.min(18, 5 + s.tide.cycle * 2) * bm;
  if (beasts >= cap) return;

  // gniazda
  for (const site of s.sites) {
    if (site.type !== 'nest' || site.hp <= 0) continue;
    if (rand(s) < 0.35 * bm && !beaconWard(s, site.x, site.y)) {
      const p = landNear(s, site.x, site.y, 2);
      if (p) spawnUnit(s, 'mistbeast', BEAST_FACTION, p[0] + 0.5, p[1] + 0.5);
    }
  }
  // brzegi blisko osad
  if (rand(s) > 0.5 * bm) return;
  const st = s.settlements[Math.floor(rand(s) * s.settlements.length)];
  if (!st) return;
  if (isHuman(s, st.faction) && (s.factions[st.faction].flags.beastWardUntil ?? s.flags.beastWardUntil ?? 0) > s.time) return;
  if (heartHolder(s, st.faction)) return;
  for (let tries = 0; tries < 40; tries++) {
    const x = st.x + Math.round((rand(s) - 0.5) * 30);
    const y = st.y + Math.round((rand(s) - 0.5) * 30);
    if (!passable(s, x, y) || !flooded(s, x, y)) continue;
    if (dist(x, y, st.x, st.y) < 6) continue;
    if (!nearDeep(s, x, y, 3) || beaconWard(s, x, y) || !exposedBeastSpawn(s, x, y)) continue;
    const n = rand(s) < 0.3 ? 2 : 1;
    for (let k = 0; k < n; k++) spawnUnit(s, 'mistbeast', BEAST_FACTION, x + 0.5, y + 0.5);
    warnBeastWave(s, st.faction, st.name, x, y);
    return;
  }
}

/** Czarne Słońce: Mgławce pojawiają się na ziemi przy osadach */
function eclipseSpawn(s: GameState): void {
  const beasts = s.units.filter((u) => u.faction === BEAST_FACTION && !u.bound).length;
  if (beasts > 22 || rand(s) > 0.6) return;
  const st = s.settlements[Math.floor(rand(s) * s.settlements.length)];
  if (!st || heartHolder(s, st.faction)) return;
  if (s.flags.frontierBeasts === 1 && isHuman(s, st.faction) && (s.factions[st.faction].flags.beastWardUntil ?? s.flags.beastWardUntil ?? 0) > s.time) return;
  for (let tries = 0; tries < 20; tries++) {
    const x = st.x + Math.round((rand(s) - 0.5) * 18);
    const y = st.y + Math.round((rand(s) - 0.5) * 18);
    if (!passable(s, x, y) || dist(x, y, st.x, st.y) < 5) continue;
    if (s.flags.frontierBeasts === 1 && (!exposedBeastSpawn(s, x, y) || beaconWard(s, x, y))) continue;
    spawnUnit(s, 'mistbeast', BEAST_FACTION, x + 0.5, y + 0.5);
    warnBeastWave(s, st.faction, st.name, x, y);
    return;
  }
}

/** Jedno ostrzeżenie na przypływ i gracza, ze źródłem fali do wskazania na mapie. */
function warnBeastWave(s: GameState, faction: number, name: string, x: number, y: number): void {
  if (s.flags.frontierBeasts !== 1 || !isHuman(s, faction)) return;
  const flags = s.factions[faction].flags;
  if (flags.beastWaveCycle === s.tide.cycle) return;
  flags.beastWaveCycle = s.tide.cycle;
  log(s, `Mgławce wychodzą z dziczy na rubieżach osady ${name}. Zabezpiecz podejście; Kotwice i Latarnie chronią przed ich pojawieniem.`, 'war', x, y, true, [faction]);
}

function nearDeep(s: GameState, x: number, y: number, r: number): boolean {
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) if (inMap(s, x + dx, y + dy) && s.map.terrain[idx(s, x + dx, y + dy)] === T.DEEP) return true;
  return false;
}

function landNear(s: GameState, x: number, y: number, r: number): [number, number] | null {
  for (let t = 0; t < 12; t++) {
    const nx = x + Math.round((rand(s) - 0.5) * 2 * r);
    const ny = y + Math.round((rand(s) - 0.5) * 2 * r);
    if (passable(s, nx, ny) && (s.flags.frontierBeasts !== 1 || derived(s).wallOwner[idx(s, nx, ny)] < 0)) return [nx, ny];
  }
  return null;
}

const frontierCache = new WeakMap<GameState, { key: string; exterior: Uint8Array }>();

/**
 * Losowe fale wychodzą z dziczy na rubieżach, nie wprost ze środka państwa.
 * Głębia jest źródłem mgły, dlatego łączymy ją z dziczą także przy wodnych brzegach mapy.
 * Ziemie osad i ukończone umocnienia zatrzymują ten obszar: zamknięta zatoka albo
 * nieobjęta granicą kieszeń za osadami nie staje się teleportem na zabezpieczone tyły.
 * Jawne, niszczalne gniazda mają własny spawn i pozostają lokalnym zagrożeniem.
 */
function exteriorWilderness(s: GameState): Uint8Array {
  const d = derived(s), { w, h, terrain, owner } = s.map;
  const key = `${w}x${h}|${d.terrainVersion}|${d.territoryVersion}|${d.wallVersion}`;
  const cached = frontierCache.get(s);
  if (cached?.key === key) return cached.exterior;
  const exterior = new Uint8Array(w * h), queue = new Int32Array(w * h);
  let head = 0, tail = 0;
  const add = (i: number) => {
    if (exterior[i] || owner[i] >= 0 || d.wallOwner[i] >= 0) return;
    if (terrain[i] !== T.DEEP && !TERRAIN[terrain[i]].passable) return;
    exterior[i] = 1;
    queue[tail++] = i;
  };
  for (let x = 0; x < w; x++) { add(x); add((h - 1) * w + x); }
  for (let y = 1; y < h - 1; y++) { add(y * w); add(y * w + w - 1); }
  while (head < tail) {
    const i = queue[head++], x = i % w, y = Math.floor(i / w);
    if (x > 0) add(i - 1);
    if (x < w - 1) add(i + 1);
    if (y > 0) add(i - w);
    if (y < h - 1) add(i + w);
  }
  frontierCache.set(s, { key, exterior });
  return exterior;
}

/** Brak flagi zachowuje historyczne fale w dawnych zapisach. Bez losowości i zmian stanu. */
export function exposedBeastSpawn(s: GameState, x: number, y: number): boolean {
  if (s.flags.frontierBeasts !== 1) return true;
  if (!passable(s, x, y)) return false;
  const i = idx(s, x, y), d = derived(s);
  return s.map.owner[i] < 0 && d.wallOwner[i] < 0 && d.anchor[i] === 0 && exteriorWilderness(s)[i] === 1;
}
