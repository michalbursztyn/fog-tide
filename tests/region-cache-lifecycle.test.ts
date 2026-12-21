import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('regions: porzucony świat i jego mapa mogą zostać zwolnione bez kolejnego zapytania', { timeout: 15000 }, () => {
  const script = fileURLToPath(new URL('../scripts/measure-region-cache-lifecycle.mjs', import.meta.url));
  const output = execFileSync(process.execPath, ['--jitless', '--expose-gc', '--import', 'tsx', script], { encoding: 'utf8', windowsHide: true });
  const result = JSON.parse(output) as { trials: { worldCollected: boolean; terrainCollected: boolean; componentsCollected: boolean }[] };
  assert.equal(result.trials.length, 3);
  for (const trial of result.trials) assert.deepEqual(trial, { worldCollected: true, terrainCollected: true, componentsCollected: true });
});
