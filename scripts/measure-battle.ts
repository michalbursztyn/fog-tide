// Pomiar dużych bitew: koszt symulacji, serwera i rozmiar ruchu WebSocket.
// Ten sam plik działa na starszej wersji kodu: --root=katalog z rozpakowanym `src` i `server`
// (np. `git archive <commit> src server | tar -x -C test-results/battle-baseline`).
// Użycie: npm run measure:battle -- [--root=.] [--sizes=120,240] [--seconds=60] [--wall=12] [--map=112x80] [--json=plik]
// To nie jest pomiar Cloudflare ani FPS przeglądarki (ten jest w scripts/measure-battle-render.mjs).
import { writeFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { WebSocket } from 'ws';
import { PROTOCOL } from '../src/net/protocol';
import { makeBattle, type BattleModules } from './battle-fixture';

const arg = (name: string, fallback: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const ROOT = resolve(arg('root', '.'));
const SIZES = arg('sizes', '120,240').split(',').map(Number);
const SIM_SECONDS = Number(arg('seconds', '60'));
const WALL = Number(arg('wall', '12'));
const load = async <T>(path: string): Promise<T> => (await import(pathToFileURL(resolve(ROOT, path)).href)) as T;

/* eslint-disable @typescript-eslint/no-explicit-any */
const { createWorld } = await load<any>('src/sim/mapgen.ts');
const { createSettlement, spawnUnit } = await load<any>('src/sim/build.ts');
const { prime, tick } = await load<any>('src/sim/sim.ts');
const { orderUnit } = await load<any>('src/sim/units.ts');
const world = await load<any>('src/sim/world.ts');
const { flagsFor } = await load<any>('src/sim/player.ts');
const { T } = await load<any>('src/content/terrain.ts');
const { BUILDINGS } = await load<any>('src/content/buildings.ts');
const { createHost } = await load<any>('server/index.ts');
const { newKnowledge } = await load<any>('server/view.ts');

// --map=112x80: ta sama plansza w obu wersjach kodu, gdy domyślny rozmiar mapy się zmienił
const MAP = arg('map', '').split('x').map(Number);
const sizedWorld = MAP.length === 2 && MAP.every((v) => v > 0) ? (seed: number, d: number, o: unknown) => createWorld(seed, d, o, { size: { w: MAP[0], h: MAP[1] } }) : createWorld;
const mods: BattleModules = { createWorld: sizedWorld, createSettlement, spawnUnit, prime, orderUnit, world, flagsFor, T, BUILDINGS };
const TOWNS = Number(arg('towns', '0'));
const battle = (size: number) => makeBattle(mods, size, 1201, { towns: TOWNS });

const pct = (xs: number[], p: number) => {
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(a.length * p))] ?? 0;
};
const r2 = (v: number) => Math.round(v * 100) / 100;

function measureSim(size: number) {
  const s = battle(size);
  const times: number[] = [];
  const ticks = Math.round(SIM_SECONDS / 0.1);
  let peakUnits = 0;
  for (let i = 0; i < ticks; i++) {
    const t0 = performance.now();
    tick(s);
    times.push(performance.now() - t0);
    world.fxQueue.length = 0;
    peakUnits = Math.max(peakUnits, s.units.length);
  }
  return {
    size,
    ticks,
    unitsAtStart: size * 2,
    unitsAtEnd: s.units.length,
    towersAtEnd: s.buildings.filter((b: any) => b.type === 'tower').length,
    meanTickMs: r2(times.reduce((a, b) => a + b, 0) / times.length),
    p95TickMs: r2(pct(times, 0.95)),
    maxTickMs: r2(Math.max(...times)),
    // 10 kroków na sekundę: odsetek jednego rdzenia zużyty przy prędkości 1 i 4
    cpuAtSpeed1: r2((times.reduce((a, b) => a + b, 0) / times.length) * 10 / 1000),
  };
}

class Client {
  ws: WebSocket;
  seq = 0;
  bytes: Record<string, number> = {};
  counts: Record<string, number> = {};
  maxSize: Record<string, number> = {};
  motionAt: number[] = [];
  joined: any = null;
  counting = false;
  constructor(url: string) {
    this.ws = new WebSocket(url.replace('http:', 'ws:') + '/socket', { headers: { origin: url } });
    this.ws.on('message', (raw) => {
      const text = String(raw);
      const type = /^\{"type":"([a-z-]+)"/.exec(text)?.[1] ?? '?';
      if (type === 'joined' || type === 'lobby' && !this.joined) this.joined ??= type === 'joined' ? JSON.parse(text) : null;
      if (!this.counting) return;
      const n = Buffer.byteLength(text);
      this.bytes[type] = (this.bytes[type] ?? 0) + n;
      this.counts[type] = (this.counts[type] ?? 0) + 1;
      this.maxSize[type] = Math.max(this.maxSize[type] ?? 0, n);
      if (type === 'motion') this.motionAt.push(performance.now());
    });
  }
  async open() {
    await new Promise<void>((ok, no) => {
      if (this.ws.readyState === WebSocket.OPEN) ok();
      else {
        this.ws.once('open', () => ok());
        this.ws.once('error', no);
      }
    });
  }
  send(type: string, body: object = {}) {
    this.ws.send(JSON.stringify({ type, seq: ++this.seq, ...body }));
  }
  async waitJoined() {
    const t0 = performance.now();
    while (!this.joined && performance.now() - t0 < 5000) await new Promise((r) => setTimeout(r, 5));
    if (!this.joined) throw Error('Brak dołączenia');
  }
  close() {
    return new Promise<void>((ok) => {
      this.ws.once('close', () => ok());
      this.ws.close();
    });
  }
}

async function measureServer(size: number) {
  const host = await createHost({ port: 0, dataDir: await mkdtemp(resolve(tmpdir(), 'fog-battle-')) });
  const a = new Client(host.url);
  const b = new Client(host.url);
  try {
    const response = await fetch(host.url + '/api/lobbies', { method: 'POST', headers: { origin: host.url, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'A', maxPlayers: 2, aiCount: 0, difficulty: 0.85 }) });
    const created = (await response.json()) as { id: string; token: string; inviteUrl: string };
    await a.open();
    await b.open();
    a.ws.send(JSON.stringify({ type: 'join', id: created.id, token: created.token, name: 'A', protocol: PROTOCOL }));
    await a.waitJoined();
    b.ws.send(JSON.stringify({ type: 'join', id: created.id, token: created.inviteUrl.split('.').pop(), name: 'B', protocol: PROTOCOL }));
    await b.waitJoined();
    a.send('ready', { ready: true });
    b.send('ready', { ready: true });
    await new Promise((r) => setTimeout(r, 150));
    a.send('start');
    await new Promise((r) => setTimeout(r, 400));
    const l = host.lobbies.get(created.id);
    // zamiana świata na pole bitwy; gracze dostają świeże migawki
    l.state = battle(size);
    for (const seat of l.seats) seat.memory = newKnowledge(l.state);
    world.fxQueue.length = 0;
    host.broadcast(l, [], true);
    await new Promise((r) => setTimeout(r, 300));
    a.counting = b.counting = true;
    const elu0 = performance.eventLoopUtilization();
    const t0 = performance.now();
    const time0 = l.state.time;
    await new Promise((r) => setTimeout(r, WALL * 1000));
    const elu = performance.eventLoopUtilization(elu0);
    const wall = (performance.now() - t0) / 1000;
    a.counting = b.counting = false;
    const gaps = a.motionAt.slice(1).map((t, i) => t - a.motionAt[i]);
    const perClient = (c: Client) => ({
      kibPerSec: r2(Object.values(c.bytes).reduce((x, y) => x + y, 0) / 1024 / wall),
      motionKibPerSec: r2((c.bytes.motion ?? 0) / 1024 / wall),
      patchKibPerSec: r2((c.bytes.patch ?? 0) / 1024 / wall),
      motionHz: r2((c.counts.motion ?? 0) / wall),
      patchHz: r2((c.counts.patch ?? 0) / wall),
      meanMotionBytes: Math.round((c.bytes.motion ?? 0) / Math.max(1, c.counts.motion ?? 0)),
      meanPatchBytes: Math.round((c.bytes.patch ?? 0) / Math.max(1, c.counts.patch ?? 0)),
      maxPatchBytes: c.maxSize.patch ?? 0,
    });
    return {
      size,
      wallSeconds: r2(wall),
      simSeconds: r2(l.state.time - time0),
      // ile sekund gry serwer zdążył policzyć na sekundę: 1 = nadąża przy prędkości 1
      simRate: r2((l.state.time - time0) / wall),
      serverEventLoop: r2(elu.utilization),
      motionGapP95Ms: r2(pct(gaps, 0.95)),
      motionGapMaxMs: r2(Math.max(0, ...gaps)),
      host: perClient(a),
      guest: perClient(b),
    };
  } finally {
    await Promise.allSettled([a.close(), b.close()]);
    await host.close();
  }
}

const sim = SIZES.map(measureSim);
for (const r of sim) console.log('sim', JSON.stringify(r));
const server = [];
for (const size of SIZES) {
  const r = await measureServer(size);
  server.push(r);
  console.log('server', JSON.stringify(r));
}
const out = arg('json', '');
if (out) writeFileSync(out, JSON.stringify({ root: ROOT, towns: TOWNS, simSeconds: SIM_SECONDS, wallSeconds: WALL, sim, server }, null, 1));
process.exit(0);
