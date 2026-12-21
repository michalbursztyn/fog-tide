/** Stałe krajobrazy świata, niezależne od właściciela i ludzkiego drzewa rozwoju.
 * Numery 1/2 zachowują znaczenie pola habitat z zapisów v7. */
export const B = { ASHLAND: 1, HIGHLANDS: 2, MYCELIUM: 3, ELDERWOOD: 4 } as const;
export interface BiomeDef {
  id: number;
  kind: 'camp' | 'quarry' | 'mycelium' | 'grove';
  name: string;
  color: string;
  desc: string;
  forestName: string;
}
export const BIOMES: Record<number, BiomeDef> = {
  [B.ELDERWOOD]: {id:B.ELDERWOOD,kind:'grove',name:'Stary Bór',color:'#697b70',desc:'Prastare drzewa o bladych pniach, mech, korzenie i przygaszone korony. Gąszcze spowalniają i ukrywają oddziały. Elfy ostrzegają przed wyrębem na ich ziemiach; umowa przejścia pozwala korzystać z bram, ale nie daje prawa wyrębu.',forestName:'Prastary gaj'},
  [B.ASHLAND]: { id: B.ASHLAND, kind: 'camp', name: 'Popielne Pogranicze', color: '#97684e',
    desc: 'Rdzawa ziemia, popiół, spękane skały i sczerniałe ciernie. Otwarte polany przecinają gęstwiny; pagórki osłaniają przed ostrzałem.', forestName: 'Czarny cierniolas' },
  [B.HIGHLANDS]: { id: B.HIGHLANDS, kind: 'quarry', name: 'Kamienna Kotlina', color: '#788e96',
    desc: 'Chłodne łupki, bazaltowe filary i odsłonięte żyły bursztynu. Wzgórza dają osłonę i zasięg, a skaliste turnie pozostają nieprzejezdne.', forestName: 'Kamienny bór' },
  [B.MYCELIUM]: { id: B.MYCELIUM, kind: 'mycelium', name: 'Las Wielkich Kapeluszy', color: '#725167',
    desc: 'Olbrzymie grzyby wyrastają z wilgotnej ściółki, pomiędzy świecącymi strzępkami i hubami. Gęste skupiska działają jak las: spowalniają i ukrywają stojące oddziały. Niskie polany zalewa przypływ.', forestName: 'Gąszcz kapeluszy' },
};
export const biomeForKind = (kind: BiomeDef['kind']): BiomeDef => Object.values(BIOMES).find(b => b.kind === kind)!;
