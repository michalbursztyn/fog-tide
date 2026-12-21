// Wspólna sceneria pomiarów dużych bitew (Node i przeglądarka przez serwer).
// Dostaje moduły gry z zewnątrz, więc działa również na starszej wersji kodu.
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface BattleModules {
  createWorld: any;
  createSettlement: any;
  spawnUnit: any;
  prime: any;
  orderUnit: any;
  world: any;
  flagsFor: any;
  T: any;
  BUILDINGS: any;
}

export const SIDE_A = 0;
export const SIDE_B = 4;

/**
 * Późna wojna: dwie Warownie z dwoma szeregami wież, dwie armie po `size` jednostek
 * idą na siebie przez łąki, a środkiem biegnie pas boru i wzgórz (prawdziwe szukanie dróg).
 */
export function makeBattle(m: BattleModules, size: number, seed = 1201, opts: { towns?: number } = {}): any {
  const s = m.createWorld(seed, 0.85, { names: ['A', 'B'], aiCount: 0 });
  const { w, h } = s.map;
  for (let i = 0; i < w * h; i++) {
    const x = i % w;
    const y = Math.floor(i / w);
    const band = Math.abs(x - w / 2) < 6 && y % 13 < 9;
    s.map.terrain[i] = band ? (y % 26 < 13 ? m.T.FOREST : m.T.HILLS) : m.T.MEADOW;
    s.map.elev[i] = 0.6;
    s.map.silt[i] = 0;
    s.map.creep[i] = -1;
    s.map.cut[i] = 0;
  }
  s.units = [];
  s.buildings = [];
  s.settlements = [];
  s.sites = [];
  s.events = [];
  for (const f of s.factions) {
    if (f.ai) f.ai = null;
    f.res = { food: 9000, mat: 9000, ess: 9000 };
  }
  for (const f of s.multiplayer.humans) Object.assign(m.flagsFor(s, f), { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9 });
  Object.assign(s.flags, { nextCalm: 1e9, nextGlassRain: 1e9, nextCaravan: 1e9, nextEclipse: 1e9 });
  for (const p of Object.values<any>(s.multiplayer.players)) p.explored.fill(1);
  s.tide.level = 0.2;
  s.tide.peaks = s.tide.peaks.map(() => 0.25);
  const cy = Math.floor(h / 2);
  const bases = [
    { f: SIDE_A, x: 12, dir: 1, units: ['warden', 'slinger', 'warden', 'slinger', 'rider', 'herbalist'] },
    { f: SIDE_B, x: w - 13, dir: -1, units: ['warden', 'slinger', 'slinger', 'warden', 'rider', 'horn'] },
  ];
  for (const b of bases) {
    const st = m.createSettlement(s, b.f, b.x, cy, true);
    st.pop = 40;
    st.level = 3;
    st.spec = 'fortress';
    for (let r = 0; r < 2; r++)
      for (let y = cy - 8; y <= cy + 8; y += 2)
        s.buildings.push({ id: m.world.newId(s), type: 'tower', faction: b.f, settlementId: st.id, x: b.x + b.dir * (5 + r * 2), y: y + r, progress: 1, workers: 0, hp: m.BUILDINGS.tower.hp, cooldown: 0, lastAttacked: -99 });
  }
  // późna gra: zaplecze z osadami, zabudową i wieżami po obu stronach (jak w zapisach partii)
  const towns = opts.towns ?? 0;
  const kinds = ['huts', 'huts', 'huts', 'huts', 'farm', 'farm', 'farm', 'lumber', 'condenser', 'barracks', 'shrine', 'huts'];
  for (const b of bases)
    for (let t = 0; t < towns; t++) {
      const tx = b.x + b.dir * (t % 2 ? -6 : 1) + (t % 2 ? 0 : 0);
      const ty = 6 + Math.floor(t / 2) * 13;
      if (Math.abs(ty - cy) < 7 || ty > h - 6) continue;
      const st = m.createSettlement(s, b.f, Math.max(3, Math.min(w - 4, tx)), ty, false);
      st.pop = 30;
      st.level = 2;
      st.spec = s.flags.works ? ['granary', 'forge', 'port'][t % 3] : 'granary';
      let k = 0;
      for (let dy = -3; dy <= 3; dy++)
        for (let dx = -3; dx <= 3; dx++) {
          if ((dx === 0 && dy === 0) || (dx + dy) % 2) continue;
          const x = st.x + dx;
          const y = st.y + dy;
          const ring = Math.max(Math.abs(dx), Math.abs(dy)) === 3;
          const type = ring ? 'tower' : kinds[k++ % kinds.length];
          s.buildings.push({ id: m.world.newId(s), type, faction: b.f, settlementId: st.id, x, y, progress: 1, workers: m.BUILDINGS[type].workers ?? 0, hp: m.BUILDINGS[type].hp, cooldown: 0, lastAttacked: -99 });
        }
    }
  // Wariant nowej gry: te same miejsca i poziomy po obu stronach porównania.
  // Stan początkowy syntetyczny (bez operatora rozwoju); rozbudowy kończy prawdziwa symulacja.
  if (s.flags.works) {
    let i = 0;
    const specs: Record<string, string> = { farm: 'granary', lumber: 'forge', condenser: 'port' };
    for (const b of s.buildings) if (specs[b.type]) {
      const st = s.settlements.find((st: any) => st.id === b.settlementId);
      b.tier = st.spec === specs[b.type] && i % 2 === 0 ? 3 : 2;
      if (b.tier === 2 && st.spec === specs[b.type] && i % 3 === 0) b.upgrade = { tier: 3, left: 15, total: 35 };
      i++;
    }
  }
  m.world.rebuildIndex(s);
  m.prime(s);
  for (const st of s.settlements) st.garrison = m.world.garrisonMax(s, st);
  for (const b of bases) {
    const other = bases.find((o) => o !== b)!;
    for (let i = 0; i < size; i++) {
      const type = b.units[i % b.units.length];
      const u = m.spawnUnit(s, type, b.f, b.x + b.dir * (9 + (i % 12) * 0.6), cy - 10 + Math.floor(i / 12) * 0.9);
      m.orderUnit(s, u, { kind: 'amove', x: other.x, y: cy });
    }
  }
  s.factions[SIDE_A].discoveries = ['riding', 'herbs'];
  s.factions[SIDE_B].discoveries = ['riding', 'acoustics'];
  m.world.fxQueue.length = 0;
  return s;
}
