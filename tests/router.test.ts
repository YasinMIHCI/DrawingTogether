import { expect, it } from 'vitest';
import { parseHash } from '../src/lib/router.svelte';

it('parses hash routes', () => {
  expect(parseHash('')).toBe('home');
  expect(parseHash('#/draw')).toBe('draw');
  expect(parseHash('#/shared/ABCD')).toBe('shared');
  expect(parseHash('#/week')).toBe('week');
  expect(parseHash('#/nope')).toBe('home');
});

import { parseParam } from '../src/lib/router.svelte';
it('parses the route parameter', () => {
  expect(parseParam('#/shared/ABC123')).toBe('ABC123');
  expect(parseParam('#/shared')).toBe('');
});

import { parentRoute } from '../src/lib/router.svelte';
it('goes up one level inside the site', () => {
  expect(parentRoute('post', 'x')).toBe('feed');
  expect(parentRoute('c', 'x')).toBe('communities');
  expect(parentRoute('messages', 'x')).toBe('messages');
  expect(parentRoute('messages', '')).toBe('home');
  expect(parentRoute('settings', '')).toBe('home');
});
