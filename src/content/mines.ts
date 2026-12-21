// Kopalnie Ludzi w nowych światach (flaga `mines`): złoże rudy na wzgórzu, zwykle u stóp turni →
// Kopalnia w ziemiach osady (miejsce zakładu) → górnicy z mieszkańców → żelazo we wspólnym zapasie państwa,
// tak jak żywność i materiały: bez fizycznych dostaw i osobnej huty. Zapas ma pojemność magazynów.
// Trzy poziomy idą wspólną rozbudową zakładów (content/works, sim/works): poziom 2 w każdej osadzie,
// poziom 3 tylko w osadzie o specjalizacji Gwarectwo. Żelazo zużywa się przy szkoleniu katapult
// i przebudowie wieży w wieżę miotającą (content/siege), nie przy każdym strzale.
// Reguły czyta sim/mines-rules.ts i sim/mines.ts; panele i grafika korzystają z tych samych liczb.

/** specjalizacja Grodu, która rozwija górnictwo (content/specs) */
export const MINING = 'mining';

export const IRON = {
  /** żelazo na górnika na sekundę w zwykłej Kopalni (2 górników: 3 na minutę) */
  perWorker: 0.025,
  /** bogate złoże: tyle razy więcej żelaza */
  rich: 1.5,
  /** wrogie wojsko bliżej niż tyle pól wstrzymuje wydobycie */
  threat: 3,
  /** magazyn żelaza: podstawa państwa, na każdy poziom osady objętej władzą i dodatek Gwarectwa za poziom ponad Osadę */
  storage: { base: 40, perLevel: 20, guild: 40 },
} as const;

/** Dlaczego kopalnia stoi (zapisane przez symulację, żeby panel mówił to samo co serwer). */
export type MineStall = 'staff' | 'full' | 'enemy' | 'flood';

export const STALLS: Record<MineStall, { label: string; fix: string }> = {
  staff: { label: 'brak górników', fix: 'Osada nie ma wolnych mieszkańców. Postaw Chaty albo ustaw priorytet pracy „Żelazo”.' },
  full: { label: 'magazyn żelaza pełny', fix: 'Państwo nie pomieści więcej żelaza. Wyszkól katapultę, przebuduj wieżę w miotającą albo rozbuduj osady (Gwarectwo ma większy magazyn).' },
  enemy: { label: 'wróg przy kopalni', fix: `Górnicy chowają się w sztolni, gdy wrogie wojsko stoi bliżej niż ${IRON.threat} pola. Przepędź je.` },
  flood: { label: 'zalana mgłą', fix: 'Mgła zalała wejście. Kopalnia wróci do pracy, gdy przypływ opadnie.' },
};
