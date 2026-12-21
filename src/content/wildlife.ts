// Liczby życia między osadami (CRE-02). Zachowanie: sim/wildlife. Gracz widzi je w panelach legowisk
// i w opisach stworzeń; dokładne progi ucieczki i rozjuszenia są w docs/SECRETS.md.

/** Stado bladorogów i jego pastwisko. */
export const HERD = {
  /** pełne stado przy pastwisku */
  size: 4,
  /** co ile sekund przybywa jeden bladoróg, gdy przy pastwisku jest spokojnie */
  regrow: 80,
  /** po wybiciu całego stada nowe przychodzi dopiero po tym czasie */
  wipedRegrow: 300,
  /** promień wypasu wokół pastwiska */
  grazeR: 4,
  /** z tej odległości stado płoszy uzbrojony oddział */
  fleeR: 4.5,
  /** stojący w miejscu oddział płoszy stado dopiero z tej odległości */
  calmR: 2.5,
  /** z tej odległości stado płoszy ogara */
  houndFleeR: 6,
  /** po tylu sekundach ucieczki bladoróg opada z sił i biegnie wolniej */
  stamina: 5,
  /** tempo zmęczonego bladoroga */
  tiredPace: 0.75,
  /** mięso z jednego upolowanego bladoroga */
  food: 15,
  /** wypas dla tego, kto trzyma pastwisko: żywność na sekundę za każdego bladoroga przy pastwisku */
  pastureRate: 0.04,
  /** bladorogi liczone do wypasu stoją najwyżej tyle pól od pastwiska */
  pastureR: 6,
} as const;

/** Sfora Ogarów Zmierzchu i jej nora. */
export const PACK = {
  size: 3,
  /** zasięg łowów wokół nory (widoczny na mapie) */
  huntR: 13,
  /** ofiara dalej od nory niż tyle pól uchodzi pościgowi */
  chaseR: 25,
  /** w obławie ogary biegną szybciej niż zwykle */
  sprint: 1.3,
  /** ugryzienie ściganej zwierzyny jest mocniejsze niż zwykły cios ogara */
  bite: 2,
  /** krąg nory: tu sfora broni się zawsze */
  denR: 4,
  /** przerwa między łowami */
  huntEvery: [100, 150] as const,
  /** po ucieczce sfora odpoczywa w norze */
  rest: 70,
  /** samotna ofiara: żadnej własnej jednostki bliżej niż tyle pól */
  aloneR: 4,
  /** przerzedzona sfora odrasta o jednego ogara co tyle sekund spokoju */
  pups: 240,
  /** porzucona, pusta nora zasiedla się na nowo po tym czasie */
  back: 480,
  /** Psiarnia: oswojony ogar co tyle sekund */
  kennelEvery: 150,
  kennelCap: 3,
} as const;

/** Żwirołazy i Bursztynowe Gniazdo. */
export const NEST = {
  size: 4,
  /** krąg gniazda: wejście w niego budzi pełzacze */
  ringR: 4.5,
  /** dalej nie gonią */
  leash: 6.5,
  /** po tylu sekundach spokoju zakopują się znowu */
  rebury: 8,
  back: 480,
} as const;

/** Odłamniki i Szklane Sidła. */
export const SNARE_RULES = {
  size: 3,
  /** zasadzka: odległość, z której Odłamnik wyskakuje spod szkła */
  trigR: 2.2,
  leash: 5,
  /** mnożnik pierwszego ciosu po wyjściu spod szkła */
  firstStrike: 3,
  /** po tylu sekundach bez walki chowa się znowu, w innym miejscu przy sidłach */
  rehide: 10,
  /** Esencja z rogów Szczudlarza, jeśli gracz go dobije zamiast uwolnić */
  essence: 70,
} as const;

/** Omszały Tur: jeden na świecie, wraca po śmierci. */
export const AUROCHS_RULES = {
  /** rozjuszenie trwa tyle sekund od ostatniej rany */
  rage: 40,
  /** po śmierci nowy Tur przychodzi z krańca świata po tym czasie */
  respawn: 720,
  /** łup dzielony według zadanych ran (kto zadał co najmniej 20%) */
  reward: { food: 90, mat: 30 },
  /** spokojny Tur idzie wolniej niż w szarży */
  walk: 0.45,
} as const;

/** Udział w zabiciu dużej istoty, od którego należy się część łupu. */
export const SHARE_MIN = 0.2;

/** Oswojony Ogar Zmierzchu jako tropiciel (sim/wildlife/tracker). */
export const TRACKER = {
  /** węch: w tym promieniu od ogara właściciel widzi oddziały ukryte w borze i zakopane stwory */
  scent: 5,
  /** ostrzeżenie o tym samym tropie nie częściej niż co tyle sekund */
  warnEvery: 60,
  /** najmniejsza przerwa między ostrzeżeniami tropiciela */
  warnGap: 15,
} as const;

/** Troll Głazownik i Głazowisko na rubieży Kamiennej Kotliny (sim/wildlife/allies). */
export const TROLL = {
  /** zapłata za najem: troll je mięso i bierze kamieniarską zapłatę */
  hire: { food: 100, mat: 40 },
  /** czas służby w sekundach */
  service: 300,
  /** troll toleruje posłańców; tylu uzbrojonych jednej cywilizacji w kręgu bierze za napaść */
  crowd: 4,
  /** krąg Głazowiska */
  ringR: 4,
  /** dalej nie goni */
  leash: 6,
  /** rozjuszenie mija po tylu sekundach spokoju */
  calm: 20,
  /** po służbie odpoczywa przy Głazowisku, zanim da się go znów nająć */
  rest: 120,
  /** po śmierci trolla nowy przychodzi na Głazowisko po tym czasie */
  back: 900,
  /** tyle sekund przed końcem służby właściciel dostaje ostrzeżenie */
  warnAt: 30,
  /** kto zranił trolla, tego troll nie słucha przez tyle sekund */
  grudge: 300,
} as const;

/** Drzewiec i Śpiący Gaj na skraju Starego Boru (sim/wildlife/allies). */
export const TREANT = {
  /** Esencja, którą trzeba podlać korzenie, żeby drzewiec się przebudził */
  awaken: { ess: 60 },
  /** obóz drwali albo tartak tego gracza w tym promieniu od gaju zamyka mu gaj */
  cutR: 8,
  /** postój, po którym drzewiec sam zaczyna się zakorzeniać */
  settle: 3,
  /** zakorzenianie i wyrywanie korzeni trwa tyle sekund */
  root: 6,
  uproot: 5,
  /** zakorzeniony przyjmuje tylko taką część obrażeń; machiny oblężnicze ranią go w pełni */
  guard: 0.45,
  /** zasięg chwytu korzeni zakorzenionego drzewca */
  reach: 2.4,
  /** oplątanie: wrogowie w tym promieniu idą wolniej */
  tangleR: 3,
  tangle: 0.5,
  /** gaj wypuszcza kolejnego drzewca po tym czasie (półtora raza dłużej, gdy śpiącego ścięto) */
  regrow: 480,
  /** kto zranił śpiącego drzewca, tego gaj nie przyjmuje przez tyle sekund */
  wrath: 300,
  /** dziki drzewiec bije tylko tych, którzy go zranili, i uspokaja się po tylu sekundach */
  calm: 20,
} as const;
