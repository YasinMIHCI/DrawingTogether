import type { Key } from './i18n/i18n.svelte';
import { href, parseHash, router, type Route } from './router.svelte';

/** Pages où le bouton « retour » de l'atelier peut ramener, avec leur nom. */
const ORIGINS: Partial<Record<Route, Key>> = {
  home: 'nav.home', gallery: 'gallery.title', feed: 'nav.feed', post: 'nav.back', u: 'nav.back', c: 'nav.back',
  communities: 'nav.communities', messages: 'nav.messages', notifications: 'nav.notifications', friends: 'nav.friends',
  games: 'home.games.title', bouille: 'bou.title', settings: 'nav.settings',
};

/** Où ramène le bouton « retour » de l'atelier : la page d'où l'on vient (ex. « Mes dessins »), sinon l'accueil. */
export function backTarget(): { hash: string; route: Route; label: Key } {
  const route = parseHash(router.from);
  const label = ORIGINS[route];
  if (router.from && route !== router.route && label) return { hash: router.from, route, label };
  return { hash: href('home'), route: 'home', label: 'nav.home' };
}
