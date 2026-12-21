export interface GuideContract {
  supplier:number;customer:number;unitId:number;until:number;
}
export interface Pilgrimage {
  id:number;supplier:number;customer:number;unitId:number;settlementId:number;
  status:'travelling'|'ritual'|'completed'|'lost';startedAt:number;ritualAt?:number;endedAt?:number;
}
export interface SporeNest {id:number;faction:number;x:number;y:number;exhausted:boolean;nextSpawn:number}
export interface FactionStories {guides:GuideContract[];pilgrimages:Pilgrimage[];nests:SporeNest[]}
