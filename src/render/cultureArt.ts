// Budowle Grzybni i Szklanych, które wcześniej były domami Czuwających z przemalowanym dachem:
// Kotwica, Pracownia, Kapliczka, Latarnia, Serce Ciszy i centra dzielnic. Każda ma własną bryłę
// w materiale swojej kultury (grzyb i strzępki albo kryształ i światło), a kolor frakcji zostaje
// w akcentach, żeby budowle dwóch graczy tej samej kultury dało się odróżnić.
// Rysowane w skali 48×48 (środek 24, ziemia 38), pikselizowane jak pozostałe budowle.
import type { Style } from '../content/factions';
import { circle, poly, shade, type Pal } from './races/types';

type Ctx = CanvasRenderingContext2D;

const cx = 24;
const by = 38;

function oval(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, stroke?: string, a0 = 0, a1 = Math.PI * 2, lw = 1): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, a0, a1);
  if (a1 - a0 < Math.PI * 2) c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}

function curve(c: Ctx, pts: [number, number, number, number, number, number], col: string, w: number): void {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  c.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]);
  c.stroke();
}

/** kapelusz grzyba: górna połowa elipsy z blaszkami pod spodem */
function cap(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, dark: string): void {
  oval(c, x, y, rx, ry, fill, dark, Math.PI, Math.PI * 2);
  oval(c, x, y, rx * 0.85, ry * 0.18 + 0.6, shade(fill, -0.35));
}

/** kryształ: graniastosłup z jasną ścianą po prawej */
function crystal(c: Ctx, x: number, base: number, w: number, h: number, fill: string, light: string, dark: string): void {
  poly(c, [x - w / 2, base, x - w / 2, base - h * 0.75, x, base - h, x + w / 2, base - h * 0.75, x + w / 2, base], fill, dark);
  poly(c, [x, base - h, x + w / 2, base - h * 0.75, x + w / 2, base, x + 0.5, base], light);
}

function drawSpore(c: Ctx, type: string, color: string, p: Pal): boolean {
  const d = p.dark;
  const cream = p.wall;
  switch (type) {
    case 'anchor': {
      // Kotwica Strzępek: pień wrośnięty korzeniami w ziemię, kapelusz z błękitnymi zarodnikami trzyma mgłę
      oval(c, cx, by - 3, 15, 4, 'rgba(159,232,255,0.22)');
      for (const [ex, k] of [[-12, -1], [-7, -1], [7, 1], [12, 1]] as const) curve(c, [cx + k * 3, by - 9, cx + ex * 0.6, by - 6, cx + ex, by - 1], shade(color, -0.5), 2.4);
      poly(c, [cx - 5, by - 2, cx - 3, by - 27, cx + 3, by - 27, cx + 5, by - 2], shade(color, -0.45), d);
      poly(c, [cx - 5, by - 2, cx - 3, by - 27, cx - 1, by - 27, cx - 2, by - 2], shade(color, -0.25));
      oval(c, cx, by - 15, 6.5, 2.2, cream, d);
      cap(c, cx, by - 26, 11, 8, shade(color, 0.05), d);
      for (const [x, y] of [[-5, -30], [1, -32], [6, -29]]) circle(c, cx + x, by + y, 1.7, '#9fe8ff');
      return true;
    }
    case 'workshop': {
      // Fermentownia: dwie pękate kadzie, w których grzyb trawi materiały w Esencję
      oval(c, cx - 6, by - 10, 10, 9, shade(color, -0.25), d);
      oval(c, cx - 9, by - 13, 3.5, 4, shade(color, 0.05));
      oval(c, cx + 9, by - 8, 7, 7, shade(color, -0.4), d);
      poly(c, [cx - 9, by - 18, cx - 8, by - 23, cx - 4, by - 23, cx - 3, by - 18], cream, d);
      poly(c, [cx + 7, by - 14, cx + 7.5, by - 18, cx + 10.5, by - 18, cx + 11, by - 14], cream, d);
      curve(c, [cx - 4, by - 22, cx + 3, by - 28, cx + 9, by - 18], cream, 2);
      circle(c, cx - 6, by - 27, 2.6, 'rgba(185,156,255,0.85)');
      circle(c, cx - 3, by - 32, 1.8, 'rgba(185,156,255,0.6)');
      circle(c, cx + 9, by - 22, 1.6, 'rgba(185,156,255,0.7)');
      circle(c, cx - 6, by - 10, 2.6, '#b99cff', d);
      return true;
    }
    case 'shrine': {
      // Krąg Strzępek: krąg małych grzybów wokół unoszącej się, ciepłej kuli światła
      const ring = (front: boolean) => {
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2 + 0.3;
          const y = by - 7 + Math.sin(a) * 5;
          if (front !== Math.sin(a) > 0) continue;
          const x = cx + Math.cos(a) * 14;
          c.fillStyle = cream;
          c.fillRect(x - 1, y - 4, 2, 4);
          cap(c, x, y - 4, 3.4, 2.6, k % 2 ? color : p.accent, d);
        }
      };
      ring(false);
      oval(c, cx, by - 7, 9, 3, shade(color, -0.55));
      circle(c, cx, by - 18, 7, 'rgba(242,200,245,0.45)');
      circle(c, cx, by - 18, 4, '#fff0ff', d);
      circle(c, cx - 1, by - 19, 1.5, '#ffffff');
      for (const [x, y] of [[-7, -24], [6, -26], [2, -12]]) circle(c, cx + x, by + y, 0.9, '#fff0ff');
      ring(true);
      return true;
    }
    case 'lighthouse': {
      // Świecąca Huba: wysoki trzon obrośnięty świecącymi hubami, z wielkim kapeluszem i snopem światła
      c.fillStyle = 'rgba(220,250,160,0.4)';
      c.beginPath();
      c.moveTo(cx + 6, by - 30);
      c.lineTo(cx + 23, by - 36);
      c.lineTo(cx + 23, by - 23);
      c.closePath();
      c.fill();
      poly(c, [cx - 4.5, by - 2, cx - 2.5, by - 29, cx + 2.5, by - 29, cx + 4.5, by - 2], cream, d);
      poly(c, [cx - 4.5, by - 2, cx - 2.5, by - 29, cx - 1, by - 29, cx - 2, by - 2], '#fff6ea');
      for (const [y, side] of [[-9, -1], [-15, 1], [-21, -1]] as const) {
        circle(c, cx + side * 6, by + y, 5, 'rgba(217,245,154,0.35)');
        oval(c, cx + side * 4.5, by + y, 5.5, 2.6, '#d9f59a', d, side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5, side < 0 ? Math.PI * 1.5 : Math.PI * 0.5);
      }
      cap(c, cx, by - 29, 11, 8, color, d);
      for (const [x, y] of [[-5, -33], [0, -35], [5, -32]]) circle(c, cx + x, by + y, 1.6, '#f4ffd0');
      return true;
    }
    case 'heart': {
      // Serce Ciszy Grzybni: pulsująca bulwa z żyłami, wrośnięta korzeniami w ziemię
      for (let r = 20; r > 4; r -= 4) circle(c, cx, by - 18, r, `rgba(242,${170 + r * 3},245,${0.1 + (20 - r) / 45})`);
      for (const ex of [-13, -6, 6, 13]) curve(c, [cx + ex * 0.3, by - 6, cx + ex * 0.7, by - 3, cx + ex, by - 1], shade(color, -0.5), 2.4);
      oval(c, cx, by - 16, 11, 13, shade(color, -0.1), d);
      oval(c, cx - 4, by - 20, 4, 6, shade(color, 0.2));
      curve(c, [cx - 8, by - 10, cx - 3, by - 18, cx - 5, by - 26], shade(color, -0.45), 1.2);
      curve(c, [cx + 8, by - 9, cx + 4, by - 17, cx + 6, by - 26], shade(color, -0.45), 1.2);
      circle(c, cx, by - 17, 4.5, '#fff0ff', d);
      circle(c, cx, by - 17, 2, '#ffffff');
      return true;
    }
    case 'mill': {
      // Grzybowe Serce: spichlerz pod wielkim płaskim kapeluszem, z workami zarodników na dachu
      poly(c, [cx - 6, by - 3, cx - 5, by - 16, cx + 5, by - 16, cx + 6, by - 3], cream, d);
      c.fillStyle = shade(color, -0.55);
      c.fillRect(cx - 2, by - 9, 4, 6);
      cap(c, cx, by - 16, 17, 9, color, d);
      for (const [x, y, r] of [[-8, -21, 2.6], [0, -24, 3], [8, -21, 2.6]] as const) oval(c, cx + x, by + y, r, r * 0.8, p.accent, d);
      circle(c, cx - 11, by - 4, 3, '#8a6a48', d);
      circle(c, cx + 11, by - 4, 3, '#8a6a48', d);
      circle(c, cx + 11, by - 5, 1.2, '#d8bf63');
      return true;
    }
    case 'bellhouse': {
      // Dzwon Zarodni: łukowaty trzon, na którym wisi purchawka-dzwon i wypuszcza kręgi zarodników
      curve(c, [cx - 9, by - 2, cx - 9, by - 34, cx + 5, by - 30], d, 6);
      curve(c, [cx - 9, by - 2, cx - 9, by - 34, cx + 5, by - 30], cream, 3.6);
      c.strokeStyle = d;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(cx + 5, by - 30);
      c.lineTo(cx + 5, by - 26);
      c.stroke();
      poly(c, [cx - 1, by - 13, cx + 1, by - 24, cx + 5, by - 26, cx + 9, by - 24, cx + 11, by - 13], shade(color, -0.2), d);
      oval(c, cx + 5, by - 13, 6, 1.8, shade(color, -0.55), d);
      circle(c, cx + 3, by - 21, 1.6, p.accent);
      c.strokeStyle = 'rgba(242,200,245,0.85)';
      c.lineWidth = 1.5;
      for (const r of [9, 13]) {
        c.beginPath();
        c.arc(cx + 5, by - 18, r, -0.5, 0.5);
        c.stroke();
      }
      return true;
    }
    case 'sawmill': {
      // Rozkładalnia: pnie obrośnięte hubami i białą grzybnią, która trawi drewno
      for (let k = 0; k < 3; k++) {
        const y = by - 4 - k * 4;
        c.fillStyle = '#6b5038';
        c.fillRect(cx - 15 + k * 2, y - 3, 22 - k * 3, 4);
        c.strokeStyle = d;
        c.strokeRect(cx - 15 + k * 2, y - 3, 22 - k * 3, 4);
        circle(c, cx - 15 + k * 2, y - 1, 2.1, '#a07e58', d);
      }
      c.strokeStyle = 'rgba(255,245,235,0.9)';
      c.lineWidth = 0.8;
      for (const [x0, y0, x1, y1] of [[-12, -3, -6, -9], [-4, -4, 2, -12], [4, -3, 9, -8]]) {
        c.beginPath();
        c.moveTo(cx + x0, by + y0);
        c.lineTo(cx + x1, by + y1);
        c.stroke();
      }
      for (const [x, y] of [[-8, -15], [0, -11], [5, -7]]) oval(c, cx + x, by + y, 3.6, 2, color, d, Math.PI, Math.PI * 2);
      poly(c, [cx + 9, by - 3, cx + 10, by - 14, cx + 14, by - 14, cx + 15, by - 3], cream, d);
      cap(c, cx + 12, by - 14, 6, 5, shade(color, -0.15), d);
      return true;
    }
    case 'armory': {
      // Cierniowisko: kopiec ze stwardniałej chityny najeżony cierniami, z okrągłymi tarczami
      for (const [x, h, lean] of [[-12, 12, -3], [-6, 17, -1], [0, 20, 0], [6, 16, 1], [12, 11, 3]] as const)
        poly(c, [cx + x - 2.5, by - 8, cx + x + lean, by - 8 - h, cx + x + 2.5, by - 8], '#e9dccb', d);
      oval(c, cx, by - 4, 16, 9, shade(color, -0.55), d, Math.PI, Math.PI * 2);
      oval(c, cx - 4, by - 8, 7, 3, shade(color, -0.35));
      for (const x of [-8, 8]) {
        circle(c, cx + x, by - 7, 3.6, color, d);
        circle(c, cx + x, by - 7, 1.4, p.accent);
      }
      c.fillStyle = '#1e1224';
      c.fillRect(cx - 2.5, by - 9, 5, 6);
      return true;
    }
  }
  return false;
}

function drawGlass(c: Ctx, type: string, color: string, p: Pal): boolean {
  const d = p.dark;
  const pale = '#e2f8ff';
  switch (type) {
    case 'anchor': {
      // Kotwica Kryształu: obelisk na kamiennej płycie, wokół krąży pierścień, który trzyma mgłę
      oval(c, cx, by - 3, 15, 4, 'rgba(159,232,255,0.22)');
      oval(c, cx, by - 18, 11, 3.6, 'rgba(0,0,0,0)', '#9fe8ff', Math.PI, Math.PI * 2, 1.6);
      poly(c, [cx - 9, by - 2, cx - 7, by - 6, cx + 7, by - 6, cx + 9, by - 2], '#7d8d94', d);
      crystal(c, cx, by - 6, 9, 28, color, pale, d);
      oval(c, cx, by - 18, 11, 3.6, 'rgba(0,0,0,0)', '#9fe8ff', 0, Math.PI, 1.6);
      circle(c, cx - 9, by - 17, 1.5, '#ffffff');
      return true;
    }
    case 'workshop': {
      // Huta Esencji: graniasty piec z fioletowym żarem i pryzmatycznym kominem
      crystal(c, cx + 10, by - 10, 4, 24, color, pale, d);
      poly(c, [cx - 13, by - 3, cx - 13, by - 14, cx - 6, by - 20, cx + 6, by - 20, cx + 10, by - 14, cx + 10, by - 3], p.wall, d);
      poly(c, [cx + 2, by - 20, cx + 6, by - 20, cx + 10, by - 14, cx + 10, by - 3, cx + 3, by - 3], color);
      circle(c, cx - 3, by - 10, 5, 'rgba(185,156,255,0.5)');
      circle(c, cx - 3, by - 10, 3.4, '#b99cff', d);
      circle(c, cx - 3.5, by - 10.5, 1.3, '#ffffff');
      circle(c, cx + 10, by - 37, 2.2, 'rgba(185,156,255,0.75)');
      circle(c, cx + 8, by - 41, 1.5, 'rgba(185,156,255,0.5)');
      return true;
    }
    case 'shrine': {
      // Kaplica Echa: dwa pochylone pryzmaty tworzą łuk, pod nim unosi się ciepłe światło
      oval(c, cx, by - 3, 13, 3.6, '#dff7ff', d);
      poly(c, [cx - 12, by - 4, cx - 7, by - 29, cx - 3, by - 27, cx - 6, by - 4], color, d);
      poly(c, [cx - 7, by - 29, cx - 3, by - 27, cx - 6, by - 4, cx - 8, by - 4], pale);
      poly(c, [cx + 12, by - 4, cx + 7, by - 29, cx + 3, by - 27, cx + 6, by - 4], color, d);
      poly(c, [cx + 7, by - 29, cx + 12, by - 4, cx + 9, by - 4], pale);
      circle(c, cx, by - 17, 6, 'rgba(255,247,214,0.4)');
      circle(c, cx, by - 17, 3.2, '#fff7d6', d);
      circle(c, cx - 0.8, by - 17.8, 1.2, '#ffffff');
      return true;
    }
    case 'lighthouse': {
      // Latarnia Pryzmatu: smukła iglica z soczewką, która rozszczepia światło
      for (const [col, dy] of [['rgba(159,232,255,0.4)', -4], ['rgba(255,255,255,0.45)', 0], ['rgba(200,170,255,0.35)', 4]] as const) {
        c.fillStyle = col;
        c.beginPath();
        c.moveTo(cx + 3, by - 33);
        c.lineTo(cx + 23, by - 37 + dy);
        c.lineTo(cx + 23, by - 31 + dy);
        c.closePath();
        c.fill();
      }
      poly(c, [cx - 5, by - 2, cx - 2.5, by - 29, cx + 2.5, by - 29, cx + 5, by - 2], p.wall, d);
      poly(c, [cx + 0.5, by - 29, cx + 2.5, by - 29, cx + 5, by - 2, cx + 1, by - 2], color);
      poly(c, [cx - 5, by - 33, cx, by - 38, cx + 5, by - 33, cx, by - 28], '#ffffff', d);
      poly(c, [cx, by - 38, cx + 5, by - 33, cx, by - 28], pale);
      c.fillStyle = shade(color, -0.3);
      c.fillRect(cx - 4, by - 14, 8, 2);
      return true;
    }
    case 'heart': {
      // Serce Ciszy Szklanych: biało-złota kiść kryształów w aureoli
      for (let r = 20; r > 4; r -= 4) circle(c, cx, by - 20, r, `rgba(255,${210 + r},${170 + r * 3},${0.12 + (20 - r) / 40})`);
      crystal(c, cx - 8, by - 3, 7, 18, '#fff1c8', '#ffe39a', '#3a3020');
      crystal(c, cx + 8, by - 3, 7, 20, '#fff1c8', '#ffe39a', '#3a3020');
      crystal(c, cx, by - 3, 9, 32, '#fff6dc', '#ffe7a8', '#3a3020');
      circle(c, cx, by - 22, 2.6, '#ffffff');
      return true;
    }
    case 'mill': {
      // Solny Młyn: biała sól i koło z pryzmatów, które obraca wiatr znad mgły
      oval(c, cx + 11, by - 4, 6, 4, '#f4fbfa', d, Math.PI, Math.PI * 2);
      poly(c, [cx - 7, by - 3, cx - 7, by - 18, cx + 7, by - 18, cx + 7, by - 3], '#eef6f4', d);
      poly(c, [cx - 9, by - 18, cx, by - 26, cx + 9, by - 18], color, d);
      c.fillStyle = d;
      c.fillRect(cx - 2, by - 9, 4, 6);
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        const hx = cx, hy = by - 22;
        poly(c, [hx + Math.cos(a - 0.12) * 4, hy + Math.sin(a - 0.12) * 4, hx + Math.cos(a) * 16, hy + Math.sin(a) * 16, hx + Math.cos(a + 0.12) * 4, hy + Math.sin(a + 0.12) * 4], pale, d);
      }
      circle(c, cx, by - 22, 2, color, d);
      return true;
    }
    case 'bellhouse': {
      // Dzwon Szkła: między dwiema iglicami wisi kryształowy dzwon, którego ton odpycha mgłę
      crystal(c, cx - 11, by - 2, 5, 32, color, pale, d);
      crystal(c, cx + 11, by - 2, 5, 32, color, pale, d);
      c.strokeStyle = '#dff7ff';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(cx - 10, by - 27);
      c.lineTo(cx + 10, by - 27);
      c.stroke();
      poly(c, [cx - 6, by - 11, cx - 4, by - 21, cx, by - 25, cx + 4, by - 21, cx + 6, by - 11], pale, d);
      poly(c, [cx, by - 25, cx + 4, by - 21, cx + 6, by - 11, cx + 1, by - 11], color);
      c.strokeStyle = 'rgba(160,230,245,0.85)';
      c.lineWidth = 1.5;
      for (const r of [10, 14]) {
        c.beginPath();
        c.arc(cx, by - 17, r, Math.PI * 0.62, Math.PI * 1.38);
        c.stroke();
        c.beginPath();
        c.arc(cx, by - 17, r, -0.38 * Math.PI, 0.38 * Math.PI);
        c.stroke();
      }
      return true;
    }
    case 'sawmill': {
      // Wielka Szlifiernia: tarcza ze szkła na kozłach, obok stos oszlifowanych kryształów
      c.strokeStyle = d;
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(cx - 2, by - 2);
      c.lineTo(cx + 5, by - 18);
      c.lineTo(cx + 12, by - 2);
      c.stroke();
      circle(c, cx + 5, by - 15, 8, '#9fd6e3', d);
      circle(c, cx + 5, by - 15, 5, 'rgba(255,255,255,0.35)');
      c.strokeStyle = '#ffffff';
      c.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        c.beginPath();
        c.moveTo(cx + 5 - Math.cos(a) * 7, by - 15 - Math.sin(a) * 7);
        c.lineTo(cx + 5 + Math.cos(a) * 7, by - 15 + Math.sin(a) * 7);
        c.stroke();
      }
      circle(c, cx + 5, by - 15, 1.8, color, d);
      crystal(c, cx - 13, by - 2, 5, 11, color, pale, d);
      crystal(c, cx - 8, by - 2, 5, 15, color, pale, d);
      crystal(c, cx - 10.5, by - 2, 4, 7, pale, '#ffffff', d);
      for (const [x, y] of [[-3, -21], [13, -24], [-1, -10]]) circle(c, cx + x, by + y, 0.9, '#ffffff');
      return true;
    }
    case 'armory': {
      // Zbrojownia Kryształu: graniasty bastion z ostrzami zamiast blanek i tarczami w barwie frakcji
      poly(c, [cx - 15, by - 3, cx - 15, by - 17, cx + 15, by - 17, cx + 15, by - 3], '#7fb8c8', d);
      poly(c, [cx + 4, by - 17, cx + 15, by - 17, cx + 15, by - 3, cx + 4, by - 3], '#a7d8e4');
      for (let i = 0; i < 5; i++) poly(c, [cx - 14 + i * 7, by - 17, cx - 11.5 + i * 7, by - 25 - (i % 2) * 3, cx - 9 + i * 7, by - 17], i % 2 ? color : pale, d);
      c.fillStyle = '#16303a';
      c.fillRect(cx - 3, by - 12, 6, 9);
      for (const x of [-9, 9]) poly(c, [cx + x, by - 14, cx + x + 3.5, by - 10, cx + x, by - 5, cx + x - 3.5, by - 10], color, d);
      return true;
    }
  }
  return false;
}

/** wariant budowli dla kultury innej niż Czuwający; false, gdy budowla ma wspólny wygląd */
export function drawCultureBuilding(c: Ctx, type: string, style: Style, color: string, p: Pal): boolean {
  if (style === 'spore') return drawSpore(c, type, color, p);
  if (style === 'glass') return drawGlass(c, type, color, p);
  return false;
}

/**
 * Osadnicy kultur (płótno 32×32, środek 16, ziemia 26): Grzybnia niesie worek zarodni na strzępkach,
 * Szklani prowadzą lewitujący kryształ-ziarno nowej osady.
 */
export function drawCultureSettlers(c: Ctx, style: Style, color: string): boolean {
  const x = 16;
  const y = 26;
  const dark = '#1b1622';
  if (style === 'spore') {
    for (const dx of [-5, -1, 3, 6]) {
      c.fillStyle = '#efe2d2';
      c.fillRect(x + dx - 0.8, y - 6, 1.6, 6);
    }
    oval(c, x, y - 11, 9, 6.5, color, dark);
    oval(c, x - 3, y - 13, 3.5, 2.4, shade(color, 0.3));
    for (const [dx, dy] of [[-4, -9], [2, -14], [5, -9]]) circle(c, x + dx, y + dy, 1.2, '#fff0ff');
    c.fillStyle = '#efe2d2';
    c.fillRect(x + 8, y - 5, 2.4, 5);
    cap(c, x + 9.2, y - 5, 3.6, 3, shade(color, -0.1), dark);
    return true;
  }
  if (style === 'glass') {
    oval(c, x, y - 1, 9, 2, 'rgba(159,232,255,0.45)');
    poly(c, [x - 5, y - 9, x, y - 20, x + 5, y - 9, x, y - 4], color, dark);
    poly(c, [x, y - 20, x + 5, y - 9, x, y - 4], '#e2f8ff');
    circle(c, x - 1, y - 12, 1.2, '#ffffff');
    for (const dx of [-9, 9]) {
      poly(c, [x + dx - 2.5, y, x + dx - 1.5, y - 8, x + dx + 1.5, y - 8, x + dx + 2.5, y], '#bfe9f2', dark);
      circle(c, x + dx, y - 10, 2.2, '#dff7ff', dark, 0.8);
    }
    return true;
  }
  return false;
}

/**
 * Rekwizyty osad Grzybni i Szklanych (płótno 28×28, środek 14, ziemia 24): te same miejsca co beczki,
 * stragany i latarnie Czuwających, ale z materiału swojej kultury.
 */
export function drawCultureProp(c: Ctx, kind: string, style: Style): boolean {
  if (style !== 'spore' && style !== 'glass') return false;
  const x = 14;
  const y = 24;
  const spore = style === 'spore';
  const dark = spore ? '#3a2440' : '#1e3a48';
  const main = spore ? '#c95bd6' : '#5fd3e6';
  const pale = spore ? '#e9dccb' : '#e2f8ff';
  const glow = spore ? '#fff0ff' : '#ffffff';
  c.fillStyle = 'rgba(10,10,20,0.3)';
  c.beginPath();
  c.ellipse(x + 1, y - 1, 7, 2, 0, 0, Math.PI * 2);
  c.fill();
  switch (kind) {
    case 'barrels':
      // worki zarodni albo skrzynki z kryształu
      for (const [dx, dy] of [[-4, 0], [3, 0], [-0.5, -5]]) {
        if (spore) {
          oval(c, x + dx, y + dy - 4, 3.4, 3.8, shade(main, -0.15), dark);
          circle(c, x + dx - 1, y + dy - 5, 0.9, glow);
        } else {
          poly(c, [x + dx - 3, y + dy, x + dx - 3, y + dy - 6, x + dx + 3, y + dy - 6, x + dx + 3, y + dy], '#9fd6e3', dark);
          poly(c, [x + dx, y + dy - 6, x + dx + 3, y + dy - 6, x + dx + 3, y + dy, x + dx, y + dy], pale);
        }
      }
      return true;
    case 'well':
      // źródło: świecąca sadzawka w kręgu grzybów albo kryształowa misa
      oval(c, x, y - 4, 7, 3.2, spore ? shade(main, -0.5) : '#7fb8c8', dark);
      oval(c, x, y - 4.5, 4.8, 1.8, '#9fe8ff');
      if (spore) for (const dx of [-6, 6]) {
        c.fillStyle = pale;
        c.fillRect(x + dx - 0.8, y - 9, 1.6, 4);
        cap(c, x + dx, y - 9, 2.8, 2.2, main, dark);
      } else for (const dx of [-6, 6]) crystal(c, x + dx, y - 4, 3, 10, main, pale, dark);
      return true;
    case 'stall':
      // stragan: lada pod kapeluszem grzyba albo pod kryształowym daszkiem, z towarem
      c.fillStyle = spore ? shade(main, -0.55) : '#7fb8c8';
      c.fillRect(x - 8, y - 7, 16, 5);
      c.strokeStyle = dark;
      c.strokeRect(x - 8, y - 7, 16, 5);
      c.fillStyle = spore ? pale : '#dff7ff';
      c.fillRect(x - 1, y - 15, 2, 8);
      if (spore) cap(c, x, y - 15, 10, 4.5, main, dark);
      else poly(c, [x - 10, y - 14, x, y - 19, x + 10, y - 14], main, dark);
      circle(c, x - 4, y - 8, 1.5, spore ? '#d9f59a' : '#ffffff');
      circle(c, x + 1, y - 8, 1.5, spore ? '#f2c8f5' : '#b99cff');
      circle(c, x + 5, y - 8, 1.5, spore ? '#e9dccb' : '#9fe8ff');
      return true;
    case 'haystack':
      // kopczyk białej grzybni albo pryzma soli
      oval(c, x, y - 3, 7, 6, spore ? '#f1e6f2' : '#f4fbfa', dark, Math.PI, Math.PI * 2);
      c.strokeStyle = spore ? '#c9a7c9' : '#bfe9f2';
      c.beginPath();
      c.moveTo(x - 4, y - 5);
      c.lineTo(x + 3, y - 7);
      c.stroke();
      return true;
    case 'banner':
      // proporzec na trzonie grzyba albo na krysztale
      c.fillStyle = spore ? pale : '#dff7ff';
      c.fillRect(x - 1, y - 22, 2, 22);
      if (spore) cap(c, x, y - 21, 3.5, 2.6, main, dark);
      else poly(c, [x - 2.5, y - 21, x, y - 25, x + 2.5, y - 21], main, dark);
      c.fillStyle = '#ffffff';
      c.fillRect(x + 1, y - 19, 8, 9);
      poly(c, [x + 1, y - 10, x + 9, y - 10, x + 5, y - 7], '#ffffff');
      return true;
    case 'lamp':
      // świecący grzybek albo kryształ światła na słupku
      if (spore) {
        c.fillStyle = pale;
        c.fillRect(x - 1, y - 12, 2, 12);
        circle(c, x, y - 13, 5, 'rgba(217,245,154,0.4)');
        cap(c, x, y - 12, 4.5, 3.6, '#d9f59a', dark);
      } else {
        c.fillStyle = '#7fb8c8';
        c.fillRect(x - 1, y - 14, 2, 14);
        circle(c, x, y - 17, 4.5, 'rgba(255,255,255,0.35)');
        poly(c, [x - 2.5, y - 16, x, y - 21, x + 2.5, y - 16, x, y - 13], '#ffffff', dark);
      }
      return true;
    case 'scarecrow':
      // straż pola: strzępkowy wartownik albo pryzmatyczny totem
      if (spore) {
        c.fillStyle = pale;
        c.fillRect(x - 1.2, y - 16, 2.4, 16);
        cap(c, x, y - 16, 5, 3.6, main, dark);
        for (const dx of [-4, 4]) curve(c, [x, y - 11, x + dx, y - 12, x + dx * 1.6, y - 8], pale, 1.2);
      } else crystal(c, x, y, 5, 17, main, pale, dark);
      return true;
    case 'logs':
      // pęk korzeni albo płyty oszlifowanego szkła
      for (let i = 0; i < 3; i++) {
        if (spore) curve(c, [x - 7, y - 2 - i * 3, x, y - 5 - i * 3, x + 7, y - 2 - i * 3], shade(main, -0.45), 2.2);
        else poly(c, [x - 7 + i, y - 2 - i * 3, x - 5 + i, y - 4.5 - i * 3, x + 6 - i, y - 4.5 - i * 3, x + 7 - i, y - 2 - i * 3], i % 2 ? main : pale, dark);
      }
      return true;
    case 'laundry':
      // sznur z suszącymi się zarodniami albo dzwonki z pryzmatów
      c.fillStyle = spore ? pale : '#7fb8c8';
      c.fillRect(x - 9, y - 14, 1.5, 14);
      c.fillRect(x + 7.5, y - 14, 1.5, 14);
      c.strokeStyle = spore ? '#d8c0d8' : '#dff7ff';
      c.beginPath();
      c.moveTo(x - 8, y - 13);
      c.quadraticCurveTo(x, y - 10, x + 8, y - 13);
      c.stroke();
      for (const dx of [-5, -1, 3]) {
        if (spore) oval(c, x + dx + 1, y - 9, 1.8, 2.4, dx === -1 ? main : '#f2c8f5', dark);
        else poly(c, [x + dx, y - 11, x + dx + 1.5, y - 7, x + dx + 3, y - 11], dx === -1 ? main : '#ffffff', dark);
      }
      return true;
  }
  return false;
}
