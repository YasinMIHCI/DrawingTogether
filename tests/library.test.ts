import { describe, expect, it } from 'vitest';
import { STARTERS, decodeShare, encodeShare } from '../src/bouille/library';
import { randomBouille, stringifyBouille } from '../src/bouille/model';

describe('bibliothèque de Bouilles', () => {
  it('code de partage : aller-retour, sans les peintures', async () => {
    const b = randomBouille();
    b.body.o = 7;
    b.body.x = 3;
    b.paint = 'data:image/png;base64,AAAA';
    const code = await encodeShare(b);
    expect(code.startsWith('B1')).toBe(true);
    expect(code.length).toBeLessThan(900);
    const back = await decodeShare(`https://exemple.fr/#/bouille/${code}`);
    expect(back).not.toBeNull();
    const { paint: _p, ...rest } = b;
    expect(stringifyBouille(back!)).toBe(stringifyBouille({ ...rest } as typeof b));
  });
  it('code invalide', async () => {
    expect(await decodeShare('bonjour')).toBeNull();
    expect(await decodeShare('B1zzzzzzzzzzzz')).toBeNull();
  });
  it('les Bouilles de départ sont valides', () => {
    for (const s of STARTERS) expect(s.b().v).toBe(1);
  });
});
