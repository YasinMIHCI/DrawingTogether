import B3 from './bouille3.json';
import TRACE from './decalque.json';
import { INK, mix, shade, shadowTone } from './couleurs';
import { fitTrace, scalpPath } from './tetes';

/**
 * Coiffures, barbes et moustaches du dessin 2D : décalques vectoriels des pièces 3D vues de face
 * (tools/bouille/rendus.cjs puis decalque.py → decalque.json). La Bouille dessinée et la Bouille 3D portent donc
 * exactement les mêmes modèles, avec les mêmes ombres, sillons et reflets.
 * Numéros identiques à l'app : 0 chauve, 1 à 12 courtes, 13 à 24 longues ou attachées.
 */

/** b : masse de derrière, f : masse de devant, s : ombres, l : traits, g : reflets */
type Trace = { b?: string; f?: string; s?: string; l?: string; g?: string; w?: number; t?: number };
const HAIR = TRACE.hair as Record<string, Trace>;
const FUR = { beard: TRACE.beard as Record<string, Trace>, must: TRACE.must as Record<string, Trace> };
const INFO = B3.hair as Record<string, { hl: number[]; shaved: boolean }>;

export const HAIR2D_COUNT = Object.keys(INFO).length + 1;

/** Demi-largeur et haut (y) de la coiffure, pour le cadrage */
export const hairBox = (s: number) => ({ w: HAIR[String(s)]?.w ?? 0, t: HAIR[String(s)]?.t ?? 34 });

const stroke = (line: string, w: number) => `stroke="${line}" stroke-width="${w}" stroke-linejoin="round"`;

/** Une masse : aplat au contour foncé, ombres, sillons, reflets. */
function mass(t: Trace, color: string, k: number, key: string, w: number): string {
  const line = mix(shade(color, -0.62), INK, 0.6);
  const p = (q: 'f' | 's' | 'l' | 'g') => fitTrace(t[q], k, key + q);
  return `<path d="${p('f')}" fill="${color}" ${stroke(line, w)}/>` +
    (t.s ? `<path d="${p('s')}" fill="${shadowTone(color, 'hair')}"/>` : '') +
    (t.g ? `<path d="${p('g')}" fill="${mix(shade(color, 0.3), '#ffe9cf', 0.12)}" fill-opacity=".4"/>` : '') +
    (t.l ? `<path d="${p('l')}" fill="${line}" fill-opacity=".72"/>` : '');
}

/**
 * Couches de la coiffure n° `s` sur la forme de tête `k` : `back` (derrière la tête et le corps), `scalp` (cuir
 * chevelu, à découper sur le visage), `shadow` (ombre de la coiffure sur le visage, à découper aussi), `front`.
 */
export function hair2d(s: number, color: string, skin: string, k: number): { back: string; scalp: string; shadow: string; front: string } {
  const info = INFO[String(s)];
  if (!info) return { back: '', scalp: '', shadow: '', front: '' };
  const t = HAIR[String(s)];
  const scalp = info.shaved
    ? `<path d="${scalpPath(info.hl)}" fill="${mix(skin, shadowTone(color, 'hair'), 0.62)}"/>`
    : `<path d="${scalpPath(info.hl, 18)}" fill="${shade(shadowTone(color, 'hair'), -0.18)}"/>`;
  if (!t) return { back: '', scalp, shadow: '', front: '' };
  const dark = shadowTone(color, 'hair');
  const back = t.b ? `<path d="${fitTrace(t.b, k, `h${s}b`)}" fill="${dark}" ${stroke(mix(shade(color, -0.62), INK, 0.6), 2.4)}/>` : '';
  const shadow = `<path d="${fitTrace(t.f, k, `h${s}f`)}" transform="translate(1.5 6.5)" fill="${shadowTone(skin, 'skin')}"/>`;
  return { back, scalp, shadow, front: mass(t, color, k, `h${s}`, 2.4) };
}

/** Barbe (3 à 8) ou moustache (1 à 5), à sa place sur la forme de tête `k` ; '' si elle n'est pas en relief. */
export function fur2d(cat: 'beard' | 'must', s: number, color: string, k: number): string {
  const t = FUR[cat][String(s)];
  return t ? mass(t, color, k, `${cat}${s}`, cat === 'must' ? 1.6 : 2) : '';
}
