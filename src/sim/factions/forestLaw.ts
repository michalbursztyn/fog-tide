import { B } from '../../content/biomes';
import type { GameState } from '../types';
import { humanIds } from '../player';
import { dist, log } from '../world';
import { worldRole, PACT_KEYS } from './roles';

/** Wyrąb ma jawnego sprawcę. Przebywanie w lesie ani cudzy wyrąb nie obciążają gracza. */
export function recordForestCut(s:GameState,actor:number,tile:number,amount:number):void {
  if(!s.flags.factionStories||amount<=0||s.map.habitat?.[tile]!==B.ELDERWOOD||!humanIds(s).includes(actor))return;
  const x=tile%s.map.w,y=Math.floor(tile/s.map.w);
  const home=s.settlements.find(st=>worldRole(s,st.faction)==='warden'&&s.factions[st.faction].alive&&dist(st.x,st.y,x,y)<=11);
  if(!home)return;
  const f=s.factions[home.faction],key=`forestWarn.${actor}`;
  if(f.flags[`war.${actor}`])return;
  if(f.flags[key]===undefined) {
    f.flags[key]=s.time+45;
    log(s,'Strażnicy Starego Boru: wstrzymaj wyrąb w naszym gaju. Masz 45 sekund na zatrzymanie drwali. Umowa przejścia nie daje prawa niszczenia drzew.','bad',x,y,true,[actor]);
  } else if(s.time>=f.flags[key]) {
    f.flags[`war.${actor}`]=1;
    for(const prefix of PACT_KEYS)delete f.flags[prefix+actor];
    f.peace[actor]=s.factions[actor].peace[f.id]=false;
    f.truce[actor]=s.factions[actor].truce[f.id]=0;
    log(s,'Dalszy wyrąb złamał prawo boru. Elfy zamykają bramy i występują przeciw twoim oddziałom. W Kontaktach możesz uzgodnić zadośćuczynienie.','war',x,y,true,[actor]);
  }
}
