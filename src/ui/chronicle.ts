// Kronika i podsumowanie partii: wykres rozwoju z wydarzeniami na osi czasu, tabela cywilizacji
// i kluczowe chwile. Wszystko liczone z kroniki (próbki co minutę), bez szacunków.
import { CHRONICLE_KEYS, type ChronicleKey } from '../sim/chronicle';
import { chronicleFactions, factionSummaries, keyMoments, type FactionSummary } from '../sim/summary';
import type { GameState } from '../sim/types';
import { fdef, formatTime } from '../sim/world';

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** zakładki wykresu: klucz próbki i podpis */
const TABS: [ChronicleKey, string][] = [
  ['pop', 'Ludność'],
  ['army', 'Armia'],
  ['land', 'Ziemie'],
  ['settlements', 'Osady'],
  ['towers', 'Wieże'],
  ['kills', 'Pokonani wrogowie'],
  ['lost', 'Utracone jednostki'],
  ['ess', 'Esencja w skarbcu'],
  ['disc', 'Odkrycia'],
  ['iron', 'Żelazo w zapasie'],
  ['mines', 'Ukończone kopalnie'],
  ['catapults', 'Katapulty'],
];

/** kolumny tabeli cywilizacji: klucz, podpis, czy pokazać szczyt zamiast wartości końcowej */
const COLUMNS: [ChronicleKey, string, 'peak' | 'last'][] = [
  ['pop', 'Ludność (szczyt)', 'peak'],
  ['army', 'Armia (szczyt)', 'peak'],
  ['settlements', 'Osady (szczyt)', 'peak'],
  ['land', 'Ziemie (szczyt)', 'peak'],
  ['towers', 'Wieże (szczyt)', 'peak'],
  ['kills', 'Pokonani', 'last'],
  ['lost', 'Utraceni', 'last'],
  ['captured', 'Zdobyte osady', 'last'],
  ['disc', 'Odkrycia', 'last'],
  ['ess', 'Esencja na koniec', 'last'],
  ['iron', 'Żelazo na koniec', 'last'],
  ['mines', 'Kopalnie (szczyt)', 'peak'],
  ['catapults', 'Katapulty (szczyt)', 'peak'],
];

const col = (s: GameState, f: number) => (s.factions[f] ? fdef(s, f).css : '#888');

/** frakcje do pokazania: pełna wiedza po końcu partii, w trakcie tylko własna */
const shown = (s: GameState, all: boolean) => (all ? chronicleFactions(s) : chronicleFactions(s).filter((f) => f === 0));

/** czy kronika ma już dane danego rodzaju (starsze zapisy nie znały zasobów i odkryć) */
const hasKey = (s: GameState, key: ChronicleKey) => !!s.chronicle?.samples.some((x) => Object.values(x.f).some((v) => v[CHRONICLE_KEYS.indexOf(key)] !== undefined));

/** zakładki Przebieg / Cywilizacje / Kluczowe chwile; pusty tekst, gdy kronika jest za krótka */
export function chronicleHtml(s: GameState, all = true): string {
  const c = s.chronicle;
  if (!c || c.samples.length < 2) return '';
  const ids = shown(s, all);
  const legend = ids.map((f) => `<span class="chron-key"><i style="background:${col(s, f)}"></i>${esc(s.factions[f]?.name ?? '?')}</span>`).join('');
  const tabs = TABS.filter(([k]) => hasKey(s, k))
    .map(([k, n], i) => `<button class="btn btn-s ${i === 0 ? 'on' : ''}" data-chron="${k}">${n}</button>`)
    .join('');
  const moments = keyMoments(s, 0, all)
    .map((m) => `<li class="${m.source}"><b>${formatTime(m.t)}</b> <span style="color:${m.f === undefined ? 'inherit' : col(s, m.f)}">${esc(m.text)}</span></li>`)
    .join('');
  return `<div class="chronicle">
    <div class="chron-views tabs"><button class="tab on" data-chron-view="plot">Przebieg</button><button class="tab" data-chron-view="table">${all ? 'Cywilizacje' : 'Twoje liczby'}</button><button class="tab" data-chron-view="moments">Kluczowe chwile</button></div>
    <div data-chron-pane="plot">
      <div class="chron-tabs">${tabs}</div>
      <div class="chron-plot"><canvas class="chron-canvas" width="760" height="250"></canvas></div>
      <div class="chron-legend">${legend}<span class="chron-key muted"><i class="tri"></i>wydarzenie</span></div>
      <div class="chron-read">Najedź na wykres, żeby odczytać wartości w danej minucie.</div>
    </div>
    <div data-chron-pane="table" hidden>${tableHtml(s, factionSummaries(s).filter((r) => ids.includes(r.id)))}</div>
    <div data-chron-pane="moments" hidden>${moments ? `<ol class="chron-events">${moments}</ol>` : '<p class="hint">Na razie nic wartego zapamiętania.</p>'}</div>
    <p class="hint chron-note">Liczby pochodzą z kroniki partii: stan każdej cywilizacji zapisywany co minutę gry i wielkie wydarzenia.</p>
  </div>`;
}

function tableHtml(s: GameState, rows: FactionSummary[]): string {
  const cols = COLUMNS.filter(([k]) => hasKey(s, k));
  const cell = (r: FactionSummary, [k, , mode]: (typeof COLUMNS)[number]) => {
    const v = mode === 'peak' ? r.peak[k] : undefined;
    if (mode === 'peak') return v ? `<td data-tip="${esc(`Szczyt w ${formatTime(v.t)}\nNa koniec: ${r.last[k] ?? 0}`)}">${v.v}</td>` : '<td>—</td>';
    return `<td>${r.last[k] ?? '—'}</td>`;
  };
  return `<div class="chron-table-wrap"><table class="chron-table"><thead><tr><th></th>${cols.map(([, n]) => `<th>${n}</th>`).join('')}</tr></thead><tbody>${rows
    .map(
      (r) => `<tr><th style="color:${col(s, r.id)}">${esc(r.name)}${r.goneAt !== null ? `<small>upadek ok. ${formatTime(r.goneAt)}</small>` : ''}</th>${cols.map((c) => cell(r, c)).join('')}</tr>`,
    )
    .join('')}</tbody></table></div>`;
}

/** podpina zakładki, rysuje pierwszy wykres i odczyt pod kursorem w już wyświetlonym oknie */
export function drawChronicle(root: ParentNode, s: GameState, all = true): void {
  const canvas = root.querySelector<HTMLCanvasElement>('.chron-canvas');
  if (!canvas) return;
  const ids = shown(s, all);
  let key: ChronicleKey = 'pop';
  const read = root.querySelector<HTMLElement>('.chron-read');
  const events = all ? s.chronicle!.events : keyMoments(s, 0, false).filter((m) => m.source === 'event');
  const show = (k: ChronicleKey) => {
    key = k;
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-chron]')) b.classList.toggle('on', b.dataset.chron === k);
    plot(canvas, s, k, ids, events, null);
  };
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-chron]')) b.onclick = () => show(b.dataset.chron as ChronicleKey);
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-chron-view]'))
    b.onclick = () => {
      for (const o of root.querySelectorAll<HTMLButtonElement>('[data-chron-view]')) o.classList.toggle('on', o === b);
      for (const p of root.querySelectorAll<HTMLElement>('[data-chron-pane]')) p.hidden = p.dataset.chronPane !== b.dataset.chronView;
    };
  canvas.onpointermove = (e) => {
    const r = canvas.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * canvas.width;
    const smp = plot(canvas, s, key, ids, events, x);
    if (!smp || !read) return;
    const k = CHRONICLE_KEYS.indexOf(key);
    const vals = ids
      .filter((f) => smp.f[f]?.[k] !== undefined)
      .map((f) => `<span style="color:${col(s, f)}">${esc(s.factions[f]?.name ?? '?')}: <b>${smp.f[f][k]}</b></span>`)
      .join(' · ');
    const near = events.filter((ev) => Math.abs(ev.t - smp.t) <= 30).map((ev) => `<div>${formatTime(ev.t)} ${esc(ev.text)}</div>`).join('');
    read.innerHTML = `<b>${formatTime(smp.t)}</b> · ${vals}${near}`;
  };
  canvas.onpointerleave = () => {
    plot(canvas, s, key, ids, events, null);
    if (read) read.textContent = 'Najedź na wykres, żeby odczytać wartości w danej minucie.';
  };
  show('pop');
}

const PAD = { l: 44, r: 12, t: 12, b: 34 };

/** rysuje wykres; przy podanym x zaznacza najbliższą próbkę i ją zwraca */
function plot(canvas: HTMLCanvasElement, s: GameState, key: ChronicleKey, ids: number[], events: { t: number; f?: number }[], hoverX: number | null) {
  const c = s.chronicle!;
  const ctx = canvas.getContext('2d')!;
  const W = canvas.width;
  const H = canvas.height;
  const k = CHRONICLE_KEYS.indexOf(key);
  ctx.clearRect(0, 0, W, H);
  const t0 = c.samples[0].t;
  const t1 = Math.max(t0 + 1, c.samples[c.samples.length - 1].t);
  let max = 1;
  for (const smp of c.samples) for (const f of ids) max = Math.max(max, smp.f[f]?.[k] ?? 0);
  const step = niceStep(max);
  max = Math.ceil(max / step) * step;
  const X = (t: number) => PAD.l + ((t - t0) / (t1 - t0)) * (W - PAD.l - PAD.r);
  const Y = (v: number) => H - PAD.b - (v / max) * (H - PAD.t - PAD.b);
  // siatka
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(230,224,210,0.65)';
  ctx.strokeStyle = 'rgba(230,224,210,0.12)';
  ctx.lineWidth = 1;
  for (let v = 0; v <= max; v += step) {
    ctx.beginPath();
    ctx.moveTo(PAD.l, Y(v) + 0.5);
    ctx.lineTo(W - PAD.r, Y(v) + 0.5);
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillText(String(v), PAD.l - 6, Y(v) + 4);
  }
  const minutes = (t1 - t0) / 60;
  const every = minutes > 90 ? 20 : minutes > 40 ? 10 : minutes > 12 ? 5 : 1;
  ctx.textAlign = 'center';
  for (let m = Math.ceil(t0 / 60 / every) * every; m * 60 <= t1; m += every) ctx.fillText(`${m} min`, X(m * 60), H - 6);
  // wydarzenia: trójkąciki nad osią czasu w kolorze frakcji
  for (const e of events) {
    if (e.t < t0 || e.t > t1) continue;
    ctx.fillStyle = e.f === undefined ? 'rgba(159,232,255,0.8)' : col(s, e.f);
    const x = X(e.t);
    const y = H - PAD.b + 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 4, y + 7);
    ctx.lineTo(x + 4, y + 7);
    ctx.closePath();
    ctx.fill();
  }
  // linie frakcji
  for (const f of ids) {
    ctx.strokeStyle = col(s, f);
    ctx.lineWidth = f === 0 ? 2.6 : 1.8;
    ctx.beginPath();
    let started = false;
    for (const smp of c.samples) {
      const v = smp.f[f]?.[k];
      if (v === undefined) continue;
      if (!started) ctx.moveTo(X(smp.t), Y(v));
      else ctx.lineTo(X(smp.t), Y(v));
      started = true;
    }
    ctx.stroke();
  }
  if (hoverX === null) return null;
  let best = c.samples[0];
  for (const smp of c.samples) if (Math.abs(X(smp.t) - hoverX) < Math.abs(X(best.t) - hoverX)) best = smp;
  ctx.strokeStyle = 'rgba(255,240,200,0.55)';
  ctx.beginPath();
  ctx.moveTo(X(best.t) + 0.5, PAD.t);
  ctx.lineTo(X(best.t) + 0.5, H - PAD.b);
  ctx.stroke();
  for (const f of ids) {
    const v = best.f[f]?.[k];
    if (v === undefined) continue;
    ctx.fillStyle = col(s, f);
    ctx.beginPath();
    ctx.arc(X(best.t), Y(v), 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  return best;
}

function niceStep(max: number): number {
  const raw = max / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 5, 10]) if (raw <= m * p) return m * p;
  return 10 * p;
}
