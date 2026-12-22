/**
 * Défilement d'une page à l'autre : une nouvelle page commence en haut, et « précédent » du navigateur
 * ramène là où l'on était (le fil, par exemple, une fois ses dessins rechargés).
 */
const places = new Map<number, number>();
let next = 1;
let key = 0;
let restoring = 0;

export function initScroll(): void {
  history.scrollRestoration = 'manual';
  history.replaceState({ ...history.state, place: 0 }, '');
  addEventListener('scroll', () => !restoring && places.set(key, scrollY), { passive: true });
  addEventListener('hashchange', () => {
    clearInterval(restoring);
    restoring = 0;
    const known = (history.state as { place?: number } | null)?.place;
    if (known === undefined) {
      key = next++;
      history.replaceState({ ...history.state, place: key }, '');
      scrollTo(0, 0);
      return;
    }
    key = known;
    const y = places.get(key) ?? 0;
    // Le contenu arrive après la page : on attend qu'elle soit assez haute (2 s au plus)
    let tries = 0;
    const stop = () => {
      clearInterval(restoring);
      restoring = 0;
      removeEventListener('wheel', stop);
      removeEventListener('touchstart', stop);
    };
    addEventListener('wheel', stop, { passive: true });
    addEventListener('touchstart', stop, { passive: true });
    restoring = window.setInterval(() => {
      scrollTo(0, y);
      if (Math.abs(scrollY - y) < 2 && ++tries > 3 || ++tries > 40) stop();
    }, 50);
  });
}
