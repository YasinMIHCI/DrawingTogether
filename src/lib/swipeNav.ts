/**
 * Téléphone : glisser le doigt vers la gauche / la droite passe à l'onglet du bas voisin
 * (Accueil ↔ Fil ↔ Messages ↔ Moi), comme dans les applis.
 *
 * Le geste est ignoré quand il commence sur quelque chose qui se sert déjà du glissement : toile ou 3D (canvas),
 * champ de texte, curseur, zone qui défile de côté, élément marqué `data-no-swipe`, ou bord de l'écran
 * (retour arrière du téléphone).
 */

/** Indice de la page dans les onglets (`current`), et adresse de l'onglet voisin (`target`). */
export interface SwipeTabs {
  current(): number;
  target(index: number): string | null;
}

const MIN_DX = 70;
const EDGE = 24;

export function blocksSwipe(el: Element | null, stop: Element): boolean {
  for (let n = el; n && n !== stop; n = n.parentElement) {
    if (n instanceof HTMLCanvasElement || n.matches('input, textarea, select, [contenteditable], [data-no-swipe], [role="slider"]')) return true;
    const s = getComputedStyle(n);
    if ((s.overflowX === 'auto' || s.overflowX === 'scroll') && n.scrollWidth > n.clientWidth + 2) return true;
    if (s.touchAction === 'none') return true;
  }
  return false;
}

/** Décide si un mouvement du doigt est un glissement de côté : -1 (onglet précédent), 1 (suivant) ou 0. */
export function swipeDirection(dx: number, dy: number, ms: number): -1 | 0 | 1 {
  if (Math.abs(dx) < MIN_DX || Math.abs(dx) < Math.abs(dy) * 2 || ms > 700) return 0;
  return dx < 0 ? 1 : -1;
}

export function swipeNav(node: HTMLElement, tabs: SwipeTabs) {
  const phone = matchMedia('(max-width: 640px)');
  // Évènements tactiles (et non « pointer ») : ils continuent même quand le navigateur fait défiler une liste
  let start: { x: number; y: number; t: number } | null = null;
  let follow = false;

  const reset = () => {
    node.style.transition = 'transform 0.18s ease-out';
    node.style.transform = '';
    start = null;
    follow = false;
  };

  function down(e: TouchEvent) {
    if (e.touches.length !== 1 || !phone.matches || tabs.current() < 0) return (start = null);
    const p = e.touches[0];
    if (p.clientX < EDGE || p.clientX > innerWidth - EDGE) return;
    if (blocksSwipe(e.target as Element, node)) return;
    start = { x: p.clientX, y: p.clientY, t: e.timeStamp };
  }
  function move(e: TouchEvent) {
    if (!start) return;
    if (e.touches.length !== 1) return reset();
    const p = e.touches[0];
    const dx = p.clientX - start.x;
    const dy = p.clientY - start.y;
    // Défilement vertical : on laisse la page défiler
    if (!follow && Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) return (start = null);
    if (!follow && Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy) * 1.5) follow = true;
    if (follow) {
      // La page suit un peu le doigt (freinée), pour sentir le geste
      const i = tabs.current();
      const k = tabs.target(dx < 0 ? i + 1 : i - 1) ? 0.35 : 0.12;
      node.style.transition = 'none';
      node.style.transform = `translateX(${Math.max(-90, Math.min(90, dx * k))}px)`;
    }
  }
  function up(e: TouchEvent) {
    if (!start) return;
    const p = e.changedTouches[0];
    const dir = follow && p ? swipeDirection(p.clientX - start.x, p.clientY - start.y, e.timeStamp - start.t) : 0;
    reset();
    if (!dir) return;
    const to = tabs.target(tabs.current() + dir);
    if (to) location.hash = to;
  }

  node.addEventListener('touchstart', down, { passive: true });
  node.addEventListener('touchmove', move, { passive: true });
  node.addEventListener('touchend', up);
  node.addEventListener('touchcancel', reset);
  return {
    destroy() {
      node.removeEventListener('touchstart', down);
      node.removeEventListener('touchmove', move);
      node.removeEventListener('touchend', up);
      node.removeEventListener('touchcancel', reset);
    },
  };
}
