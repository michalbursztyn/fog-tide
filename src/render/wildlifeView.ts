// Życie między osadami na mapie: wybór klatki stworzenia, wygląd legowiska według stanu i kręgi
// legowisk przy zaznaczeniu. Czyta wyłącznie widok gracza (w multiplayerze: projekcję serwera).
import type Phaser from 'phaser';
import { BEAST_FACTION } from '../content/factions';
import { PACK, NEST, SNARE_RULES, HERD, TRACKER, TROLL as TROLL_RULES, TREANT as TREANT_RULES } from '../content/wildlife';
import { holderOf } from '../sim/resonance';
import type { GameState, Site, Unit } from '../sim/types';
import { nosedOut } from '../sim/vision';
import { AMBER, AUROCHS, CRAG, DEN, GROVE, HOUND, isLair, LAIR_BROKEN, LAIR_EMPTY, LAIR_OCCUPIED, LAIR_SERVING, PALEHORN, PASTURE, SNARE, TREANT, TROLL } from '../sim/wildlife/state';
import type { LairLook } from './lairArt';
import type { WildPose } from './wildlifeArt';

const TS = 32;

/** klatka stworzenia: stan z symulacji, cios tuż po uderzeniu, bieg na przemian dwoma krokami */
export function wildPose(u: Unit, moving: boolean, stamp: number, strikeUntil: number): WildPose {
  const m = u.wild?.mode;
  if (m === 'buried') return 'buried';
  if (m === 'rise') return 'rise';
  if (u.type === TREANT) {
    // drzewiec wpuszcza albo wyrywa korzenie; śpiący w gaju ma zamknięte oczy, zakorzeniony patrzy
    if (m === 'rooting' || m === 'uproot') return 'dig';
    if (stamp < strikeUntil) return 'strike';
    if (m === 'rooted') return u.faction === BEAST_FACTION ? 'sleep' : 'root';
    if (m === 'guard') return 'root';
  }
  if (stamp < strikeUntil) return 'strike';
  // troll broniący Głazowiska unosi głaz i ryczy
  const angry = m === 'rage' || (u.type === TROLL && m === 'guard');
  const fast = m === 'flee' || m === 'hunt' || angry;
  const odd = Math.floor(stamp / (fast ? 120 : 190) + u.id * 0.37) % 2 === 1;
  if (angry) return odd && moving ? 'rage2' : 'rage';
  if (moving) return odd ? 'step2' : 'step';
  if (m === 'rest') return 'rest';
  // pasące się zwierzęta częściej trzymają łeb przy ziemi, co jakiś czas go unoszą
  if (m === 'graze' && (u.type === PALEHORN || u.type === AUROCHS)) return Math.floor(stamp / 2300 + u.id * 0.71) % 3 ? 'graze' : 'idle';
  return 'idle';
}

/** wygląd legowiska: puste i przejęte zmieniają rysunek, sidła matowieją i pękają */
export function lairLook(site: Site): LairLook {
  const ls = site.data.ls ?? 0;
  if (site.type === SNARE) return ls === LAIR_BROKEN ? 'broken' : site.data.n === 0 ? 'empty' : 'live';
  // Głazowisko z trollem na służbie ma zapłatę na kamieniu; Gaj po przebudzeniu drzewca to dół po korzeniach
  if (site.type === CRAG) return ls === LAIR_SERVING ? 'kept' : ls === LAIR_EMPTY ? 'empty' : 'live';
  if (site.type === GROVE) return ls === LAIR_EMPTY ? 'empty' : 'live';
  const held = holderOf(site) >= 0;
  if (ls === LAIR_EMPTY) return held ? 'kept' : 'empty';
  return site.type === PASTURE && held ? 'kept' : 'live';
}

/** klucz tekstury miejsca albo null, gdy to nie legowisko */
export function lairTextureKey(site: Site): string | null {
  if (!isLair(site)) return null;
  const look = lairLook(site);
  return look === 'live' ? `site_${site.type}` : `site_${site.type}_${look}`;
}

/** Krąg legowiska przy zaznaczeniu: gdzie mieszkańcy bronią się zawsze, a dla nory także zasięg łowów. */
export function drawLairRings(g: Phaser.GameObjects.Graphics, site: Site, now: number): void {
  if (!isLair(site)) return;
  const cx = site.x * TS + 16, cy = site.y * TS + 16;
  const live = lairLook(site) === 'live';
  const dashed = (r: number, col: number, a: number) => {
    const n = Math.max(24, Math.round(r / 5));
    for (let k = 0; k < n; k += 2) {
      const a0 = (k / n) * Math.PI * 2 + now * 0.05, a1 = ((k + 1) / n) * Math.PI * 2 + now * 0.05;
      g.lineStyle(1.5, col, a).beginPath().arc(cx, cy, r, a0, a1).strokePath();
    }
  };
  if (site.type === DEN) {
    if (live) dashed(PACK.huntR * TS, 0xd9a15a, 0.35);
    g.lineStyle(2, live ? 0xe07a5a : 0x97ac9b, 0.6).strokeCircle(cx, cy, PACK.denR * TS);
  } else if (site.type === AMBER) {
    g.lineStyle(2, live ? 0xe0a84a : 0x97ac9b, 0.6).strokeCircle(cx, cy, NEST.ringR * TS);
  } else if (site.type === PASTURE) {
    g.lineStyle(1.5, 0xbad09a, 0.5).strokeCircle(cx, cy, HERD.pastureR * TS);
  } else if (site.type === SNARE && live) {
    dashed(SNARE_RULES.leash * TS, 0x9fd6d0, 0.45);
  } else if (site.type === CRAG) {
    // krąg, w który nie wchodzi się dużym oddziałem, i smycz, na której troll goni intruzów
    if ((site.data.ls ?? LAIR_OCCUPIED) === LAIR_OCCUPIED) dashed(TROLL_RULES.leash * TS, 0xd9a15a, 0.3);
    g.lineStyle(2, live ? 0xe07a5a : 0x97ac9b, 0.6).strokeCircle(cx, cy, TROLL_RULES.ringR * TS);
  } else if (site.type === GROVE && live) {
    // siekiery w tym kręgu (obóz drwali, tartak) nie pozwolą obudzić drzewca
    dashed(TREANT_RULES.cutR * TS, 0xb08a5a, 0.35);
    g.lineStyle(1.5, 0x9fc27a, 0.55).strokeCircle(cx, cy, TREANT_RULES.tangleR * TS);
  }
}

/**
 * Zmysły i zasięgi stworzeń na mapie, wyłącznie z widoku gracza: węch zaznaczonego własnego ogara,
 * znacznik nad tym, kogo zdradził węch, i krąg splątanych korzeni wokół zakorzenionego albo
 * rozgniewanego drzewca (własnego jaśniej, cudzego na czerwono). `at` zwraca pozycję widocznej postaci.
 */
export function drawWildSense(g: Phaser.GameObjects.Graphics, s: GameState, now: number, at: (u: Unit) => { x: number; y: number } | null, picked: ReadonlySet<number>): void {
  let nose = false;
  for (const u of s.units) {
    if (u.hp <= 0) continue;
    if (u.type === HOUND && u.faction === 0) {
      nose = true;
      if (!picked.has(u.id)) continue;
      const p = at(u);
      if (!p) continue;
      const r = TRACKER.scent * TS, n = 36;
      for (let k = 0; k < n; k += 2) {
        const a0 = (k / n) * Math.PI * 2 - now * 0.08, a1 = ((k + 1) / n) * Math.PI * 2 - now * 0.08;
        g.lineStyle(1.5, 0xe6b25a, 0.45).beginPath().arc(p.x, p.y, r, a0, a1).strokePath();
      }
    } else if (u.type === TREANT && (u.wild?.mode === 'guard' || (u.wild?.mode === 'rooted' && u.faction !== BEAST_FACTION))) {
      const p = at(u);
      if (!p) continue;
      const own = u.faction === 0;
      const col = own ? 0x9fc27a : 0xd0785a;
      g.fillStyle(col, 0.05).fillCircle(p.x, p.y + 4, TREANT_RULES.tangleR * TS);
      g.lineStyle(1.5, col, picked.has(u.id) ? 0.7 : 0.3).strokeCircle(p.x, p.y + 4, TREANT_RULES.tangleR * TS);
    }
  }
  if (!nose) return;
  // wytropieni: znak nad głową tych, których widać tylko dzięki węchowi
  const pulse = 0.6 + 0.3 * Math.sin(now * 5);
  for (const u of s.units) {
    if (u.faction === 0 || !nosedOut(s, u, 0)) continue;
    const p = at(u);
    if (!p) continue;
    const y = p.y - 18;
    g.fillStyle(0xe6b25a, pulse).fillTriangle(p.x - 4, y - 5, p.x + 4, y - 5, p.x, y);
    g.lineStyle(1, 0x2a2018, 0.8).strokeTriangle(p.x - 4, y - 5, p.x + 4, y - 5, p.x, y);
  }
}

/** zapowiedź Lewiatana: wzburzona głębia przy brzegu, z którego się wynurzy */
export function drawLeviathanOmen(g: Phaser.GameObjects.Graphics, s: GameState, now: number): void {
  const x = s.flags.levOmenX, y = s.flags.levOmenY;
  if (x === undefined || y === undefined) return;
  const cx = x * TS + 16, cy = y * TS + 16;
  for (let k = 0; k < 3; k++) {
    const p = (now * 0.35 + k / 3) % 1;
    g.lineStyle(2, 0x9fc8dc, 0.55 * (1 - p)).strokeEllipse(cx, cy, 40 + p * 150, 18 + p * 64);
  }
  g.fillStyle(0x1d2a33, 0.35).fillEllipse(cx, cy, 36, 14);
}
