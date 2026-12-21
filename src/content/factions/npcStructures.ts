import type { BuildingDef } from '../buildings';

export const sporeNest:BuildingDef={
  id:'spore_nest',name:'Ognisko Zarodni',
  desc:'Źródło lokalnego rozrostu. Rodzi Zarodniki i zarasta wolną ziemię w promieniu 3 pól. Zniszczenie wygasza ognisko i usuwa jego rozrost poza zasięgiem pozostałych źródeł.',
  role:'Wrogie ognisko: zaatakuj je oddziałem prawym przyciskiem. Nie odradza się po zniszczeniu.',
  cost:{},buildTime:1,workers:0,hp:180,buildable:false,vision:3,
};
