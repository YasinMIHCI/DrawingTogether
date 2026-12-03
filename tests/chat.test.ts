import { describe, expect, it } from 'vitest';
import { randomBouille, stringifyBouille } from '../src/bouille/model';
import { bouilleFromParam, bouilleInHash, bouilleLink, getDraft, internalHash, linkify, setDraft } from '../src/social/chat';

const BASE = 'https://exemple.fr/app/';

describe('discussion : liens', () => {
  it('découpe le texte et les liens, sans la ponctuation finale', () => {
    expect(linkify('Regarde https://a.com/x. Super !', BASE)).toEqual([
      { text: 'Regarde ' },
      { url: 'https://a.com/x', label: 'https://a.com/x', internal: null },
      { text: '. Super !' },
    ]);
  });
  it('garde la parenthèse qui ferme une parenthèse du lien', () => {
    const [, l] = linkify('(voir https://fr.wikipedia.org/wiki/Chat_(animal))', BASE);
    expect(l).toMatchObject({ url: 'https://fr.wikipedia.org/wiki/Chat_(animal)' });
  });
  it('reconnaît les liens du site (ouverts dans l’appli)', () => {
    expect(internalHash(`${BASE}#/u/lea`, BASE)).toBe('#/u/lea');
    expect(internalHash(BASE, BASE)).toBe('#/');
    expect(internalHash('https://autre.fr/app/#/u/lea', BASE)).toBeNull();
    expect(linkify(`${BASE}#/feed`, BASE)).toEqual([{ url: `${BASE}#/feed`, label: `${BASE}#/feed`, internal: '#/feed' }]);
  });
  it('ignore ce qui n’est pas http(s)', () => {
    expect(linkify('javascript:alert(1) ftp://x', BASE)).toEqual([{ text: 'javascript:alert(1) ftp://x' }]);
  });
});

describe('discussion : Bouilles partagées', () => {
  it('relit la Bouille d’un lien de partage', () => {
    const b = randomBouille();
    const link = bouilleLink(b, BASE);
    expect(link.startsWith(`${BASE}#/bouille/~`)).toBe(true);
    const [seg] = linkify(link, BASE);
    expect('url' in seg && bouilleInHash(seg.internal)).toEqual(b);
  });
  it('retire les peintures locales (trop lourdes pour un lien)', () => {
    const b = { ...randomBouille(), paint: 'data:image/png;base64,AAAA' };
    const code = bouilleLink(b, BASE).split('#/bouille/')[1];
    expect(bouilleFromParam(code)!.paint).toBeUndefined();
  });
  it('refuse un code abîmé', () => {
    expect(bouilleFromParam('~%%%')).toBeNull();
    expect(bouilleFromParam('new')).toBeNull();
    expect(bouilleInHash('#/bouille/new')).toBeNull();
    expect(stringifyBouille(bouilleFromParam('~e30')!)).toBeTruthy(); // « {} » : Bouille par défaut
  });
});

describe('discussion : brouillons', () => {
  it('garde un brouillon par discussion', () => {
    setDraft('a', 'salut');
    setDraft('b', 'coucou');
    expect(getDraft('a')).toBe('salut');
    setDraft('a', '');
    expect(getDraft('a')).toBe('');
    expect(getDraft('b')).toBe('coucou');
  });
});
