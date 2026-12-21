import type { BuildingDef } from '../buildings';

export const elvesBuildings: Record<string,BuildingDef> = {
  hearth:{id:'hearth',name:'Serce Starego Boru',desc:'Siedziba strażników gaju.',role:'Dom i obrona straży.',cost:{},buildTime:1,workers:0,hp:320,buildable:false,housing:8,vision:7,claim:3},
  huts:{id:'huts',name:'Domy w Koronach',desc:'Mieszkania strażników.',role:'Zaplecze mieszkańców boru.',cost:{mat:25},buildTime:12,workers:0,hp:95,buildable:true,housing:5,perSettlement:5},
  farm:{id:'farm',name:'Ogrody Podszytu',desc:'Zbiór owoców i ziół, także w lesie.',role:'Żywność dla siedziby.',cost:{mat:22},buildTime:12,workers:2,hp:85,buildable:true,terrain:[1,2,3],yield:{res:'food',perWorker:.36,terrainMult:{1:1.2,2:1,3:1.2}},cultureTerrain:{elves:{terrain:[1,2,3],mult:{1:1,2:1,3:1.2},placement:'Zbiory z podszytu nie wymagają wycinania drzew.'}}},
  lumber:{id:'lumber',name:'Skład Opadłego Drewna',desc:'Zbiera martwe drewno bez wyrębu boru.',role:'Materiały siedziby.',cost:{mat:24},buildTime:12,workers:2,hp:95,buildable:true,terrain:[3,4],yield:{res:'mat',perWorker:.26,terrainMult:{3:1,4:1}},cultureTerrain:{elves:{terrain:[3,4],mult:{3:1,4:.8},forestIndependent:[3,4],placement:'Zbiór opadłego drewna, bez wyrębu żywych drzew.'}}},
  barracks:{id:'barracks',name:'Dom Straży Boru',desc:'Szkolenie straży i łuczników.',role:'Obrona gaju, bez ludzkiego zaplecza Koszar.',cost:{mat:45},buildTime:22,workers:0,hp:160,buildable:true,trains:true,perSettlement:1},
  tower:{id:'tower',name:'Czatownia Koron',desc:'Strzeże wejść do gaju.',role:'Obrona siedziby.',cost:{mat:45,ess:6},buildTime:24,workers:0,hp:170,buildable:true,vision:8,claim:2,command:1,perLevel:[3,4,5],attack:{dmg:7,range:4.7,cooldown:1.3},solid:true},
};
