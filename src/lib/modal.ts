/**
 * Fenêtre modale accessible, à poser sur l'élément `role="dialog"` : `use:modal={fermer}`.
 * - le focus entre dans la fenêtre à l'ouverture (élément `autofocus`, sinon la fenêtre elle-même) ;
 * - Tab et Maj+Tab restent dans la fenêtre ;
 * - Échap ferme (si une fonction est donnée) sans déclencher les raccourcis de l'atelier derrière ;
 * - à la fermeture, le focus revient à l'élément qui l'a ouverte.
 * Les fenêtres s'empilent : seule la dernière ouverte réagit au clavier.
 */
const FOCUSABLE = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])', 'select:not([disabled])',
  'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])',
].join(',');

const stack: HTMLElement[] = [];

export function modal(node: HTMLElement, onclose?: (() => void) | null) {
  let close = onclose;
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  node.setAttribute('aria-modal', 'true');
  if (!node.hasAttribute('tabindex')) node.tabIndex = -1;
  stack.push(node);

  const focusables = () => [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);

  // Après le montage (et l'éventuel `autofocus` posé par Svelte)
  queueMicrotask(() => {
    if (!node.isConnected || node.contains(document.activeElement)) return;
    (node.querySelector<HTMLElement>('[autofocus]') ?? node).focus({ preventScroll: true });
  });

  function onKey(e: KeyboardEvent) {
    if (stack[stack.length - 1] !== node) return;
    if (e.key === 'Escape') {
      if (!close) return;
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === 'Tab') {
      const list = focusables();
      if (!list.length) return e.preventDefault();
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement;
      if (!node.contains(active)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && (active === first || active === node)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }
  // Phase de capture : passe avant les raccourcis clavier de l'atelier
  document.addEventListener('keydown', onKey, true);

  return {
    update(fn?: (() => void) | null) {
      close = fn;
    },
    destroy() {
      document.removeEventListener('keydown', onKey, true);
      const i = stack.indexOf(node);
      if (i >= 0) stack.splice(i, 1);
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    },
  };
}
