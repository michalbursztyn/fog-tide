// Znaki doświadczonych oddziałów: nazwa i rysunek. Z tych samych kształtów powstaje proporczyk na mapie i ikona w panelu.
type Punkty = [number, number][];
const krag = (r: number, n: number, x = 0, y = 0, od = 0): Punkty => Array.from({ length: n }, (_, i) => [x + Math.cos(od + (i / n) * 6.2832) * r, y + Math.sin(od + (i / n) * 6.2832) * r]);
const promien = (a: number, r0: number, r1: number, s: number): Punkty => [[Math.cos(a - s) * r0, Math.sin(a - s) * r0], [Math.cos(a) * r1, Math.sin(a) * r1], [Math.cos(a + s) * r0, Math.sin(a + s) * r0]];
const prostokat = (x: number, y: number, w: number, h: number): Punkty => [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]];
/** Sierp: pasek czworokątów między dwoma łukami. */
const sierp = (): Punkty[] => Array.from({ length: 7 }, (_, i) => { const p = (k: number): [[number, number], [number, number]] => { const a = 0.85 + (k / 7) * 4.58, g = Math.sin((k / 7) * Math.PI) * 0.5; return [[Math.cos(a), Math.sin(a)], [Math.cos(a) * (1 - g) + 0.02, Math.sin(a) * (1 - g)]]; }, [a, b] = p(i), [c, d] = p(i + 1); return [a, c, d, b]; });
/** Każdy kształt to wypukłe wielokąty w kwadracie od -1 do 1, środek w zerze, góra w górę. */
export const ZNAKI_ODDZIALOW: { nazwa: string; ksztalt: Punkty[] }[] = [
  { nazwa: 'Oddział Słońca', ksztalt: [krag(0.5, 10), ...Array.from({ length: 8 }, (_, i) => promien((i / 8) * 6.2832, 0.58, 1, 0.3))] },
  { nazwa: 'Oddział Księżyca', ksztalt: sierp() },
  { nazwa: 'Oddział Topora', ksztalt: [prostokat(-0.3, 0, 0.22, 2), [[-0.19, 0.75], [-0.19, 0.2], [0.55, -0.2], [0.85, 0.45], [0.55, 1]]] },
  { nazwa: 'Oddział Wieży', ksztalt: [prostokat(0, -0.25, 1.1, 1.5), prostokat(0, 0.52, 1.5, 0.3), prostokat(-0.58, 0.82, 0.34, 0.36), prostokat(0, 0.82, 0.34, 0.36), prostokat(0.58, 0.82, 0.34, 0.36)] },
  { nazwa: 'Oddział Gwiazdy', ksztalt: [krag(0.4, 5, 0, 0, -Math.PI / 2), ...Array.from({ length: 5 }, (_, i): Punkty => { const a = Math.PI / 2 + (i / 5) * 6.2832, k = 0.628; return [[Math.cos(a - k) * 0.4, Math.sin(a - k) * 0.4], [Math.cos(a), Math.sin(a)], [Math.cos(a + k) * 0.4, Math.sin(a + k) * 0.4]]; })] },
  { nazwa: 'Oddział Miecza', ksztalt: [[[-0.16, -0.3], [0.16, -0.3], [0.16, 0.75], [0, 1], [-0.16, 0.75]], prostokat(0, -0.38, 1.05, 0.2), prostokat(0, -0.68, 0.18, 0.42), krag(0.18, 6, 0, -0.9)] },
];
export const nazwaZnaku = (znak: number): string => ZNAKI_ODDZIALOW[(znak - 1) % ZNAKI_ODDZIALOW.length].nazwa;
/** Ścieżka SVG w kwadracie 14 na 14. */
export const rysunekZnaku = (znak: number): string => ZNAKI_ODDZIALOW[(znak - 1) % ZNAKI_ODDZIALOW.length].ksztalt.map((w) => `M${w.map(([x, y]) => `${(7 + x * 5.8).toFixed(2)} ${(7 - y * 5.8).toFixed(2)}`).join('L')}z`).join('');
