// Kronika wydarzeń (lewa krawędź) i cele (prawa krawędź): krótkie, klikalne wpisy bez ciężkich ramek.
import { BUILDINGS } from '../../content/buildings';
import { OBJECTIVES } from '../../content/objectives';
import { activeObjectives } from '../../sim/objectives';
import type { GameState, LogKind } from '../../sim/types';
import { buildingName, formatTime } from '../../sim/world';
import { cost, esc, ico, type IconName } from '../kit/html';

const KIND_ICON: Partial<Record<LogKind, IconName>> = { good: 'check', bad: 'warn', tide: 'mist', discovery: 'ess', war: 'swords' };

export function logHtml(s: GameState): string {
  return s.log.slice(-6).reverse().map((l, i) => {
    const at = l.x !== undefined ? ` data-act="focus" data-x="${l.x}" data-y="${l.y}"` : '';
    const icon = KIND_ICON[l.kind];
    return `<div class="e ${l.kind}${at ? ' go' : ''}"${at} style="--age:${i}">${icon ? ico(icon) : '<i class="dot"></i>'}<span class="t num">${formatTime(l.t)}</span><span class="tx">${esc(l.text)}</span></div>`;
  }).join('');
}

/** teksty celów z nazwami budowli w kulturze gracza */
export function cultureText(s: GameState, text: string): string {
  for (const id of ['huts', 'lumber', 'barracks', 'condenser', 'tower', 'farm']) {
    const own = buildingName(s, 0, id);
    if (own !== BUILDINGS[id].name) text = text.split(BUILDINGS[id].name).join(own);
  }
  return text;
}

export function goalsHtml(s: GameState): string {
  const list = activeObjectives(s);
  if (!list.length) return '';
  return `<div class="gh"><span class="label">Cele</span><span class="num muted">${s.objectives.length}/${OBJECTIVES.length}</span></div>${list.map((o) => `<div class="goal" data-tip="${esc(cultureText(s, o.hint))}"><i class="pip"></i><span class="gt">${esc(o.titles?.[s.factions[0].defId] ?? cultureText(s, o.title))}</span>${cost(o.reward)}</div>`).join('')}`;
}
