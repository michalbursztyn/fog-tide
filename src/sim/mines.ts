// Kopalnie Ludzi w nowych światach (content/mines, flaga `mines`): wydobycie raz na sekundę gry prosto
// do wspólnego zapasu żelaza państwa (jak żywność i materiały, bez dostaw i huty), jawny powód postoju
// i wiadomość o odkryciu złoża. Obsadę górników przydziela zwykła gospodarka (sim/economy), tak jak
// robotników innych zakładów; rozbudowa idzie wspólnym mechanizmem zakładów (sim/works).
// Bez losowania: wynik zależy tylko od stanu.
import { IRON, STALLS, type MineStall } from '../content/mines';
import { UNITS } from '../content/units';
import { workMult } from './economy';
import { factionBuilding } from './factions/buildings';
import { depositOf, ironOf, minesOn, minesRules } from './mines-rules';
import { exploredFor, humanIds, isHuman } from './player';
import { ironCap, specMult } from './specs';
import type { Building, GameState } from './types';
import { settlementOf, tierOf } from './works';
import { recordMineAudit } from './match-audit';
import { dist, flooded, hostile, inMap, log } from './world';

/** stworzenia w tych stanach są groźne dla górników; pasące się i śpiące nie przerywają pracy */
const RESTLESS = ['hunt', 'rage', 'guard', 'rise'];

/** żelazo na sekundę przy danej obsadzie: poziom kopalni, bogate złoże, Gwarectwo, niepokój i placówka ponad władzą */
export function mineRate(s: GameState, b: Building, workers = b.workers): number {
  if (b.type !== 'mine' || b.progress < 1 || workers <= 0 || !minesRules(s, b.faction)) return 0;
  const dep = depositOf(s, b);
  if (!dep) return 0;
  const per = factionBuilding(s, b.faction, 'mine').ore?.perWorker ?? IRON.perWorker;
  return per * workers * (tierOf(s, b)?.yieldMult ?? 1) * (dep.rich ? IRON.rich : 1) * specMult(settlementOf(s, b), 'iron') * workMult(s, b);
}

/** żelazo na sekundę ze wszystkich pracujących kopalń frakcji (do paska stanu i panelu osady) */
export function ironRate(s: GameState, f: number): number {
  let n = 0;
  for (const b of s.buildings) if (b.faction === f && b.type === 'mine' && !b.stall) n += mineRate(s, b);
  return n;
}

/** wrogie wojsko (albo rozjuszone stworzenie) przy wejściu kopalni */
export function mineThreatened(s: GameState, b: Building): boolean {
  const cx = b.x + 0.5, cy = b.y + 0.5, r = IRON.threat;
  for (const u of s.units) {
    if (u.hp <= 0 || Math.abs(u.x - cx) > r || Math.abs(u.y - cy) > r) continue;
    if (UNITS[u.type].dmg <= 0 || !hostile(s, u.faction, b.faction)) continue;
    if (u.wild && !RESTLESS.includes(u.wild.mode)) continue;
    if (dist(u.x, u.y, cx, cy) <= r) return true;
  }
  return false;
}

/** dlaczego ukończona kopalnia teraz nie kopie (null: pracuje, choćby z niepełną obsadą) */
export function mineStall(s: GameState, b: Building): MineStall | null {
  if (b.type !== 'mine' || b.progress < 1) return null;
  if (flooded(s, b.x, b.y)) return 'flood';
  if (mineThreatened(s, b)) return 'enemy';
  if (b.workers <= 0) return 'staff';
  if (ironOf(s, b.faction) >= ironCap(s, b.faction) - 1e-6) return 'full';
  return null;
}

/** raz na sekundę gry: postoje, wydobycie do zapasu żelaza i wiadomość o nowo odkrytym złożu */
export function minesTick(s: GameState): void {
  if (!minesOn(s)) return;
  for (const b of s.buildings) {
    if (b.type !== 'mine') continue;
    if (b.progress < 1 || !minesRules(s, b.faction)) {
      delete b.stall;
      continue;
    }
    const stall = mineStall(s, b);
    if (stall) b.stall = stall;
    else delete b.stall;
    if (stall) { recordMineAudit(s, b.faction, stall, 0); continue; }
    const f = s.factions[b.faction];
    // zaokrąglenie trzyma stan zapisu i widoku w czytelnych liczbach
    const before = ironOf(s, b.faction);
    f.res.iron = Math.round(Math.min(ironCap(s, b.faction), before + mineRate(s, b)) * 1000) / 1000;
    recordMineAudit(s, b.faction, null, f.res.iron - before);
  }
  for (const f of s.factions) {
    if (!f.alive || f.res.iron === undefined) continue;
    // utrata osady zmniejsza magazyn: nadwyżka przepada, jak przy żywności i materiałach
    const cap = ironCap(s, f.id);
    if (f.res.iron > cap) f.res.iron = cap;
    if (isHuman(s, f.id) && f.res.iron >= cap - 1e-6 && cap > 0 && s.buildings.some((b) => b.faction === f.id && b.stall === 'full') && (f.flags.ironFullLog ?? -999) < s.time - 120) {
      f.flags.ironFullLog = s.time;
      log(s, `Magazyn żelaza pełny (${cap}). Kopalnie stoją, dopóki żelazo nie trafi do katapult albo wież miotających.`, 'info', undefined, undefined, false, [f.id]);
    }
  }
  for (const f of humanIds(s)) {
    const fac = s.factions[f];
    if (!fac?.alive || !minesRules(s, f)) continue;
    const explored = exploredFor(s, f);
    for (const d of s.deposits ?? []) {
      if (fac.flags[`ore.${d.id}`] || !explored[d.y * s.map.w + d.x]) continue;
      fac.flags[`ore.${d.id}`] = 1;
      const first = !fac.flags.oreKnown;
      fac.flags.oreKnown = 1;
      const what = d.rich ? 'bogate złoże rudy' : 'złoże rudy';
      log(s, first
        ? `Znaleziono ${what}. Kopalnię postawisz na złożu, gdy znajdzie się w ziemiach twojej osady (Gospodarka → Kopalnia). Żelazo trafia do wspólnego zapasu.`
        : `Znaleziono kolejne ${what}.`, 'discovery', d.x, d.y, first, [f]);
    }
  }
}

/** zapis: złoża, zapas żelaza i postój kopalń; uszkodzone wartości pomijamy (dawne zapisy nie mają tych pól) */
export function sanitizeMines(s: GameState): void {
  if (s.deposits !== undefined) {
    const list = Array.isArray(s.deposits) ? s.deposits : [];
    s.deposits = list
      .filter((d) => d && Number.isInteger(d.id) && Number.isInteger(d.x) && Number.isInteger(d.y) && inMap(s, d.x, d.y))
      .map((d) => ({ id: d.id, x: d.x, y: d.y, ...(d.rich ? { rich: 1 as const } : {}) }));
  }
  for (const f of s.factions) {
    const iron = f.res.iron;
    if (iron !== undefined && !(typeof iron === 'number' && Number.isFinite(iron) && iron >= 0)) delete f.res.iron;
  }
  for (const b of s.buildings) {
    if (b.type !== 'mine') {
      delete b.stall;
      continue;
    }
    if (b.stall !== undefined && !Object.hasOwn(STALLS, b.stall)) delete b.stall;
  }
}
