import type { BrushSettings } from './settings';

export interface InputPoint {
  x: number;
  y: number;
  /** 0 à 1 */
  pressure: number;
  /** Touche Maj enfoncée (contraintes des formes, ajout à la sélection). */
  shift?: boolean;
  /** Touche Alt enfoncée (retrait de la sélection). */
  alt?: boolean;
  /** Bouton du stylet (bouton latéral / gomme) enfoncé : gomme temporaire. */
  erase?: boolean;
  /** Inclinaison du stylet : 0 = droit, 1 = couché sur l'écran (absent : souris, doigt). */
  tilt?: number;
  /** Direction vers laquelle le stylet penche, en radians (repère du document). */
  azimuth?: number;
  /** Ctrl (ou Cmd) enfoncé : choix de la source du tampon de duplication. */
  ctrl?: boolean;
  /** Clic droit (style Paint) : dessiner avec la couleur 2. */
  secondary?: boolean;
  /** Heure de l'événement (ms), pour la vitesse du geste. */
  t?: number;
}

/** Un tampon à poser : centre, diamètre, densité, direction du trait, distance depuis le début. */
export interface Dab {
  x: number;
  y: number;
  size: number;
  alpha: number;
  dir: number;
  dist: number;
  /** Inclinaison du stylet (0 à 1) et direction où il penche (radians) */
  tilt: number;
  azimuth: number;
  /** Pression (0 à 1) et vitesse du geste (0 = immobile, 1 = rapide) */
  pressure: number;
  speed: number;
}

/** Vitesse (pixels du document par ms) considérée comme « rapide ». */
const FAST = 2.5;

/**
 * Transforme les points du stylet/doigt/souris en tampons régulièrement espacés :
 * lissage (stabilisateur), interpolation de la pression, espacement selon la taille,
 * affinage du début du trait quand l'appareil n'a pas de pression.
 */
export class StrokeSampler {
  private pos: InputPoint | null = null;
  private raw: InputPoint | null = null;
  /** Distance restante avant le prochain tampon. */
  private remaining = 0;
  private dist = 0;
  private dir = 0;
  /** Vitesse lissée (0 à 1) et heure du dernier point. */
  private speed = 0;
  private lastT = 0;
  /** Rayon de la corde en pixels du document (dépend du zoom). */
  private ropeDoc: number;

  constructor(private readonly s: BrushSettings, private readonly simulatePressure = false, zoom = 1) {
    this.ropeDoc = Math.max(1, (s.rope ?? 30) / Math.max(0.01, zoom));
  }

  private get tapered(): boolean {
    return this.simulatePressure || !!this.s.taperPen;
  }

  dab(x: number, y: number, pressure: number, dir = 0, dist = Infinity, tilt = 0, azimuth = 0): Dab {
    const s = this.s;
    const p = Math.max(0, Math.min(1, pressure));
    let sizeFactor = s.pressureSize ? s.minSize + (1 - s.minSize) * p : 1;
    if (this.tapered && s.taperIn > 0) {
      sizeFactor *= Math.max(0.08, Math.sqrt(Math.min(1, dist / (s.taperIn * s.size))));
    }
    // Stylet penché : trait plus large et plus léger, comme la mine d'un crayon couchée pour ombrer
    const tl = Math.max(0, Math.min(1, tilt));
    sizeFactor *= 1 + 2 * (s.tiltSize ?? 0) * tl;
    let alpha = s.flow * (s.pressureOpacity ? p : 1) * (1 - 0.85 * (s.tiltOpacity ?? 0) * tl);
    // Vitesse : plus fin ou plus épais, plus léger ou plus appuyé quand on va vite
    const v = this.speed;
    if (s.speedSize) sizeFactor *= s.speedSize > 0 ? 1 + s.speedSize * v : 1 + 0.85 * s.speedSize * v;
    // Opacité : négatif = plus léger quand on va vite (encre qui n'a pas le temps de couler), positif = plus léger quand on va lentement
    if (s.speedOpacity) alpha *= s.speedOpacity > 0 ? 1 - 0.85 * s.speedOpacity * (1 - v) : 1 + 0.85 * s.speedOpacity * v;
    // Peinture qui s'épuise le long du trait
    if (s.fade > 0 && Number.isFinite(dist)) {
      const ink = Math.max(0, 1 - dist / (s.fade * s.size));
      alpha *= Math.pow(ink, 0.7);
      if (s.fadeSize) sizeFactor *= 0.35 + 0.65 * ink;
    }
    return { x, y, size: Math.max(0.5, s.size * sizeFactor), alpha: Math.max(0, alpha), dir, dist, tilt: tl, azimuth, pressure: p, speed: v };
  }

  private step(pressure: number, tilt = 0): number {
    return Math.max(0.5, this.dab(0, 0, pressure, 0, Infinity, tilt).size * this.s.spacing);
  }

  begin(p: InputPoint): Dab[] {
    this.pos = { ...p };
    this.raw = { ...p };
    this.dist = 0;
    this.speed = 0;
    this.lastT = p.t ?? performance.now();
    this.remaining = this.step(p.pressure, p.tilt);
    return [this.dab(p.x, p.y, p.pressure, 0, 0, p.tilt, p.azimuth)];
  }

  /** Aérographe : un tampon de plus à l'endroit où se trouve le pinceau. */
  hold(): Dab[] {
    const p = this.pos;
    if (!p) return [];
    this.speed *= 0.5;
    return [this.dab(p.x, p.y, p.pressure, this.dir, this.dist, p.tilt, p.azimuth)];
  }

  add(p: InputPoint): Dab[] {
    if (!this.pos) return this.begin(p);
    this.raw = { ...p };
    // Vitesse du geste (lissée), d'après le point réel
    const t = p.t ?? performance.now();
    const dt = Math.max(1, t - this.lastT);
    this.lastT = t;
    const inst = Math.min(1, Math.hypot(p.x - this.pos.x, p.y - this.pos.y) / dt / FAST);
    this.speed += (inst - this.speed) * 0.3;
    if (this.s.stabilizer === 'rope') {
      // Corde : le pinceau reste en place tant qu'on ne tire pas au-delà du rayon
      const dx = p.x - this.pos.x;
      const dy = p.y - this.pos.y;
      const len = Math.hypot(dx, dy);
      const R = this.ropeDoc;
      if (len <= R) {
        this.pos = { ...this.pos, pressure: p.pressure, tilt: p.tilt, azimuth: p.azimuth };
        return [];
      }
      const k = (len - R) / len;
      return this.segment({ x: this.pos.x + dx * k, y: this.pos.y + dy * k, pressure: p.pressure, tilt: p.tilt, azimuth: p.azimuth });
    }
    const k = 1 - Math.max(0, Math.min(0.95, this.s.smoothing));
    const next: InputPoint = {
      x: this.pos.x + (p.x - this.pos.x) * k,
      y: this.pos.y + (p.y - this.pos.y) * k,
      pressure: this.pos.pressure + (p.pressure - this.pos.pressure) * k,
      tilt: (this.pos.tilt ?? 0) + ((p.tilt ?? 0) - (this.pos.tilt ?? 0)) * k,
      azimuth: lerpAngle(this.pos.azimuth ?? 0, p.azimuth ?? 0, k),
    };
    return this.segment(next);
  }

  /** Position actuelle du pinceau (la corde ou le lissage la laissent en retard sur le stylet). */
  get brushPos(): InputPoint | null {
    return this.pos;
  }

  /** Fin du trait : rattrape le retard dû au lissage jusqu'au dernier point réel. */
  end(): Dab[] {
    if (!this.pos || !this.raw) return [];
    const dabs = this.segment(this.raw);
    this.pos = null;
    this.raw = null;
    return dabs;
  }

  private segment(to: InputPoint): Dab[] {
    const from = this.pos!;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy);
    const dabs: Dab[] = [];
    if (len > 0.01) this.dir = Math.atan2(dy, dx);
    let t = this.remaining;
    while (t <= len) {
      const f = t / len;
      const pr = from.pressure + (to.pressure - from.pressure) * f;
      const tl = (from.tilt ?? 0) + ((to.tilt ?? 0) - (from.tilt ?? 0)) * f;
      const az = lerpAngle(from.azimuth ?? 0, to.azimuth ?? 0, f);
      dabs.push(this.dab(from.x + dx * f, from.y + dy * f, pr, this.dir, this.dist + t, tl, az));
      t += this.step(pr, tl);
    }
    this.remaining = t - len;
    this.dist += len;
    this.pos = { ...to };
    return dabs;
  }
}

/** Interpolation d'un angle par le plus court chemin. */
export function lerpAngle(a: number, b: number, f: number): number {
  let d = (b - a) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return a + d * f;
}
