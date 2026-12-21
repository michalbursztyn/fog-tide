// Wspólne klocki HTML interfejsu. Moduły paneli składają z nich widok zamiast kopiować znaczniki;
// wygląd należy do styles/kit.css, dane i polecenia do modułów gry.
import type { Res } from '../../sim/types';
import { ico, type IconName } from './icons';

export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** liczba do HUD: całe od 100, jedno miejsce po przecinku poniżej 10 */
export const fmt = (v: number): string => (Math.abs(v) >= 100 ? Math.floor(v).toString() : v.toFixed(v < 10 ? 1 : 0)).replace('.', ',');
/** przyrost na sekundę ze znakiem */
export const rate = (v: number): string => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1).replace('.', ',')}`;
export const dec = (v: number, d = 1): string => v.toFixed(d).replace('.', ',');
export const pct = (m: number): string => { const v = Math.round((m - 1) * 100); return `${v >= 0 ? '+' : '−'}${Math.abs(v)}%`; };

export const RES_ICON: Record<keyof Res, IconName> = { food: 'food', mat: 'mat', ess: 'ess', iron: 'iron' };
export const RES_NAME: Record<keyof Res, string> = { food: 'Żywność', mat: 'Materiały', ess: 'Esencja', iron: 'Żelazo' };
export const RES_GEN: Record<keyof Res, string> = { food: 'żywności', mat: 'materiałów', ess: 'Esencji', iron: 'żelaza' };
/** kolejność zasobów w kosztach; żelazo (sim/mines) tylko tam, gdzie koszt je zawiera */
const COST_KEYS = ['food', 'mat', 'ess', 'iron'] as const;

/**
 * Koszt: ikona zasobu i liczba w kroju pikselowym. `have` zaznacza na czerwono brakujący zasób,
 * `extra` dopisuje np. ludność albo czas (już sformatowane fragmenty).
 */
export function cost(c: Partial<Res>, have?: Partial<Res>, extra: string[] = []): string {
  const parts: string[] = [];
  for (const k of COST_KEYS) {
    const v = c[k];
    if (!v) continue;
    const lack = have && (have[k] ?? 0) < v;
    parts.push(`<span class="${lack ? 'lack' : ''}" aria-label="${v} ${RES_GEN[k]}">${ico(RES_ICON[k])}${v}</span>`);
  }
  parts.push(...extra);
  return `<span class="cost">${parts.join('') || '<span class="free">0</span>'}</span>`;
}
export const costPop = (n: number): string => `<span aria-label="${n} mieszkańców">${ico('pop')}${n}</span>`;
export const costTime = (s: number): string => `<span aria-label="${Math.round(s)} s">${ico('time')}${Math.round(s)}</span>`;

/** tekstowy opis kosztu do dymków */
export function costText(c: Partial<Res>): string {
  return COST_KEYS.filter((k) => c[k]).map((k) => `${c[k]} ${RES_GEN[k]}`).join(', ') || 'za darmo';
}

export const num = (v: string | number, cls = ''): string => `<span class="num${cls ? ' ' + cls : ''}">${v}</span>`;

/** pasek wartości 0–1 */
export function meter(v: number, tone = '', thin = false): string {
  const p = Math.max(0, Math.min(1, v));
  return `<div class="meter${thin ? ' thin' : ''}${tone ? ' ' + tone : ''}"><i style="--v:${(p * 100).toFixed(1)}%"></i></div>`;
}
export function hpMeter(v: number, thin = false): string {
  return meter(v, `hp${v < 0.34 ? ' low' : v < 0.67 ? ' mid' : ''}`, thin);
}

export const chip = (text: string, tone = '', tip = ''): string => `<span class="chip${tone ? ' ' + tone : ''}"${tip ? ` data-tip="${esc(tip)}"` : ''}>${text}</span>`;
export const kbd = (k: string): string => `<span class="kbd">${esc(k)}</span>`;

/** nagłówek sekcji z wartością po prawej */
export const sec = (title: string, value = '', tone = '', tip = ''): string =>
  `<div class="sec"${tip ? ` data-tip="${esc(tip)}"` : ''}>${esc(title)}${value ? `<span class="v${tone ? ' ' + tone : ''}">${value}</span>` : ''}</div>`;

// ---- sekcje rozwijane z pamięcią stanu (per rodzaj panelu, nie per odświeżenie)
const folds = new Map<string, boolean>();
let foldWatch = false;
/** rozwijana sekcja; `key` wspólny dla rodzaju panelu, np. 'settlement.training' */
export interface FoldOptions { open?: boolean; value?: string; tone?: string; tip?: string }
export function fold(key: string, title: string, body: string, o: FoldOptions = {}): string {
  watchFolds();
  const isOpen = folds.get(key) ?? !!o.open;
  return `<details class="fold" data-fold="${esc(key)}"${isOpen ? ' open' : ''}><summary${o.tip ? ` data-tip="${esc(o.tip)}"` : ''}>${esc(title)}${o.value ? `<span class="v${o.tone ? ' ' + o.tone : ''}">${o.value}</span>` : ''}</summary>${body}</details>`;
}
function watchFolds(): void {
  if (foldWatch || typeof document === 'undefined') return;
  foldWatch = true;
  document.addEventListener('toggle', (e) => {
    const el = e.target as HTMLElement;
    if (el instanceof HTMLDetailsElement && el.dataset.fold) folds.set(el.dataset.fold, el.open);
  }, true);
}

/** wiersz klucz → wartość w siatce .kv */
export const kv = (key: string, value: string, icon?: IconName, tip = ''): string =>
  `<dt${tip ? ` class="tl" data-tip="${esc(tip)}"` : ''}>${icon ? ico(icon) : ''}${key}</dt><dd>${value}</dd>`;

/** przycisk polecenia (delegacja przez data-act) */
export interface ButtonSpec {
  act: string;
  label: string;
  data?: Record<string, string | number>;
  tone?: '' | 'primary' | 'danger' | 'ghost';
  size?: '' | 's' | 'l';
  icon?: IconName;
  key?: string;
  tip?: string;
  /** powód niedostępności: przycisk wyłączony, powód w dymku */
  blocked?: string | null;
  on?: boolean;
  extra?: string;
}
export function button(b: ButtonSpec): string {
  const cls = ['btn', b.tone ? `btn-${b.tone}` : '', b.size ? `btn-${b.size}` : '', b.on ? 'on' : '', b.blocked ? 'dis' : ''].filter(Boolean).join(' ');
  const data = Object.entries(b.data ?? {}).map(([k, v]) => ` data-${k}="${esc(String(v))}"`).join('');
  const tip = b.blocked ? (b.tip ? `${b.tip}\n(${b.blocked})` : b.blocked) : b.tip;
  return `<button class="${cls}" data-act="${b.act}"${data}${tip ? ` data-tip="${esc(tip)}"` : ''}${b.blocked ? ' aria-disabled="true"' : ''}>${b.icon ? ico(b.icon) : ''}${b.label}${b.extra ?? ''}${b.key ? kbd(b.key) : ''}</button>`;
}

export { ico };
export type { IconName };
