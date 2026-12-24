// Połączenie dwóch przeglądarek bez serwera gry. Zaproszenie i odpowiedź to krótkie kody, które gracze przesyłają
// sobie dowolnym komunikatorem; potem wszystko leci prosto od jednego komputera do drugiego.

/** Publiczne serwery mówią komputerowi tylko, pod jakim adresem widać go z internetu. Przebiegu gry nie widzą. */
const STUN: RTCConfiguration = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };
const doB64 = (t: string): string => btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const zB64 = (t: string): string => atob(t.replace(/-/g, '+').replace(/_/g, '/'));

/** Kod zaczyna się od M (zaproszenie) albo O (odpowiedź), żeby nie dało się ich pomylić. */
type Znak = 'M' | 'O';
interface Opis { ufrag: string; haslo: string; odcisk: string; adresy: { typ: 'host' | 'srflx'; ip: string; port: number }[] }

function koduj(sdp: string, znak: Znak): string {
  const jeden = (re: RegExp) => re.exec(sdp)?.[1] ?? '', adresy: string[] = [];
  for (const m of sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)/gim)) { const a = `${m[3][0]}${m[1]},${m[2]}`; if (!adresy.includes(a)) adresy.push(a); }
  const odcisk = String.fromCharCode(...jeden(/^a=fingerprint:sha-256 (\S+)/m).split(':').map((h) => parseInt(h, 16)));
  return `${znak}1.${doB64([jeden(/^a=ice-ufrag:(\S+)/m), jeden(/^a=ice-pwd:(\S+)/m), doB64(odcisk), ...adresy.slice(0, 6)].join('|'))}`;
}
/** Szuka kodu w całej wklejonej wiadomości; nie trzeba zaznaczać dokładnie. */
export function znajdzKod(tekst: string): { znak: Znak; opis: Opis } | null {
  const m = /([MO])1\.([\w-]{60,})/.exec(tekst.replace(/\s+/g, ' '));
  if (!m) return null;
  try {
    const [ufrag, haslo, odcisk, ...reszta] = zB64(m[2]).split('|'), hex = [...zB64(odcisk)].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase()).join(':');
    if (!/^[\w+/]{4,}$/.test(ufrag) || !/^[\w+/]{22,}$/.test(haslo) || hex.length !== 95) return null;
    const adresy = reszta.flatMap((a) => { const q = /^([hs])([\w.:-]+),(\d{1,5})$/.exec(a); return q ? [{ typ: q[1] === 'h' ? 'host' as const : 'srflx' as const, ip: q[2], port: Number(q[3]) }] : []; });
    return { znak: m[1] as Znak, opis: { ufrag, haslo, odcisk: hex, adresy } };
  } catch { return null; }
}
const kandydaci = (o: Opis): string[] => o.adresy.map((a, i) => `candidate:${i + 1} 1 udp ${(a.typ === 'host' ? 2122260223 : 1686052607) - i * 256} ${a.ip} ${a.port} typ ${a.typ}${a.typ === 'srflx' ? ' raddr 0.0.0.0 rport 0' : ''}`);
const sdp = (o: Opis, rola: 'actpass' | 'active'): string => ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', ...kandydaci(o).map((k) => `a=${k}`), `a=ice-ufrag:${o.ufrag}`, `a=ice-pwd:${o.haslo}`, `a=fingerprint:sha-256 ${o.odcisk}`, `a=setup:${rola}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', ''].join('\r\n');

export class Lacze {
  private readonly pc = new RTCPeerConnection(STUN);
  private readonly dc = this.pc.createDataChannel('gra', { negotiated: true, id: 0 });
  private puka = 0;
  private bylo = false;
  private zamkniete = false;
  naTekst: (t: string) => void = () => {};
  naOtwarcie: () => void = () => {};
  /** Połączenie padło; `bylo` mówi, czy przedtem działało. */
  naKoniec: (bylo: boolean) => void = () => {};

  private constructor() {
    this.dc.onopen = () => { this.bylo = true; clearInterval(this.puka); this.naOtwarcie(); };
    this.dc.onmessage = (e) => { if (typeof e.data === 'string') this.naTekst(e.data); };
    this.dc.onclose = () => this.padlo();
    // Zapraszany zaczyna pukać, zanim gospodarz wklei odpowiedź, więc jego pierwsze „failed” jeszcze nic nie znaczy
    this.pc.onconnectionstatechange = () => { if (this.pc.connectionState === 'failed' && (this.bylo || !this.puka)) this.padlo(); };
  }
  private padlo(): void { if (this.zamkniete) return; const { bylo } = this; this.zamknij(); this.naKoniec(bylo); }

  /** Czeka, aż przeglądarka pozna swoje adresy, ale nie w nieskończoność. */
  private adresy(): Promise<void> {
    return new Promise((ok) => {
      if (this.pc.iceGatheringState === 'complete') { ok(); return; }
      const t = setTimeout(ok, 4000);
      this.pc.onicegatheringstatechange = () => { if (this.pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } };
    });
  }
  static async zapros(): Promise<{ lacze: Lacze; kod: string }> {
    const l = new Lacze();
    await l.pc.setLocalDescription(await l.pc.createOffer()); await l.adresy();
    return { lacze: l, kod: koduj(l.pc.localDescription!.sdp, 'M') };
  }
  static async odpowiedz(o: Opis): Promise<{ lacze: Lacze; kod: string }> {
    const l = new Lacze();
    await l.pc.setRemoteDescription({ type: 'offer', sdp: sdp(o, 'actpass') });
    await l.pc.setLocalDescription(await l.pc.createAnswer()); await l.adresy();
    // Odpowiedź wędruje przez komunikator, a przeglądarka po kilkunastu sekundach przestaje próbować. Ponowne podanie
    // adresów każe jej pukać dalej i trzyma otwartą drogę przez router, aż gospodarz wklei kod.
    l.puka = window.setInterval(() => { for (const candidate of kandydaci(o)) l.pc.addIceCandidate({ candidate, sdpMid: '0' }).catch(() => {}); }, 4000);
    return { lacze: l, kod: koduj(l.pc.localDescription!.sdp, 'O') };
  }
  async przyjmij(o: Opis): Promise<void> { await this.pc.setRemoteDescription({ type: 'answer', sdp: sdp(o, 'active') }); }

  wyslij(t: string): void { if (this.dc.readyState === 'open') this.dc.send(t); }
  get otwarte(): boolean { return this.dc.readyState === 'open'; }
  zamknij(): void { this.zamkniete = true; clearInterval(this.puka); this.dc.close(); this.pc.close(); }
  /** Do sprawdzania: ile razy ta strona zapukała do drugiej. */
  async pukniec(): Promise<number> { let n = 0; (await this.pc.getStats()).forEach((s) => { if (s.type === 'candidate-pair') n += (s as { requestsSent?: number }).requestsSent ?? 0; }); return n; }
}
