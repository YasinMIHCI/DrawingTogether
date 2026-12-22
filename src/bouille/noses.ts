/**
 * Les 10 nez, communs au dessin 2D et à la 3D : la petite boule de la référence, déformée.
 * k : échelle (largeur, hauteur, avancée) ; point : bout en pointe ; up : bout retroussé (> 0) ou tombant (< 0) ;
 * dy : décalage vers le haut (nez longs, qui partent plus haut).
 */
export const NOSES: { k: [number, number, number]; point?: number; up?: number; dy?: number }[] = [
  { k: [1, 1, 1] }, // 1 petite boule (référence)
  { k: [1.85, 0.9, 0.7] }, // 2 large et plat
  { k: [0.75, 0.7, 0.85] }, // 3 bouton
  { k: [1, 2, 1.5], up: -0.6, dy: 0.05 }, // 4 long, bout tombant
  { k: [1.6, 1.2, 1.15] }, // 5 large et rond
  { k: [1, 1.3, 2.4], point: 0.75 }, // 6 pointu
  { k: [1.85, 1.8, 1.7] }, // 7 grosse boule
  { k: [0.85, 2.3, 1.35], dy: 0.07 }, // 8 long et droit
  { k: [0.55, 0.55, 0.6] }, // 9 tout petit
  { k: [1.1, 1.15, 1.8], up: 1.1 }, // 10 retroussé
];
/** Demi-largeur et demi-hauteur de la boule de base (unité : demi-largeur du crâne) */
export const NOSE_BALL = [0.086, 0.071] as const;
