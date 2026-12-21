import { CARAVAN_FROM, neutralCaravansOn } from './creatures';
import { exploredFor, flagsFor, humanIds, isHuman, playerId, withPlayer } from './player';
// Odkrywanie miejsc, zdarzenia z wyborami i zdarzenia świata.
import { DISCOVERIES } from '../content/discoveries';
import { EVENTS, type EventCtx } from '../content/events';
import { BEAST_FACTION } from '../content/factions';
import { SITES } from '../content/sites';
import { T } from '../content/terrain';
import { freeTileNear, spawnUnit } from './build';
import { rand } from './rng';
import { tideRising } from './tide';
import type { GameState, PendingEvent, Site, Unit } from './types';
import { buildingAt, canAfford, derived, dist, emit, idx, inMap, log, nearestSettlement, newId, passable, rebuildIndex, says } from './world';
import { changeOpinion, setTruce } from './diplomacy';

export function makeCtx(s: GameState, ev: PendingEvent): EventCtx {
  const actor=ev.faction??playerId(s), player = s.factions[actor];
  const site = ev.siteId !== null ? s.sites.find((x) => x.id === ev.siteId) ?? null : null;
  const reveal = (x: number, y: number, r: number) => {
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (!inMap(s, x + dx, y + dy) || dx * dx + dy * dy > r * r) continue;
        exploredFor(s,actor)[idx(s, x + dx, y + dy)] = 1;
      }
    emit({ kind: 'reveal', x, y });
  };
  return {
    state: s,
    player,
    site,
    vars: ev.vars,
    rand: () => rand(s),
    give: (res) => {
      player.res.food = Math.max(0, player.res.food + (res.food ?? 0));
      player.res.mat = Math.max(0, player.res.mat + (res.mat ?? 0));
      player.res.ess = Math.max(0, player.res.ess + (res.ess ?? 0));
    },
    has: (res) => canAfford(player, res),
    flag: (n) => player.flags[n] ?? 0,
    setFlag: (n, v = 1) => {
      player.flags[n] = v;
    },
    spawn: (unit, count, faction, opts) => {
      const cx = site ? site.x : s.settlements.find((x) => x.faction === actor)?.x ?? 0;
      const cy = site ? site.y : s.settlements.find((x) => x.faction === actor)?.y ?? 0;
      for (let i = 0; i < count; i++) {
        const p = freeTileNear(s, cx, cy, (opts?.radius ?? 2) + 2) ?? [cx, cy];
        const u = spawnUnit(s, unit, faction, p[0] + 0.5, p[1] + 0.5);
        u.bound = !!opts?.bound;
        if (faction === BEAST_FACTION) u.dryTime = -20;
      }
    },
    reveal,
    revealSiteType: (type) => {
      for (const st of s.sites) if (st.type === type) reveal(st.x, st.y, 2);
    },
    grantDiscovery: (id) => {
      if (!player.discoveries.includes(id)) {
        player.discoveries.push(id);
        applyDiscovery(s, actor, id);
      }
    },
    addPop: (n) => {
      const st = site ? nearestSettlement(s, actor, site.x, site.y) : s.settlements.find((x) => x.faction === actor);
      if (!st) return null;
      st.pop = Math.max(1, st.pop + n);
      return st.name;
    },
    tideRising: () => tideRising(s),
    factionOf: (defId) => s.factions.find((f) => f.defId === defId && f.alive) ?? null,
    log: (text, kind = 'info') => log(s, text, kind),
    finish: () => {
      if (site) { site.visited = true; player.flags.visitedSite = 1; }
    },
    dissolveBeasts: () => {
      let n = 0;
      for (const u of s.units)
        if (u.faction === BEAST_FACTION && !u.bound && u.hp > 0) {
          u.hp = 0;
          emit({ kind: 'death', x: u.x, y: u.y, faction: u.faction });
          n++;
        }
      s.units = s.units.filter((u) => u.hp > 0);
      return n;
    },
    calm: (sec) => {
      s.tide.calmUntil = Math.max(s.tide.calmUntil, s.time + sec);
    },
    revealRivals: () => {
      for (const st of s.settlements) if (st.faction !== actor) reveal(st.x, st.y, 4);
    },
    sway: (defId, delta) => {
      const f = s.factions.find((x) => x.defId === defId);
      if (f) changeOpinion(s, f.id, actor, delta);
    },
    truce: (faction, seconds) => setTruce(s, actor, faction, seconds),
    addCoastSite: (type, minD, maxD) => {
      const cap = s.settlements.find((x) => x.faction === actor && x.isCapital) ?? s.settlements.find((x) => x.faction === actor);
      if (!cap) return false;
      for (let t = 0; t < 400; t++) {
        const a = rand(s) * Math.PI * 2;
        const r = minD + rand(s) * (maxD - minD);
        const x = Math.round(cap.x + Math.cos(a) * r);
        const y = Math.round(cap.y + Math.sin(a) * r);
        if (!inMap(s, x, y) || !passable(s, x, y) || s.map.terrain[idx(s, x, y)] === T.MOUNT) continue;
        if (s.sites.some((o) => dist(o.x, o.y, x, y) < 4) || buildingAt(s, x, y)) continue;
        let deep = false;
        for (let dy = -2; dy <= 2 && !deep; dy++) for (let dx = -2; dx <= 2 && !deep; dx++) if (inMap(s, x + dx, y + dy) && s.map.terrain[idx(s, x + dx, y + dy)] === T.DEEP) deep = true;
        if (!deep) continue;
        const site = { id: newId(s), type, x, y, visited: false, data: {}, hp: 0 };
        s.sites.push(site);
        rebuildIndex(s);
        reveal(x, y, 3);
        log(s, `Na mapie pojawiło się nowe miejsce: ${SITES[type].name}.`, 'discovery', x, y);
        return true;
      }
      return false;
    },
  };
}

export function queueEvent(s: GameState, ev: PendingEvent): void {
  if (s.multiplayer) {
    ev.faction ??= playerId(s);
    ev.expires ??= s.time + 120;
  }
  s.events.push(ev);
}

// Miejsce zwalnia rezerwację bez nagrody. Zdarzenia osobiste mają jawny
// wariant po czasie, więc nie znikają bez swoich konsekwencji.
export function expireEvents(s: GameState): void {
  const expired = s.events.filter(e => (e.expires ?? Infinity) <= s.time || !s.factions[e.faction ?? 0].alive);
  for (const ev of expired) {
    const actor=ev.faction??0,def=EVENTS[ev.eventId];
    if(s.factions[actor].alive&&ev.siteId===null&&def.timeoutChoice!==undefined){
      withPlayer(s,actor,()=>{
        const choice=def.choices[def.timeoutChoice!];
        log(s,`Upłynął czas decyzji: ${def.title}. ${choice.label}.`,'info',undefined,undefined,true);
        resolveEvent(s,ev.id,def.timeoutChoice!);
      });
    }else{
      s.events=s.events.filter(e=>e.id!==ev.id);
      if(s.factions[actor].alive)withPlayer(s,actor,()=>log(s,'Upłynął czas decyzji. Miejsce można odwiedzić ponownie.','info',undefined,undefined,true));
    }
  }
}

export function applyDiscovery(s: GameState, f: number, id: string): void {
  const def = DISCOVERIES[id];
  if (def.effects.peaceWith) {
    // pokój dotyczy frakcji AI tej kultury, nie człowieka, który gra tą samą kulturą
    const other = s.factions.find((x) => x.defId === def.effects.peaceWith && x.ai);
    if (other) {
      s.factions[f].peace[other.id] = true;
      other.peace[f] = true;
      // zdobyte pola grzybni przestają nas razić
      for (const u of s.units) if (u.faction === other.id && u.order?.kind === 'amove') u.order = null;
    }
  }
  if (isHuman(s, f)) log(s, `Odkrycie: ${def.name}`, 'discovery', undefined, undefined, true, [f]);
}

export function visitSite(s: GameState, u: Unit, site: Site): void {
  const def = SITES[site.type];
  if (!def.event || site.visited) return;
  if (isHuman(s, u.faction)) {
    if (s.events.some((e) => e.siteId === site.id)) return;
    queueEvent(s, { id: newId(s), eventId: def.event, siteId: site.id, vars: { ...site.data }, faction: u.faction, expires: s.time + 120 });
    return;
  }
  // rywale plądrują tylko proste miejsca
  if (site.type === 'ruins' || site.type === 'wreck') {
    site.visited = true;
    s.factions[u.faction].res.mat += 40;
    if (exploredFor(s)[idx(s, site.x, site.y)])
      log(s, `${says(s, u.faction, 'plądruje', 'plądrują')}: ${def.name}.`, 'war', site.x, site.y);
  }
}

/** Wybór gracza w zdarzeniu. Zwraca tekst wyniku. */
export function resolveEvent(s: GameState, eventInstanceId: number, choice: number): string {
  const ev = s.events.find((e) => e.id === eventInstanceId && (e.faction ?? 0) === playerId(s));
  if (!ev) return '';
  const def = EVENTS[ev.eventId];
  const ctx = makeCtx(s, ev);
  const ch = def.choices[choice];
  if (!ch || (ch.can && !ch.can(ctx))) return '';
  const text = ch.run(ctx);
  s.events = s.events.filter((e) => e !== ev);
  derived(s).territoryDirty = true;
  log(s, `${def.title}: ${text}`, 'info', ctx.site?.x, ctx.site?.y);
  return text;
}

/** Zdarzenia świata, raz na sekundę. */
export function worldEvents(s: GameState): void {
  const f = s.flags;
  if (f.nextCalm === undefined) f.nextCalm = 600 + rand(s) * 400;
  if (f.nextGlassRain === undefined) f.nextGlassRain = 420 + rand(s) * 300;

  if (s.time >= f.nextCalm) {
    f.nextCalm = s.time + 700 + rand(s) * 500;
    s.tide.calmUntil = s.time + 60;
    log(s, 'Cisza. Mgła zamarła w miejscu, jakby nasłuchiwała.', 'tide', undefined, undefined, true, humanIds(s));
  }
  if (s.time >= f.nextGlassRain) {
    f.nextGlassRain = s.time + 500 + rand(s) * 400;
    glassRain(s);
  }
  // Dawne okienko i wędrująca neutralna karawana istnieją tylko w dawnych światach.
  if (neutralCaravansOn(s)) {
    if (f.nextCaravan === undefined) f.nextCaravan = 270 + rand(s) * 120;
    if (s.time >= f.nextCaravan && s.time < CARAVAN_FROM) {
      f.nextCaravan = s.time + 420 + rand(s) * 240;
      for (const actor of humanIds(s)) if (s.factions[actor].alive && !s.events.some(e => e.eventId === 'caravan' && (e.faction ?? 0) === actor)) queueEvent(s, { id: newId(s), eventId: 'caravan', siteId: null, vars: {}, faction: actor });
    }
  }
  // głos w mgle: po pierwszym wielkim przypływie
  if (!flagsFor(s).voiceDone && s.tide.cycle >= 4 && s.factions[playerId(s)].alive) {
    flagsFor(s).voiceDone = 1;
    queueEvent(s, { id: newId(s), eventId: 'voice', siteId: null, vars: {} });
  }
  // szare kapelusze: pola gracza przy granicy Grzybni
  if (!flagsFor(s).blightDone && s.time > 420 && Math.floor(s.time) % 30 === 0) {
    const spore = s.factions.find((x) => x.defId === 'spore' && x.alive);
    if (spore && !s.factions[playerId(s)].peace[spore.id]) {
      const w = s.map.w;
      const near = s.buildings.some((b) => {
        if (b.faction !== playerId(s) || b.type !== 'farm') return false;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (inMap(s, b.x + dx, b.y + dy) && s.map.owner[(b.y + dy) * w + b.x + dx] === spore.id) return true;
        return false;
      });
      if (near) {
        flagsFor(s).blightDone = 1;
        queueEvent(s, { id: newId(s), eventId: 'blight', siteId: null, vars: {} });
      }
    }
  }
  pilgrims(s);
  if (f.nextEclipse === undefined) f.nextEclipse = 900 + rand(s) * 400;
  if (s.time >= f.nextEclipse) {
    f.nextEclipse = s.time + 900 + rand(s) * 500;
    f.eclipseUntil = s.time + 50;
    log(s, 'Czarne Słońce! Niebo ciemnieje, a mgła przestaje słuchać przypływu.', 'bad', undefined, undefined, true, humanIds(s));
  }
}

/** Szarzy Wędrowcy: prośba raz w partii, a po kilku minutach skutki wyboru. */
function pilgrims(s: GameState): void {
  const f = s.flags;
  // czas z ziarna, bez losowania: strumień losowy symulacji zostaje taki jak przedtem
  if (f.pilgrimsAt === undefined) f.pilgrimsAt = 660 + ((s.seed * 7919) % 360);
  if (f.pilgrimsAt > 0 && s.time >= f.pilgrimsAt) {
    f.pilgrimsAt = -1;
    for (const actor of humanIds(s)) if (s.factions[actor].alive) queueEvent(s, { id: newId(s), eventId: 'pilgrims', siteId: null, vars: {}, faction: actor });
  }
  for (const actor of humanIds(s)) {
    const fac = s.factions[actor];
    const at = fac.flags.pilgrimsAt;
    if (!fac.alive || !at || s.time < at) continue;
    const kind = fac.flags.pilgrimsKind;
    fac.flags.pilgrimsAt = 0;
    if (kind === 1) {
      queueEvent(s, { id: newId(s), eventId: 'pilgrims_gift', siteId: null, vars: {}, faction: actor });
      continue;
    }
    // ograbieni wędrowcy wracają jako mgła pod stolicę
    const cap = s.settlements.find((x) => x.faction === actor && x.isCapital) ?? s.settlements.find((x) => x.faction === actor);
    if (!cap) continue;
    for (let k = 0; k < 3; k++) {
      const p = freeTileNear(s, cap.x, cap.y, 6) ?? [cap.x, cap.y];
      const u = spawnUnit(s, 'mistbeast', BEAST_FACTION, p[0] + 0.5, p[1] + 0.5);
      u.dryTime = -20;
    }
    log(s, `Pod osadą ${cap.name} mgła zbiera się w kształty w szarych płaszczach. Mgła pamięta.`, 'bad', cap.x, cap.y, true, [actor]);
  }
}

/** w czasie Czarnego Słońca Mgławce nie rozpływają się i wychodzą na ląd */
export function eclipseActive(s: GameState): boolean {
  return (s.flags.eclipseUntil ?? 0) > s.time;
}

function glassRain(s: GameState): void {
  for (let tries = 0; tries < 60; tries++) {
    const x = Math.floor(rand(s) * s.map.w);
    const y = Math.floor(rand(s) * s.map.h);
    const t = s.map.terrain[idx(s, x, y)];
    if (t !== T.MEADOW) continue;
    let n = 0;
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inMap(s, nx, ny) || dist(nx, ny, x, y) > 3 || rand(s) < 0.3) continue;
        const i = idx(s, nx, ny);
        if (s.map.terrain[i] === T.MEADOW || s.map.terrain[i] === T.FOREST) {
          s.map.terrain[i] = T.GLASS;
          n++;
        }
      }
    if (n > 0) {
      derived(s).terrainVersion++;
      const seen = exploredFor(s)[idx(s, x, y)] === 1;
      log(s, seen ? 'Z nieba spadł deszcz szkła. Ziemia zastygła w lśniące pola.' : 'Gdzieś daleko słychać dźwięk tłuczonego szkła.', 'info', seen ? x : undefined, seen ? y : undefined, true);
      return;
    }
  }
}
