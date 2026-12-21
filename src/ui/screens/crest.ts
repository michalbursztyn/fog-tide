// Znak gry w menu: latarnia nad falami mgły i iskry Esencji, rysowane jak reszta oprawy.
import { paint } from '../kit/pixel-art';

const CREST = [
  '..............kkkk..............',
  '.............k....k.............',
  '..............kddk..............',
  '...........kkkkkkkkkk...........',
  '..........kdDDDDDDDDdk..........',
  '...........kiiiiiiiik...........',
  '...........kdhhhhhhdk...........',
  '...........kdhhAAhhdk...........',
  '...........kdhAyyAhdk...........',
  '.....E.....kdhAxyAhdk.......q...',
  '...........kdAyxxyAdk...........',
  '...........kdAyxxyAdk...........',
  '...........kdhAyyAhdk......E....',
  '..q........kdhhAAhhdk...........',
  '...........kdhhhhhhdk...........',
  '...........kiiiiiiiik...........',
  '..........kdDDDDDDDDdk..........',
  '...........kkkkkkkkkk...........',
  '....q.........................E.',
  '....nnn.......nnnn........nnn...',
  '..nnMMMnn...nnMMMMnn....nnMMMnn.',
  'nnMMmmMMMnnnMMmmmmMMnnnnMMmmMMMn',
  'MMmm..mmMMMMmm....mmMMMMmm..mmMM',
  '................................',
  '......nnnn.........nnnnn........',
  '...nnnMMMMnnn....nnnMMMMMnnn....',
  'nnnMMMmmmmMMMnnnnMMMmmmmmMMMnnnn',
  'MMMmm....mmMMMMMMmm.....mmMMMMMM',
];

export function crestHtml(): string {
  return `<img class="crest" src="${paint(CREST)}" alt="" draggable="false">`;
}
