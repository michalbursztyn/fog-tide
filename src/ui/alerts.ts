// Czytelne alarmy: kto atakuje, gdzie i jak dużymi siłami. Zagrożenia zbieramy z tego, co gracz
// naprawdę widzi (ostatni atak na osady i budowle, spadek zdrowia własnych jednostek, wrogowie
// w zasięgu wzroku), grupujemy po miejscu i pokazujemy na liście, przy krawędzi ekranu i na minimapie.
import { BEAST_FACTION } from '../content/factions';
import { UNITS } from '../content/units';
import { game } from '../game';
import type { WorldScene } from '../render/WorldScene';
import type { GameState, LogKind } from '../sim/types';
import { plural } from '../sim/summary';
import { unitSeen } from '../sim/vision';
import { dist, fdef, flooded, formatTime, hostile } from '../sim/world';

export type ThreatKind = 'settlement' | 'building' | 'army' | 'mist';

export interface Threat {
  id: number;
  kind: ThreatKind;
  x: number;
  y: number;
  /** nazwa pobliskiej osady gracza (albo null: w polu) */
  place: string | null;
  /** frakcja napastnika, jeśli wiadomo */
  attacker: number | null;
  /** widoczni wrogowie w pobliżu */
  enemies: number;
  /** ile własnych jednostek dotyczy (walka, mgła) */
  mine: number;
  first: number;
  last: number;
}

const MERGE = 10;
const HOLD = 15;
const NEAR = 8;
import { esc, ico } from './kit/html';

export class Alerts {
  threats: Threat[] = [];
  private hp = new Map<number, number>();
  private nextId = 1;
  private cycle = 0;
  private lastToast = -99;
  private stateRef: GameState | null = null;
  private list: HTMLDivElement;

  constructor(
    root: HTMLElement,
    private edge: HTMLElement,
    private scene: WorldScene,
    private toast: (text: string, tone: LogKind) => void,
  ) {
    this.list = document.createElement('div');
    this.list.className = 'threats';
    root.appendChild(this.list);
    this.list.addEventListener('pointerdown', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-threat]');
      if (!el || e.button !== 0) return;
      const t = this.threats.find((x) => x.id === Number(el.dataset.threat));
      if (t) game.focus(t.x, t.y);
      e.stopPropagation();
    });
  }

  /** zbiera zagrożenia z bieżącego stanu (co odświeżenie interfejsu) */
  update(s: GameState): void {
    if (this.stateRef !== s) {
      // nowa partia albo wczytany zapis
      this.stateRef = s;
      this.threats = [];
      this.hp.clear();
    }
    const now = s.time;
    const hits: { x: number; y: number; kind: ThreatKind; attacker: number | null; unit?: boolean }[] = [];
    for (const st of s.settlements)
      if (st.faction === 0 && now - st.lastAttacked < 1.5) hits.push({ x: st.x + 0.5, y: st.y + 0.5, kind: 'settlement', attacker: st.lastAttacker >= 0 ? st.lastAttacker : null });
    for (const b of s.buildings) if (b.faction === 0 && now - b.lastAttacked < 1.5) hits.push({ x: b.x + 0.5, y: b.y + 0.5, kind: 'building', attacker: null });
    const seen = new Set<number>();
    for (const u of s.units) {
      if (u.faction !== 0) continue;
      seen.add(u.id);
      const before = this.hp.get(u.id);
      this.hp.set(u.id, u.hp);
      if (before === undefined || u.hp >= before - 0.01) continue;
      const enemies = this.enemiesNear(s, u.x, u.y, 6);
      if (enemies.count) hits.push({ x: u.x, y: u.y, kind: 'army', attacker: enemies.main, unit: true });
      else if (flooded(s, Math.floor(u.x), Math.floor(u.y))) hits.push({ x: u.x, y: u.y, kind: 'mist', attacker: null, unit: true });
    }
    for (const id of this.hp.keys()) if (!seen.has(id)) this.hp.delete(id);

    // łączenie trafień w zagrożenia według miejsca; osada ma pierwszeństwo jako punkt odniesienia
    const counted = new Map<Threat, number>();
    for (const h of hits) {
      const war = h.kind !== 'mist';
      let t = this.threats.find((x) => (x.kind === 'mist') === !war && now - x.last < HOLD && dist(x.x, x.y, h.x, h.y) < MERGE);
      if (!t) {
        t = { id: this.nextId++, kind: h.kind, x: h.x, y: h.y, place: null, attacker: h.attacker, enemies: 0, mine: 0, first: now, last: now };
        this.threats.push(t);
        this.announce(s, t);
      }
      t.last = now;
      if (rank(h.kind) > rank(t.kind)) (t.kind = h.kind), (t.x = h.x), (t.y = h.y);
      if (h.attacker !== null) t.attacker = h.attacker;
      if (h.unit) counted.set(t, (counted.get(t) ?? 0) + 1);
    }
    for (const [t, n] of counted) t.mine = n;
    this.threats = this.threats.filter((t) => now - t.last < HOLD && now >= t.first);
    for (const t of this.threats) {
      t.place = this.placeName(s, t.x, t.y);
      if (t.kind !== 'mist') {
        const e = this.enemiesNear(s, t.x, t.y, NEAR);
        t.enemies = e.count;
        if (e.main !== null && t.attacker === null) t.attacker = e.main;
      }
    }
    this.threats.sort((a, b) => b.last - a.last);
  }

  /** widoczni wrogowie (frakcje w stanie wojny i bestie) w promieniu */
  private enemiesNear(s: GameState, x: number, y: number, r: number): { count: number; main: number | null } {
    const by = new Map<number, number>();
    let count = 0;
    for (const u of s.units) {
      if (u.faction === 0 || !hostile(s, 0, u.faction) || UNITS[u.type].tags.includes('civil')) continue;
      if (dist(u.x, u.y, x, y) > r || !unitSeen(s, u)) continue;
      count++;
      by.set(u.faction, (by.get(u.faction) ?? 0) + 1);
    }
    let main: number | null = null;
    for (const [f, n] of by) if (main === null || n > by.get(main)!) main = f;
    return { count, main };
  }

  private placeName(s: GameState, x: number, y: number): string | null {
    let best: string | null = null;
    let bd = NEAR;
    for (const st of s.settlements) {
      if (st.faction !== 0) continue;
      const d = dist(st.x + 0.5, st.y + 0.5, x, y);
      if (d < bd) (bd = d), (best = st.name);
    }
    return best;
  }

  /** krótki komunikat o nowej walce poza ekranem (osady ogłasza już kronika) */
  private announce(s: GameState, t: Threat): void {
    if (t.kind !== 'army' || this.onScreen(t.x, t.y) || s.time - this.lastToast < 20) return;
    this.lastToast = s.time;
    this.toast(`Twoje wojsko walczy ${t.place ? `przy osadzie ${t.place}` : 'w polu'}. Z: skok do alarmu`, 'bad');
  }

  private onScreen(x: number, y: number): boolean {
    const p = this.scene.worldToScreen(x, y);
    return p.x > 60 && p.x < window.innerWidth - 60 && p.y > 60 && p.y < window.innerHeight - 60;
  }

  title(s: GameState, t: Threat): string {
    const where = t.place ? (t.kind === 'settlement' ? `osadę ${t.place}` : `przy osadzie ${t.place}`) : 'w polu';
    switch (t.kind) {
      case 'settlement':
        return `Atak na ${where}`;
      case 'building':
        return `Atak na budowle ${where}`;
      case 'army':
        return `Walka ${where}`;
      case 'mist':
        return t.mine ? `Mgła rani ${t.mine} ${plural(t.mine, 'jednostkę', 'jednostki', 'jednostek')} ${where}` : `Mgła rani jednostki ${where}`;
    }
    return '';
  }

  private who(s: GameState, t: Threat): string {
    if (t.kind === 'mist') return 'wyprowadź je na wyższy teren';
    const name = t.attacker === null ? '' : t.attacker === BEAST_FACTION ? 'Mgławce' : s.factions[t.attacker]?.name ?? '';
    const n = t.enemies ? `widać ${t.enemies} ${t.enemies === 1 ? 'wroga' : 'wrogów'}` : 'wróg poza zasięgiem wzroku';
    return name ? `${name} · ${n}` : n;
  }

  /** lista alarmów przy minimapie i strzałki przy krawędzi ekranu */
  render(s: GameState, miniHeight: number): void {
    const now = s.time;
    this.list.style.bottom = `${miniHeight + 18}px`;
    put(
      this.list,
      this.threats
        .slice(0, 4)
        .map((t) => {
          const css = t.kind === 'mist' ? 'var(--mist)' : t.attacker !== null && s.factions[t.attacker] ? fdef(s, t.attacker).css : 'var(--bad)';
          const fresh = now - t.last < 2.5 ? 'hot' : '';
          return `<div class="threat p ${t.kind} ${fresh}" data-threat="${t.id}" style="--who:${css}" data-tip="${esc(`${this.title(s, t)}\nTrwa od ${formatTime(Math.max(0, now - t.first))}. Kliknij albo naciśnij Z, aby tam spojrzeć.`)}">${ico(t.kind === 'mist' ? 'mist' : t.kind === 'army' ? 'swords' : 'warn')}<span class="th-tx"><b>${esc(this.title(s, t))}</b><small>${esc(this.who(s, t))}</small></span></div>`;
        })
        .join(''),
    );
    const W = window.innerWidth;
    const H = window.innerHeight;
    const parts: string[] = [];
    for (const t of this.threats) {
      if (t.kind === 'mist' || now - t.last > 8 || this.onScreen(t.x, t.y)) continue;
      const p = this.scene.worldToScreen(t.x, t.y);
      const cx = W / 2;
      const cy = H / 2;
      const ang = Math.atan2(p.y - cy, p.x - cx);
      const k = Math.min((W / 2 - 70) / Math.abs(Math.cos(ang) || 1e-6), (H / 2 - 90) / Math.abs(Math.sin(ang) || 1e-6));
      const x = Math.max(360, Math.min(W - 290, cx + Math.cos(ang) * k));
      const y = Math.max(120, Math.min(H - 150, cy + Math.sin(ang) * k));
      const label = t.place ?? (t.kind === 'army' ? 'walka' : 'atak');
      parts.push(`<div class="alert p" data-act="focus" data-x="${t.x}" data-y="${t.y}" style="left:${x}px;top:${y}px" data-tip="${esc(`${this.title(s, t)}\n${this.who(s, t)}`)}"><span class="arrow" style="transform:rotate(${ang}rad)">→</span><b>${esc(label)}</b></div>`);
    }
    put(this.edge, parts.join(''));
  }

  /** punkty na minimapę: pulsujące kręgi w miejscach alarmów */
  pings(s: GameState): { x: number; y: number; css: string; fresh: boolean }[] {
    return this.threats.map((t) => ({
      x: t.x,
      y: t.y,
      css: t.kind === 'mist' ? '#9fe8ff' : '#ff6a52',
      fresh: s.time - t.last < 3,
    }));
  }

  /** skok kamery do kolejnego alarmu (od najświeższego) */
  jump(): boolean {
    const war = this.threats.filter((t) => t.kind !== 'mist');
    const list = war.length ? war : this.threats;
    if (!list.length) return false;
    const t = list[this.cycle++ % list.length];
    game.focus(t.x, t.y);
    return true;
  }
}

const rank = (k: ThreatKind) => ({ mist: 0, army: 1, building: 2, settlement: 3 })[k];

function put(node: HTMLElement, html: string): void {
  if ((node as HTMLElement & { _h?: string })._h === html) return;
  (node as HTMLElement & { _h?: string })._h = html;
  node.innerHTML = html;
}
