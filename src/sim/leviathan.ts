// Lewiatan Mgły: w Wielkim Przypływie (po 15. minucie) z głębi wynurza się olbrzym.
// Idzie na najbliższe osady i kruszy umocnienia. Kto zada ostatni cios, zdobywa Łuskę
// Lewiatana i Esencję. Wspólne zagrożenie i wyścig o łup.
// Światy z życiem między osadami (flaga wildlife) mają czytelniejsze spotkanie: zapowiedź wskazuje brzeg,
// łup dzieli się według zadanych ran, a walka ma fazy (ryk z Mgławcami, ucieczka rannego ku głębi).
import { BEAST_FACTION } from '../content/factions';
import { UNITS } from '../content/units';
import { T } from '../content/terrain';
import { spawnUnit } from './build';
import { chronicleEvent } from './chronicle';
import { humanIds } from './player';
import { rand } from './rng';
import { tidePhase } from './tide';
import type { FactionId, GameState, Unit } from './types';
import { buildingAt, dist, emit, idx, inMap, log, newId, passable, rebuildIndex, says } from './world';
import { exploredFor } from './player';
import { orderUnit } from './units';
import { SHARE_MIN } from '../content/wildlife';
import { wildlifeOn } from './wildlife/state';

export const LEVIATHAN = 'leviathan';
/** od kiedy Wielki Przypływ może wybudzić Lewiatana */
export const LEVIATHAN_FROM = 900;
export const LEVIATHAN_REWARD = 150;
/** ile sekund Lewiatan zostaje na lądzie, zanim zacznie szukać odpływu */
export const LEVIATHAN_STAY = 300;
/** fazy walki (część zdrowia): ryk z Mgławcami, potem ucieczka ku głębi */
export const LEVIATHAN_ROAR = 0.5;
export const LEVIATHAN_FLEE = 0.25;
/** w odwrocie Lewiatan nie znika wcześniej niż po tylu sekundach: ostatnia szansa na dobicie */
export const LEVIATHAN_LAST = 10;
const ROAR_BEASTS = 3;

export function leviathan(s: GameState): Unit | undefined {
  return s.units.find((u) => u.type === LEVIATHAN && u.hp > 0);
}

/** raz na sekundę */
export function leviathanTick(s: GameState): void {
  const great = s.tide.peaks[0] > 0.47;
  const phase = tidePhase(s);
  const cycle = s.tide.cycle;
  if (great && s.time >= LEVIATHAN_FROM && phase >= 0.32 && phase < 0.5 && s.flags.leviathanCycle !== cycle && !leviathan(s)) {
    s.flags.leviathanCycle = cycle;
    rise(s);
  }
  omen(s);
  const lv = leviathan(s);
  if (!lv) return;
  if (wildlifeOn(s) && phases(s, lv)) return;
  // cel: najbliższa osada; co 15 s Lewiatan rozgląda się na nowo
  if (!lv.order && !lv.autoTarget && s.time >= lv.retargetAt) {
    lv.retargetAt = s.time + 15;
    const goal = s.settlements.filter((st) => s.factions[st.faction]?.alive).sort((a, b) => dist(a.x, a.y, lv.x, lv.y) - dist(b.x, b.y, lv.x, lv.y))[0];
    if (goal) orderUnit(s, lv, { kind: 'amove', x: goal.x, y: goal.y });
  }
  // po ok. 5 minutach, gdy mgła opadnie, niepokonany wraca w głębiny
  if (s.time - (s.flags.leviathanAt ?? s.time) > LEVIATHAN_STAY && s.tide.level < 0.31) {
    lv.hp = 0;
    emit({ kind: 'death', x: lv.x, y: lv.y, faction: BEAST_FACTION });
    log(s, 'Lewiatan Mgły wraca w głębiny. Wróci z kolejnym Wielkim Przypływem.', 'tide', undefined, undefined, true, humanIds(s));
    chronicleEvent(s, 'Lewiatan Mgły wraca w głębiny niepokonany.');
  }
}

/** zapowiedź: pod koniec cyklu przed Wielkim Przypływem, w którym Lewiatan może się wynurzyć */
function omen(s: GameState): void {
  const phase = tidePhase(s);
  const next = s.tide.cycle + 1;
  if (phase < 0.8 || s.tide.peaks[1] <= 0.47 || s.flags.leviathanOmen === next || leviathan(s)) return;
  // przybliżony czas wynurzenia: początek następnego cyklu plus wzbieranie
  if (s.time + (1 - phase + 0.32) * 150 < LEVIATHAN_FROM) return;
  s.flags.leviathanOmen = next;
  if (wildlifeOn(s)) {
    // zapowiedź wskazuje brzeg: każdy wie, gdzie stanąć albo czego unikać
    const spot = shoreSpot(s);
    if (spot) {
      s.flags.levOmenX = spot[0];
      s.flags.levOmenY = spot[1];
      for (const f of humanIds(s)) {
        if (!s.factions[f].alive) continue;
        const cap = s.settlements.find((st) => st.faction === f && st.isCapital) ?? s.settlements.find((st) => st.faction === f);
        const where = cap ? ` Wzburzona głębia ${direction(spot[0] - cap.x, spot[1] - cap.y)} od twojej stolicy.` : '';
        log(s, `Głębia jest niespokojna. Ptaki uciekają od brzegu, a mgła drży jak woda nad czymś ogromnym. Następny Wielki Przypływ może obudzić Lewiatana.${where}`, 'tide', spot[0], spot[1], true, [f]);
      }
      return;
    }
  }
  log(s, 'Głębia jest niespokojna. Ptaki uciekają od brzegu, a mgła drży jak woda nad czymś ogromnym. Następny Wielki Przypływ może obudzić Lewiatana.', 'tide', undefined, undefined, true, humanIds(s));
}

/** Fazy walki: przy połowie zdrowia ryk przywołuje Mgławce, przy ćwierci ranny olbrzym zawraca ku głębi. */
function phases(s: GameState, lv: Unit): boolean {
  const hp = lv.hp / UNITS[LEVIATHAN].hp;
  const phase = s.flags.levPhase ?? 0;
  if (phase === 0 && hp <= LEVIATHAN_ROAR) {
    s.flags.levPhase = 1;
    emit({ kind: 'burst', x: lv.x, y: lv.y, radius: 3 });
    for (let k = 0; k < ROAR_BEASTS; k++) {
      const a = (k / ROAR_BEASTS) * Math.PI * 2;
      const x = Math.floor(lv.x + Math.cos(a) * 2.2), y = Math.floor(lv.y + Math.sin(a) * 2.2);
      if (!inMap(s, x, y) || !passable(s, x, y)) continue;
      const b = spawnUnit(s, 'mistbeast', BEAST_FACTION, x + 0.5, y + 0.5);
      b.dryTime = -20;
    }
    for (const f of humanIds(s)) if (s.factions[f].alive) log(s, 'Lewiatan ryczy! Mgła wokół niego gęstnieje w Mgławce.', 'war', lv.x, lv.y, true, [f]);
  }
  if ((s.flags.levPhase ?? 0) === 1 && hp <= LEVIATHAN_FLEE) {
    s.flags.levPhase = 2;
    s.flags.levFleeAt = s.time;
    for (const f of humanIds(s)) if (s.factions[f].alive) log(s, 'Ranny Lewiatan zawraca ku głębi! Jeśli dotrze do brzegu, ucieknie bez łupu dla nikogo.', 'war', lv.x, lv.y, true, [f]);
  }
  if ((s.flags.levPhase ?? 0) < 2) return false;
  const gx = s.flags.leviathanX, gy = s.flags.leviathanY;
  if (gx === undefined || gy === undefined) return false;
  if (dist(lv.x, lv.y, gx + 0.5, gy + 0.5) <= 1.6 && s.time >= (s.flags.levFleeAt ?? 0) + LEVIATHAN_LAST) {
    // dotarł do brzegu: znika w głębinach, rany zostają bez nagrody
    lv.hp = 0;
    emit({ kind: 'death', x: lv.x, y: lv.y, faction: BEAST_FACTION });
    clearHits(s);
    for (const f of humanIds(s)) if (s.factions[f].alive) log(s, 'Ranny Lewiatan znika w głębinach. Wróci z kolejnym Wielkim Przypływem.', 'tide', undefined, undefined, true, [f]);
    chronicleEvent(s, 'Ranny Lewiatan Mgły uchodzi w głębiny.');
    return true;
  }
  if (lv.order?.kind !== 'move' || s.time >= lv.retargetAt) {
    lv.retargetAt = s.time + 2;
    lv.autoTarget = null;
    orderUnit(s, lv, { kind: 'move', x: gx, y: gy });
  }
  return true;
}

/** rany zadane Lewiatanowi przez cywilizacje (wołane z damage) */
export function leviathanHurt(s: GameState, f: FactionId, dealt: number): void {
  if (!wildlifeOn(s) || f < 0 || f === BEAST_FACTION || !s.factions[f] || dealt <= 0) return;
  s.flags[`levHit${f}`] = (s.flags[`levHit${f}`] ?? 0) + dealt;
}

/** udział cywilizacji w ranach obecnego Lewiatana (0..1) */
export function leviathanShare(s: GameState, f: FactionId): number {
  let total = 0;
  for (const g of s.factions) total += s.flags[`levHit${g.id}`] ?? 0;
  return total > 0 ? (s.flags[`levHit${f}`] ?? 0) / total : 0;
}

function clearHits(s: GameState): void {
  for (const g of s.factions) delete s.flags[`levHit${g.id}`];
  delete s.flags.levPhase;
  delete s.flags.levFleeAt;
}

function rise(s: GameState): void {
  const omenSpot: [number, number] | null = wildlifeOn(s) && s.flags.levOmenX !== undefined && passable(s, s.flags.levOmenX, s.flags.levOmenY ?? 0) ? [s.flags.levOmenX, s.flags.levOmenY!] : null;
  const spot = omenSpot ?? shoreSpot(s);
  if (!spot) return;
  if (omenSpot) { s.flags.leviathanX = spot[0]; s.flags.leviathanY = spot[1]; }
  delete s.flags.levOmenX;
  delete s.flags.levOmenY;
  clearHits(s);
  const u = spawnUnit(s, LEVIATHAN, BEAST_FACTION, spot[0] + 0.5, spot[1] + 0.5);
  u.retargetAt = s.time;
  s.flags.leviathanAt = s.time;
  chronicleEvent(s, 'Z głębi wynurza się Lewiatan Mgły.');
  // każdy gracz dostaje kierunek względem swojej stolicy, bez zdradzania dokładnego miejsca
  for (const f of humanIds(s)) {
    if (!s.factions[f].alive) continue;
    const cap = s.settlements.find((st) => st.faction === f && st.isCapital) ?? s.settlements.find((st) => st.faction === f);
    const where = cap ? ` ${direction(spot[0] - cap.x, spot[1] - cap.y)} od twojej stolicy` : '';
    log(s, `Z głębi wynurza się Lewiatan Mgły${where}! Kto go pokona, zdobędzie jego łuskę.`, 'war', undefined, undefined, true, [f]);
  }
}

/** brzeg głębi daleko od osad, możliwie jednakowo odległy od ludzi */
function shoreSpot(s: GameState): [number, number] | null {
  const { w, h, terrain } = s.map;
  const humans = humanIds(s).map((f) => s.settlements.find((st) => st.faction === f && st.isCapital) ?? s.settlements.find((st) => st.faction === f)).filter((x) => !!x);
  const spots: { x: number; y: number; score: number }[] = [];
  for (let y = 2; y < h - 2; y += 2)
    for (let x = 2; x < w - 2; x += 2) {
      if (!passable(s, x, y)) continue;
      const nearDeep = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inMap(s, x + dx, y + dy) && terrain[(y + dy) * w + x + dx] === T.DEEP);
      if (!nearDeep) continue;
      let closest = Infinity;
      for (const st of s.settlements) closest = Math.min(closest, dist(st.x, st.y, x, y));
      if (closest < 12) continue;
      const ds = humans.map((st) => dist(st.x, st.y, x, y));
      const fair = ds.length > 1 ? Math.max(...ds) - Math.min(...ds) : 0;
      const reach = ds.length ? Math.min(...ds) : 0;
      // uczciwie (podobna odległość) i nie na końcu świata
      const score = fair * 2 + Math.abs(reach - 24);
      spots.push({ x, y, score });
    }
  if (!spots.length) return null;
  // nie zawsze ten sam brzeg: losowo spośród miejsc niewiele gorszych od najlepszego, z dala od poprzedniego
  const top = Math.min(...spots.map((p) => p.score));
  const last = s.flags.leviathanX !== undefined ? [s.flags.leviathanX, s.flags.leviathanY] : null;
  let near = spots.filter((p) => p.score <= top + 6 && (!last || dist(p.x, p.y, last[0], last[1]) > 10));
  if (!near.length) near = spots.filter((p) => p.score <= top + 6);
  const pick = near[Math.floor(rand(s) * near.length)];
  s.flags.leviathanX = pick.x;
  s.flags.leviathanY = pick.y;
  return [pick.x, pick.y];
}

function direction(dx: number, dy: number): string {
  const a = (Math.atan2(dy, dx) * 180) / Math.PI;
  const names = ['na wschód', 'na południowy wschód', 'na południe', 'na południowy zachód', 'na zachód', 'na północny zachód', 'na północ', 'na północny wschód'];
  return names[(Math.round(a / 45) + 8) % 8];
}

/** nagroda za ostatni cios; w światach z życiem między osadami według udziału w ranach */
export function slayLeviathan(s: GameState, killer: FactionId | null): void {
  leaveCarcass(s);
  // bez zapisanych ran (np. zabity zaklęciem) nagroda zostaje przy ostatnim ciosie
  if (wildlifeOn(s) && s.factions.some((f) => (s.flags[`levHit${f.id}`] ?? 0) > 0)) {
    shareSpoils(s);
    return;
  }
  clearHits(s);
  if (killer === null || killer < 0 || killer === BEAST_FACTION || !s.factions[killer]) {
    chronicleEvent(s, 'Lewiatan Mgły ginie.');
    return;
  }
  const f = s.factions[killer];
  f.res.ess += LEVIATHAN_REWARD;
  const first = !f.discoveries.includes('scale');
  if (first) f.discoveries.push('scale');
  chronicleEvent(s, `${says(s, killer, 'pokonuje', 'pokonują')} Lewiatana Mgły.`, killer);
  for (const h of humanIds(s))
    log(s, h === killer ? `Pokonujesz Lewiatana Mgły! +${LEVIATHAN_REWARD} Esencji${first ? ' i Łuska Lewiatana: twoje wojska zadają o 10% większe obrażenia' : ''}.` : `${says(s, killer, 'pokonuje', 'pokonują')} Lewiatana Mgły i zabiera jego łuskę.`, h === killer ? 'good' : 'war', undefined, undefined, true, [h]);
}

/** Łup według ran: Łuskę dostaje ten, kto zadał najwięcej, Esencję dzielą ci, którzy zadali co najmniej piątą część. */
function shareSpoils(s: GameState): void {
  const hits = s.factions.map((f) => [f.id, s.flags[`levHit${f.id}`] ?? 0] as const).filter(([, v]) => v > 0);
  clearHits(s);
  const total = hits.reduce((a, [, v]) => a + v, 0);
  const shares = hits.filter(([, v]) => v / total >= SHARE_MIN);
  if (!shares.length) {
    chronicleEvent(s, 'Lewiatan Mgły ginie.');
    return;
  }
  const sum = shares.reduce((a, [, v]) => a + v, 0);
  const top = shares.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  const first = !s.factions[top].discoveries.includes('scale');
  if (first) s.factions[top].discoveries.push('scale');
  const got = new Map<number, number>();
  for (const [f, v] of shares) {
    const ess = Math.round(LEVIATHAN_REWARD * v / sum);
    s.factions[f].res.ess += ess;
    got.set(f, ess);
  }
  chronicleEvent(s, `${says(s, top, 'pokonuje', 'pokonują')} Lewiatana Mgły.`, top);
  for (const h of humanIds(s)) {
    const mine = got.get(h);
    const text = mine !== undefined
      ? `Lewiatan Mgły pada! Twój udział w walce: +${mine} Esencji${h === top ? (first ? ' i Łuska Lewiatana: twoje wojska zadają o 10% większe obrażenia' : '. Łuskę masz już od poprzedniego') : `. Łuskę zabierają: ${s.factions[top].name}`}.`
      : `Lewiatan Mgły pada. Łuskę zabierają: ${s.factions[top].name}.`;
    log(s, text, mine !== undefined ? 'good' : 'war', undefined, undefined, true, [h]);
  }
}

/** po pokonanym Lewiatanie zostaje truchło: nowe miejsce do zbadania, o które można się ścigać */
function leaveCarcass(s: GameState): void {
  const lv = s.units.find((u) => u.type === LEVIATHAN && u.hp <= 0);
  if (!lv) return;
  const cx = Math.floor(lv.x);
  const cy = Math.floor(lv.y);
  for (let r = 0; r <= 4; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (!inMap(s, x, y) || !passable(s, x, y) || buildingAt(s, x, y) || s.sites.some((o) => dist(o.x, o.y, x, y) < 2)) continue;
        s.sites.push({ id: newId(s), type: 'carcass', x, y, visited: false, data: {}, hp: 0 });
        rebuildIndex(s);
        for (const f of humanIds(s))
          if (exploredFor(s, f)[idx(s, x, y)]) log(s, 'Truchło Lewiatana zostaje na brzegu. Kto pierwszy do niego dotrze, zabierze, co zostało.', 'discovery', x, y, false, [f]);
        return;
      }
}
