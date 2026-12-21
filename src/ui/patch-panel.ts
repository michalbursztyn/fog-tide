/** Aktualizacja istniejących węzłów: przewinięcie, fokus i naciśnięty przycisk pozostają na miejscu. */
export function patchPanel(root: HTMLElement, html: string): void {
  const template = document.createElement('template');
  template.innerHTML = html;
  patchChildren(root, template.content);
}

function patchChildren(current: Node, next: Node): void {
  const incoming = [...next.childNodes];
  for (let i = 0; i < incoming.length; i++) {
    const to = incoming[i], from = current.childNodes[i];
    if (!from) { current.appendChild(to.cloneNode(true)); continue; }
    if (from.nodeType !== to.nodeType || from.nodeName !== to.nodeName) {
      current.replaceChild(to.cloneNode(true), from);
    } else if (from instanceof Element && to instanceof Element) {
      for (const attr of [...from.attributes]) {
        // Rozwinięcie szczegółów należy do użytkownika, nie odświeżania danych.
        if (attr.name === 'open' && from.tagName === 'DETAILS') continue;
        if (!to.hasAttribute(attr.name)) from.removeAttribute(attr.name);
      }
      for (const attr of [...to.attributes]) {
        if (attr.name === 'open' && from.tagName === 'DETAILS') continue;
        if (from.getAttribute(attr.name) !== attr.value) from.setAttribute(attr.name, attr.value);
      }
      patchChildren(from, to);
    } else if (from.nodeValue !== to.nodeValue) from.nodeValue = to.nodeValue;
  }
  while (current.childNodes.length > incoming.length) current.lastChild!.remove();
}
