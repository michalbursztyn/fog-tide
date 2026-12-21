// Jeden właściciel okna blokującego mapę, wspólny dla UI gry i sesji.
type Owner = 'game' | 'network';
let active: { owner: Owner; close: () => void; dismiss: () => void; focus: Element | null; element?: HTMLElement } | null = null;
const listeners = new Set<() => void>();
export function onModalOpen(listener: () => void): void { listeners.add(listener); }

export function claimModal(owner: Owner, close: () => void, dismiss = close): void {
  const previous = active;
  const opener = document.activeElement;
  active = { owner, close, dismiss, focus: opener instanceof HTMLElement && opener.matches(':focus-visible') ? opener : null };
  if (previous && previous.owner !== owner) previous.close();
  for (const listener of listeners) listener();
}
export function releaseModal(owner: Owner): void {
  if (active?.owner !== owner) return;
  const focus = active.focus;
  active = null;
  if (focus instanceof HTMLElement && focus.isConnected) focus.focus({ preventScroll: true });
}
export function setModalElement(owner: Owner, element: HTMLElement): void {
  if (active?.owner !== owner) return;
  active.element = element;
  element.setAttribute('role', 'dialog');
  element.setAttribute('aria-modal', 'true');
  element.setAttribute('aria-label', element.querySelector('h1')?.textContent ?? 'Okno gry');
  element.tabIndex = -1;
  element.focus({ preventScroll: true });
}
export const modalOpen = (): boolean => active !== null;
export function dismissModal(): boolean {
  if (!active) return false;
  active.dismiss();
  return true;
}

if (typeof document !== 'undefined') document.addEventListener('keydown', e => {
  if (e.key !== 'Tab' || !active?.element) return;
  const root = active.element;
  const targets = [...root.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], summary, [tabindex="0"]')]
    .filter(el => el.getClientRects().length > 0);
  const first = targets[0], last = targets.at(-1);
  if (!first) { e.preventDefault(); return; }
  if (!root.contains(document.activeElement) || document.activeElement === root || (!e.shiftKey && document.activeElement === last) || (e.shiftKey && document.activeElement === first)) {
    e.preventDefault();
    (e.shiftKey ? last! : first).focus();
  }
}, true);
