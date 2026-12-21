// Dowództwo · Wojska: oddziały według miejsca, rodzaje jednostek, ranni w mgle i bezczynni cywile.
// Kliknięcie wiersza zaznacza; oddział, mgła i cywile od razu pokazują miejsce (drugie kliknięcie typu też).
import { UNITS } from '../../content/units';
import { plural } from '../../sim/summary';
import type { GameState, Unit } from '../../sim/types';
import { mistImmune, rank } from '../../sim/units';
import { dist, flooded, unitName } from '../../sim/world';
import { isSoldier } from '../hotkeys';
import type { UiCtx } from '../context';
import { esc, hpMeter, kbd, num } from '../kit/html';

const LINK = 4.5;

interface Squad { units: Unit[]; x: number; y: number }

/** oddziały: jednostki połączone łańcuchem odległości do LINK pól */
export function squads(units: Unit[]): Squad[] {
  const left = new Set(units);
  const out: Squad[] = [];
  for (const seed of units) {
    if (!left.has(seed)) continue;
    left.delete(seed);
    const group = [seed];
    for (let i = 0; i < group.length; i++) {
      const a = group[i];
      for (const b of left) if (dist(a.x, a.y, b.x, b.y) <= LINK) (left.delete(b), group.push(b));
    }
    let x = 0;
    let y = 0;
    for (const u of group) (x += u.x), (y += u.y);
    out.push({ units: group, x: x / group.length, y: y / group.length });
  }
  return out.sort((a, b) => b.units.length - a.units.length);
}

/** opis miejsca: przy własnej osadzie, pod obcą albo w polu */
function place(s: GameState, x: number, y: number): string {
  let best: (typeof s.settlements)[number] | null = null;
  let bd = 9;
  for (const st of s.settlements) {
    const d = dist(st.x + 0.5, st.y + 0.5, x, y);
    if (d < bd && (st.faction === 0 || s.map.explored[st.y * s.map.w + st.x])) (bd = d), (best = st);
  }
  if (!best) return 'w polu';
  return best.faction === 0 ? `przy osadzie ${best.name}` : `pod osadą ${best.name} (${s.factions[best.faction]?.name ?? '?'})`;
}

const hpOf = (us: Unit[]) => us.reduce((a, u) => a + u.hp, 0) / Math.max(1, us.reduce((a, u) => a + UNITS[u.type].hp, 0));

/** zawartość zakładki; `rows` dostaje identyfikatory jednostek wierszy (do obsługi kliknięć) */
export function forcesHtml(ctx: UiCtx, s: GameState, rows: Map<string, number[]>): string {
  rows.clear();
  const mine = s.units.filter((u) => u.faction === 0 && u.hp > 0);
  const soldiers = mine.filter(isSoldier);
  const civil = mine.filter((u) => !isSoldier(u));
  const pic = (t: string) => ctx.sprite(ctx.unitKey(t), 12);

  const sq = squads(soldiers).slice(0, 8);
  const squadRows = sq.map((g, i) => {
    const key = `sq${i}`;
    rows.set(key, g.units.map((u) => u.id));
    const types = new Map<string, number>();
    for (const u of g.units) types.set(u.type, (types.get(u.type) ?? 0) + 1);
    const fighting = g.units.some((u) => u.autoTarget !== null || u.order?.kind === 'attack');
    const moving = g.units.some((u) => u.order && u.order.kind !== 'attack');
    const escorting = g.units.some((u) => u.order?.kind === 'escort');
    const st = fighting ? ['walczy', 'bad'] : escorting ? ['eskortuje', 'mist'] : moving ? ['w marszu', 'lantern'] : ['czeka', ''];
    const comp = [...types].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t, n]) => `<span class="cu">${pic(t)}<span class="num">${n}</span></span>`).join('');
    return `<div class="arow rowi act" data-army="${key}" data-tip="${esc(`${place(s, g.x, g.y)}\nKliknij, aby zaznaczyć i pokazać. Shift dodaje do zaznaczenia.`)}"><span class="comp">${comp}</span><span class="where"><b>${esc(place(s, g.x, g.y))}</b><small class="st ${st[1]}">${st[0]} · ${g.units.length}</small></span>${hpMeter(hpOf(g.units), true)}</div>`;
  }).join('');

  const byType = new Map<string, Unit[]>();
  for (const u of soldiers) byType.set(u.type, [...(byType.get(u.type) ?? []), u]);
  const typeRows = [...byType].sort((a, b) => b[1].length - a[1].length).map(([t, us]) => {
    const key = `t:${t}`;
    rows.set(key, us.map((u) => u.id));
    const vets = us.filter((u) => rank(u) > 0).length;
    const name = unitName(s, 0, t);
    return `<div class="arow rowi act" data-army="${key}" data-tip="${esc(`${name}\nKliknij: zaznacz wszystkie. Dwa razy: pokaż pierwszą.`)}"><span class="comp">${pic(t)}</span><span class="where"><b>${esc(name)} <span class="num">×${us.length}</span></b>${vets ? `<small class="ok">★ weteranów: ${vets}</small>` : ''}</span>${hpMeter(hpOf(us), true)}</div>`;
  }).join('');

  const inMist = mine.filter((u) => flooded(s, Math.floor(u.x), Math.floor(u.y)) && !UNITS[u.type].mistHeal && !mistImmune(s, u));
  if (inMist.length) rows.set('mist', inMist.map((u) => u.id));
  const idle = civil.filter((u) => !u.order);
  if (idle.length) rows.set('idle', idle.map((u) => u.id));

  return `${inMist.length ? `<div class="arow rowi act alert-row mist" data-army="mist" data-tip="${esc('W mgle\nZalane pola ranią jednostki, które nie są na nią odporne. Kliknij, aby je zaznaczyć i wyprowadzić wyżej.')}"><span class="ico ico-mist"></span><span class="where"><b>Mgła rani ${inMist.length} ${plural(inMist.length, 'jednostkę', 'jednostki', 'jednostek')}</b><small>wyprowadź je na wyższy teren</small></span></div>` : ''}
    ${idle.length ? `<div class="arow rowi act" data-army="idle" data-tip="${esc('Bezczynni cywile\nOsadnicy, zielarki i inni bez rozkazu. C wybiera kolejnego.')}"><span class="comp">${[...new Set(idle.map((u) => u.type))].slice(0, 3).map(pic).join('')}</span><span class="where"><b>Bezczynni cywile: ${num(idle.length)}</b><small>${kbd('C')} kolejny</small></span></div>` : ''}
    <div class="sec">Oddziały<span class="v">${sq.length}</span></div>${squadRows || '<p class="hint">Brak wojska w polu. Szkolenie w osadach z Koszarami albo plan w zakładce Pobór.</p>'}
    ${typeRows ? `<div class="sec">Rodzaje<span class="v">${byType.size}</span></div>${typeRows}` : ''}
    <p class="keys">${kbd('Q')} cała armia ${kbd('E')} armia na ekranie ${kbd('Z')} alarm ${kbd('Shift')}+${kbd('4…9')} zapisz grupę</p>`;
}
