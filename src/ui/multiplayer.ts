// Multiplayer w interfejsie: tworzenie i dołączanie, lobby, panel samego serwera, menu sesji i pasek stanu.
// W sesji czasem steruje serwer: gracze nie pauzują i nie zmieniają tempa. Pasek stanu pokazuje tylko
// techniczne zatrzymanie (odtworzenie, wstrzymanie, rozłączenie, awaria) z przyczyną i — gdy serwer
// tego wymaga — potwierdzeniem gotowości do wznowienia.
import { PLAYER_COLORS } from '../content/players';
import { game } from '../game';
import { network, type LobbyStatus } from '../net/client';
import type Phaser from 'phaser';
import { FACTIONS } from '../content/factions';
import { isPlayerRace, RACES } from '../content/races';
import { raceCardsHtml } from './races';
import { claimModal, modalOpen, releaseModal, setModalElement } from './modal';
import { esc, ico } from './kit/html';
import { copySummary } from './summary';

type SeatInfo = { race?: string; culture?: string };
/** rasa miejsca; starsza sesja może mieć człowieka grającego Grzybnią lub Szklanymi */
const seatLabel = (s: SeatInfo) => (isPlayerRace(s.race) ? { name: RACES[s.race].name, css: RACES[s.race].css } : s.culture && FACTIONS[s.culture] ? { name: `${FACTIONS[s.culture].name} (sesja sprzed ras)`, css: FACTIONS[s.culture].css } : { name: RACES.humans.name, css: RACES.humans.css });

const clock = (ms: number) => { const t = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

/** opis technicznego zatrzymania dla paska i panelu serwera */
function holdText(l: LobbyStatus): { title: string; text: string; resume: boolean } | null {
  if (!l.started || !l.paused) return null;
  const away = l.seats.filter((s) => s.alive && !s.connected).map((s) => s.name);
  switch (l.hold) {
    case 'disconnect': return { title: 'Czekamy na gracza', text: `${away.length ? esc(away.join(', ')) : 'Gracz'} stracił połączenie. Partia ruszy sama po jego powrocie albo po ${clock((l.holdUntil ?? 0) - Date.now())}.`, resume: false };
    case 'pause': return { title: 'Krótka przerwa', text: `Wznowienie za ${clock((l.holdUntil ?? 0) - Date.now())}.`, resume: false };
    case 'suspended': return { title: 'Sesja wstrzymana', text: 'Gospodarz wstrzymał i zapisał partię. Ruszy, gdy wszyscy połączeni gracze potwierdzą gotowość.', resume: true };
    case 'error': return { title: 'Symulacja zatrzymana', text: 'Serwer bezpiecznie zatrzymał partię po błędzie. Gospodarz powinien zapisać sesję i sprawdzić log serwera.', resume: true };
    default: return { title: 'Sesja odtworzona', text: 'Partia wczytana z zapisu. Ruszy, gdy wszyscy połączeni gracze potwierdzą gotowość.', resume: true };
  }
}

export class MultiplayerUI {
  private overlay: HTMLDivElement | null = null;
  private bar: HTMLDivElement;
  private invitation: { id: string; token: string } | null = null;
  private lastStatus = '';

  constructor(private scene: Phaser.Scene) {
    this.bar = document.createElement('div'); this.bar.className = 'network-bar p'; document.body.append(this.bar);
    game.on('multiplayer', () => this.menu());
    game.on('session-menu', () => this.sessionMenu());
    game.on('network-error', (error) => { const el = this.overlay?.querySelector('.network-error'); if (el) el.textContent = String(error); });
    network.onStatus = () => this.status();
    network.onReturnLink = (url) => {
      this.show(`${this.head('Nowy link powrotu gracza', 'flag')}<p>Wyślij go tylko właścicielowi tego miejsca. Poprzedni klucz powrotu został zastąpiony.</p><label class="field">Link powrotu<input readonly value="${esc(url)}"></label><div class="row"><button class="btn btn-primary" id="mp-copy-return">Kopiuj link</button><button class="btn" id="mp-return-back">Wróć do sesji</button></div>`);
      this.overlay!.dataset.session = 'true';
      this.overlay!.querySelector('#mp-copy-return')!.addEventListener('click', () => void this.copy(url));
      this.overlay!.querySelector('#mp-return-back')!.addEventListener('click', () => this.sessionMenu());
    };
    window.addEventListener('hashchange', () => this.openLink()); this.openLink();
    this.bar.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-net]'); if (!b) return;
      if (b.dataset.net === 'events') game.emit('network-events');
      if (b.dataset.net === 'resume') network.send('speed', { speed: 1 });
      if (b.dataset.net === 'offer') network.command({ kind: 'offer', id: Number(b.dataset.id), accept: b.dataset.accept === 'true' });
    });
    // odliczanie rozłączenia bez czekania na kolejny status serwera
    setInterval(() => { if (network.lobby?.paused && network.lobby.hold === 'disconnect') { this.lastBar = ''; this.status(); } }, 1000);
    this.status();
  }

  private lastBar = '';

  private head(title: string, icon: Parameters<typeof ico>[0], sub = ''): string {
    return `<header class="screen-head"><div class="sh-title">${ico(icon, 'ico-l')}<div><h1 class="title">${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div></div></header>`;
  }

  private openLink(): void {
    const match = location.hash.match(/^#(join|resume)=([a-f0-9]{16})\.([A-Za-z0-9_-]{20,80})$/);
    if (!match) return;
    history.replaceState(null, '', location.pathname);
    if (game.state) { if (!game.remote) game.save('auto'); game.quit(); }
    const c = { id: match[2], token: match[3] }; this.invitation = null;
    if (match[1] === 'resume') this.resumeSession(c); else { this.invitation = c; this.menu(); }
  }

  private resumeSession(credential: { id: string; token: string }): void {
    const cancel = () => { network.disconnect(); this.hide(); };
    this.show(`${this.head('Łączenie z sesją', 'time')}<p class="connecting" data-connection-status>Odzyskuję twoje miejsce i pobieram świat…</p><div class="row"><button class="btn" id="mp-cancel-connect">Wróć do menu</button></div>`, cancel);
    this.overlay!.dataset.connecting = 'true';
    this.overlay!.querySelector('#mp-cancel-connect')!.addEventListener('click', cancel);
    network.connect(credential);
  }

  private show(html: string, dismiss?: () => void): void {
    claimModal('network', () => this.hide(), dismiss ?? (() => { if (network.manager) network.disconnect(); this.hide(); }));
    this.overlay?.remove(); this.overlay = document.createElement('div'); this.overlay.className = 'network-overlay';
    this.overlay.innerHTML = `<div class="modal f-panel f-brass network-modal"><div class="nm-body">${html}<p class="network-error" role="alert"></p></div></div>`; document.body.append(this.overlay);
    setModalElement('network', this.overlay);
  }

  private hide(): void {
    const wasOpen = !!this.overlay;
    this.overlay?.remove(); this.overlay = null; this.lastStatus = ''; releaseModal('network');
    if (wasOpen && !game.state && !modalOpen()) game.emit('menu');
  }

  private menu(): void {
    const saved = network.readCredentials();
    this.show(`${this.head(this.invitation ? 'Dołącz do lobby' : 'Multiplayer', 'swords', 'Prywatna sesja przez internet')}
      <p>Wszyscy gracze prowadzą Ludzi i mają własne barwy oraz sztandary. Świat zamieszkują Grzybnia, Szklani, Orkowie, Krasnoludy i Elfy. Świat, przypływy i czas są wspólne: nikt nie pauzuje ani nie przyspiesza partii.</p>
      <label class="field">Twoja nazwa<input id="mp-name" maxlength="24" value="${this.invitation ? '' : 'Gospodarz'}" placeholder="Nazwa gracza" required></label>
      ${this.invitation ? '' : `<div class="network-settings"><label class="field">Miejsca dla graczy<select id="mp-size"><option>2</option><option>3</option><option>4</option></select></label><label class="field">Społeczności SI<select id="mp-ai"><option value="5">Wszystkie pięć</option><option value="4">Bez Elfów</option><option value="2">Grzybnia i Szklani</option><option value="1">Grzybnia</option><option value="0">Bez SI</option></select></label><label class="field">Trudność<select id="mp-diff"><option value="0.65">Łagodny</option><option value="0.85" selected>Normalny</option><option value="1.1">Surowy</option></select></label></div>`}
      ${this.invitation ? '' : `<div data-host-mode><label class="field">Rola tego komputera<select id="mp-hosting"><option value="player">Gram na tym komputerze</option><option value="dedicated">Ten komputer tylko jako serwer</option></select></label><p class="hint">W trybie samego serwera wszystkie miejsca są dla graczy z zaproszeniem. Pierwszy z nich może rozpocząć partię. Lokalną przeglądarkę można zamknąć; okno serwera zostaw uruchomione.</p></div>`}
      <div class="row"><button class="btn btn-primary btn-l" id="mp-create">${this.invitation ? 'Dołącz' : 'Stwórz prywatne lobby'}</button><button class="btn" id="mp-back">Wróć</button></div>
      ${saved.length ? `<div class="sec">Powrót do sesji</div><div class="row">${saved.map((c) => `<button class="btn btn-s" data-resume="${c.id}">${ico('door')}Sesja ${c.id.slice(0, 6)}</button>`).join('')}</div>` : ''}
      ${this.invitation ? '' : '<div id="mp-saved"></div>'}`);
    this.overlay!.querySelector('#mp-back')!.addEventListener('click', () => { this.invitation = null; this.hide(); });
    this.overlay!.querySelector('#mp-create')!.addEventListener('click', async () => {
      try {
        const name = (this.overlay!.querySelector('#mp-name') as HTMLInputElement).value;
        if (this.invitation) network.connect(this.invitation, name);
        else await network.create(name, Number((this.overlay!.querySelector('#mp-size') as HTMLSelectElement).value), Number((this.overlay!.querySelector('#mp-ai') as HTMLSelectElement).value), Number((this.overlay!.querySelector('#mp-diff') as HTMLSelectElement).value), (this.overlay!.querySelector('#mp-hosting') as HTMLSelectElement).value === 'dedicated');
      } catch (e) { this.overlay!.querySelector('.network-error')!.textContent = (e as Error).message; }
    });
    this.overlay!.querySelector('#mp-hosting')?.addEventListener('change', (e) => {
      const dedicated = (e.target as HTMLSelectElement).value === 'dedicated';
      const input = this.overlay!.querySelector<HTMLInputElement>('#mp-name')!;
      input.closest('label')!.style.display = dedicated ? 'none' : ''; input.required = !dedicated;
    });
    for (const b of this.overlay!.querySelectorAll<HTMLButtonElement>('[data-resume]')) b.onclick = () => this.resumeSession(saved.find((c) => c.id === b.dataset.resume)!);
    if (!this.invitation) void fetch('/api/sessions').then((r) => r.json()).then((data) => {
      const el = this.overlay?.querySelector('#mp-saved'); if (!el || !data.sessions?.length) return;
      el.innerHTML = `<details><summary class="sec">Zapisane partie (${data.sessions.length})</summary><div class="row">${data.sessions.map((s: { id: string; names: string[]; savedAt: number }) => `<button class="btn btn-s" data-recover="${s.id}">${ico('save')}${esc(s.names.join(' / '))} · ${new Date(s.savedAt).toLocaleString('pl-PL')}</button>`).join('')}</div></details>`;
      for (const b of el.querySelectorAll<HTMLButtonElement>('[data-recover]')) b.onclick = () => void fetch('/api/recover/' + b.dataset.recover, { method: 'POST' }).then((r) => r.json()).then((c) => network.connect(c)).catch((e) => game.emit('toast', e.message, 'bad'));
    }).catch(() => {});
    if (!this.invitation) void fetch('/api/connection').then((r) => {
      if (r.status !== 403) return;
      const button = this.overlay?.querySelector('#mp-create') as HTMLButtonElement | null;
      if (!button) return; button.disabled = true; button.textContent = 'Dołącz przez zaproszenie gospodarza';
      this.overlay?.querySelector('.network-settings')?.remove();
      this.overlay?.querySelector('[data-host-mode]')?.remove();
      const label = this.overlay?.querySelector('#mp-name')?.closest('label'); if (label) label.remove();
    }).catch(() => {});
  }

  private players(l: LobbyStatus, state: (s: LobbyStatus['seats'][number], i: number) => string, extra: (i: number, s: LobbyStatus['seats'][number]) => string = () => ''): string {
    return `<div class="network-players">${l.seats.map((s, i) => {
      const r = seatLabel(s); const css = PLAYER_COLORS[i] ?? r.css;
      return `<div class="np-row"><span class="pennant" style="--contact:${css}">${ico('lantern')}</span><b>${esc(s.name)}</b><span class="np-race" style="color:${css}">${esc(r.name)}</span><span class="np-state">${state(s, i)}</span>${extra(i, s)}</div>`;
    }).join('')}</div>`;
  }

  private status(): void {
    const l = network.lobby, connected = network.socket?.readyState === WebSocket.OPEN;
    document.body.classList.toggle('multiplayer-active', !!l?.started && !network.manager);
    this.bar.style.display = l?.started && !network.manager ? '' : 'none';
    if (this.overlay?.dataset.connecting && network.connectionMessage) {
      const status = this.overlay.querySelector('[data-connection-status]'); if (status) status.textContent = network.connectionMessage;
      return;
    }
    if (!l) return;
    if (network.manager) { this.managerPanel(); return; }
    if (!l.started) {
      const signature = JSON.stringify(l) + network.host + network.inviteUrl; if (signature === this.lastStatus) return; this.lastStatus = signature;
      this.show(`${this.head('Prywatne lobby', 'flag', `${l.seats.length} / ${l.maxPlayers} graczy · ${l.aiCount} społeczności SI`)}
        ${this.players(l, (s) => `<span class="${s.connected ? 'ok' : 'warn'}">${s.connected ? 'połączony' : 'rozłączony'}</span> · <span class="${s.ready ? 'ok' : 'muted'}">${s.ready ? 'gotowy' : 'czeka'}</span>`)}
        <div class="sec">Twój lud</div>${raceCardsHtml(this.scene, { selected: l.seats[network.seat]?.race, attr: 'data-race', ownerColor: PLAYER_COLORS[network.seat], taken: {} })}
        ${network.host ? `<label class="field">Link zaproszenia<input id="mp-link" readonly value="${esc(network.inviteUrl)}"></label>${network.inviteUrl ? '<div class="row"><button class="btn" id="mp-copy">Kopiuj zaproszenie</button></div>' : '<p class="note bad">Tunel jest niedostępny. Sprawdź okno serwera.</p>'}` : ''}
        ${l.dedicated ? '<p class="hint">Komputer gospodarza utrzymuje tylko serwer. Pierwszy gracz rozpoczyna partię po gotowości wszystkich uczestników.</p>' : ''}
        <div class="row"><button class="btn btn-primary" id="mp-ready">${l.seats[network.seat]?.ready ? 'Cofnij gotowość' : 'Jestem gotowy'}</button>${network.host || l.dedicated && network.seat === 0 ? '<button class="btn btn-primary" id="mp-start">Rozpocznij grę</button>' : ''}<button class="btn btn-ghost" id="mp-leave">Opuść lobby</button></div>`);
      this.overlay!.querySelector('#mp-ready')!.addEventListener('click', () => { network.send('ready', { ready: !l.seats[network.seat].ready }); });
      // przycisk zajętej rasy jest wyłączony, ale o zajętości i tak rozstrzyga serwer
      for (const b of this.overlay!.querySelectorAll<HTMLButtonElement>('[data-race]')) b.onclick = () => { if (!b.disabled) network.send('race', { race: b.dataset.race }); };
      this.overlay!.querySelector('#mp-start')?.addEventListener('click', () => network.send('start'));
      this.overlay!.querySelector('#mp-copy')?.addEventListener('click', () => void this.copy(network.inviteUrl));
      this.overlay!.querySelector('#mp-leave')!.addEventListener('click', () => { network.leaveLobby(); this.hide(); });
    } else {
      if (this.overlay && !this.overlay.dataset.session) this.hide();
      const offers = game.state?.network?.offers ?? [];
      const hold = holdText(l);
      const alive = l.seats.filter((s) => s.alive && s.connected).length;
      const ready = l.vote?.speed === 1 ? l.vote.count : 0;
      const me = l.seats[network.seat];
      const html = `<span class="network-status chip ${connected ? 'good' : 'bad'}"><i class="dot"></i>${esc(me?.name ?? '')} · ${connected ? 'połączono' : esc(network.connectionMessage || 'brak połączenia')}</span>
        ${hold ? `<div class="net-hold f-plaque"><span class="ico ico-${hold.resume ? 'pause' : 'time'}"></span><span><b>${hold.title}</b> ${hold.text}</span>${hold.resume ? `<button class="btn btn-s btn-primary" data-net="resume" data-tip="${esc('Gotowość do wznowienia\nPartia rusza, gdy potwierdzą wszyscy połączeni gracze.')}">Gotowy · ${ready}/${alive}</button>` : ''}</div>` : ''}
        ${game.state?.events.length ? `<button class="btn btn-s" data-net="events">${ico('scroll')}Decyzje (${game.state.events.length})</button>` : ''}
        ${offers.map((o) => `<div class="network-offer f-card">${ico('contacts')}<span>${esc(game.state!.factions[o.from].name)}: ${o.kind === 'truce' ? 'rozejm' : o.kind === 'peace' ? 'pokój' : 'prośba o trybut'}</span><button class="btn btn-s btn-primary" data-net="offer" data-id="${o.id}" data-accept="true">Przyjmij</button><button class="btn btn-s" data-net="offer" data-id="${o.id}" data-accept="false">Odrzuć</button></div>`).join('')}`;
      if (this.lastBar !== html) { this.lastBar = html; this.bar.innerHTML = html; }
    }
  }

  private managerPanel(force = false): void {
    const l = network.lobby; if (!l) return;
    if (!force && this.overlay?.dataset.session) return;
    const hold = holdText(l);
    const signature = JSON.stringify(l) + network.inviteUrl + network.connectionMessage;
    if (!force && signature === this.lastStatus) return; this.lastStatus = signature;
    const connected = network.socket?.readyState === WebSocket.OPEN;
    this.show(`${this.head('Panel serwera', 'gear', `${l.seats.length} / ${l.maxPlayers} graczy · ${l.aiCount} społeczności SI · ${!connected ? esc(network.connectionMessage || 'Brak połączenia') : !l.started ? 'oczekiwanie na graczy' : hold ? esc(hold.title.toLowerCase()) : 'partia trwa'}`)}
      <p class="note"><strong>Ten komputer nie jest graczem.</strong> Nie ma osady ani wojska i nie zajmuje miejsca w partii.</p>
      ${hold ? `<p class="note bad">${hold.text}</p>` : ''}
      ${l.seats.length ? this.players(l, (s) => (!s.alive ? 'wyeliminowany' : s.connected ? (l.started ? '<span class="ok">połączony</span>' : s.ready ? '<span class="ok">gotowy</span>' : 'czeka') : '<span class="warn">rozłączony</span>'), (i, s) => (l.started && !s.connected ? `<button class="btn btn-s" data-return-seat="${i}">Nowy link powrotu</button>` : '')) : '<div class="network-players"><p class="hint">Nikt jeszcze nie dołączył. Otwórz zaproszenie na laptopie i przekaż je drugiemu graczowi.</p></div>'}
      ${!l.started ? `<label class="field">Link zaproszenia<input id="mp-link" readonly value="${esc(network.inviteUrl)}"></label>${network.inviteUrl ? '<div class="row"><button class="btn" id="mp-copy">Kopiuj zaproszenie</button></div>' : '<p class="note bad">Tunel jest niedostępny. Sprawdź okno serwera.</p>'}<p class="hint">Pierwszy gracz może rozpocząć partię ze swojego urządzenia. Możesz też zrobić to tutaj, gdy przynajmniej dwóch graczy będzie połączonych i gotowych.</p><div class="row"><button class="btn btn-primary" id="mp-start" ${l.seats.length < 2 || !l.seats.every((s) => s.ready && s.connected) ? 'disabled' : ''}>Rozpocznij grę</button></div>` : '<div class="row"><button class="btn btn-primary" id="mp-save">Zapisz sesję</button><button class="btn" id="mp-suspend" data-tip="Wstrzymaj i zapisz\nTechniczne zatrzymanie do kontynuacji później. Gracze wznowią partię, potwierdzając gotowość.">Wstrzymaj i zapisz</button></div>'}
      <p class="hint">Ostatni zapis: ${l.savedAt ? new Date(l.savedAt).toLocaleString('pl-PL') : 'jeszcze brak'}. Po starcie serwer zapisuje automatycznie. Możesz zamknąć ten panel lub całą przeglądarkę; pozostaw uruchomione okno serwera i tunel.</p>
      <div class="row"><button class="btn" id="mp-panel-close">Zamknij panel · serwer działa dalej</button></div>`);
    this.overlay!.querySelector('#mp-copy')?.addEventListener('click', () => void this.copy(network.inviteUrl));
    this.overlay!.querySelector('#mp-start')?.addEventListener('click', () => network.send('start'));
    this.overlay!.querySelector('#mp-save')?.addEventListener('click', () => network.send('save'));
    this.overlay!.querySelector('#mp-suspend')?.addEventListener('click', () => network.send('suspend'));
    for (const b of this.overlay!.querySelectorAll<HTMLButtonElement>('[data-return-seat]')) b.onclick = () => network.send('return-link', { seat: Number(b.dataset.returnSeat) });
    this.overlay!.querySelector('#mp-panel-close')!.addEventListener('click', () => { network.disconnect(); this.hide(); });
  }

  /** jedno menu sesji (Menu / Esc): gracze, zapis, link powrotu, ustawienia, pomoc, wyjście; świat działa dalej */
  private sessionMenu(): void {
    if (network.manager) { this.managerPanel(true); return; }
    const l = network.lobby, c = network.resumeCredential;
    if (!l || !c) return;
    const returnUrl = `${location.origin}/#resume=${c.id}.${c.token}`;
    const canSurrender = !!game.state && !game.state.outcome && !!game.state.factions[0]?.alive;
    this.show(`${this.head('Sesja multiplayer', 'flag', 'Świat działa dalej, gdy to okno jest otwarte')}
      ${this.players(l, (s) => (s.alive ? (s.connected ? '<span class="ok">połączony</span>' : '<span class="warn">rozłączony</span>') : 'wyeliminowany'), (i, s) => (network.host && i > 0 && !s.connected ? `<button class="btn btn-s" data-return-seat="${i}">Nowy link powrotu</button>` : ''))}
      <div class="session-grid">
        <div class="session-col"><button class="btn btn-primary btn-l" id="mp-close">Wróć do gry</button><button class="btn" id="mp-copy-report">${ico('scroll')}Kopiuj raport rozgrywki</button><button class="btn" id="mp-settings">${ico('gear')}Ustawienia</button><button class="btn" id="mp-help">${ico('help')}Jak grać</button></div>
        <div class="session-col"><div class="sec">Twoje miejsce</div><p class="hint">Osobisty link powrotu odzyskuje twoje miejsce także w innej przeglądarce. Zachowaj go dla siebie.</p><button class="btn" id="mp-return-link">${ico('scroll')}Kopiuj mój link powrotu</button>
          ${network.host ? '<div class="sec">Zapis</div><div class="row"><button class="btn" id="mp-save">Zapisz sesję</button><button class="btn" id="mp-suspend" data-tip="Wstrzymaj i zapisz\nTechniczne zatrzymanie do kontynuacji później.">Wstrzymaj i zapisz</button></div>' : ''}
          <p class="hint">Ostatni zapis: ${l.savedAt ? new Date(l.savedAt).toLocaleString('pl-PL') : 'jeszcze brak'}</p></div>
      </div>
      <div class="row session-danger"><button class="btn btn-ghost" id="mp-exit">${ico('door')}Opuść sesję</button>${canSurrender ? '<button class="btn btn-danger" id="mp-surrender">Poddaj się</button>' : ''}</div>`);
    this.overlay!.dataset.session = 'true';
    for (const b of this.overlay!.querySelectorAll<HTMLButtonElement>('[data-return-seat]')) b.onclick = () => network.send('return-link', { seat: Number(b.dataset.returnSeat) });
    this.overlay!.querySelector('#mp-save')?.addEventListener('click', () => network.send('save'));
    this.overlay!.querySelector('#mp-suspend')?.addEventListener('click', () => network.send('suspend'));
    this.overlay!.querySelector('#mp-return-link')!.addEventListener('click', () => void this.copy(returnUrl));
    this.overlay!.querySelector('#mp-close')!.addEventListener('click', () => this.hide());
    this.overlay!.querySelector('#mp-copy-report')!.addEventListener('click', () => { if (game.state) void copySummary(game.state).then(ok=>game.emit('toast',ok?'Raport rozgrywki skopiowany':'Schowek jest niedostępny',ok?'good':'bad')); });
    this.overlay!.querySelector('#mp-settings')!.addEventListener('click', () => { this.hide(); game.emit('ui-screen', 'settings'); });
    this.overlay!.querySelector('#mp-help')!.addEventListener('click', () => { this.hide(); game.emit('ui-screen', 'help'); });
    this.overlay!.querySelector('#mp-exit')!.addEventListener('click', () => { this.hide(); game.quit(); });
    // poddanie wymaga drugiego kliknięcia: nie da się go cofnąć
    const give = this.overlay!.querySelector<HTMLButtonElement>('#mp-surrender');
    let armed = 0;
    if (give) give.onclick = () => {
      if (Date.now() > armed) { armed = Date.now() + 5000; give.textContent = 'Na pewno? Osady opustoszeją'; give.classList.add('armed'); return; }
      network.command({ kind: 'surrender', confirm: true }); this.hide();
    };
  }

  private async copy(text: string): Promise<void> {
    try { await navigator.clipboard.writeText(text); game.emit('toast', 'Skopiowano link', 'good'); }
    catch { const input = document.createElement('textarea'); input.value = text; document.body.append(input); input.select(); const ok = document.execCommand('copy'); input.remove(); game.emit('toast', ok ? 'Skopiowano link' : 'Zaznacz link i skopiuj ręcznie', ok ? 'good' : 'bad'); }
  }
}
