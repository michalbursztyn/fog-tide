import { AMBER } from '../content/supply';
import { BUILDINGS } from '../content/buildings';
import { SITES } from '../content/sites';
import { SPECS } from '../content/specs';
import { TERRAIN } from '../content/terrain';
import { BIOMES } from '../content/biomes';
import { TIDE_FLAVORS } from '../content/tides';
import { UNITS } from '../content/units';
import { game } from '../game';
import { ico } from './kit/html';
import { ensureBuildingTexture, ensureHearthTexture, ensureWorkTexture, ensureStableTexture } from '../render/settlementArt';
import { ensureUnitTexture } from '../render/textures';
import { paintTerrain } from '../render/terrainArt';
import type { WorldScene } from '../render/WorldScene';
import { spawnUnit } from '../sim/build';
import { showcaseHistory, undoShowcase, type ShowcaseBrush } from '../sim/showcase-edit';
import { HISTORICAL_UNITS } from '../sim/showcase';
import { createShowcaseWorld, indexShowcaseWorld } from '../sim/showcase-world';
import { setupSummary } from '../sim/setup';
import { resetShowcase } from '../sim/showcase-session';
import { tiersOf } from '../sim/works';
import { copyShowcaseBrush, showcaseVariants } from '../sim/showcase-variants';
import type { GameState, ShowcaseItem } from '../sim/types';
import { buildingAt, buildingName, derived, fdef, passable, unitName } from '../sim/world';
import type { Minimap } from './minimap';

const esc=(v:string)=>v.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]!);
const CATEGORY={district:'Obszar',settlement:'Osada',building:'Budowla',unit:'Jednostka',site:'Lokacja',terrain:'Krajobraz',appearance:'Dawna oprawa'};
const searchable=(v:string)=>v.toLocaleLowerCase('pl').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/ł/g,'l');
type Tab='browse'|'editor'|'inspector';

/** Dokowana pracownia: narzędzia, minimapa i panel obiektu nie przykrywają sceny. */
export class ShowcasePanel {
  private root:HTMLDivElement;
  private district='growth';
  private tier=1;
  private variant='default';
  private copied:ShowcaseBrush|null=null;
  private lastIndexed=-1;
  private catalogKey='';
  private historical=false;
  private query='';
  private selected='';
  private collapsed=false;
  private tab:Tab='browse';
  private state:GameState|null=null;
  private kind:ShowcaseBrush['kind']='building';
  private type='wall';
  private owner=0;
  private progress=1;
  private radius=0;
  private spec:string|null=null;
  private filter='';
  private images=new Map<string,string>();

  constructor(private parent:HTMLElement,private selection:HTMLElement,private minimap:Minimap,private scene:WorldScene){
    this.root=document.createElement('div');this.root.className='showcase-panel f-panel p';this.root.hidden=true;parent.append(this.root);
    this.root.innerHTML=`<header><div><small>PRACOWNIA ŚWIATA</small><h2>Przegląd świata</h2></div><button class="btn btn-icon" data-showcase="collapse" title="Zwiń / rozwiń pracownię" aria-label="Zwiń lub rozwiń panel">${ico('menu')}</button></header>
      <div class="showcase-body"><div class="showcase-status" data-showcase-status></div>
      <div class="row showcase-controls"><button class="btn" data-showcase="inspect">Oglądanie</button><button class="btn" data-showcase="simulate">Test działania</button><button class="btn" data-showcase="labels">Podpisy</button></div>
      <nav class="showcase-tabs" aria-label="Narzędzia pracowni"><button data-showcase="tab" data-tab="browse">Katalog</button><button data-showcase="tab" data-tab="editor">Edytor</button><button data-showcase="tab" data-tab="inspector">Obiekt</button></nav>
      <div class="showcase-scroll"><div data-showcase-world></div><section data-showcase-browse></section><section data-showcase-editor hidden></section>
      <section data-showcase-inspector hidden><p class="hint">Kliknij obiekt na mapie lub wybierz go w katalogu. Tu pojawią się jego informacje i zwykłe akcje gry.</p><div class="row"><button class="btn" data-showcase="copy">Postaw kopię</button></div><div data-showcase-selection></div></section>
      <details class="showcase-weather"><summary>Mgła i widoczność</summary><label>Poziom mgły <b data-showcase-water></b><input data-showcase-tide type="range" min=".28" max=".56" step=".01" aria-label="Poziom mgły"></label><select data-showcase-flavor aria-label="Rodzaj mgły">${Object.values(TIDE_FLAVORS).map(f=>`<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select><p class="hint">Podgląd podczas oglądania. W teście działa zwykły cykl przypływu.</p></details>
      <details class="showcase-minimap"><summary>Minimapa</summary><div data-showcase-map></div></details>
      <p class="hint">WSAD / strzałki: kamera · kółko: przybliżenie<br>LPM: wybór lub stawianie · PPM / Esc: koniec narzędzia<br>Ctrl+Z: cofnij · Ctrl+Y: ponów</p></div>
      <footer><div class="row"><button class="btn" data-showcase="undo">Cofnij</button><button class="btn" data-showcase="redo">Ponów</button><button class="btn" data-showcase="troops">Oddział do prób</button><button class="btn" data-showcase="supplies">Zapasy</button></div>
      <div class="row"><button class="btn" data-showcase="reset">Od nowa</button><button class="btn" data-showcase="contacts">Kontakty</button><button class="btn" data-showcase="exit">Menu główne</button></div></footer></div>`;
    this.root.addEventListener('click',e=>this.action((e.target as HTMLElement).closest<HTMLElement>('[data-showcase]')));
    this.root.addEventListener('input',e=>{
      const el=e.target as HTMLInputElement;
      if(el.matches('[data-showcase-search]')){this.query=el.value;this.renderList();}
      if(el.matches('[data-showcase-filter]')){this.filter=el.value;this.renderPalette();}
      if(el.matches('[data-showcase-tide]')&&game.state?.showcase?.mode==='inspect')game.state.tide.level=Number(el.value);
    });
    this.root.addEventListener('change',e=>this.change(e.target as HTMLSelectElement));
    game.on('state',()=>this.refresh());
    game.on('selection',()=>{
      if(!game.state?.showcase||this.tab==='editor'&&game.mode.kind==='showcase')return;
      const sel=game.selection;
      if(sel.units.length||sel.settlement!==null||sel.building!==null||sel.site!==null||sel.foreignUnit!==null)this.setTab('inspector');
    });
    game.on('showcase-edited',()=>{this.renderList();this.refresh();});
    window.addEventListener('resize',()=>requestAnimationFrame(()=>this.layout()));
  }

  private get items():ShowcaseItem[]{return game.state?.showcase?.items??[];}
  private node<T extends HTMLElement=HTMLElement>(selector:string):T{return this.root.querySelector(selector)!;}
  private layout():void{const width=game.state?.showcase?this.root.getBoundingClientRect().width:0;this.parent.style.setProperty('--showcase-width',`${width}px`);game.emit('showcase-layout',width);}

  refresh():void{
    const s=game.state;this.root.hidden=!s?.showcase;
    if(!s?.showcase){if(this.state){this.parent.append(this.selection);this.minimap.mount(this.parent);this.state=null;this.layout();}return;}
    if(this.state!==s){
      this.state=s;this.selected='';this.tab='browse';this.query='';this.copied=null;this.owner=0;this.lastIndexed=-1;
      this.district=s.showcase.variant==='world'?'settlements':'growth';
      this.node('[data-showcase-world]').innerHTML=s.showcase.variant==='world'?`<div class="showcase-detail"><b>Zwykły świat · ziarno ${s.seed}</b><p>${esc(setupSummary(s.showcase.setup!))}</p><div class="row"><button class="btn" data-showcase="seed-copy">Kopiuj ziarno</button><button class="btn" data-showcase="random-world">Losuj nowy świat</button></div></div>`:`<p class="hint">Wystawa aktualnej gry${s.showcase.archive?' · z archiwum':''}</p>`;
      this.node('[data-showcase-selection]').append(this.selection);this.minimap.mount(this.node('[data-showcase-map]'));
      this.renderBrowse();this.renderEditor();this.node('.showcase-scroll').scrollTop=0;for(const details of this.root.querySelectorAll<HTMLDetailsElement>('.showcase-weather,.showcase-minimap'))details.open=false;this.setTab('browse');this.layout();this.focus(this.items.find(i=>i.id===this.district)!);
    }
    if(s.showcase.variant==='world'){const key=`${Math.floor(s.time)}.${s.units.length}.${s.buildings.length}.${s.sites.length}.${s.settlements.map(st=>st.id+':'+st.level+':'+st.spec).join(',')}.${s.buildings.map(b=>b.tier??1).join(',')}`;if(this.lastIndexed!==Math.floor(s.time)||this.catalogKey!==key){this.lastIndexed=Math.floor(s.time);this.catalogKey=key;indexShowcaseWorld(s);this.renderList();}}
    this.node('[data-showcase-status]').textContent=s.showcase.mode==='inspect'?'Oglądanie · czas zatrzymany':game.speed===0?'Test działania · pauza':'Test działania · świat działa';
    for(const [action,on] of [['inspect',s.showcase.mode==='inspect'],['simulate',s.showcase.mode==='simulate'],['labels',s.showcase.labels]] as const)this.node(`[data-showcase="${action}"]`).classList.toggle('on',on);
    for(const el of this.root.querySelectorAll<HTMLInputElement|HTMLSelectElement>('[data-showcase-tide],[data-showcase-flavor]'))el.disabled=s.showcase.mode!=='inspect';
    if(document.activeElement!==this.node('[data-showcase-tide]'))this.node<HTMLInputElement>('[data-showcase-tide]').value=String(s.tide.level);
    this.node<HTMLSelectElement>('[data-showcase-flavor]').value=s.tide.flavors[0];this.node('[data-showcase-water]').textContent=`${Math.round(s.tide.level*100)}%`;
    const h=showcaseHistory(s);
    this.node<HTMLButtonElement>('[data-showcase="undo"]').disabled=!h.undo||s.showcase.mode!=='inspect';
    this.node<HTMLButtonElement>('[data-showcase="redo"]').disabled=!h.redo||s.showcase.mode!=='inspect';
    const status=this.root.querySelector('[data-showcase-brush]');if(status)status.textContent=game.mode.kind==='showcase'?'Narzędzie aktywne · LPM stawia · przeciągnij mur · PPM kończy':'Wybierz model poniżej i kliknij miejsce na mapie.';
  }

  private setTab(tab:Tab):void{
    this.tab=tab;for(const t of ['browse','editor','inspector']){this.node(`[data-showcase-${t}]`).hidden=t!==tab;this.node(`[data-tab="${t}"]`).classList.toggle('on',t===tab);}
  }

  private renderBrowse():void{
    const districts=this.items.filter(i=>i.category==='district');
    this.node('[data-showcase-browse]').innerHTML=`<label class="showcase-field">${game.state?.showcase?.variant==='world'?'Pokaż':'Obszar'}<select data-showcase-district aria-label="Obszar przeglądu">${districts.map(i=>`<option value="${i.id}" ${this.district===i.id?'selected':''}>${esc(i.name)}</option>`).join('')}</select></label>
      <div class="row"><button class="btn" data-showcase="overview">${game.state?.showcase?.variant==='world'?'Cały świat':'Cały obszar'}</button>${game.state?.showcase?.variant!=='world'?'<button class="btn" data-showcase="yard">Wolny plac prób</button>':''}</div><input data-showcase-search type="search" placeholder="Szukaj w całej grze…" aria-label="Szukaj eksponatu" value="${esc(this.query)}" autocomplete="off"><div class="showcase-list" data-showcase-list role="list" aria-label="Eksponaty"></div><div class="showcase-detail" data-showcase-detail></div>`;
    this.renderList();
  }

  private renderList():void{
    if(!this.root.querySelector('[data-showcase-list]'))return;
    const items=this.items.filter(i=>!i.entityId||derived(game.state!).byId.has(i.entityId)),query=searchable(this.query.trim());
    let shown=query?items.filter(i=>searchable(i.name+' '+i.description+' '+(items.find(d=>d.id===i.district)?.name??'')).includes(query)):items.filter(i=>i.district===this.district&&i.category!=='district');
    if(!query&&this.district==='fortifications')shown=shown.filter(i=>i.category==='settlement');
    this.node('[data-showcase-list]').innerHTML=shown.length?shown.map(i=>`<button class="showcase-entry ${i.id===this.selected?'on':''}" data-showcase="focus" data-id="${i.id}" role="listitem"><span>${esc(i.name)}</span><small>${query?esc(items.find(d=>d.id===i.district)?.name??''):CATEGORY[i.category]}</small></button>`).join(''):'<p class="hint">Brak wyników. Spróbuj innej nazwy.</p>';
    const current=items.find(i=>i.id===(this.selected||this.district));this.node('[data-showcase-detail]').innerHTML=current?`<b>${esc(current.name)}</b><p>${esc(current.description)}</p>`:'';
  }

  private renderEditor():void{
    const s=game.state;if(!s)return;
    this.node('[data-showcase-editor]').innerHTML=`<p class="showcase-warning">Swobodne stawianie na całej mapie, także poza granicami i na dowolnym terenie. Bez kosztów i badań. Zajęte pole budowli zostanie zastąpione. Cofnij przywraca poprzedni stan.</p>
      <label class="showcase-field">Rodzaj<select data-showcase-tool aria-label="Rodzaj narzędzia">${[['building','Budowle i fortyfikacje'],['unit','Jednostki i stworzenia'],['settlement','Osady'],['site','Lokacje'],['terrain','Podłoże'],['biome','Biomy frakcji'],['erase','Usuwanie obiektów']].map(([k,n])=>`<option value="${k}" ${this.kind===k?'selected':''}>${n}</option>`).join('')}</select></label>
      ${['building','unit','settlement','site'].includes(this.kind)?`<label class="showcase-field">Frakcja / oprawa<select data-showcase-owner aria-label="Właściciel stawianego obiektu">${s.factions.map(f=>`<option value="${f.id}" ${this.owner===f.id?'selected':''}>${esc(f.name)}</option>`).join('')}</select></label>`:''}
      ${this.kind==='building'?`<label class="showcase-field">Etap budowy<select data-showcase-progress>${![1,.6,.25].includes(this.progress)?`<option value="${this.progress}" selected>Skopiowany etap · ${Math.round(this.progress*100)}%</option>`:''}<option value="1" ${this.progress===1?'selected':''}>Ukończony</option><option value="0.6" ${this.progress===.6?'selected':''}>Budowa · 60%</option><option value="0.25" ${this.progress===.25?'selected':''}>Budowa · 25%</option></select></label>`:''}
      ${this.kind==='building'&&tiersOf(this.type)?`<label class="showcase-field">Poziom budowli<select data-showcase-tier aria-label="Poziom budowli">${[BUILDINGS[this.type].name,...tiersOf(this.type)!.map(d=>d.name)].map((name,i)=>`<option value="${i+1}" ${this.tier===i+1?'selected':''}>${i+1} · ${esc(name)}</option>`).join('')}</select></label>`:''}
      ${['building','unit','site'].includes(this.kind)?`<label class="showcase-field">Stan / wariant<select data-showcase-variant aria-label="Stan lub wariant">${this.copied?'<option value="copied" selected>Zachowany wariant skopiowanego obiektu</option>':''}${showcaseVariants(this.kind,this.type,this.tier).map(v=>`<option value="${v.id}" ${this.variant===v.id?'selected':''}>${esc(v.name)}</option>`).join('')}</select></label>`:''}
      ${this.kind==='settlement'?`<label class="showcase-field">Specjalizacja<select data-showcase-spec ${Number(this.type)<2?'disabled':''}><option value="">Brak</option>${Object.values(SPECS).map(spec=>`<option value="${spec.id}" ${this.spec===spec.id?'selected':''}>${esc(spec.name)}</option>`).join('')}</select></label>`:''}
      ${this.kind==='terrain'||this.kind==='biome'||this.kind==='erase'?`<label class="showcase-field">Rozmiar pędzla<select data-showcase-radius>${[0,1,2,3,4].map(r=>`<option value="${r}" ${this.radius===r?'selected':''}>${r*2+1} × ${r*2+1} pól</option>`).join('')}</select></label>`:''}
      ${this.kind==='biome'?'<p class="hint">Najpierw wybierz podłoże (np. Bór), potem namaluj biom. Krajobraz zachowuje wysokość, wodę i zasady podłoża. Zwykły krajobraz usuwa tylko biom.</p>':''}<label class="hint"><input type="checkbox" data-showcase-historical ${this.historical?'checked':''}> Archiwum modeli (dawna karawana, Róg Echa)</label><input data-showcase-filter type="search" placeholder="Filtruj modele…" aria-label="Filtruj modele edytora" value="${esc(this.filter)}"><p class="showcase-brush" data-showcase-brush></p><div class="row"><button class="btn" data-showcase="finish">Zakończ narzędzie</button>${s.showcase?.variant!=='world'?'<button class="btn" data-showcase="yard">Wolny plac</button>':''}</div><div class="showcase-palette" data-showcase-palette></div>`;
    this.renderPalette();
  }

  private renderPalette():void{
    const s=game.state;if(!s)return;const f=fdef(s,this.owner),filter=searchable(this.filter);
    const models=this.kind==='building'?Object.values(BUILDINGS):this.kind==='unit'?Object.values(UNITS).filter(u=>this.historical||!HISTORICAL_UNITS.has(u.id)):this.kind==='site'?Object.values(SITES):this.kind==='terrain'?TERRAIN.map(t=>({id:String(t.id),name:t.name})):this.kind==='biome'?[...Object.values(BIOMES).map(b=>({id:String(b.id),name:b.name})),{id:'-1',name:'Zwykły krajobraz'}]:this.kind==='settlement'?[{id:'1',name:'Osada'},{id:'2',name:'Gród'},{id:'3',name:'Warownia'}]:[{id:'erase',name:'Usuń obiekty'}];
    const title=(id:string,name:string)=>this.kind==='building'?(tiersOf(id)?.[this.tier-2]?.name??buildingName(s,this.owner,id)):this.kind==='unit'?unitName(s,this.owner,id):name;
    this.node('[data-showcase-palette]').innerHTML=models.filter(m=>searchable(m.name+' '+title(m.id,m.name)+' '+(this.kind==='building'?tiersOf(m.id)?.map(d=>d.name).join(' '):'')).includes(filter)).map(m=>{
      let key='';if(this.kind==='building')key=(m.id==='stables'?ensureStableTexture(this.scene,this.tier,f.style,f.css)?.key:tiersOf(m.id)?ensureWorkTexture(this.scene,m.id,this.tier,f.style,f.css).key:null)??ensureBuildingTexture(this.scene,m.id,f.style,f.css);
      if(this.kind==='unit')key=ensureUnitTexture(this.scene,m.id,this.owner,f.css,UNITS[m.id].size,f.style);
      if(this.kind==='site')key=SITES[m.id].icon;if(this.kind==='settlement')key=ensureHearthTexture(this.scene,f.style,f.css,Number(m.id));
      let url='';if(key&&this.scene.textures.exists(key)){url=this.images.get(key)??this.scene.textures.getBase64(key);this.images.set(key,url);}
      if(this.kind==='biome'&&BIOMES[Number(m.id)]){
        const k=`biome.${m.id}`;url=this.images.get(k)??'';
        if(!url){const c=document.createElement('canvas');c.width=c.height=64;paintTerrain(c.getContext('2d')!,{...s.map,w:4,h:4,terrain:Array(16).fill(Number(m.id)===2?4:3),elev:Array(16).fill(.64),habitat:Array(16).fill(Number(m.id))},777);url=c.toDataURL();this.images.set(k,url);}
      }
      const name=title(m.id,m.name);
      return `<button class="showcase-model ${this.type===m.id?'on':''}" data-showcase="model" data-type="${m.id}" title="${esc(name)}">${url?`<img src="${url}" alt="">`:`<span class="showcase-swatch" style="background:${this.kind==='terrain'?['#344352','#687c50','#899d65','#3c6142','#9d9264','#736b7b','#8278a2'][Number(m.id)]:this.kind==='biome'?BIOMES[Number(m.id)]?.color??'#899d65':'#824f45'}">${this.kind==='erase'?'×':''}</span>`}<span>${esc(name)}</span></button>`;
    }).join('')||'<p class="hint">Brak modeli pasujących do filtra.</p>';
  }

  private change(el:HTMLSelectElement):void{
    const s=game.state;
    if(el.matches('[data-showcase-historical]')){this.historical=(el as unknown as HTMLInputElement).checked;this.renderPalette();}
    if(el.matches('[data-showcase-district]')){this.district=el.value;this.selected='';this.query='';this.renderBrowse();this.focus(this.items.find(i=>i.id===el.value)!);}
    if(el.matches('[data-showcase-flavor]')&&s?.showcase?.mode==='inspect')s.tide.flavors[0]=el.value;
    if(el.matches('[data-showcase-tool]')){this.copied=null;this.tier=1;this.variant='default';this.kind=el.value as ShowcaseBrush['kind'];this.type=this.kind==='building'?'wall':this.kind==='unit'?'warden':this.kind==='site'?'ruins':this.kind==='terrain'?'2':this.kind==='biome'?'3':this.kind==='settlement'?'1':'erase';this.filter='';game.setMode({kind:'select'});this.renderEditor();}
    if(el.matches('[data-showcase-owner],[data-showcase-progress],[data-showcase-radius],[data-showcase-spec],[data-showcase-tier],[data-showcase-variant]')){
      this.copied=null;
      if(el.matches('[data-showcase-tier]')){this.tier=Number(el.value);this.variant='default';}if(el.matches('[data-showcase-variant]'))this.variant=el.value;
      if(el.matches('[data-showcase-owner]'))this.owner=Number(el.value);if(el.matches('[data-showcase-progress]'))this.progress=Number(el.value);if(el.matches('[data-showcase-radius]'))this.radius=Number(el.value);
      if(el.matches('[data-showcase-spec]'))this.spec=el.value||null;
      const active=game.mode.kind==='showcase';this.renderEditor();if(active)this.arm();
    }
  }

  private arm():void{
    const s=game.state;if(!s?.showcase)return;s.showcase.mode='inspect';game.setSpeed(0);let brush:ShowcaseBrush;
    if(this.copied)brush=structuredClone(this.copied);
    else if(this.kind==='building')brush={kind:this.kind,type:this.type,faction:this.owner,progress:this.progress,tier:tiersOf(this.type)?this.tier:1,variant:this.variant};
    else if(this.kind==='unit')brush={kind:this.kind,type:this.type,faction:this.owner,variant:this.variant};
    else if(this.kind==='settlement')brush={kind:this.kind,faction:this.owner,level:Number(this.type),spec:Number(this.type)>1?this.spec:null};
    else if(this.kind==='site')brush={kind:this.kind,type:this.type,faction:this.owner,variant:this.variant};else if(this.kind==='terrain')brush={kind:this.kind,terrain:Number(this.type),radius:this.radius};else if(this.kind==='biome')brush={kind:this.kind,biome:Number(this.type),radius:this.radius};else brush={kind:'erase',radius:this.radius};
    game.clearSelection();game.setMode({kind:'showcase',brush});this.refresh();
  }

  private focus(item:ShowcaseItem):void{
    if(!item)return;const s=game.state!,entity=item.entityId?derived(s).byId.get(item.entityId):null,b=item.bounds;
    if(game.mode.kind==='showcase')game.setMode({kind:'select'});
    const width=Math.max(200,innerWidth-this.root.getBoundingClientRect().width),height=innerHeight-46;
    const zoom=b?Math.min(1.5,(width-40)/(b.w*32),(height-40)/(b.h*32)):2;
    game.emit('showcase-focus',b?b.x+b.w/2-.5:entity?.x??item.x,b?b.y+b.h/2-.5:entity?.y??item.y,zoom);
    if(entity){if('path' in entity)game.select(entity.faction===0?{units:[entity.id]}:{foreignUnit:entity.id});else if('queue' in entity)game.select({settlement:entity.id});else if('progress' in entity)game.select({building:entity.id});else game.select({site:entity.id});}else game.clearSelection();
    if(item.entityId&&!entity)game.emit('toast','Eksponat zniknął podczas próby. „Od nowa” przywróci układ.','info');
  }

  private action(el:HTMLElement|null):void{
    const s=game.state;if(!el||!s?.showcase)return;
    switch(el.dataset.showcase){
      case 'focus':{const item=this.items.find(i=>i.id===el.dataset.id);if(item){this.selected=item.id;this.focus(item);this.renderList();}break;}
      case 'overview':this.focus(this.items.find(i=>i.id===this.district)!);break;
      case 'yard':this.district='workshop';this.selected='';this.query='';this.renderBrowse();this.focus(this.items.find(i=>i.id==='workshop')!);break;
      case 'tab':this.setTab(el.dataset.tab as Tab);if(this.tab==='editor'){s.showcase.mode='inspect';game.setSpeed(0);}else if(game.mode.kind==='showcase')game.setMode({kind:'select'});break;
      case 'model':this.copied=null;this.type=el.dataset.type!;this.tier=tiersOf(this.type)?Math.min(this.tier,tiersOf(this.type)!.length+1):1;this.variant='default';this.renderEditor();this.arm();break;
      case 'copy':{
        const sel=game.selection,id=sel.settlement??sel.building??sel.site??sel.foreignUnit??sel.units[0],entity=derived(s).byId.get(id);
        if(!entity){game.emit('toast','Najpierw wybierz obiekt do skopiowania.','info');break;}
        const brush=copyShowcaseBrush(s,id);if(!brush)break;this.copied=brush;this.kind=brush.kind;
        if('faction' in brush&&brush.faction!==undefined)this.owner=brush.faction;
        if(brush.kind==='settlement'){this.type=String(brush.level);this.spec=brush.spec??null;}
        else if(brush.kind==='building'){this.type=brush.type;this.progress=brush.progress;this.tier=brush.tier??1;}
        else if(brush.kind==='unit'||brush.kind==='site')this.type=brush.type;
        this.variant='copied';
        this.filter='';this.setTab('editor');this.renderEditor();this.arm();break;
      }
      case 'finish':game.setMode({kind:'select'});break;
      case 'collapse':this.collapsed=!this.collapsed;this.root.classList.toggle('collapsed',this.collapsed);this.layout();break;
      case 'labels':s.showcase.labels=!s.showcase.labels;break;
      case 'inspect':s.showcase.mode='inspect';game.setSpeed(0);game.setMode({kind:'select'});break;
      case 'simulate':s.showcase.mode='simulate';game.setSpeed(1);break;
      case 'undo':case 'redo':if(undoShowcase(s,el.dataset.showcase==='redo')){game.clearSelection();game.emit('showcase-edited',true);}break;
      case 'troops':{
        const item=this.items.find(i=>i.id===(this.selected||this.district));if(!item)break;const target=item.entityId?derived(s).byId.get(item.entityId):null;
        const x=Math.floor(target?.x??(item.bounds?item.bounds.x+item.bounds.w/2:item.x)),y=Math.floor(target?.y??(item.bounds?item.bounds.y+item.bounds.h/2:item.y));
        const ids:number[]=[],types=['warden','warden','warden','slinger','slinger','scout'];
        for(let r=2;r<=8&&ids.length<6;r++)for(let dy=-r;dy<=r&&ids.length<6;dy++)for(let dx=-r;dx<=r&&ids.length<6;dx++){
          if(Math.max(Math.abs(dx),Math.abs(dy))!==r||!passable(s,x+dx,y+dy)||buildingAt(s,x+dx,y+dy)||s.units.some(u=>Math.hypot(u.x-x-dx-.5,u.y-y-dy-.5)<.8))continue;
          const u=spawnUnit(s,types[ids.length],0,x+dx+.5,y+dy+.5);u.stance='defensive';ids.push(u.id);
        }
        indexShowcaseWorld(s);game.emit('showcase-edited',false);game.setMode({kind:'select'});game.select({units:ids});game.emit('showcase-focus',x,y,2);game.emit('toast','Oddział gotowy. Test działania uruchamia ruch i walkę.','info');break;
      }
      case 'supplies':s.factions[0].flags.amberStock=AMBER.capacity;s.factions[0].flags.amberKnown=1;s.factions[0].res={food:5000,mat:5000,ess:3000};game.emit('toast','Uzupełniono zapasy pracowni.','good');break;
      case 'reset':this.query='';game.start(resetShowcase(s));game.emit('toast','Odtworzono ten sam wariant i ziarno.','good');break;
      case 'random-world':game.start(createShowcaseWorld(Math.floor(Math.random()*1e9),s.showcase.setup));break;
      case 'seed-copy':void navigator.clipboard.writeText(String(s.seed)).then(()=>game.emit('toast',`Skopiowano ziarno ${s.seed}.`,'good')).catch(()=>game.emit('toast',`Ziarno świata: ${s.seed}`,'info'));break;
      case 'contacts':game.emit('showcase-contacts');break;
      case 'exit':game.quit();break;
    }
    this.refresh();
  }
}
