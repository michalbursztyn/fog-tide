// Oprawa oblężenia z żelazem (sim/siege): kamień katapulty i wieży miotającej w locie.
// Płótno 14×14, środek kamienia (7,7); bursztynowy ładunek świeci ciepło, kamień oblężniczy jest większy.
import type Phaser from 'phaser';
import { circle, oval, rect, type Ctx } from './races/types';
import { pixelCanvas } from './textures';

function stone(c: Ctx, amber: boolean, heavy: boolean): void {
  const r = heavy ? 4.2 : 3.4;
  if (amber) oval(c, 7, 7, r + 2, r + 1.6, 'rgba(242,165,65,0.4)');
  circle(c, 7, 7, r, amber ? '#b47b3c' : '#8f8a7e', '#26201c', 1);
  rect(c, 5, 5, 2, 2, amber ? '#f3d79a' : '#cfcabd');
  rect(c, 8, 8, 2, 1.4, amber ? '#7a4a1c' : '#6a665c');
}

export function ensureShellTexture(scene: Phaser.Scene, amber: boolean, heavy: boolean): string {
  const key = `shell_${amber ? 'amber' : 'stone'}_${heavy ? 'h' : 'l'}`;
  pixelCanvas(scene, key, 14, 14, (c) => stone(c, amber, heavy));
  return key;
}
