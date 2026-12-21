import test from 'node:test';
import assert from 'node:assert/strict';
import { B, BIOMES } from '../src/content/biomes';
import { T } from '../src/content/terrain';
import { createWorld } from '../src/sim/mapgen';
import { createShowcase } from '../src/sim/showcase';
import { editShowcase, undoShowcase } from '../src/sim/showcase-edit';
import { migrate } from '../src/sim/save';
import { prime } from '../src/sim/sim';
import { newKnowledge, project, delta } from '../server/view';
import { derived } from '../src/sim/world';
import { townSignature } from '../src/render/townArt';
import { contactsTick, contactError } from '../src/sim/factions/contacts';
import { placeHomelandGrove } from '../src/sim/factions/homelands';

test('nowe światy SP i MP: trzy trwałe biomy, grzybowy gąszcz i ochrona ludzkich startów',()=>{
  for(const seed of [4,123,777,4242])for(const names of [undefined,['A','B','C','D']]) {
    const s=createWorld(seed,.85,names?{names,aiCount:4}:undefined);
    for(const [defId,id] of [['orcs',B.ASHLAND],['dwarves',B.HIGHLANDS],['spore',B.MYCELIUM]] as const) {
      const f=s.factions.find(f=>f.defId===defId)!;assert.ok(f);
      const home=s.settlements.find(st=>st.faction===f.id)!;
      assert.equal(s.map.habitat![home.y*s.map.w+home.x],id);
      assert.ok(s.map.habitat!.filter(b=>b===id).length>60);
    }
    assert.ok(s.map.terrain.some((t,i)=>t===T.FOREST&&s.map.habitat![i]===B.MYCELIUM));
    const grove=s.sites.find(site=>site.type==='grove');
    if(grove){
      assert.equal(s.map.habitat![grove.y*s.map.w+grove.x],B.MYCELIUM);
      assert.equal(s.map.terrain[grove.y*s.map.w+grove.x],T.MEADOW);
    }
    for(const home of s.settlements.filter(st=>!s.factions[st.faction].ai)) {
      for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++)assert.equal(s.map.habitat![(home.y+dy)*s.map.w+home.x+dx],-1);
    }
    const before=[...s.map.habitat!];s.map.owner.fill(0);assert.deepEqual(s.map.habitat,before);
  }
});

test('opcjonalny Szepczący Krąg nadal dostaje grzybową polanę, gdy istnieje',()=>{
  const s=createWorld(777,.85);
  s.sites=s.sites.filter(site=>site.type!=='grove');
  const grove={id:s.nextId++,type:'grove',x:4,y:4,visited:false,data:{},hp:0};s.sites.push(grove);
  placeHomelandGrove(s);
  assert.equal(s.map.habitat![grove.y*s.map.w+grove.x],B.MYCELIUM);
  assert.equal(s.map.terrain[grove.y*s.map.w+grove.x],T.MEADOW);
});

test('pracownia: wszystkie biomy w katalogu; pędzel zachowuje podłoże i wysokość, działa kreską i daje się cofnąć',()=>{
  const s=createShowcase();prime(s);
  for(const b of Object.values(BIOMES)){assert.ok(s.map.habitat!.includes(b.id));assert.ok(s.showcase!.items.some(i=>i.name===b.name));}
  const x=150,y=220,i=y*s.map.w+x,t=s.map.terrain[i],e=s.map.elev[i];
  const townBefore=townSignature(s);
  assert.equal(editShowcase(s,{kind:'biome',biome:B.MYCELIUM,radius:1},x,y,{x:x+4,y}),null);
  assert.equal(s.map.habitat![i],B.MYCELIUM);assert.equal(s.map.terrain[i],t);assert.equal(s.map.elev[i],e);
  assert.equal(s.map.habitat![i+4],B.MYCELIUM);
  assert.notEqual(townSignature(s),townBefore,'Polany pod budowlami muszą dostać nowy kolor');
  assert.equal(undoShowcase(s),true);assert.equal(s.map.habitat![i],-1);
  assert.equal(undoShowcase(s,true),true);
  // Ponowne wybranie tego samego podłoża również usuwa biom.
  assert.equal(editShowcase(s,{kind:'terrain',terrain:t,radius:0},x,y),null);assert.equal(s.map.habitat![i],-1);
  assert.equal(editShowcase(s,{kind:'biome',biome:99,radius:1},x,y),'Nieznany biom.');
  s.showcase!.mode='simulate';assert.ok(editShowcase(s,{kind:'biome',biome:B.ASHLAND,radius:1},x,y));
});

test('stare zapisy zachowują teren; krajobrazy nie są dodawane podczas wczytywania',()=>{
  const s=createWorld(777);s.version=6;delete s.map.habitat;delete s.flags.worldFactions;
  const terrain=[...s.map.terrain],rng=s.rng;migrate(s);
  assert.equal(s.map.habitat,undefined);assert.deepEqual(s.map.terrain,terrain);assert.equal(s.rng,rng);
});

test('własny biom nie nadaje Grzybni kupieckich umów ani powiadomień Krasnoludów',()=>{
  const s=createWorld(777);s.map.explored.fill(1);prime(s);
  contactsTick(s);
  const spore=s.factions.find(f=>f.defId==='spore')!;
  assert.equal(s.factions[0].flags[`contact.${spore.id}`],1);
  assert.ok(s.log.some(l=>l.text.includes('Ognisk Zarodni')));
  assert.ok(!s.log.some(l=>l.text.includes('Grzybnia')&&l.text.includes('kupieckie')));
  assert.equal(contactError(s,spore.id,'charter'),'Ta frakcja nie oferuje takich umów.');
  for(const f of s.factions.filter(f=>f.defId==='orcs'||f.defId==='dwarves'))assert.equal(s.factions[0].flags[`contact.${f.id}`],1);
});

test('serwer: biom grzybowy jest ukryty i ujawniany przyrostowo wyłącznie po odkryciu',()=>{
  const s=createWorld(777,.85,{names:['A','B'],aiCount:4});prime(s);
  const i=0,k=newKnowledge(s),ctx={offers:[],nextOffer:1};
  s.map.habitat![i]=B.MYCELIUM;s.multiplayer!.players[0].explored[i]=0;derived(s).visions[0][i]=0;
  const a=project(s,0,k,ctx);assert.equal(a.map.habitat![i],-1);
  s.multiplayer!.players[0].explored[i]=1;derived(s).visions[0][i]=1;
  const b=project(s,0,k,ctx);assert.equal(b.map.habitat![i],B.MYCELIUM);
  const patch=delta(a,b);assert.ok((patch.tiles as number[][]).some(t=>t[0]===i&&t[10]===B.MYCELIUM));
});
