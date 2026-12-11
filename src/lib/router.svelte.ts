/** Routage par hash (#/draw…) : compatible GitHub Pages sans configuration serveur. */
export type Route = 'home' | 'draw' | 'shared' | 'games' | 'settings' | 'gallery' | 'pen-test'
  | 'account' | 'friends' | 'messages' | 'feed' | 'u' | 'bouille' | 'notifications' | 'post' | 'communities' | 'c' | 'moderation' | 'tools' | 'class';

const ROUTES: Route[] = ['home', 'draw', 'shared', 'games', 'settings', 'gallery', 'pen-test', 'account', 'friends', 'messages', 'feed', 'u', 'bouille', 'notifications', 'post', 'communities', 'c', 'moderation', 'tools', 'class'];

export function parseHash(hash: string): Route {
  const name = hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  return (ROUTES as string[]).includes(name) ? (name as Route) : 'home';
}

/** Paramètre après la route : #/shared/ABC123 → « ABC123 ». */
export function parseParam(hash: string): string {
  return decodeURIComponent(hash.replace(/^#\/?/, '').split('/')[1]?.split('?')[0] ?? '');
}

/** `from` = adresse de la dernière page d'une autre route (d'où l'on vient). */
export const router = $state({ route: parseHash(location.hash), param: parseParam(location.hash), from: '' });

let current = location.hash;
window.addEventListener('hashchange', () => {
  const prev = current;
  current = location.hash;
  const route = parseHash(current);
  if (route !== parseHash(prev)) router.from = prev || '#/';
  router.route = route;
  router.param = parseParam(current);
});

export function href(route: Route): string {
  return route === 'home' ? '#/' : `#/${route}`;
}

export function navigate(route: Route): void {
  location.hash = href(route);
}
