import { describe, expect, it } from 'vitest';
import { COUNT, defaultBouille, parseBouille, randomBouille, stringifyBouille } from '../src/bouille/model';
import { EXPRESSIONS, renderBouille } from '../src/bouille/render';
import { isSafePaint, presenceBouille } from '../src/bouille/model';
import { EYE_COUNT } from '../src/bouille/eyes';
import { HAIR2D_COUNT } from '../src/bouille/hair2d';
import { faceLayout } from '../src/bouille/v2';
import B3 from '../src/bouille/bouille3.json';

describe('Bouille', () => {
  it('relit une Bouille enregistrée à l’identique', () => {
    const b = randomBouille();
    expect(parseBouille(stringifyBouille(b))).toEqual(b);
  });
  it('corrige les valeurs invalides', () => {
    const b = parseBouille({ hair: { s: 999, c: -3, z: 50 }, eyes: { s: 'x' }, body: { h: 99 } })!;
    expect(b.hair.s).toBe(COUNT.hair - 1);
    expect(b.hair.c).toBe(0);
    expect(b.hair.z).toBe(5);
    expect(b.eyes.s).toBe(defaultBouille().eyes.s);
    expect(b.body.h).toBe(4);
    expect(parseBouille('pas du json')).toBeNull();
  });
  it('dessine chaque modèle de chaque partie', () => {
    for (const [cat, n] of Object.entries(COUNT)) {
      for (let s = 0; s < n; s++) {
        const b = defaultBouille();
        (b[cat as keyof typeof COUNT] as { s: number }).s = s;
        const svg = renderBouille(b, { view: 'full', turn: 0.5 });
        expect(svg).toMatch(/^<svg[\s\S]*<\/svg>$/);
        expect(svg).not.toContain('undefined');
        expect(svg).not.toContain('NaN');
      }
    }
  });

  it('n’accepte que des peintures sûres', () => {
    expect(isSafePaint('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(isSafePaint('https://x.supabase.co/storage/v1/object/public/avatars/abc/paint.png?v=12')).toBe(true);
    expect(isSafePaint('data:image/svg+xml;base64,AAAA')).toBe(false);
    expect(isSafePaint('https://evil.com/a.png" onload="x')).toBe(false);
    expect(parseBouille({ paint: 'javascript:alert(1)' })!.paint).toBeUndefined();
  });
  it('dessine chaque expression ; garde une petite peinture locale pour les salles, retire une trop lourde', () => {
    const b = { ...defaultBouille(), paint: 'data:image/png;base64,iVBORw0KGgo=' };
    for (const e of EXPRESSIONS) expect(renderBouille(b, { expr: e })).toContain('<image');
    expect(JSON.parse(presenceBouille(stringifyBouille(b))!).paint).toBe(b.paint);
    const heavy = { ...b, paintBody: 'data:image/png;base64,' + 'A'.repeat(40000) };
    const shared = JSON.parse(presenceBouille(stringifyBouille(heavy))!);
    expect(shared.paintBody).toBeUndefined();
    expect(shared.paint).toBe(b.paint);
  });

  it('reprend les Bouilles d’avant les planches 3D (v1) avec les modèles les plus proches', () => {
    const old = parseBouille({ eyes: { s: 15 }, glasses: { s: 8 }, beard: { s: 6 }, must: { s: 6 }, hair: { s: 23 } })!;
    expect(old.v).toBe(2);
    expect([old.eyes.s, old.glasses.s, old.beard.s, old.must.s, old.hair.s]).toEqual([9, 4, 8, 2, 23]);
    // Déjà en v2 : rien ne change (hors bornes : ramené au dernier modèle)
    const now = parseBouille({ v: 2, eyes: { s: 15 }, glasses: { s: 8 } })!;
    expect([now.eyes.s, now.glasses.s]).toEqual([COUNT.eyes - 1, 8]);
    expect(JSON.parse(stringifyBouille(now)).v).toBe(2);
  });

  it('a un dessin 2D et une pièce 3D pour chaque modèle', () => {
    expect(EYE_COUNT).toBe(COUNT.eyes);
    expect(HAIR2D_COUNT).toBe(COUNT.hair);
    expect(B3.heads.shapes.length).toBe(COUNT.face);
    const keys = (o: object) => Object.keys(o).map(Number).sort((a, b) => a - b);
    const upTo = (n: number) => Array.from({ length: n - 1 }, (_, i) => i + 1);
    expect(keys(B3.hair)).toEqual(upTo(COUNT.hair));
    expect(keys(B3.glasses)).toEqual(upTo(COUNT.glasses));
    expect(keys(B3.beards.beard)).toEqual(upTo(COUNT.beard));
    expect(keys(B3.beards.must)).toEqual(upTo(COUNT.must));
    // Fichiers servis par le site (public/models/bouille3)
    const files = new Set(Object.keys(import.meta.glob('/public/models/bouille3/*', { query: '?url', import: 'default' })).map((f) => f.split('/').pop()));
    const has = (f: string) => files.has(f);
    for (let k = 0; k < COUNT.face; k++) expect(has(`tete_${k}.bin`)).toBe(true);
    expect(has('tete_moy.bin') && has('oreilles.glb')).toBe(true);
    for (const [n, h] of Object.entries(B3.hair)) expect(has(`hair_${n}.glb`)).toBe(h.geo);
    for (const n of keys(B3.glasses)) expect(has(`glasses_${n}.glb`)).toBe(true);
    for (const [n, x] of Object.entries(B3.beards.beard)) expect(has(x.paint ? `stubble_${n}.png` : `beard_${n}.glb`)).toBe(true);
    for (const n of keys(B3.beards.must)) expect(has(`must_${n}.glb`)).toBe(true);
  });

  it('place les traits du visage 3D sur chaque forme de tête', () => {
    for (let k = 0; k < COUNT.face; k++) {
      const L = faceLayout(k);
      for (const v of Object.values(L)) if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true);
      // Les yeux sont de part et d'autre du nez, sous les sourcils, au-dessus de la bouche
      expect(L.eyeDx).toBeGreaterThan(20);
      expect(L.browY).toBeLessThan(L.eyeY);
      expect(L.mouthY).toBeGreaterThan(L.eyeY);
      const b = { ...defaultBouille(), face: { ...defaultBouille().face, s: k }, mark: { ...defaultBouille().mark, s: 5 } };
      const svg = renderBouille(b, { featuresOnly: true, noPaint: true, layout: L });
      expect(svg).not.toMatch(/NaN|undefined/);
    }
  });
});
