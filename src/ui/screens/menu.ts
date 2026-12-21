// Menu główne, przerwa, wczytywanie, ustawienia i pomoc. Same widoki; akcje obsługuje ui.ts (data-act).
import { SLOTS, saveInfo, type Slot } from '../../sim/save';
import type { GameState } from '../../sim/types';
import { formatTime } from '../../sim/world';
import { sound } from '../../audio/sound';
import { SHORTCUTS } from '../hotkeys';
import { UI_SCALES, uiScale, uiSettings } from '../kit/scale';
import { esc, ico, kbd, type IconName } from '../kit/html';
import { crestHtml } from './crest';

const mi = (act: string, icon: IconName, label: string, sub = '', extra = '', cls = '') =>
  `<button class="mi${cls ? ' ' + cls : ''}" data-act="${act}"${extra}>${ico(icon, 'ico-l')}<span class="mi-tx"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span></button>`;

export function mainMenuHtml(version: string): string {
  const auto = saveInfo('auto');
  return `<div class="menu-mist" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="menu-col">
      <div class="menu-crest">${crestHtml()}<h1 class="title">Przypływ Mgły</h1><p class="tagline">Osadnictwo i wojna w świecie, który oddycha mgłą. Mgła wzbiera i opada; pod nią rodzą się rzeczy, których nikt nie rozumie.</p></div>
      <nav class="menu-list f-panel f-brass" aria-label="Menu główne">
        ${auto ? mi('continue', 'lantern', 'Kontynuuj', esc(auto.label), '', 'primary') : ''}
        ${mi('new', 'house', 'Nowa gra', 'Singleplayer: twoi Ludzie i społeczności świata', '', auto ? '' : 'primary')}
        ${mi('multiplayer', 'swords', 'Multiplayer', 'Prywatna sesja ze znajomymi przez internet')}
        ${mi('loadmenu', 'save', 'Wczytaj', 'Zapisane partie z tej przeglądarki')}
        ${mi('showcase', 'eye', 'Przegląd świata', 'Wystawa zawartości albo zwykły świat z narzędziami')}
        <div class="mi-row">${mi('settings', 'gear', 'Ustawienia', '', ' data-back="menu"')}${mi('help', 'help', 'Jak grać', '', ' data-back="menu"')}</div>
      </nav>
      <small class="build-version">${esc(version)}</small>
    </div>`;
}

const slotRow = (slot: Slot, canSave: boolean) => {
  const info = saveInfo(slot);
  const name = slot === 'auto' ? 'Autozapis' : `Miejsce ${slot}`;
  return `<div class="slot f-card"><span class="ico ico-l ico-${slot === 'auto' ? 'time' : 'save'}"></span><div class="slot-tx"><b>${name}</b><small>${info ? esc(info.label) : 'puste'}</small></div><div class="row">${canSave && slot !== 'auto' ? `<button class="btn btn-s" data-act="save" data-slot="${slot}">Zapisz</button>` : ''}${info ? `<button class="btn btn-s${canSave ? '' : ' btn-primary'}" data-act="load" data-slot="${slot}">Wczytaj</button>` : ''}</div></div>`;
};

export function loadHtml(): string {
  return `<div class="modal f-panel f-brass screen-small">
    <header class="screen-head"><div class="sh-title">${ico('save', 'ico-l')}<h1 class="title">Wczytaj grę</h1></div></header>
    <div class="slots">${SLOTS.map((slot) => slotRow(slot, false)).join('')}</div>
    <footer class="screen-foot"><span></span><button class="btn" data-act="back">Wróć</button></footer></div>`;
}

export function pauseHtml(s: GameState): string {
  return `<div class="modal f-panel f-brass screen-pause">
    <header class="screen-head"><div class="sh-title">${ico('pause', 'ico-l')}<div><h1 class="title">Przerwa</h1><p class="sub">Czas gry ${formatTime(s.time)} · świat czeka</p></div></div></header>
    <div class="pause-grid">
      <nav class="pause-main">
        <button class="btn btn-primary btn-l" data-act="resume">Wróć do gry</button>
        <button class="btn" data-act="progress" data-tip="Przebieg partii\nTwoje liczby minuta po minucie i najważniejsze wydarzenia.">${ico('scroll')}Przebieg partii</button>
        <button class="btn" data-act="settings" data-back="pause">${ico('gear')}Ustawienia</button>
        <button class="btn" data-act="help" data-back="pause">${ico('help')}Jak grać</button>
        <button class="btn btn-ghost" data-act="quit">${ico('door')}Wyjdź do menu</button>
      </nav>
      <section class="pause-saves"><div class="sec">Zapis</div>${(['1', '2', '3', 'auto'] as Slot[]).map((slot) => slotRow(slot, true)).join('')}</section>
    </div></div>`;
}

export function showcasePauseHtml(): string {
  return `<div class="modal f-panel f-brass screen-small"><header class="screen-head"><div class="sh-title">${ico('eye', 'ico-l')}<h1 class="title">Przegląd świata</h1></div></header>
    <p>Mapa przeglądu nie nadpisuje zapisów normalnej gry. Do dowolnego obszaru wrócisz przez panel pracowni.</p>
    <div class="row"><button class="btn btn-primary" data-act="resume">Wróć do przeglądu</button><button class="btn" data-act="showcase-reset">Odtwórz ten sam świat</button><button class="btn" data-act="settings" data-back="pause">Ustawienia</button><button class="btn btn-ghost" data-act="quit">Menu główne</button></div></div>`;
}

export function surrenderHtml(): string {
  return `<div class="modal f-panel f-brass screen-small"><header class="screen-head"><div class="sh-title">${ico('skull', 'ico-l')}<h1 class="title">Poddać się?</h1></div></header>
    <p>Twoje osady i budowle rozpadną się w mgle, a armia się rozproszy. Partia toczy się dalej bez ciebie. Tego nie da się cofnąć.</p>
    <div class="row"><button class="btn btn-primary" data-act="resume">Walczę dalej</button><button class="btn btn-danger" data-act="surrenderYes">Poddaję się</button></div></div>`;
}

export function settingsHtml(back: string): string {
  const ui = uiSettings();
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return `<div class="modal f-panel f-brass screen-settings">
    <header class="screen-head"><div class="sh-title">${ico('gear', 'ico-l')}<div><h1 class="title">Ustawienia</h1><p class="sub">Zapamiętywane w tej przeglądarce</p></div></div></header>
    <div class="set-row"><div><b>Wielkość interfejsu</b><small>Ramki i ikony skalują się całymi pikselami, więc pozostają ostre także przy skalowaniu systemu.</small></div>
      <div class="seg"><button class="btn btn-s${ui.scale ? '' : ' on'}" data-act="ui-scale" data-v="0" data-tip="Automatycznie\nWielkość dobrana do wysokości okna: ${pct(uiScale())} teraz.">Auto</button>${UI_SCALES.map((v) => `<button class="btn btn-s${ui.scale === v ? ' on' : ''}" data-act="ui-scale" data-v="${v}">${pct(v)}</button>`).join('')}</div></div>
    <div class="set-row"><div><b>Animacje i efekty</b><small>Ograniczone wyłączają pulsowanie, przejścia i ruch mgły w menu.</small></div>
      <div class="seg"><button class="btn btn-s${ui.calm ? '' : ' on'}" data-act="ui-calm" data-v="0">Pełne</button><button class="btn btn-s${ui.calm ? ' on' : ''}" data-act="ui-calm" data-v="1">Ograniczone</button></div></div>
    <div class="set-row"><div><b>Dźwięk</b><small>Skrót ${kbd('M')} podczas gry.</small></div>
      <div class="seg"><button class="btn btn-s${sound.muted ? '' : ' on'}" data-act="sound-set" data-v="1">Włączony</button><button class="btn btn-s${sound.muted ? ' on' : ''}" data-act="sound-set" data-v="0">Wyciszony</button></div></div>
    <footer class="screen-foot"><span class="hint">Podgląd zmian jest natychmiastowy.</span><button class="btn" data-act="${back === 'menu' ? 'back' : 'back-pause'}">Wróć</button></footer></div>`;
}

const HELP: { id: string; name: string; icon: IconName; body: (mp: boolean) => string }[] = [
  { id: 'goal', name: 'Cel i mgła', icon: 'mist', body: () => `<h4>Cel</h4><ul><li>Przetrwaj i rozwiń swoje osady. Wygrywasz, gdy pokonasz wszystkich rywali. Świat skrywa też inną drogę.</li><li>Przegrywasz, gdy upadnie twoja ostatnia osada.</li></ul>
    <h4>Mgła</h4><ul><li>Mgła regularnie wzbiera i opada. Pasek u góry pokazuje jej poziom; kreski to progi nizin i łąk.</li><li>Zalane pola nie pracują, a jednostki w mgle tracą zdrowie. Gdy mgła ustępuje, zostawia żyzny muł.</li><li>Mgła bywa różna: rodzaj zmienia zasady na jeden cykl. W Wielkim Przypływie z głębi może wynurzyć się Lewiatan.</li></ul>` },
  { id: 'eco', name: 'Gospodarka', icon: 'food', body: () => `<h4>Zapasy i ludność</h4><ul><li><b>Żywność</b> utrzymuje mieszkańców i wojsko, <b>materiały</b> idą na budowy, <b>Esencja</b> na Odkrycia i zaawansowane jednostki.</li><li>Mieszkańcy sami pracują w budynkach swojej osady. Więcej Chat to więcej ludzi; wolni mieszkańcy wzmacniają garnizon i są rekrutami Poboru.</li></ul>
    <h4>Zakłady osad</h4><ul><li>Osada ma <b>miejsca na zakłady</b>: Osada 4, Gród 6, Warownia 8 (Pola, Wyręby, Skraplacze, Sieci, Pracownia).</li><li>Zamiast kolejnej kopii <b>rozbuduj zakład</b> z jego panelu: Pola w Zagrodę, Wyrąb w Leśniczówkę, Skraplacz w Skraplarnię. Trzeci poziom ma tylko osada o pasującej specjalizacji.</li></ul>` },
  { id: 'army', name: 'Osady i wojsko', icon: 'swords', body: () => `<h4>Rozwój osad</h4><ul><li>Osada rośnie w <b>Gród</b> (z wyborem specjalizacji) i <b>Warownię</b>. Rozbudowa trwa; osada w tym czasie pracuje dalej.</li><li>Osada z <b>Koszarami</b> szkoli piechotę, strzelców, zwiadowców i osadników. Specjalne wojsko szkoli tylko osada z odpowiednim <b>zapleczem</b> przy Koszarach.</li></ul>
    <h4>Dowództwo</h4><ul><li><b>Wojsko</b> to liczba żołnierzy. <b>Dowodzenie</b> to punkty wspólne dla wojska, kolejek i załóg wież; jednostka może zajmować kilka punktów.</li><li>Panel Dowództwa ma zakładki <b>Wojska</b> (${kbd('J')}) i <b>Pobór</b> (${kbd('R')}): przegląd oddziałów oraz plan armii całego państwa z uzupełnianiem strat.</li></ul>` },
  { id: 'war', name: 'Ekspansja i walka', icon: 'tower', body: () => `<h4>Władza i ekspansja</h4><ul><li>Osadnicy zakładają nowe osady. W pełni działają te w granicach <b>władzy</b> (korona): stolica-Osada prowadzi 3 osady, Gród o jedną więcej, Warownia o dwie, a każda obsadzona <b>Strażnica</b> jeszcze jedną.</li><li>Osada ponad władzą jest placówką: pracuje słabiej, rośnie powoli, nie rozbudowuje się.</li></ul>
    <h4>Walka</h4><ul><li>Jednostki same walczą z wrogami w pobliżu. Ty wybierasz cele i postawę. Osadę przejmujesz, gdy jej garnizon spadnie do zera.</li><li>Zwykła broń zadaje murom 30% obrażeń, a wieżom połowę. Taran i machina rezonansu kruszą je w pełni.</li><li><b>Bór</b> ukrywa oddział, który nie walczy. Ze <b>wzgórz</b> strzelcy i wieże sięgają o pole dalej.</li></ul>` },
  { id: 'world', name: 'Świat i społeczności', icon: 'contacts', body: () => `<h4>Społeczności świata</h4><ul><li>W nowych partiach wszyscy gracze prowadzą Ludzi, wyróżnionych barwami i sztandarami.</li><li>Świat zamieszkują Grzybnia, Szklani Pielgrzymi, Orkowie Popielnego Kła, Krasnoludy Kamiennego Progu i Elfy Starego Boru. Każda społeczność ma własną rolę; odkryj siedzibę i otwórz <b>Kontakty</b> (${kbd('K')}).</li></ul>
    <h4>Miejsca i stworzenia</h4><ul><li>Tajemnicze miejsca zbadasz, wysyłając tam jednostkę (prawy klik). Część skutków ujawnia się dopiero po czasie.</li><li>Zbadane miejsca mocy <b>rezonują</b> dla tego, kto je trzyma. Legowiska i stada dają wybór: walka, przejęcie, wypas lub odłów.</li><li>Rytuały Mgły gracza zostały w dawnych zapisach; nowe partie ich nie mają. Pielgrzymki Szklanych zamawiasz w Kontaktach.</li></ul>
    <h4>Przegląd świata</h4><p>W menu głównym: stała wystawa wszystkich obiektów albo zwykły świat z narzędziami. Nie nadpisuje zapisów partii.</p>` },
  { id: 'keys', name: 'Sterowanie', icon: 'menu', body: (mp) => `<ul class="keys-list">
      <li>${kbd('LPM')} zaznaczanie (ramka, Shift: dodaj, dwuklik: wszystkie tego typu)</li>
      <li>${kbd('PPM')} ruch / atak / zbadaj / eskorta · ${kbd('Ctrl')}+${kbd('PPM')} lub ${kbd('F')} ruch z atakiem</li>
      <li>${kbd('WSAD')} / strzałki / środkowy przycisk: kamera · kółko: przybliżenie</li>
      ${mp ? '' : `<li>${kbd('Spacja')} pauza · ${kbd('1')} ${kbd('2')} ${kbd('3')} tempo gry (tylko singleplayer)</li>`}
      <li>${kbd('H')} stolica · ${kbd('Tab')} kolejna osada · ${kbd('Esc')} anuluj / zamknij / menu</li>
      <li>${kbd('O')} Odkrycia · ${kbd('K')} Kontakty · ${kbd('M')} dźwięk</li>
      ${SHORTCUTS.map(([k, d]) => `<li>${kbd(k)} ${esc(d)}</li>`).join('')}</ul>` },
  { id: 'mp', name: 'Multiplayer', icon: 'flag', body: () => `<ul><li>Gospodarz tworzy prywatne lobby i wysyła link zaproszenia; komputer może też działać wyłącznie jako serwer.</li><li><b>Czas biegnie dla wszystkich jednakowo.</b> Gracze nie pauzują i nie zmieniają tempa; podczas czytania decyzji i menu świat działa dalej.</li><li>Serwer zatrzymuje partię tylko technicznie: po odtworzeniu sesji, przy wstrzymaniu przez gospodarza, gdy ktoś stracił połączenie albo przy awarii. Pasek sesji pokazuje przyczynę i — gdy trzeba — przycisk gotowości do wznowienia.</li><li>Osobisty link powrotu (Menu) odzyskuje twoje miejsce w innej przeglądarce.</li></ul>` },
];

export function helpHtml(tab: string, mp: boolean): string {
  const current = HELP.find((h) => h.id === tab) ?? HELP[0];
  return `<div class="modal f-panel f-brass screen-help help">
    <header class="screen-head"><div class="sh-title">${ico('help', 'ico-l')}<h1 class="title">Jak grać</h1></div><button class="btn btn-icon close" data-act="back" data-tip="Wróć (Esc)" aria-label="Wróć">${ico('cross')}</button></header>
    <div class="help-grid"><nav class="help-nav">${HELP.map((h) => `<button class="tab-v${h.id === current.id ? ' on' : ''}" data-act="help-tab" data-v="${h.id}">${ico(h.icon)}${h.name}</button>`).join('')}</nav>
    <div class="help-body" data-help="${current.id}">${current.body(mp)}</div></div>
    <footer class="screen-foot"><span></span><button class="btn" data-act="back">Wróć</button></footer></div>`;
}
