// Obszar Dowództwa: jeden panel przy prawej krawędzi z zakładkami Wojska (J) i Pobór (R).
// Nagłówek rozdziela liczbę żołnierzy od punktów dowodzenia (wojsko, kolejki, wieże).
import { game } from '../../game';
import { commandBreakdown, commandCap } from '../../sim/specs';
import type { GameState } from '../../sim/types';
import { patchPanel } from '../patch-panel';
import { isSoldier } from '../hotkeys';
import type { UiCtx } from '../context';
import { esc, ico, kbd, num } from '../kit/html';
import { forcesHtml } from './forces';
import { levyHtml } from './levy';

export type CommandTab = 'forces' | 'levy';

export class CommandDock {
  private el: HTMLDivElement;
  private body: HTMLDivElement;
  private shell: HTMLDivElement;
  private open = false;
  tab: CommandTab = 'forces';
  private lastDraw = 0;
  private lastPick = { key: '', t: 0 };
  private rows = new Map<string, number[]>();

  constructor(root: HTMLElement, private ctx: UiCtx) {
    this.el = document.createElement('div');
    this.el.className = 'command-dock f-panel f-brass p';
    this.el.style.display = 'none';
    this.el.innerHTML = `<div class="cd-shell"></div><div class="cd-body"></div>`;
    this.shell = this.el.querySelector('.cd-shell')!;
    this.body = this.el.querySelector('.cd-body')!;
    root.appendChild(this.el);
    this.el.addEventListener('click', (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>('[data-army]');
      if (!row || e.button !== 0) return;
      e.stopPropagation();
      const key = row.dataset.army!;
      const ids = this.rows.get(key) ?? [];
      if (!ids.length) return;
      const s = game.state;
      const now = performance.now();
      const again = this.lastPick.key === key && now - this.lastPick.t < 450;
      this.lastPick = { key, t: now };
      if (e.shiftKey) game.select({ units: [...new Set([...game.selection.units, ...ids])] });
      else game.select({ units: ids });
      if ((again || key.startsWith('sq') || key.startsWith('mist') || key.startsWith('idle')) && s) {
        const u = s.units.find((x) => x.id === ids[0]);
        if (u) game.focus(u.x, u.y);
      }
    });
  }

  get visible(): boolean { return this.open; }
  get element(): HTMLElement { return this.el; }

  /** otwiera na zakładce; ten sam klawisz przy otwartej zakładce zamyka panel */
  toggle(tab: CommandTab, force?: boolean): void {
    const next = force ?? !(this.open && this.tab === tab);
    this.open = next;
    if (next) this.tab = tab;
    this.el.style.display = next ? '' : 'none';
    this.el.dataset.tab = this.tab;
    this.lastDraw = 0;
    if (next && game.state) this.render(game.state);
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.el.style.display = 'none';
  }

  /** natychmiastowe odświeżenie po kliknięciu */
  redraw(): void { this.lastDraw = 0; }

  render(s: GameState): void {
    if (!this.open) return;
    const now = performance.now();
    if (now - this.lastDraw < (this.tab === 'forces' ? 500 : 300)) return;
    this.lastDraw = now;
    const n = commandBreakdown(s, 0);
    const cap = commandCap(s, 0);
    const used = n.army + n.queued + n.towers;
    const seg = (v: number, cls: string) => (v > 0 ? `<i class="${cls}" style="flex:${v}"></i>` : '');
    const soldiers = s.units.filter((u) => u.faction === 0 && isSoldier(u)).length;
    const shell = `<header class="cd-head"><div class="tabs">
        <button class="tab${this.tab === 'forces' ? ' on' : ''}" data-act="army">${ico('swords')}Wojska${kbd('J')}</button>
        <button class="tab${this.tab === 'levy' ? ' on' : ''}" data-act="recruit">${ico('drum')}Pobór${kbd('R')}</button></div>
        <button class="btn btn-icon btn-s" data-act="command-close" data-tip="Zamknij (Esc)" aria-label="Zamknij">${ico('cross')}</button></header>
      <div class="cd-summary">
        <span class="stat" data-tipfn="army">${ico('army')}${num(soldiers)}<small>żołnierzy</small></span>
        <span class="stat" data-tipfn="command">${ico('command')}${num(used)}<small class="${used >= cap ? 'warn' : ''}">/ ${cap} pkt dowodzenia</small></span>
        <div class="cmd-bar" data-tip="${esc(`Dowodzenie ${used} / ${cap} pkt\nWojsko w polu ${n.army} · kolejki ${n.queued} · wieże ${n.towers}`)}">${seg(n.army, 'army')}${seg(n.queued, 'queued')}${seg(n.towers, 'towers')}${seg(Math.max(0, cap - used), 'free')}</div>
      </div>`;
    if ((this.shell as HTMLElement & { _h?: string })._h !== shell) {
      (this.shell as HTMLElement & { _h?: string })._h = shell;
      patchPanel(this.shell, shell);
    }
    const html = `<div class="cd-pane" data-pane="${this.tab}">${this.tab === 'forces' ? forcesHtml(this.ctx, s, this.rows) : levyHtml(this.ctx, s)}</div>`;
    if ((this.body as HTMLElement & { _h?: string })._h !== html) {
      (this.body as HTMLElement & { _h?: string })._h = html;
      patchPanel(this.body, html);
    }
  }
}
