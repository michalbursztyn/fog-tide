// Skróty klawiszowe warstwy dowodzenia i grupy kontrolne z paskiem nad panelem zaznaczenia.
// Shift + 4…9 zapisuje grupę, 4…9 ją wybiera (dwa razy: kamera). Klawisze 1–3 to tempo gry (tylko SP, WorldScene).
import { UNITS } from '../content/units';
import { game } from '../game';
import { TILE } from '../render/textures';
import type { WorldScene } from '../render/WorldScene';
import { cmdStop } from '../sim/commands';
import { plural } from '../sim/summary';
import type { GameState, LogKind, Unit } from '../sim/types';
import { derived, unitName } from '../sim/world';
import type { Alerts } from './alerts';
import type { CommandDock } from './command/dock';
import { modalOpen } from './modal';

const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** opis skrótów do pomocy i dymków */
export const SHORTCUTS: [string, string][] = [
  ['Q', 'zaznacz całą armię bez zwiadowców (dwa razy: kamera)'],
  ['E', 'zaznacz armię widoczną na ekranie (bez zwiadowców)'],
  ['C', 'kolejny bezczynny cywil (osadnicy, zielarki)'],
  ['X', 'stop dla zaznaczonych'],
  ['Z', 'skok do alarmu (kolejne naciśnięcia: następne)'],
  ['J', 'Dowództwo: wojska'],
  ['R', 'Dowództwo: pobór, plan armii państwa'],
  ['Shift + 4…9', 'zapisz grupę'],
  ['4…9', 'wybierz grupę (dwa razy: kamera)'],
];

export const isSoldier = (u: Unit) => !UNITS[u.type].tags.includes('civil') && u.hp > 0;
/** wojsko liniowe: bez cywilów i zwiadowców (do zaznaczania całej armii) */
const isLine = (u: Unit) => isSoldier(u) && !UNITS[u.type].lookout;

export class Hotkeys {
  groups: Record<number, number[]> = {};
  private last = { key: '', t: 0 };
  private idle = 0;
  private bar: HTMLDivElement;
  private stateRef: GameState | null = null;

  constructor(
    root: HTMLElement,
    private scene: WorldScene,
    private alerts: Alerts,
    private dock: CommandDock,
    private sprite: (type: string) => string,
    private toast: (text: string, tone: LogKind) => void,
    private screen: (kind: 'discoveries' | 'diplomacy') => void = () => {},
  ) {
    this.bar = document.createElement('div');
    this.bar.className = 'groupbar';
    root.appendChild(this.bar);
    this.bar.addEventListener('pointerdown', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-group]');
      if (!el || e.button !== 0) return;
      this.pickGroup(Number(el.dataset.group));
      e.stopPropagation();
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  private onKey(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return;
    const s = game.state;
    if (!s || modalOpen()) return;
    if (s.outcome && e.code === 'KeyX') return;
    const gm = /^Digit([4-9])$/.exec(e.code);
    if (gm) {
      const n = Number(gm[1]);
      if (e.shiftKey) {
        this.groups[n] = [...game.selection.units];
        const c = this.groups[n].length;
        this.toast(c ? `Grupa ${n}: ${c} ${plural(c, 'jednostka', 'jednostki', 'jednostek')}` : `Grupa ${n} wyczyszczona`, 'info');
      } else this.pickGroup(n);
      e.preventDefault();
      return;
    }
    if (e.repeat) return;
    switch (e.code) {
      case 'KeyQ': {
        const ids = s.units.filter((u) => u.faction === 0 && isLine(u)).map((u) => u.id);
        if (!ids.length) return void this.toast('Nie masz wojska', 'info');
        if (this.twice('Q')) this.focusUnits(s, ids);
        game.select({ units: ids });
        break;
      }
      case 'KeyE': {
        const v = this.scene.getCameraRect();
        const ids = s.units
          
          .filter((u) => u.faction === 0 && isLine(u) && u.x * TILE >= v.x && u.x * TILE <= v.right && u.y * TILE >= v.y && u.y * TILE <= v.bottom)
          .map((u) => u.id);
        if (ids.length) game.select({ units: ids });
        else this.toast('Na ekranie nie ma twojego wojska', 'info');
        break;
      }
      case 'KeyC': {
        const idle = s.units.filter((u) => u.faction === 0 && u.hp > 0 && UNITS[u.type].tags.includes('civil') && !u.order);
        if (!idle.length) return void this.toast('Brak bezczynnych cywilów', 'info');
        const u = idle[this.idle++ % idle.length];
        game.select({ units: [u.id] });
        game.focus(u.x, u.y);
        break;
      }
      case 'KeyX': {
        const d = derived(s);
        const units = game.selection.units.map((id) => d.byId.get(id) as Unit).filter(Boolean);
        if (units.length) cmdStop(s, units);
        break;
      }
      case 'KeyZ':
        if (!this.alerts.jump()) this.toast('Brak alarmów', 'info');
        break;
      case 'KeyJ':
        this.dock.toggle('forces');
        break;
      case 'KeyR':
        this.dock.toggle('levy');
        break;
      case 'KeyO':
        this.screen('discoveries');
        break;
      case 'KeyK':
        this.screen('diplomacy');
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  /** drugie naciśnięcie tego samego klawisza w krótkim czasie */
  private twice(key: string): boolean {
    const now = performance.now();
    const hit = this.last.key === key && now - this.last.t < 400;
    this.last = { key, t: now };
    return hit;
  }

  private focusUnits(s: GameState, ids: number[]): void {
    const d = derived(s);
    const u = d.byId.get(ids[0]) as Unit | undefined;
    if (u) game.focus(u.x, u.y);
  }

  private pickGroup(n: number): void {
    const s = game.state;
    if (!s) return;
    const d = derived(s);
    const ids = (this.groups[n] ?? []).filter((id) => d.byId.has(id));
    this.groups[n] = ids;
    if (!ids.length) return;
    if (this.twice(`g${n}`)) this.focusUnits(s, ids);
    game.select({ units: ids });
  }

  /** pasek grup nad panelem zaznaczenia */
  render(s: GameState, selHeight: number): void {
    if (this.stateRef !== s) {
      // nowa lub wczytana partia: identyfikatory jednostek znaczą co innego
      this.groups = {};
      this.stateRef = s;
    }
    const d = derived(s);
    const sel = new Set(game.selection.units);
    const chips: string[] = [];
    for (let n = 4; n <= 9; n++) {
      const units = (this.groups[n] ?? []).map((id) => d.byId.get(id) as Unit | undefined).filter((u): u is Unit => !!u && u.hp > 0);
      if (!units.length) continue;
      const types = new Map<string, number>();
      let hp = 0;
      let max = 0;
      for (const u of units) {
        types.set(u.type, (types.get(u.type) ?? 0) + 1);
        hp += u.hp;
        max += UNITS[u.type].hp;
      }
      const top = [...types].sort((a, b) => b[1] - a[1])[0][0];
      const on = units.every((u) => sel.has(u.id)) && units.length === sel.size;
      const tip = `Grupa ${n}\n${[...types].map(([t, c]) => `${s ? unitName(s, 0, t) : UNITS[t].name} ×${c}`).join(', ')}\nZdrowie ${Math.round((hp / max) * 100)}%. Klawisz ${n} wybiera, dwa razy przesuwa kamerę.`;
      chips.push(
        `<button class="btn grp p ${on ? 'on' : ''}" data-group="${n}" data-tip="${esc(tip)}"><span class="kbd">${n}</span>${this.sprite(top)}<span class="num">${units.length}</span><i class="gh" style="width:${Math.round((hp / max) * 100)}%"></i></button>`,
      );
    }
    this.bar.style.bottom = `${selHeight + 18}px`;
    put(this.bar, chips.join(''));
  }
}

function put(node: HTMLElement, html: string): void {
  if ((node as HTMLElement & { _h?: string })._h === html) return;
  (node as HTMLElement & { _h?: string })._h = html;
  node.innerHTML = html;
}
