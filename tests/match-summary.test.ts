// Podsumowanie partii: liczby i kluczowe chwile wynikają wyłącznie z kroniki.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, defaultSetup } from '../src/sim/setup';
import { prime, tick } from '../src/sim/sim';
import { fxQueue } from '../src/sim/world';
import { CHRONICLE_KEYS } from '../src/sim/chronicle';
import { chronicleFactions, factionSummaries, keyMoments, summaryText } from '../src/sim/summary';
import { observationInfo, outcomeHtml } from '../src/ui/summary';

const K = (k: (typeof CHRONICLE_KEYS)[number]) => CHRONICLE_KEYS.indexOf(k);
/** wiersz próbki ze starszej kroniki (8 wartości) z podanymi polami */
const row = (v: Partial<Record<(typeof CHRONICLE_KEYS)[number], number>>, len = 8) => {
  const r = new Array(len).fill(0);
  for (const [k, x] of Object.entries(v)) r[K(k as 'pop')] = x;
  return r;
};

test('prawdziwa partia: szczyty i wartości końcowe zgadzają się z próbkami', () => {
  const s = createMatch(4242, defaultSetup());
  prime(s);
  for (let i = 0; i < 6000; i++) {
    s.events = [];
    tick(s);
    fxQueue.length = 0;
  }
  const c = s.chronicle!;
  assert.ok(c.samples.length >= 9);
  assert.equal(c.samples.at(-1)!.f[0].length, CHRONICLE_KEYS.length, 'nowe próbki mają zasoby i odkrycia');
  const rows = factionSummaries(s);
  assert.deepEqual(rows.map((r) => r.id), [0, 1, 2, 4, 5, 6]);
  for (const r of rows) {
    for (const k of CHRONICLE_KEYS) {
      const series = c.samples.map((x) => x.f[r.id][K(k)]);
      assert.equal(r.last[k], series.at(-1));
      assert.equal(r.peak[k]!.v, Math.max(...series));
    }
  }
  const moments = keyMoments(s);
  for (let i = 1; i < moments.length; i++) assert.ok(moments[i].t >= moments[i - 1].t);
  const text = summaryText(s, 'Normalny');
  assert.match(text, /ziarno 4242/);
  assert.match(text, /Ludzie: ludność/);
});

test('najcięższa minuta, szczyt armii i zmiana prowadzenia w ziemiach', () => {
  const s = createMatch(1, defaultSetup());
  s.chronicle = {
    samples: [
      { t: 60, f: { 0: row({ settlements: 1, army: 4, land: 50 }), 1: row({ settlements: 1, land: 40 }) } },
      { t: 120, f: { 0: row({ settlements: 2, army: 12, land: 60, lost: 1 }), 1: row({ settlements: 1, land: 58 }) } },
      { t: 180, f: { 0: row({ settlements: 2, army: 6, land: 60, lost: 9, kills: 2 }), 1: row({ settlements: 2, land: 90 }) } },
      { t: 240, f: { 0: row({ settlements: 2, army: 7, land: 61, lost: 9, kills: 7 }), 1: row({ settlements: 2, land: 91 }) } },
    ],
    events: [
      { t: 150, text: 'Grzybnia Szeptów zakłada osadę Mokradło.', f: 1 },
      { t: 170, text: 'Grzybnia Szeptów zdobywa osadę Wrzos (Ludzie).', f: 1 },
    ],
  };
  const all = keyMoments(s).map((m) => `${m.t} ${m.text}`);
  assert.ok(all.includes('120 Twoja największa armia: 12 jednostek.'));
  assert.ok(all.includes('180 Najcięższa minuta: 8 utraconych jednostek.'));
  assert.ok(all.includes('240 Najlepsza minuta walki: 5 pokonanych wrogów.'));
  assert.ok(all.includes('180 Grzybnia Szeptów obejmuje prowadzenie w ziemiach.'));
  assert.ok(!all.some((m) => m.startsWith('120') && m.includes('prowadzenie')), 'remis w granicach 10% nie zmienia prowadzenia');
  // w trakcie gry: bez wiedzy o rywalach, ale z utratą własnej osady
  const mine = keyMoments(s, 0, false).map((m) => m.text);
  assert.ok(mine.includes('Grzybnia Szeptów zdobywa osadę Wrzos (Ludzie).'));
  assert.ok(!mine.some((m) => m.includes('Mokradło') || m.includes('prowadzenie')));
  // starsze próbki nie znają odkryć ani zasobów
  const me = factionSummaries(s).find((r) => r.id === 0)!;
  assert.equal(me.last.disc, undefined);
  assert.equal(me.peak.army!.t, 120);
});

test('wyłączona cywilizacja i upadek frakcji', () => {
  const s = createMatch(1, defaultSetup());
  s.chronicle = {
    samples: [
      { t: 60, f: { 0: row({ settlements: 1 }), 1: row({ settlements: 1 }), 2: row({}) } },
      { t: 120, f: { 0: row({ settlements: 2 }), 1: row({ settlements: 0 }), 2: row({}) } },
    ],
    events: [],
  };
  assert.deepEqual(chronicleFactions(s), [0, 1], 'frakcja bez osad przez całą partię nie trafia do podsumowania');
  assert.equal(factionSummaries(s).find((r) => r.id === 1)!.goneAt, 120);
});

test('eksport rozróżnia ostatnią próbkę, szczyt, rzeczywiste zero i nieobecne dawne pola', () => {
  const s = createMatch(17, defaultSetup());
  s.time = 185;
  s.chronicle = { samples: [
    { t: 60, f: { 0: row({ settlements: 1, army: 2, iron: 32, mines: 2, catapults: 3 }, 15), 1: row({ settlements: 1 }) } },
    { t: 180, f: { 0: row({ settlements: 1, army: 0, iron: 0, mines: 1, catapults: 0 }, 15), 1: row({ settlements: 1 }) } },
  ], events: [] };
  const text = summaryText(s, 'Normalny');
  assert.match(text, /ostatnia próbka 3:00/);
  assert.match(text, /Żelazo w zapasie 0 \(szczyt 32\), ukończone kopalnie 1 \(szczyt 2\), żywe katapulty 0 \(szczyt 3\)/);
  assert.match(text, /Żelazo w zapasie brak danych \(szczyt brak danych\)/);
  assert.match(text, /armia 0 \(szczyt 2\)/);
});

test('widok MP nie eksportuje zastępczego ziarna jako prawdziwego ziarna mapy', () => {
  const s = createMatch(17, defaultSetup());
  s.network = { humans: [0, 4], visible: [], anchor: [], rates: { food: 0, mat: 0, ess: 0 }, offers: [], strength: {} };
  s.seed = 0;
  assert.match(summaryText(s, 'multiplayer'), /ziarno niedostępne w widoku sieciowym/);
  assert.doesNotMatch(summaryText(s, 'multiplayer'), /ziarno 0(?:\s|$)/);
});

test('obserwowanie rozróżnia porażkę przed końcem MP i zakończoną symulację', () => {
  const s = createMatch(17, defaultSetup());
  for (const win of [true, false]) {
    s.outcome = { win, reason: 'Wynik próby' };
    assert.equal(observationInfo(s).button, 'Obejrzyj mapę');
    assert.match(outcomeHtml(s), /Czas i walki są zatrzymane/);
  }
  s.network = { humans: [0, 4], visible: [], anchor: [], rates: { food: 0, mat: 0, ess: 0 }, offers: [], strength: {}, matchEnded: false };
  assert.equal(observationInfo(s).button, 'Obserwuj dalej');
  assert.match(outcomeHtml(s), /pozostali nadal grają/);
  s.network.matchEnded = true;
  assert.equal(observationInfo(s).button, 'Obejrzyj mapę');
});
