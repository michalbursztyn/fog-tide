// Oswojony Ogar Zmierzchu jako tropiciel. Sam węch (odsłanianie ukrytych w borze i zakopanych stworów)
// działa w sim/vision przez `scented`; tutaj tylko rzadkie ostrzeżenia dla właściciela ogarów.
import { BEAST_FACTION } from '../../content/factions';
import { TRACKER } from '../../content/wildlife';
import { humanIds } from '../player';
import type { GameState, Unit } from '../types';
import { unitsWithin } from '../units';
import { nosedOut } from '../vision';
import { hostile, log } from '../world';
import { CRAWLER, HOUND, LURKER } from './state';

/** raz na sekundę: ogar, który zwęszył ukrytego wroga, ostrzega właściciela (nie częściej niż co kilkanaście sekund) */
export function trackerTick(s: GameState): void {
  for (const f of humanIds(s)) {
    const fac = s.factions[f];
    if (!fac?.alive) continue;
    const fl = fac.flags;
    if (s.time - (fl.scentAt ?? -999) < TRACKER.warnGap) continue;
    const found = scentTarget(s, f);
    if (!found) continue;
    if (fl.scentLast === found.id && s.time - (fl.scentAt ?? -999) < TRACKER.warnEvery) continue;
    fl.scentLast = found.id;
    fl.scentAt = s.time;
    log(s, scentText(s, found), found.faction === BEAST_FACTION ? 'info' : 'bad', found.x, found.y, true, [f]);
  }
}

/** pierwsza ukryta, wroga jednostka w zasięgu węchu któregoś z ogarów gracza */
function scentTarget(s: GameState, f: number): Unit | null {
  for (const h of s.units) {
    if (h.faction !== f || h.type !== HOUND || h.hp <= 0) continue;
    for (const o of unitsWithin(s, h.x, h.y, TRACKER.scent)) {
      if (o.faction === f || (o.faction !== BEAST_FACTION && !hostile(s, f, o.faction))) continue;
      if (nosedOut(s, o, f)) return o;
    }
  }
  return null;
}

function scentText(s: GameState, o: Unit): string {
  if (o.type === CRAWLER) return 'Ogar Zmierzchu węszy przy żwirze: pod kamieniami śpią Żwirołazy. Widzisz je, dopóki ogar jest blisko.';
  if (o.type === LURKER) return 'Ogar Zmierzchu jeży sierść: pod szkłem czai się Odłamnik. Widzisz go, dopóki ogar jest blisko.';
  return `Ogar Zmierzchu zwęszył obcych: w borze kryje się oddział (${s.factions[o.faction]?.name ?? 'obcy'}). Twoje wojsko widzi go, dopóki ogar jest blisko.`;
}
