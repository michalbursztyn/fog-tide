import type { MotionPoint } from '../net/motion';
export interface UnitPickView { x:number;y:number;visible:boolean }
// Interakcja z multiplayerowym sprite'em używa tego, co gracz widzi.
// Autorytatywna widoczność i poprawność celu nadal są sprawdzane na serwerze.
export function unitPickPosition(unit:MotionPoint,network:boolean,view:UnitPickView|undefined,tileSize:number):MotionPoint|null {
  if(!network)return unit;
  return view?.visible?{x:view.x/tileSize,y:view.y/tileSize}:null;
}
