// Życie między osadami w interfejsie: każde spotkanie odpowiada na cztery pytania gracza.
// Co widzę (rola i stan), czego mogę spróbować, czym ryzykuję i jaki będzie skutek.
// Wyłącznie dane z widoku gracza: w multiplayerze stan legowiska to jawne `ls` i `n`.
import { UNITS } from '../content/units';
import { AUROCHS_RULES, HERD, NEST, PACK, SNARE_RULES, TRACKER, TREANT as TREANT_RULES, TROLL as TROLL_RULES } from '../content/wildlife';
import { holderOf } from '../sim/resonance';
import { coreMachineName, supplyOn } from '../sim/supply-rules';
import { mountsOn } from '../sim/herds-rules';
import { HERDS } from '../content/herds';
import type { GameState, Site, Unit } from '../sim/types';
import { rootable } from '../sim/wildlife/behavior';
import { AMBER, AUROCHS, CRAG, CRAWLER, DEN, GROVE, HOUND, isLair, LAIR_BROKEN, LAIR_EMPTY, LAIR_SERVING, LURKER, PACK_MOTHER, PALEHORN, PASTURE, SNARE, STRIDER, TREANT, TROLL } from '../sim/wildlife/state';
import { chip, esc, kv } from './kit/html';

/** rodzaj istoty: odróżnia zwierzynę, wielkie istoty, logistykę, stwory mgły, wyjątkowe spotkania i społeczności SI */
export type CreatureKind = 'wild' | 'great' | 'logistics' | 'mist' | 'boss' | 'community';

const KIND_LABEL: Record<CreatureKind, string> = {
  wild: 'Dzika zwierzyna',
  great: 'Wielka istota',
  logistics: 'Logistyka',
  mist: 'Stwór mgły',
  boss: 'Wyjątkowe spotkanie',
  community: 'Społeczność',
};

/** mały znacznik rodzaju przed opisem roli */
export function kindChip(kind: CreatureKind | undefined): string {
  return kind ? chip(KIND_LABEL[kind], `kind k-${kind}`) : '';
}

export interface WildInfo {
  kind: CreatureKind;
  role: string;
  state: string;
  label: string;
  action: string;
  instruction: string;
  detail: string;
  warning: string;
  tone: 'calm' | 'good' | 'danger';
}

const n = (v: number) => String(v).replace('.', ',');

/** Opis dzikiego stworzenia pod władzą przyrody; null dla innych jednostek. */
export function wildlifeInfo(s: GameState, u: Unit): WildInfo | null {
  const w = u.wild;
  if (!w || u.faction !== 3) return null;
  const m = w.mode;
  const name = UNITS[u.type].name;
  if (u.type === PALEHORN) {
    const state = m === 'flee' ? 'Ucieka' : m === 'home' ? 'Wraca na pastwisko' : 'Pasie się przy pastwisku';
    return { kind: 'wild', role: 'płochliwe stado', state, label: name, action: 'Zapoluj',
      instruction: mountsOn(s) ? 'Chcesz wierzchowce? Przejmij pastwisko i użyj przycisku Odłów do wybranych Stajni w panelu pastwiska. Prawy klik wojskiem na zwierzę jest polowaniem: zabija, nie oswaja.' : 'Możesz zapolować: prawy klik wojskiem. Stado ucieka przed uzbrojonymi już z kilku pól, więc lepiej zajść je szybkimi jednostkami z dwóch stron. Możesz też przejąć jego pastwisko i zostawić stado w spokoju.',
      detail: `Skutek: +${HERD.food} żywności za upolowaną sztukę. Stado odrasta, gdy przy pastwisku jest spokojnie; wybite do nogi wraca dopiero po kilku minutach. Przejęte pastwisko daje żywność za każdego bladoroga, który się przy nim pasie.${mountsOn(s) ? ' Z przejętego pastwiska możesz też odłowić bladorogi do Stajni: ujeżdżone niosą Jeźdźców na Bladorogach.' : ''}`,
      warning: 'Ryzyko: nie walczy, ale ucieka daleko. Pościg poza ziemie osad wystawia samotne jednostki na ogary.', tone: 'calm' };
  }
  if (u.type === HOUND || u.type === PACK_MOTHER) {
    const mother = u.type === PACK_MOTHER;
    const state = m === 'hunt' ? 'Poluje' : m === 'guard' ? 'Broni nory' : m === 'flee' ? 'Ucieka do nory' : m === 'home' ? 'Wraca do nory' : 'Odpoczywa przy norze';
    return { kind: 'wild', role: mother ? 'przewodniczka sfory' : 'drapieżna sfora', state, label: name, action: 'Zaatakuj',
      instruction: mother
        ? 'Możesz ją wyzwać silnym oddziałem. Bez niej sfora łamie się po pierwszej stracie.'
        : 'Możesz przepłoszyć sforę silniejszym oddziałem: ranne ogary uciekają do nory. Nora, w której nikt już nie mieszka, da się przejąć wojskiem albo granicą osady.',
      detail: mother
        ? 'Skutek: gdy padnie, ogary rozbiegają się do nory, a sfora traci odwagę na dobre.'
        : `Skutek: przejęta, pusta nora staje się Psiarnią i co ${n(PACK.kennelEvery / 60)} min daje oswojonego ogara (najwyżej ${PACK.kennelCap}).`,
      warning: mother
        ? 'Ryzyko: dopóki żyje, sfora nie ucieka z walki. Ciężko gryzie lekkie jednostki.'
        : 'Ryzyko: poluje na samotne, lekkie jednostki poza ziemiami osad. Przy norze cała sfora broni się do końca.',
      tone: m === 'hunt' || m === 'guard' ? 'danger' : 'calm' };
  }
  if (u.type === AUROCHS) {
    const foe = w.foe !== undefined ? s.factions[w.foe] : undefined;
    const rage = m === 'rage';
    return { kind: 'great', role: rage ? 'rozjuszony olbrzym' : 'spokojny olbrzym', state: rage ? `Szarżuje na: ${foe?.name ?? 'napastnika'}` : 'Pasie się i wędruje z dala od osad',
      label: rage ? `${name} · rozjuszony` : name, action: 'Zaatakuj',
      instruction: rage
        ? 'Możesz uciec poza jego wzrok i przeczekać, aż ochłonie, albo dobić go razem z innymi.'
        : 'Możesz go ominąć: nikogo nie zaczepia. Możesz też go upolować, ale to długa walka.',
      detail: `Skutek: ${AUROCHS_RULES.reward.food} żywności i ${AUROCHS_RULES.reward.mat} materiałów do podziału między tych, którzy zadali mu co najmniej piątą część ran. Po jego śmierci kolejny Tur przychodzi z krańca świata dopiero po długim czasie.`,
      warning: 'Ryzyko: zraniony szarżuje na wojsko i zabudowania cywilizacji, która go zraniła, aż ochłonie. Strzały słabo go imają.',
      tone: rage ? 'danger' : 'calm' };
  }
  if (u.type === CRAWLER) {
    const state = m === 'buried' ? 'Zakopany w żwirze' : m === 'rise' ? 'Wychodzi spod żwiru' : m === 'guard' ? 'Broni kręgu gniazda' : 'Wraca do gniazda';
    return { kind: 'wild', role: 'strażnik bursztynowego gniazda', state, label: name, action: 'Zaatakuj',
      instruction: `Możesz obejść krąg gniazda (${n(NEST.ringR)} pola): pełzacze nie gonią daleko poza niego. Możesz też wejść w krąg większym oddziałem i wybić gniazdo.`,
      detail: supplyOn(s) ? `Skutek: po wybiciu pełzaczy przejmij gniazdo i zleć wydobycie w jego panelu. Fizyczny wóz dostarczy bursztyn do osady; służy on do rdzeni ${coreMachineName(s).gen}.` : 'Skutek: gniazdo, w którym nikt nie mieszka, da się przejąć. Bursztyn daje materiały temu, kto je trzyma.',
      warning: 'Ryzyko: zakopanych nie widać, a gniazdo wstaje naraz. Pancerz słabo przyjmuje strzały.',
      tone: m === 'guard' || m === 'rise' ? 'danger' : 'calm' };
  }
  if (u.type === LURKER) {
    const state = m === 'buried' ? 'Czai się pod szkłem' : m === 'rise' ? 'Wyskakuje spod szkła' : m === 'guard' ? 'Walczy przy sidłach' : 'Chowa się z powrotem';
    return { kind: 'wild', role: 'zasadzka przy Szklanych Sidłach', state, label: name, action: 'Zaatakuj',
      instruction: 'Możesz wysłać przodem wytrzymałą jednostkę: odłamnik wyskakuje tylko przy kimś tuż obok. Po walce chowa się w innym miejscu przy sidłach.',
      detail: 'Skutek: gdy wszystkie odłamniki zginą, możesz uwolnić Szczudlarza uwięzionego w sidłach albo zabrać jego rogi.',
      warning: `Ryzyko: pierwszy cios spod szkła jest ${SNARE_RULES.firstStrike}× silniejszy od zwykłego.`,
      tone: 'danger' };
  }
  if (u.type === STRIDER) {
    return { kind: 'wild', role: 'wysoki wędrowiec', state: 'Brodzi w mgle', label: name, action: 'Zaatakuj',
      instruction: 'Możesz go ominąć.', detail: '', warning: '', tone: 'calm' };
  }
  if (u.type === TROLL) {
    const angry = m === 'guard';
    return { kind: 'great', role: 'olbrzym do wynajęcia', state: angry ? 'Rozjuszony: goni intruzów' : m === 'home' ? 'Wraca na Głazowisko' : 'Siedzi między głazami',
      label: angry ? `${name} · rozjuszony` : name, action: 'Zaatakuj',
      instruction: `Najem zleca się przy Głazowisku, nie atakiem na Trolla. Zaznacz jedną jednostkę i kliknij jego Głazowisko prawym przyciskiem, aby zbadać miejsce. Cena: ${TROLL_RULES.hire.food} żywności i ${TROLL_RULES.hire.mat} materiałów, służba ${n(TROLL_RULES.service / 60)} minut.`,
      detail: 'Skutek: najęty troll kruszy bramy, mury i wieże. Zajmuje 3 miejsca w dowodzeniu, je jak wojsko, a po służbie albo gdy zabraknie żywności wraca na Głazowisko.',
      warning: angry
        ? 'Ryzyko: bije każdego, kto wszedł w krąg tłumem albo go zranił, i goni go kilka pól od Głazowiska. Kto go zranił, temu długo nie posłuży.'
        : `Ryzyko: nie znosi tłumu. Cztery lub więcej uzbrojonych jednostek w kręgu Głazowiska (${TROLL_RULES.ringR} pola) go rozjuszy.`,
      tone: angry ? 'danger' : 'calm' };
  }
  if (u.type === TREANT) {
    const angry = m === 'guard';
    return { kind: 'great', role: 'śpiący strażnik boru', state: angry ? 'Obudzony w gniewie' : m === 'home' ? 'Wraca do gaju' : 'Śpi wrośnięty w ziemię',
      label: angry ? `${name} · w gniewie` : name, action: 'Zaatakuj',
      instruction: `Możesz go przebudzić: zbadaj Śpiący Gaj (prawy klik) i wlej ${TREANT_RULES.awaken.ess} Esencji w korzenie. Nie obudzi się przy siekierach ani dla tych, którzy walczą o wyrąb Starego Boru.`,
      detail: 'Skutek: przebudzony drzewiec idzie z tobą na stałe. Zatrzymany na łące albo w borze zapuszcza korzenie i staje się żywym umocnieniem.',
      warning: angry
        ? `Ryzyko: korzenie chwytają, biją i spowalniają każdego z wrogów w promieniu ${TREANT_RULES.tangleR} pól. Gaj długo pamięta, kto go zranił.`
        : 'Ryzyko: zraniony budzi się w gniewie. Gaj długo pamięta, kto go zranił.',
      tone: angry ? 'danger' : 'calm' };
  }
  return null;
}

const clock = (sec: number) => {
  const t = Math.max(0, Math.ceil(sec));
  return t >= 60 ? `${Math.floor(t / 60)} min ${String(t % 60).padStart(2, '0')} s` : `${t} s`;
};

/**
 * Wiersze panelu własnego stworzenia: węch ogara, czas służby trolla, stan korzeni drzewca.
 * Dane służby trolla są we flagach właściciela, które serwer wysyła tylko jemu.
 */
export function tameNote(s: GameState, u: Unit): string {
  if (u.faction !== 0) return '';
  const row = (label: string, text: string) => kv(label, text);
  if (u.type === HOUND) return row('Węch', `wyczuwa ukrytych w borze i zakopanych w promieniu ${TRACKER.scent} pól`);
  if (u.type === TROLL) {
    const fl = s.factions[0]?.flags ?? {};
    if (fl.trollId !== u.id || fl.trollUntil === undefined) return '';
    const hungry = (s.factions[0]?.res.food ?? 0) <= 0;
    return row('Służba', `${clock(fl.trollUntil - s.time)} do powrotu na Głazowisko${hungry ? ' · <b style="color:var(--bad)">bez żywności odejdzie</b>' : ''}`);
  }
  if (u.type === TREANT) {
    const m = u.wild?.mode;
    const state = m === 'rooted' ? `zakorzeniony: przyjmuje mniej ran, bije i spowalnia wrogów w promieniu ${TREANT_RULES.tangleR} pól`
      : m === 'rooting' ? 'zapuszcza korzenie' : m === 'uproot' ? 'wyrywa korzenie do marszu'
      : u.pathIdx < u.path.length ? 'w marszu: bez korzeni jest łatwiejszym celem'
      : rootable(s, u.x, u.y) ? 'zatrzymany: za chwilę zapuści korzenie' : 'tu nie zapuści korzeni (potrzebna sucha łąka, bór albo niziny)';
    return row('Korzenie', state);
  }
  return '';
}

/** liczba mieszkańców legowiska w widoku gracza */
function residents(site: Site): number {
  return site.data.n ?? 0;
}

interface LairText { sub: string; now: string; can: string; risk: string; result: string; tone: 'calm' | 'good' | 'danger' }

function lairText(s: GameState, site: Site): LairText {
  const holderName = (f: number) => s.factions[f]?.name ?? 'obcy';
  const ls = site.data.ls ?? 0, k = residents(site), holder = holderOf(site);
  const mine = holder === 0, held = holder >= 0;
  if (site.type === DEN) {
    if (ls !== LAIR_EMPTY) return { sub: 'Legowisko sfory', now: `Mieszka tu sfora: ${k} ${k === 1 ? 'ogar' : k < 5 ? 'ogary' : 'ogarów'}${site.data.mother ? ', prowadzi ją Stara Wadera' : ''}.`,
      can: 'Wybić albo przepłoszyć sforę. Dopóki ktoś w niej żyje, nory nie da się przejąć.',
      risk: `Przy norze (krąg ${PACK.denR} pól) cała sfora broni się do końca. Z nory wychodzi na łowy w promieniu ${PACK.huntR} pól.`,
      result: 'Pusta nora czeka na nowego właściciela, zanim wprowadzi się następna sfora.', tone: 'danger' };
    return { sub: held ? (mine ? 'Twoja Psiarnia' : `Psiarnia: ${holderName(holder)}`) : 'Opuszczona nora', now: held ? 'W norze wychowują się oswojone ogary.' : 'Nora jest pusta. Jeśli nikt jej nie obejmie, po kilku minutach wprowadzi się nowa sfora.',
      can: held ? (mine ? 'Trzymaj ją wojskiem albo granicą osady.' : 'Postaw przy niej wojsko, aby zbić wpływ właściciela i ją odebrać.') : 'Postaw przy niej wojsko albo obejmij ją granicą osady.',
      risk: 'Obce wojsko przy norze wstrzymuje Psiarnię.',
      result: `Psiarnia co ${n(PACK.kennelEvery / 60)} min daje oswojonego ogara (najwyżej ${PACK.kennelCap}). Ogary zajmują miejsce w dowodzeniu i jedzą jak wojsko.`, tone: mine ? 'good' : 'calm' };
  }
  if (site.type === PASTURE) {
    return { sub: mine ? 'Twoje pastwisko' : held ? `Pastwisko: ${holderName(holder)}` : 'Pastwisko dzikiego stada',
      now: ls === LAIR_EMPTY ? 'Stado wybite. Nowe przyjdzie dopiero po kilku minutach spokoju.' : `Pasie się tu stado bladorogów: ${k}.`,
      can: mountsOn(s) ? 'Przejąć pastwisko wojskiem albo granicą osady, a potem zostawić stado na wypas, odłowić bladorogi do Stajni albo polować.' : 'Przejąć pastwisko wojskiem albo granicą osady i zostawić stado w spokoju, albo polować na bladorogi.',
      risk: 'Wojsko i ogary płoszą stado. Bez spokoju przy pastwisku stado nie odrasta.',
      result: `Kto trzyma pastwisko, dostaje żywność za każdego bladoroga pasącego się przy nim (${n(Math.round(HERD.pastureRate * 60 * 10) / 10)} na minutę za sztukę). Upolowany bladoróg: +${HERD.food} żywności.${mountsOn(s) ? ` Odłów: do ${HERDS.capture.batch} sztuk na raz, para zostaje, żeby stado odrastało.` : ''}`,
      tone: mine ? 'good' : 'calm' };
  }
  if (site.type === AMBER) {
    if(supplyOn(s)) return { sub:mine?'Twoje źródło bursztynu':'Strategiczne źródło bursztynu',
      now:ls===LAIR_EMPTY?(held?'Gniazdo przejęte. Można zlecać wydobycie.':'Pełzacze wybite. Gniazdo można przejąć.'):'Żwirołazy bronią żyły bursztynu.',
      can:ls===LAIR_EMPTY?'Przejmij i utrzymaj gniazdo. W panelu wybierz osadę odbioru ładunku.':'Pokonaj strażników gniazda albo omiń ich krąg.',
      risk:'Wrogowie wstrzymują wydobycie. Utrata gniazda podczas pracy albo zniszczenie wozu oznacza utratę ładunku.',
      result:`Dostawa 2 bursztynu pozwala zamontować rdzeń ${coreMachineName(s).gen} przy Warsztacie Machin: +30% obrażeń przeciw budowlom.`,tone:mine?'good':ls===LAIR_EMPTY?'calm':'danger'};
    if (ls !== LAIR_EMPTY) return { sub: 'Gniazdo Żwirołazów', now: k ? 'W żwirze śpią pancerne pełzacze. Widać tylko kopczyki.' : 'Gniazdo wygląda na spokojne.',
      can: `Obejść krąg gniazda (${n(NEST.ringR)} pola) albo wejść w niego większym oddziałem i wybić pełzacze.`,
      risk: 'Wejście w krąg budzi całe gniazdo naraz. Pancerz słabo przyjmuje strzały.',
      result: 'Puste gniazdo da się przejąć: bursztyn daje materiały.', tone: 'danger' };
    return { sub: mine ? 'Twoje bursztynowe gniazdo' : held ? `Gniazdo: ${holderName(holder)}` : 'Opuszczone gniazdo',
      now: held ? 'Ludzie wydobywają bursztyn.' : 'Pełzacze zniknęły. Jeśli nikt nie obejmie gniazda, po kilku minutach wrócą nowe.',
      can: held ? (mine ? 'Trzymaj je wojskiem albo granicą osady.' : 'Postaw przy nim wojsko, aby je odebrać.') : 'Postaw przy nim wojsko albo obejmij je granicą osady.',
      risk: 'Obce wojsko przy gnieździe wstrzymuje wydobycie.', result: 'Bursztyn: +8 materiałów na minutę dla tego, kto trzyma gniazdo.', tone: mine ? 'good' : 'calm' };
  }
  if (site.type === SNARE) {
    if (ls === LAIR_BROKEN) return { sub: 'Rozbite sidła', now: 'Szkło jest rozbite, sidła stoją puste.', can: 'Nic więcej tu nie ma.', risk: '', result: '', tone: 'calm' };
    return { sub: 'Uwięziona istota', now: k ? 'W kolcach szkła tkwi wysoki Szczudlarz. Szkło wokół lśni nierówno.' : 'Szkło zmatowiało. Uwięziony Szczudlarz czeka.',
      can: k ? 'Podejść i pokonać to, co czai się pod szkłem. Potem zbadać sidła (prawy klik jednostką).' : 'Zbadać sidła (prawy klik jednostką): uwolnić Szczudlarza albo zabrać jego rogi.',
      risk: k ? `Odłamniki wyskakują spod szkła przy kimś tuż obok i pierwszy cios zadają ${SNARE_RULES.firstStrike}× silniejszy.` : '',
      result: `Uwolniony Szczudlarz dołącza do ciebie jako wysoki zwiadowca, który brodzi w mgle. Rogi to +${SNARE_RULES.essence} Esencji.`, tone: k ? 'danger' : 'good' };
  }
  if (site.type === CRAG) {
    if (ls === LAIR_SERVING) {
      const mine = s.factions[0]?.flags.trollCrag === site.id;
      return { sub: mine ? 'Twój troll na służbie' : 'Troll na służbie', now: 'Między głazami pusto, zostały tylko obgryzione kości.',
        can: mine ? 'Prowadź trolla na bramy, mury i wieże, zanim skończy się jego służba.' : 'Poczekać, aż skończy się jego służba, albo przyjąć go łucznikami i wieżami.',
        risk: '', result: 'Po służbie troll wraca na Głazowisko i odpoczywa, zanim znów da się go nająć.', tone: mine ? 'good' : 'calm' };
    }
    if (ls === LAIR_EMPTY) return { sub: 'Puste Głazowisko', now: 'Troll padł. Kości bieleją między głazami.',
      can: 'Nic tu teraz nie ma. Nowy troll przyjdzie, gdy w pobliżu długo będzie spokojnie.', risk: '', result: '', tone: 'calm' };
    return { sub: 'Siedziba trolla', now: 'Między głazami siedzi Troll Głazownik.',
      can: `Zaznacz jedną jednostkę i kliknij Głazowisko prawym przyciskiem (zbadaj miejsce, nie atakuj Trolla). Za ${TROLL_RULES.hire.food} żywności i ${TROLL_RULES.hire.mat} materiałów pójdzie z tobą na ${n(TROLL_RULES.service / 60)} minut.`,
      risk: `Cztery lub więcej uzbrojonych jednostek w kręgu (${TROLL_RULES.ringR} pola) rozjusza trolla. Kto go zrani, temu długo nie posłuży.`,
      result: 'Najęty troll kruszy bramy, mury i wieże i zajmuje 3 miejsca w dowodzeniu. Strzały i wieże ranią go mocniej.', tone: 'calm' };
  }
  if (site.type === GROVE) {
    if (ls === LAIR_EMPTY) return { sub: 'Pusty gaj', now: 'Drzewiec odszedł. W dole po korzeniach kiełkuje nowy pęd.',
      can: 'Czekać. Nowy drzewiec wyrośnie, gdy przy gaju będzie spokojnie.', risk: '', result: '', tone: 'calm' };
    return { sub: 'Śpiący drzewiec', now: 'Pośrodku polany śpi drzewiec wrośnięty w ziemię.',
      can: `Zbadać gaj (prawy klik) i wlać ${TREANT_RULES.awaken.ess} Esencji w korzenie. Przebudzony drzewiec pójdzie z tobą na stałe.`,
      risk: `Nie obudzi się przy siekierach: obóz drwali albo tartak w kręgu ${TREANT_RULES.cutR} pól, ani w wojnie o wyrąb Starego Boru. Zraniony budzi się w gniewie.`,
      result: 'Zatrzymany na łące albo w borze zapuszcza korzenie: przyjmuje mniej ran, bije i spowalnia wrogów obok. Machiny oblężnicze ranią go w pełni.', tone: 'calm' };
  }
  return { sub: '', now: '', can: '', risk: '', result: '', tone: 'calm' };
}

/** Legowisko w panelu lokacji: rodzaj, stan i trzy odpowiedzi; `holdLine` to stan przejmowania miejsca. */
export function lairView(s: GameState, site: Site, holdLine: string): { kind: CreatureKind; sub: string; tone: string; now: string; body: string } {
  const t = lairText(s, site);
  const guardedNow = (site.type === DEN || site.type === AMBER) && (site.data.ls ?? 0) !== LAIR_EMPTY;
  const row = (label: string, text: string) => (text ? kv(label, esc(text)) : '');
  const kind: CreatureKind = site.type === CRAG || site.type === GROVE ? 'great' : 'wild';
  return { kind, sub: t.sub, tone: t.tone, now: t.now,
    body: `<dl class="kv">${row('Możesz', t.can)}${row('Ryzyko', t.risk)}${row('Skutek', t.result)}</dl>${!guardedNow && site.type !== SNARE && holdLine ? `<p class="hint">${holdLine}</p>` : ''}` };
}

/** krótki dymek nad legowiskiem */
export function lairTip(s: GameState, site: Site, name: string): string | null {
  if (!isLair(site)) return null;
  const t = lairText(s, site);
  return `<b>${esc(name)}</b> <span class="muted">· ${esc(t.sub)}</span><br><span class="muted">${esc(t.now)}</span>`;
}
