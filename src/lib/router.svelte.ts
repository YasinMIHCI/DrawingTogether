/** Routage par hash (#/draw…) : compatible GitHub Pages sans configuration serveur. */
export type Route = 'home' | 'draw' | 'shared' | 'games' | 'settings' | 'gallery' | 'pen-test'
  | 'account' | 'friends' | 'messages' | 'feed' | 'u' | 'bouille' | 'notifications' | 'post' | 'communities' | 'c' | 'moderation' | 'week';

const ROUTES: Route[] = ['home', 'draw', 'shared', 'games', 'settings', 'gallery', 'pen-test', 'account', 'friends', 'messages', 'feed', 'u', 'bouille', 'notifications', 'post', 'communities', 'c', 'moderation', 'week'];

export function parseHash(hash: string): Route {
  const name = hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  return (ROUTES as string[]).includes(name) ? (name as Route) : 'home';
}

/** Paramètre après la route : #/shared/ABC123 → « ABC123 ». */
export function parseParam(hash: string): string {
  return decodeURIComponent(hash.replace(/^#\/?/, '').split('/')[1]?.split('?')[0] ?? '');
}

/** `from` : page d'où l'on vient (adresse complète), pour y revenir après la connexion. */
export const router = $state({ route: parseHash(location.hash), param: parseParam(location.hash), from: '' });
let current = location.hash;

window.addEventListener('hashchange', () => {
  router.from = current;
  current = location.hash;
  router.route = parseHash(location.hash);
  router.param = parseParam(location.hash);
});

/**
 * Page du dessus : « Retour » remonte d'un niveau dans le site (publication → fil, salon → salons…)
 * au lieu de rejouer l'historique du navigateur, qui pouvait faire sortir du site.
 */
export function parentRoute(route: Route, param: string): Route {
  if (route === 'post') return 'feed';
  if (route === 'c') return 'communities';
  if (route === 'u') return 'friends';
  if (route === 'pen-test') return 'settings';
  if (route === 'messages' && param) return 'messages';
  return 'home';
}

export function href(route: Route): string {
  return route === 'home' ? '#/' : `#/${route}`;
}

export function navigate(route: Route): void {
  location.hash = href(route);
}
