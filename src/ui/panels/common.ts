// Szkielet panelu zaznaczenia: zawsze ten sam porządek, żeby gracz wiedział, gdzie szukać.
// nagłówek (obraz, nazwa, stan) → główna akcja → najważniejsze liczby → sekcje → czynności rzadkie.
import { esc, ico, type IconName } from '../kit/html';

export interface HeadSpec {
  pic: string;
  title: string;
  /** kolor nazwy (barwa frakcji) */
  color?: string;
  sub: string;
  chips?: string;
  /** dodatkowy portret po prawej (bohater) */
  side?: string;
}

export function head(h: HeadSpec): string {
  return `<header class="sel-head"><div class="sel-pic">${h.pic}</div><div class="sel-id"><h2 class="title"${h.color ? ` style="color:${h.color}"` : ''}>${h.title}</h2><div class="sel-sub">${h.sub}</div>${h.chips ? `<div class="sel-chips">${h.chips}</div>` : ''}</div>${h.side ?? ''}</header>`;
}

export const actions = (html: string): string => (html.trim() ? `<div class="sel-act">${html}</div>` : '');
export const foot = (html: string): string => (html.trim() ? `<footer class="sel-foot">${html}</footer>` : '');
export const stats = (rows: string): string => (rows.trim() ? `<dl class="kv">${rows}</dl>` : '');
/** pasek najważniejszych liczb: ikona, wartość, krótki podpis; szczegóły w dymku */
export interface TallyCell { icon: IconName; value: string; label: string; tip?: string; tone?: string; extra?: string }
export const tally = (cells: TallyCell[]): string =>
  `<div class="tally">${cells.map((c) => `<div class="tc${c.tone ? ' ' + c.tone : ''}"${c.tip ? ` data-tip="${esc(c.tip)}"` : ''}>${ico(c.icon)}<b class="num">${c.value}</b><small>${c.label}</small>${c.extra ?? ''}</div>`).join('')}</div>`;
export const para = (text: string, cls = ''): string => (text ? `<p class="${cls || 'desc'}">${esc(text)}</p>` : '');
/** karta stanu (stworzenia, legowiska): co widzę, co mogę, ryzyko, skutek */
export function stateCard(tone: string, title: string, body = ''): string {
  return `<div class="state-card ${tone}"><b>${title}</b>${body}</div>`;
}
