import { expect, it } from 'vitest';
import { parseHash } from '../src/lib/router.svelte';

it('parses hash routes', () => {
  expect(parseHash('')).toBe('home');
  expect(parseHash('#/draw')).toBe('draw');
  expect(parseHash('#/shared/ABCD')).toBe('shared');
  expect(parseHash('#/nope')).toBe('home');
});

import { parseParam } from '../src/lib/router.svelte';
it('parses the route parameter', () => {
  expect(parseParam('#/shared/ABC123')).toBe('ABC123');
  expect(parseParam('#/shared')).toBe('');
});

import { router } from '../src/lib/router.svelte';
import { backTarget } from '../src/lib/backTarget';
async function go(hash: string) {
  location.hash = hash;
  await new Promise((r) => setTimeout(r, 0));
}
it("remembers the page the editor was opened from", async () => {
  await go('#/gallery');
  await go('#/draw/abc');
  expect(router.from).toBe('#/gallery');
  expect(backTarget()).toEqual({ hash: '#/gallery', route: 'gallery', label: 'gallery.title' });
  // Changer de dessin dans l'atelier ne change pas la page d'origine
  await go('#/draw/def');
  expect(backTarget().hash).toBe('#/gallery');
  // Venir d'une page sans retour utile (ex. compte) : l'accueil
  await go('#/account');
  await go('#/draw');
  expect(backTarget()).toEqual({ hash: '#/', route: 'home', label: 'nav.home' });
});
