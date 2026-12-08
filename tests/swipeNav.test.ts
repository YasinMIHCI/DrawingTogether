import { describe, expect, it } from 'vitest';
import { swipeDirection } from '../src/lib/swipeNav';

describe('swipe between tabs', () => {
  it('reads a quick horizontal swipe as next / previous tab', () => {
    expect(swipeDirection(-120, 10, 250)).toBe(1); // vers la gauche : onglet suivant
    expect(swipeDirection(120, -20, 250)).toBe(-1);
  });
  it('ignores short, slow or mostly vertical moves', () => {
    expect(swipeDirection(-40, 0, 200)).toBe(0);
    expect(swipeDirection(-120, 80, 200)).toBe(0);
    expect(swipeDirection(-120, 0, 1500)).toBe(0);
  });
});
