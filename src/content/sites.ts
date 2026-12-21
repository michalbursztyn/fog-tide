export interface SiteDef {
  id: string;
  name: string;
  /** opis widoczny po najechaniu */
  desc: string;
  count: [number, number];
  /** 'contested': rozstawia generator Strażnic (sim/mapgen) między osadami graczy, nie zwykła pętla miejsc;
   *  'wild': legowiska życia między osadami (sim/wildlife/placement), też poza zwykłą pętlą */
  placement: 'any' | 'coast' | 'far' | 'glass' | 'contested' | 'wild';
  /** zdarzenie po wizycie (brak = miejsce do zniszczenia) */
  event?: string;
  /** miejsce wrogie: ma punkty życia i można je zniszczyć */
  hostileHp?: number;
  icon: string;
  /**
   * Rezonans: miejsce mocy działa dla tego, kto je trzyma (wojskiem albo granicą osady).
   * Stały dochód, zdolność albo jedno i drugie; `sight`: zasięg widoku z miejsca dla właściciela.
   */
  resonance?: Resonance & {
    /** wariant dla gracza w światach bez Rytuałów Mgły (UI-04): zamiast zniżki na rytuały */
    noRites?: Resonance;
  };
}
export interface Resonance { label: string; income?: { res: 'food' | 'mat' | 'ess'; rate: number }; power?: ResonancePower; sight?: number }

export type ResonancePower = 'bulwark' | 'echo' | 'stars' | 'ancestors' | 'leviathan' | 'legion' | 'beacon';

const RES: Record<string, SiteDef['resonance']> = {
  ruins: { label: 'Kamieniarze z ruin: +7 materiałów na minutę', income: { res: 'mat', rate: 0.12 } },
  monolith: { label: 'Monolit czuwa: garnizony wszystkich twoich osad +25%', power: 'bulwark' },
  well: { label: 'Echo ze studni: +9 Esencji na minutę', income: { res: 'ess', rate: 0.15 } },
  wreck: { label: 'Rozbiórka wraku: +15 materiałów na minutę', income: { res: 'mat', rate: 0.25 } },
  exiles: { label: 'Wygnańcy handlują z tobą: +12 żywności na minutę', income: { res: 'food', rate: 0.2 } },
  grove: { label: 'Grzyby z kręgu: +21 żywności na minutę', income: { res: 'food', rate: 0.35 } },
  harpstone: { label: 'Akord kamienia: Rytuały Mgły odnawiają się o 25% szybciej', power: 'echo', noRites: { label: 'Akord kamienia: +9 Esencji na minutę', income: { res: 'ess', rate: 0.15 } } },
  tomb: { label: 'Szkło grobowca: +7 Esencji na minutę', income: { res: 'ess', rate: 0.12 } },
  eye: { label: 'Oko Głębi patrzy: +9 Esencji na minutę i widok na 11 pól wokół', income: { res: 'ess', rate: 0.15 }, sight: 11 },
  spring: { label: 'Zimne światło: +7 Esencji na minutę', income: { res: 'ess', rate: 0.12 } },
  beacon: { label: 'Światło latarni: w promieniu 10 pól nie rodzą się Mgławce, a twoje wojska w jej blasku nie cierpią w mgle', power: 'beacon' },
  legion: { label: 'Legion budzi się: co 4 minuty Kamienny Wojownik (najwyżej 4)', power: 'legion' },
  bell: { label: 'Dzwon bije w przypływ: +6 Esencji na minutę', income: { res: 'ess', rate: 0.1 } },
  observatory: { label: 'Mapy gwiazd: Rytuały Mgły kosztują o 20% mniej', power: 'stars', noRites: { label: 'Mapy gwiazd: widok na 11 pól wokół i +4 Esencji na minutę', income: { res: 'ess', rate: 0.07 }, sight: 11 } },
  bones: { label: 'Kości Lewiatana: twoje wojska zadają o 8% większe obrażenia', power: 'leviathan' },
  ferry: { label: 'Przewoźnik wozi towary: +9 materiałów na minutę', income: { res: 'mat', rate: 0.15 } },
  cairn: { label: 'Imiona Pierwszych: nowi rekruci od razu mają pierwszą rangę weterana', power: 'ancestors' },
  watchtower: { label: 'Załoga Strażnicy: +1 władzy, ziemie w promieniu 3 i ostrzał wrogów', sight: 8 },
  // Psiarnię i wypas liczy wildlifeTick. Dochód bursztynu jest dla dawnych światów;
  // strategicSupply zastępuje go wydobyciem i transportem w sim/supply.
  hound_den: { label: 'Psiarnia: co 2,5 minuty dołącza oswojony Ogar Zmierzchu, najwyżej trzy naraz' },
  pasture: { label: 'Wypas: do +10 żywności na minutę, gdy przy pastwisku pasie się stado' },
  amber_nest: { label: 'Bursztyn: +8 materiałów na minutę', income: { res: 'mat', rate: 0.13 } },
};

const S: SiteDef[] = [
  { id: 'ruins', name: 'Ruiny Bezimiennych', desc: 'Opuszczone kamienne łuki.', count: [4, 5], placement: 'any', event: 'ruins', icon: 'site_ruins' },
  { id: 'monolith', name: 'Śpiący Monolit', desc: 'Czarny kamień. Milczy.', count: [1, 1], placement: 'coast', event: 'monolith', icon: 'site_monolith' },
  { id: 'well', name: 'Studnia Echa', desc: 'Studnia bez dna.', count: [1, 1], placement: 'any', event: 'well', icon: 'site_well' },
  { id: 'wreck', name: 'Wrak Podniebnej Barki', desc: 'Statek, który nie pływał po wodzie.', count: [2, 2], placement: 'any', event: 'wreck', icon: 'site_wreck' },
  { id: 'exiles', name: 'Obóz Wygnańców', desc: 'Ogień bez dymu.', count: [2, 2], placement: 'any', event: 'exiles', icon: 'site_exiles' },
  { id: 'grove', name: 'Szepczący Krąg', desc: 'Krąg ogromnych grzybów.', count: [1, 1], placement: 'any', event: 'grove', icon: 'site_grove' },
  { id: 'harpstone', name: 'Śpiewający Kamień', desc: 'Kamień, który gra na wietrze.', count: [1, 1], placement: 'any', event: 'harpstone', icon: 'site_harpstone' },
  { id: 'tomb', name: 'Szklany Grobowiec', desc: 'Przezroczysta trumna.', count: [1, 1], placement: 'glass', event: 'tomb', icon: 'site_tomb' },
  { id: 'eye', name: 'Oko Głębi', desc: 'Kamienne oko na krawędzi głębi.', count: [1, 1], placement: 'far', event: 'eye', icon: 'site_eye' },
  { id: 'spring', name: 'Źródło Esencji', desc: 'Bije z niego zimne światło. Daje Esencję temu, kto je trzyma.', count: [2, 3], placement: 'any', icon: 'site_spring' },
  { id: 'bell', name: 'Zatopiony Dzwon', desc: 'Ogromny dzwon wrośnięty w brzeg.', count: [1, 1], placement: 'coast', event: 'bell', icon: 'site_bell' },
  { id: 'observatory', name: 'Wieża Gwiazd', desc: 'Strzaskana wieża, z której ktoś kiedyś liczył gwiazdy.', count: [1, 1], placement: 'any', event: 'observatory', icon: 'site_observatory' },
  { id: 'bones', name: 'Kości Lewiatana', desc: 'Żebra wielkie jak wieże.', count: [1, 1], placement: 'coast', event: 'bones', icon: 'site_bones' },
  { id: 'drowned', name: 'Zatopiona Kaplica', desc: 'Kaplica, która wyłoniła się z mgły.', count: [0, 0], placement: 'coast', event: 'drowned', icon: 'site_drowned' },
  { id: 'ferry', name: 'Przystań Przewoźnika', desc: 'Pomost nad mgłą. Ktoś na nim czeka.', count: [1, 1], placement: 'coast', event: 'ferry', icon: 'site_ferry' },
  { id: 'clock', name: 'Zegar Przypływu', desc: 'Mosiężna tarcza wrośnięta w ziemię. Tyka.', count: [1, 1], placement: 'any', event: 'clock', icon: 'site_clock' },
  { id: 'cairn', name: 'Kurhan Pierwszych', desc: 'Kopiec z kamieni pokrytych imionami.', count: [1, 2], placement: 'any', event: 'cairn', icon: 'site_cairn' },
  { id: 'beacon', name: 'Martwa Latarnia', desc: 'Zgaszona latarnia na skraju głębi.', count: [1, 1], placement: 'coast', event: 'beacon', icon: 'site_beacon' },
  { id: 'carcass', name: 'Truchło Lewiatana', desc: 'Cielsko olbrzyma z głębi. Wciąż ciepłe.', count: [0, 0], placement: 'coast', event: 'carcass', icon: 'site_carcass' },
  { id: 'legion', name: 'Śpiący Legion', desc: 'Krąg kamiennych wojowników, strzeżony przez Strażników Głębi. Kto pokona strażników i utrzyma krąg, dla tego legion zacznie się budzić.', count: [1, 1], placement: 'far', icon: 'site_legion' },
  { id: 'nest', name: 'Gniazdo Mgławców', desc: 'Tu rodzą się drapieżniki przypływu. Można je zniszczyć.', count: [3, 3], placement: 'coast', hostileHp: 160, icon: 'site_nest' },
  { id: 'hound_den', name: 'Nora pod Korzeniami', desc: 'Wykrot starego drzewa, wydeptany i obgryziony. Tu odpoczywa sfora Ogarów Zmierzchu między łowami. Kto ją wypędzi i obejmie norę, ten oswoi szczenięta.', count: [0, 0], placement: 'wild', icon: 'site_hound_den' },
  { id: 'pasture', name: 'Pastwisko Bladorogów', desc: 'Wydeptana łąka wokół kamienia z solą. Stado bladorogów wraca tu po każdej ucieczce. Kto obejmie pastwisko i nie wybije stada, ten ma z niego mleko i wełnę.', count: [0, 0], placement: 'wild', icon: 'site_pasture' },
  { id: 'amber_nest', name: 'Bursztynowe Gniazdo', desc: 'Żwirowisko na odsłoniętej żyle bursztynu. Pod kamieniami śpią Żwirołazy i bronią każdego, kto wejdzie w krąg. Pusta żyła daje bursztyn temu, kto ją trzyma.', count: [0, 0], placement: 'wild', icon: 'site_amber_nest' },
  { id: 'glass_snare', name: 'Szklane Sidła', desc: 'Kolce zastygłego szkła, w których utknęło coś bardzo wysokiego. Szkło wokół lśni nierówno, jakby coś pod nim oddychało.', count: [0, 0], placement: 'wild', event: 'glass_snare', icon: 'site_glass_snare' },
  { id: 'troll_crag', name: 'Głazowisko', desc: 'Krąg omszałych głazów na rubieży kamiennych wyżyn, zasłany obgryzionymi kośćmi. Siedzi tu Troll Głazownik. Nie należy do nikogo, ale za mięso i zapłatę pójdzie na kilka minut z tym, kto przyjdzie małym oddziałem.', count: [0, 0], placement: 'wild', event: 'troll_crag', icon: 'site_troll_crag' },
  { id: 'treant_grove', name: 'Śpiący Gaj', desc: 'Polana na skraju starego boru. Pośrodku śpi drzewo, które nie jest drzewem. Budzi się dla tych, którzy nie niosą siekier.', count: [0, 0], placement: 'wild', event: 'treant_grove', icon: 'site_treant_grove' },
  { id: 'watchtower', name: 'Opuszczona Strażnica', desc: 'Kamienna wieża z resztkami murów, opuszczona przed wielkimi przypływami. Kto ją obsadzi wojskiem, ten trzyma okolicę: zyskuje władzę na kolejną osadę, ziemie wokół wieży i jej ostrzał. Obsadzonej wieży nie odbierze się samym staniem przy niej: najpierw trzeba ją skruszyć.', count: [0, 0], placement: 'contested', icon: 'site_watchtower' },
];

for (const d of S) if (RES[d.id]) d.resonance = RES[d.id];

export const SITES: Record<string, SiteDef> = Object.fromEntries(S.map((s) => [s.id, s]));
export const SITE_ORDER = S.map((s) => s.id);
