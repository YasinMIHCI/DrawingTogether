/**
 * Tampons prêts à poser sur les feuilles de peinture : petits dessins vectoriels teintés de la couleur choisie
 * (sauf ceux qui ont leurs propres couleurs, comme le pansement). On les pose d'un clic, ou on glisse pour choisir leur taille.
 */
export interface Stamp {
  id: string;
  /** Proportions (largeur / hauteur) */
  w: number;
  h: number;
  /** Taille posée d'un simple clic, en fraction de la largeur de la feuille */
  size: number;
  /** Contenu SVG (sans la balise svg) pour la couleur `c` */
  svg: (c: string) => string;
  /** Garde ses couleurs propres */
  fixed?: boolean;
}

export const STAMPS: Stamp[] = [
  {
    id: 'moustache', w: 100, h: 40, size: 0.26,
    svg: (c) => `<path fill="${c}" d="M50 14c6-10 18-12 26-6 8 6 14 16 24 12-4 12-18 18-30 14-9-3-15-9-20-13-5 4-11 10-20 13C18 38 4 32 0 20c10 4 16-6 24-12 8-6 20-4 26 6z"/>`,
  },
  {
    id: 'lashes', w: 100, h: 50, size: 0.18,
    svg: (c) => `<g fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round"><path d="M8 44Q50 8 92 44"/><path d="M24 30l-10-18M44 22l-4-18M62 22l6-17M80 32l12-14"/></g>`,
  },
  {
    id: 'liner', w: 100, h: 40, size: 0.2,
    svg: (c) => `<path fill="${c}" d="M2 30Q50 4 88 18L100 6 94 26Q50 22 2 30z"/>`,
  },
  {
    id: 'shadow', w: 100, h: 50, size: 0.22,
    svg: (c) => `<defs><radialGradient id="st-shadow" cx="0.5" cy="0.9" r="0.7"><stop offset="0" stop-color="${c}" stop-opacity="0.85"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs><path fill="url(#st-shadow)" d="M0 48Q50 -14 100 48z"/>`,
  },
  {
    id: 'blush', w: 100, h: 70, size: 0.2,
    svg: (c) => `<defs><radialGradient id="st-blush"><stop offset="0" stop-color="${c}" stop-opacity="0.75"/><stop offset="0.6" stop-color="${c}" stop-opacity="0.35"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs><ellipse cx="50" cy="35" rx="50" ry="35" fill="url(#st-blush)"/>`,
  },
  {
    id: 'freckles', w: 100, h: 60, size: 0.2,
    svg: (c) => `<g fill="${c}">${[[12, 30], [26, 18], [30, 40], [44, 26], [56, 44], [62, 16], [74, 32], [88, 22], [84, 46], [18, 50]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.5"/>`).join('')}</g>`,
  },
  { id: 'mole', w: 40, h: 40, size: 0.04, svg: (c) => `<circle cx="20" cy="20" r="18" fill="${c}"/>` },
  {
    id: 'scar', w: 100, h: 60, size: 0.2,
    svg: (c) => `<g fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round"><path d="M6 52L94 8"/><path d="M22 30l12 16M42 20l12 16M62 10l12 16"/></g>`,
  },
  {
    id: 'wrinkles', w: 100, h: 60, size: 0.22,
    svg: (c) => `<g fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"><path d="M8 14Q50 2 92 14M14 32Q50 20 86 32M22 50Q50 40 78 50"/></g>`,
  },
  {
    id: 'stubble', w: 100, h: 70, size: 0.5,
    svg: (c) => {
      let dots = '';
      for (let i = 0; i < 140; i++) {
        const a = Math.PI * (0.06 + 0.88 * ((i * 0.618) % 1));
        const r = 0.62 + 0.36 * ((i * 0.377) % 1);
        dots += `<circle cx="${(50 - Math.cos(a) * 48 * r).toFixed(1)}" cy="${(Math.sin(a) * 66 * r).toFixed(1)}" r="1.8"/>`;
      }
      return `<g fill="${c}" opacity="0.8">${dots}</g>`;
    },
  },
  {
    id: 'lips', w: 100, h: 50, size: 0.2,
    svg: (c) => `<path fill="${c}" d="M2 22Q20 2 38 8q12 4 12 4t12-4Q80 2 98 22Q76 48 50 48T2 22z"/><path d="M6 22Q50 28 94 22" stroke="rgba(0,0,0,0.35)" stroke-width="3" fill="none"/>`,
  },
  { id: 'tear', w: 60, h: 90, size: 0.06, svg: (c) => `<path fill="${c}" d="M30 2Q56 48 56 62a26 26 0 0 1-52 0Q4 48 30 2z"/>` },
  { id: 'heart', w: 100, h: 90, size: 0.1, svg: (c) => `<path fill="${c}" d="M50 88L8 46A24 24 0 0 1 50 12a24 24 0 0 1 42 34z"/>` },
  { id: 'star', w: 100, h: 96, size: 0.1, svg: (c) => `<path fill="${c}" d="M50 2l14 30 33 4-24 23 6 33-29-16-29 16 6-33L3 36l33-4z"/>` },
  { id: 'bolt', w: 60, h: 100, size: 0.08, svg: (c) => `<path fill="${c}" d="M36 0L4 56h22L18 100 56 38H34z"/>` },
  {
    id: 'bandage', w: 100, h: 40, size: 0.16, fixed: true,
    svg: () => `<rect x="2" y="4" width="96" height="32" rx="16" fill="#f1c79b" stroke="#c98f5c" stroke-width="3"/><rect x="34" y="6" width="32" height="28" fill="#f8e3c8"/><g fill="#c98f5c"><circle cx="16" cy="14" r="2"/><circle cx="24" cy="24" r="2"/><circle cx="76" cy="14" r="2"/><circle cx="84" cy="24" r="2"/></g>`,
  },
];

/** Image SVG du tampon (pour l'aperçu des boutons et le rendu sur la feuille) */
export function stampSvg(s: Stamp, color: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s.w} ${s.h}" width="${s.w * 4}" height="${s.h * 4}">${s.svg(color)}</svg>`;
}

const cache = new Map<string, Promise<HTMLImageElement>>();
/** Tampon prêt à dessiner sur un canvas (mis en cache par couleur) */
export function stampImage(s: Stamp, color: string): Promise<HTMLImageElement> {
  const key = `${s.id}|${s.fixed ? '' : color}`;
  let p = cache.get(key);
  if (!p) {
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(stampSvg(s, color))}`;
    p = img.decode().then(() => img);
    cache.set(key, p);
  }
  return p;
}
