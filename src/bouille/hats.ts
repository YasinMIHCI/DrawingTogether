import { INK, mix, shade } from './couleurs';

/**
 * Accessoires de tête (à débloquer, voir rewards.ts), dessinés dans un repère commun à la 2D et à la 3D (hats3d.ts) :
 * origine au bord du chapeau, 60 unités = demi-largeur de la tête à cette hauteur, y vers le haut négatif (comme le SVG).
 * 0 : rien, 1 béret, 2 casquette, 3 bonnet, 4 couronne de fleurs, 5 chapeau de fête, 6 chapeau de paille,
 * 7 oreilles de chat, 8 haut-de-forme, 9 couronne, 10 chapeau de sorcier, 11 auréole.
 */
export const HAT_COUNT = 12;
export const HAT_W = 60;
/** Le bord du chapeau est posé à cette distance sous le haut de la coiffure */
const DEPTH = 34;

/** Haut de la tête par coiffure : milieu, haut (y), demi-largeur sous le bord. Mesuré sur le dessin (chignons et couettes ignorés). */
const CROWN: [number, number, number][] = [
  [100, 25, 54], [100, 25, 54], [99, 12, 62], [100, 15, 60], [100, 14, 57], [102, 10, 57], [101, 16, 59], [100, 15, 63], [101, 15, 61], [101, 15, 54],
  [103, 13, 61], [100, 18, 60], [105, 17, 59], [100, 10, 67], [102, 11, 65], [103, 16, 64], [100, 11, 60], [99, 12, 62], [100, -2, 76], [101, 8, 68],
  [99, 12, 64], [104, 2, 78], [104, 11, 72], [102, 11, 74], [98, 9, 69],
];
/** Hauteur au-dessus du bord et demi-largeur de chaque accessoire (repère ci-dessus), pour le cadrage. */
const SIZE: [number, number][] = [[0, 0], [66, 82], [60, 62], [78, 64], [22, 70], [104, 34], [66, 94], [74, 60], [98, 68], [80, 58], [124, 90], [66, 48]];

export interface HatSpot { x: number; y: number; k: number }
/** Place (milieu et bord) et échelle de l'accessoire sur une coiffure ; `flip` : coiffure en miroir. */
export function hatSpot(hair: number, flip = false): HatSpot {
  const [cx, t, w] = CROWN[hair] ?? CROWN[0];
  return { x: flip ? 200 - cx : cx, y: t + DEPTH, k: w / HAT_W };
}
/** Haut (y) et demi-largeur de l'accessoire posé, pour le cadrage ; null s'il n'y en a pas. */
export function hatBox(s: number, hair: number, flip = false): { t: number; w: number } | null {
  if (!SIZE[s]?.[0]) return null;
  const p = hatSpot(hair, flip);
  return { t: p.y - SIZE[s][0] * p.k, w: SIZE[s][1] * p.k + Math.abs(p.x - 100) };
}

export const GOLD = '#ffcf4a';
export const STRAW = '#f2d184';
export const LEAF = '#5ea83f';
export const RED = '#d8433a';

const st = (w = 2.3) => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const flat = (d: string, fill: string, o = 1) => `<path d="${d}" fill="${fill}"${o < 1 ? ` fill-opacity="${o}"` : ''}/>`;
const line = (d: string, c: string, w: number) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const star = (x: number, y: number, r: number, fill: string) => {
  const p = Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const q = i % 2 ? r * 0.45 : r;
    return `${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`;
  });
  return `<path d="M${p.join('L')}Z" fill="${fill}"/>`;
};
const flower = (x: number, y: number, r: number, c: string, heart: string) =>
  `<g transform="translate(${x} ${y})" ${st(1.8)}>` +
  [0, 1, 2, 3, 4].map((i) => {
    const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
    return `<circle cx="${(Math.cos(a) * r * 0.62).toFixed(1)}" cy="${(Math.sin(a) * r * 0.62).toFixed(1)}" r="${(r * 0.55).toFixed(1)}" fill="${c}"/>`;
  }).join('') + `<circle r="${(r * 0.42).toFixed(1)}" fill="${heart}"/></g>`;

/** Hauteur de l'arc de la couronne de fleurs à l'abscisse x */
export const garlandY = (x: number) => -10 + 15 * (1 - (x / 62) ** 2);

function drawing(s: number, c: string): string {
  const d = shade(c, -0.2);
  const dd = shade(c, -0.4);
  const l = mix(shade(c, 0.35), '#fff4d8', 0.15);
  switch (s) {
    case 1: {
      const body = 'M-58 -2C-86 -10 -84 -44 -42 -53C0 -62 62 -56 78 -32C86 -14 72 -5 58 -2Q0 9 -58 -2Z';
      return line('M-4 -56Q-6 -63 -2 -66', INK, 6.4) + line('M-4 -56Q-6 -63 -2 -66', d, 2.6) + `<path d="${body}" fill="${c}" ${st()}/>` +
        flat('M78 -32C85 -14 72 -6 57 -3Q20 4 -20 2Q40 -4 62 -22Q72 -30 74 -36Z', d) + line('M-62 -34Q-50 -46 -30 -48', l, 4) +
        `<path d="M-58 -9Q0 3 58 -9V1Q0 12 -58 1Z" fill="${dd}" ${st(2)}/>`;
    }
    case 2:
      return `<path d="M-60 2C-63 -40 -38 -56 0 -56S63 -40 60 2Q0 12 -60 2Z" fill="${c}" ${st()}/>` + flat('M34 -48C56 -38 60 -20 58.8 1.2Q48 4 36 5.4Q46 -20 34 -48Z', d) +
        line('M-26 -51Q-36 -26 -32 2M26 -51Q36 -26 32 2', dd, 1.6) + line('M-46 -32Q-40 -42 -32 -46', l, 4) + `<ellipse cx="0" cy="-57" rx="6" ry="3.4" fill="${d}" ${st(2)}/>` +
        `<circle cx="0" cy="-24" r="12" fill="#fffdf7" ${st(1.8)}/>` + star(0, -23.6, 7.6, c) +
        `<path d="M-50 -1Q0 -15 50 -1C58 20 -58 20 -50 -1Z" fill="${d}" ${st()}/>` + line('M-38 2Q0 -8 38 2', l, 1.8);
    case 3:
      return `<circle cx="0" cy="-62" r="15" fill="#fffaf0" ${st()}/>` + flat('M4 -48.4A14 14 0 0 0 13.6 -61Q8 -52 -4 -49.6Z', '#dcd2c2') +
        `<path d="M-60 -6C-62 -40 -36 -54 0 -54S62 -40 60 -6Z" fill="${c}" ${st()}/>` + flat('M34 -46C54 -36 59 -22 58.8 -8H36Q44 -26 34 -46Z', d) +
        line('M-40 -30L-32 -22L-24 -30L-16 -22L-8 -30L0 -22L8 -30L16 -22L24 -30L32 -22L40 -30', '#fffaf0', 4) +
        `<path d="M-63 -16Q0 -5 63 -16Q66 -4 63 6Q0 18 -63 6Q-66 -4 -63 -16Z" fill="${l}" ${st()}/>` +
        line([-48, -32, -16, 0, 16, 32, 48].map((x) => `M${x} ${(-10.6 - (x / 63) ** 2 * 3).toFixed(1)}V${(9 - (x / 63) ** 2 * 5).toFixed(1)}`).join(''), mix(c, d, 0.4), 2);
    case 4: {
      const xs = [-60, -41, -21, 0, 21, 41, 60];
      const leaf = (x: number, r: number) => `<path d="M0 0Q6 -8 15 -3Q8 6 0 0Z" transform="translate(${x} ${garlandY(x).toFixed(1)}) rotate(${r})" fill="${LEAF}" ${st(1.6)}/>`;
      return line(`M-62 -10Q0 20 62 -10`, INK, 5.6) + line(`M-62 -10Q0 20 62 -10`, LEAF, 2.4) +
        [-51, -31, -11, 10, 31, 51].map((x) => leaf(x, -50) + leaf(x, 140)).join('') +
        xs.map((x, i) => flower(x, +garlandY(x).toFixed(1), i % 2 ? 9 : 12.5, i % 2 ? '#fffaf0' : c, GOLD)).join('');
    }
    case 5:
      return `<g transform="rotate(5)"><path d="M-31 -21L1 -92L33 -21Q0 -11 -31 -21Z" fill="${c}" ${st()}/>` + flat('M1 -90L31.6 -21.6Q22 -17.6 12 -16.6Q10 -52 1 -90Z', d) +
        `<g fill="${GOLD}"><circle cx="-12" cy="-32" r="4.6"/><circle cx="1" cy="-56" r="4"/><circle cx="18" cy="-29" r="4.6"/></g><g fill="#fffaf0"><circle cx="4" cy="-37" r="3.6"/><circle cx="-6" cy="-60" r="2.6"/><circle cx="9" cy="-68" r="2.8"/></g>` +
        `<path d="M-34 -24Q0 -12 36 -24Q38 -17 34 -15Q0 -3 -32 -15Q-37 -18 -34 -24Z" fill="${GOLD}" ${st(2)}/>` +
        line('M1 -92L-10 -103M1 -92L1 -107M1 -92L12 -103', INK, 6) + line('M1 -92L-10 -103M1 -92L12 -103', '#fffaf0', 2.6) + line('M1 -92V-107', GOLD, 2.6) + '</g>';
    case 6:
      return `<ellipse cx="0" cy="-10" rx="93" ry="18" fill="${STRAW}" ${st()}/>` + flat('M-90 -8Q-60 7 0 7T90 -8Q84 -2 60 2Q30 6.6 0 6.8Q-70 6 -90 -8Z', '#d9ad56') +
        `<path d="M-52 -13C-54 -56 -34 -64 0 -64S54 -56 52 -13Q0 -1 -52 -13Z" fill="${STRAW}" ${st()}/>` + flat('M30 -59C48 -52 51 -34 50.8 -13.6Q40 -9 30 -8Q38 -34 30 -59Z', '#dcb160') +
        line('M-38 -46Q-30 -53 -18 -55M-46 -36Q-40 -40 -34 -42M40 -36L46 -40M-70 -10L-60 -14M64 -4L76 -9M-14 1L-2 2', '#c79a44', 1.8) +
        `<path d="M-52.6 -27Q0 -14 52.6 -27L52 -13Q0 -1 -52 -13Z" fill="${c}" ${st(2)}/>` + flat('M32 -21Q44 -23 51.6 -25.6L51 -14Q42 -10.4 32 -8.8Z', d);
    case 7: {
      const ear = (m: 1 | -1) => `<g transform="scale(${m} 1)"><path d="M14 -37Q30 -64 47 -74Q57 -52 53 -18Q36 -36 14 -37Z" fill="${c}" ${st()}/><path d="M25 -39Q35 -54 44 -60Q49 -46 47 -29Q38 -37 25 -39Z" fill="#f7a8b8"/></g>`;
      return ear(-1) + ear(1) + line('M-59 -2C-55 -45 55 -45 59 -2', INK, 8.6) + line('M-59 -2C-55 -45 55 -45 59 -2', c, 4.4) + line('M-50 -19Q-40 -31 -22 -35', l, 1.8);
    }
    case 8:
      return `<ellipse cx="0" cy="-15" rx="68" ry="13" fill="${c}" ${st()}/>` + flat('M-64 -12Q-40 -3 0 -3.2T64 -12Q50 -6 20 -9H-30Q-54 -9 -64 -12Z', d) +
        `<path d="M-42 -20C-43 -50 -45 -70 -48 -88Q0 -99 48 -88C45 -70 43 -50 42 -20Q0 -10 -42 -20Z" fill="${c}" ${st()}/>` + flat('M22 -92Q36 -91 46.6 -87.4C43.8 -70 41.8 -50 40.8 -20.4Q32 -17.4 22 -16.2Z', d) +
        line('M-35 -82Q-32 -60 -31 -42', l, 4.4) + `<ellipse cx="0" cy="-88" rx="48" ry="7.4" fill="${l}" ${st()}/>` +
        `<path d="M-43 -36Q0 -25 43 -36L42 -20Q0 -10 -42 -20Z" fill="${c.toLowerCase() === RED ? GOLD : RED}" ${st(2)}/>`;
    case 9:
      return `<path d="M-46 -12L-56 -58L-28 -38L0 -70L28 -38L56 -58L46 -12Q0 -1 -46 -12Z" fill="${c}" ${st()}/>` + flat('M54 -55L45 -12.8Q34 -9 22 -7.8L30 -36Z', d) +
        line('M-40 -40L-36 -28', l, 4) + `<path d="M-49 -25Q0 -13 49 -25L46 -12Q0 -1 -46 -12Z" fill="${d}" ${st(2)}/>` +
        [[-56, -60, 5.4], [0, -72, 6.4], [56, -60, 5.4]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${l}" ${st(2)}/>`).join('') +
        `<ellipse cx="0" cy="-36" rx="6" ry="8" fill="#d8433a" ${st(1.8)}/><circle cx="-27" cy="-12.6" r="4" fill="#3f8fe0" ${st(1.4)}/><circle cx="0" cy="-10" r="4.4" fill="#5cc43a" ${st(1.4)}/><circle cx="27" cy="-12.6" r="4" fill="#3f8fe0" ${st(1.4)}/>`;
    case 10:
      return `<ellipse cx="0" cy="-9" rx="89" ry="17" fill="${c}" ${st()}/>` + flat('M-86 -7Q-50 7 0 7T86 -7Q76 0 40 3Q0 6 -40 3Q-74 0 -86 -7Z', d) +
        `<path d="M-49 -13C-40 -50 -28 -84 -10 -110C0 -125 24 -124 38 -110C24 -109 20 -102 24 -88C30 -62 42 -38 49 -13Q0 0 -49 -13Z" fill="${c}" ${st()}/>` +
        flat('M10 -118Q26 -120 34 -111C22 -109 18.6 -101 22.6 -88C28.6 -62 40.6 -38 47.4 -13.6Q36 -9 22 -7.6Q22 -66 8 -98Q6 -110 10 -118Z', d) + star(-8, -76, 8, GOLD) + star(13, -54, 6, GOLD) + star(-21, -45, 6.4, GOLD) +
        `<path d="M-50 -27Q0 -14 50 -27L49 -13Q0 0 -49 -13Z" fill="${dd}" ${st(2)}/><path d="M-10 -24H10V-6H-10Z" fill="none" stroke="${INK}" stroke-width="7"/><path d="M-10 -24H10V-6H-10Z" fill="none" stroke="${GOLD}" stroke-width="3.4"/>`;
    case 11:
      return `<ellipse cx="0" cy="-54" rx="44" ry="10.5" fill="none" stroke="${INK}" stroke-width="12"/><ellipse cx="0" cy="-54" rx="44" ry="10.5" fill="none" stroke="${c}" stroke-width="7.4"/>` +
        line('M-40 -58Q-26 -64 -6 -64.4', mix(l, '#ffffff', 0.5), 2.6);
    default:
      return '';
  }
}

/** L'accessoire à sa place sur la tête. */
export function hat2d(s: number, color: string, hair: number, flip = false): string {
  const svg = drawing(s, color);
  if (!svg) return '';
  const p = hatSpot(hair, flip);
  // Oreilles : le serre-tête touche les cheveux quelle que soit la largeur de la coiffure
  const ky = s === 7 ? 1 : p.k;
  return `<g transform="translate(${p.x} ${p.y}) scale(${p.k.toFixed(3)} ${ky.toFixed(3)})">${svg}</g>`;
}
