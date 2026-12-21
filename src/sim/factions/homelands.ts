import { FACTIONS } from '../../content/factions';
import { T } from '../../content/terrain';
import { B, biomeForKind } from '../../content/biomes';
import { valueNoise } from '../noise';
import type { GameState } from '../types';

const grain = (x: number, y: number, seed: number) => {
  let n = Math.imul(x + seed, 374761393) ^ Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

/** zasięg krajobrazu siedziby względem promienia z katalogu frakcji (nowe światy) */
export const HOMELAND_SCALE = 1.3;
/** placówka społeczności niesie własny, mniejszy płat krajobrazu */
export const OUTPOST_SCALE = 0.75;
/** ziemia wokół stolic graczy zostaje zwykłym krajobrazem */
export const HUMAN_CLEARANCE = 10;

/**
 * Stały krajobraz. Nie korzysta z właściciela ani globalnej kolejności losowań.
 * Nowe światy (realm): większy płat o nieregularnym brzegu (niski szum zmienia zasięg o −28%…+27%),
 * z dodatkowymi płatami wokół placówek społeczności. Pole należy do najbliższej siedziby SI.
 * Dawne wywołania bez flagi realm zachowują dawny, okrągły krajobraz.
 */
export function seedHomelands(s: GameState, starts: { x: number; y: number; faction: number }[], outposts: { x: number; y: number; faction: number }[] = []): void {
  const { w, h } = s.map;
  s.map.habitat ??= Array(w * h).fill(-1);
  const wide = !!s.flags.realm;
  for (const home of starts) {
    const homeland = FACTIONS[s.factions[home.faction].defId].homeland;
    if (!homeland) continue;
    const biome = biomeForKind(homeland.kind);
    const r = homeland.radius;
    const blobs = wide
      ? [{ x: home.x, y: home.y, r: r * HOMELAND_SCALE }, ...outposts.filter((o) => o.faction === home.faction).map((o) => ({ x: o.x, y: o.y, r: r * OUTPOST_SCALE }))]
      : [{ x: home.x, y: home.y, r }];
    const reach = (x: number, y: number) => wide ? 0.72 + valueNoise(x / 6, y / 6, s.seed + 911 + home.faction * 131) * 0.55 : 1;
    const span = Math.ceil(Math.max(...blobs.map((b) => b.r)) * 1.3) + 1;
    const x0 = Math.max(0, Math.min(...blobs.map((b) => b.x)) - span), x1 = Math.min(w - 1, Math.max(...blobs.map((b) => b.x)) + span);
    const y0 = Math.max(0, Math.min(...blobs.map((b) => b.y)) - span), y1 = Math.min(h - 1, Math.max(...blobs.map((b) => b.y)) + span);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * w + x, g = grain(x, y, s.seed), k = reach(x, y);
        let d = Infinity, inside = false;
        for (const b of blobs) {
          const db = Math.hypot(x - b.x, y - b.y);
          d = Math.min(d, db);
          if (db <= b.r * k - 1 + g * 2) inside = true;
        }
        if (!inside || s.map.terrain[i] === T.DEEP) continue;
        const own = d;
        if (starts.some(p => p.faction !== home.faction && (!s.factions[p.faction].ai
          ? Math.hypot(p.x - x, p.y - y) < (wide ? HUMAN_CLEARANCE : 8)
          : Math.hypot(p.x - x, p.y - y) < (wide ? own : 5)))) continue;
        s.map.habitat[i] = biome.id;
        // Nowe mapy: duże skupiska przeplatane polanami, bez zmiany wysokości i przejść.
        if ((homeland.kind === 'mycelium'||homeland.kind === 'grove') && d > 2.5 &&
            (s.map.terrain[i] === T.MEADOW || s.map.terrain[i] === T.LOW) &&
            valueNoise(x / 3, y / 3, s.seed + 6173) > .42) s.map.terrain[i] = T.FOREST;
        if (homeland.kind === 'quarry' && d > 3 && g > 0.68 && s.map.terrain[i] === T.MEADOW) {
          s.map.terrain[i] = T.HILLS; s.map.elev[i] = Math.max(0.67, s.map.elev[i]);
        }
      }
    }
  }
}

/** Istniejący Krąg zyskuje miejsce w krajobrazie Grzybni. Nie dodaje kopii ani nowych nagród.
 * Wybór po generowaniu lokacji nie zużywa RNG i nie przestawia pozostałych miejsc. */
export function placeHomelandGrove(s: GameState): void {
  const grove=s.sites.find(site=>site.type==='grove');
  const f=s.factions.find(f=>f.defId==='spore');
  const home=f&&s.settlements.find(st=>st.faction===f.id&&st.isCapital);
  if(!grove||!home)return;
  const candidates:{i:number;score:number}[]=[];
  for(let i=0;i<s.map.terrain.length;i++) {
    if(s.map.habitat?.[i]!==B.MYCELIUM||s.map.terrain[i]===T.MOUNT||s.map.terrain[i]===T.DEEP)continue;
    const x=i%s.map.w,y=Math.floor(i/s.map.w),d=Math.hypot(x-home.x,y-home.y);
    if(d<7||s.settlements.some(st=>Math.hypot(st.x-x,st.y-y)<6)||s.buildings.some(b=>Math.hypot(b.x-x,b.y-y)<3))continue;
    if(s.sites.some(site=>site!==grove&&Math.hypot(site.x-x,site.y-y)<4))continue;
    const humanDistance=Math.min(...s.settlements.filter(st=>!s.factions[st.faction].ai).map(st=>Math.hypot(st.x-x,st.y-y)));
    candidates.push({i,score:humanDistance+Math.abs(d-8.5)*2+grain(x,y,s.seed)*.1});
  }
  candidates.sort((a,b)=>a.score-b.score||a.i-b.i);
  if(!candidates.length)return;
  const i=candidates[0].i;grove.x=i%s.map.w;grove.y=Math.floor(i/s.map.w);
  // Niewielka polana odróżnia lokację z interakcją od zwykłych grzybów w tle.
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++) {
    const x:number=grove.x+dx,y:number=grove.y+dy;if(x<0||y<0||x>=s.map.w||y>=s.map.h)continue;
    const at=y*s.map.w+x;
    if(s.map.habitat?.[at]===B.MYCELIUM&&s.map.terrain[at]!==T.MOUNT&&s.map.terrain[at]!==T.DEEP)s.map.terrain[at]=T.MEADOW;
  }
}
