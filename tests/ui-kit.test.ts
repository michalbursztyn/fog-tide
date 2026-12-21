// Wspólna oprawa interfejsu bez przeglądarki: krój pikselowy, ikony, piksel oprawy, grupy budowy
// i brak sterowania czasem z interfejsu w multiplayerze.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPixelFont, PIXEL_FONT_EM } from '../src/ui/kit/pixel-font';
import { ICONS } from '../src/ui/kit/icons';
import { PAL } from '../src/ui/kit/pixel-art';
import { artPixel } from '../src/ui/kit/scale';
import { buildGroup } from '../src/ui/hud/build-groups';
import { BUILD_MENU, BUILDINGS } from '../src/content/buildings';
import { game } from '../src/game';

/** glif dla znaku według tabeli cmap (format 4) */
function glyphOf(font: ArrayBuffer, ch: string): number {
  const v = new DataView(font);
  const tables = new Map<string, number>();
  for (let i = 0; i < v.getUint16(4); i++) {
    const at = 12 + i * 16;
    tables.set(String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3)), v.getUint32(at + 8));
  }
  const cmap = tables.get('cmap')!;
  const sub = cmap + v.getUint32(cmap + 8);
  assert.equal(v.getUint16(sub), 4);
  const segX2 = v.getUint16(sub + 6), ends = sub + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
  const code = ch.codePointAt(0)!;
  for (let i = 0; i < segX2 / 2; i++) {
    if (v.getUint16(ends + i * 2) < code) continue;
    if (v.getUint16(starts + i * 2) > code || v.getUint16(ranges + i * 2) !== 0) return 0;
    return (code + v.getUint16(deltas + i * 2)) % 65536;
  }
  return 0;
}

test('krój pikselowy: poprawny TrueType z wszystkimi polskimi znakami i cyframi', () => {
  const font = buildPixelFont();
  const v = new DataView(font);
  assert.equal(v.getUint32(0), 0x00010000);
  const tags = Array.from({ length: v.getUint16(4) }, (_, i) => String.fromCharCode(...[0, 1, 2, 3].map((k) => v.getUint8(12 + i * 16 + k))));
  for (const t of ['OS/2', 'cmap', 'glyf', 'head', 'hhea', 'hmtx', 'loca', 'maxp', 'name', 'post']) assert.ok(tags.includes(t), t);
  assert.deepEqual([...tags], [...tags].sort(), 'tabele w kolejności rosnącej');
  for (const ch of 'AĄĆĘŁŃÓŚŹŻaąćęłńóśźż0123456789+−×/%·★') assert.ok(glyphOf(font, ch) > 1, `brak znaku ${ch}`);
  // małe litery korzystają z wersalików, spacja ma własny pusty glif
  assert.equal(glyphOf(font, 'ż'), glyphOf(font, 'Ż'));
  assert.equal(glyphOf(font, ' '), 1);
  assert.equal(PIXEL_FONT_EM, 11);
});

test('ikony: siatka 10 × 10 i wyłącznie kolory wspólnej palety', () => {
  for (const [name, rows] of Object.entries(ICONS)) {
    assert.equal(rows.length, 10, name);
    for (const row of rows) {
      assert.equal(row.length, 10, `${name}: ${row}`);
      for (const ch of row) assert.ok(ch === '.' || ch in PAL, `${name}: nieznany kolor ${ch}`);
    }
  }
});

test('piksel oprawy jest całym pikselem urządzenia przy skalowaniu systemu i UI', () => {
  for (const dpr of [1, 1.25, 1.5, 1.75, 2]) for (const scale of [0.85, 1, 1.15, 1.3, 1.5]) {
    const px = artPixel(2, scale, dpr) * dpr;
    assert.ok(Math.abs(px - Math.round(px)) < 1e-9 && px >= 1, `${scale} przy ${dpr}`);
  }
  assert.equal(artPixel(2, 1, 1), 2);
  assert.equal(artPixel(2, 1, 1.25), 2.4);
  assert.equal(artPixel(2, 1.5, 1), 3);
});

test('pasek budowy: każda budowla ma grupę wynikającą z katalogu', () => {
  const groups = Object.fromEntries(BUILD_MENU.map((id) => [id, buildGroup(BUILDINGS[id])]));
  assert.equal(groups.farm, 'economy');
  assert.equal(groups.huts, 'economy');
  assert.equal(groups.barracks, 'army');
  assert.equal(groups.stables, 'army');
  assert.equal(groups.wall, 'defense');
  assert.equal(groups.tower, 'defense');
  assert.equal(groups.mill, 'district');
  assert.equal(groups.anchor, 'mist');
  assert.ok(Object.values(groups).every((g) => ['economy', 'army', 'defense', 'mist', 'district'].includes(g)));
});

test('multiplayer: interfejs nie wysyła tempa ani pauzy; ustawia je tylko serwer', () => {
  const sent: number[] = [];
  game.remote = { save: () => {}, quit: () => {} };
  (game.remote as unknown as { setSpeed: (v: number) => void }).setSpeed = (v) => sent.push(v);
  game.speed = 1;
  game.setSpeed(0);
  game.togglePause();
  game.setSpeed(4);
  assert.equal(game.speed, 1);
  assert.deepEqual(sent, []);
  game.setSpeed(0, true);
  assert.equal(game.speed, 0, 'techniczne zatrzymanie z serwera nadal działa');
  game.remote = null;
  game.speed = 1;
});
