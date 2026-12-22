import { describe, expect, it } from 'vitest';
import { mapError } from '../src/social/authErrors';

describe('cause affichée quand la connexion au compte échoue', () => {
  it('serveur injoignable : ce n’est ni le mot de passe ni la connexion de l’appareil', () => {
    for (const m of ['Failed to fetch', 'Load failed', 'TypeError: NetworkError when attempting to fetch resource.', 'HTTP 503', 'Bad Gateway'])
      expect(mapError(m, true)).toBe('server');
  });
  it('appareil hors ligne', () => expect(mapError('Failed to fetch', false)).toBe('network'));
  it('refus du serveur', () => {
    expect(mapError('Invalid login credentials', true)).toBe('badLogin');
    expect(mapError('User already registered', true)).toBe('taken');
    expect(mapError('Password should be at least 8 characters', true)).toBe('weakPassword');
    expect(mapError('Could not find the function public.x in the schema cache', true)).toBe('setupMissing');
  });
});
