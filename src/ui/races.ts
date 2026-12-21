// Karty wyboru rasy gracza: ekran nowej gry (singleplayer) i lobby multiplayer.
// Obrazki to prawdziwe tekstury renderera (portret bohatera i jednostki w oprawie rasy).
import type Phaser from 'phaser';
import { PLAYER_RACES, RACES, ROLE_NAMES, type RaceId } from '../content/races';
import { UNITS } from '../content/units';
import { ensurePortraitTexture, ensureUnitTexture } from '../render/textures';

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const SAMPLE = ['warden', 'slinger', 'rider', 'horn'];
/** kolor właściciela na kartach: niezależny od rasy (w grze zależy od miejsca gracza) */
const OWNER = '#f2a541';

const images = new Map<string, string>();
function image(scene: Phaser.Scene, key: string): string {
  let url = images.get(key);
  if (!url) {
    url = scene.textures.getBase64(key);
    images.set(key, url);
  }
  return url;
}

export interface RaceCardOptions {
  /** wybrana rasa */
  selected: string | undefined;
  /** rasy zajęte przez innych graczy: nazwa gracza */
  taken?: Partial<Record<RaceId, string>>;
  /** atrybut data-* przycisku (np. data-race) */
  attr: string;
  ownerColor?: string;
  /** opcjonalne data-act dla delegowanej obsługi kliknięć */
  act?: string;
}

export function raceCardsHtml(scene: Phaser.Scene, o: RaceCardOptions): string {
  const ownerColor = o.ownerColor ?? OWNER;
  return `<div class="race-pick">${PLAYER_RACES.map((id) => {
    const r = RACES[id];
    const on = o.selected === id || PLAYER_RACES.length === 1;
    const portrait = ensurePortraitTexture(scene, r.style, ownerColor);
    const units = SAMPLE.map((t) => `<img class="sprite" src="${image(scene, ensureUnitTexture(scene, t, 0, ownerColor, 1, r.style))}" alt="" data-tip="${esc(`${r.units[t].name}
${ROLE_NAMES[t]}: ${r.units[t].look}`)}">`).join('');
    const tip = `${r.name}
${r.desc}

Bohater: ${r.units.lanternkeeper.name}. ${r.units.lanternkeeper.look}`;
    return `<button class="race-card f-card ${on ? 'on' : ''}" ${o.act ? `data-act="${o.act}" ` : ''}${o.attr}="${id}" data-tip="${esc(tip)}" style="--owner:${ownerColor}">
      ${portrait ? `<img class="race-portrait sprite" src="${image(scene, portrait)}" alt="">` : ''}
      <span class="race-head"><b style="color:${ownerColor}">${esc(r.name)}</b><small>bohater: ${esc(r.units.lanternkeeper.name)}</small></span>
      <span class="race-units">${units}</span>
      <span class="race-look">${esc(r.look[0])}</span>
    </button>`;
  }).join('')}</div>
  <p class="hint race-hint">Prowadzisz Ludzi. W multiplayerze każdy gracz ma własne barwy i sztandary. Pozostałe ludy zamieszkują świat jako niezależne społeczności SI.</p>`;
}

/** krótki opis jednostki dla dymków: nazwa w rasie i wspólna funkcja */
export function unitTitle(name: string, type: string): string {
  const role = ROLE_NAMES[type];
  return role && role !== name.toLowerCase() ? `${name} · ${role}` : name || UNITS[type].name;
}
