import type { BlendMode } from '../layers';

/** Forme de la pointe du pinceau (`image` : pointe faite à partir d'une image, voir `tipImage`). */
export type TipKind =
  | 'round' | 'square' | 'wet' | 'noise' | 'wax' | 'bristle' | 'splatter'
  | 'star' | 'heart' | 'sparkle' | 'flower' | 'bubble' | 'leaf' | 'image';

/**
 * paint = peindre, erase = gommer, smudge = étaler les couleurs, blur = flouter,
 * sketch = croquis (fils tendus vers les traits voisins, moteur « Croquis » de Krita),
 * clone = tampon de duplication (recopie une autre zone du calque).
 */
export type BrushMode = 'paint' | 'erase' | 'smudge' | 'blur' | 'sketch' | 'clone';

/** Texture du papier (grain) : papier, toile, rugueux, hachures, trame de points. */
export type GrainKind = 'paper' | 'canvas' | 'rough' | 'lines' | 'dots';

/** smooth = lissage (le trait suit en retard), rope = corde (le trait ne bouge que quand on tire au-delà du rayon). */
export type StabilizerKind = 'smooth' | 'rope';

/** fixed = angle fixe, direction = suit le trait, random = au hasard, tilt = suit la direction où penche le stylet */
export type AngleMode = 'fixed' | 'direction' | 'random' | 'tilt';

export interface BrushSettings {
  tip: TipKind;
  mode: BrushMode;
  /** Diamètre en pixels du document. */
  size: number;
  /** Opacité du trait entier, 0 à 1 (les tampons d'un même trait ne la dépassent pas). */
  opacity: number;
  /** Densité de chaque tampon, 0 à 1 (s'accumule à l'intérieur du trait). */
  flow: number;
  /** Dureté du bord (pointes rondes), 0 = flou, 1 = net. */
  hardness: number;
  /** Aplatissement de la pointe, 1 = ronde, 0,1 = très plate. */
  roundness: number;
  /** Angle de la pointe en degrés. */
  angle: number;
  angleMode: AngleMode;
  /** Variation aléatoire de l'angle, en degrés. */
  angleJitter: number;
  /** Écart entre deux tampons, en fraction du diamètre. */
  spacing: number;
  /** Stabilisateur, 0 (aucun) à 0,95 (très lissé). */
  smoothing: number;
  pressureSize: boolean;
  pressureOpacity: boolean;
  /** Stylet penché : trait plus large (0 à 1, jusqu'à ×3) et plus léger (0 à 1). Absent dans les anciens réglages. */
  tiltSize?: number;
  tiltOpacity?: number;
  /** Taille relative à pression nulle quand pressureSize est actif. */
  minSize: number;
  /** Dispersion autour du trait, en diamètres. */
  scatter: number;
  /** Variation aléatoire de taille (0 à 1) et d'opacité (0 à 1) de chaque tampon. */
  sizeJitter: number;
  opacityJitter: number;
  /** Nombre de particules par tampon (pulvérisation) et taille de chaque particule (fraction du diamètre). */
  count: number;
  particleSize: number;
  /** Grain du papier, 0 à 1, et son échelle. */
  grain: number;
  grainScale: number;
  /** Affinage du début / de la fin du trait (en diamètres) quand il n'y a pas de pression réelle. */
  taperIn: number;
  taperOut: number;
  /** Étaler / flouter : force de l'effet, couleur reprise sous le pinceau, part de la couleur du pinceau. */
  strength: number;
  pickup: number;
  colorMix: number;

  // ----- Options ajoutées pour rejoindre Krita et Paint -----
  /** Mode de fusion du trait avec le calque (produit, superposition, couleur…). */
  blend: BlendMode;
  /** Accumulation : le trait se repeint sur lui-même au-delà de l'opacité (Krita « Construction » ; sinon « Lavis »). */
  buildUp: boolean;
  /** Variation de la couleur à chaque tampon : teinte (fraction du tour), saturation, luminosité (0 à 1). */
  hueJitter: number;
  satJitter: number;
  lightJitter: number;
  /** Variation tirée une seule fois par trait (chaque trait d'une couleur un peu différente). */
  jitterPerStroke: boolean;
  /** Plus on appuie, plus la couleur 2 se mêle à la couleur 1 (0 à 1). */
  pressureMix: number;
  /** Passe de la couleur 1 à la couleur 2 et revient, le long du trait (longueur en diamètres, 0 = non). */
  colorCycle: number;
  /** Vitesse du geste : trait plus fin (négatif) ou plus épais (positif) quand on va vite, −1 à 1. Pareil pour l'opacité. */
  speedSize: number;
  speedOpacity: number;
  /** Peinture qui s'épuise (huile, aquarelle de Paint) : longueur du trait en diamètres avant de n'avoir plus rien (0 = non). */
  fade: number;
  /** L'épuisement affine aussi le trait. */
  fadeSize: boolean;
  /** Début et fin affinés aussi au stylet (sinon seulement à la souris et au doigt). */
  taperPen: boolean;
  /** Pointe retournée au hasard (miroir) à chaque tampon : moins de répétition. */
  flip: boolean;
  /** Aérographe : la peinture continue de sortir quand on reste immobile (tampons par seconde, 0 = non). */
  airbrush: number;
  /** Pixel net, sans anticrénelage (crayon de Paint, pixel art). */
  aliased: boolean;
  stabilizer: StabilizerKind;
  /** Rayon de la corde, en pixels de l'écran. */
  rope: number;
  grainKind: GrainKind;
  /** Croquis : épaisseur des fils (pixels) */
  lineWidth: number;
  /** Pointe faite à partir d'une image (PNG en data URL, blanc + alpha), quand `tip` vaut « image ». */
  tipImage?: string;
}

export const BASE_BRUSH: BrushSettings = {
  tip: 'round',
  mode: 'paint',
  size: 7,
  opacity: 1,
  flow: 1,
  hardness: 1,
  roundness: 1,
  angle: 0,
  angleMode: 'fixed',
  angleJitter: 0,
  spacing: 0.1,
  smoothing: 0.3,
  pressureSize: true,
  pressureOpacity: false,
  tiltSize: 0,
  tiltOpacity: 0,
  minSize: 0.15,
  scatter: 0,
  sizeJitter: 0,
  opacityJitter: 0,
  count: 1,
  particleSize: 1,
  grain: 0,
  grainScale: 1,
  taperIn: 0,
  taperOut: 0,
  strength: 0.6,
  pickup: 0.5,
  colorMix: 0,
  blend: 'normal',
  buildUp: false,
  hueJitter: 0,
  satJitter: 0,
  lightJitter: 0,
  jitterPerStroke: false,
  pressureMix: 0,
  colorCycle: 0,
  speedSize: 0,
  speedOpacity: 0,
  fade: 0,
  fadeSize: false,
  taperPen: false,
  flip: false,
  airbrush: 0,
  aliased: false,
  stabilizer: 'smooth',
  rope: 30,
  grainKind: 'paper',
  lineWidth: 1,
};

/** Compatibilité : pinceau par défaut = plume fine. */
export const DEFAULT_BRUSH: BrushSettings = { ...BASE_BRUSH, taperIn: 3, taperOut: 6, minSize: 0.05 };
