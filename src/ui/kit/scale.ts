// Skala interfejsu i piksel oprawy wyrównany do pikseli ekranu.
// Ramki, ikony i krój pikselowy używają `--px` (2 piksele obrazu przy skali 100%) i `--px3`
// (3 piksele). Obie wartości są zaokrąglane do całych pikseli urządzenia, więc przy skalowaniu
// systemowym 125% lub 150% grafika nie rozmywa się. Tekst skaluje się płynnie przez `--ui`.

const KEY = 'przyplyw.ui';

export interface UiSettings {
  /** mnożnik wielkości interfejsu (0.85–1.5); 0 = automatycznie według wysokości okna */
  scale: number;
  /** ograniczone animacje i efekty */
  calm: boolean;
}

export const UI_SCALES = [0.85, 1, 1.15, 1.3, 1.5] as const;

const DEFAULTS: UiSettings = { scale: 0, calm: false };
let current: UiSettings = load();
const listeners = new Set<(s: UiSettings) => void>();

function load(): UiSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<UiSettings> | null;
    const scale = raw?.scale === 0 || UI_SCALES.includes(raw?.scale as (typeof UI_SCALES)[number]) ? raw!.scale! : DEFAULTS.scale;
    return { scale, calm: !!raw?.calm };
  } catch {
    return { ...DEFAULTS };
  }
}

export const uiSettings = (): UiSettings => current;

/** rzeczywista skala: wybrana albo dobrana do wysokości okna (w pikselach CSS, po skalowaniu systemu) */
export function uiScale(): number {
  if (current.scale) return current.scale;
  const h = typeof window === 'undefined' ? 768 : window.innerHeight;
  const w = typeof window === 'undefined' ? 1366 : window.innerWidth;
  // większy interfejs tylko wtedy, gdy mieści się także wszerz (pasek górny i panele boczne)
  return h >= 1300 && w >= 2200 ? 1.3 : h >= 960 && w >= 1600 ? 1.15 : 1;
}

export function setUiSettings(change: Partial<UiSettings>): void {
  current = { ...current, ...change };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* prywatne okno: bez zapamiętywania */ }
  apply();
  for (const l of listeners) l(current);
}

export function onUiSettings(listener: (s: UiSettings) => void): void { listeners.add(listener); }

/** piksel oprawy w CSS: `art` pikseli obrazu na piksel grafiki, zaokrąglone do pikseli urządzenia */
export function artPixel(art: number, scale = uiScale(), dpr = window.devicePixelRatio || 1): number {
  return Math.max(1, Math.round(art * scale * dpr)) / dpr;
}

export function apply(): void {
  const root = document.documentElement;
  const dpr = window.devicePixelRatio || 1;
  const scale = uiScale();
  root.style.setProperty('--ui', String(scale));
  root.style.setProperty('--px', `${artPixel(2, scale, dpr)}px`);
  root.style.setProperty('--px3', `${artPixel(3, scale, dpr)}px`);
  root.style.setProperty('--hair', `${1 / dpr}px`);
  root.classList.toggle('ui-calm', current.calm || matchMedia('(prefers-reduced-motion: reduce)').matches);
}

let watching = false;
/** zmiana skalowania systemu (przeniesienie okna na inny monitor) przelicza piksel oprawy */
export function watchScale(): void {
  apply();
  if (watching) return;
  watching = true;
  window.addEventListener('resize', () => { if (!current.scale) apply(); });
  const track = () => {
    const mq = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    mq.addEventListener('change', () => { apply(); track(); }, { once: true });
  };
  track();
}
