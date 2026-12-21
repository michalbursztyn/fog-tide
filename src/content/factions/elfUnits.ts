import type { UnitDef } from '../units';

/** Straż boru i przewodnik mają własne parametry, niezależne od wojska Ludzi. */
export const elfUnits: UnitDef[] = [
  { id:'elf_warden',art:'warden',style:'elf',noCapture:true,name:'Strażnik Starego Boru',desc:'Broni siedziby i granic gaju. Nie podbija osad.',hp:74,dmg:7,range:1.1,cooldown:1.1,speed:1.8,vision:6,cost:{food:26,mat:20},pop:1,trainTime:18,upkeep:.04,tags:['melee'],size:1 },
  { id:'elf_archer',art:'slinger',style:'elf',noCapture:true,name:'Łucznik Koron',desc:'Dalekosiężna straż boru. Pilnuje okolic siedziby.',hp:42,dmg:7,range:4.6,cooldown:1.5,speed:1.9,vision:7,cost:{food:24,mat:24},pop:1,trainTime:20,upkeep:.04,tags:['ranged'],size:1 },
  { id:'elf_guide',art:'scout',style:'elf',noCapture:true,name:'Przewodnik Boru',desc:'Wynajęty na 8 minut zwiadowca. Sterujesz nim jak własną jednostką. Widzi 9 pól, na wzgórzach 11; nie zajmuje osad. Po wygaśnięciu umowy odchodzi.',hp:50,dmg:3,range:1,cooldown:1.2,speed:2.5,vision:9,cost:{},pop:0,trainTime:0,upkeep:0,lookout:true,tags:['melee','light'],size:1 },
];
