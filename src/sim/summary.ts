// Podsumowanie partii liczone wyłącznie z kroniki (próbki co minutę i wielkie wydarzenia)
// oraz ze stanu końcowego. Nic nie jest szacowane ani dopowiadane.
import { CHRONICLE_KEYS, type ChronicleKey } from './chronicle';
import type { GameState } from './types';
import { formatTime } from './world';
import { derived } from './world';
import { UNITS } from '../content/units';
import { DISCOVERIES } from '../content/discoveries';
import { SPECS } from '../content/specs';
import { STALLS } from '../content/mines';

export interface Peak {
  v: number;
  t: number;
}

export interface FactionSummary {
  id: number;
  name: string;
  alive: boolean;
  /** wartości z ostatniej próbki (undefined: starsza kronika nie znała tej wartości) */
  last: Partial<Record<ChronicleKey, number>>;
  peak: Partial<Record<ChronicleKey, Peak>>;
  /** kiedy frakcja straciła ostatnią osadę (z próbek, z dokładnością do minuty) */
  goneAt: number | null;
}

export interface Moment {
  t: number;
  text: string;
  /** frakcja, której dotyczy (kolor) */
  f?: number;
  /** wydarzenie z kroniki albo wniosek z próbek */
  source: 'event' | 'sample';
}

const k = (key: ChronicleKey) => CHRONICLE_KEYS.indexOf(key);

/** polska odmiana po liczebniku: 1 jednostka, 2 jednostki, 5 jednostek */
export function plural(n: number, one: string, few: string, many: string): string {
  const d = n % 10;
  const t = n % 100;
  return n === 1 ? one : d >= 2 && d <= 4 && (t < 12 || t > 14) ? few : many;
}

/** frakcje obecne w kronice, które kiedykolwiek miały osadę (bez cywilizacji wyłączonych w ustawieniach) */
export function chronicleFactions(s: GameState): number[] {
  const c = s.chronicle;
  if (!c) return [];
  const ids = new Set<number>();
  for (const smp of c.samples) for (const [id, v] of Object.entries(smp.f)) if ((v[k('settlements')] ?? 0) > 0) ids.add(Number(id));
  return [...ids].sort((a, b) => a - b);
}

export function factionSummaries(s: GameState): FactionSummary[] {
  const c = s.chronicle;
  if (!c || !c.samples.length) return [];
  return chronicleFactions(s).map((id) => {
    const last: FactionSummary['last'] = {};
    const peak: FactionSummary['peak'] = {};
    let goneAt: number | null = null;
    let had = false;
    for (const smp of c.samples) {
      const row = smp.f[id];
      if (!row) continue;
      CHRONICLE_KEYS.forEach((key, i) => {
        const v = row[i];
        if (v === undefined) return;
        last[key] = v;
        if (!peak[key] || v > peak[key]!.v) peak[key] = { v, t: smp.t };
      });
      const st = row[k('settlements')] ?? 0;
      if (st > 0) (had = true), (goneAt = null);
      else if (had && goneAt === null) goneAt = smp.t;
    }
    return { id, name: s.factions[id]?.name ?? '?', alive: !!s.factions[id]?.alive, last, peak, goneAt };
  });
}

/**
 * Kluczowe chwile z perspektywy gracza `me`: szczyty, najcięższe minuty walk i zmiany prowadzenia
 * w ziemiach, połączone z wielkimi wydarzeniami kroniki. `all` = pełna wiedza (po końcu partii).
 */
export function keyMoments(s: GameState, me = 0, all = true): Moment[] {
  const c = s.chronicle;
  if (!c) return [];
  const out: Moment[] = [];
  const myName = s.factions[me]?.name ?? '';
  for (const e of c.events) {
    if (!all && e.f !== me && e.f !== undefined && !e.text.includes(`(${myName})`)) continue;
    out.push({ t: e.t, text: e.text, f: e.f, source: 'event' });
  }
  const smp = c.samples;
  if (smp.length >= 2) {
    // szczyty własnej armii i ludności
    const mine = factionSummaries(s).find((x) => x.id === me);
    const army = mine?.peak.army;
    if (army && army.v >= 5) out.push({ t: army.t, text: `Twoja największa armia: ${army.v} ${plural(army.v, 'jednostka', 'jednostki', 'jednostek')}.`, f: me, source: 'sample' });
    const pop = mine?.peak.pop;
    if (pop && pop.v >= 10) out.push({ t: pop.t, text: `Najwięcej mieszkańców: ${pop.v}.`, f: me, source: 'sample' });
    // najcięższa minuta: największy przyrost strat i zwycięstw między dwiema próbkami
    let worst = { d: 0, t: 0 };
    let best = { d: 0, t: 0 };
    for (let i = 1; i < smp.length; i++) {
      const a = smp[i - 1].f[me];
      const b = smp[i].f[me];
      if (!a || !b) continue;
      const lost = (b[k('lost')] ?? 0) - (a[k('lost')] ?? 0);
      const kills = (b[k('kills')] ?? 0) - (a[k('kills')] ?? 0);
      if (lost > worst.d) worst = { d: lost, t: smp[i].t };
      if (kills > best.d) best = { d: kills, t: smp[i].t };
    }
    if (worst.d >= 3) out.push({ t: worst.t, text: `Najcięższa minuta: ${worst.d} ${plural(worst.d, 'utracona jednostka', 'utracone jednostki', 'utraconych jednostek')}.`, f: me, source: 'sample' });
    if (best.d >= 3) out.push({ t: best.t, text: `Najlepsza minuta walki: ${best.d} ${plural(best.d, 'pokonany wróg', 'pokonanych wrogów', 'pokonanych wrogów')}.`, f: me, source: 'sample' });
    // zmiany prowadzenia w ziemiach (tylko z pełną wiedzą)
    if (all) {
      let leader = -1;
      for (const row of smp) {
        let top = -1;
        let tv = 0;
        let second = 0;
        for (const [id, v] of Object.entries(row.f)) {
          const land = v[k('land')] ?? 0;
          if (land > tv) (second = tv), (tv = land), (top = Number(id));
          else if (land > second) second = land;
        }
        // prowadzenie liczy się dopiero przy wyraźnej przewadze (10%), żeby remisy nie migały
        if (top >= 0 && top !== leader && tv >= second * 1.1) {
          if (leader >= 0) out.push({ t: row.t, text: `${s.factions[top]?.name ?? '?'} obejmuje prowadzenie w ziemiach.`, f: top, source: 'sample' });
          leader = top;
        }
      }
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

/** Własne dane diagnostyczne; brak dawnej historii pozostaje jawny. */
function auditText(s: GameState): string[] {
  const a = s.chronicle?.audit?.factions[0];
  const n = (v: number | undefined | null) => v === undefined || v === null ? 'brak danych' : v.toFixed(2);
  if (!a) return ['Monitoring gospodarki i łańcuchów: brak danych historycznych (starsza partia lub kopia w trakcie MP).'];
  const peaks = Object.entries(a.rosterPeaks).sort((x,y)=>y[1].v-x[1].v).map(([type,p])=>`${UNITS[type]?.name ?? type}: ${p.v} (${formatTime(p.t)})`);
  return [
    `Monitoring własnego gracza v${s.chronicle!.audit!.v}: od ${formatTime(a.since)}; zebrano ${n(a.seconds)} s gospodarki. Wcześniejsza historia nie jest uzupełniana.`,
    `Głód: ${n(a.starving)} s; ujemny bilans poniżej -0.05/s: ${n(a.deficit)} s; minimum zapasu ${n(a.foodMin)}; najgorszy bilans ${n(a.worstRate)}/s; ubytek mieszkańców wskutek głodu ${n(a.lostPopulation)}.`,
    `Żywność łącznie: wyprodukowano ${n(a.produced)}; zużycie mieszkańcy ${n(a.population)}, wojsko i cywile ${n(a.army)}, hodowla ${n(a.mounts)}, wzrost ${n(a.growth)}. To przepływy, nie różnica zapasu (wydatki ręczne, nagrody i przepełnienie osobno).`,
    `Żelazo faktycznie wydobyte w okresie pomiaru: ${n(a.ironMined)}. Kopalnie — suma sekund wszystkich kopalń: praca ${a.mineSeconds.working}; ${Object.entries(STALLS).map(([key,label])=>`${label.label} ${a.mineSeconds[key as keyof typeof STALLS]}`).join(', ')}.`,
    `Próbki składu/limitów (co minutę i na końcu): ${a.samples}; pełny limit wojska ${a.fullCommandSamples}; osady ponad władzą ${a.beyondSamples}. To liczby próbek, nie czas blokady.`,
    `Szczyty żywych rodzajów wojska z próbek: ${peaks.join('; ') || 'brak zaobserwowanego wojska'}. Chwila próbki nie jest dokładnym czasem rekrutacji.`,
    'Ostatnie przejęcia (do 12; bilans po = pierwszy krok gospodarki po przejęciu, może obejmować inne zmiany):',
    ...a.captures.map(c=>`${formatTime(c.t)} ${c.name} od ${c.from}: przejęta ludność ${n(c.pop)}, zapas jedzenia ${n(c.food)}; bilans przed ${n(c.before)}/s, po ${n(c.after)}/s${c.afterAt === undefined ? '' : ` o ${formatTime(c.afterAt)}`}.`),
    ...(a.captures.length ? [] : ['Brak przejęć w okresie pomiaru.']),
  ];
}

function currentText(s: GameState): string[] {
  const f = s.factions[0], towns = s.settlements.filter(st=>st.faction===0);
  const counts: Record<string,number> = {};
  for (const u of s.units) if (u.faction===0 && u.hp>0) counts[u.type]=(counts[u.type]??0)+1;
  const b = s.network?.food ?? derived(s).food[0];
  const n = (v: number) => v.toFixed(2);
  const deliveries = (s.deliveries??[]).filter(d=>d.customer===0);
  return [
    `Perspektywa kopii: ${f.name}; ${s.network ? 'klient multiplayer' : 'singleplayer'}; czas ${formatTime(s.time)}.`,
    `Stan własny przy kopii: żywność ${n(f.res.food)}, materiały ${n(f.res.mat)}, esencja ${n(f.res.ess)}, żelazo ${f.res.iron===undefined?'brak danych':n(f.res.iron)}; ludność ${n(towns.reduce((total,st)=>total+st.pop,0))}.`,
    `Własne osady: ${towns.map(st=>`${st.name} [poziom ${st.level??1}, ${st.spec ? SPECS[st.spec]?.name ?? st.spec : 'bez specjalizacji'}, ludność ${n(st.pop)}]`).join('; ') || 'brak'}.`,
    `Żywe jednostki przy kopii: ${Object.entries(counts).map(([type,count])=>`${UNITS[type]?.name??type} ${count}`).join(', ') || 'brak'}.`,
    `Odkrycia własne: ${f.discoveries.map(id=>DISCOVERIES[id]?.name??id).join(', ') || 'brak'}.`,
    ...(b ? [`Ostatni własny bilans jedzenia /s: produkcja ${n(b.production)}, mieszkańcy ${n(b.population)}, wojsko ${n(b.army)}, hodowla ${n(b.mounts)}, wzrost ${n(b.growth)}.`, ...b.settlements.map(row=>`  ${towns.find(st=>st.id===row.id)?.name??'Osada'}: produkcja ${n(row.production)}, mieszkańcy ${n(row.population)}, wzrost ${n(row.growth)}.`)] : ['Bieżący szczegółowy bilans jedzenia: brak danych.']),
    `Własne zachowane zlecenia dostaw (stan przy kopii, nie pełna historia): ${deliveries.length}; ${(['amber','mounts','mat'] as const).map(cargo=>{const list=deliveries.filter(d=>(d.cargo??'mat')===cargo);return `${cargo}: dostarczone ${list.filter(d=>d.status==='delivered').length}, utracone ${list.filter(d=>d.status==='lost').length}, w toku ${list.filter(d=>d.status==='preparing'||d.status==='travelling').length}`;}).join('; ')}.`,
  ];
}

/** tekst podsumowania do schowka: czytelny także poza grą */
export function summaryText(s: GameState, setupLine: string): string {
  const rows = factionSummaries(s);
  const value = (n: number | undefined) => n === undefined ? 'brak danych' : String(n);
  const sampled = (r: FactionSummary, key: ChronicleKey) => `${value(r.last[key])} (szczyt ${value(r.peak[key]?.v)})`;
  const lastSample = s.chronicle?.samples.at(-1);
  const lines = [
    `Przypływ Mgły · ${s.outcome ? (s.outcome.win ? 'Zwycięstwo' : 'Upadek') : 'Partia w toku'} · czas gry ${formatTime(s.time)}`,
    s.outcome ? s.outcome.reason : '',
    `Ustawienia: ${setupLine}${s.network ? ' · ziarno niedostępne w widoku sieciowym' : ` · ziarno ${s.seed}`}`,
    ...currentText(s),
    lastSample ? `Liczby z kroniki: ostatnia próbka ${formatTime(lastSample.t)}; szczyty dotyczą próbek, nie całej historii między nimi.` : 'Kronika: brak danych.',
    '',
    ...rows.map((r) => `${r.name}: ludność ${sampled(r, 'pop')}, armia ${sampled(r, 'army')}, osady ${sampled(r, 'settlements')}, ziemie szczyt ${value(r.peak.land?.v)}, pokonani ${value(r.last.kills)}, utraceni ${value(r.last.lost)}, zdobyte osady ${value(r.last.captured)}, odkrycia ${value(r.last.disc)}\n  Żelazo w zapasie ${sampled(r, 'iron')}, ukończone kopalnie ${sampled(r, 'mines')}, żywe katapulty ${sampled(r, 'catapults')}.`),
    '',
    ...auditText(s),
    '',
    ...keyMoments(s).map((m) => `${formatTime(m.t)} ${m.text}`),
  ];
  return lines.filter((l, i) => l || lines[i - 1]).join('\n');
}
