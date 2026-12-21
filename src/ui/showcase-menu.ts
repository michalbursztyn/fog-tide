import { SETUP, normalizeSetup, seedFrom } from '../sim/setup';
import { createShowcaseWorld } from '../sim/showcase-world';
import { lastSetup, setupRows } from './newgame';

export const randomShowcaseSeed=()=>Math.floor(Math.random()*1e9);
export function showcaseMenuHtml():string {
  return `<div class="modal f-panel f-brass showcase-menu"><header class="screen-head"><div class="sh-title"><span class="ico ico-l ico-eye"></span><div><h1 class="title">Przegląd świata</h1><p class="sub">Dwa lokalne warianty, te same narzędzia. Czas zatrzymany na starcie; pełna widoczność także podczas symulacji. Zapisy partii są chronione.</p></div></div></header><div class="screen-body">
    <section><h2>A. Wystawa zawartości</h2><p>Uporządkowane eksponaty aktualnej gry, porównania poziomów i stanów oraz duży plac prób.</p><label class="hint"><input type="checkbox" data-showcase-archive> Dołącz archiwum dawnych ras i karawany</label><div class="row"><button class="btn btn-primary" data-act="showcase-exhibition">Otwórz wystawę</button></div></section>
    <section><h2>B. Zwykły świat z narzędziami przeglądu</h2><p>Normalny generator nowej partii, naturalne rozmieszczenie zawartości. Brakujące w losowaniu modele możesz dodać ręcznie.</p><div class="setup">${setupRows(lastSetup())}</div>
    <label class="setup-row"><span class="setup-title">Ziarno świata</span><input id="seed" class="seed field-input" value="${randomShowcaseSeed()}" maxlength="40" aria-label="Ziarno świata"></label><div class="row"><button class="btn btn-s" data-act="showcase-seed-random">Losuj ziarno</button><button class="btn btn-s" data-act="showcase-seed-copy">Kopiuj ziarno</button></div><p class="hint">Liczba lub słowo. To samo ziarno i te same ustawienia odtwarzają świat.</p><div class="row"><button class="btn btn-primary" data-act="showcase-world">Wygeneruj zwykły świat</button></div></section></div><footer class="screen-foot"><span></span><button class="btn" data-act="back">Wróć</button></footer></div>`;
}
export function showcaseWorldFromScreen(root:ParentNode) {
  const setup=normalizeSetup(null);
  for(const b of root.querySelectorAll<HTMLElement>('[data-act="setup"].on')){const key=SETUP.find(g=>g.key===b.dataset.k)?.key;if(key)setup[key]=Number(b.dataset.i);}
  const text=root.querySelector<HTMLInputElement>('#seed')?.value.trim()??'';
  return createShowcaseWorld(text?seedFrom(text):randomShowcaseSeed(),setup);
}
