const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]';

/**
 * Fenêtre du site au clavier : le focus y entre, Tab y tourne en rond, Échap la ferme,
 * et le focus revient à l'élément qui l'avait ouverte.
 */
export function modal(node: HTMLElement, close: () => void) {
  const opener = document.activeElement as HTMLElement | null;
  let onclose = close;
  node.tabIndex = -1;
  if (!node.contains(opener)) node.focus({ preventScroll: true });
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onclose();
    } else if (e.key === 'Tab') {
      const all = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null);
      if (!all.length) return;
      const first = all[0];
      const last = all[all.length - 1];
      const at = document.activeElement;
      if (e.shiftKey ? at === first || at === node : at === last) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    }
  }
  node.addEventListener('keydown', key);
  return {
    update(f: () => void) {
      onclose = f;
    },
    destroy() {
      node.removeEventListener('keydown', key);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    },
  };
}
