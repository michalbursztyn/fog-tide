import type { Faction, GameState, LogKind, Res, Site } from '../sim/types';
import { awakenTreant, hireTroll, treantAwakenBlock, trollHireBlock } from '../sim/wildlife/allies';
import { LAIR_BROKEN, LAIR_SERVING, STRIDER } from '../sim/wildlife/state';
import { BEAST_FACTION } from './factions';
import { SNARE_RULES, TREANT, TROLL } from './wildlife';
import { commandCap, commandUsed } from '../sim/specs';
import { UNITS } from './units';

/** API dostępne dla zdarzeń. Implementacja: src/sim/events.ts */
export interface EventCtx {
  state: GameState;
  player: Faction;
  site: Site | null;
  vars: Record<string, number>;
  rand(): number;
  give(res: Partial<Res>): void;
  has(res: Partial<Res>): boolean;
  flag(name: string): number;
  setFlag(name: string, v?: number): void;
  spawn(unit: string, count: number, faction: number, opts?: { bound?: boolean; radius?: number }): void;
  reveal(x: number, y: number, r: number): void;
  revealSiteType(type: string): void;
  grantDiscovery(id: string): void;
  addPop(n: number): string | null;
  tideRising(): boolean;
  /** frakcja AI o danym defId (lub null) */
  factionOf(defId: string): Faction | null;
  log(text: string, kind?: LogKind): void;
  /** oznacza miejsce jako zbadane */
  finish(): void;
  /** rozpuszcza wolne Mgławce na mapie, zwraca ich liczbę */
  dissolveBeasts(): number;
  /** zatrzymuje przypływ na podaną liczbę sekund */
  calm(seconds: number): void;
  /** odsłania okolice stolic rywali */
  revealRivals(): void;
  /** zmienia nastawienie frakcji (defId) wobec gracza */
  sway(defId: string, delta: number): void;
  /** ustala rozejm gracza z frakcją o danym indeksie */
  truce(faction: number, seconds: number): void;
  /** tworzy nowe miejsce na wybrzeżu w podanej odległości od stolicy gracza */
  addCoastSite(type: string, minDist: number, maxDist: number): boolean;
}

export interface EventChoice {
  label: string;
  hint?: string;
  can?: (c: EventCtx) => boolean;
  /** zwraca tekst wyniku pokazywany graczowi */
  run: (c: EventCtx) => string;
}

export interface EventDef {
  id: string;
  title: string;
  text: (c: EventCtx) => string;
  choices: EventChoice[];
  /** Jawna decyzja po czasie w multiplayerze; miejsca pozostają do ponownego odwiedzenia. */
  timeoutChoice?: number;
}

const E: EventDef[] = [
  {
    id: 'ruins',
    title: 'Ruiny Bezimiennych',
    text: () =>
      'Kamienne łuki porasta szron, który nie topnieje nawet w południe. Ktoś tu kiedyś mieszkał i wyszedł w pośpiechu.',
    choices: [
      {
        label: 'Przeszukać dokładnie',
        hint: 'Większy łup, ale nie wiadomo, co śpi w piwnicach.',
        run: (c) => {
          c.finish();
          const r = c.rand();
          if (r < 0.45) {
            c.give({ mat: 45, ess: 10 });
            return 'W zapadniętej spiżarni leżą obrobione kamienie i fiolki z zastygłą esencją. (+45 materiałów, +10 Esencji)';
          }
          if (r < 0.7) {
            c.give({ ess: 30 });
            return 'Pod posadzką znaleziono kryptę pełną matowych kryształów. Wciąż są ciepłe. (+30 Esencji)';
          }
          c.give({ mat: 20 });
          c.spawn('mistbeast', 2, 3, { radius: 2 });
          return 'Coś poruszyło się w ciemności piwnic. Mgła zgęstniała w kształty z pazurami. (+20 materiałów)';
        },
      },
      {
        label: 'Zabrać to, co leży na wierzchu',
        run: (c) => {
          c.finish();
          c.give({ mat: 25 });
          return 'Twoi ludzie zabierają kamień i belki, nie zaglądając głębiej. (+25 materiałów)';
        },
      },
    ],
  },
  {
    id: 'monolith',
    title: 'Śpiący Monolit',
    text: (c) =>
      c.tideRising() && c.state.tide.level > 0.34
        ? 'Monolit drży. Mgła wokół niego nie płynie już z wiatrem, tylko układa się w powolne, powtarzalne wzory. Jak oddech. Jak kalendarz.'
        : 'Czarny kamień, gładki jak woda. U jego stóp leżą muszle, choć morza tu nigdy nie było. Monolit milczy.',
    choices: [
      {
        label: 'Odczytać wzory w mgle',
        can: (c) => c.tideRising() && c.state.tide.level > 0.34,
        run: (c) => {
          c.finish();
          c.grantDiscovery('forecast');
          c.give({ ess: 20 });
          return 'Twoi uczeni spisują rytm. Od dziś wiesz, jak wysoko sięgną kolejne przypływy. (Odkrycie: Przepowiednia Przypływu, +20 Esencji)';
        },
      },
      {
        label: 'Zostawić ofiarę (10 Esencji)',
        can: (c) => c.has({ ess: 10 }),
        run: (c) => {
          c.give({ ess: -10 });
          if (c.site) c.reveal(c.site.x, c.site.y, 11);
          return 'Esencja wsiąka w kamień. Przez chwilę widzisz okolicę oczami kogoś bardzo wysokiego.';
        },
      },
      { label: 'Odejść', run: () => 'Monolit zostaje w tyle. Masz wrażenie, że na coś czeka.' },
    ],
  },
  {
    id: 'well',
    title: 'Studnia Echa',
    text: () => 'Wrzucony kamień nie wydaje żadnego dźwięku. Za to po chwili z głębi dochodzi czyjaś odpowiedź.',
    choices: [
      {
        label: 'Wrzucić 25 Esencji',
        can: (c) => c.has({ ess: 25 }),
        run: (c) => {
          c.give({ ess: -25 });
          c.finish();
          for (const t of ['ruins', 'wreck', 'harpstone', 'tomb', 'grove', 'monolith', 'exiles', 'nest']) c.revealSiteType(t);
          return 'Studnia wypluwa echo setek miejsc naraz. Twoi kartografowie nanoszą na mapę wszystko, co usłyszeli.';
        },
      },
      {
        label: 'Zawołać w głąb',
        run: (c) => {
          c.finish();
          c.revealSiteType('eye');
          return 'Głos odpowiada twoim własnym głosem: „Rdzeń leży tam, gdzie mgła jest najstarsza”. Na mapie pojawia się nowe miejsce.';
        },
      },
    ],
  },
  {
    id: 'wreck',
    title: 'Wrak Podniebnej Barki',
    text: () => 'Kadłub z drewna, którego nie znasz, wbity dziobem w ziemię. Na burcie wymalowano oczy. Ktoś kiedyś żeglował po niebie.',
    choices: [
      {
        label: 'Rozebrać na materiały',
        run: (c) => {
          c.finish();
          c.give({ mat: 70 });
          return 'Dziwne drewno jest lekkie i twarde jak kamień. (+70 materiałów)';
        },
      },
      {
        label: 'Szukać dziennika pokładowego',
        run: (c) => {
          c.finish();
          c.give({ ess: 15 });
          if (c.rand() < 0.5 && c.site) {
            c.reveal(c.site.x, c.site.y, 15);
            return 'Dziennik zawiera mapę okolicy widzianej z góry. Część znaków wciąż się zgadza. (+15 Esencji, odsłonięta okolica)';
          }
          return 'Ostatni wpis: „Mgła nie jest pogodą. Mgła jest kimś”. (+15 Esencji)';
        },
      },
    ],
  },
  {
    id: 'exiles',
    title: 'Obóz Wygnańców',
    text: () => 'Ludzie w płaszczach z rybiej skóry grzeją dłonie nad ogniem bez dymu. Mówią, że uciekli przed czymś, co rośnie.',
    choices: [
      {
        label: 'Przyjąć ich do osady',
        hint: '+4 mieszkańców, -20 żywności',
        run: (c) => {
          c.finish();
          c.give({ food: -20 });
          const where = c.addPop(4);
          if (c.vars.gift && c.player.defId !== 'kin') {
            // Grzybnia i Szklani (starsze sesje) nie wyszkolą wojowników mgły; wygnańcy dzielą się wiedzą o mgle
            c.give({ ess: 30 });
            return `Wygnańcy osiedlają się w osadzie ${where ?? ''}. Znają miejsca, w których mgła zostawia Esencję. (+30 Esencji)`;
          }
          if (c.vars.gift) {
            c.grantDiscovery('mistwalkers');
            return `Wygnańcy osiedlają się w osadzie ${where ?? ''}. Okazuje się, że chodzą po mgle bez lęku i chętnie uczą tego innych. (Odkrycie: Szkolenie mgielne)`;
          }
          return `Wygnańcy osiedlają się w osadzie ${where ?? ''}. Są milczący, ale pracowici.`;
        },
      },
      {
        label: 'Wymienić się zapasami',
        hint: '-10 materiałów, +35 żywności',
        can: (c) => c.has({ mat: 10 }),
        run: (c) => {
          c.finish();
          c.give({ mat: -10, food: 35 });
          return 'Suszone ryby za narzędzia. Uczciwa wymiana.';
        },
      },
      { label: 'Odprawić ich', run: (c) => (c.finish(), 'Wygnańcy zwijają obóz i odchodzą w mgłę.') },
    ],
  },
  {
    id: 'grove',
    title: 'Szepczący Krąg',
    text: () => 'Krąg kapeluszy wysokich jak drzewa. Powietrze drży od szeptu, który milknie, gdy podchodzisz bliżej.',
    choices: [
      {
        label: 'Usiąść i słuchać',
        run: (c) => {
          c.finish();
          c.setFlag('sporesong');
          return 'Po wielu godzinach szept zaczyna mieć rytm. Twoi uczeni twierdzą, że da się go powtórzyć. (Nowe odkrycie do zbadania)';
        },
      },
      {
        label: 'Spalić krąg',
        hint: 'Esencja z popiołów, ale Grzybnia to poczuje.',
        run: (c) => {
          c.finish();
          c.give({ ess: 35 });
          c.setFlag('burnedGrove');
          const sp = c.factionOf('spore');
          if (sp?.ai) sp.ai.attackAt = Math.min(sp.ai.attackAt, c.state.time + 20);
          c.sway('spore', -35);
          return 'Kapelusze płoną bez dymu. Gdzieś daleko coś krzyczy wieloma głosami. (+35 Esencji)';
        },
      },
    ],
  },
  {
    id: 'harpstone',
    title: 'Śpiewający Kamień',
    text: () => 'Wiatr przechodzi przez otwory w kamieniu i wydobywa z niego akord. Ziemia wokół jest popękana w równe kręgi.',
    choices: [
      {
        label: 'Spisać akord',
        run: (c) => {
          c.finish();
          c.setFlag('echo');
          c.give({ ess: 50 });
          return 'Ten dźwięk kruszy kamień, jeśli zagrać go dość głośno. Uczeni płacą za zapis akordu: +50 Esencji.';
        },
      },
      {
        label: 'Rozbić kamień',
        run: (c) => {
          c.finish();
          c.give({ ess: 40 });
          return 'Kamień pęka z westchnieniem. W środku lśni czysta esencja. (+40 Esencji)';
        },
      },
    ],
  },
  {
    id: 'tomb',
    title: 'Szklany Grobowiec',
    text: () => 'W przezroczystej trumnie śpi kolos ze szkła. Na wieku wyryto znaki Pielgrzymów.',
    choices: [
      {
        label: 'Obudzić śpiącego',
        hint: 'Nie wiadomo, komu będzie wierny.',
        run: (c) => {
          c.finish();
          if (c.rand() < 0.5) {
            c.spawn('colossus', 1, c.player.id, { radius: 1 });
            return 'Kolos otwiera oczy, patrzy na twoich ludzi i klęka. Od dziś idzie z tobą.';
          }
          c.spawn('colossus', 1, 3, { radius: 1 });
          return 'Kolos budzi się w gniewie. Szkło dzwoni, gdy rusza w twoją stronę!';
        },
      },
      {
        label: 'Odłupać kawałek szkła',
        hint: 'Cenne, ale Pielgrzymi się dowiedzą.',
        run: (c) => {
          c.finish();
          c.give({ ess: 45 });
          const g = c.factionOf('glass');
          if (g) {
            g.truce[c.player.id] = 0;
            if (g.ai) g.ai.attackAt = Math.min(g.ai.attackAt, c.state.time + 30);
          }
          c.sway('glass', -30);
          return 'Szkło śpiewa, gdy pęka. Daleko stąd Pielgrzymi przerywają modlitwę. (+45 Esencji)';
        },
      },
      {
        label: 'Oddać cześć i odejść',
        run: (c) => {
          c.finish();
          const g = c.factionOf('glass');
          if (g) c.truce(g.id, 300);
          c.sway('glass', 15);
          return 'Pielgrzymi dowiadują się o twoim szacunku. Przez jakiś czas nie podniosą na ciebie ręki.';
        },
      },
    ],
  },
  {
    id: 'eye',
    title: 'Oko Głębi',
    text: () => 'Na samej krawędzi głębi stoi kamienne oko wysokie na trzech ludzi. W źrenicy pulsuje rdzeń zimnego światła, w rytm przypływu.',
    choices: [
      {
        label: 'Zabrać Rdzeń',
        run: (c) => {
          c.finish();
          c.setFlag('relic');
          c.state.flags.relicTaken = 1;
          return 'Rdzeń jest lekki jak oddech. Twoi uczeni mogą teraz zgłębić Mowę Mgły. Gdy odchodzicie, mgła za wami unosi się wyżej niż zwykle.';
        },
      },
      { label: 'Zostawić', run: () => 'Oko patrzy, jak odchodzisz.' },
    ],
  },
  {
    id: 'tribute',
    timeoutChoice: 1,
    title: 'Poselstwo Szklanych',
    text: (c) =>
      `Trzech Pielgrzymów staje u bram. Mówią jednym głosem: „Przypływ jest święty. Złóż ofiarę ${c.vars.amount} Esencji, a ominiemy twoje ziemie”.`,
    choices: [
      {
        label: 'Zapłacić',
        can: (c) => c.has({ ess: c.vars.amount }),
        run: (c) => {
          c.give({ ess: -c.vars.amount });
          const g = c.factionOf('glass');
          if (g) c.truce(g.id, 360);
          c.sway('glass', 20);
          return 'Pielgrzymi kłaniają się i odchodzą. Na jakiś czas masz spokój z ich strony.';
        },
      },
      {
        label: 'Odmówić',
        run: (c) => {
          const g = c.factionOf('glass');
          if (g?.ai) g.ai.attackAt = Math.min(g.ai.attackAt, c.state.time + 40);
          c.sway('glass', -15);
          return '„Przypływ zabierze to, czego nie dałeś”. Pielgrzymi odchodzą bez pożegnania.';
        },
      },
    ],
  },
  {
    id: 'bell',
    title: 'Zatopiony Dzwon',
    text: (c) =>
      c.tideRising() && c.state.tide.level > 0.34
        ? 'Mgła sięga już krawędzi dzwonu. Spiż drży sam z siebie, jakby czekał na uderzenie.'
        : 'Dzwon większy niż chata, przechylony, do połowy wrośnięty w brzeg. Na spiżu ktoś wyrył fale.',
    choices: [
      {
        label: 'Uderzyć w dzwon',
        hint: 'Nie wiadomo, kto odpowie.',
        run: (c) => {
          c.finish();
          if (c.tideRising() && c.state.tide.level > 0.34) {
            const n = c.dissolveBeasts();
            c.calm(90);
            return `Dźwięk toczy się po mgle jak fala. Mgła zamiera, a ${n} Mgławców rozpada się w opary. Przypływ stoi w miejscu.`;
          }
          c.spawn('mistbeast', 3, 3, { radius: 2 });
          return 'Głuchy dźwięk niesie się nad suchą ziemią. Z głębi odpowiada wycie, a z brzegu wypełzają kształty.';
        },
      },
      {
        label: 'Odłupać spiż',
        hint: '+60 materiałów',
        run: (c) => {
          c.finish();
          c.give({ mat: 60 });
          return 'Kowale będą mieli z czego kuć przez długie tygodnie. (+60 materiałów)';
        },
      },
      { label: 'Zostawić', run: () => 'Dzwon milczy. Na razie.' },
    ],
  },
  {
    id: 'observatory',
    title: 'Wieża Gwiazd',
    text: () => 'Kręte schody prowadzą na szczyt strzaskanej wieży. Mosiężne lunety wciąż wskazują horyzont, choć szkła dawno pękły.',
    choices: [
      {
        label: 'Spojrzeć przez lunety',
        run: (c) => {
          c.finish();
          c.revealRivals();
          c.give({ ess: 15 });
          return 'Na horyzoncie widać dymy i światła obcych osad. Kartografowie nanoszą je na mapę. (+15 Esencji)';
        },
      },
      {
        label: 'Rozebrać mosiądz',
        run: (c) => {
          c.finish();
          c.give({ mat: 50 });
          return 'Mosiądz przyda się w kuźniach. (+50 materiałów)';
        },
      },
    ],
  },
  {
    id: 'bones',
    title: 'Kości Lewiatana',
    text: () => 'Żebra wysokie jak wieże wyrastają z brzegu mgły. Coś tak wielkiego nie pływało w żadnym morzu. Szpik w kościach wciąż lekko świeci.',
    choices: [
      {
        label: 'Wydobyć szpik',
        hint: 'Esencja, ale mgła może się upomnieć o swoje.',
        run: (c) => {
          c.finish();
          c.give({ ess: 45 });
          if (c.rand() < 0.5) {
            c.spawn('mistbeast', 2, 3, { radius: 2 });
            return 'Szpik spływa do dzbanów jak płynne światło. Mgła zaczyna krążyć wokół kości. (+45 Esencji)';
          }
          return 'Szpik spływa do dzbanów jak płynne światło. (+45 Esencji)';
        },
      },
      {
        label: 'Rozebrać żebra',
        run: (c) => {
          c.finish();
          c.give({ mat: 80 });
          return 'Kość jest twardsza niż kamień i lżejsza niż drewno. (+80 materiałów)';
        },
      },
      { label: 'Uszanować spoczynek', run: (c) => (c.finish(), c.give({ food: 25 }), 'Twoi ludzie zostawiają kości w spokoju. W drodze powrotnej trafiają na ławicę mgielnych ryb. (+25 żywności)') },
    ],
  },
  {
    id: 'caravan',
    timeoutChoice: 3,
    title: 'Karawana Bez Twarzy',
    text: () =>
      'Wozy ciągnięte przez ślepe łosie zatrzymują się u bram. Kupcy noszą gładkie maski bez oczu i nie mówią, skąd przybywają. Proponują wymianę.',
    choices: [
      {
        label: 'Materiały za Esencję',
        hint: '-60 materiałów, +28 Esencji',
        can: (c) => c.has({ mat: 60 }),
        run: (c) => (c.give({ mat: -60, ess: 28 }), 'Kupcy ważą każdy kamień w dłoniach, zanim go przyjmą.'),
      },
      {
        label: 'Żywność za materiały',
        hint: '-50 żywności, +45 materiałów',
        can: (c) => c.has({ food: 50 }),
        run: (c) => (c.give({ food: -50, mat: 45 }), 'Wozy odjeżdżają cięższe o worki ziarna.'),
      },
      {
        label: 'Kupić mapy',
        hint: '-15 Esencji, odsłania okolice rywali',
        can: (c) => c.has({ ess: 15 }),
        run: (c) => (c.give({ ess: -15 }), c.revealRivals(), 'Mapy są narysowane na skórze, która wciąż jest ciepła.'),
      },
      { label: 'Odprawić', run: () => 'Karawana rusza dalej bez słowa.' },
    ],
  },
  {
    id: 'plea',
    timeoutChoice: 1,
    title: 'Posłowie proszą o rozejm',
    text: (c) =>
      `Pod twoją stolicą stają posłowie frakcji ${c.state.factions[c.vars.f].name}. Mają spuszczone głowy. Proponują rozejm i w zamian oferują ${c.vars.amount} Esencji.`,
    choices: [
      {
        label: 'Przyjąć rozejm i dar',
        hint: '5 minut spokoju z ich strony',
        run: (c) => {
          c.truce(c.vars.f, 300);
          c.give({ ess: c.vars.amount });
          c.state.factions[c.vars.f].res.ess = Math.max(0, c.state.factions[c.vars.f].res.ess - c.vars.amount);
          c.sway(c.state.factions[c.vars.f].defId, 15);
          return 'Posłowie odchodzą z ulgą. Ich wojska zawracają do domów.';
        },
      },
      {
        label: 'Odprawić ich',
        hint: 'Wojna trwa dalej',
        run: (c) => {
          c.sway(c.state.factions[c.vars.f].defId, -10);
          return 'Posłowie odchodzą w milczeniu. Będą walczyć do końca.';
        },
      },
    ],
  },
  {
    id: 'pact',
    timeoutChoice: 1,
    title: 'Wróg mojego wroga',
    text: (c) =>
      `Wysłannicy frakcji ${c.state.factions[c.vars.f].name} przynoszą wieści: ${c.state.factions[c.vars.enemy].name} rosną w siłę i zagrażają wszystkim. Proponują długi rozejm, żeby każdy mógł zwrócić się przeciw wspólnemu zagrożeniu.`,
    choices: [
      {
        label: 'Przyjąć rozejm',
        hint: '10 minut spokoju z ich strony',
        run: (c) => {
          c.truce(c.vars.f, 600);
          c.sway(c.state.factions[c.vars.f].defId, 20);
          return 'Uściski dłoni są chłodne, ale granice na jakiś czas ucichną.';
        },
      },
      {
        label: 'Odmówić',
        run: (c) => {
          c.sway(c.state.factions[c.vars.f].defId, -8);
          return 'Wysłannicy odchodzą. Nie wyglądają na zaskoczonych.';
        },
      },
    ],
  },
  {
    id: 'voice',
    timeoutChoice: 1,
    title: 'Głos w Mgle',
    text: () =>
      'Gdy wielki przypływ opadł, strażnicy na brzegu zaczęli słyszeć śpiew. Melodia dochodzi z mgły i za każdym razem brzmi jak głos kogoś, kogo stracili.',
    choices: [
      {
        label: 'Odnaleźć źródło śpiewu',
        hint: 'Na mapie pojawi się nowe miejsce',
        run: (c) => {
          const ok = c.addCoastSite('drowned', 8, 26);
          return ok
            ? 'Najodważniejsi idą za głosem wzdłuż brzegu. Znajdują coś, czego wcześniej tam nie było.'
            : 'Śpiew urywa się, zanim ktokolwiek zdążył go odnaleźć.';
        },
      },
      { label: 'Zatkać uszy woskiem', run: () => 'Strażnicy pełnią służbę w milczeniu. Śpiew po kilku nocach cichnie.' },
    ],
  },
  {
    id: 'drowned',
    title: 'Zatopiona Kaplica',
    text: () =>
      'Kaplica wyłoniła się z mgły jakby nigdy jej nie opuściła. Freski na ścianach przedstawiają ludzi tańczących z mgłą. Na ołtarzu leży relikwiarz, wciąż mokry.',
    choices: [
      {
        label: 'Zabrać relikwiarz',
        hint: 'Cenny, ale ktoś go pilnuje',
        run: (c) => {
          c.finish();
          c.give({ ess: 55 });
          c.spawn('mistbeast', 3, 3, { radius: 2 });
          return 'Relikwiarz jest pełen czystej esencji. Mgła wokół kaplicy natychmiast gęstnieje w kształty. (+55 Esencji)';
        },
      },
      {
        label: 'Przerysować freski',
        run: (c) => {
          c.finish();
          for (const d of ['forecast', 'lanterns', 'nets']) {
            if (!c.player.discoveries.includes(d)) {
              c.grantDiscovery(d);
              return 'Uczeni długo studiują rysunki. Odkrywają w nich wiedzę, której szukali od dawna.';
            }
          }
          c.give({ ess: 40 });
          return 'Freski powtarzają to, co już wiesz, ale kopie sprzedadzą się dobrze. (+40 Esencji)';
        },
      },
      {
        label: 'Zapalić świecę i odejść',
        hint: 'Mgła może to zapamiętać',
        run: (c) => {
          c.finish();
          c.player.flags.beastWardUntil = c.state.time + 600;
          return 'Płomień nie gaśnie, choć mgła liże kamienie. Przez długi czas Mgławce omijają twoje osady.';
        },
      },
    ],
  },
  {
    id: 'blight',
    timeoutChoice: 1,
    title: 'Szare Kapelusze',
    text: () =>
      'Na polach przy granicy z Grzybnią wyrosły szare kapelusze. Rosną w równych rzędach, jakby ktoś je zasiał. Rolnicy boją się ich dotykać.',
    choices: [
      {
        label: 'Spalić je',
        hint: '-20 żywności, Grzybnia to poczuje',
        run: (c) => {
          c.give({ food: -20 });
          c.sway('spore', -15);
          return 'Dym z płonących kapeluszy pachnie słodko. Granica wydaje się teraz cichsza, ale jakby bardziej czujna.';
        },
      },
      {
        label: 'Zostawić w spokoju',
        hint: 'Plony spadną na kilka minut',
        run: (c) => {
          c.player.flags.blightUntil = c.state.time + 300;
          c.sway('spore', 15);
          return 'Kapelusze rosną dalej, a plony słabną. Ale na granicy panuje dziwny spokój.';
        },
      },
      {
        label: 'Zebrać je na pożywienie',
        hint: 'Ryzykowne',
        run: (c) => {
          c.give({ food: 45 });
          if (c.rand() < 0.35) {
            c.addPop(-2);
            return 'Grzyby są sycące, ale kilku mieszkańców zapada na dziwny sen, z którego się nie budzą. (+45 żywności)';
          }
          return 'Grzyby są zaskakująco smaczne. (+45 żywności)';
        },
      },
    ],
  },
  {
    id: 'ferry',
    title: 'Przystań Przewoźnika',
    text: () =>
      'Na końcu pomostu siedzi przewoźnik w szarym kapturze. Jego łódź unosi się nad mgłą, nie nad wodą. Bez słowa wyciąga dłoń po zapłatę.',
    choices: [
      {
        label: 'Zapłacić za kurs (20 Esencji)',
        hint: 'Rejs wzdłuż wybrzeża',
        can: (c) => c.has({ ess: 20 }),
        run: (c) => {
          c.finish();
          c.give({ ess: -20 });
          for (const t of ['eye', 'bones', 'bell', 'beacon', 'nest', 'drowned']) c.revealSiteType(t);
          if (c.site) c.reveal(c.site.x, c.site.y, 6);
          return 'Łódź sunie bezgłośnie wzdłuż brzegu głębi. Twoi ludzie rysują wszystko, co wyłania się z mgły: kości, dzwony, gniazda i kamienne oko.';
        },
      },
      {
        label: 'Zapytać o przypływy',
        hint: 'Przewoźnik zostanie na pomoście',
        run: (c) => {
          const n = c.state.tide.peaks.findIndex((p) => p > 0.47);
          const when = n === 0 ? 'Wielki Przypływ trwa właśnie teraz' : n === 1 ? 'Wielki Przypływ przyjdzie z następnym przypływem' : n > 1 ? `Wielki Przypływ przyjdzie za ${n} przypływy` : 'Wielki Przypływ jest jeszcze daleko';
          const deep = c.state.time > 600 ? ' Dodaje szeptem, że w głębi coś przewraca się przez sen.' : '';
          return `Przewoźnik liczy na palcach, których ma o jeden za dużo. „${when}”, mówi.${deep}`;
        },
      },
      {
        label: 'Zabrać łódź siłą',
        hint: 'Mgła nie lubi złodziei',
        run: (c) => {
          c.finish();
          c.give({ mat: 35, ess: 10 });
          c.spawn('mistbeast', 3, 3, { radius: 2 });
          return 'Przewoźnik rozpływa się, zanim ktokolwiek go dotknie. Łódź jest z rzadkiego drewna, ale mgła wokół pomostu gęstnieje w kształty z pazurami. (+35 materiałów, +10 Esencji)';
        },
      },
    ],
  },
  {
    id: 'clock',
    title: 'Zegar Przypływu',
    text: () =>
      'Z ziemi sterczy mosiężna tarcza z jedną wskazówką. Mechanizm tyka, choć nikt go nie nakręcał. Wskazówka pokazuje dokładnie, jak wysoko stoi teraz mgła.',
    choices: [
      {
        label: 'Naprawić mechanizm (40 materiałów)',
        hint: 'Zegar może na chwilę zatrzymać mgłę',
        can: (c) => c.has({ mat: 40 }),
        run: (c) => {
          c.finish();
          c.give({ mat: -40 });
          c.calm(90);
          if (!c.player.discoveries.includes('forecast')) {
            c.grantDiscovery('forecast');
            return 'Gdy ostatnia zębatka wskakuje na miejsce, wskazówka staje, a razem z nią mgła. Na tarczy widać podziałkę następnych przypływów. (Mgła stoi przez 90 s, odkrycie: Przepowiednia Przypływu)';
          }
          c.give({ ess: 30 });
          return 'Gdy ostatnia zębatka wskakuje na miejsce, wskazówka staje, a razem z nią mgła. W obudowie leżą kryształy, które napędzały mechanizm. (Mgła stoi przez 90 s, +30 Esencji)';
        },
      },
      {
        label: 'Rozebrać na części',
        run: (c) => {
          c.finish();
          c.give({ mat: 50, ess: 8 });
          return 'Mosiężne zębatki trafiają do kuźni. Przez chwilę mgła wydaje się zdezorientowana. (+50 materiałów, +8 Esencji)';
        },
      },
      { label: 'Zostawić', run: () => 'Zegar tyka dalej. Masz wrażenie, że odlicza coś innego niż czas.' },
    ],
  },
  {
    id: 'cairn',
    title: 'Kurhan Pierwszych',
    text: () =>
      'Kopiec z płaskich kamieni, na każdym wyryte imię. Najstarsze są nieczytelne. Ostatnie jest świeże, choć w okolicy nikt nie mieszka.',
    choices: [
      {
        label: 'Oddać cześć (20 żywności)',
        hint: 'Dar dla przodków',
        can: (c) => c.has({ food: 20 }),
        run: (c) => {
          c.finish();
          c.give({ food: -20 });
          const town = c.addPop(3);
          return town
            ? `Kilka dni później do osady ${town} przychodzą wędrowcy. Mówią, że przysłali ich przodkowie. (+3 mieszkańców)`
            : 'Ofiara znika z kamieni w ciągu jednej nocy.';
        },
      },
      {
        label: 'Rozkopać kurhan',
        hint: 'Groby bywają bogate. I nie zawsze puste.',
        run: (c) => {
          c.finish();
          if (c.rand() < 0.55) {
            c.give({ ess: 35, mat: 15 });
            return 'Pod kamieniami leżą brązowe ozdoby i kryształowe paciorki. (+35 Esencji, +15 materiałów)';
          }
          c.give({ ess: 15 });
          c.spawn('mistbeast', 2, 3, { radius: 2 });
          return 'Z rozkopanej komory wypełza mgła i nie chce się rozwiać. (+15 Esencji)';
        },
      },
      { label: 'Odejść w milczeniu', run: () => 'Twoi ludzie odchodzą, nie odwracając się. Nikt nie chce przeczytać ostatniego imienia.' },
    ],
  },
  {
    id: 'beacon',
    title: 'Martwa Latarnia',
    text: () =>
      'Latarnia stoi na samym skraju głębi. Soczewka wciąż jest cała, tylko nikt już nie pamięta, czym ją zapalano. Na schodach leżą łuski Mgławców, jakby coś omijało to miejsce.',
    choices: [
      {
        label: 'Rozpalić ją Esencją (30 Esencji)',
        hint: 'Światło odstrasza istoty mgły',
        can: (c) => c.has({ ess: 30 }),
        run: (c) => {
          c.finish();
          c.give({ ess: -30 });
          c.player.flags.beastWardUntil = Math.max(c.player.flags.beastWardUntil ?? 0, c.state.time + 360);
          return 'Esencja zajmuje się zimnym, białym płomieniem. Światło sięga daleko w mgłę i długo nic nie wychodzi z niej przy twoich osadach. (6 minut bez Mgławców przy osadach)';
        },
      },
      {
        label: 'Zabrać soczewkę',
        hint: 'Bez soczewki latarnia już nie zapłonie',
        run: (c) => {
          c.finish();
          if (c.site) c.site.data.dark = 1;
          if (!c.player.discoveries.includes('lanterns')) {
            c.grantDiscovery('lanterns');
            return 'Twoi rzemieślnicy rozbierają soczewkę i pojmują, jak skupić światło, które rozprasza mgłę. (Odkrycie: Latarnie)';
          }
          c.give({ ess: 35 });
          return 'Soczewka jest szlifowana z jednego kryształu. Kupcy płacą za nią sporo. (+35 Esencji)';
        },
      },
      { label: 'Odejść', run: () => 'Latarnia zostaje ciemna. Mgła wokół niej faluje, jakby czekała.' },
    ],
  },
  {
    id: 'carcass',
    title: 'Truchło Lewiatana',
    text: () =>
      'Cielsko Lewiatana leży na brzegu jak przewrócona wieża. Łuski wciąż lśnią, a gdzieś w środku coś jeszcze pulsuje światłem. Mgła krąży wokół, nie śmiejąc podejść.',
    choices: [
      {
        label: 'Wyciąć łuski',
        hint: 'Bezpiecznie',
        run: (c) => {
          c.finish();
          c.give({ mat: 90, ess: 20 });
          return 'Łuski są twarde jak żelazo i lekkie jak kora. Wozy kursują do osady przez cały dzień. (+90 materiałów, +20 Esencji)';
        },
      },
      {
        label: 'Wydobyć świecące serce',
        hint: 'Dużo Esencji, ale mgła się upomni',
        run: (c) => {
          c.finish();
          c.give({ ess: 90 });
          c.spawn('mistbeast', 3, 3, { radius: 2 });
          return 'Serce mieści się w dwóch dłoniach i bije jeszcze przez chwilę. Mgła natychmiast zbiera się w kształty z pazurami. (+90 Esencji)';
        },
      },
      { label: 'Wrócić później', run: () => 'Twoi ludzie zostawiają truchło. Ktoś inny może dotrzeć tu pierwszy.' },
    ],
  },
  {
    id: 'pilgrims',
    timeoutChoice: 1,
    title: 'Szarzy Wędrowcy',
    text: () =>
      'Pod bramą stoi kilkunastu wędrowców w szarych płaszczach. Od lat idą za przypływem i proszą o dach nad głową, dopóki mgła nie opadnie.',
    choices: [
      {
        label: 'Przyjąć ich (30 żywności)',
        hint: 'Obiecują się odwdzięczyć',
        can: (c) => c.has({ food: 30 }),
        run: (c) => {
          c.give({ food: -30 });
          c.addPop(2);
          c.setFlag('pilgrimsAt', c.state.time + 240);
          c.setFlag('pilgrimsKind', 1);
          return 'Wędrowcy śpią w stodołach i pomagają przy pracy. Dwoje z nich postanawia zostać. Reszta mówi, że wróci, gdy przyjdzie pora. (+2 mieszkańców)';
        },
      },
      { label: 'Odprawić', run: () => 'Wędrowcy kiwają głowami i znikają w mgle. Nikt nie widział, w którą stronę poszli.' },
      {
        label: 'Zabrać im dobytek',
        hint: 'Łatwy łup',
        run: (c) => {
          c.give({ ess: 25, mat: 10 });
          c.setFlag('pilgrimsAt', c.state.time + 200);
          c.setFlag('pilgrimsKind', 2);
          return 'W tobołkach są kryształy i narzędzia. Wędrowcy odchodzą bez słowa prosto w mgłę. (+25 Esencji, +10 materiałów)';
        },
      },
    ],
  },
  {
    id: 'pilgrims_gift',
    timeoutChoice: 1,
    title: 'Dar Szarych Wędrowców',
    text: () => 'Szarzy Wędrowcy wracają z mgły dokładnie tak, jak obiecali. Przynoszą dwa dary i każą wybrać jeden.',
    choices: [
      {
        label: 'Mapa źródeł',
        hint: 'Odsłania Źródła Esencji i Oko Głębi',
        run: (c) => {
          c.revealSiteType('spring');
          c.revealSiteType('eye');
          return 'Mapa jest wyszyta na płótnie nitką, która świeci w ciemności. Zaznaczono na niej źródła i kamienne oko na skraju głębi.';
        },
      },
      {
        label: 'Dzban Esencji',
        hint: '+60 Esencji',
        run: (c) => (c.give({ ess: 60 }), 'Dzban jest ciężki i zimny w dotyku. (+60 Esencji)'),
      },
    ],
  },
  {
    id: 'glass_snare',
    title: 'Szklane Sidła',
    text: (c) =>
      snareGuarded(c)
        ? 'Wysoka istota na nogach cienkich jak tyczki tkwi w kolcach zastygłego szkła. Rzuca łbem i patrzy na twoich ludzi. Szkło wokół sideł oddycha: coś pod nim czeka, aż ktoś podejdzie bliżej.'
        : 'Szkło wokół sideł zmatowiało i nikt już spod niego nie patrzy. Uwięziony Szczudlarz stoi bez ruchu, tylko jego długie rogi drżą przy każdym kroku twoich ludzi.',
    choices: [
      {
        label: 'Rozbić sidła i uwolnić Szczudlarza',
        hint: 'Wysoki zwiadowca dołączy do ciebie. Wymaga 2 wolnych punktów dowodzenia i pokonania strażników sideł.',
        can: (c) => !snareGuarded(c) && commandUsed(c.state, c.player.id) + UNITS[STRIDER].pop <= commandCap(c.state, c.player.id),
        run: (c) => {
          c.finish();
          if (c.site) c.site.data.ls = LAIR_BROKEN;
          c.spawn(STRIDER, 1, c.player.id, { radius: 1 });
          return 'Szkło pęka z dźwiękiem dzwonu. Szczudlarz prostuje nogi, obwąchuje twoich ludzi i rusza za nimi. Znad mgły widzi dalej niż ktokolwiek. (Nowa jednostka: Szczudlarz)';
        },
      },
      {
        label: 'Dobić istotę i zabrać rogi',
        hint: `+${SNARE_RULES.essence} Esencji. Sidła zostaną puste.`,
        can: (c) => !snareGuarded(c),
        run: (c) => {
          c.finish();
          if (c.site) c.site.data.ls = LAIR_BROKEN;
          c.give({ ess: SNARE_RULES.essence });
          return `Rogi Szczudlarza są pełne zastygłej Esencji. Mgła nad sidłami rzednie. (+${SNARE_RULES.essence} Esencji)`;
        },
      },
      {
        label: 'Zostawić na razie',
        run: (c) =>
          snareGuarded(c)
            ? 'Twoi ludzie cofają się, zanim szkło zdąży pęknąć pod ich stopami.'
            : 'Szczudlarz odprowadza twoich ludzi wzrokiem. Sidła trzymają go dalej.',
      },
    ],
  },
  {
    id: 'troll_crag',
    title: 'Głazowisko',
    text: (c) => {
      const why = c.site ? trollHireBlock(c.state, c.player.id, c.site) : null;
      if (c.site?.data.ls === LAIR_SERVING) return `Między głazami pusto, zostały tylko obgryzione kości. ${why}`;
      const about = 'Między głazami siedzi Troll Głazownik i obgryza kamień. Patrzy na twoich ludzi spod ciężkich powiek. Za mięso i zapłatę pójdzie z tobą na kilka minut i rozbije to, co mu wskażesz: bramy, mury, wieże. Nie znosi tłumu: przychodzi się do niego małym oddziałem.';
      return why ? `${about} ${why}` : about;
    },
    choices: [
      {
        label: `Nająć trolla (${TROLL.hire.food} żywności, ${TROLL.hire.mat} materiałów)`,
        hint: `Troll Głazownik służy ci przez ${TROLL.service / 60} minut i zajmuje 3 miejsca w dowodzeniu. Kruszy bramy, mury i wieże; strzały i wieże ranią go mocniej. Odchodzi, gdy skończy się czas albo żywność.`,
        can: (c) => !!c.site && !trollHireBlock(c.state, c.player.id, c.site) && c.has(TROLL.hire),
        run: (c) => {
          if (!c.site || !hireTroll(c.state, c.player.id, c.site)) return 'Troll odwraca się plecami. Dziś nikogo nie wysłucha.';
          c.give({ food: -TROLL.hire.food, mat: -TROLL.hire.mat });
          return `Troll zjada mięso z kośćmi, chowa zapłatę pod głaz i wstaje. Pójdzie z tobą przez ${TROLL.service / 60} minut. (Najęty: Troll Głazownik)`;
        },
      },
      {
        label: 'Odejść',
        run: () => 'Troll odprowadza twoich ludzi wzrokiem i wraca do obgryzania kamienia.',
      },
    ],
  },
  {
    id: 'treant_grove',
    title: 'Śpiący Gaj',
    text: (c) => {
      const why = c.site ? treantAwakenBlock(c.state, c.player.id, c.site) : null;
      const about = 'Wśród bladych pni śpi drzewo, które nie jest drzewem. W korze ma twarz starszą niż bór, a korzenie sięgają daleko pod polanę. Mówią, że gaj budzi się dla tych, którzy nie niosą siekier, a Esencja wlana w korzenie przerywa jego sen.';
      return why ? `${about} ${why}` : about;
    },
    choices: [
      {
        label: `Przebudzić drzewca (${TREANT.awaken.ess} Esencji)`,
        hint: 'Drzewiec idzie z tobą na stałe i zajmuje 3 miejsca w dowodzeniu. Zatrzymany na łące albo w borze zapuszcza korzenie: broni miejsca, bije wrogów w zasięgu korzeni i spowalnia ich. Wyrwanie korzeni do marszu trwa kilka sekund.',
        can: (c) => !!c.site && !treantAwakenBlock(c.state, c.player.id, c.site) && c.has(TREANT.awaken),
        run: (c) => {
          if (!c.site || !awakenTreant(c.state, c.player.id, c.site)) return 'Drzewo nie drgnie. Gaj śpi dalej.';
          c.give({ ess: -TREANT.awaken.ess });
          return 'Esencja wsiąka w korzenie. Kora pęka, a drzewiec powoli wyrywa się z ziemi i odwraca ku twoim ludziom. (Przebudzony: Drzewiec)';
        },
      },
      {
        label: 'Odejść',
        run: () => 'Gaj szumi za plecami twoich ludzi, choć nie wieje wiatr.',
      },
    ],
  },
];

/** Sideł pilnują Odłamniki, dopóki choć jeden żyje. */
function snareGuarded(c: EventCtx): boolean {
  const site = c.site;
  if (!site || site.data.cleared) return false;
  return c.state.units.some((u) => u.hp > 0 && u.wild?.home === site.id && u.faction === BEAST_FACTION);
}

export const EVENTS: Record<string, EventDef> = Object.fromEntries(E.map((e) => [e.id, e]));
