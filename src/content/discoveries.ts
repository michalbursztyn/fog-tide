export interface DiscoveryEffects {
  essMult?: number;
  siltFarmMult?: number;
  garrisonMult?: number;
  towerDmgMult?: number;
  tideForecast?: boolean;
  /** pokój z frakcją o danym defId */
  peaceWith?: string;
  unitDmgMult?: number;
}

export interface DiscoveryDef {
  id: string;
  name: string;
  desc: string;
  cost: number;
  /** wymagana flaga frakcji (z odkryć w świecie) */
  needsFlag?: string;
  /** ukryte w panelu, dopóki flaga nie zostanie zdobyta */
  hidden?: boolean;
  /** trofeum ze świata: nie da się go zbadać, widać je dopiero po zdobyciu */
  relic?: boolean;
  /** dostępne tylko dla tych kultur (domyślnie dla wszystkich) */
  cultures?: string[];
  /** inna nazwa i opis w światach z żelazem (flaga `mines`): ta sama wiedza otwiera tam inną machinę */
  ironText?: { name: string; desc: string };
  effects: DiscoveryEffects;
}

const D: DiscoveryDef[] = [
  { id: 'distill', name: 'Destylacja', desc: '+50% Esencji ze wszystkich skraplaczy.', cost: 30, effects: { essMult: 1.5 } },
  { id: 'forecast', name: 'Przepowiednia Przypływu', desc: 'Pokazuje wysokość nadchodzących przypływów.', cost: 25, effects: { tideForecast: true } },
  { id: 'silt', name: 'Uprawa Mułu', desc: 'Pola na mule rodzą o 60% więcej.', cost: 35, effects: { siltFarmMult: 1.6 } },
  { id: 'ramparts', name: 'Wały i Dzwony', desc: 'Garnizony osad +80%, wieże zadają +50% obrażeń.', cost: 35, effects: { garrisonMult: 1.8, towerDmgMult: 1.5 } },
  { id: 'nets', name: 'Sieci Mgielne', desc: 'Pozwala budować na nizinach sieci, które łowią w mgle. Przypływ staje się źródłem żywności.', cost: 25, effects: {} },
  { id: 'herbs', cultures: ['kin'], name: 'Medycyna polowa', desc: 'Pozwala postawić Lazaret przy Koszarach. Uzdrowicieli, którzy leczą rannych w polu, szkolą osady z Lazaretem.', cost: 30, effects: {} },
  { id: 'alchemy', name: 'Alchemia Mgły', desc: 'Pracownia Esencji przetapia materiały w Esencję.', cost: 30, effects: {} },
  { id: 'riding', cultures: ['kin'], name: 'Jeździectwo', desc: 'Pozwala postawić Stajnie przy Koszarach. Szybkich, ciężkich jeźdźców do pościgów i rajdów szkolą osady ze Stajniami.', cost: 40, effects: {} },
  { id: 'lanterns', name: 'Latarnie', desc: 'Pozwala budować Latarnie, których światło chroni przed mgłą.', cost: 45, effects: {} },
  { id: 'anchors', name: 'Kotwice Mgły', desc: 'Pozwala budować Kotwice, które chronią pola przed zalaniem.', cost: 45, effects: {} },
  { id: 'mistwalkers', cultures: ['kin'], name: 'Szkolenie mgielne', desc: 'Pozwala postawić Krąg Mgły przy Koszarach Grodu. Wojowników, którym mgła nie szkodzi, szkolą osady z Kręgiem.', cost: 60, effects: {} },
  { id: 'acoustics', cultures: ['kin'], name: 'Akustyka Echa', desc: 'Machiny rezonansu, które kruszą osady z dystansu. Budują je osady z Warsztatem Machin.', cost: 50, effects: {}, ironText: { name: 'Mechanika Oblężnicza', desc: 'Katapulty miotające kamienie łukiem na mury i wieże z dużej odległości. Budują je osady z Warsztatem Machin; każda zużywa żelazo.' } },
  { id: 'acidspores', cultures: ['spore'], name: 'Kwaśne Zarodnie', desc: 'Szkolenie Pluwaczy, których kwas przeżera pancerze.', cost: 45, effects: {} },
  { id: 'swarming', cultures: ['spore'], name: 'Pęczniejąca Grzybnia', desc: 'Darmowe Zarodniki rodzą się co 30 zamiast 50 s, a grzybnia dwukrotnie częściej próbuje zarastać wolną ziemię.', cost: 50, effects: {} },
  { id: 'thorns', cultures: ['spore'], name: 'Cierniowe Strzępki', desc: 'Szkolenie Cierniarzy: piechoty przeciw konnicy i machinom. Nie mają osłony przed pociskami.', cost: 35, effects: {} },
  { id: 'symbiosis', cultures: ['spore'], name: 'Symbioza', desc: 'Żerowiska można budować także w borze, bez wycinania drzew. Dają tam 90% plonów łąki: leśna osada może żywić się i zbierać materiały na miejscu.', cost: 40, effects: {} },
  { id: 'resonance', cultures: ['glass'], name: 'Rezonans', desc: 'Szkolenie Chórów Szkła, machin kruszących kilka budowli naraz.', cost: 50, effects: {} },
  { id: 'tidesong', cultures: ['glass'], name: 'Pieśń Przypływu', desc: 'Znosi osłabienie ataku Szklanych na zalanych polach (−25%). Gdy poziom mgły wynosi co najmniej 0,34, wszystkie twoje jednostki zadają dodatkowo o 25% większe obrażenia.', cost: 45, effects: {} },
  { id: 'glasswork', cultures: ['glass'], name: 'Obróbka Szkliwa', desc: 'Szlifiernie można budować na szkliwie. Zbierają tam 70% podstawowej ilości materiałów, bez zależności od lasu i bez wyrębu. Zwykły gęsty bór pozostaje wydajniejszy.', cost: 40, effects: {} },
  { id: 'scale', relic: true, name: 'Łuska Lewiatana', desc: 'Trofeum z pokonanego Lewiatana Mgły. Twoje wojska zadają o 10% większe obrażenia.', cost: 0, hidden: true, effects: { unitDmgMult: 1.1 } },
  { id: 'temper', name: 'Hartowane Ostrza', desc: 'Wszystkie twoje jednostki zadają +25% obrażeń.', cost: 55, effects: { unitDmgMult: 1.25 } },
  { id: 'sporesong', name: 'Pieśń Grzybni', desc: 'Grzybnia przestaje widzieć w tobie wroga.', cost: 40, needsFlag: 'sporesong', hidden: true, effects: { peaceWith: 'spore' } },
  { id: 'tongue', name: 'Mowa Mgły', desc: 'Zrozumienie, czym naprawdę jest przypływ. Pozwala wznieść Serce Ciszy.', cost: 100, needsFlag: 'relic', hidden: true, effects: {} },
];

export const DISCOVERIES: Record<string, DiscoveryDef> = Object.fromEntries(D.map((d) => [d.id, d]));
export const DISCOVERY_ORDER = D.map((d) => d.id);
