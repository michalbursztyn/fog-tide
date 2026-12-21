// Instalacja wspólnej oprawy: krój pikselowy, ikony i drobne tekstury jako zmienne CSS.
// Wywoływane raz przy starcie interfejsu (ui.ts). Ramki i stany rysuje CSS z `--px` (styles/kit.css).
import { ICONS } from './icons';
import { flipX, flipY, paint } from './pixel-art';
import { installPixelFont } from './pixel-font';
import { watchScale } from './scale';

/** okucie narożnika ramki: mosiężna płytka z nitem (lewy górny róg, pozostałe przez odbicie) */
const BRASS_CORNER = [
  '.kkkk',
  'kDDdk',
  'kDhdk',
  'kddik',
  'kkkk.',
];

/** subtelna faktura płótna: ciemne tło zmierzchu z rzadkim splotem */
const CANVAS = [
  '......',
  '.1....',
  '......',
  '....1.',
  '......',
  '..1...',
];
const PAPER = [
  '......',
  '.2....',
  '...3..',
  '......',
  '2...3.',
  '......',
];

/** ornament nagłówka sekcji: mosiężny romb z odchodzącymi liniami */
const RULE_END = ['..k..', '.kDk.', 'kDhdk', '.kdk.', '..k..'];

export function installKit(): void {
  watchScale();
  void installPixelFont();
  if (document.getElementById('ui-kit')) return;
  const css: string[] = [];
  for (const [name, rows] of Object.entries(ICONS)) css.push(`.ico-${name}{background-image:url(${paint(rows)})}`);
  const corners = {
    tl: BRASS_CORNER,
    tr: flipX(BRASS_CORNER),
    bl: flipY(BRASS_CORNER),
    br: flipY(flipX(BRASS_CORNER)),
  };
  const vars = [
    ...Object.entries(corners).map(([k, rows]) => `--brass-${k}:url(${paint(rows)})`),
    `--tx-canvas:url(${paint(CANVAS, { '1': '#24202a' })})`,
    `--tx-paper:url(${paint(PAPER, { '2': '#ddd2b4', '3': '#e6dcc0' })})`,
    `--rule-end:url(${paint(RULE_END)})`,
  ];
  css.unshift(`:root{${vars.join(';')}}`);
  const style = document.createElement('style');
  style.id = 'ui-kit';
  style.textContent = css.join('\n');
  document.head.append(style);
}
