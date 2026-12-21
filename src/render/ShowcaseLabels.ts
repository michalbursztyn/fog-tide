import type Phaser from 'phaser';
import type { GameState, ShowcaseItem } from '../sim/types';
import { derived } from '../sim/world';
import { BUILDINGS } from '../content/buildings';
import { TILE } from './textures';

/** Podpisy należą wyłącznie do lokalnej mapy przeglądu, nie do zwykłego renderera świata. */
export class ShowcaseLabels {
  private labels: { item: ShowcaseItem; text: Phaser.GameObjects.Text }[] = [];
  private source:ShowcaseItem[]|undefined;
  private signature='';
  constructor(private scene: Phaser.Scene) {}

  rebuild(s: GameState): void {
    this.source=s.showcase?.items;
    this.signature=(this.source??[]).map(i=>i.id+':'+i.name).join('|');
    for (const label of this.labels) label.text.destroy();
    this.labels = [];
    for (const item of s.showcase?.items ?? []) {
      if(s.showcase?.variant==='world'&&item.category==='district')continue;
      const specimen=item.category==='settlement'&&item.district==='fortifications';
      if((item.category==='settlement'&&!specimen)||item.category==='appearance')continue;
      // Środek osady ma już własny podpis; przy osadach nie nakładamy podpisu budynku hearth.
      if (item.id.startsWith('building.') && s.buildings.some(b=>b.id===item.entityId&&b.type==='hearth')) continue;
      if(item.entityId&&s.buildings.some(b=>b.id===item.entityId&&BUILDINGS[b.type].wall&&!BUILDINGS[b.type].gate))continue;
      const district=item.category==='district';
      const text=this.scene.add.text((item.x+.5)*TILE,(item.y+(specimen?-6:district?0:2))*TILE,item.name,{
        fontFamily:'Georgia, serif',fontSize:specimen?'15px':district?'19px':'11px',color:district||specimen?'#f6d7a2':'#eee6d6',
        backgroundColor:district?'#181522dd':'#181522cc',padding:{x:district?12:5,y:district?6:3},
        align:'center',wordWrap:{width:district?480:150},
      }).setOrigin(.5,0).setDepth(39).setResolution(2);
      this.labels.push({item,text});
    }
  }

  refresh(s: GameState): void {
    if(this.source!==s.showcase?.items){
      const signature=(s.showcase?.items??[]).map(i=>i.id+':'+i.name).join('|');
      if(signature!==this.signature)this.rebuild(s);else this.source=s.showcase?.items;
    }
    const cam=this.scene.cameras.main,v=cam.worldView;
    const byId=derived(s).byId;
    const occupied:{x:number;y:number;w:number;h:number}[]=[];
    for(const {item,text} of this.labels){
      const specimen=item.category==='settlement'&&item.district==='fortifications';
      if(specimen||item.category==='district')text.setScale(Math.max(1,(specimen?1:.8)/cam.zoom));
      const entity=item.entityId?byId.get(item.entityId):null;
      if(entity&&'path' in entity)text.setPosition(entity.x*TILE,(entity.y+1.5)*TILE);
      const gone=item.entityId&&!entity;
      let visible=!!s.showcase?.labels&&!gone&&(specimen||item.category==='district'||cam.zoom>=1)&&text.x>v.x-250&&text.x<v.right+250&&text.y>v.y-100&&text.y<v.bottom+100;
      if(visible){
        const rect={x:text.x-text.displayWidth/2,y:text.y,w:text.displayWidth,h:text.displayHeight};
        if(occupied.some(r=>rect.x<r.x+r.w+4&&rect.x+rect.w+4>r.x&&rect.y<r.y+r.h+4&&rect.y+rect.h+4>r.y))visible=false;
        else occupied.push(rect);
      }
      text.setVisible(visible);
    }
  }
}
