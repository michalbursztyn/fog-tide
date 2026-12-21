// Ten sam świat co w nowej partii; wyłącznie lokalna nakładka narzędzi.
import { SITES } from '../content/sites';
import { SPECS } from '../content/specs';
import { createMatch, normalizeSetup, type MatchSetup } from './setup';
import type { GameState, ShowcaseItem } from './types';
import { buildingName, fdef, unitName } from './world';
import { workName, tierOf } from './works';

export function createShowcaseWorld(seed: number, setup?: MatchSetup): GameState {
  const options = normalizeSetup(setup), s = createMatch(seed, options);
  s.showcase = { variant: 'world', setup: options, mode: 'inspect', labels: true, items: [] };
  indexShowcaseWorld(s);
  return s;
}

/** Indeks żywego świata: obiekty nowo zbudowane i narodzone też można znaleźć. */
export function indexShowcaseWorld(s: GameState): void {
  if (s.showcase?.variant !== 'world') return;
  const items: ShowcaseItem[] = [], add = (item: ShowcaseItem) => items.push(item);
  const groups = [['settlements','Osady'],['buildings','Budowle'],['units','Oddziały i stworzenia'],['sites','Lokacje']] as const;
  for (const [id,name] of groups) add({id,name,category:'district',district:id,x:s.map.w/2,y:s.map.h/2,
    bounds:{x:0,y:0,w:s.map.w,h:s.map.h},description:'Obiekty faktycznie obecne na tej mapie. Katalog aktualizuje się podczas symulacji; brakujące typy dodasz w Edytorze.'});
  for (const st of s.settlements) add({id:`settlement.${st.id}`,name:`${st.name} · poziom ${st.level}${st.spec&&fdef(s,st.faction).development ? ' · '+SPECS[st.spec]?.name : ''}`,category:'settlement',district:'settlements',x:st.x,y:st.y,entityId:st.id,description:fdef(s,st.faction).name});
  for (const b of s.buildings) if (b.type !== 'hearth') add({id:`building.${b.id}`,name:workName(s,b),category:'building',district:'buildings',x:b.x,y:b.y,entityId:b.id,description:`${fdef(s,b.faction).name}. ${tierOf(s,b)?.desc ?? buildingName(s,b.faction,b.type)}`});
  for (const u of s.units) if (u.hp>0) add({id:`unit.${u.id}`,name:unitName(s,u.faction,u.type),category:'unit',district:'units',x:u.x,y:u.y,entityId:u.id,description:`${fdef(s,u.faction).name}${u.wild?' · '+u.wild.mode:''}`});
  for (const site of s.sites) add({id:`site.${site.id}`,name:SITES[site.type].name,category:'site',district:'sites',x:site.x,y:site.y,entityId:site.id,description:SITES[site.type].desc});
  s.showcase.items=items;
}
