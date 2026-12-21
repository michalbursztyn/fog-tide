// Kopalnie w istniejących panelach (sim/mines): obsada górników, wydobycie żelaza, złoże, magazyn państwa
// i przyczyna postoju; podsumowanie kopalń osady, dymek złoża na mapie i podpowiedź przy stawianiu.
// Bez nowych okien. Liczy to samo co symulacja, więc w multiplayerze mówi to, co zrobi serwer.
import { IRON, MINING, STALLS } from '../content/mines';
import { SPECS } from '../content/specs';
import { mineRate } from '../sim/mines';
import { depositAt, depositOf, depositsWord, knownDeposits, minesRules } from '../sim/mines-rules';
import { ironCap, specMult } from '../sim/specs';
import type { Building, GameState, Settlement } from '../sim/types';
import { settlementOf, workName, workWorkers } from '../sim/works';
import { esc, kv } from './kit/html';

const perMin = (v: number) => (v * 60).toFixed(1).replace('.', ',');

/** stan kopalni do chipu panelu: postój, niepełna obsada albo praca */
export function mineState(s: GameState, b: Building): [string, string] | null {
  if (b.type !== 'mine' || b.progress < 1 || !minesRules(s, b.faction)) return null;
  if (b.stall) return [STALLS[b.stall].label, b.stall === 'staff' || b.stall === 'full' ? 'warn' : 'bad'];
  return b.workers < workWorkers(s, b) ? ['niepełna obsada', 'warn'] : ['wydobywa', 'good'];
}

/** krótki stan do karty zakładu w panelu osady */
export function mineCardStatus(s: GameState, b: Building): string | null {
  if (b.type !== 'mine' || b.progress < 1) return null;
  const staff = `<span class="${b.workers >= workWorkers(s, b) ? 'ok' : 'warn'}">${b.workers}/${workWorkers(s, b)}</span>`;
  if (b.stall) return `${staff} <span class="warn">${esc(STALLS[b.stall].label)}</span>`;
  return `${staff} <span class="muted">+${perMin(mineRate(s, b))} żelaza/min</span>`;
}

/** wiersze panelu własnej kopalni (rywal widzi poziom i postój, bez obsady i wydobycia) */
export function mineRows(s: GameState, b: Building): string {
  if (b.type !== 'mine' || !minesRules(s, b.faction)) return '';
  const dep = depositOf(s, b);
  if (b.faction !== 0) return kv('Złoże', dep?.rich ? 'bogate' : 'zwykłe', 'pick') + (b.stall ? kv('Postój', `<span class="warn">${esc(STALLS[b.stall].label)}</span>`) : '');
  const st = settlementOf(s, b);
  let out = kv('Górnicy', `${b.workers}<span class="muted"> / ${workWorkers(s, b)}</span>`, 'hammer', 'Górnicy\nMieszkańcy osady pracujący w kopalni. Gospodarka obsadza kopalnie po innych zakładach, chyba że osada ma priorytet pracy „Żelazo”.');
  const parts: string[] = [];
  if (dep?.rich) parts.push(`bogate złoże ×${String(IRON.rich).replace('.', ',')}`);
  const guild = specMult(st, 'iron');
  if (guild > 1) parts.push(`${SPECS[MINING].name} +${Math.round((guild - 1) * 100)}%`);
  const rate = b.stall ? 0 : mineRate(s, b);
  out += kv('Wydobycie', `${b.stall ? '<span class="warn">stoi</span>' : `+${perMin(rate)} żelaza/min`}${parts.length ? `<br><small class="muted">${esc(parts.join(' · '))}</small>` : ''}`, 'iron');
  if (!dep) out += kv('Złoże', '<span class="warn">brak złoża pod kopalnią</span>', 'pick');
  else out += kv('Złoże', dep.rich ? 'bogate' : 'zwykłe', 'pick');
  if (b.stall) out += kv('Postój', `<span class="warn">${esc(STALLS[b.stall].label)}</span><br><small class="muted">${esc(STALLS[b.stall].fix)}</small>`, 'warn');
  const have = s.factions[0].res.iron ?? 0, cap = ironCap(s, 0);
  out += kv('Magazyn żelaza', `${Math.floor(have)}<span class="muted"> / ${cap}</span>`, 'storage', 'Magazyn żelaza państwa\nWspólny zapas, jak żywność i materiały. Rośnie z poziomem osad, a w Gwarectwie bardziej. Przy pełnym magazynie kopalnie stoją.');
  return out;
}

/** kopalnie osady w jednym wierszu: wydobycie, postoje i magazyn (panel osady) */
export function minesSummary(s: GameState, st: Settlement): string {
  if (!minesRules(s, st.faction)) return '';
  const mines = s.buildings.filter((b) => b.settlementId === st.id && b.type === 'mine' && b.progress >= 1);
  const known = knownDeposits(s, st.faction).filter((d) => s.map.owner[d.y * s.map.w + d.x] === st.faction && !s.buildings.some((b) => b.x === d.x && b.y === d.y));
  if (!mines.length && !known.length) return '';
  const rate = mines.reduce((a, b) => a + (b.stall ? 0 : mineRate(s, b)), 0);
  const stalled = mines.filter((b) => b.stall).map((b) => `${workName(s, b)}: ${STALLS[b.stall!].label}`);
  return `<div class="supply-card"><b>Kopalnie osady</b><p>${mines.length ? `+${perMin(rate)} żelaza na minutę z ${mines.length === 1 ? 'kopalni' : `${mines.length} kopalń`}` : 'Brak kopalń'}${known.length ? ` · wolne złoża w ziemiach: ${depositsWord(known.length)}` : ''}</p>${stalled.length ? `<p class="hint warn">${esc(stalled.join(' · '))}</p>` : ''}<p class="hint">Magazyn żelaza państwa: ${Math.floor(s.factions[st.faction].res.iron ?? 0)} / ${ironCap(s, st.faction)}.${st.spec === MINING ? '' : ' Gwarectwo rozbuduje kopalnie w Głęboki Szyb i powiększy magazyn.'}</p></div>`;
}

/** linia dymka mapy nad złożem */
export function depositTip(s: GameState, x: number, y: number): string | null {
  const d = depositAt(s, x, y);
  if (!d) return null;
  const mine = s.buildings.some((b) => b.x === x && b.y === y && b.type === 'mine');
  return `<b>${d.rich ? 'Bogate złoże rudy' : 'Złoże rudy'}</b><br><span class="muted">${mine ? 'Pod kopalnią.' : `Postaw tu Kopalnię (Gospodarka), gdy złoże leży w ziemiach twojej osady.${d.rich ? ' Daje o połowę więcej żelaza.' : ''}`}</span>`;
}
