export const T = {
  DEEP: 0,
  LOW: 1,
  MEADOW: 2,
  FOREST: 3,
  HILLS: 4,
  MOUNT: 5,
  GLASS: 6,
} as const;

export interface TerrainDef {
  id: number;
  name: string;
  passable: boolean;
  buildable: boolean;
  /** mnożnik prędkości ruchu */
  speed: number;
  /** koszt w wyszukiwaniu ścieżek */
  cost: number;
  /** mnożnik otrzymywanych obrażeń dla jednostki stojącej na polu */
  defense: number;
  desc: string;
}

export const TERRAIN: TerrainDef[] = [
  { id: T.DEEP, name: 'Głębia Mgły', passable: false, buildable: false, speed: 0, cost: 99, defense: 1, desc: 'Bezdenne morze mgły. Nikt stamtąd nie wraca.' },
  { id: T.LOW, name: 'Niziny', passable: true, buildable: true, speed: 0.85, cost: 1.2, defense: 1.1, desc: 'Żyzne, ale jako pierwsze toną przy przypływie.' },
  { id: T.MEADOW, name: 'Łąki', passable: true, buildable: true, speed: 1, cost: 1, defense: 1, desc: 'Spokojna, sucha ziemia.' },
  { id: T.FOREST, name: 'Bór', passable: true, buildable: true, speed: 0.7, cost: 1.5, defense: 0.85, desc: 'Drewno i osłona przed pociskami. Oddział, który nie walczy, jest w borze niewidoczny dla wroga stojącego dalej niż 2–3 pola: dobre miejsce na zasadzkę.' },
  { id: T.HILLS, name: 'Wzgórza', passable: true, buildable: true, speed: 0.75, cost: 1.6, defense: 0.75, desc: 'Kamień i dobra pozycja obronna. Strzelcy i wieże sięgają stąd o 1 pole dalej, a zwiadowca widzi o 2 pola dalej.' },
  { id: T.MOUNT, name: 'Turnie', passable: false, buildable: false, speed: 0, cost: 99, defense: 1, desc: 'Nieprzebyte skały.' },
  { id: T.GLASS, name: 'Szkliwo', passable: true, buildable: true, speed: 0.9, cost: 1.1, defense: 1, desc: 'Pola zastygłego szkła. Mgła skrapla się tu łatwiej.' },
];
