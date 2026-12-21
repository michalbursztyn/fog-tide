// Relacja z inną frakcją jako znacznik: wojna, rozejm z czasem, pokój, neutralność, przymierze.
import { opinion, opinionWord, relation } from '../../sim/diplomacy';
import type { GameState } from '../../sim/types';
import { formatTime } from '../../sim/world';
import { chip } from '../kit/html';

export function relationText(s: GameState, f: number): { text: string; tone: string } {
  const rel = relation(s, 0, f);
  if (rel === 'neutral') return { text: 'neutralność', tone: '' };
  if (rel === 'alliance') return { text: 'przymierze kupieckie', tone: 'good' };
  const me = s.factions[0];
  const o = s.factions[f];
  if (me.peace[f] || o.peace[0]) return { text: 'pokój', tone: 'good' };
  const t = Math.max(me.truce[f] ?? 0, o.truce[0] ?? 0);
  const op = o.ai ? ` · ${opinionWord(opinion(s, f, 0))}` : '';
  if (t > s.time) return { text: `rozejm ${formatTime(t - s.time)}${op}`, tone: 'mist' };
  return { text: `wojna${op}`, tone: 'bad' };
}

export function relationChip(s: GameState, f: number): string {
  const r = relationText(s, f);
  return chip(r.text, r.tone);
}
