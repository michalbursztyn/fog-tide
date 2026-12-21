import type { MapData, Site } from '../sim/types';
import { siteFrame } from './siteArt';

/** Pick opaque landmark pixels, never through undiscovered ground. Units
 * are picked first by WorldScene. Texture lookup runs only on pointer input. */
export function pickSite(map:MapData,sites:Site[],wx:number,wy:number,
  alpha:(site:Site,x:number,y:number)=>number):Site|undefined {
  const tx=Math.floor(wx/32),ty=Math.floor(wy/32);
  if(tx<0||ty<0||tx>=map.w||ty>=map.h||!map.explored[ty*map.w+tx])return;
  let best:Site|undefined;
  for(const site of sites){
    if(!map.explored[site.y*map.w+site.x])continue;
    const {w,h,root}=siteFrame(site.type);
    const px=Math.floor((wx-(site.x*32+16-w))/2);
    const py=Math.floor((wy-(site.y*32+16-root*2))/2);
    if(px<0||py<0||px>=w||py>=h||alpha(site,px,py)<90)continue;
    if(!best||site.y>best.y||site.y===best.y&&site.id>best.id)best=site;
  }
  return best;
}
