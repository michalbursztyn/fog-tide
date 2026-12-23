import './style.css';
import { U } from './material';
import { PORY, Scena } from './scena';
import { N, POZIOMY, stworz, type Swiat } from './swiat';

const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const BIOMY = [
  { nazwa: 'Łęgi', opis: 'Brzozy, trawy po pas i rzeka z brodami. Spokojny środek mapy.', pasuje: 'ludzie, jelenie, bociany', widok: 58 },
  { nazwa: 'Stary Bór', opis: 'Gęsty, ciemny las wokół Pradębu.', pasuje: 'leszy, wilki, niedźwiedzie', widok: 60 },
  { nazwa: 'Topielisko', opis: 'Najniżej na mapie. Martwe olchy, trzciny i świecące grzyby.', pasuje: 'utopce, wiedźmy, czaple', widok: 54 },
  { nazwa: 'Wrzosowiska', opis: 'Otwarte wzgórza, wiatr i wielkie głazy ułożone jeden na drugim.', pasuje: 'koczownicy, upiory, dzikie konie', widok: 56 },
  { nazwa: 'Turnie', opis: 'Najwyższe półki, śnieg, iglice i źródło rzeki.', pasuje: 'krasnoludy, gryfy, kozice', widok: 62 },
  { nazwa: 'Popielisko', opis: 'Spalony las, bazalt i krater, który wciąż się żarzy.', pasuje: 'kultyści, ogniste stwory, kruki', widok: 58 },
  { nazwa: 'Kościska', opis: 'Jasne wapienne wąwozy i szkielet olbrzyma.', pasuje: 'ghule, sępy, szukacze relikwii', widok: 58 },
];
const canvas = $<HTMLCanvasElement>('#c'), scena = new Scena(canvas); let swiat: Swiat, seed = Number(new URLSearchParams(location.search).get('mapa')) || 1, wybrany = -1;
const L = (b: number) => { const p = swiat.znaki[b]; Object.assign(scena.cel, { x: p.x, z: p.z, widok: BIOMY[b].widok, nachyl: 0.66 }); };
function nowa(s: number): void { seed = s; swiat = stworz(s); scena.ustaw(swiat); $('#nr').textContent = `Układ ${s}`; }
$('#biomy').innerHTML = BIOMY.map((b, i) => `<button data-b="${i}">${b.nazwa}</button>`).join(''); $('#pory').innerHTML = PORY.map((p, i) => `<button data-p="${i}">${p.nazwa}</button>`).join('');
const cala = () => Object.assign(scena.cel, { x: 128, z: 117, widok: 238, nachyl: 0.86, obrot: -0.16 }); let pokazCala = false;
document.querySelectorAll<HTMLElement>('[data-b]').forEach((b) => (b.onclick = () => { pokazCala = false; L(Number(b.dataset.b)); opis(); }));
const pora = (i: number) => { scena.ustawPore(i); document.querySelectorAll<HTMLElement>('[data-p]').forEach((b) => b.classList.toggle('on', Number(b.dataset.p) === i)); };
document.querySelectorAll<HTMLElement>('[data-p]').forEach((b) => (b.onclick = () => pora(Number(b.dataset.p))));
$('#cala').onclick = () => { pokazCala = !pokazCala; if (pokazCala) cala(); else L(Math.max(0, wybrany)); opis(); }; $('#uklad').onclick = () => { nowa(seed + 1); };
$('#poziomy').onclick = () => { U.uPoz.value = U.uPoz.value ? 0 : 1; $('#poziomy').classList.toggle('on', !!U.uPoz.value); $('#legenda').hidden = !U.uPoz.value; };
const suwak = $<HTMLInputElement>('#mgla'); const mgla = (v: number) => { scena.mglaCel = v; const z = POZIOMY.filter((p) => v > p + 1.2).length; $('#mglaOpis').textContent = v < -1.2 ? 'brak' : z === 0 ? 'przy ziemi' : z === 1 ? 'zalewa dno' : z === 5 ? 'zalewa wszystko' : `zalewa ${z} poziomy`; }; suwak.oninput = () => mgla(Number(suwak.value));
function opis(): void { const b = swiat.biomAt(scena.cel.x, scena.cel.z), k = pokazCala ? -2 : b; if (k === wybrany) return; if (k >= 0) wybrany = k; document.querySelectorAll<HTMLElement>('[data-b]').forEach((e) => e.classList.toggle('on', Number(e.dataset.b) === k)); $('#cala').classList.toggle('on', pokazCala); const q = BIOMY[b]; $('#nazwa').textContent = pokazCala ? 'Cała mapa' : q.nazwa; $('#co').textContent = pokazCala ? 'Siedem biomów na pięciu poziomach.' : q.opis; $('#pasuje').textContent = pokazCala ? '' : `Pasują tu: ${q.pasuje}`; }

let ciag: null | { x: number; y: number; b: number } = null; const kl = new Set<string>(), gr = (v: number) => Math.min(N - 6, Math.max(6, v));
const przesun = (dx: number, dy: number) => { const c = scena.cel, s = Math.sin(scena.jest.obrot), k = Math.cos(scena.jest.obrot), d = dy / Math.sin(scena.jest.nachyl); c.x = gr(c.x + dx * k + d * s); c.z = gr(c.z - dx * s + d * k); if (pokazCala) pokazCala = false; };
canvas.oncontextmenu = (e) => e.preventDefault(); canvas.onpointerdown = (e) => { canvas.setPointerCapture(e.pointerId); ciag = { x: e.clientX, y: e.clientY, b: e.button }; canvas.classList.add('ciag'); };
canvas.onpointermove = (e) => { if (!ciag) return; const dx = e.clientX - ciag.x, dy = e.clientY - ciag.y; ciag.x = e.clientX; ciag.y = e.clientY; if (ciag.b === 2) { scena.cel.obrot -= dx * 0.005; scena.cel.nachyl = Math.min(1.25, Math.max(0.42, scena.cel.nachyl + dy * 0.003)); } else przesun(-dx * scena.skalaEkranu, -dy * scena.skalaEkranu); };
canvas.onpointerup = canvas.onpointercancel = () => { ciag = null; canvas.classList.remove('ciag'); }; canvas.addEventListener('wheel', (e) => { e.preventDefault(); const w0 = scena.cel.widok, w1 = Math.min(270, Math.max(20, w0 * Math.exp(e.deltaY * 0.0011))), k = (1 - w1 / w0) * scena.skalaEkranu * (w0 / scena.jest.widok); scena.cel.widok = w1; if (w1 < w0) { const r = canvas.getBoundingClientRect(); przesun((e.clientX - r.left - r.width / 2) * k, (e.clientY - r.top - r.height / 2) * k); if (w1 < 150 && scena.cel.nachyl > 0.8) scena.cel.nachyl = 0.66; } }, { passive: false });
addEventListener('keydown', (e) => { if (e.repeat) return; kl.add(e.code); if (e.code === 'KeyH') document.body.classList.toggle('czysto'); const n = Number(e.key); if (n >= 1 && n <= 7) { pokazCala = false; L(n - 1); } }); addEventListener('keyup', (e) => kl.delete(e.code)); addEventListener('blur', () => kl.clear());

nowa(seed); pora(1); L(0); mgla(-0.5); suwak.value = '-0.5'; scena.skocz(); opis(); $('#laduje').remove();
let ost = performance.now(), fa = 0, fn = 0;
function petla(t: number): void {
  const dt = Math.min(0.1, (t - ost) / 1000); ost = t; const v = scena.jest.widok * 0.85 * dt, s = (a: string, b: string) => (kl.has(a) || kl.has(b) ? 1 : 0), mx = s('KeyD', 'ArrowRight') - s('KeyA', 'ArrowLeft'), my = s('KeyS', 'ArrowDown') - s('KeyW', 'ArrowUp'); if (mx || my) przesun(mx * v, my * v); scena.cel.obrot += (s('KeyQ', 'KeyQ') - s('KeyE', 'KeyE')) * dt * 1.3;
  scena.klatka(dt); opis(); fa += dt; fn++; if (fa > 1) { $('#fps').textContent = `${Math.round(fn / fa)} kl./s`; fa = fn = 0; } requestAnimationFrame(petla);
}
requestAnimationFrame(petla);
Object.assign(window, { mapa: { scena, U, get swiat() { return swiat; }, nowa, pora, mgla, idz: (x: number, z: number, widok = 60, obrot = -0.5, nachyl = 0.68) => { Object.assign(scena.cel, { x, z, widok, obrot, nachyl }); scena.skocz(); }, biom: (b: number) => { L(b); scena.skocz(); } } });
