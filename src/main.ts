import { MultiplayerUI } from './ui/multiplayer';
import Phaser from 'phaser';
import { game } from './game';
import { WorldScene } from './render/WorldScene';
import { UI } from './ui/ui';
import { sound } from './audio/sound';

window.addEventListener('pointerdown', () => sound.unlock());
window.addEventListener('keydown', () => sound.unlock());

const scene = new WorldScene();

const phaser = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#0d0c14',
  pixelArt: true,
  scale: { mode: Phaser.Scale.RESIZE, width: Math.max(640, window.innerWidth), height: Math.max(400, window.innerHeight) },
  scene: [scene],
  render: { antialias: true, roundPixels: false },
});

phaser.events.once(Phaser.Core.Events.READY, () => {
  // interfejs startuje, gdy scena ma już tekstury
  const wait = () => { if (scene.sys.isActive() && scene.textures.exists('shadow')) {new UI(scene);new MultiplayerUI(scene);} else setTimeout(wait,50); };
  wait();
});

if (import.meta.env.DEV) Object.assign(window, { game, phaser, scene });
