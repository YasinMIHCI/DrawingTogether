/**
 * Taille maximale d'une toile selon l'appareil. Chaque calque est une image entière en mémoire
 * (largeur × hauteur × 4 octets) : 4096 × 4096 = 64 Mo par calque, 8192 × 8192 = 256 Mo.
 * - iPhone / iPad : Safari refuse les images de plus de 16,7 millions de pixels (4096²) ;
 * - peu de mémoire (≤ 4 Go annoncés) : 4096² ;
 * - ordinateur à 8 Go ou plus : jusqu'à 8192² ; sinon (mémoire inconnue) : 6144².
 */
export interface CanvasLimits {
  maxSide: number;
  maxPixels: number;
}

export const BASE_LIMITS: CanvasLimits = { maxSide: 8192, maxPixels: 4096 * 4096 };

interface DeviceHints {
  ios: boolean;
  /** navigator.deviceMemory (Go, Chrome/Edge seulement) */
  memory?: number;
  /** Écran tactile principal */
  coarse: boolean;
}

export function limitsFor(d: DeviceHints): CanvasLimits {
  if (d.ios) return BASE_LIMITS;
  if (d.memory !== undefined && d.memory <= 4) return BASE_LIMITS;
  if (d.coarse && d.memory === undefined) return BASE_LIMITS;
  if ((d.memory ?? 0) >= 8) return { maxSide: 16384, maxPixels: 8192 * 8192 };
  return { maxSide: 16384, maxPixels: 6144 * 6144 };
}

function deviceHints(): DeviceHints {
  if (typeof navigator === 'undefined') return { ios: false, coarse: false };
  const ua = navigator.userAgent;
  // iPadOS se présente comme un Mac : on le reconnaît à l'écran tactile
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1);
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return { ios, memory, coarse };
}

let cached: CanvasLimits | null = null;
export function canvasLimits(): CanvasLimits {
  return (cached ??= limitsFor(deviceHints()));
}

/** La taille tient-elle dans les limites de l'appareil ? */
export function sizeAllowed(w: number, h: number, l: CanvasLimits = canvasLimits()): boolean {
  return w >= 16 && h >= 16 && w <= l.maxSide && h <= l.maxSide && w * h <= l.maxPixels;
}

/** Facteur (≤ 1) pour faire tenir une image trop grande dans les limites. */
export function fitScale(w: number, h: number, l: CanvasLimits = canvasLimits()): number {
  return Math.min(1, l.maxSide / w, l.maxSide / h, Math.sqrt(l.maxPixels / (w * h)));
}
