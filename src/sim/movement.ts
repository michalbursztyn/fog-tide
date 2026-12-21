// Wspólny, czysty krok trasy. Zachowuje dotychczasowe niewykorzystanie
// reszty kroku po dotarciu do środka pola (bez zmiany zasad symulacji).
export interface PathPose { x:number; y:number; pathIdx:number }
export function stepPath(pose:PathPose,path:readonly number[],width:number,speed:number,dt:number):boolean {
  if(pose.pathIdx>=path.length)return false;
  const p=path[pose.pathIdx],tx=p%width+.5,ty=Math.floor(p/width)+.5;
  const dx=tx-pose.x,dy=ty-pose.y,d=Math.hypot(dx,dy),step=speed*dt;
  if(d<=step){pose.x=tx;pose.y=ty;pose.pathIdx++;}
  else {pose.x+=dx/d*step;pose.y+=dy/d*step;}
  return true;
}
