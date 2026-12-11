import { describe, expect, it } from 'vitest';
import { accountEmail, isValidUsername, normalizeUsername } from '../src/social/username';
import { customAvatar } from '../src/social/avatarRule';

describe('usernames', () => {
  it('normalizes and validates', () => {
    expect(normalizeUsername(' Yasin_Mihçi ')).toBe('yasin_mihci');
    expect(normalizeUsername('Léa 2!')).toBe('lea2');
    expect(isValidUsername('lea2')).toBe(true);
    expect(isValidUsername('ab')).toBe(false);
    expect(isValidUsername('a'.repeat(21))).toBe(false);
    expect(accountEmail('lea2')).toBe('lea2@users.drawingtogether.app');
  });
});

describe('avatar shown for a member', () => {
  const base = 'https://x.test/avatars/u/avatar.png?v=1';
  it('shows an imported photo or drawing, even with a Bouille', () => {
    expect(customAvatar(`${base}&k=custom`, true)).toBe(`${base}&k=custom`);
    expect(customAvatar(`${base}&k=custom`, false)).toBe(`${base}&k=custom`);
  });
  it('never shows the PNG snapshot of the Bouille: the Bouille itself is drawn', () => {
    expect(customAvatar(`${base}&k=bouille`, true)).toBeNull();
    expect(customAvatar(`${base}&k=bouille`, false)).toBeNull();
  });
  it('keeps old unmarked images only when there is no Bouille', () => {
    expect(customAvatar(base, false)).toBe(base);
    expect(customAvatar(base, true)).toBeNull();
    expect(customAvatar(null, true)).toBeNull();
  });
});
