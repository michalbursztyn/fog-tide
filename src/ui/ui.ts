// Koordynator interfejsu w DOM: tworzy warstwy HUD, przekazuje polecenia (data-act) do symulacji
// i pilnuje jednego okna naraz. Widoki są w modułach hud/, panels/, command/ i screens/;
// każdy element odświeża się tylko wtedy, gdy zmienił się jego HTML (patchPanel zachowuje węzły).
import { discoveryText } from '../sim/siege';
import { createShowcase } from '../sim/showcase';
import { showcaseMenuHtml, showcaseWorldFromScreen, randomShowcaseSeed } from './showcase-menu';
import { resetShowcase } from '../sim/showcase-session';
import { seedFrom } from '../sim/setup';
import { ShowcasePanel } from './showcase';
import { contactFactions, contactListHtml, legacyContactCard, worldContactCard } from './contacts';
import { cmdContact, cmdExtractAmber, cmdFitCore, cmdHerd, cmdAttack, cmdEscort, type HerdChange } from '../sim/commands';
import { CONTACT_ACTIONS, type ContactAction } from '../sim/factions/contacts';
import { escortable } from '../sim/creatures';
import { network } from '../net/client';
import { isDiplomacyAction } from '../contracts/commands';
import { buildLabel } from '../build-info';
import { BUILDINGS } from '../content/buildings';
import { EVENTS } from '../content/events';
import { SITES } from '../content/sites';
import { UNITS } from '../content/units';
import { RITUALS } from '../content/rituals';
import { game } from '../game';
import { cmdPlan, type PlanChange, cmdRitual, cmdCancelTraining, cmdChooseSpec, cmdDemolish, cmdFocus, cmdResearch, cmdStance, cmdStop, cmdTrain, cmdUpgrade, cmdUpgradeWork } from '../sim/commands';
import { declareWar, demandTribute, giveGift, proposePeace, proposeTruce } from '../sim/diplomacy';
import { makeCtx, resolveEvent } from '../sim/events';
import type { Building, GameState, LogKind, Settlement, Unit } from '../sim/types';
import { isVisible } from '../sim/vision';
import { buildingName, derived, siteAt } from '../sim/world';
import { lastRace, lastSetup, newGameHtml, pickOption, pickRace, startFromScreen } from './newgame';
import { raceCardsHtml } from './races';
import { bindSummary, copySummary, observationInfo, outcomeHtml, progressHtml, rematch } from './summary';
import { Alerts } from './alerts';
import { Hotkeys } from './hotkeys';
import { Minimap } from './minimap';
import { Tips } from './tips';
import { sound } from '../audio/sound';
import { claimModal, modalOpen, onModalOpen, releaseModal, setModalElement } from './modal';
import { patchPanel } from './patch-panel';
import type { WorldScene } from '../render/WorldScene';
import { installKit } from './kit/kit';
import { artPixel, setUiSettings, uiScale } from './kit/scale';
import { createCtx, type UiCtx } from './context';
import { armyCard, commandCard, popCard, realmCard, resCard, topbarHtml } from './hud/topbar';
import { BuildBar, buildCard, type BuildGroup } from './hud/buildbar';
import { goalsHtml, logHtml } from './hud/feed';
import { creatureTipHtml, mapTipHtml } from './hud/maptip';
import { selectionHtml } from './panels/selection';
import { CommandDock } from './command/dock';
import { discoveriesHtml } from './screens/discoveries';
import { eventHtml, eventResultHtml, networkEventHtml } from './screens/event';
import { helpHtml, loadHtml, mainMenuHtml, pauseHtml, settingsHtml, showcasePauseHtml, surrenderHtml } from './screens/menu';
import { esc, ico } from './kit/html';

function el(cls: string, parent: HTMLElement, p = true): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls + (p ? ' p' : '');
  parent.appendChild(d);
  return d;
}

/** ustawia HTML tylko przy zmianie i aktualizuje istniejące węzły (fokus, przewinięcie, kliknięcie) */
function put(node: HTMLElement, html: string): void {
  if ((node as HTMLElement & { _h?: string })._h === html) return;
  (node as HTMLElement & { _h?: string })._h = html;
  patchPanel(node, html);
}

/** akcje dozwolone po zakończeniu partii: oglądanie mapy, podsumowanie i nawigacja */
const AFTER_MATCH = new Set(['observe', 'close', 'resume', 'menu', 'help', 'help-tab', 'back', 'back-pause', 'settings', 'ui-scale', 'ui-calm', 'sound-set', 'quit', 'new', 'start', 'setup', 'race', 'rematch', 'copy-summary', 'progress', 'focus', 'site-select', 'army', 'recruit', 'command-close', 'mute', 'diplomacy', 'contact-pick', 'discoveries', 'loadmenu', 'load', 'showcase', 'showcase-exhibition', 'showcase-world', 'showcase-seed-random', 'showcase-seed-copy', 'multiplayer', 'build-group']);

export class UI {
  private root: HTMLElement;
  private top: HTMLDivElement;
  private chron: HTMLDivElement;
  private toasts: HTMLDivElement;
  private sel: HTMLDivElement;
  private build: HTMLDivElement;
  private tip: HTMLDivElement;
  private modeTag: HTMLDivElement;
  private goals: HTMLDivElement;
  private alerts: HTMLDivElement;
  private pausedTag: HTMLDivElement;
  private overlay: HTMLDivElement | null = null;
  private overlayKind = '';
  private eventInstance = -1;
  private eventSignature = '';
  private networkPanelSignature = '';
  private observing = false;
  private resumeSpeed: number | undefined;
  private minimap: Minimap;
  /** warstwa dowodzenia: alarmy, grupy kontrolne i panel Dowództwa */
  private matchLayer: HTMLDivElement;
  private threats: Alerts;
  private dock: CommandDock;
  private hotkeys: Hotkeys;
  private tips: Tips;
  private showcase: ShowcasePanel;
  private ctx: UiCtx;
  private buildBar: BuildBar;
  private commandGroup: number[] = [];
  private commandState: GameState | null = null;
  private hover: { tx: number; ty: number; sx: number; sy: number } | null = null;
  private contactPick = -1;
  private helpTab = 'goal';
  private helpBack = '';
  private settingsBack = 'menu';
  // Kursor porusza dymkiem niezależnie od odświeżania informacji i całego UI.
  private tipCursorX = 0;
  private tipCursorY = 0;
  private tipWidth = 280;
  private tipHeight = 140;
  private tipMovePending = false;

  constructor(private scene: WorldScene) {
    installKit();
    this.root = document.getElementById('ui')!;
    this.ctx = createCtx(scene, (text, tone) => this.toast(text, tone));
    this.top = el('top', this.root, false);
    this.chron = el('chron', this.root, false);
    this.toasts = el('toasts', this.root, false);
    this.sel = el('sel f-panel f-brass', this.root);
    this.build = el('buildbar f-panel', this.root);
    this.tip = el('maptip', this.root, false);
    this.tip.style.display = 'none';
    this.tip.style.left = '0';
    this.tip.style.top = '0';
    this.modeTag = el('mode f-plaque', this.root, false);
    this.goals = el('goals', this.root);
    this.alerts = el('alerts', this.root, false);
    this.pausedTag = el('pausedtag f-plaque', this.root, false);
    this.minimap = new Minimap(this.root, scene);
    this.showcase = new ShowcasePanel(this.root, this.sel, this.minimap, scene);
    this.matchLayer = el('matchlayer', this.root, false);
    this.buildBar = new BuildBar(this.ctx);
    const say = (text: string, tone: LogKind) => this.toast(text, tone);
    this.threats = new Alerts(this.matchLayer, this.alerts, scene, say);
    this.dock = new CommandDock(this.matchLayer, this.ctx);
    onModalOpen(() => { this.dock.close(); this.tip.style.display = 'none'; });
    this.hotkeys = new Hotkeys(this.matchLayer, scene, this.threats, this.dock, (t) => this.ctx.sprite(this.ctx.unitKey(t), 10), say, (k) => (k === 'discoveries' ? this.showDiscoveries() : this.showDiplomacy()));
    this.minimap.pings = (st) => this.threats.pings(st);
    this.tips = new Tips(this.root);
    this.tips.register('build', (id) => (game.state ? buildCard(game.state, id) : ''));
    this.tips.register('res', (k) => (game.state ? resCard(game.state, k as 'food' | 'mat' | 'ess' | 'iron') : ''));
    this.tips.register('pop', () => (game.state ? popCard(game.state) : ''));
    this.tips.register('realm', () => (game.state ? realmCard(game.state) : ''));
    this.tips.register('command', () => (game.state ? commandCard(game.state) : ''));
    this.tips.register('army', () => (game.state ? armyCard(game.state) : ''));

    this.root.addEventListener('click', (e) => network.withInput(e.timeStamp, () => this.onAction(e)));
    document.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape' || modalOpen() || !this.dock.visible || game.mode.kind !== 'select') return;
      this.dock.close();
      e.preventDefault(); e.stopImmediatePropagation();
    }, true);
    this.root.addEventListener('wheel', (e) => e.stopPropagation());
    this.root.addEventListener('contextmenu', (e) => { if ((e.target as HTMLElement).closest('.p, .veil, .menu')) e.preventDefault(); });
    game.on('toast', (text, tone) => this.toast(text as string, tone as LogKind));
    game.on('hover', (tx, ty, sx, sy) => {
      const movedTile = this.hover?.tx !== tx || this.hover?.ty !== ty;
      this.hover = { tx: tx as number, ty: ty as number, sx: sx as number, sy: sy as number };
      // Treść liczymy dopiero po zmianie pola; niezależnie od położenia dymka.
      if (movedTile && game.state && !this.overlay) this.renderTip(game.state);
    });
    game.on('event', () => {
      sound.play('event');
      this.showEvent();
    });
    game.on('outcome', () => this.showOutcome());
    game.on('menu', () => this.showPause());
    game.on('showcase-contacts', () => this.showDiplomacy());
    game.on('ui-screen', (screen) => {
      if (screen === 'settings') this.showSettings('resume');
      else { this.helpBack = 'resume'; this.showHelp(); }
    });
    game.on('network-event-result', (text) => {
      this.openOverlay('event-result', eventResultHtml(this.ctx, 'Wynik decyzji', String(text), null), true);
    });
    game.on('network-events', () => this.showEvent());
    game.on('network-update', () => {
      if (!game.state?.network) return;
      if (this.overlayKind === 'disc' || this.overlayKind === 'diplo') {
        const signature = this.panelSignature(this.overlayKind);
        if (signature !== this.networkPanelSignature) {
          this.networkPanelSignature = signature;
          if (this.overlayKind === 'disc') this.showDiscoveries(); else this.showDiplomacy();
        }
      }
      if (this.overlayKind !== 'event') return;
      const ev = game.state.events.find((e) => e.id === this.eventInstance);
      if (!ev) { this.closeOverlay(false); if (game.state.events.length) this.showEvent(); return; }
      if (JSON.stringify(ev.presentation) !== this.eventSignature) { this.showEvent(); return; }
      const timer = this.overlay?.querySelector('[data-event-time]');
      if (timer) timer.textContent = String(Math.max(0, Math.ceil((ev.expires ?? game.state.time) - game.state.time)));
    });
    game.on('state', () => {
      this.observing = false;
      this.resumeSpeed = undefined;
      this.dock.close();
      if (!game.state) this.showMainMenu();
      else this.closeOverlay(false);
    });
    const world = document.getElementById('game')!;
    world.addEventListener('pointermove', (e) => {
      this.tipCursorX = e.clientX;
      this.tipCursorY = e.clientY;
      // Jeden lekki zapis transform na klatkę, bez przebudowy HTML.
      if (this.tipMovePending || this.tip.style.display === 'none') return;
      this.tipMovePending = true;
      requestAnimationFrame(() => {
        this.tipMovePending = false;
        if (this.tip.style.display !== 'none') this.moveTip();
      });
    });
    world.addEventListener('pointerleave', () => {
      this.hover = null;
      this.tip.style.display = 'none';
    });
    window.addEventListener('resize', () => this.layout());
    setInterval(() => this.refresh(), 200);
    this.layout();
    this.showMainMenu();
  }

  /** zwarte warianty paska przy małej szerokości (z uwzględnieniem skali interfejsu i piksela oprawy, który przy 125% systemu rośnie do 2,4 px) */
  private layout(): void {
    const w = window.innerWidth / Math.max(uiScale(), artPixel(2) / 2);
    this.root.classList.toggle('ui-compact', w < 1600);
    this.root.classList.toggle('ui-tight', w < 1500);
    this.root.classList.toggle('ui-narrow', w < 1280);
  }

  // ------------------------------------------------------------ odświeżanie

  private refresh(): void {
    const s = game.state;
    this.root.classList.toggle('showcase-active', !!s?.showcase);
    this.root.classList.toggle('showcase-inspect', s?.showcase?.mode === 'inspect');
    this.root.classList.toggle('dock-open', this.dock.visible);
    this.root.classList.toggle('observing', !!s?.outcome);
    this.showcase.refresh();
    const show = !!s;
    for (const n of [this.top, this.sel, this.build, this.chron, this.goals, this.alerts, this.matchLayer]) n.style.display = show ? '' : 'none';
    this.minimap.setVisible(show);
    if (!s) {
      this.tip.style.display = 'none';
      this.modeTag.style.display = 'none';
      this.pausedTag.style.display = 'none';
      return;
    }
    put(this.top, topbarHtml(s, { forces: this.dock.visible && this.dock.tab === 'forces', levy: this.dock.visible && this.dock.tab === 'levy', multiplayer: !!s.network }));
    put(this.chron, logHtml(s));
    this.renderSelection(s);
    if (s.showcase && !game.selection.units.length && game.selection.settlement === null && game.selection.building === null && game.selection.site === null && game.selection.foreignUnit === null) this.sel.style.display = 'none';
    put(this.build, this.buildBar.html(s));
    this.renderTip(s);
    const goals = goalsHtml(s);
    this.goals.style.display = goals && !this.dock.visible ? '' : 'none';
    if (goals) put(this.goals, goals);
    this.threats.update(s);
    this.threats.render(s, this.minimap.height());
    this.dock.render(s);
    this.hotkeys.render(s, this.sel.offsetHeight);
    this.tips.refresh();
    this.minimap.draw(s);
    const m = game.mode;
    this.modeTag.style.display = m.kind === 'select' || m.kind === 'showcase' ? 'none' : '';
    put(
      this.modeTag,
      m.kind === 'build'
        ? `${this.ctx.sprite(this.ctx.buildingKey(m.type), 12)}<span>Budowa: <b>${esc(buildingName(s, 0, m.type))}</b> · lewy klik stawia (Shift: kilka) · prawy klik / Esc kończy</span>`
        : m.kind === 'found'
          ? `${ico('house')}<span>Wskaż miejsce na nową osadę · Esc anuluje</span>`
          : m.kind === 'amove'
            ? `${ico('swords')}<span>Ruch z atakiem: wskaż cel · Esc anuluje</span>`
            : m.kind === 'planRally'
              ? `${ico('rally')}<span>Wspólna zbiórka nowych wojsk: kliknij na mapie · Esc anuluje</span>`
              : m.kind === 'ritual'
                ? `${ico('mist')}<span>${esc(RITUALS[m.id]?.name ?? 'Rytuał')}: wskaż cel · prawy klik anuluje</span>`
                : '',
    );
    const paused = !s.network && game.speed === 0;
    put(this.pausedTag, s.outcome
      ? `${ico('flag')}<span>${observationInfo(s).status}</span><button class="btn btn-s p" data-act="progress">Podsumowanie</button>`
      : `${ico('pause')}<span>Pauza</span><span class="kbd">Spacja</span>`);
    this.pausedTag.style.display = (paused || !!s.outcome) && !this.overlay && !s.showcase ? '' : 'none';
  }

  private renderSelection(s: GameState): void {
    const sel = game.selection;
    if (this.commandState !== s) { this.commandGroup = []; this.commandState = s; }
    if (sel.units.length) this.commandGroup = [...sel.units];
    put(this.sel, selectionHtml(this.ctx, s, this.commandGroup));
  }

  /** Tylko pozycja dymka. transform nie wymaga przeliczenia reszty interfejsu. */
  private moveTip(): void {
    const margin = 8;
    const x = Math.max(margin, Math.min(this.tipCursorX + 18, window.innerWidth - this.tipWidth - margin));
    const y = Math.max(margin, Math.min(this.tipCursorY + 18, window.innerHeight - this.tipHeight - margin));
    this.tip.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  }

  private renderTip(s: GameState): void {
    const h = this.hover;
    if (!h || this.overlay || h.tx < 0 || h.ty < 0 || h.tx >= s.map.w || h.ty >= s.map.h) {
      this.tip.style.display = 'none';
      return;
    }
    const creature = this.scene.unitAtScreen(h.sx, h.sy);
    let html = creature ? creatureTipHtml(s, creature) : null;
    if (!html) html = mapTipHtml(s, h.tx, h.ty, this.scene.siteAtScreen(h.sx, h.sy) ?? siteAt(s, h.tx, h.ty));
    if (!html) {
      this.tip.style.display = 'none';
      return;
    }
    const contentChanged = (this.tip as HTMLDivElement & { _h?: string })._h !== html;
    const wasHidden = this.tip.style.display === 'none';
    if (contentChanged) put(this.tip, html);
    this.tip.style.display = '';
    // Kosztowne pomiary rozmiaru tylko po zmianie treści lub ponownym pokazaniu.
    if (contentChanged || wasHidden) {
      this.tipWidth = this.tip.offsetWidth;
      this.tipHeight = this.tip.offsetHeight;
    }
    this.moveTip();
  }

  private toast(text: string, tone: LogKind = 'info'): void {
    // ten sam komunikat nie piętrzy się na ekranie
    for (const c of this.toasts.children) if (c.textContent === text && !c.classList.contains('out')) return;
    const t = document.createElement('div');
    t.className = `toast ${tone}`;
    t.textContent = text;
    this.toasts.appendChild(t);
    while (this.toasts.children.length > 4) this.toasts.firstChild!.remove();
    setTimeout(() => t.classList.add('out'), 3800);
    setTimeout(() => t.remove(), 4500);
  }

  // ------------------------------------------------------------ akcje

  private onAction(e: MouseEvent): void {
    sound.unlock();
    const target = (e.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!target || e.button !== 0) return;
    const act = target.dataset.act!;
    if (!act) return;
    // przycisk HUD kliknięty myszą nie zatrzymuje fokusu: Spacja i skróty dalej trafiają do gry
    if (e.detail > 0 && target instanceof HTMLButtonElement && !target.closest('.veil')) target.blur();
    sound.play('click');
    const s = game.state;
    if (s?.outcome && !AFTER_MATCH.has(act)) {
      this.toast('Partia jest zakończona. Możesz oglądać mapę i podsumowanie.', 'info');
      return;
    }
    const d = s ? derived(s) : null;
    const num = (k: string) => Number(target.dataset[k]);
    const selectedUnits = () => (s && d ? game.selection.units.map((id) => d.byId.get(id) as Unit).filter(Boolean) : []);
    switch (act) {
      case 'showcase':
        this.closeOverlay(false); this.openOverlay('showcase', showcaseMenuHtml()); break;
      case 'showcase-exhibition': {
        const archive = !!this.root.querySelector<HTMLInputElement>('[data-showcase-archive]')?.checked;
        this.closeOverlay(false); game.start(createShowcase(archive)); break;
      }
      case 'showcase-world': {
        const world = showcaseWorldFromScreen(this.root); this.closeOverlay(false); game.start(world); break;
      }
      case 'showcase-reset': if (s?.showcase) { this.closeOverlay(false); game.start(resetShowcase(s)); } break;
      case 'showcase-seed-random': this.root.querySelector<HTMLInputElement>('#seed')!.value = String(randomShowcaseSeed()); break;
      case 'showcase-seed-copy': {
        const field = this.root.querySelector<HTMLInputElement>('#seed')!;
        field.value = String(field.value.trim() ? seedFrom(field.value) : randomShowcaseSeed());
        void navigator.clipboard.writeText(field.value).then(() => this.toast('Skopiowano ziarno świata.', 'good')).catch(() => { field.select(); this.toast('Zaznaczono ziarno. Skopiuj je Ctrl+C.', 'info'); }); break;
      }
      case 'multiplayer': game.emit('multiplayer'); break;
      case 'creature-select': {
        const creature = s?.units.find((u) => u.id === num('id') && u.hp > 0);
        if (!s || !creature) break;
        const near = s.units.filter((u) => u.faction === 0 && u.hp > 0 && UNITS[u.type].dmg > 0 && !UNITS[u.type].structuresOnly)
          .sort((a, b) => Math.hypot(a.x - creature.x, a.y - creature.y) - Math.hypot(b.x - creature.x, b.y - creature.y)).slice(0, 6);
        if (!near.length) { this.toast('Brak wojowników. Wyszkol oddział w osadzie.', 'info'); break; }
        game.select({ units: near.map((u) => u.id) });
        this.toast(`Wybrano ${near.length} wojowników. Prawy klik na ${UNITS[creature.type].name}: ${escortable(creature) ? 'eskorta' : 'atak'}.`, 'info');
        break;
      }
      case 'creature-escort':
      case 'creature-attack': {
        const creature = s?.units.find((u) => u.id === num('id') && u.hp > 0 && isVisible(s!, u.x, u.y));
        if (!s || !creature) { this.toast('Stworzenie zniknęło z pola widzenia.', 'info'); break; }
        const group = this.commandGroup.map((id) => d!.byId.get(id) as Unit).filter((u) => u?.hp > 0 && u.faction === 0 && UNITS[u.type].dmg > 0 && !UNITS[u.type].structuresOnly);
        if (!group.length) break;
        if (act === 'creature-escort') {
          const err = cmdEscort(s, group, creature.id);
          this.toast(err ?? `Oddział eskortuje: ${UNITS[creature.type].name}.`, err ? 'bad' : 'good');
        } else { cmdAttack(s, group, creature.id); this.toast(`Rozkaz ataku: ${UNITS[creature.type].name}.`, 'war'); }
        break;
      }
      case 'speed':
        // tempo zmienia tylko singleplayer i pracownia; w multiplayerze czasem steruje serwer
        if (!s?.network) game.setSpeed(num('v'));
        break;
      case 'menu':
        this.showPause();
        break;
      case 'mute':
        sound.toggleMute();
        break;
      case 'sound-set':
        if (sound.muted === (target.dataset.v === '1')) sound.toggleMute();
        this.reopenSettings();
        break;
      case 'settings':
        this.showSettings(target.dataset.back ?? (game.state ? 'pause' : 'menu'));
        break;
      case 'ui-scale':
        setUiSettings({ scale: num('v') });
        this.layout();
        this.reopenSettings();
        break;
      case 'ui-calm':
        setUiSettings({ calm: target.dataset.v === '1' });
        this.reopenSettings();
        break;
      case 'discoveries':
        this.showDiscoveries();
        break;
      case 'army':
        this.dock.toggle('forces');
        break;
      case 'recruit':
        this.dock.toggle('levy');
        break;
      case 'command-close':
        this.dock.close();
        break;
      case 'build-group':
        this.buildBar.pick(target.dataset.v as BuildGroup);
        break;
      case 'plan': {
        if (!s) break;
        const op = target.dataset.op as PlanChange['op'];
        const change = (
          op === 'order' || op === 'keep'
            ? { op, unit: target.dataset.u!, delta: num('d') }
            : op === 'guard'
              ? { op, level: target.dataset.v as 'economy' | 'war' }
              : op === 'crisis' || op === 'pause'
                ? { op, on: target.dataset.v === '1' }
                : op === 'settlement'
                  ? { op, id: num('id'), on: target.dataset.v === '1' }
                  : { op }
        ) as PlanChange;
        const err = cmdPlan(s, change);
        if (err) this.toast(err, 'bad');
        if (op === 'crisis' && change.op === 'crisis' && change.on) this.toast('Mobilizacja kryzysowa: pobór bierze prawie wszystkich ludzi', 'bad');
        this.dock.redraw();
        break;
      }
      case 'plan-rally':
        game.setMode(game.mode.kind === 'planRally' ? { kind: 'select' } : { kind: 'planRally' });
        this.dock.redraw();
        break;
      case 'plan-town': {
        const st = d?.byId.get(num('id')) as Settlement | undefined;
        if (st) {
          game.focus(st.x, st.y);
          game.select({ settlement: st.id });
        }
        break;
      }
      case 'diplomacy':
        this.showDiplomacy(target.dataset.f !== undefined ? num('f') : undefined);
        break;
      case 'contact-pick':
        this.showDiplomacy(num('f'));
        break;
      case 'contact': {
        const action = target.dataset.k;
        if (s && action && (CONTACT_ACTIONS as readonly string[]).includes(action)) {
          const error = cmdContact(s, num('f'), action as ContactAction, target.dataset.dest ? Number(target.dataset.dest) : undefined);
          if (error) this.toast(error, 'bad');
          this.showDiplomacy();
        }
        break;
      }
      case 'diplo': {
        if (s?.network) {
          const action = target.dataset.k;
          if (isDiplomacyAction(action)) network.command({ kind: 'diplo', faction: num('f'), action });
          break;
        }
        const fid = num('f');
        const kind = target.dataset.k!;
        const r =
          kind === 'truce' ? proposeTruce(s!, fid) : kind === 'peace' ? proposePeace(s!, fid) : kind === 'tribute' ? demandTribute(s!, fid) : kind === 'war' ? declareWar(s!, fid) : giveGift(s!, fid, kind as 'food');
        this.toast(r.text, r.ok ? 'good' : 'bad');
        this.showDiplomacy();
        break;
      }
      case 'focus':
        game.focus(num('x'), num('y'));
        break;
      case 'site-select': {
        const site = s?.sites.find((site) => site.id === num('id'));
        if (!s || !site || !s.map.explored[Math.floor(site.y) * s.map.w + Math.floor(site.x)]) break;
        game.select({ site: site.id });
        game.focus(site.x, site.y);
        break;
      }
      case 'build': {
        const id = target.dataset.id!;
        const def = BUILDINGS[id];
        if (def.requires && !s!.factions[0].discoveries.includes(def.requires)) {
          this.toast(`Wymaga odkrycia: ${discoveryText(game.state!, def.requires).name}`, 'bad');
          break;
        }
        game.setMode(game.mode.kind === 'build' && game.mode.type === id ? { kind: 'select' } : { kind: 'build', type: id });
        break;
      }
      case 'train': {
        const st = d!.byId.get(num('s')) as Settlement;
        const err = cmdTrain(s!, st, target.dataset.id!);
        if (err) this.toast(err, 'bad');
        break;
      }
      case 'herd': {
        if (!s) break;
        const op = target.dataset.op;
        const stable = target.dataset.stable ? Number(target.dataset.stable) : null;
        const change: HerdChange | null =
          op === 'capture' && stable !== null ? { op, siteId: num('site'), stableId: stable }
            : op === 'standing' ? { op, siteId: num('site'), stableId: stable }
              : op === 'breed' || op === 'forward' ? { op, id: num('id'), on: target.dataset.v === '1' }
                : null;
        if (!change) break;
        const err = cmdHerd(s, change);
        if (err) this.toast(err, 'bad');
        else if (op === 'standing') this.toast(stable === null ? 'Stały odłów odwołany.' : 'Stały odłów: pastusi wrócą, gdy stado odrośnie i będzie miejsce.', 'info');
        break;
      }
      case 'extract-amber': {
        if (s) { const error = cmdExtractAmber(s, num('site'), num('dest')); if (error) this.toast(error, 'bad'); }
        break;
      }
      case 'fit-core': {
        if (s) { const error = cmdFitCore(s, num('id')); if (error) this.toast(error, 'bad'); }
        break;
      }
      case 'upgrade': {
        const err = cmdUpgrade(s!, d!.byId.get(num('s')) as Settlement, target.dataset.v);
        if (err) this.toast(err, 'bad');
        break;
      }
      case 'choose-spec': {
        const err = cmdChooseSpec(s!, d!.byId.get(num('s')) as Settlement, target.dataset.v!);
        if (err) this.toast(err, 'bad');
        break;
      }
      case 'work-select': {
        const b = d!.byId.get(num('id')) as Building | undefined;
        if (b) game.select({ building: b.id });
        break;
      }
      case 'work-upgrade': {
        const b = d!.byId.get(num('id')) as Building | undefined;
        if (!b) break;
        const err = cmdUpgradeWork(s!, b);
        if (err) this.toast(err, 'bad');
        break;
      }
      case 'focus-work': {
        const v = target.dataset.v!;
        cmdFocus(d!.byId.get(num('s')) as Settlement, v === 'none' ? null : (v as 'food' | 'mat' | 'ess' | 'ore'));
        break;
      }
      case 'cancel':
        cmdCancelTraining(s!, d!.byId.get(num('s')) as Settlement, num('i'));
        break;
      case 'demolish': {
        const b = d!.byId.get(num('id')) as Building;
        if (b) {
          cmdDemolish(s!, b);
          game.clearSelection();
        }
        break;
      }
      case 'stance':
        cmdStance(selectedUnits(), target.dataset.v as 'aggressive' | 'defensive');
        break;
      case 'stop':
        cmdStop(s!, selectedUnits());
        break;
      case 'amove':
        game.setMode({ kind: 'amove' });
        break;
      case 'found':
        game.setMode({ kind: 'found', unitId: num('id') });
        break;
      case 'ritual': {
        const id = target.dataset.id!;
        if (RITUALS[id].target === 'none') {
          const err = cmdRitual(s!, id);
          if (err) this.toast(err, 'bad');
          else this.showDiscoveries();
        } else {
          this.closeOverlay();
          game.setMode({ kind: 'ritual', id });
          this.toast(`${RITUALS[id].name}: wskaż cel na mapie (prawy przycisk anuluje).`, 'tide');
        }
        break;
      }
      case 'research': {
        const err = cmdResearch(s!, target.dataset.id!);
        if (err) this.toast(err, 'bad');
        else this.showDiscoveries();
        break;
      }
      case 'choice':
        this.chooseEvent(num('i'));
        break;
      case 'event-done':
        this.closeOverlay();
        if (game.state?.events.length) this.showEvent();
        break;
      case 'close':
        this.closeOverlay();
        break;
      case 'observe':
        this.observing = true;
        game.setMode({ kind: 'select' });
        this.closeOverlay();
        break;
      case 'new':
        this.showNewGame();
        break;
      case 'start':
        if (!this.overlay) break;
        game.start(startFromScreen(this.overlay));
        this.toast('Twoja osada budzi się nad brzegiem mgły. Rozejrzyj się.', 'tide');
        break;
      case 'setup':
        if (this.overlay) pickOption(this.overlay, target);
        break;
      case 'race':
        if (this.overlay) pickRace(this.overlay, target);
        break;
      case 'rematch':
        if (s && !s.network) {
          game.start(rematch(s));
          this.toast('Rewanż: ten sam świat, te same ustawienia.', 'tide');
        }
        break;
      case 'copy-summary':
        if (s) void copySummary(s).then((ok) => this.toast(ok ? 'Podsumowanie skopiowane do schowka' : 'Schowek jest niedostępny', ok ? 'good' : 'bad'));
        break;
      case 'progress':
        if (s?.outcome) this.showOutcome(true); else this.showProgress();
        break;
      case 'continue':
        if (!game.load('auto')) this.toast('Brak autozapisu', 'bad');
        break;
      case 'loadmenu':
        this.showLoad();
        break;
      case 'load':
        if (!game.load(target.dataset.slot as 'auto')) this.toast('Nie udało się wczytać', 'bad');
        break;
      case 'save':
        if (game.save(target.dataset.slot as '1')) {
          this.toast('Zapisano grę', 'good');
          this.showPause();
        } else this.toast('Zapis nie powiódł się', 'bad');
        break;
      case 'help':
        this.helpBack = target.dataset.back ?? (game.state ? 'pause' : 'menu');
        this.showHelp();
        break;
      case 'help-tab':
        this.helpTab = target.dataset.v ?? 'goal';
        this.showHelp();
        break;
      case 'back':
        if (this.overlayKind === 'help' && this.helpBack === 'pause' && game.state) this.showPause();
        else if (this.overlayKind === 'help' && this.helpBack === 'resume' && game.state) this.closeOverlay();
        else if (game.state) this.showPause();
        else this.showMainMenu();
        break;
      case 'back-pause':
        if (this.settingsBack === 'resume') this.closeOverlay();
        else if (game.state) this.showPause(); else this.showMainMenu();
        break;
      case 'quit':
        game.quit();
        break;
      case 'resume':
        this.closeOverlay();
        break;
      case 'surrender':
        this.openOverlay('pause', surrenderHtml());
        break;
      case 'surrenderYes':
        network.command({ kind: 'surrender', confirm: true });
        this.closeOverlay();
        break;
    }
    e.preventDefault();
  }

  // ------------------------------------------------------------ okna

  private openOverlay(kind: string, html: string, clear = false): void {
    if (this.overlay && this.overlayKind === kind && (kind === 'disc' || kind === 'diplo' || kind === 'help' || kind === 'settings')) {
      patchPanel(this.overlay, html);
      return;
    }
    this.closeOverlay(false);
    this.dock.close();
    this.tip.style.display = 'none';
    claimModal('game', () => this.closeOverlay(), () => {
      if (this.overlayKind === 'event' && !game.state?.network) return;
      if (!game.state) this.showMainMenu();
      else if (this.overlayKind === 'help' || this.overlayKind === 'settings' || this.overlayKind === 'progress') {
        if (this.overlayKind === 'settings' ? this.settingsBack === 'pause' : this.overlayKind === 'help' ? this.helpBack === 'pause' : true) this.showPause(); else this.closeOverlay();
      } else this.closeOverlay();
    });
    const v = document.createElement('div');
    v.className = `veil ${clear ? 'clear' : ''} veil-${kind}`;
    v.innerHTML = html;
    this.root.appendChild(v);
    this.overlay = v;
    this.overlayKind = kind;
    setModalElement('game', v);
    if (game.state && !game.state.network && kind !== 'event') {
      this.resumeSpeed ??= game.speed;
      game.setSpeed(0);
    }
  }

  private closeOverlay(resume = true): void {
    releaseModal('game');
    if (this.overlay) this.overlay.remove();
    const wasKind = this.overlayKind;
    this.overlay = null;
    this.overlayKind = '';
    if (resume && wasKind && wasKind !== 'event' && this.resumeSpeed !== undefined && game.state && !game.state.network && !game.state.outcome) {
      game.setSpeed(this.resumeSpeed);
      this.resumeSpeed = undefined;
    } else if (resume) this.resumeSpeed = undefined;
  }

  private showMainMenu(): void {
    this.closeOverlay(false);
    claimModal('game', () => this.closeOverlay(), () => {});
    const v = document.createElement('div');
    v.className = 'menu';
    v.innerHTML = mainMenuHtml(buildLabel);
    this.root.appendChild(v);
    this.overlay = v;
    this.overlayKind = 'menu';
    setModalElement('game', v);
  }

  /** okno nad menu głównym: menu znika, a Wróć/Esc je odtwarza */
  private replaceMenu(): void {
    if (this.overlayKind === 'menu') this.overlay!.remove();
    if (this.overlayKind === 'menu') this.overlay = null;
  }

  private showNewGame(): void {
    const html = newGameHtml(lastSetup(), raceCardsHtml(this.scene, { selected: lastRace(), attr: 'data-race', act: 'race' }));
    this.replaceMenu();
    this.openOverlay('newgame', html);
  }

  private showLoad(): void {
    this.replaceMenu();
    this.openOverlay('load', loadHtml());
  }

  private showSettings(back: string): void {
    this.settingsBack = back;
    this.replaceMenu();
    this.openOverlay('settings', settingsHtml(back));
  }

  private reopenSettings(): void {
    if (this.overlayKind === 'settings') this.openOverlay('settings', settingsHtml(this.settingsBack));
  }

  private showPause(): void {
    if (!game.state) { this.showMainMenu(); return; }
    // multiplayer: jedno menu sesji (gracze, zapis, link powrotu, wyjście); świat działa dalej
    if (game.state.network) { this.closeOverlay(false); game.emit('session-menu'); return; }
    if (game.state.showcase) { this.openOverlay('pause', showcasePauseHtml()); return; }
    if (game.state.outcome) { this.showOutcome(true); return; }
    this.openOverlay('pause', pauseHtml(game.state));
  }

  private showProgress(): void {
    const s = game.state;
    if (!s) return;
    this.openOverlay('progress', progressHtml(s));
    if (this.overlay) bindSummary(this.overlay, s, false);
  }

  private showHelp(): void {
    this.replaceMenu();
    this.openOverlay('help', helpHtml(this.helpTab, !!game.state?.network));
  }

  private showDiplomacy(pick?: number): void {
    const s = game.state;
    if (!s) return;
    this.networkPanelSignature = this.panelSignature('diplo');
    const list = contactFactions(s);
    if (pick !== undefined) this.contactPick = pick;
    if (!list.some((f) => f.id === this.contactPick)) this.contactPick = list[0]?.id ?? -1;
    const f = list.find((x) => x.id === this.contactPick);
    const detail = f ? worldContactCard(this.ctx, s, f) ?? legacyContactCard(this.ctx, s, f) : '<p class="hint">W tym świecie nie ma innych społeczności.</p>';
    this.openOverlay('diplo', `<div class="modal f-panel f-brass screen-contacts">
      <header class="screen-head"><div class="sh-title">${ico('contacts', 'ico-l')}<div><h1 class="title">Kontakty</h1><p class="sub">Społeczności świata${s.network ? ' i inni gracze' : ''}: relacje, umowy, koszty i dostawy</p></div></div><button class="btn btn-icon close" data-act="close" data-tip="Zamknij (Esc)" aria-label="Zamknij">${ico('cross')}</button></header>
      <div class="contacts"><nav class="contact-list" aria-label="Społeczności">${contactListHtml(s, list, this.contactPick)}</nav><div class="contact-detail">${detail}</div></div></div>`);
  }

  private showDiscoveries(): void {
    const s = game.state;
    if (!s) return;
    this.networkPanelSignature = this.panelSignature('disc');
    this.openOverlay('disc', discoveriesHtml(this.ctx, s));
  }

  private panelSignature(kind: string): string {
    const s = game.state; if (!s) return '';
    const f = s.factions[0];
    return kind === 'disc' ? JSON.stringify([Math.floor(f.res.ess), f.discoveries, f.flags, Math.floor(s.time / 5)]) :
      JSON.stringify([s.deliveries, s.factions.map((f) => [f.alive, f.opinion, f.peace, f.truce, f.flags]), Math.floor(s.time / 5), s.network?.strength, s.factionStories]);
  }

  private showEvent(): void {
    const s = game.state;
    if (!s || !s.events.length || this.overlayKind === 'pause') return;
    const ev = s.events[0];
    if (ev.presentation) {
      this.eventInstance = ev.id; this.eventSignature = JSON.stringify(ev.presentation);
      this.openOverlay('event', networkEventHtml(this.ctx, s, ev), true);
      return;
    }
    const ctx = makeCtx(s, ev);
    if (ctx.site) game.focus(ctx.site.x, ctx.site.y);
    this.openOverlay('event', eventHtml(this.ctx, s, ev), true);
  }

  private chooseEvent(i: number): void {
    const s = game.state!;
    const ev = s.network ? s.events.find((e) => e.id === this.eventInstance) : s.events[0];
    if (!ev) return;
    if (s.network) { network.command({ kind: 'event', id: ev.id, choice: i }); this.closeOverlay(false); return; }
    const def = EVENTS[ev.eventId];
    const site = ev.siteId !== null ? s.sites.find((x) => x.id === ev.siteId) : undefined;
    const text = resolveEvent(s, ev.id, i);
    if (!text) return;
    this.openOverlay('event', eventResultHtml(this.ctx, def.title, text, site ? SITES[site.type].icon : null), true);
  }

  private showOutcome(force = false): void {
    if (this.observing && !force) return;
    const s = game.state!;
    this.openOverlay('outcome', outcomeHtml(s));
    if (this.overlay) bindSummary(this.overlay, s, true);
  }
}
