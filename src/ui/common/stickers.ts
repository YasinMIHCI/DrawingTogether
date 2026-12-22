/**
 * Illustrations du site, façon autocollants : trait d'encre brun, aplats, une ombre et un reflet, comme les Bouilles.
 * Grille 96 × 96. Le bord blanc est ajouté par Sticker.svelte (le même dessin, repeint en blanc et épaissi, dessous).
 */
export const STICKER_INK = '#2a1a14';
const I = STICKER_INK;
/** Forme sans contour (ombre, reflet) */
const flat = (d: string, fill: string, o = 1) => `<path d="${d}" fill="${fill}" stroke="none"${o < 1 ? ` fill-opacity="${o}"` : ''}/>`;
const line = (d: string, c = I, w = 2.6) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
/** Barre épaisse cernée (pieds de chevalet, manches) */
const bar = (d: string, c: string, w: number) => line(d, I, w + 4.4) + line(d, c, w);

/** Crayon debout, pointe en (0, 0), 74 de haut : à placer dans un `<g transform>`. */
const pencil = (c: string, dark: string, light: string, tip = I) =>
  `<path d="M-8 -15L0 0L8 -15Z" fill="#f6d9ab"/>` + flat('M2 -13.7L0 -1.6L6.6 -13.7Z', '#deb27c') +
  `<path d="M-3.1 -5.8L0 0L3.1 -5.8Q0 -7.4 -3.1 -5.8Z" fill="${tip}"/>` +
  `<path d="M-8 -58H8V-15Q5.4 -18.6 2.8 -15Q0 -18.6 -2.8 -15Q-5.4 -18.6 -8 -15Z" fill="${c}"/>` +
  flat('M3 -56.8H6.8V-16.6Q5 -18.4 3 -16.2Z', dark) + flat('M-6 -56.8H-3.4V-19H-6Z', light) +
  `<path d="M-8.4 -65H8.4V-57.4H-8.4Z" fill="#cfd8de"/>` + flat('M3 -63.8H7.2V-58.6H3Z', '#a3b0ba') +
  `<path d="M-7.8 -65V-70Q-7.8 -75 0 -75Q7.8 -75 7.8 -70V-65Z" fill="#ff93a4"/>` + flat('M3 -66.2V-73.4Q6.6 -72.6 6.6 -70V-66.2Z', '#e46d84');

const pip = (x: number, y: number, rx: number, ry: number, rot = 0) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#fff" stroke="none" transform="rotate(${rot} ${x} ${y})"/>`;

const STAR = 'M0 -9L2.7 -3.2L9 -2.6L4.2 1.6L5.7 7.9L0 4.6L-5.7 7.9L-4.2 1.6L-9 -2.6L-2.7 -3.2Z';
const HEART = 'M0 8C-8 2.6 -9.6 -1.6 -8 -5C-6.2 -8.4 -1.8 -7.8 0 -4C1.8 -7.8 6.2 -8.4 8 -5C9.6 -1.6 8 2.6 0 8Z';

/** Photo pendue au fil, attachée en (0, 0) */
const hung = (picture: string, peg: string) =>
  `<path d="M-17 1H17V44H-17Z" fill="#fffdf7"/>` + flat('M-15.7 38H15.7V42.7H-15.7Z', '#e9e2d3') +
  `<path d="M-12.6 6H12.6V32H-12.6Z" fill="#a9dcf5" stroke-width="2"/>${picture}` +
  `<path d="M-3.2 -6H3.2V7H-3.2Z" fill="${peg}" stroke-width="2.2"/>`;

export const STICKERS = {
  // Dessin libre : une feuille, un gribouillis, un gros crayon
  draw:
    `<g transform="rotate(-7 42 54)"><path d="M12 25H64V76L55 86H12Z" fill="#fffdf7"/>` + flat('M13.3 78H54L49 84.7H13.3Z', '#e9e2d3') +
    `<path d="M64 76H55V86Z" fill="#e2d8c4"/>` +
    line('M19 76C24 62 30 62 30 69S38 76 44 65', '#3fa7e0', 5) + line('M18 66C22 52 29 50 30 57S36 64 40 55', '#ff7a59', 5) +
    `<g transform="translate(25 39) scale(.62)" stroke-width="3.4"><path d="${STAR}" fill="#ffd257"/></g></g>` +
    `<g transform="translate(43 65) rotate(40)">${pencil('#4fb53a', '#35902a', '#93dd78', '#ff7a59')}</g>`,

  // Toile partagée : un chevalet et deux curseurs
  shared:
    bar('M48 12V20', '#c98d55', 4.6) + bar('M30 62L19 88', '#c98d55', 4.6) + bar('M66 62L77 88', '#c98d55', 4.6) + bar('M48 66V84', '#a86f3f', 4) +
    `<path d="M11 18H85V62H11Z" fill="#fffdf7"/><path d="M16.5 23H79.5V57H16.5Z" fill="#a9dcf5" stroke-width="2"/>` +
    `<circle cx="65" cy="33" r="5.4" fill="#ffd257" stroke="none"/>` + flat('M17.5 47Q30 32 45 45Q60 36 78.5 48V56H17.5Z', '#7fcf63') + flat('M17.5 53Q40 43 78.5 54V56H17.5Z', '#4fb53a') +
    `<path d="M8 62H88V69H8Z" fill="#dba56c"/>` + flat('M9.4 66H86.6V67.6H9.4Z', '#b57a45') +
    `<g stroke-width="2.4"><path d="M29 27L31.4 43.6L35.4 38.8L41.4 38Z" fill="#ff7a59"/><path d="M57 37L59.4 53.6L63.4 48.8L69.4 48Z" fill="#8a6df0"/></g>`,

  // Jeux : un dé et une bulle « ? »
  games:
    `<path d="M50 9H80Q89 9 89 18V34Q89 43 80 43H73L63 53L63.6 43H50Q41 43 41 34V18Q41 9 50 9Z" fill="#ffd257"/>` + flat('M42.3 34Q43 41.7 50 41.7H80Q87.7 41.7 87.7 34V31Q86 37.6 78 37.6H52Q44 37.6 42.3 33Z', '#eda92c') +
    `<path d="M58.6 22.4Q59 15.6 65.4 15.6Q71.8 15.8 71.6 21.4Q71.4 25.2 67.4 26.8Q65.4 27.8 65.4 30.4" fill="none" stroke-width="5"/><circle cx="65.4" cy="36" r="2.9" fill="${I}" stroke="none"/>` +
    `<g transform="rotate(-5 34 64)"><path d="M34 37L60 49V75L34 89L8 75V49Z" fill="#ff7a59"/>` + flat('M34 62L58.8 50.4V74.3L34 87.5Z', '#dd5438') + flat('M34 38.5L57 49L34 60L11 49Z', '#ffa186') +
    line('M8.6 49.4L34 61.6L59.4 49.4M34 61.6V88', I, 2.4) +
    pip(34, 49.4, 5, 2.8) + pip(16, 58, 2.7, 3.7, -14) + pip(26, 77, 2.7, 3.7, -14) + pip(21, 67.6, 2.7, 3.7, -14) + pip(42, 66, 2.7, 3.7, 14) + pip(52, 74, 2.7, 3.7, 14) + '</g>',

  // Mes dessins : deux cadres
  gallery:
    `<g transform="rotate(9 62 38)"><path d="M42 11H85V59H42Z" fill="#8a6df0"/>` + flat('M80 12.3H83.7V57.7H43.3V54H80Z', '#6a4fcb') + `<path d="M49 18H78V52H49Z" fill="#fff1d6" stroke-width="2"/>` +
    `<g transform="translate(63.6 35)"><path d="${HEART}" fill="#ff6f91" stroke-width="2.2"/></g></g>` +
    `<g transform="rotate(-6 36 60)"><path d="M8 33H66V86H8Z" fill="#ffc94a"/>` + flat('M61 34.3H64.7V84.7H9.3V81H61Z', '#dc9722') + flat('M10.4 35.4H59V38H10.4Z', '#ffe59a') +
    `<path d="M16 41H58V78H16Z" fill="#bfe8f7" stroke-width="2"/><circle cx="26.4" cy="50.4" r="4.6" fill="#ff8f5e" stroke="none"/>` +
    flat('M17 77V70L29 58L38 67L45 60L57 71V77Z', '#5ac3b4') + flat('M29 58L38 67L32 67L29 63L25 66L24 63Z', '#fff') + flat('M17 77V74Q36 66 57 75V77Z', '#2f9c8d') + '</g>',

  // Fil : des photos pendues à un fil
  feed:
    '<g transform="translate(0 9)">' + line('M3 18Q48 40 93 14', I, 5.4) + line('M3 18Q48 40 93 14', '#e9d3a5', 2) +
    `<g transform="translate(27 28) rotate(-6)">${hung(flat('M-11.6 31V25Q-4 16 2 23Q7 18 11.6 24V31Z', '#4fb53a') + '<circle cx="5.6" cy="13" r="3.6" fill="#ffd257" stroke="none"/>', '#ff7a59')}</g>` +
    `<g transform="translate(68 26) rotate(7)">${hung(flat('M-11.6 7H11.6V31H-11.6Z', '#ffe0ea') + `<g transform="translate(0 19.4) scale(1.06)"><path d="${HEART}" fill="#ff5b7f" stroke-width="2.2"/><path d="M-5 -4Q-3 -5.6 -1.4 -3.6" fill="none" stroke="#fff" stroke-width="1.8"/></g>`, '#3fa7e0')}</g></g>`,

  // Miroir à main (le visage est posé dessus, voir mirror())
  bouille: '',
  // Défi de la semaine
  trophy:
    line('M27 24H15Q14 44 31 46', I, 9) + line('M27 24H15Q14 44 31 46', '#f0ae2e', 4.4) + line('M69 24H81Q82 44 65 46', I, 9) + line('M69 24H81Q82 44 65 46', '#f0ae2e', 4.4) +
    `<path d="M43 58H53V72H43Z" fill="#e8a226"/><path d="M25 14H71V34Q70 60 48 60Q26 60 25 34Z" fill="#ffc94a"/>` + flat('M60 15.3H69.7V34Q69 56 50 58.6Q60 50 60 34Z', '#e8a226') + flat('M30 19H35.6V36Q36 44 39 48Q30 44 30 34Z', '#ffeaa8') +
    `<g transform="translate(48 34)"><path d="${STAR}" fill="#fffdf7" stroke-width="2.2"/></g><path d="M31 71H65V84H31Z" fill="#8a5a3a"/>` + flat('M57 72.3H63.7V82.7H57Z', '#6b4128'),
};

/** Miroir à main : `face` = le dessin (SVG complet) d'une tête de Bouille. */
export const mirror = (face: string) =>
  bar('M66 66L82 85', '#ef6fa2', 9) + line('M65 67L80.6 85.4', '#ffb3cf', 2.4) +
  `<circle cx="43" cy="42" r="37" fill="#ff93bd"/>` + flat('M43 77.7A35.7 35.7 0 0 0 78.7 42A35.7 35.7 0 0 0 70 18.6A36 36 0 0 1 20.4 69.6A35.7 35.7 0 0 0 43 77.7Z', '#e0608f') +
  `<circle cx="43" cy="42" r="29" fill="#d5f1f6" stroke-width="2.2"/>` + flat('M18.6 46L47 14.4Q53 15 58 18L22 57Q19.4 52 18.6 46Z', '#fff', 0.6) +
  (face ? `<svg class="face" x="15" y="16.5" width="56" height="56" viewBox="0 0 56 56">${face}</svg>` : '') +
  line('M22 27Q27 19 35 16', '#fff', 3);
STICKERS.bouille = mirror('');

/** « Mes dessins » : le dernier dessin dans le cadre doré (`url` : miniature de la galerie). */
export const framed = (url: string) =>
  STICKERS.gallery.replace(/<\/g>$/, `<rect x="16" y="41" width="42" height="37" fill="#fff" stroke="none"/><image href="${url}" x="16" y="41" width="42" height="37" preserveAspectRatio="xMidYMid slice"/><path d="M16 41H58V78H16Z" fill="none" stroke-width="2"/></g>`);

export type StickerName = keyof typeof STICKERS;
