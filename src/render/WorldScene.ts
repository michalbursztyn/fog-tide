import { factionBuilding } from '../sim/factions/buildings';
import { WorldLayers } from './WorldLayers';
import { FrameWindow } from './frame-window';
import { ShowcaseLabels } from './ShowcaseLabels';
import { editShowcase, undoShowcase } from '../sim/showcase-edit';
import { pickSite } from './site-picking';
import { siteFrame } from './siteArt';
import { garrisonOf, isStronghold, manned, WATCHTOWER_HP } from '../sim/strongholds';
import { fdef, flooded } from '../sim/world';
import { BEAST_FACTION, FACTIONS } from '../content/factions';
import Phaser from 'phaser';
import { BUILDINGS } from '../content/buildings';
import { UNITS } from '../content/units';
import { game } from '../game';
import { dismissModal, modalOpen } from '../ui/modal';
import { prepareUnitPoses, prepareWildPoses } from './textures';
import { foundError, linePoints, placementError } from '../sim/build';
import { RITUALS } from '../content/rituals';
import { ritualError } from '../sim/rituals';
import { cmdPlan, cmdRitual, cmdAttack, cmdBuild, cmdBuildLine, cmdFound, cmdMove, cmdRally, cmdVisit } from '../sim/commands';
import { createWorld } from '../sim/mapgen';
import { saveGame } from '../sim/save';
import { prime, tick, TICK } from '../sim/sim';
import type { Building, GameState, Site, Unit } from '../sim/types';
import { isVisible, unitSeen } from '../sim/vision';
import { buildingAt, derived, fxQueue, garrisonMax, hostile, siteAt } from '../sim/world';
import { SITES } from '../content/sites';
import { rank } from '../sim/units';
import { ensureProjectileTexture, ensureStrongholdTexture, ensureUnitTexture, makeAllTextures, TILE, unitHasPoses } from './textures';
import { MotionTimeline, type MotionUnit } from '../net/motion';
import { OwnedMotion } from '../net/owned-motion';
import { localMovePlans,type OwnedSample } from '../net/trajectory';
import { unitPickPosition } from './unit-picking';
import { network } from '../net/client';
import { DEPOSIT_ORIGIN, ensureBuildingTexture, ensureDepositTexture, ensureHaulerTexture, ensureHeapTexture, ensureHearthTexture, ensureHutTexture, ensureMineTexture, ensureStableTexture, ensureWallTexture, ensureWheelTexture, ensureWoodmanTexture, ensureWoodpileTexture, ensureWorkTexture, HAULER_ORIGIN, HEAP_ORIGIN, makeSettlementTextures, WALL_ORIGIN_Y, WOODMAN_ORIGIN, WOODPILE_ORIGIN } from './settlementArt';
import { MINE_CANVAS, MINE_HEAP_SPOT, MINE_MOUTH, MINE_WHEEL } from './races/humans/mines';
import { LUMBER_CANVAS, LUMBER_STORE, LUMBER_WOODMAN } from './races/humans/works';
import { drawnStyle } from './races';
import { heapStage, mineLands, minesRules } from '../sim/mines-rules';
import { trainableFor } from '../sim/siege';
import { ensureShellTexture } from './siegeArt';
import { coreMachine } from '../sim/supply-rules';
import { LAND_SPOTS, PEN_SPOTS, STABLE_CANVAS } from './races/humans/herds';
import { mountsOn, penLands } from '../sim/herds-rules';
import { HERDS } from '../content/herds';

/** wielkość bladorogów na wybiegu (dorosłe i młode) względem dzikich */
const PEN_ADULT = 0.74, PEN_YOUNG = 0.52;
import { isWork, workTier } from '../sim/works';
import { WALL_DIRS } from './textures';
import { TOWER_BAR_Y, TOWER_CANVAS } from './towerArt';
import { neighbours, storageCap } from '../sim/specs';
import { hash2 } from '../sim/noise';
import { sound } from '../audio/sound';
import { passiveTarget, escortable, shellbackHarvest, SHELLBACK_REACH } from '../sim/creatures';
import { cmdEscort } from '../sim/commands';
import { creatureInfo } from '../ui/creature-info';
import { creatureOriginY } from './creatureArt';
import { drawLairRings, drawLeviathanOmen, drawWildSense, lairTextureKey, wildPose } from './wildlifeView';
import { AUROCHS, isWildType } from '../sim/wildlife/state';
import { ensureScaffoldTexture } from './constructionArt';
import { makeDistrictTextures } from './districtArt';
import { LEVELS } from '../sim/world';

const TS = TILE;

const ZOOMS = [0.5, 1, 1.5, 2, 3];
/** Jednostki maleją przy oddaleniu: przy setce wojowników widać teren i szyk, a nie mrowie. Z bliska bez zmian. */
export function unitScale(zoom: number): number {
  return zoom >= 2 ? 1 : zoom >= 1.5 ? 0.875 : 0.75;
}
/** polska odmiana: 1 odcinek, 2–4 odcinki, 5+ odcinków (także 12–14 i 22–24) */
export function segmentsWord(n: number): string {
  const last = n % 10, lastTwo = n % 100;
  if (n === 1) return 'odcinek';
  return last >= 2 && last <= 4 && !(lastTwo >= 12 && lastTwo <= 14) ? 'odcinki' : 'odcinków';
}
interface View {
  root: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Image;
  bar: Phaser.GameObjects.Graphics;
  label?: Phaser.GameObjects.Text;
  x: number;
  y: number;
  key: string;
  seen: number;
  /** stan ostatnio narysowanego paska (rysujemy go ponownie tylko po zmianie) */
  barSig?: number;
  /** parametry stałych pasków/znaczników; bez nowych buforów Graphics i podpisów tekstowych co klatkę */
  barState?: { mode: number; a: number; b: number; c: number };
  /** skala jednostki dla bieżącego przybliżenia (`unitScale`) */
  scale?: number;
  /** frakcja i chwila, dla których dobrano teksturę budowli */
  texFaction?: number;
  texTier?: number;
  texOrigin?: string;
  texAt?: number;
  /** jednostka rasy gracza: klatki marszu i ataku (tylko prezentacja) */
  poses?: { type: string; faction: number; css: string; size: number; style: import('../content/factions').Style; frame: string; strikeUntil: number; core?: boolean; herd?: number };
  /** bladorogi na wybiegu Stajni (sim/herds): lekkie obrazki bez jednostek i bez szukania drogi */
  pen?: Phaser.GameObjects.Image[];
  penSig?: string;
  /** Kopalnia (sim/mines): hałda urobku, górnik z wózkiem i koło kołowrotu; obrazki bez jednostek */
  mine?: { heap: Phaser.GameObjects.Image; hauler: Phaser.GameObjects.Image; wheel: Phaser.GameObjects.Image; tier: number };
  /** Wyrąb Ludzi: sągi przed chatą i drwal przy pniaku; obrazki bez jednostek */
  lumber?: { pile: Phaser.GameObjects.Image; man: Phaser.GameObjects.Image };
  /** rusztowanie budowy albo rozbudowy osady (tylko w czasie prac) */
  scaffold?: Phaser.GameObjects.Image;
  /** w poprzedniej klatce trwała budowa (do efektu ukończenia) */
  building?: boolean;
  /** w poprzedniej klatce trwała rozbudowa zakładu (do efektu ukończenia) */
  raising?: boolean;
}

export class WorldScene extends Phaser.Scene {
  private frameWindow = new FrameWindow();
  private view: GameState | null = null;
  private zoomIdx = 2;
  private layers!: WorldLayers;
  private showcaseLabels!: ShowcaseLabels;
  private showcaseSidebar=0;
  private showcaseFrom:{x:number;y:number}|null=null;
  private ui!: Phaser.GameObjects.Graphics;
  private ghost!: Phaser.GameObjects.Image;
  /** napis „N odcinków · X mat.” przy przeciąganym murze */
  private lineLabel!: Phaser.GameObjects.Text;
  private views = new Map<number, View>();
  /** złoża rudy (sim/mines): stała część terenu, własna numeracja, więc osobno od obiektów */
  private depositViews = new Map<number, { img: Phaser.GameObjects.Image; sig: string; seen: number }>();
  /** punkt oparcia tekstur rozbudowanych zakładów (poziom 3 ma większe płótno) */
  private workOrigins = new Map<string, number>();
  /** ile stref rytuałów było widać w poprzedniej klatce (dźwięk przy nowej) */
  private ritualZones = 0;
  /** ostatnia karawana, której dzwonki już zagrały */
  private caravanHeard = -1;
  private motion = new MotionTimeline();
  private ownedMotion = new OwnedMotion();
  private motionVisible:Set<number>|null=null;
  private netDebug:HTMLDivElement|null=null;
  private showNetDebug=false;
  private nextNetDebug=0;
  private debugFrames=0;
  private debugSlowFrames=0;
  private debugStartedAt=0;
  private acc = 0;
  private drag: { sx: number; sy: number; wx: number; wy: number; box: boolean } | null = null;
  /** początek muru przeciąganego w trybie budowy */
  private lineFrom: { tx: number; ty: number } | null = null;
  private pan: { x: number; y: number; sx: number; sy: number } | null = null;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private lastClick = { t: 0, id: -1 };
  private outcomeShown = false;
  private eventShown = -1;
  private hoverAt = 0;
  private nextSmoke = 0;

  constructor() {
    super('World');
  }

  create(): void {
    makeAllTextures(this);
    makeSettlementTextures(this);
    makeDistrictTextures(this);
    this.input.mouse?.disableContextMenu();
    this.layers = new WorldLayers(this);
    this.showcaseLabels = new ShowcaseLabels(this);
    this.ui = this.add.graphics().setDepth(40);
    this.ghost = this.add.image(0, 0, 'dot').setDepth(41).setVisible(false);
    this.lineLabel = this.add.text(0, 0, '', { fontFamily: 'Georgia, serif', fontSize: '13px', color: '#fff', stroke: '#14111c', strokeThickness: 4 }).setOrigin(0, 1).setResolution(2).setDepth(42).setVisible(false);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as Record<string, Phaser.Input.Keyboard.Key>;
    kb.on('keydown', (e: KeyboardEvent) => network.withInput(e.timeStamp, () => this.onKey(e)));

    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => { if (!modalOpen()) this.zoomAt(p.x, p.y, dy > 0 ? -1 : 1); });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => network.withInput(p.event.timeStamp, () => this.onDown(p)));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => network.withInput(p.event.timeStamp, () => this.onUp(p)));
    this.netDebug=document.createElement('div');
    this.netDebug.style.cssText='position:fixed;top:12px;right:12px;z-index:200;pointer-events:none;background:rgba(4,8,16,.9);color:#d7f4ff;padding:10px 13px;border:1px solid #48728a;border-radius:6px;font:12px/1.65 Consolas,monospace;white-space:pre;display:none';
    this.netDebug.setAttribute('aria-live','off');
    document.body.append(this.netDebug);
    this.input.keyboard!.on('keydown-F8',()=>{
      this.showNetDebug=!this.showNetDebug;
      if(this.netDebug)this.netDebug.style.display=this.showNetDebug&&!!game.state?'block':'none';
      this.frameWindow.clear();
      this.debugFrames=0;this.debugSlowFrames=0;this.debugStartedAt=performance.now();this.nextNetDebug=0;
    });

    game.on('state', () => this.rebuild());
    game.on('network-motion-reset', (units,time,speed,receivedAt) => {
      this.motion.clear();
      this.motion.push(units as MotionUnit[],Number(time),Number(receivedAt),Number(speed));
    });
    game.on('network-motion', (units,time,speed,receivedAt) => {
      if (game.state?.network) this.motion.push(units as MotionUnit[],Number(time),Number(receivedAt),Number(speed));
    });
    game.on('network-owned-reset',(units,time,speed,at)=>{
      this.ownedMotion.reset(units as OwnedSample[],Number(time),Number(at),Number(speed));
      this.motionVisible=null;
    });
    game.on('network-owned-motion',(units,time,speed,at,gone)=>{
      this.ownedMotion.push(units as OwnedSample[],Number(time),Number(at),Number(speed),gone as number[]|undefined);
    });
    game.on('network-motion-visible',ids=>{this.motionVisible=new Set(ids as number[]);});
    game.on('network-motion-clear',()=>{
      this.motion.clear();this.ownedMotion.setSpeed(0,performance.now());
    });
    game.on('network-local-order',(value,seq,now)=>{
      const s=game.state;
      if(!s?.network||game.speed<=0||!value||typeof value!=='object')return;
      const c=value;
      if(!('units' in c))return;
      this.ownedMotion.advance(Number(now));
      const origins=new Map(c.units.map(id=>[id,this.ownedMotion.position(id)??s.units.find(u=>u.id===id)??{x:0,y:0}]));
      if(c.kind==='move'&&Number.isFinite(c.x)&&Number.isFinite(c.y)){
        const plans=localMovePlans(s,c.units,origins,c.x!,c.y!,game.speed);
        // Nieznany cel unieważnia wcześniejszy zamiar, ale nie zgaduje trasy.
        for(const id of c.units)if(!plans.has(id)){
          const origin=origins.get(id)!,u=s.units.find(u=>u.id===id&&u.faction===0);
          if(u)plans.set(id,{id,seq:0,...origin,rate:UNITS[u.type].speed,knots:[[0,origin.x,origin.y]]});
        }
        this.ownedMotion.order(Number(seq),plans,Number(now));
      }else if(['stop','attack','visit','escort'].includes(c.kind??'')){
        const plans=new Map<number,OwnedSample>();
        for(const id of c.units){const p=origins.get(id)!,u=s.units.find(u=>u.id===id&&u.faction===0);
          if(u)plans.set(id,{id,seq:0,...p,rate:UNITS[u.type].speed,knots:[[0,p.x,p.y]]});}
        this.ownedMotion.order(Number(seq),plans,Number(now));
      }
    });
    game.on('network-order-response',(seq,accepted,now)=>{
      this.ownedMotion.result(Number(seq),Boolean(accepted),Number(now));
    });
    game.on('speed',()=>{this.motion.setSpeed(game.speed);this.ownedMotion.setSpeed(game.speed,performance.now());});
    game.on('terrain-dirty', value => {
      this.layers.markDirty(value);
    });
    game.on('focus', (x, y) => this.focusTile(x as number, y as number));
    game.on('showcase-focus', (x,y,zoom) => {
      if(!game.state?.showcase)return;
      const cam=this.cameras.main;
      cam.panEffect.reset();
      this.zoomIdx=ZOOMS.reduce((best,z,i)=>Math.abs(z-zoom)<Math.abs(ZOOMS[best]-zoom)?i:best,0);
      cam.setZoom(zoom).centerOn((x+.5)*TS,(y+.5)*TS);
    });
    game.on('showcase-layout',width=>this.layoutShowcase(width));
    this.scale.on('resize',()=>this.layoutShowcase(this.showcaseSidebar));
    game.on('showcase-edited',restore=>{
      if(!game.state?.showcase)return;
      if(restore){
        const cam=this.cameras.main,x=cam.midPoint.x,y=cam.midPoint.y,zoom=cam.zoom;
        this.rebuild();cam.setZoom(zoom).centerOn(x,y);
      }else{
        for(const v of this.views.values())v.texAt=-1e9;
        this.showcaseLabels.rebuild(game.state);
      }
    });
    this.rebuild();
  }

  // ------------------------------------------------------------ budowa sceny

  private rebuild(): void {
    this.showcaseFrom=null;
    this.motion.clear();
    this.ownedMotion.clear();this.motionVisible=null;
    for (const v of this.views.values()) v.root.destroy();
    this.views.clear();
    for (const d of this.depositViews.values()) d.img.destroy();
    this.depositViews.clear();
    for (const img of this.shellViews.values()) img.destroy();
    this.shellViews.clear();
    this.outcomeShown = false;
    this.eventShown = -1;
    this.acc = 0;

    let s = game.state;
    if (!s) {
      s = createWorld((Math.random() * 1e9) | 0, 1);
      prime(s);
      s.map.explored.fill(1);
    }
    this.view = s;
    // Katalogi są publiczne; nie odczytujemy ukrytych oddziałów przeciwnika.
    // Przygotowanie raz na zmianę świata przenosi koszt nowych póz poza środek bitwy.
    if (game.state === s) for (const faction of s.factions) {
      if (!faction.alive) continue;
      const def = fdef(s, faction.id);
      for (const type of trainableFor(s, faction.id)) prepareUnitPoses(this, type, faction.id, def.css, def.style);
      if (s.flags.strategicSupply) {
        prepareUnitPoses(this,'supply_cart',faction.id,def.css,def.style);
        const machine = coreMachine(s);
        if (def.development) for(const pose of ['idle','step','strike'] as const) ensureUnitTexture(this,machine,faction.id,def.css,UNITS[machine].size,def.style,pose,true);
      }
    }
    // stworzenia mają po kilka klatek (odpoczynek, gniew, korzenie): też przed pierwszym spotkaniem
    if (game.state === s && s.flags.wildlife === 1) prepareWildPoses(this, s.factions.filter((f) => f.alive && f.id !== BEAST_FACTION).map((f) => ({ id: f.id, css: fdef(s!, f.id).css })));
    const { w, h } = s.map;

    this.layers.rebuild(s, game.state === s);
    this.showcaseLabels.rebuild(s);

    const cam = this.cameras.main;
    cam.setBounds(-TS * 6, -TS * 6, w * TS + TS * 12, h * TS + TS * 12);
    cam.setRoundPixels(true);
    const home = s.settlements.find((st) => st.faction === 0 && st.isCapital);
    if (game.state && home) {
      this.zoomIdx = 2;
      cam.setZoom(ZOOMS[this.zoomIdx]);
      cam.centerOn(home.x * TS + 16, home.y * TS + 16);
    } else {
      this.zoomIdx = 1;
      cam.setZoom(ZOOMS[this.zoomIdx]);
      cam.centerOn((w * TS) / 2, (h * TS) / 2);
    }
    this.layers.refresh(true);
    this.layoutShowcase(this.showcaseSidebar);
  }

  private layoutShowcase(width:number):void {
    const cam=this.cameras.main,x=cam.scrollX+cam.width/2,y=cam.scrollY+cam.height/2,active=!!game.state?.showcase;
    this.showcaseSidebar=active?width:0;
    cam.setViewport(0,active?46:0,Math.max(200,this.scale.width-this.showcaseSidebar),Math.max(200,this.scale.height-(active?46:0)));
    cam.centerOn(x,y);
  }

  private focusTile(x: number, y: number): void {
    this.cameras.main.pan(x * TS + 16, y * TS + 16, 350, 'Sine.easeInOut');
  }

  // ------------------------------------------------------------ pętla

  update(_time: number, delta: number): void {
    const s = this.view;
    if (!s) return;
    const dt = delta / 1000;
    const live = game.state === s;
    const diagnosticBegin = live && s.network ? performance.now() : 0;

    if (live && !s.network && game.speed > 0 && !s.outcome && s.events.length === 0) {
      this.acc += dt * game.speed;
      let n = 0;
      while (this.acc >= TICK && n < 60) {
        tick(s);
        this.acc -= TICK;
        n++;
        if (s.events.length || s.outcome) {
          this.acc = 0;
          break;
        }
      }
      if (!s.showcase && s.time - game.lastAutosave >= 120) {
        game.lastAutosave = s.time;
        saveGame(s, 'auto');
      }
      game.pruneSelection();
    }
    if (live && s.network) game.pruneSelection();
    if (live && s.events.length && this.eventShown !== s.events[0].id) {
      this.eventShown = s.events[0].id;
      game.emit('event', s.events[0]);
    }
    if (live && s.outcome && !this.outcomeShown) {
      this.lineFrom = null;
      this.drag = null;
      game.setMode({ kind: 'select' });
      this.outcomeShown = true;
      game.emit('outcome', s.outcome);
    }
    if (!live) {
      const cam = this.cameras.main;
      cam.scrollX += dt * 12;
      if (cam.scrollX > s.map.w * TS - cam.width / cam.zoom) cam.scrollX = 0;
    }

    if (live) sound.setAmbience(Math.max(0, Math.min(1, (s.tide.level - 0.28) / 0.25)), true);
    else sound.setAmbience(0, false);
    this.smoke(s);
    this.panKeys(dt);
    this.layers.refresh(false);
    this.layers.refreshTown();
    this.syncObjects(dt);
    this.syncShells(s, live);
    this.showcaseLabels.refresh(s);
    this.drawFx();
    this.drawUi();
    this.refreshNetDebug(delta);
    if(diagnosticBegin)network.recordFrame(diagnosticBegin);
  }

  private panKeys(dt: number): void {
    if (modalOpen()) return;
    if (document.activeElement && ['INPUT','TEXTAREA','SELECT'].includes((document.activeElement as HTMLElement).tagName)) return;
    const k = this.keys;
    const cam = this.cameras.main;
    const sp = (700 * dt) / cam.zoom;
    if (k.A.isDown || k.LEFT.isDown) cam.scrollX -= sp;
    if (k.D.isDown || k.RIGHT.isDown) cam.scrollX += sp;
    if (k.W.isDown || k.UP.isDown) cam.scrollY -= sp;
    if (k.S.isDown || k.DOWN.isDown) cam.scrollY += sp;
  }

  /** przybliżenie skokowe: całkowite wielokrotności pikseli, bez migotania pixel artu */
  private zoomAt(px: number, py: number, dir: number): void {
    const cam = this.cameras.main;
    const idx = Phaser.Math.Clamp(this.zoomIdx + dir, 0, ZOOMS.length - 1);
    if (idx === this.zoomIdx) return;
    this.zoomIdx = idx;
    const z = ZOOMS[idx];
    const wx = cam.scrollX + cam.width / 2 + (px - cam.x - cam.width / 2) / cam.zoom;
    const wy = cam.scrollY + cam.height / 2 + (py - cam.y - cam.height / 2) / cam.zoom;
    cam.setZoom(z);
    cam.scrollX = wx - cam.width / 2 - (px - cam.x - cam.width / 2) / z;
    cam.scrollY = wy - cam.height / 2 - (py - cam.y - cam.height / 2) / z;
  }

  // ------------------------------------------------------------ obiekty

  private makeView(key: string, x: number, y: number, originY: number, size = 1): View {
    const shadow = this.add.image(0, 2, 'shadow').setScale(2 * size);
    const sprite = this.add.image(0, 0, key).setOrigin(0.5, originY).setScale(2);
    const bar = this.add.graphics();
    const root = this.add.container(x, y, [shadow, sprite, bar]);
    return { root, sprite, bar, x, y, key, seen: 0 };
  }

  /** Polecenia Graphics zostają ważne do rzeczywistej zmiany narysowanych parametrów. */
  private barChanged(v: View, mode: number, a = 0, b = 0, c = 0): boolean {
    const previous = v.barState;
    if (previous && previous.mode === mode && previous.a === a && previous.b === b && previous.c === c) return false;
    v.barState = { mode, a, b, c };
    v.bar.clear();
    return true;
  }

  /** Te same połączenia dla gotowych fortyfikacji i podglądu budowy. */
  private fortificationTexture(s: GameState, type: string, faction: number, x: number, y: number, origin?: string): string {
    let mask = 0, towers = 0;
    WALL_DIRS.forEach(([dx,dy],k) => {
      const neighbor = buildingAt(s,x+dx,y+dy);
      if (!neighbor || neighbor.faction !== faction) return;
      if (BUILDINGS[neighbor.type].wall) mask |= 1 << k;
      else if (BUILDINGS[neighbor.type].attack) towers |= 1 << k;
    });
    const fac = fdef(s,faction);
    return ensureWallTexture(this,FACTIONS[origin ?? '']?.style ?? fac.style,fac.css,mask,towers,!!BUILDINGS[type].gate);
  }

  /**
   * Bladorogi na wybiegu Stajni: tyle obrazków, ile zwierząt w widoku gracza (dorosłe i ujeżdżane pełnej
   * wielkości, młode mniejsze), na stałych miejscach bryły etapu. Przebudowa tylko po zmianie liczby;
   * co kilka sekund zwierzę unosi albo opuszcza łeb.
   */
  private syncPen(s: GameState, b: Building, v: View, stamp: number, show: boolean): void {
    const p = b.pen;
    const tier = Math.max(1, Math.min(3, workTier(s, b))) as 1 | 2 | 3;
    const lands = show ? penLands(s, b) : [];
    const w = s.map.w;
    // miejsca: najpierw wybiegi na ziemi wokół (po dwa zwierzęta na pole), potem przy samej bryle
    const canvas = STABLE_CANVAS[tier];
    const dispW = (Math.ceil(canvas.w / 2) + 2) * 2, dispH = (Math.ceil(canvas.h / 2) + 2) * 2;
    const spots: { x: number; y: number; behind: boolean }[] = [];
    for (const i of lands) for (const [ox, oy] of LAND_SPOTS) spots.push({ x: ((i % w) + ox) * TS - v.x, y: (Math.floor(i / w) + oy) * TS - v.y, behind: Math.floor(i / w) < b.y });
    for (const [ax, ay] of PEN_SPOTS[tier]) spots.push({ x: ax + 2 - dispW / 2, y: ay + 2 - canvas.origin * dispH, behind: false });
    const room = Math.min(spots.length, HERDS.pen[tier - 1]);
    const grown = show && p ? Math.min(room, p.ready + p.prep.length) : 0;
    const young = show && p ? Math.min(room - grown, p.young.length) : 0;
    const sig = `${tier}:${grown}:${young}:${lands.join('.')}`;
    if (sig !== v.penSig) {
      v.penSig = sig;
      for (const img of v.pen ?? []) img.destroy();
      v.pen = [];
      for (let i = 0; i < grown + young; i++) {
        const size = i < grown ? PEN_ADULT : PEN_YOUNG;
        const spot = spots[i];
        const img = this.add.image(spot.x, spot.y, ensureUnitTexture(this, 'palehorn', 3, '', size, undefined, 'graze'))
          .setOrigin(0.5, creatureOriginY('palehorn', size)).setScale(2).setFlipX(hash2(b.x * 7 + i, b.y, 31) < 0.5);
        img.setData('size', size).setData('frame', 'graze');
        // zwierzęta za Stajniami rysujemy pod bryłą, przed nimi nad nią
        if (spot.behind) v.root.addAt(img, 1);
        else v.root.add(img);
        v.pen.push(img);
      }
    }
    if (!show || !v.pen?.length) return;
    for (let i = 0; i < v.pen.length; i++) {
      const img = v.pen[i];
      const frame = Math.floor(stamp / 2600 + i * 0.83 + b.id * 0.31) % 3 ? 'idle' : 'graze';
      if (img.getData('frame') === frame) continue;
      img.setData('frame', frame).setTexture(ensureUnitTexture(this, 'palehorn', 3, '', img.getData('size'), undefined, frame));
    }
  }

  /**
   * Kopalnia: hałda urobku na pierwszym polu placu przed wejściem (wysokość według zapełnienia), a dopóki
   * kopalnia pracuje, górnik wywozi urobek z wylotu na hałdę i wraca, a koło kołowrotu się obraca.
   * Lekkie obrazki w kontenerze budowli, bez jednostek i szukania drogi; stoją, gdy kopalnia stoi.
   */
  private syncMine(s: GameState, b: Building, v: View, stamp: number, show: boolean): void {
    const tier = Math.max(1, Math.min(3, workTier(s, b))) as 1 | 2 | 3;
    const cv = MINE_CANVAS[tier];
    const dispW = (Math.ceil(cv.w / 2) + 2) * 2, dispH = (Math.ceil(cv.h / 2) + 2) * 2;
    const at = (x: number, y: number) => ({ x: 2 + x - dispW / 2, y: 2 + y - cv.origin * dispH });
    if (!v.mine || v.mine.tier !== tier) {
      if (v.mine) for (const img of [v.mine.heap, v.mine.hauler, v.mine.wheel]) img.destroy();
      const spot = MINE_WHEEL[tier];
      const hub = spot ? at(spot.x, spot.y) : { x: 0, y: 0 };
      const heap = this.add.image(0, 0, ensureHeapTexture(this, 1)).setOrigin(0.5, HEAP_ORIGIN).setScale(2).setVisible(false);
      const hauler = this.add.image(0, 0, ensureHaulerTexture(this, tier === 1 ? 'barrow' : 'cart', true, false)).setOrigin(0.5, HAULER_ORIGIN).setScale(2).setVisible(false);
      const wheel = this.add.image(hub.x, hub.y, ensureWheelTexture(this, spot?.r ?? 8, 0)).setScale(2).setVisible(false);
      v.root.add([heap, wheel, hauler]);
      v.mine = { heap, hauler, wheel, tier };
    }
    const m = v.mine;
    const lands = show ? mineLands(s, b) : [];
    const w = s.map.w;
    const heapAt = lands.length ? { x: ((lands[0] % w) + 0.5) * TS - v.x, y: (Math.floor(lands[0] / w) + 0.72) * TS - v.y } : at(...MINE_HEAP_SPOT[tier]);
    const stage = show ? heapStage(s, b) : 0;
    m.heap.setVisible(stage > 0).setPosition(heapAt.x, heapAt.y);
    if (stage > 0) m.heap.setTexture(ensureHeapTexture(this, stage));
    // pracuje: bez postoju i z górnikami (rywal w multiplayerze nie zna obsady, widzi tylko postój)
    const working = show && !b.stall && minesRules(s, b.faction) && (b.workers > 0 || (!!s.network && b.faction !== 0));
    const spot = MINE_WHEEL[tier];
    m.wheel.setVisible(working && !!spot);
    if (working && spot) m.wheel.setTexture(ensureWheelTexture(this, spot.r, Math.floor(stamp / 170) % 3));
    if (!working) { m.hauler.setVisible(false); return; }
    // kurs: z wylotu z urobkiem na hałdę, wysypanie, powrót pustym wózkiem, chwila w sztolni
    const mouth = at(...MINE_MOUTH[tier]);
    const phase = ((stamp / 7000 + hash2(b.x, b.y, 91)) % 1 + 1) % 1;
    const out = phase < 0.42, dump = phase >= 0.42 && phase < 0.5, back = phase >= 0.5 && phase < 0.92;
    if (!out && !dump && !back) { m.hauler.setVisible(false); return; }
    const k = out ? phase / 0.42 : dump ? 1 : 1 - (phase - 0.5) / 0.42;
    const tx = heapAt.x - 10, ty = heapAt.y + 2;
    const x = mouth.x + (tx - mouth.x) * k, y = mouth.y + 3 + (ty - mouth.y - 3) * k;
    const step = Math.floor(stamp / 220) % 2 === 1 && !dump;
    m.hauler.setVisible(true).setPosition(Math.round(x), Math.round(y)).setFlipX(back ? tx > mouth.x : tx < mouth.x)
      .setTexture(ensureHaulerTexture(this, tier === 1 ? 'barrow' : 'cart', out, step));
  }

  /** pełne magazyny materiałów według frakcji, liczone raz na klatkę (storageCap przegląda osady) */
  private matFull = { at: -1, by: new Map<number, boolean>() };

  /**
   * Wyrąb Ludzi: skład z sągami przed chatą i drwal rąbiący przy pniaku (gramatyka rozbudowy, plan z 25.10).
   * Postój (brak drwali, zalanie): pusty plac, nikt nie rąbie. Praca: sąg rośnie z poziomem zakładu.
   * Pełny magazyn materiałów państwa: przepełniony skład, sygnał, że drewno przepada. Rywal w multiplayerze
   * nie zna obsady ani zapasów, więc widzi tylko pracę według poziomu. Inne style mają własne rekwizyty.
   */
  private syncLumber(s: GameState, b: Building, v: View, stamp: number, show: boolean): void {
    const style = (b.origin && FACTIONS[b.origin]?.style) || fdef(s, b.faction).style;
    if (drawnStyle(style) !== 'kin') return;
    if (!v.lumber) {
      const pile = this.add.image(0, 0, ensureWoodpileTexture(this, 1)).setOrigin(0.5, WOODPILE_ORIGIN).setScale(2).setVisible(false);
      const man = this.add.image(0, 0, ensureWoodmanTexture(this, false)).setOrigin(WOODMAN_ORIGIN.x, WOODMAN_ORIGIN.y).setScale(2).setVisible(false);
      v.root.add([pile, man]);
      v.lumber = { pile, man };
    }
    const tier = Math.max(1, Math.min(3, workTier(s, b)));
    // poziom 1 to zwykła budowla 48×48 (podstawa 38, oparcie 0,72); poziomy 2–3 to LUMBER_CANVAS, ta sama podstawa na mapie
    const cv = tier > 1 ? LUMBER_CANVAS : { w: 48, h: 48, base: 38, origin: 0.72 };
    const dispW = (Math.ceil(cv.w / 2) + 2) * 2, dispH = (Math.ceil(cv.h / 2) + 2) * 2;
    const at = (x: number, dy: number) => ({ x: 2 + x - dispW / 2, y: 2 + cv.base + dy - cv.origin * dispH });
    const working = show && !flooded(s, b.x, b.y) && (b.workers > 0 || (!!s.network && b.faction !== 0));
    let full = false;
    if (working && (!s.network || b.faction === 0)) {
      if (this.matFull.at !== stamp) this.matFull = { at: stamp, by: new Map() };
      full = this.matFull.by.get(b.faction) ?? (s.factions[b.faction].res.mat >= storageCap(s, b.faction, 'mat') - 0.5);
      this.matFull.by.set(b.faction, full);
    }
    const stage = !working ? 0 : full ? 4 : tier;
    const { pile, man } = v.lumber;
    pile.setVisible(stage > 0);
    if (stage > 0) {
      const p = at(...LUMBER_STORE);
      pile.setPosition(p.x, p.y).setTexture(ensureWoodpileTexture(this, stage));
    }
    man.setVisible(working);
    if (!working) return;
    // rąbanie: siekiera wzniesiona, uderzenie, chwila przerwy; każdy wyrąb w innej fazie
    const phase = ((stamp / 1300 + hash2(b.x, b.y, 57)) % 1 + 1) % 1;
    const m = at(...LUMBER_WOODMAN);
    man.setPosition(m.x, m.y).setTexture(ensureWoodmanTexture(this, phase > 0.55 && phase < 0.75));
  }

  /** pociski łukiem (sim/siege): kamień w locie i cień w miejscu uderzenia, który ciemnieje przed lądowaniem */
  private shellViews = new Map<number, Phaser.GameObjects.Image>();
  private shellGfx: Phaser.GameObjects.Graphics | null = null;
  private netClock = { t: -1, at: 0 };

  /** czas symulacji do płynnej oprawy: w grze lokalnej z ułamkiem kroku, w sieci od ostatniej aktualizacji */
  private simNow(s: GameState): number {
    if (!s.network) return s.time + (game.speed > 0 && !s.outcome ? this.acc : 0);
    const now = performance.now();
    if (s.time !== this.netClock.t) this.netClock = { t: s.time, at: now };
    return s.time + Math.min(0.3, ((now - this.netClock.at) / 1000) * (game.speed || 0));
  }

  private syncShells(s: GameState, live: boolean): void {
    const g = (this.shellGfx ??= this.add.graphics().setDepth(9.9));
    g.clear();
    const t = this.simNow(s);
    const seen = new Set<number>();
    for (const sh of s.shells ?? []) {
      // gra lokalna: tylko pociski, których wyrzut albo cel widać; widok sieciowy dostaje już tylko takie
      if (live && !s.network && !isVisible(s, sh.x, sh.y) && !isVisible(s, sh.x0, sh.y0)) continue;
      seen.add(sh.id);
      let img = this.shellViews.get(sh.id);
      if (!img) {
        img = this.add.image(0, 0, ensureShellTexture(this, !!sh.amber, !!sh.siege)).setScale(2).setDepth(30);
        this.shellViews.set(sh.id, img);
      }
      const span = Math.max(0.05, sh.t1 - sh.t0);
      const p = Math.max(0, Math.min(1, (t - sh.t0) / span));
      const gx = (sh.x0 + (sh.x - sh.x0) * p) * TS, gy = (sh.y0 + (sh.y - sh.y0) * p) * TS;
      const lift = sh.arc * TS * 4 * p * (1 - p);
      img.setPosition(gx, gy - lift).setRotation(p * 7);
      // cień kamienia na ziemi i znak miejsca uderzenia: im bliżej lądowania, tym wyraźniejszy
      g.fillStyle(0x0a0a14, 0.22).fillEllipse(gx, gy, 10 - 4 * Math.sin(p * Math.PI), 5 - 2 * Math.sin(p * Math.PI));
      const r = sh.radius * TS;
      g.fillStyle(sh.faction === 0 ? 0x2a1c10 : 0x3a0e08, 0.08 + 0.2 * p).fillEllipse(sh.x * TS, sh.y * TS, r * 2 * (0.55 + 0.45 * p), r * (0.55 + 0.45 * p));
      g.lineStyle(1.5, sh.faction === 0 ? 0xf2d49a : 0xff8a6a, 0.25 + 0.5 * p).strokeEllipse(sh.x * TS, sh.y * TS, r * 2, r);
    }
    for (const [id, img] of this.shellViews) if (!seen.has(id)) { img.destroy(); this.shellViews.delete(id); }
  }

  /** złoża rudy: skałki z żyłą na odkrytych polach; znikają pod postawioną na nich kopalnią */
  private syncDeposits(s: GameState, live: boolean, stamp: number): void {
    const explored = s.map.explored, w = s.map.w;
    for (const d of s.deposits ?? []) {
      const sig = `${d.x},${d.y},${d.rich ? 1 : 0}`;
      let dv = this.depositViews.get(d.id);
      if (dv && dv.sig !== sig) { dv.img.destroy(); dv = undefined; }
      if (!dv) {
        const img = this.add.image(d.x * TS + 16, d.y * TS + 16, ensureDepositTexture(this, !!d.rich)).setOrigin(0.5, DEPOSIT_ORIGIN).setScale(2).setDepth(10 + (d.y * TS + 15) / 10000);
        dv = { img, sig, seen: stamp };
        this.depositViews.set(d.id, dv);
      }
      dv.seen = stamp;
      dv.img.setVisible((!live || explored[d.y * w + d.x] === 1) && !buildingAt(s, d.x, d.y));
    }
    for (const [id, dv] of this.depositViews) if (dv.seen !== stamp) { dv.img.destroy(); this.depositViews.delete(id); }
  }

  /** obłoczek kurzu z budowy (tylko prezentacja; najwyżej kilkadziesiąt naraz) */
  private dustCount = 0;
  private dust(x: number, y: number): void {
    if (this.dustCount > 40) return;
    this.dustCount++;
    const d = this.add.circle(x, y, 2 + Math.random() * 2, 0xd8c8a8, 0.75).setDepth(19);
    this.tweens.add({ targets: d, y: y - 10 - Math.random() * 8, x: x + (Math.random() - 0.5) * 8, scale: 2.2, alpha: 0, duration: 700 + Math.random() * 500, onComplete: () => { d.destroy(); this.dustCount--; } });
  }

  private syncObjects(dt: number): void {
    const s = this.view!;
    const live = game.state === s;
    const stamp = this.time.now;
    const sel = game.selection;
    const explored = s.map.explored;
    const w = s.map.w;
    const wallNow=performance.now();
    const renderTime=s.network?this.motion.advance(wallNow):0;
    if(s.network)this.ownedMotion.advance(wallNow);
    const selected = new Set(sel.units);
    // poza kadrem (z zapasem) nie rysujemy jednostek ani ich pasków
    const cam = this.cameras.main.worldView;
    const cx0 = cam.x - TS * 2, cx1 = cam.right + TS * 2, cy0 = cam.y - TS * 3, cy1 = cam.bottom + TS * 2;
    // oddalona kamera: żołnierze rysowani mniejsi, żeby wielka armia nie zlewała się w mrowie
    const us = unitScale(this.cameras.main.zoom);

    for (const u of s.units) {
      if(s.network&&this.motionVisible&&!this.motionVisible.has(u.id))continue;
      const point=s.network?(u.faction===0?this.ownedMotion.position(u.id):this.motion.position(u.id,renderTime)):null;
      const targetX = (point?.x ?? u.x) * TS;
      const targetY = (point?.y ?? u.y) * TS;
      const def = UNITS[u.type];
      let v = this.views.get(u.id);
      if (!v) {
        const fd = fdef(s, u.faction);
        const key = ensureUnitTexture(this, u.type, u.faction, fd.css, def.size, fd.style, 'idle', !!u.amberCore, u.herd ?? 0);
        v = this.makeView(key, targetX, targetY, creatureOriginY(u.type, def.size), def.size);
        v.sprite.setY(4);
        if (unitHasPoses(u.type, fd.style)) v.poses = { type: u.type, faction: u.faction, css: fd.css, size: def.size, style: fd.style, frame: 'idle', strikeUntil: 0 };
        this.views.set(u.id, v);
      }
      v.seen = stamp;
      const k = Math.min(1, dt * 14);
      const ddx = targetX - v.x;
      if (Math.abs(ddx) > 0.4) v.sprite.setFlipX(ddx < 0);
      if (s.network) {
        v.x=targetX;v.y=targetY;
      } else {
        v.x += (targetX - v.x) * k;
        v.y += (targetY - v.y) * k;
        if (Math.abs(targetX - v.x) > TS * 3) (v.x = targetX), (v.y = targetY);
      }
      v.root.setPosition(v.x, v.y).setDepth(10 + v.y / 10000);
      const onScreen = v.x > cx0 && v.x < cx1 && v.y > cy0 && v.y < cy1;
      const visible = onScreen && (!live || u.faction === 0 || (unitSeen(s, u)&&(!s.network||!this.motionVisible||this.motionVisible.has(u.id))));
      v.root.setVisible(visible);
      if (!visible) continue;
      // olbrzymy (Lewiatan, Dźwigacz, karawana) zostają w pełnej skali: mają przytłaczać
      const sc = def.size >= 2 || passiveTarget(u) ? 1 : us;
      if (v.scale !== sc) {
        v.scale = sc;
        v.sprite.setScale(2 * sc);
        (v.root.list[0] as Phaser.GameObjects.Image).setScale(2 * def.size * sc);
        v.barSig = -1;
      }
      const moving = s.network ? Math.abs(u.x * TS-v.x)+Math.abs(u.y * TS-v.y)>0.5 : u.pathIdx < u.path.length;
      if (v.poses) {
        // klatki: atak tuż po ciosie lub strzale, w marszu krok co 170 ms; moment trafienia ustala symulacja
        const p = v.poses;
        const frame = isWildType(p.type) ? wildPose(u, moving, stamp, p.strikeUntil) : stamp < p.strikeUntil ? 'strike' : moving && Math.floor(stamp / 170 + u.id * 0.37) % 2 === 1 ? 'step' : 'idle';
        if (frame !== p.frame || p.core !== !!u.amberCore || (p.herd ?? 0) !== (u.herd ?? 0)) {
          p.frame = frame;
          p.core = !!u.amberCore;
          p.herd = u.herd ?? 0;
          v.sprite.setTexture(ensureUnitTexture(this, p.type, p.faction, p.css, p.size, p.style, frame, p.core, p.herd));
        }
      }
      v.sprite.setY((4 + (moving ? Math.sin(stamp / 70 + u.id) * 1.2 : 0)) * sc);
      if ((u.faction === 3 && !u.wild) || u.type === 'shard' || u.type === 'mirror') v.sprite.setY((2 + Math.sin(stamp / 300 + u.id) * 1.5) * sc);
      if (passiveTarget(u) && !u.wild) v.sprite.setY(4 + (moving ? Math.sin(stamp / (u.type === 'shellback' ? 210 : 120) + u.id) * .65 : Math.sin(stamp / 1300 + u.id) * .2));
      const picked = selected.has(u.id) || sel.foreignUnit === u.id;
      const special = ['shellback', 'caravan', 'leviathan', 'warden_of_deep', AUROCHS].includes(u.type);
      if (special) {
        const show = picked || (this.cameras.main.zoom >= 1 && u.type !== 'warden_of_deep');
        if (show && !v.label) {
          v.label = this.add.text(0, 0, '', { fontFamily: 'Georgia, serif', fontSize: '12px', color: '#e8e4cc', backgroundColor: '#171b20e8', padding: { x: 6, y: 3 } }).setOrigin(.5, 1).setResolution(2);
          v.root.add(v.label);
        }
        if (v.label) {
          v.label.setVisible(show);
          if (show) v.label.setText(creatureInfo(s, u)?.label || def.name).setY(v.sprite.y - v.sprite.displayHeight * v.sprite.originY - 9).setScale(1 / this.cameras.main.zoom);
        }
      }
      const f = Math.max(0, u.hp / def.hp);
      const r = rank(u);
      // pasek zdrowia i romby rangi zmieniają się rzadko: przerysowanie tylko po zmianie
      const sig = (picked || u.hp < def.hp ? 1 + Math.round(f * 64) : 0) * 8 + r;
      if (sig === v.barSig) continue;
      v.barSig = sig;
      v.bar.clear();
      const top = v.sprite.y - v.sprite.displayHeight * v.sprite.originY - 4;
      if (picked || u.hp < def.hp) {
        const bw = 16 * Math.max(1, def.size);
        v.bar.fillStyle(0x000000, 0.6).fillRect(-bw / 2 - 1, top - 1, bw + 2, 4);
        v.bar.fillStyle(f > 0.5 ? 0x8fd16a : f > 0.25 ? 0xe8c24a : 0xe0533d, 1).fillRect(-bw / 2, top, bw * f, 2);
      }
      // weterani: złote romby nad jednostką, widoczne zawsze
      for (let i = 0; i < r; i++) {
        const x = (i - (r - 1) / 2) * 5;
        const y = top - 6;
        v.bar.fillStyle(0x1b1622, 1).fillTriangle(x - 3, y, x, y - 3.5, x + 3, y).fillTriangle(x - 3, y, x, y + 3.5, x + 3, y);
        v.bar.fillStyle(0xffd36a, 1).fillTriangle(x - 2, y, x, y - 2.5, x + 2, y).fillTriangle(x - 2, y, x, y + 2.5, x + 2, y);
      }
    }

    const specimenIds=new Set(s.showcase?.items.filter(i=>i.district==='fortifications'&&i.category==='settlement').map(i=>i.entityId)??[]);
    for (const st of s.settlements) {
      const fac = fdef(s, st.faction);
      let v = this.views.get(st.id);
      const key = ensureHearthTexture(this, fac.style, fac.css, st.level ?? 1);
      if (!v) {
        v = this.makeView(key, st.x * TS + 16, st.y * TS + 16, 0.7);
        v.label = this.add.text(0, -40, '', { fontFamily: 'Georgia, serif', fontSize: '13px', color: '#fff', stroke: '#14111c', strokeThickness: 4 }).setOrigin(0.5).setResolution(2);
        v.root.add(v.label);
        this.views.set(st.id, v);
      }
      if (v.key !== key) {
        v.sprite.setTexture(key).setOrigin(0.5, (st.level ?? 1) > 1 ? 0.8 : 0.7);
        v.key = key;
        v.label!.setY((st.level ?? 1) > 1 ? -54 : -40);
      }
      v.seen = stamp;
      const vis = !live || explored[st.y * w + st.x] === 1;
      v.root.setVisible(vis).setDepth(10 + (st.y * TS + 16) / 10000);
      v.label!.setText(`${st.isCapital ? '★ ' : ''}${st.name}${'◆'.repeat((st.level ?? 1) - 1) ? ' ' + '◆'.repeat((st.level ?? 1) - 1) : ''}${st.raise ? ` » ${LEVELS[st.raise.level - 1].name}` : ''}  ${Math.floor(st.pop)}`);
      // Phaser przerysowuje canvas tekstu po KAŻDYM setColor, także przy tym samym kolorze.
      if (v.label!.style.color !== fac.css) v.label!.setColor(fac.css);
      v.label!.setVisible(!specimenIds.has(st.id));
      const gm = garrisonMax(s, st);
      // rozbudowa w toku: rusztowania wokół ogniska i złoty pasek postępu pod nazwą
      const raise = st.raise;
      const scaffold = raise ? ensureScaffoldTexture(this, fac.style, 'h', fac.css) : null;
      if (scaffold && !v.scaffold) {
        v.scaffold = this.add.image(0, 0, scaffold).setOrigin(0.5, 0.8125).setScale(2);
        v.root.addAt(v.scaffold, 2);
      } else if (!scaffold && v.scaffold) {
        v.scaffold.destroy();
        v.scaffold = undefined;
      }
      const garrison = vis && (st.garrison < gm - 0.5 || sel.settlement === st.id) ? Math.max(0, st.garrison / gm) : -1;
      const done = raise && vis ? Math.max(0, Math.min(1, 1 - raise.left / raise.total)) : -1;
      if (this.barChanged(v, 20, garrison, done, v.label!.y)) {
        if (garrison >= 0) {
          v.bar.fillStyle(0x000000, 0.6).fillRect(-21, -31, 42, 5);
          v.bar.fillStyle(0x7fb8ff, 1).fillRect(-20, -30, 40 * garrison, 3);
        }
        if (done >= 0) {
          const y = v.label!.y + 10;
          v.bar.fillStyle(0x000000, 0.65).fillRect(-27, y - 1, 54, 6);
          v.bar.fillStyle(0xffd36a, 1).fillRect(-26, y, 52 * done, 4);
        }
      }
      if (raise && vis) {
        if (Math.random() < dt / 0.5) this.dust(v.x + (Math.random() - 0.5) * 70, v.y + 6 + Math.random() * 6);
      }
    }

    for (const b of s.buildings) {
      if (b.type === 'hearth') continue;
      let v = this.views.get(b.id);
      // wygląd budowli zależy od frakcji i (dla chat) sąsiadów: sprawdzamy go co sekundę, nie co klatkę
      let key = v?.key ?? '';
      const wallDef = BUILDINGS[b.type].wall;
      const tier = workTier(s, b);
      const textureDirty = !v || v.texFaction !== b.faction || v.texTier !== tier || v.texOrigin !== b.origin || stamp - (v.texAt ?? 0) > 1000;
      if (textureDirty) {
        const owner = fdef(s, b.faction);
        const fac = b.origin && FACTIONS[b.origin] ? { ...owner, style: FACTIONS[b.origin].style } : owner;
        if (wallDef) {
          key = this.fortificationTexture(s,b.type,b.faction,b.x,b.y,b.origin);
        } else key = ensureBuildingTexture(this, b.type, fac.style, fac.css);
        if (b.type === 'huts') {
          const dense = neighbours(s, 'huts', b.x, b.y, b.faction, b.id) >= 2 ? 3 : 0;
          key = ensureHutTexture(this, fac.style, fac.css, (Math.floor(hash2(b.x, b.y, 17) * 3) % 3) + dense);
        }
        // rozbudowany zakład ma własną bryłę (Zagroda, Leśniczówka, Skraplarnia i poziom 3)
        if (tier > 1 && b.type !== 'stables') {
          const work = ensureWorkTexture(this, b.type, tier, fac.style, fac.css);
          key = work.key;
          this.workOrigins.set(key, work.origin);
        }
        // Kopalnia: bryła poziomu przy skale; hałdę, górnika i koło dokłada syncMine
        if (b.type === 'mine') {
          const mine = ensureMineTexture(this, tier, fac.css);
          key = mine.key;
          this.workOrigins.set(key, mine.origin);
        }
        // Stajnie w świecie z hodowlą: bryła etapu z pustym wybiegiem, bladorogi dokłada syncPen
        const stable = b.type === 'stables' && mountsOn(s) ? ensureStableTexture(this, tier, fac.style, fac.css) : null;
        if (stable) {
          key = stable.key;
          this.workOrigins.set(key, stable.origin);
        }
      }
      if (!v) {
        // lekkie przesunięcie od siatki, żeby zabudowa nie wyglądała jak szachownica
        const still = b.type === 'farm' || b.type === 'nets' || b.type === 'tower' || b.type === 'mine' || wallDef;
        const jx = still ? 0 : Math.round((hash2(b.x, b.y, 3) - 0.5) * 3) * 2;
        const jy = still ? 0 : Math.round((hash2(b.x, b.y, 5) - 0.5) * 2) * 2;
        v = this.makeView(key, b.x * TS + 16 + jx, b.y * TS + 16 + jy, wallDef ? WALL_ORIGIN_Y : b.type === 'tower' ? TOWER_CANVAS.originY : this.workOrigins.get(key) ?? 0.72);
        (v.root.list[0] as Phaser.GameObjects.Image).setVisible(false);
        // pola i sieci są malowane na ziemi, sprite służy tylko podczas budowy
        if (b.type === 'farm' || b.type === 'nets') v.sprite.setVisible(false);
        this.views.set(b.id, v);
      }
      if (textureDirty) {
        v.texFaction = b.faction;
        v.texTier = tier;
        v.texOrigin = b.origin;
        v.texAt = stamp;
      }
      if (v.key !== key) {
        v.sprite.setTexture(key);
        v.key = key;
        if (isWork(b.type) || b.type === 'stables') v.sprite.setOrigin(0.5, this.workOrigins.get(key) ?? 0.72);
      }
      // Pola i Sieci są malowane na ziemi; Zagroda i Folwark mają na swoim polu zabudowę
      if (b.type === 'farm' || b.type === 'nets') v.sprite.setVisible(tier > 1);
      v.seen = stamp;
      const vis = !live || explored[b.y * w + b.x] === 1;
      v.root.setVisible(vis).setDepth(10 + (b.y * TS + 16) / 10000);
      // budowla ras graczy wyrasta od dołu w rusztowaniu; mury, wieże i pola jak dotąd półprzezroczyste
      const building = b.progress < 1;
      // rozbudowa zakładu: rusztowanie wokół pracującego zakładu i złoty pasek postępu
      const raising = !building && !!b.upgrade;
      const frame = !wallDef && b.type !== 'tower' && b.type !== 'farm' && b.type !== 'nets';
      const scaffold = (building && frame) || raising ? ensureScaffoldTexture(this, fdef(s, b.faction).style, 'b') : null;
      if (scaffold) {
        if (!v.scaffold) {
          v.scaffold = this.add.image(0, 0, scaffold).setOrigin(0.5, 0.72).setScale(2);
          v.root.add(v.scaffold);
        }
        if (v.scaffold.texture.key !== scaffold) v.scaffold.setTexture(scaffold);
        if (building) {
          const h = v.sprite.frame.height;
          const reveal = 0.18 + 0.82 * b.progress;
          const top = Math.floor((h - 5) * (1 - reveal));
          v.sprite.setAlpha(1).setCrop(0, top, v.sprite.frame.width, h - top);
        } else v.sprite.setAlpha(1).setCrop();
        if (vis && Math.random() < dt / 1.4) this.dust(v.x + (Math.random() - 0.5) * 34, v.y + 8);
      } else {
        if (v.scaffold) {
          v.scaffold.destroy();
          v.scaffold = undefined;
          v.sprite.setCrop();
        }
        v.sprite.setAlpha(building ? 0.45 + b.progress * 0.4 : 1);
      }
      // ukończenie budowy albo rozbudowy: budowla podskakuje, a z rusztowań opada kurz
      if (((v.building && !building) || (v.raising && !raising)) && vis && live) {
        this.tweens.add({ targets: v.sprite, scaleX: 2.18, scaleY: 2.18, duration: 120, yoyo: true, ease: 'Quad.easeOut' });
        for (let k = 0; k < 5; k++) this.dust(v.x + (k - 2) * 8, v.y + 6);
      }
      v.building = building;
      v.raising = raising;
      const def = factionBuilding(s, b.faction, b.type, b.origin);
      const top = def.wall ? -22 : b.type === 'tower' ? TOWER_BAR_Y : -30;
      const barMode = !vis ? 0 : building ? 1 : raising ? 2 : b.hp < def.hp || sel.building === b.id ? 3 : 0;
      const barValue = barMode === 1 ? b.progress : barMode === 2 ? Math.max(0, Math.min(1, 1 - b.upgrade!.left / b.upgrade!.total)) : barMode === 3 ? b.hp / def.hp : 0;
      if (this.barChanged(v, barMode, barValue, barMode === 3 ? top : 0)) {
        if (vis && building) {
          v.bar.fillStyle(0x000000, 0.6).fillRect(-13, 10, 26, 4);
          v.bar.fillStyle(0xf2c14e, 1).fillRect(-12, 11, 24 * b.progress, 2);
        } else if (vis && raising) {
          const u = b.upgrade!;
          v.bar.fillStyle(0x000000, 0.65).fillRect(-17, 10, 34, 6);
          v.bar.fillStyle(0xffd36a, 1).fillRect(-16, 11, 32 * Math.max(0, Math.min(1, 1 - u.left / u.total)), 4);
        } else if (vis && (b.hp < def.hp || sel.building === b.id)) {
          v.bar.fillStyle(0x000000, 0.6).fillRect(-13, top, 26, 4);
          v.bar.fillStyle(0x8fd16a, 1).fillRect(-12, top + 1, 24 * (b.hp / def.hp), 2);
        }
      }
      if (b.type === 'stables') this.syncPen(s, b, v, stamp, vis && b.progress >= 1 && mountsOn(s));
      if (b.type === 'mine') this.syncMine(s, b, v, stamp, vis && b.progress >= 1);
      if (b.type === 'lumber') this.syncLumber(s, b, v, stamp, vis && b.progress >= 1);
    }
    this.syncDeposits(s, live, stamp);

    for (const site of s.sites) {
      let v = this.views.get(site.id);
      // Strażnica: ruina albo wieża obsadzona, z proporcem w kolorze załogi
      const stronghold = isStronghold(site);
      const holder = stronghold && manned(site) ? garrisonOf(site) : -1;
      const key = stronghold ? ensureStrongholdTexture(this, holder >= 0 ? s.factions[holder]?.css ?? fdef(s, holder).css : undefined) : lairTextureKey(site) ?? SITES[site.type].icon;
      if (!v) {
        const frame = siteFrame(site.type);
        v = this.makeView(key, site.x * TS + 16, site.y * TS + 16, frame.root / frame.h);
        (v.root.list[0] as Phaser.GameObjects.Image).setVisible(false);
        this.views.set(site.id, v);
      } else if (v.key !== key) {
        v.sprite.setTexture(key);
        v.key = key;
      }
      v.seen = stamp;
      const vis = !live || explored[site.y * w + site.x] === 1;
      v.root.setVisible(vis).setDepth(10 + (site.y * TS + 16) / 10000);
      const siteDef = SITES[site.type];
      const barMode = vis ? 10 + (siteDef.event ? 1 : 0) + (site.visited ? 2 : 0) + (sel.site === site.id ? 4 : 0) : 0;
      if (!this.barChanged(v, barMode, vis ? site.hp : 0, vis ? siteDef.hostileHp ?? 0 : 0, vis ? holder : -1)) continue;
      // The building stays solid after a visit; the small seal carries status.
      if (vis && SITES[site.type].event) {
        v.bar.lineStyle(1, site.visited ? 0x97ac9b : 0xe1c285, 1);
        v.bar.strokeCircle(0, 12, 3);
        if (!site.visited) v.bar.fillStyle(0xe1c285,1).fillCircle(0,12,1.5);
      }
      if (vis && site.hp > 0 && SITES[site.type].hostileHp) {
        const max = SITES[site.type].hostileHp!;
        if (site.hp < max) {
          v.bar.fillStyle(0x000000, 0.6).fillRect(-13, -32, 26, 4);
          v.bar.fillStyle(0xe0533d, 1).fillRect(-12, -31, 24 * (site.hp / max), 2);
        }
      }
      // wytrzymałość obsadzonej Strażnicy: widać, ile zostało do skruszenia
      if (vis && holder >= 0 && (site.hp < WATCHTOWER_HP || game.selection.site === site.id)) {
        v.bar.fillStyle(0x000000, 0.6).fillRect(-20, -128, 40, 4);
        v.bar.fillStyle(holder === 0 ? 0x8fd16a : 0xe0533d, 1).fillRect(-19, -127, 38 * (site.hp / WATCHTOWER_HP), 2);
      }
    }

    for (const [id, v] of this.views) {
      if (v.seen !== stamp) {
        v.root.destroy();
        this.views.delete(id);
      }
    }
  }

  /** Diagnostyka dostępna wyłącznie po świadomym naciśnięciu F8. */
  private refreshNetDebug(deltaMs:number):void {
    if(!this.netDebug)return;
    const active=this.showNetDebug&&!!game.state;
    if(!active){this.netDebug.style.display='none';return;}
    this.netDebug.style.display='block';
    const now=performance.now();
    if(!this.debugStartedAt)this.debugStartedAt=now;
    this.debugFrames++;
    const rawMs=this.game.loop.rawDelta||deltaMs;
    this.frameWindow.record(rawMs);
    if(rawMs>34)this.debugSlowFrames++;
    if(now<this.nextNetDebug)return;
    const elapsed=Math.max(1,now-this.debugStartedAt);
    const fps=Math.round(this.debugFrames*1000/elapsed);
    const stats=this.motion.stats(),owned=this.ownedMotion.stats(),net=network.metrics();
    const frames=this.frameWindow.stats();
    this.netDebug.textContent=[
      `${game.state?.network?'MULTIPLAYER':'SINGLEPLAYER'} | F8 ukryj`,
      `FPS: ${fps}  klatki >34ms: ${this.debugSlowFrames}`,
      `Klatka p50/p95/p99: ${frames.median.toFixed(1)}/${frames.p95.toFixed(1)}/${frames.p99.toFixed(1)} ms`,
      `Ostatnie ${frames.count} klatek: max ${frames.max.toFixed(1)} ms  >50ms: ${frames.over50}`,
      ...(game.state?.network?[
      `Ping: ${net.pingLabel}  RTT jitter: ${net.pingJitter}ms`,
      `Rozkaz -> serwer -> odpowiedz: ${net.commandLabel}`,
      'Wlasne jednostki: trasa + ciagla korekta',
      `Pozycje: ${net.motionHz} Hz  JSON: ${(net.bytesPerSec/1000).toFixed(1)} tys. znakow/s`,
      `Bufor ruchu: ${stats.delayMs}ms  jitter: ${stats.jitterMs}ms`,
      `Bufor interp. (inne): ${stats.lagMs}ms  wyczerpania: ${stats.underruns}`,
      `Horyzont wlasny: ${owned.leadMs}ms  oczekujace: ${owned.pending}  limity: ${owned.holds}`,
      `Korekty: ${owned.corrections}  max blad: ${owned.maxError.toFixed(2)} pola`,
      `Klatki w buforze: ${stats.bufferedFrames}`,
      ]:[]),
    ].join('\n');
    this.debugFrames=0;this.debugSlowFrames=0;this.debugStartedAt=now;this.nextNetDebug=now+500;
  }

  /** dym z ognisk widocznych osad: świat wygląda na zamieszkany */
  private smoke(s: GameState): void {
    const now = this.time.now;
    if (now < this.nextSmoke) return;
    this.nextSmoke = now + 260;
    const view = this.cameras.main.worldView;
    for (const st of s.settlements) {
      const x = st.x * TS + 16 + (st.faction === 0 ? 0 : 0);
      const y = st.y * TS - 6;
      if (!view.contains(x, y) || s.map.explored[st.y * s.map.w + st.x] === 0 || Math.random() > 0.55) continue;
      const style = fdef(s, st.faction).style;
      const tint = style === 'spore' ? 0xd9a6e0 : style === 'glass' ? 0xbff4ff : 0xb9b4ad;
      const p = this.add.image(x + (Math.random() - 0.5) * 6, y, 'dot').setTint(tint).setDepth(19).setAlpha(0.55).setScale(1.2);
      this.tweens.add({ targets: p, y: y - 26 - Math.random() * 12, x: p.x + 6 + Math.random() * 8, alpha: 0, scale: 2.6, duration: 2200, onComplete: () => p.destroy() });
    }
  }

  // ------------------------------------------------------------ efekty

  private drawFx(): void {
    const s = this.view!;
    const live = game.state === s;
    const view = this.cameras.main.worldView;
    const near = (x: number, y: number) => x * TS > view.x - TS * 2 && x * TS < view.right + TS * 2 && y * TS > view.y - TS * 2 && y * TS < view.bottom + TS * 2;
    // wielka bitwa potrafi wygenerować setki efektów naraz; ponad ten limit pomijamy drobne błyski
    let budget = 90;
    while (fxQueue.length) {
      const fx = fxQueue.shift()!;
      if (!live) continue;
      if (fx.kind === 'toast') {
        game.emit('toast', fx.text, fx.tone);
        sound.play(fx.tone === 'tide' ? 'horn' : fx.tone === 'bad' || fx.tone === 'war' ? 'bad' : fx.tone === 'good' || fx.tone === 'discovery' ? 'good' : 'click');
        continue;
      }
      if (fx.kind === 'swing') {
        const v = this.views.get(fx.id);
        if (v?.poses) v.poses.strikeUntil = this.time.now + 190;
        if (v && v.root.visible) {
          this.tweens.add({ targets: v.sprite, x: Math.round(fx.dx * 5), y: v.sprite.y + Math.round(fx.dy * 4), duration: 70, yoyo: true, onComplete: () => v.sprite.setX(0) });
        }
        continue;
      }
      const x = 'x' in fx ? fx.x : fx.toX;
      const y = 'y' in fx ? fx.y : fx.toY;
      if (!isVisible(s, x, y) && fx.kind !== 'capture') continue;
      const onScreen = this.cameras.main.worldView.contains(x * TS, y * TS);
      if (onScreen || fx.kind === 'capture') {
        const map: Record<string, Parameters<typeof sound.play>[0]> = { shot: 'shot', hit: 'hit', death: 'death', built: 'build', capture: 'capture', heal: 'heal', rank: 'build', burst: 'death', launch: 'shot', impact: 'hit' };
        if (map[fx.kind]) sound.play(map[fx.kind]);
      }
      // efekty poza kadrem nie są widoczne: nie tworzymy dla nich obiektów ani animacji
      const seenFx = fx.kind === 'shot' ? near(fx.fromX, fx.fromY) || near(fx.toX, fx.toY) : near(x, y);
      if (!seenFx && fx.kind !== 'capture') continue;
      if ((fx.kind === 'shot' || fx.kind === 'hit' || fx.kind === 'heal') && --budget < 0) continue;
      switch (fx.kind) {
        case 'shot': {
          const fd = fdef(s, fx.faction);
          const shooter = fx.id !== undefined ? this.views.get(fx.id) : undefined;
          if (shooter?.poses) shooter.poses.strikeUntil = this.time.now + 220;
          // pocisk rasy (kamień, oszczep, strzała, bełt) leci tym samym torem i w tym samym czasie co dotąd
          const proj = ensureProjectileTexture(this, fd.style, fd.css);
          const d = proj
            ? this.add.image(fx.fromX * TS, fx.fromY * TS - 10, proj).setDepth(20).setScale(1.5).setRotation(Math.atan2(fx.toY - fx.fromY + 0.06, fx.toX - fx.fromX))
            : this.add.image(fx.fromX * TS, fx.fromY * TS - 10, 'dot').setTint(fd.color).setDepth(20).setScale(1.2).setBlendMode(Phaser.BlendModes.ADD);
          this.tweens.add({ targets: d, x: fx.toX * TS, y: fx.toY * TS - 8, duration: 170, onComplete: () => d.destroy() });
          break;
        }
        case 'hit': {
          const hv = fx.id !== undefined ? this.views.get(fx.id) : undefined;
          if (hv) {
            hv.sprite.setTintFill(0xffffff);
            this.time.delayedCall(70, () => hv.sprite.active && hv.sprite.clearTint());
          }
          const d = this.add.image(fx.x * TS, fx.y * TS - 8, 'dot').setDepth(20).setScale(0.6).setAlpha(0.9);
          this.tweens.add({ targets: d, scale: 2, alpha: 0, duration: 200, onComplete: () => d.destroy() });
          break;
        }
        case 'heal': {
          const healer = fx.id !== undefined ? this.views.get(fx.id) : undefined;
          if (healer?.poses) healer.poses.strikeUntil = this.time.now + 320;
          const d = this.add.image(fx.x * TS, fx.y * TS - 14, 'dot').setTint(0x8fe08a).setDepth(20).setScale(1.2);
          this.tweens.add({ targets: d, y: d.y - 14, alpha: 0, duration: 600, onComplete: () => d.destroy() });
          break;
        }
        case 'death': {
          const col = fdef(s, fx.faction).color;
          const p = this.add.particles(fx.x * TS, fx.y * TS - 6, 'dot', {
            speed: { min: 20, max: 70 },
            lifespan: 600,
            scale: { start: 1, end: 0 },
            tint: [col, 0xffffff],
            emitting: false,
          }).setDepth(20);
          p.explode(12);
          this.time.delayedCall(700, () => p.destroy());
          break;
        }
        case 'rank': {
          // nowa ranga weterana: złoty błysk i gwiazdy nad jednostką
          const ring = this.add.circle(fx.x * TS, fx.y * TS - 10, 5).setStrokeStyle(2, 0xffd36a).setDepth(21);
          this.tweens.add({ targets: ring, scale: 3.2, alpha: 0, duration: 650, onComplete: () => ring.destroy() });
          const star = this.add.text(fx.x * TS, fx.y * TS - 30, '★'.repeat(fx.rank), { fontFamily: 'Georgia, serif', fontSize: '13px', color: '#ffd36a', stroke: '#1b1622', strokeThickness: 3 }).setOrigin(0.5).setDepth(21).setResolution(2);
          this.tweens.add({ targets: star, y: star.y - 16, alpha: 0, duration: 1300, ease: 'Sine.easeOut', onComplete: () => star.destroy() });
          break;
        }
        case 'launch': {
          // wyrzut katapulty: ramię uderza w poprzeczkę (klatka strzału), unosi się kurz spod kół
          const shooter = fx.id !== undefined ? this.views.get(fx.id) : undefined;
          if (shooter?.poses) shooter.poses.strikeUntil = this.time.now + 650;
          for (let k = 0; k < 2; k++) this.dust(fx.x * TS + (k - 0.5) * 12, fx.y * TS + 6);
          break;
        }
        case 'impact': {
          // uderzenie kamienia: fala kurzu w promieniu, odłamki i drobny wstrząs przy pocisku oblężniczym
          const x = fx.x * TS, y = fx.y * TS;
          const ring = this.add.ellipse(x, y, 8, 4).setStrokeStyle(2, 0xd8c8a8, 0.9).setDepth(21);
          this.tweens.add({ targets: ring, scaleX: (fx.radius * TS * 2) / 8, scaleY: (fx.radius * TS) / 4, alpha: 0, duration: 380, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
          const p = this.add.particles(x, y - 4, 'dot', {
            speed: { min: 25, max: fx.heavy ? 120 : 80 }, angle: { min: 190, max: 350 }, gravityY: 160,
            lifespan: 700, scale: { start: fx.heavy ? 1.6 : 1.2, end: 0 }, tint: [0x9a958a, 0x6e5a44, 0xd8c8a8], emitting: false,
          }).setDepth(21);
          p.explode(fx.heavy ? 20 : 12);
          this.time.delayedCall(800, () => p.destroy());
          for (let k = 0; k < (fx.heavy ? 4 : 2); k++) this.dust(x + (Math.random() - 0.5) * fx.radius * TS * 1.4, y + (Math.random() - 0.5) * 8);
          if (fx.heavy && this.cameras.main.worldView.contains(x, y)) this.cameras.main.shake(70, 0.0018);
          break;
        }
        case 'burst': {
          // Pękacz: rozbłysk zarodników i fala, której zasięg odpowiada promieniowi wybuchu
          const ring = this.add.circle(fx.x * TS, fx.y * TS - 4, 6).setStrokeStyle(3, 0xffd36a).setDepth(21);
          this.tweens.add({ targets: ring, scale: (fx.radius * TS) / 6, alpha: 0, duration: 420, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
          const p = this.add.particles(fx.x * TS, fx.y * TS - 8, 'dot', {
            speed: { min: 30, max: 110 },
            lifespan: 900,
            scale: { start: 1.6, end: 0 },
            alpha: { start: 0.9, end: 0 },
            tint: [0xc95bd6, 0xffd36a, 0xe8c8ee],
            emitting: false,
          }).setDepth(21);
          p.explode(26);
          this.time.delayedCall(1000, () => p.destroy());
          this.cameras.main.shake(90, 0.0025);
          break;
        }
        case 'raised': {
          // osada ukończyła rozbudowę: złota fala, iskry w barwie właściciela i nazwa nowego poziomu
          const col = fdef(s, fx.faction).color;
          const x = fx.x * TS + 16, y = fx.y * TS + 6;
          for (const [delay, colr] of [[0, 0xffe39a], [160, col]] as const) {
            const ring = this.add.circle(x, y, 8).setStrokeStyle(3, colr).setDepth(21);
            this.tweens.add({ targets: ring, scale: 9, alpha: 0, delay, duration: 900, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
          }
          const p = this.add.particles(x, y - 18, 'dot', { speed: { min: 30, max: 120 }, angle: { min: 200, max: 340 }, gravityY: 90, lifespan: 1100, scale: { start: 1.6, end: 0 }, tint: [0xffe39a, col, 0xffffff], emitting: false }).setDepth(21);
          p.explode(36);
          this.time.delayedCall(1200, () => p.destroy());
          for (let k = 0; k < 8; k++) this.dust(x + (k - 3.5) * 9, y + 10);
          const name = LEVELS[fx.level - 1]?.name ?? '';
          const txt = this.add.text(x, y - 60, name, { fontFamily: 'Georgia, serif', fontSize: '18px', color: '#ffe39a', stroke: '#14111c', strokeThickness: 4 }).setOrigin(0.5).setDepth(22).setResolution(2);
          this.tweens.add({ targets: txt, y: txt.y - 26, alpha: 0, delay: 500, duration: 1600, ease: 'Sine.easeOut', onComplete: () => txt.destroy() });
          break;
        }
        case 'built':
        case 'reveal':
        case 'capture': {
          const col = fx.kind === 'capture' ? fdef(s, fx.faction).color : fx.kind === 'reveal' ? 0x9fe8ff : 0xffe39a;
          const ring = this.add.circle(fx.x * TS + (fx.kind === 'built' ? 16 : 0), fx.y * TS + (fx.kind === 'built' ? 16 : 0), 6).setStrokeStyle(2, col).setDepth(20);
          this.tweens.add({ targets: ring, scale: fx.kind === 'capture' ? 9 : 4, alpha: 0, duration: fx.kind === 'capture' ? 900 : 500, onComplete: () => ring.destroy() });
          break;
        }
      }
    }
  }

  // ------------------------------------------------------------ zaznaczenie i rozkazy

  /** pary Soczewnica → oślepiona wieża, odświeżane cztery razy na sekundę */
  private beams: { lens: number; tx: number; ty: number }[] = [];
  private beamsAt = 0;

  private drawLensBeams(s: GameState, g: Phaser.GameObjects.Graphics): void {
    const now = this.time.now;
    if (now - this.beamsAt > 250) {
      this.beamsAt = now;
      this.beams = [];
      for (const u of s.units) {
        const z = UNITS[u.type].dazzle;
        if (!z || u.hp <= 0 || !isVisible(s, u.x, u.y)) continue;
        for (const b of s.buildings) {
          if (!BUILDINGS[b.type].attack || b.progress < 1 || !hostile(s, u.faction, b.faction)) continue;
          if (Math.hypot(u.x - b.x - 0.5, u.y - b.y - 0.5) <= z.radius) this.beams.push({ lens: u.id, tx: b.x * TS + 16, ty: b.y * TS - 6 });
        }
      }
    }
    if (!this.beams.length) return;
    const flicker = 0.35 + 0.25 * Math.sin(now / 90);
    for (const bm of this.beams) {
      const v = this.views.get(bm.lens);
      if (!v || !v.root.visible) continue;
      g.lineStyle(2, 0xfff6c8, flicker).lineBetween(v.x, v.y - 16, bm.tx, bm.ty);
      g.lineStyle(1, 0xffffff, flicker + 0.2).lineBetween(v.x, v.y - 16, bm.tx, bm.ty);
      g.fillStyle(0xfff6c8, flicker + 0.2).fillCircle(bm.tx, bm.ty, 4 + 2 * Math.sin(now / 70));
    }
  }

  private drawUi(): void {
    const s = this.view!;
    const g = this.ui;
    g.clear();
    if (game.state !== s) {
      this.lineLabel.setVisible(false);
      return;
    }
    this.drawLensBeams(s, g);
    const d = derived(s);
    for (const id of game.selection.units) {
      const u = d.byId.get(id) as Unit | undefined;
      const v = this.views.get(id);
      if (!u || !v) continue;
      g.lineStyle(1.5, 0xfff2b0, 0.95).strokeEllipse(v.x, v.y + 3, 22 * UNITS[u.type].size, 9 * UNITS[u.type].size);
    }
    // bohaterowie: złoty pierścień w barwie frakcji, u własnych także zasięg aury
    // Dźwigacz: krąg, w którym oddział zbiera plon z jego grzbietu
    for (const u of s.units) {
      const def = UNITS[u.type];
      if (u.hp <= 0 || (!def.hero && u.type !== 'shellback')) continue;
      const v = this.views.get(u.id);
      if (!v || !v.root.visible) continue;
      if (def.hero) {
        const col = s.factions[u.faction]?.color ?? 0xf2c14e;
        g.lineStyle(2, 0xf2c14e, 0.9).strokeEllipse(v.x, v.y + 3, 26 * def.size, 10 * def.size);
        g.lineStyle(1, col, 0.9).strokeEllipse(v.x, v.y + 3, 22 * def.size, 8 * def.size);
        if (u.faction === 0) g.lineStyle(1, 0xf2c14e, 0.22).strokeCircle(v.x, v.y, def.hero.aura * TS);
      } else {
        const status = shellbackHarvest(s, u);
        const contested = s.network ? s.flags.shellbackContested === 1 : status.contested;
        const owner = s.network ? s.flags.shellbackClaimant : status.owner;
        const color = contested ? 0xe9a46f : owner === 0 ? 0xa6d980 : 0xbadac8;
        const resting = (s.flags.shellbackRestUntil ?? 0) > s.time;
        if (resting || game.selection.foreignUnit === u.id || game.selection.units.some(id => (d.byId.get(id) as Unit)?.order?.kind === 'escort')) {
          if (resting) g.fillStyle(color, .035).fillCircle(v.x, v.y, SHELLBACK_REACH * TS);
          g.lineStyle(1.5, color, resting ? .65 : .22).strokeCircle(v.x, v.y, SHELLBACK_REACH * TS);
        }
      }
    }
    // Rezonans: krąg u podstawy miejsca mocy w kolorze tego, kto je trzyma. W trakcie przejmowania
    // krąg rysuje się tylko w części równej wpływowi, a gdy przy miejscu stoją wrogowie, miga na czerwono.
    const ring = (cx: number, cy: number, rx: number, ry: number, from: number, to: number) => {
      const n = Math.max(4, Math.ceil(Math.abs(to - from) * 8));
      g.beginPath();
      for (let k = 0; k <= n; k++) {
        const a = from + ((to - from) * k) / n;
        if (k) g.lineTo(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
        else g.moveTo(cx + rx * Math.cos(a), cy + ry * Math.sin(a));
      }
      g.strokePath();
    };
    for (const site of s.sites) {
      const h = site.hold;
      if (!h || !SITES[site.type]?.resonance || (h.f < 0 && h.by !== -2)) continue;
      if (game.state === s && s.map.explored[site.y * s.map.w + site.x] !== 1) continue;
      const cx = site.x * TS + 16, cy = site.y * TS + 20;
      const col = h.f >= 0 && s.factions[h.f] ? s.factions[h.f].color ?? fdef(s, h.f).color : 0xffffff;
      const wave = Math.sin(this.time.now / 600 + site.id);
      // Strażnica ma szersze podwórze: krąg obejmuje resztki murów
      const big = isStronghold(site) ? 1.7 : 1;
      if (h.held && h.p >= 1 && !h.quiet) {
        g.lineStyle(2, col, 0.35 + 0.15 * wave);
        ring(cx, cy, 35 * big, 11 * big, 0, Math.PI * 2);
      } else if (h.f >= 0) {
        g.lineStyle(3, 0x000000, 0.3);
        ring(cx, cy, 35 * big, 11 * big, 0, Math.PI * 2);
        g.lineStyle(2, col, 0.95);
        ring(cx, cy, 35 * big, 11 * big, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * h.p);
      }
      if (h.quiet || h.by === -2) {
        g.lineStyle(1.5, 0xe0533d, 0.35 + 0.35 * Math.max(0, Math.sin(this.time.now / 160)));
        ring(cx, cy, 39 * big, 14 * big, 0, Math.PI * 2);
      }
    }
    if (game.selection.settlement !== null) {
      const st = s.settlements.find((x) => x.id === game.selection.settlement);
      if (st?.rally && st.faction === 0) {
        const rx = st.rally.x * TS + 16;
        const ry = st.rally.y * TS + 16;
        g.lineStyle(1, 0xfff2b0, 0.5).lineBetween(st.x * TS + 16, st.y * TS + 16, rx, ry);
        g.lineStyle(2, 0x3b2b1c, 1).lineBetween(rx, ry + 8, rx, ry - 12);
        g.fillStyle(0xf2a541, 1).fillTriangle(rx, ry - 12, rx + 11, ry - 8, rx, ry - 4);
      }
    }
    // punkt zbiórki poboru: zielona chorągiew (widoczna zawsze, gdy plan go ma)
    const pr = s.factions[0]?.plan?.rally;
    if (pr) {
      const rx = pr.x * TS + 16;
      const ry = pr.y * TS + 16;
      g.lineStyle(2, 0x3b2b1c, 1).lineBetween(rx, ry + 8, rx, ry - 12);
      g.fillStyle(0x8fd16a, 1).fillTriangle(rx, ry - 12, rx + 11, ry - 8, rx, ry - 4);
    }
    const sid = game.selection.settlement ?? game.selection.building ?? game.selection.site;
    if (sid !== null) {
      const t = d.byId.get(sid) as { x: number; y: number } | undefined;
      if (t) {
        g.lineStyle(2, 0xfff2b0, 0.9);
        if(game.selection.site!==null){const big=(d.byId.get(game.selection.site) as {type?:string}|undefined)?.type==='watchtower'?1.7:1;g.strokeEllipse(t.x*TS+16,t.y*TS+18,76*big,22*big);drawLairRings(g,t as Site,this.time.now/1000);}
        else g.strokeRect(t.x*TS+1,t.y*TS+1,TS-2,TS-2);
      }
    }
    if (game.selection.foreignUnit !== null) {
      const v = this.views.get(game.selection.foreignUnit);
      const u = d.byId.get(game.selection.foreignUnit) as Unit | undefined;
      if (v && u) g.lineStyle(1.5, (passiveTarget(u) || !hostile(s,0,u.faction)) ? 0xbadac8 : 0xff7a6a, .95).strokeEllipse(v.x, v.y + 3, 22 * UNITS[u.type].size, 9 * UNITS[u.type].size);
    }
    // Rytuały Mgły na mapie: zalew jako kłęby mgły, oczyszczenie jako jasny krąg
    const now = this.time.now / 1000;
    drawLeviathanOmen(g, s, now);
    if (s.flags.wildlife === 1) {
      const picked = new Set(game.selection.units);
      if (game.selection.foreignUnit !== null) picked.add(game.selection.foreignUnit);
      drawWildSense(g, s, now, (u) => { const v = this.views.get(u.id); return v && v.root.visible ? v : null; }, picked);
    }
    const zones = (s.rituals ?? []).filter((r) => r.until > s.time).length;
    if (zones > this.ritualZones) sound.play('rite');
    this.ritualZones = zones;
    const caravan = s.units.find((u) => u.type === 'caravan' && u.hp > 0 && this.views.get(u.id)?.root.visible);
    if (caravan && caravan.id !== this.caravanHeard) {
      this.caravanHeard = caravan.id;
      sound.play('bells');
    }
    for (const r of s.rituals ?? []) {
      if (r.until <= s.time) continue;
      const cx = r.x * TS, cy = r.y * TS, R = r.r * TS;
      const fade = Math.min(1, (r.until - s.time) / 4);
      if (r.kind === 'flood') {
        for (let k = 0; k < 9; k++) {
          const a = k * 0.7 + now * (0.15 + (k % 3) * 0.05);
          const rr = R * (0.25 + 0.6 * ((k * 37) % 10) / 10);
          g.fillStyle(0xc9dbe4, 0.07 * fade).fillCircle(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.8, R * (0.35 + 0.1 * Math.sin(now + k)));
        }
        g.lineStyle(1.5, 0x9fc8dc, 0.35 * fade).strokeCircle(cx, cy, R);
      } else if(r.kind==='sanctuary') {
        g.lineStyle(1.5,0xa9b9bd,.3*fade).strokeCircle(cx,cy,R);
        for(let k=0;k<12;k++){const a=k*Math.PI/6+now*.025;const x=cx+Math.cos(a)*R,y=cy+Math.sin(a)*R;g.fillStyle(0xc8d3cb,.6*fade).fillTriangle(x,y-3,x+2,y,x,y+3).fillTriangle(x,y-3,x-2,y,x,y+3);}
      } else if (r.kind === 'reveal') {
        // krąg latarni: ciepłe punkty światła na obwodzie
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2 + now * 0.05;
          const lx = cx + Math.cos(a) * R, ly = cy + Math.sin(a) * R * 0.85;
          g.fillStyle(0xffd77a, (0.35 + 0.25 * Math.sin(now * 2 + k)) * fade).fillCircle(lx, ly, 5);
          g.fillStyle(0xfff3c8, 0.8 * fade).fillCircle(lx, ly, 1.8);
        }
        g.fillStyle(0xffd77a, 0.04 * fade).fillCircle(cx, cy, R);
      } else {
        g.lineStyle(2, 0xfff2b0, (0.35 + 0.2 * Math.sin(now * 3)) * fade).strokeCircle(cx, cy, R);
        g.fillStyle(0xfff2b0, 0.05 * fade).fillCircle(cx, cy, R);
      }
    }
    if (game.mode.kind === 'ritual') {
      const rp = this.input.activePointer;
      const wpt = this.cameras.main.getWorldPoint(rp.x, rp.y);
      const def = RITUALS[game.mode.id];
      const err = ritualError(s, 0, game.mode.id, wpt.x / TS, wpt.y / TS);
      g.lineStyle(2, err ? 0xff7a6a : 0x9fe8ff, 0.85).strokeCircle(wpt.x, wpt.y, (def.radius ?? 2.5) * TS);
    }
    if (this.drag?.box) {
      const p = this.input.activePointer;
      const cam = this.cameras.main;
      const wp = cam.getWorldPoint(p.x, p.y);
      g.fillStyle(0xfff2b0, 0.08).fillRect(Math.min(this.drag.wx, wp.x), Math.min(this.drag.wy, wp.y), Math.abs(wp.x - this.drag.wx), Math.abs(wp.y - this.drag.wy));
      g.lineStyle(1, 0xfff2b0, 0.8).strokeRect(Math.min(this.drag.wx, wp.x), Math.min(this.drag.wy, wp.y), Math.abs(wp.x - this.drag.wx), Math.abs(wp.y - this.drag.wy));
    }
    // podgląd budowy
    const m = game.mode;
    const p = this.input.activePointer;
    const wp = this.cameras.main.getWorldPoint(p.x, p.y);
    const tx = Math.floor(wp.x / TS);
    const ty = Math.floor(wp.y / TS);
    if(m.kind==='showcase'&&s.showcase){
      const brush=m.brush,p=this.input.activePointer,cam=this.cameras.main;
      this.lineLabel.setVisible(false);this.ghost.setVisible(false);
      if(p.x<cam.x||p.x>cam.x+cam.width||p.y<cam.y||p.y>cam.y+cam.height)return;
      const radius='radius' in brush?brush.radius:0;
      g.lineStyle(2,brush.kind==='erase'?0xff8b78:0xc7e3ac,.9).strokeRect((tx-radius)*TS,(ty-radius)*TS,(radius*2+1)*TS,(radius*2+1)*TS);
      if(this.showcaseFrom&&brush.kind==='building'&&BUILDINGS[brush.type].wall){
        for(const [x,y] of linePoints(this.showcaseFrom.x,this.showcaseFrom.y,tx,ty))g.fillStyle(0xc7e3ac,.25).fillRect(x*TS+2,y*TS+2,TS-4,TS-4);
      }
      let key='',origin=.72;
      if(brush.kind==='building'){
        const f=fdef(s,brush.faction);key=BUILDINGS[brush.type].wall?this.fortificationTexture(s,brush.type,brush.faction,tx,ty):ensureBuildingTexture(this,brush.type,f.style,f.css);
        if(BUILDINGS[brush.type].wall)origin=WALL_ORIGIN_Y;else if(brush.type==='tower')origin=TOWER_CANVAS.originY;
      }else if(brush.kind==='unit'){const f=fdef(s,brush.faction);key=ensureUnitTexture(this,brush.type,brush.faction,f.css,UNITS[brush.type].size,f.style);origin=creatureOriginY(brush.type,UNITS[brush.type].size);}
      else if(brush.kind==='site'){const frame=siteFrame(brush.type);key=SITES[brush.type].icon;origin=frame.root/frame.h;}
      else if(brush.kind==='settlement'){const f=fdef(s,brush.faction);key=ensureHearthTexture(this,f.style,f.css,brush.level);origin=brush.level>1?.8:.7;}
      if(key)this.ghost.setTexture(key).setOrigin(.5,origin).setPosition(tx*TS+16,ty*TS+16).setScale(2).setAlpha(.65).clearTint().setVisible(true);
      return;
    }
    if (m.kind === 'build' && BUILDINGS[m.type].line && this.lineFrom) {
      // przeciągany mur: każde pole z osobna, zielone do wyczerpania zasobów
      const per = BUILDINGS[m.type].cost.mat ?? 0;
      let left = s.factions[0].res.mat;
      const pts = linePoints(this.lineFrom.tx, this.lineFrom.ty, tx, ty);
      let good = 0;
      for (const [x, y] of pts) {
        const err = placementError(s, 0, m.type, x, y, false);
        const ok = !err && left >= per;
        if (ok) {
          left -= per;
          good++;
        }
        g.fillStyle(ok ? 0xb8ffb0 : 0xff7a6a, ok ? 0.28 : 0.18).fillRect(x * TS + 3, y * TS + 3, TS - 6, TS - 6);
        g.lineStyle(1.5, ok ? 0xb8ffb0 : 0xff7a6a, 0.9).strokeRect(x * TS + 3, y * TS + 3, TS - 6, TS - 6);
      }
      // ile odcinków stanie i ile to kosztuje, nad polem pod kursorem
      const [lx, ly] = pts[pts.length - 1];
      const count = good === pts.length ? `${good} ${segmentsWord(good)}` : `${good} z ${pts.length} ${segmentsWord(pts.length)}`;
      this.lineLabel.setText(`${count} · ${good * per} mat.`).setColor(good ? '#fff' : '#ffb0a6').setVisible(true);
      // napis zostaje w kadrze: pod górnym paskiem, a przy prawej krawędzi (panel celów) po lewej stronie kursora
      const view = this.cameras.main.worldView, z = this.cameras.main.zoom;
      const lw = this.lineLabel.width, lh = this.lineLabel.height;
      const right = lx * TS + 18 + lw > view.right - 300 / z;
      this.lineLabel.setPosition(right ? lx * TS - lw - 4 : lx * TS + 18, Math.max(ly * TS - 4, view.y + lh + 64 / z));
      this.ghost.setVisible(false);
    } else if (m.kind === 'build' || m.kind === 'found') {
      const own = fdef(s, 0);
      const key = m.kind === 'build' && BUILDINGS[m.type].wall
        ? this.fortificationTexture(s,m.type,0,tx,ty)
        : ensureBuildingTexture(this,m.kind === 'build' ? m.type : 'hearth',own.style,own.css);
      const err = m.kind === 'build' ? placementError(s, 0, m.type, tx, ty) : foundError(s, 0, tx, ty);
      const oy = m.kind === 'build' && BUILDINGS[m.type].wall ? WALL_ORIGIN_Y : m.kind === 'build' && m.type === 'tower' ? TOWER_CANVAS.originY : 0.72;
      this.ghost.setTexture(key).setScale(2).setOrigin(0.5, oy).setPosition(tx * TS + 16, ty * TS + 16).setVisible(true).setAlpha(0.75).setTint(err ? 0xff7a6a : 0xb8ffb0);
      g.lineStyle(2, err ? 0xff7a6a : 0xb8ffb0, 0.9).strokeRect(tx * TS + 1, ty * TS + 1, TS - 2, TS - 2);
      if (m.kind === 'found' && !err) g.lineStyle(1, 0xf2a541, 0.5).strokeCircle(tx * TS + 16, ty * TS + 16, 3.4 * TS);
      if (m.kind === 'build' && BUILDINGS[m.type].attack) g.lineStyle(1, 0xf2a541, 0.5).strokeCircle(tx * TS + 16, ty * TS + 16, BUILDINGS[m.type].attack!.range * TS);
      if (m.kind === 'build' && BUILDINGS[m.type].anchor) g.lineStyle(1, 0x9fe8ff, 0.6).strokeCircle(tx * TS + 16, ty * TS + 16, (BUILDINGS[m.type].anchor! + 0.5) * TS);
    } else this.ghost.setVisible(false);
    if (!(m.kind === 'build' && BUILDINGS[m.type].line && this.lineFrom)) this.lineLabel.setVisible(false);
  }

  private tileUnder(p: Phaser.Input.Pointer): { wx: number; wy: number; tx: number; ty: number } {
    const wp = this.cameras.main.getWorldPoint(p.x, p.y);
    return { wx: wp.x, wy: wp.y, tx: Math.floor(wp.x / TS), ty: Math.floor(wp.y / TS) };
  }

  private unitAt(wx: number, wy: number, pred: (u: Unit) => boolean): Unit | null {
    const s = this.view!;
    let best: Unit | null = null;
    let bd = 0.75;
    for (const u of s.units) {
      if (u.hp <= 0 || !pred(u)) continue;
      const point=this.pickPoint(u);if(!point)continue;
      const view = this.views.get(u.id);
      if (view?.root.visible) {
        const sprite = view.sprite;
        let px = (wx - view.x - sprite.x) / sprite.scaleX + sprite.width * sprite.originX;
        const py = (wy - view.y - sprite.y) / sprite.scaleY + sprite.height * sprite.originY;
        if (sprite.flipX) px = sprite.width - 1 - px;
        if (px >= 0 && py >= 0 && px < sprite.width && py < sprite.height && (this.textures.getPixelAlpha(Math.floor(px), Math.floor(py), sprite.texture.key) ?? 0) > 100) {
          if (!best || view.y >= (this.views.get(best.id)?.y ?? -Infinity)) best = u;
          bd = 0;
          continue;
        }
      }
      const d = Math.hypot(point.x - wx / TS, point.y - 0.25 - wy / TS);
      if (d < bd) {
        bd = d;
        best = u;
      }
    }
    return best;
  }

  private pickPoint(u:Unit) {
    const v=this.views.get(u.id);
    return unitPickPosition(u,!!this.view?.network,v?{x:v.x,y:v.y,visible:v.root.visible}:undefined,TS);
  }

  private onDown(p: Phaser.Input.Pointer): void {
    if (modalOpen()) return;
    const s = game.state;
    const cam=this.cameras.main;
    if(s?.showcase&&(p.x<cam.x||p.x>cam.x+cam.width||p.y<cam.y||p.y>cam.y+cam.height))return;
    if (p.middleButtonDown()) {
      this.pan = { x: p.x, y: p.y, sx: this.cameras.main.scrollX, sy: this.cameras.main.scrollY };
      return;
    }
    if (!s || s !== this.view) return;
    const { wx, wy, tx, ty } = this.tileUnder(p);
    if (p.rightButtonDown()) {
      if (s.outcome) return;
      if (game.mode.kind !== 'select') {
        game.setMode({ kind: 'select' });
        return;
      }
      if (!game.selection.units.length && game.selection.settlement !== null) {
        const st = s.settlements.find((x) => x.id === game.selection.settlement);
        if (st && st.faction === 0) {
          cmdRally(st, tx, ty);
          game.emit('toast', `Punkt zbiórki dla osady ${st.name}`, 'info');
        }
        return;
      }
      this.order(wx, wy, tx, ty, p.event.ctrlKey);
      return;
    }
    const m = game.mode;
    if(m.kind==='showcase'&&s.showcase){this.showcaseFrom={x:tx,y:ty};return;}
    if (m.kind === 'build' && BUILDINGS[m.type].line) {
      // mur: przeciągnięcie od tego pola do pola puszczenia przycisku
      this.lineFrom = { tx, ty };
      return;
    }
    if (m.kind === 'build') {
      const err = cmdBuild(s, m.type, tx, ty);
      if (err) game.emit('toast', err, 'bad');
      else if (!p.event.shiftKey) game.setMode({ kind: 'select' });
      return;
    }
    if (m.kind === 'found') {
      const u = s.units.find((x) => x.id === m.unitId);
      if (u) {
        const err = cmdFound(s, u, tx, ty);
        if (err) game.emit('toast', err, 'bad');
        else game.setMode({ kind: 'select' });
      } else game.setMode({ kind: 'select' });
      return;
    }
    if (m.kind === 'ritual') {
      const err = cmdRitual(s, m.id, wx / TS, wy / TS);
      if (err) game.emit('toast', err, 'bad');
      else game.setMode({ kind: 'select' });
      return;
    }
    if (m.kind === 'amove') {
      this.order(wx, wy, tx, ty, true);
      game.setMode({ kind: 'select' });
      return;
    }
    if (m.kind === 'planRally') {
      const err = cmdPlan(s, { op: 'rally', x: tx, y: ty });
      game.emit('toast', err ?? 'Punkt zbiórki poboru ustawiony', err ? 'bad' : 'info');
      game.setMode({ kind: 'select' });
      return;
    }
    this.drag = { sx: p.x, sy: p.y, wx, wy, box: false };
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (this.pan) {
      const cam = this.cameras.main;
      cam.scrollX = this.pan.sx - (p.x - this.pan.x) / cam.zoom;
      cam.scrollY = this.pan.sy - (p.y - this.pan.y) / cam.zoom;
      return;
    }
    if (this.drag && Math.hypot(p.x - this.drag.sx, p.y - this.drag.sy) > 6) this.drag.box = true;
    const now = this.time.now;
    if (now - this.hoverAt > 60) {
      this.hoverAt = now;
      const { tx, ty } = this.tileUnder(p);
      game.emit('hover', tx, ty, p.x, p.y);
    }
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if(this.showcaseFrom&&p.button===0){
      const from=this.showcaseFrom;this.showcaseFrom=null;const s=game.state,m=game.mode;
      if(!s?.showcase||m.kind!=='showcase')return;
      const cam=this.cameras.main;if(p.x<cam.x||p.x>cam.x+cam.width||p.y<cam.y||p.y>cam.y+cam.height)return;
      const {tx,ty}=this.tileUnder(p),brush=m.brush;
      const error=editShowcase(s,brush,from.x,from.y,{x:tx,y:ty});
      if(error)game.emit('toast',error,'bad');else{
        if(brush.kind==='terrain'||brush.kind==='biome'||brush.kind==='settlement'||brush.kind==='building'&&brush.type==='hearth'){
          const radius='radius' in brush?brush.radius:0,tiles=new Set<number>();
          const points=brush.kind==='terrain'||brush.kind==='biome'?linePoints(from.x,from.y,tx,ty):[[from.x,from.y]];
          for(const [x,y] of points)for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++)if(x+dx>=0&&y+dy>=0&&x+dx<s.map.w&&y+dy<s.map.h)tiles.add((y+dy)*s.map.w+x+dx);
          game.emit('terrain-dirty',[...tiles]);
        }
        game.pruneSelection();game.emit('showcase-edited',false);
      }
      return;
    }
    if (this.pan && !p.middleButtonDown()) {
      this.pan = null;
      return;
    }
    const s = game.state;
    if (this.lineFrom && p.button === 0) {
      const from = this.lineFrom;
      this.lineFrom = null;
      const m = game.mode;
      if (!s || s !== this.view || m.kind !== 'build') return;
      const { tx, ty } = this.tileUnder(p);
      const err = from.tx === tx && from.ty === ty ? cmdBuild(s, m.type, tx, ty) : cmdBuildLine(s, m.type, from.tx, from.ty, tx, ty);
      if (err) game.emit('toast', err, 'bad');
      // mury stawia się zwykle kilkoma pociągnięciami: tryb budowy zostaje do prawego kliku
      return;
    }
    const drag = this.drag;
    this.drag = null;
    if (!s || !drag || p.button !== 0) return;
    const { wx, wy, tx, ty } = this.tileUnder(p);
    const add = p.event.shiftKey;
    if (drag.box) {
      const x0 = Math.min(drag.wx, wx) / TS;
      const x1 = Math.max(drag.wx, wx) / TS;
      const y0 = Math.min(drag.wy, wy) / TS;
      const y1 = Math.max(drag.wy, wy) / TS;
      const ids = s.units.filter((u) => {const p=this.pickPoint(u);return u.faction===0&&p&&p.x>=x0&&p.x<=x1&&p.y>=y0&&p.y<=y1;}).map((u) => u.id);
      if (ids.length) game.select({ units: add ? [...new Set([...game.selection.units, ...ids])] : ids });
      else if (!add) game.clearSelection();
      return;
    }
    const mine = this.unitAt(wx, wy, (u) => u.faction === 0);
    if (mine) {
      const now = this.time.now;
      if (now - this.lastClick.t < 350 && this.lastClick.id === mine.id) {
        const view = this.cameras.main.worldView;
        const same = s.units.filter((u) => {const p=this.pickPoint(u);return u.faction===0&&u.type===mine.type&&p&&view.contains(p.x*TS,p.y*TS);}).map((u) => u.id);
        game.select({ units: same });
      } else if (add) {
        const set = new Set(game.selection.units);
        if (set.has(mine.id)) set.delete(mine.id);
        else set.add(mine.id);
        game.select({ units: [...set] });
      } else game.select({ units: [mine.id] });
      this.lastClick = { t: now, id: mine.id };
      return;
    }
    const foreign = this.unitAt(wx, wy, (u) => u.faction !== 0 && unitSeen(s, u));
    if (foreign) {
      game.select({ foreignUnit: foreign.id });
      return;
    }
    if (tx < 0 || ty < 0 || tx >= s.map.w || ty >= s.map.h || s.map.explored[ty * s.map.w + tx] === 0) {
      game.clearSelection();
      return;
    }
    const st = s.settlements.find((x) => x.x === tx && x.y === ty);
    if (st) return game.select({ settlement: st.id });
    const b = buildingAt(s, tx, ty);
    if (b) return game.select({ building: b.id });
    const site = this.siteAtPoint(wx, wy) ?? siteAt(s, tx, ty);
    if (site) return game.select({ site: site.id });
    game.clearSelection();
  }

  private siteAtPoint(wx:number,wy:number) {
    const s=game.state;
    if(!s)return;
    return pickSite(s.map,s.sites,wx,wy,(site,x,y)=>
      this.textures.getPixelAlpha(x,y,this.views.get(site.id)?.key??SITES[site.type].icon)??0);
  }

  /** The tooltip follows the same opaque structure pixels as clicking. */
  siteAtScreen(sx:number,sy:number) {
    const point=this.cameras.main.getWorldPoint(sx,sy);
    return this.siteAtPoint(point.x,point.y);
  }

  unitAtScreen(sx: number, sy: number) {
    if (!game.state) return null;
    const p = this.cameras.main.getWorldPoint(sx, sy);
    return this.unitAt(p.x, p.y, u => u.faction === 0 || unitSeen(game.state!, u));
  }

  private order(wx: number, wy: number, tx: number, ty: number, attackMove: boolean): void {
    const s = game.state!;
    const d = derived(s);
    const units = game.selection.units.map((id) => d.byId.get(id) as Unit).filter((u) => u && u.faction === 0);
    if (!units.length) return;
    // własne transporty (wóz z bursztynem, przeprowadzane stado) też da się eskortować prawym klikiem
    const clicked = this.unitAt(wx, wy, u => (u.faction !== 0 || u.type === 'supply_cart' || u.type === 'herd_drive') && unitSeen(s, u));
    const peaceful = clicked && escortable(clicked) && (!['dwarf_caravan','supply_cart','herd_drive'].includes(clicked.type) || !hostile(s,0,clicked.faction)) ? clicked : null;
    if (peaceful) {
      const err = cmdEscort(s, units, peaceful.id);
      game.emit('toast', err ?? `${UNITS[peaceful.type].name}: oddział podąża i broni okolicy.${peaceful.type === 'shellback' ? ' Plon zbiera na postojach (minimum 2 wojowników).' : ''}`, err ? 'bad' : 'good');
      return;
    }
    const enemy = clicked && hostile(s, 0, clicked.faction) ? clicked : null;
    const marker = (col: number) => {
      const ring = this.add.circle(tx * TS + 16, ty * TS + 16, 10).setStrokeStyle(2, col).setDepth(39);
      this.tweens.add({ targets: ring, scale: 0.2, alpha: 0, duration: 450, onComplete: () => ring.destroy() });
    };
    if (enemy) {
      cmdAttack(s, units, enemy.id);
      marker(0xff6a5a);
      return;
    }
    if (s.map.explored[ty * s.map.w + tx]) {
      const st = s.settlements.find((x) => x.x === tx && x.y === ty && hostile(s, 0, x.faction));
      const b = buildingAt(s, tx, ty);
      const site = this.siteAtPoint(wx, wy) ?? siteAt(s, tx, ty);
      if (st) {
        cmdAttack(s, units, st.id);
        marker(0xff6a5a);
        return;
      }
      if (b && hostile(s, 0, b.faction) && b.type !== 'hearth') {
        cmdAttack(s, units, b.id);
        marker(0xff6a5a);
        return;
      }
      if (site) { tx=site.x;ty=site.y; }
      // wroga Strażnica: atak na wieżę (zwykła broń drapie, machiny kruszą); ruinę i własną obsadza się marszem
      if (site && isStronghold(site) && manned(site) && hostile(s, 0, garrisonOf(site))) {
        cmdAttack(s, units, site.id);
        marker(0xff6a5a);
        return;
      }
      if (site && site.hp > 0 && SITES[site.type].hostileHp) {
        cmdAttack(s, units, site.id);
        marker(0xff6a5a);
        return;
      }
      if (site && SITES[site.type].event && !site.visited) {
        cmdVisit(s, units, site.id);
        marker(0x9fe8ff);
        return;
      }
    }
    cmdMove(s, units, tx, ty, attackMove);
    marker(attackMove ? 0xffb347 : 0xfff2b0);
  }

  private onKey(e: KeyboardEvent): void {
    if (modalOpen()) {
      if (e.code === 'Escape') { dismissModal(); e.preventDefault(); }
      return;
    }
    if (['INPUT','TEXTAREA','SELECT','BUTTON'].includes((e.target as HTMLElement)?.tagName)) return;
    const s = game.state;
    if (!s) return;
    if(s.showcase&&(e.ctrlKey||e.metaKey)&&(e.code==='KeyZ'||e.code==='KeyY')){
      if(undoShowcase(s,e.code==='KeyY'||e.shiftKey)){game.clearSelection();game.emit('showcase-edited',true);}e.preventDefault();return;
    }
    // grupy kontrolne (4…9) i skróty dowodzenia obsługuje ui/hotkeys.ts
    // tempo i pauza tylko poza multiplayerem: w sesji sieciowej czasem steruje serwer
    const local = !s.network;
    switch (e.code) {
      case 'Space':
        e.preventDefault();
        if (local) game.togglePause();
        break;
      case 'Digit1':
        if (local) game.setSpeed(1);
        break;
      case 'Digit2':
        if (local) game.setSpeed(2);
        break;
      case 'Digit3':
        if (local) game.setSpeed(4);
        break;
      case 'Escape':
        if (game.mode.kind !== 'select') game.setMode({ kind: 'select' });
        else if (game.selection.units.length || game.selection.settlement !== null || game.selection.building !== null || game.selection.site !== null)
          game.clearSelection();
        else game.emit('menu');
        break;
      case 'KeyH': {
        const home = s.settlements.find((x) => x.faction === 0 && x.isCapital) ?? s.settlements.find((x) => x.faction === 0);
        if (home) {
          game.focus(home.x, home.y);
          game.select({ settlement: home.id });
        }
        break;
      }
      case 'Tab': {
        e.preventDefault();
        const mine = s.settlements.filter((x) => x.faction === 0);
        if (!mine.length) break;
        const i = mine.findIndex((x) => x.id === game.selection.settlement);
        const nx = mine[(i + 1) % mine.length];
        game.focus(nx.x, nx.y);
        game.select({ settlement: nx.id });
        e.preventDefault();
        break;
      }
      case 'KeyM':
        game.emit('toast', sound.toggleMute() ? 'Dźwięk wyłączony' : 'Dźwięk włączony', 'info');
        break;
      case 'KeyF':
        if (game.selection.units.length) game.setMode({ kind: 'amove' });
        break;
    }
  }

  /** do minimapy */
  getCameraRect(): Phaser.Geom.Rectangle {
    return this.cameras.main.worldView;
  }

  /** pozycja punktu świata (w polach) na ekranie */
  worldToScreen(tx: number, ty: number): { x: number; y: number } {
    const cam = this.cameras.main;
    return { x: cam.x+(tx * TS - cam.worldView.x) * cam.zoom, y: cam.y+(ty * TS - cam.worldView.y) * cam.zoom };
  }

  centerOnWorld(x: number, y: number): void {
    this.cameras.main.centerOn(x, y);
  }
}
