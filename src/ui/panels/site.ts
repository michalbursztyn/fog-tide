// Panel lokacji: tajemnicze miejsca, miejsca mocy, legowiska, źródła i Strażnice.
// Co to jest, kto je trzyma, co daje i jak się do niego zabrać; tajemnice zostają tajemnicami.
import { SITES } from '../../content/sites';
import { T } from '../../content/terrain';
import { legionGuarded } from '../../sim/creatures';
import { siteResonance } from '../../sim/resonance';
import { garrisonOf, isStronghold, WATCHTOWER_ATTACK, WATCHTOWER_CLAIM, WATCHTOWER_HP } from '../../sim/strongholds';
import { supplyOn } from '../../sim/supply-rules';
import { isLair } from '../../sim/wildlife/state';
import type { GameState, Site } from '../../sim/types';
import { fdef } from '../../sim/world';
import { amberSourcePanel } from '../supply';
import { pastureCapture } from '../herds';
import { kindChip, lairView } from '../wildlife-info';
import type { UiCtx } from '../context';
import { chip, esc, fold, hpMeter, kv, num } from '../kit/html';
import { head, stateCard, stats } from './common';

/** miejsce mocy: co daje, kto je trzyma i jak je przejąć */
export function holdStatus(s: GameState, site: Site): string {
  const r = siteResonance(s, site.type, 0)!;
  const h = site.hold;
  const holder = h?.held ? h.f : -1;
  const pct = h ? Math.round(h.p * 100) : 0;
  const name = (f: number) => esc(s.factions[f]?.name ?? 'obcy');
  let state: string;
  if (legionGuarded(s, site)) state = 'Strzegą go stwory mgły. Pokonaj je, a miejsce da się przejąć.';
  else if (site.type === 'beacon' && site.data.dark) state = 'Bez soczewki latarnia już nie zapłonie.';
  else if (holder === 0)
    state = h!.quiet
      ? `Przy miejscu stoi obce wojsko: rezonans milczy, a twój wpływ słabnie (${pct}%). Przegoń je.`
      : `Twoje. Działa dla ciebie, widzisz jego okolicę, a twoje wojsko leczy się przy nim.${h!.p < 1 ? ` Wpływ ${pct}%.` : ''}`;
  else if (holder > 0) state = `Trzymają je: ${name(holder)}.${h!.by === 0 ? ` Zbijasz ich wpływ: ${pct}%.` : ' Postaw przy nim wojsko, aby zbić ich wpływ i je przejąć.'}`;
  else if (h && h.f === 0 && h.p > 0) state = `Przejmujesz: ${pct}%.`;
  else if (h && h.f > 0 && h.p > 0) state = `${name(h.f)} przejmują to miejsce (${pct}%).`;
  else if (h?.by === -2) state = 'Wrogie oddziały stoją przy nim naraz: nikt nie zyskuje wpływu.';
  else state = 'Nikt go nie trzyma. Postaw przy nim wojsko albo obejmij je granicą osady.';
  if (h?.by === -2 && holder >= 0) state += ' Wrogie oddziały stoją przy nim naraz: nikt nie zyskuje wpływu.';
  return `Rezonans — ${supplyOn(s) && site.type === 'amber_nest' ? 'źródło bursztynu do wydobycia i fizycznej dostawy' : r.label}. ${state}`;
}

export function sitePanel(ctx: UiCtx, s: GameState, site: Site): string {
  const d = SITES[site.type];
  const holder = isStronghold(site) ? garrisonOf(site) : -1;
  const pic = ctx.sprite(isStronghold(site) ? ctx.strongholdKey(holder >= 0 ? fdef(s, holder).css : undefined) : d.icon, 26);
  if (isStronghold(site)) return strongholdPanel(ctx, s, site, pic);
  if (isLair(site)) {
    if (supplyOn(s) && site.type === 'amber_nest') return `${head({ pic, title: esc(d.name), sub: 'Strategiczne źródło · bursztyn', chips: chip('źródło', 'lantern') })}<p class="desc">${esc(holdStatus(s, site))}</p>${amberSourcePanel(s, site)}`;
    const v = lairView(s, site, d.resonance ? holdStatus(s, site) : '');
    return `${head({ pic, title: esc(d.name), sub: esc(v.sub), chips: kindChip(v.kind) })}${stateCard(v.tone, esc(v.now))}${pastureCapture(s, site)}${v.body}${fold('site.about', 'Opis miejsca', `<p class="desc">${esc(d.desc)}</p>`)}`;
  }
  let status = '';
  let tone = '';
  if (d.hostileHp) { status = `Wrogie miejsce. Prawy klik jednostkami, aby zaatakować.`; tone = 'danger'; }
  else if (d.resonance) status = holdStatus(s, site);
  else if (site.visited) status = 'Zbadane. Pozostaje punktem orientacyjnym na mapie.';
  const unexplored = d.event && !site.visited;
  const kind = d.resonance ? 'Miejsce mocy' : 'Tajemnicze miejsce';
  return `${head({ pic, title: esc(d.name), sub: kind, chips: `${unexplored ? chip('niezbadane', 'ess') : site.visited ? chip('zbadane') : ''}${d.resonance ? chip('rezonans', 'mist') : ''}` })}
    <p class="desc">${esc(d.desc)}</p>
    ${unexplored ? stateCard('calm', 'Niezbadane', '<p>Zaznacz jednostkę i kliknij to miejsce prawym przyciskiem. Wynik decyzji poznasz na miejscu; część skutków ujawnia się po czasie.</p>') : ''}
    ${d.hostileHp ? stats(kv('Wytrzymałość', `${num(Math.ceil(site.hp))}<span class="muted"> / ${d.hostileHp}</span>${hpMeter(site.hp / d.hostileHp, true)}`, 'heart')) : ''}
    ${status ? stateCard(tone || 'calm', '', `<p>${status}</p>`) : ''}`;
}

/** Strażnica: kto ją obsadza, ile wytrzyma, co daje i jak ją zdobyć albo odbić */
function strongholdPanel(ctx: UiCtx, s: GameState, site: Site, pic: string): string {
  const d = SITES[site.type];
  const h = site.hold;
  const holder = garrisonOf(site);
  const name = (f: number) => esc(s.factions[f]?.name ?? 'obcy');
  const pct = h ? Math.round(h.p * 100) : 0;
  const range = WATCHTOWER_ATTACK.range + (s.map.terrain[site.y * s.map.w + site.x] === T.HILLS ? 1 : 0);
  let sub: string, state: string, tone = 'calm';
  if (holder === 0) {
    sub = 'Twoja Strażnica';
    tone = 'good';
    state = h?.by === -2 ? 'Przy wieży stoi wróg. Dopóki wieża stoi, nie odbierze jej samym staniem: musi ją skruszyć.' : 'Bez wroga w pobliżu załoga łata mury za materiały. Wokół wieży możesz stawiać mury, bramy i wieże.';
  } else if (holder > 0) {
    sub = `Strażnica: ${name(holder)}`;
    tone = 'danger';
    state = 'Najpierw skrusz wieżę: zwykła broń zadaje jej 30% obrażeń, tarany i machiny oblężnicze pełne. Załoga ostrzeliwuje oblegających. Skruszona wieża wraca do ruiny i można ją obsadzić.';
  } else {
    sub = 'Strażnica w ruinie';
    if (h && h.f === 0 && h.p > 0) state = `Obsadzasz: ${pct}%. Nie odchodź od wieży.`;
    else if (h && h.f > 0 && h.p > 0) state = `${name(h.f)} obsadzają ruinę (${pct}%). Postaw przy niej wojsko, aby im przeszkodzić.`;
    else if (h?.by === -2) state = 'Wrogie oddziały stoją przy wieży naraz: nikt jej nie obsadza.';
    else state = 'Postaw przy wieży wojowników (prawy klik oddziałem): jeden obsadza ją w ok. 50 s, czterech i więcej w 20 s. Machiny i cywile jej nie obsadzą. Ruinę na twoich ziemiach granica obejmie sama, wolniej.';
  }
  const hp = holder >= 0 ? kv('Wytrzymałość', `${num(Math.ceil(site.hp))}<span class="muted"> / ${WATCHTOWER_HP}</span>${hpMeter(site.hp / WATCHTOWER_HP, true)}`, 'heart') : '';
  return `${head({ pic, title: esc(d.name), sub, chips: chip(holder < 0 ? 'ruina' : holder === 0 ? 'obsadzona' : 'wroga', holder < 0 ? '' : holder === 0 ? 'good' : 'bad') })}
    ${stateCard(tone, '', `<p>${state}</p>`)}
    ${stats(`${hp}${kv('Daje', `+1 władzy (kolejna osada), ziemie w promieniu ${WATCHTOWER_CLAIM}, widok na 8 pól`, 'realm')}${kv('Załoga', `${WATCHTOWER_ATTACK.dmg} obrażeń co ${String(WATCHTOWER_ATTACK.cooldown).replace('.', ',')} s, zasięg ${range}${range > WATCHTOWER_ATTACK.range ? ' (wzgórze)' : ''}`, 'bow')}`)}
    ${fold('site.about', 'Opis miejsca', `<p class="desc">${esc(d.desc)}</p>`)}`;
}
