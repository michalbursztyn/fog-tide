// Te same partie co `balance-ai.ts`, rozdzielone na kilka procesów: wynik (tekst i plik JSON)
// jest taki sam jak z jednego procesu, a seria 8–12 map trwa kilka razy krócej.
// Użycie: npm run balance:batch -- [--jobs=N] [argumenty balance-ai: --mode --seeds --first --minutes --cultures --json]
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (name: string, fallback: string) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const SEEDS = Number(arg('seeds', '6'));
const FIRST = Number(arg('first', '1'));
const JOBS = Math.max(1, Math.floor(Number(arg('jobs', String(Math.max(1, cpus().length - 1))))) || 1);
const OUT = arg('json', '');
/** ziarno k-tej mapy, jak w balance-ai.ts */
const STEP = 7919;
// pozostałe argumenty (tryb, minuty, kultury) idą do procesów potomnych bez zmian
const passthrough = args.filter((a) => !/^--(jobs|seeds|first|json)=/.test(a));

/** ciągłe bloki map [a, b): pierwsze bloki o jedną mapę dłuższe, puste pomijamy */
function blocks(n: number, jobs: number): [number, number][] {
  const out: [number, number][] = [];
  const base = Math.floor(n / jobs);
  const extra = n % jobs;
  let a = 0;
  for (let j = 0; j < jobs; j++) {
    const len = base + (j < extra ? 1 : 0);
    if (len > 0) out.push([a, a + len]);
    a += len;
  }
  return out;
}

interface Job { a: number; b: number; json: string; out: string; err: string; code: number | null; child?: ChildProcess }

async function main(): Promise<number> {
  const t0 = Date.now();
  const dir = mkdtempSync(join(tmpdir(), 'balance-batch-'));
  const jobs: Job[] = blocks(SEEDS, JOBS).map(([a, b], i) => ({ a, b, json: join(dir, `${i}.json`), out: '', err: '', code: null }));
  try {
    const finished = await Promise.all(
      jobs.map(
        (job) =>
          new Promise<Job>((done) => {
            const child = spawn(process.execPath, ['--import', 'tsx', 'scripts/balance-ai.ts', ...passthrough, `--first=${FIRST + job.a * STEP}`, `--seeds=${job.b - job.a}`, `--json=${job.json}`], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
            job.child = child;
            child.stdout.setEncoding('utf8').on('data', (d: string) => (job.out += d));
            child.stderr.setEncoding('utf8').on('data', (d: string) => (job.err += d));
            child.on('close', (code) => {
              job.code = code;
              // błąd jednego procesu kończy całą serię: pozostałe nie muszą liczyć dalej
              if (code !== 0) for (const o of jobs) if (o !== job && o.code === null) o.child?.kill();
              done(job);
            });
          }),
      ),
    );
    const failed = finished.find((j) => j.code !== 0 && j.err) ?? finished.find((j) => j.code !== 0);
    if (failed) {
      process.stderr.write(`Proces dla map ${failed.a}–${failed.b - 1} zakończył się błędem (kod ${failed.code}).\n${failed.err}`);
      return 1;
    }
    // wiersze tekstowe w kolejności map, bez czasów procesów potomnych
    for (const job of finished) for (const line of job.out.split(/\r?\n/)) if (line && !line.startsWith('czas ')) console.log(line);
    console.log(`czas ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    if (OUT && !finished.length) writeFileSync(OUT, JSON.stringify({ mode: arg('mode', 'pve'), minutes: Number(arg('minutes', '90')), games: [] }, null, 1));
    else if (OUT) {
      const parts = finished.map((j) => JSON.parse(readFileSync(j.json, 'utf8')) as { mode: string; minutes: number; games: unknown[] });
      writeFileSync(OUT, JSON.stringify({ mode: parts[0].mode, minutes: parts[0].minutes, games: parts.flatMap((p) => p.games) }, null, 1));
    }
    return 0;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

process.exitCode = await main();
