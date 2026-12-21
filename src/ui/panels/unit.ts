// Panel jednostki, oddziału i obcej jednostki (stworzenia, transporty, wojska innych).
import { UNITS } from '../../content/units';
import { BIOMES } from '../../content/biomes';
import { T } from '../../content/terrain';
import { escortable } from '../../sim/creatures';
import { coreSiege } from '../../sim/supply-rules';
import { relation } from '../../sim/diplomacy';
import { attackMult, mistImmune, rank, RANK_DMG, RANK_GUARD, RANKS } from '../../sim/units';
import { unitVision } from '../../sim/vision';
import type { GameState, Unit } from '../../sim/types';
import { fdef, flooded, LEVELS, raceOf, unitName, unitRole } from '../../sim/world';
import { creatureHome, creatureInfo } from '../creature-info';
import { kindChip, tameNote } from '../wildlife-info';
import { cartPanel, corePanel } from '../supply';
import { animalCapture, drivePanel } from '../herds';
import type { UiCtx } from '../context';
import { button, chip, dec, esc, fold, hpMeter, ico, kv, num } from '../kit/html';
import { actions, head, stats, stateCard } from './common';
import { relationChip } from './relation';

const TAG_NAMES: Record<string, string> = { mounted: 'jeźdźcom', ranged: 'strzelcom', siege: 'machinom', civil: 'cywilom', beast: 'bestiom', light: 'lekkim', heavy: 'ciężkim', melee: 'piechocie' };

export function counters(d: (typeof UNITS)[string], siegeMult = 1): string {
  const strong = Object.entries(d.bonus ?? {}).filter(([, v]) => v > 1).map(([k]) => TAG_NAMES[k] ?? k);
  const weak = Object.entries(d.bonus ?? {}).filter(([, v]) => v < 1).map(([k]) => TAG_NAMES[k] ?? k);
  let out = '';
  if (strong.length) out += kv('Silny przeciw', `<span class="ok">${strong.join(', ')}</span>`);
  if (weak.length) out += kv('Słaby przeciw', `<span class="warn">${weak.join(', ')}</span>`);
  if (d.rangedArmor) out += kv('Pancerz', d.rangedArmor > 1 ? '<span class="warn">pociski ranią go mocniej</span>' : 'odporny na pociski');
  if ((d.siege ?? 1) >= 2) out += kv('Oblężenie', `×${String(+(d.siege! * siegeMult).toFixed(2)).replace('.', ',')} przeciw budowlom, mury kruszy w pełni`);
  if (d.structuresOnly) out += kv('Cel', 'tylko budowle i osady');
  // katapulta (sim/siege): kamień łukiem w miejsce celu, rani też wojsko w promieniu uderzenia
  if (d.lob) out += kv('Pocisk', `łukiem, lot ok. ${String((d.lob.flight + d.lob.perTile * d.range * 0.6).toFixed(1)).replace('.', ',')} s · uderzenie w promieniu ${String(d.lob.radius).replace('.', ',')} pola · wojsko w promieniu dostaje ${Math.round(d.lob.unitMult * 100)}% obrażeń`);
  if (d.minLevel) out += kv('Szkolenie', `od poziomu ${LEVELS[d.minLevel - 1].name}`);
  return out;
}

export function attackLine(d: (typeof UNITS)[string], mult: number): string {
  if (d.burst) return `wybuch: ${Math.round(d.burst.dmg * mult)} budowlom w promieniu ${dec(d.burst.radius)}, ${Math.round(d.burst.garrison * mult)} garnizonowi`;
  if (d.dazzle) return `brak · oślepia wieże w promieniu ${d.dazzle.radius}: zasięg −${dec(d.dazzle.range)}, ostrzał ×${dec(d.dazzle.cooldown)} wolniej`;
  if (d.dmg) return `${num((d.dmg * mult).toFixed(0))} co ${String(d.cooldown).replace('.', ',')} s · zasięg ${num(String(d.range).replace('.', ','))}`;
  return d.healer ? `leczy ${d.healer} pż/s` : 'brak';
}

/** co teren i klątwy robią z jednostką teraz */
function terrainNote(s: GameState, u: Unit): string[] {
  const d = UNITS[u.type];
  const tx = Math.floor(u.x), ty = Math.floor(u.y);
  const ter = s.map.terrain[ty * s.map.w + tx];
  const out: string[] = [];
  const biome = BIOMES[s.map.habitat?.[ty * s.map.w + tx] ?? -1];
  if (ter === T.FOREST && !u.autoTarget && u.order?.kind !== 'attack' && d.size < 2) out.push(biome ? `ukrycie: ${biome.forestName.toLocaleLowerCase('pl')}` : 'ukryty w borze');
  if (ter === T.HILLS && d.range > 1.5) out.push('+1 pole zasięgu ze wzgórza');
  if (s.factions[u.faction].defId === 'glass' && flooded(s, tx, ty) && !s.factions[u.faction].discoveries.includes('tidesong')) out.push('szkło mętnieje w mgle: −25% ataku do odkrycia Pieśni Przypływu');
  if ((s.factions[u.faction]?.flags.maskCurse ?? 0) > s.time) out.push('Klątwa Masek: słabszy atak');
  if (d.hero) out.push(`aura w promieniu ${d.hero.aura} pól`);
  return out;
}

function status(u: Unit): [string, string] {
  if (!u.order) return u.autoTarget ? ['walczy', 'bad'] : ['czeka', ''];
  const k = u.order.kind;
  return k === 'escort' ? ['eskortuje', 'mist'] : k === 'attack' ? ['atakuje', 'bad'] : k === 'visit' ? ['idzie zbadać miejsce', 'mist'] : k === 'found' ? ['idzie założyć osadę', 'lantern'] : k === 'amove' ? ['marsz z atakiem', 'warn'] : ['w drodze', ''];
}

function orders(units: Unit[]): string {
  const stance = units.every((u) => u.stance === 'defensive') ? 'defensive' : units.every((u) => u.stance === 'aggressive') ? 'aggressive' : '';
  const settlers = units.find((u) => UNITS[u.type].canFound);
  const civil = units.every((u) => UNITS[u.type].tags.includes('civil'));
  return actions(`${settlers ? button({ act: 'found', label: 'Załóż osadę', tone: 'primary', icon: 'house', data: { id: settlers.id }, tip: 'Załóż osadę\nWskaż miejsce na mapie. Osadnik zużywa się przy zakładaniu.' }) : ''}
    ${civil ? '' : `<div class="seg">${button({ act: 'stance', label: 'Agresywna', size: 's', on: stance === 'aggressive', data: { v: 'aggressive' }, tip: 'Postawa agresywna\nŚciga i atakuje wrogów w zasięgu wzroku.' })}${button({ act: 'stance', label: 'Obronna', size: 's', on: stance === 'defensive', data: { v: 'defensive' }, tip: 'Postawa obronna\nTrzyma pozycję, walczy tylko z bliska.' })}</div>
    ${button({ act: 'amove', label: 'Ruch z atakiem', size: 's', icon: 'swords', key: 'F', tip: 'Ruch z atakiem (F lub Ctrl + prawy klik)\nMarsz, w którym jednostki atakują napotkanych wrogów.' })}`}
    ${button({ act: 'stop', label: 'Stop', size: 's', key: 'X', tip: 'Stop (X)\nZaznaczone jednostki przerywają rozkaz.' })}`);
}

export function unitsPanel(ctx: UiCtx, s: GameState, units: Unit[]): string {
  if (units.length === 1) {
    const u = units[0];
    const d = UNITS[u.type];
    const r = rank(u);
    const [st, tone] = status(u);
    const race = raceOf(s, u.faction);
    const look = race?.units[u.type]?.look;
    const portrait = d.hero && race ? ctx.portraitKey(u.faction) : null;
    const role = unitRole(u.type);
    const vision = unitVision(s, u);
    const notes = terrainNote(s, u);
    const vet = r
      ? kv('Weteran', `<span class="ok">${'★'.repeat(r)} +${Math.round(RANK_DMG * r * 100)}% obrażeń, −${Math.round(RANK_GUARD * r * 100)}% otrzymanych</span>`, 'star')
      : d.tags.includes('civil') ? '' : kv('Doświadczenie', `${num(u.xp ?? 0)} / ${RANKS[0]} do rangi`, 'star');
    const extra = `${counters(d, coreSiege(u))}${mistImmune(s, u) ? kv('Mgła', '<span class="mistc">nie szkodzi</span>', 'mist') : ''}${notes.length ? kv('Teraz', esc(notes.join(' · '))) : ''}${tameNote(s, u)}`;
    return `${head({
      pic: ctx.sprite(ctx.unitKey(u.type, u.faction), 22),
      title: `${esc(unitName(s, u.faction, u.type))}${r ? ` <span class="stars">${'★'.repeat(r)}</span>` : ''}`,
      sub: esc(role || 'jednostka'),
      chips: chip(st, tone),
      side: portrait ? `<div class="sel-portrait">${ctx.sprite(portrait, 32)}</div>` : '',
    })}${orders(units)}
      ${stats(`${kv('Zdrowie', `${num(Math.ceil(u.hp))}<span class="muted"> / ${d.hp}</span>${hpMeter(u.hp / d.hp, true)}`, 'heart')}
        ${kv('Atak', attackLine(d, attackMult(s, u)), d.range > 1.5 ? 'bow' : 'sword')}
        ${kv('Wzrok', `${num(vision)} pól${vision > d.vision ? ' · punkt obserwacyjny' : ''}`, 'eye')}${vet}`)}
      ${corePanel(s, u)}${cartPanel(s, u)}${drivePanel(s, u)}
      ${fold('unit.details', 'Opis i siły', `<p class="desc">${esc(d.desc)}</p>${look ? `<p class="hint">${esc(look)}</p>` : ''}<dl class="kv">${extra}</dl>`)}
      <p class="hint">Prawy klik: ruch, atak, zbadanie miejsca, eskorta łagodnych stworzeń.</p>`;
  }
  const counts = new Map<string, Unit[]>();
  for (const u of units) counts.set(u.type, [...(counts.get(u.type) ?? []), u]);
  const hp = units.reduce((a, u) => a + u.hp, 0) / units.reduce((a, u) => a + UNITS[u.type].hp, 0);
  const comp = [...counts].sort((a, b) => b[1].length - a[1].length).map(([t, us]) => {
    const h = us.reduce((a, u) => a + u.hp, 0) / (us.length * UNITS[t].hp);
    return `<div class="comp-cell" data-tip="${esc(`${unitName(s, us[0].faction, t)} ×${us.length}\nZdrowie ${Math.round(h * 100)}%`)}">${ctx.sprite(ctx.unitKey(t, us[0].faction), 16)}<span class="num">×${us.length}</span>${hpMeter(h, true)}</div>`;
  }).join('');
  return `${head({ pic: `<span class="ico ico-xl ico-army"></span>`, title: 'Oddział', sub: `${units.length} jednostek · ${counts.size} ${counts.size === 1 ? 'rodzaj' : counts.size < 5 ? 'rodzaje' : 'rodzajów'}`, chips: `${chip(`zdrowie ${Math.round(hp * 100)}%`, hp < 0.34 ? 'bad' : hp < 0.67 ? 'warn' : 'good')}` })}
    ${orders(units)}<div class="comp">${comp}</div>
    <p class="hint">Prawy klik: ruch, atak, zbadanie, eskorta. Shift + 4…9 zapisuje grupę.</p>`;
}

export function foreignUnitPanel(ctx: UiCtx, s: GameState, u: Unit, group: Unit[]): string {
  const d = UNITS[u.type];
  const fac = fdef(s, u.faction);
  const info = creatureInfo(s, u);
  const home = creatureHome(s, u);
  const mayAttack = relation(s, 0, u.faction) === 'war';
  const kind = info?.kind ?? (s.factions[u.faction]?.ai ? 'community' : undefined);
  const sub = info ? esc(info.role) : `${esc(fac.name)}${unitRole(u.type) ? ` · ${esc(unitRole(u.type))}` : ''}`;
  let act = '';
  if (info) {
    act = group.length
      ? `${escortable(u) ? button({ act: 'creature-escort', label: `${esc(info.action)} (${group.length})`, tone: 'primary', icon: 'shield', data: { id: u.id } }) : ''}${mayAttack ? button({ act: 'creature-attack', label: `${u.type === 'palehorn' ? 'Poluj · zabij zwierzę' : escortable(u) ? 'Napadnij' : 'Zaatakuj'} (${group.length})`, tone: 'danger', icon: 'swords', data: { id: u.id } }) : ''}`
      : button({ act: 'creature-select', label: 'Wybierz najbliższe wojsko', icon: 'army', data: { id: u.id } });
  }
  if (home) act = `${button({ act: 'site-select', label: home.label, tone: 'primary', data: { id: home.id } })}${act}`;
  const card = info
    ? stateCard(info.tone, esc(info.state), `<p>${esc(info.instruction)}</p>${info.detail ? `<p class="hint">${esc(info.detail)}</p>` : ''}${info.warning ? `<p class="risk">${ico('warn')}${esc(info.warning)}</p>` : ''}`)
    : '';
  return `${head({ pic: ctx.sprite(ctx.unitKey(u.type, u.faction), 22), title: esc(unitName(s, u.faction, u.type)), color: fac.css, sub, chips: `${kindChip(kind)}${u.faction !== 3 ? relationChip(s, u.faction) : ''}` })}
    ${animalCapture(s, u)}${actions(act)}${info ? `<p class="hint">${group.length ? `Atak i eskorta dotyczą ostatnio wybranego oddziału (${group.length}).` : 'Do ataku lub eskorty najpierw wybierz wojsko.'}</p>` : ''}${card}
    ${stats(`${kv('Zdrowie', `${num(Math.ceil(u.hp))}<span class="muted"> / ${d.hp}</span>${hpMeter(u.hp / d.hp, true)}`, 'heart')}${kv('Atak', attackLine(d, 1), d.range > 1.5 ? 'bow' : 'sword')}${counters(d, coreSiege(u))}`)}
    ${info ? fold('creature.lore', u.type === 'dwarf_caravan' ? 'O transporcie' : 'O stworzeniu', `<p class="desc">${esc(d.desc)}</p>`) : `<p class="desc">${esc(d.desc)}</p>`}`;
}
