// Lekkie dymki interfejsu: pokazują się po najechaniu na element z atrybutem
// data-tip (zwykły tekst, "\n" = nowa linia) albo data-tipfn="nazwa:argument" (treść liczona na żywo).
// Treść odświeża się, gdy panel pod kursorem zostanie przerysowany.

type Provider = (arg: string) => string;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export class Tips {
  private box: HTMLDivElement;
  private target: HTMLElement | null = null;
  private providers: Record<string, Provider> = {};
  private mx = 0;
  private my = 0;
  private shownAt = 0;

  constructor(root: HTMLElement) {
    this.box = document.createElement('div');
    this.box.className = 'tipbox';
    root.appendChild(this.box);
    root.addEventListener('mouseover', (e) => {
      const t = (e.target as HTMLElement).closest('[data-tip],[data-tipfn]') as HTMLElement | null;
      if (t !== this.target) this.show(t);
    });
    root.addEventListener('mouseleave', () => this.show(null));
    window.addEventListener('mousemove', (e) => {
      this.mx = e.clientX;
      this.my = e.clientY;
    });
    root.addEventListener('pointerdown', () => this.show(null));
  }

  register(name: string, fn: Provider): void {
    this.providers[name] = fn;
  }

  /** wywoływane przy każdym odświeżeniu interfejsu */
  refresh(): void {
    if (!this.target) return;
    if (!this.target.isConnected) {
      // panel przerysowany: odnajdź element pod kursorem
      const el = document.elementFromPoint(this.mx, this.my) as HTMLElement | null;
      const t = el?.closest('[data-tip],[data-tipfn]') as HTMLElement | null;
      this.show(t, true);
      return;
    }
    // panel schowany pod kursorem (np. klawiszem): dymek znika razem z nim
    if (!this.target.getClientRects().length) {
      this.show(null);
      return;
    }
    if (this.target.dataset.tipfn) this.render();
  }

  private show(t: HTMLElement | null, keep = false): void {
    this.target = t;
    if (!t) {
      this.box.classList.remove('on');
      return;
    }
    if (!keep) this.shownAt = performance.now();
    this.render();
  }

  private render(): void {
    const t = this.target!;
    let html = '';
    if (t.dataset.tipfn) {
      const [name, ...rest] = t.dataset.tipfn.split(':');
      html = this.providers[name]?.(rest.join(':')) ?? '';
    } else if (t.dataset.tip) {
      const [head, ...body] = t.dataset.tip.split('\n');
      html = `<b>${esc(head)}</b>${body.length ? `<div>${body.map(esc).join('<br>')}</div>` : ''}`;
    }
    if (!html) {
      this.box.classList.remove('on');
      return;
    }
    if (this.box.innerHTML !== html) this.box.innerHTML = html;
    this.box.classList.add('on');
    // pozycja: nad elementem, a gdy brak miejsca, pod nim
    const r = t.getBoundingClientRect();
    const bw = this.box.offsetWidth;
    const bh = this.box.offsetHeight;
    let x = r.left + r.width / 2 - bw / 2;
    let y = r.top - bh - 10;
    if (y < 52) y = r.bottom + 10;
    // w bocznym panelu dymek wychodzi w prawo, żeby nie zasłaniać treści
    const side = t.closest('.sel') as HTMLElement | null;
    if (side) {
      x = side.getBoundingClientRect().right + 10;
      y = Math.min(window.innerHeight - bh - 10, Math.max(56, r.top - 8));
    }
    x = Math.max(8, Math.min(window.innerWidth - bw - 8, x));
    this.box.style.left = `${x}px`;
    this.box.style.top = `${y}px`;
    void this.shownAt;
  }
}
