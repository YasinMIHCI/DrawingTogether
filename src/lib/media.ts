import { blobBytes } from './zip';

/**
 * Image ou vidéo venue d'une autre appli, préparée avant d'être publiée :
 * - les photos sont réenregistrées (PNG ou JPEG, 2560 px au plus) : les infos cachées (EXIF, position GPS) disparaissent ;
 * - les GIF animés gardent leur animation ;
 * - les vidéos MP4 / MOV perdent leurs métadonnées (position GPS, appareil) sans être réencodées ;
 *   une image d'aperçu est tirée de la vidéo pour le fil.
 */

export const MAX_IMAGE_BYTES = 8 * 2 ** 20;
/** Limite d'un envoi sur l'offre gratuite de Supabase. */
export const MAX_VIDEO_BYTES = 50 * 2 ** 20;
export const MAX_VIDEO_SECONDS = 60;
export const MAX_IMAGE_SIDE = 2560;
const POSTER_SIDE = 1280;

export type MediaKind = 'image' | 'gif' | 'video';
export type MediaProblemCode = 'type' | 'tooBig' | 'tooLong' | 'unreadable';

export class MediaProblem extends Error {
  constructor(readonly code: MediaProblemCode) {
    super(code);
  }
}

export interface PreparedMedia {
  kind: MediaKind;
  /** Image du fil : la photo, le GIF, ou l'aperçu de la vidéo. */
  image: Blob;
  width: number;
  height: number;
  /** Vidéo nettoyée, et son type (video/mp4, video/quicktime, video/webm). */
  video?: Blob;
  duration?: number;
}

const VIDEO_TYPES: Record<string, string> = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' };
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|avif|heic|heif|bmp)$/i;

/** Nature du fichier d'après son type (ou son extension quand l'appli d'origine n'en donne pas). */
export function mediaKind(file: { type: string; name: string }): MediaKind | null {
  const type = file.type.toLowerCase();
  const ext = file.name.toLowerCase().split('.').pop() ?? '';
  if (type === 'image/gif' || (!type && ext === 'gif')) return 'gif';
  if (type.startsWith('image/') || (!type && IMAGE_EXT.test(file.name))) return 'image';
  if (videoType(file)) return 'video';
  return null;
}

/** Type de vidéo accepté (pour l'envoi), ou null. */
export function videoType(file: { type: string; name: string }): string | null {
  const type = file.type.toLowerCase();
  if (Object.values(VIDEO_TYPES).includes(type)) return type;
  if (type && type !== 'application/octet-stream' && !type.startsWith('video/')) return null;
  return VIDEO_TYPES[file.name.toLowerCase().split('.').pop() ?? ''] ?? null;
}

export function videoExtension(type: string): string {
  return type === 'video/quicktime' ? 'mov' : type === 'video/webm' ? 'webm' : 'mp4';
}

export async function prepareMedia(file: File): Promise<PreparedMedia> {
  const kind = mediaKind(file);
  if (!kind) throw new MediaProblem('type');
  if (kind === 'video') return prepareVideo(file);
  if (kind === 'gif') {
    if (file.size > MAX_IMAGE_BYTES) throw new MediaProblem('tooBig');
    const img = await loadImage(file);
    return { kind, image: file.type === 'image/gif' ? file : new Blob([file], { type: 'image/gif' }), width: img.naturalWidth, height: img.naturalHeight };
  }
  return prepareImage(file);
}

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.src = url;
  return img
    .decode()
    .then(() => {
      if (!img.naturalWidth || !img.naturalHeight) throw new Error('empty');
      return img;
    })
    .catch(() => {
      throw new MediaProblem('unreadable');
    })
    .finally(() => URL.revokeObjectURL(url));
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new MediaProblem('unreadable'))), type, quality));
}

/** Le dessin a-t-il des pixels transparents ? (sinon JPEG, bien plus léger pour une photo) */
function hasAlpha(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  const d = ctx.getImageData(0, 0, w, h).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true;
  return false;
}

async function prepareImage(file: File): Promise<PreparedMedia> {
  // Une image très lourde (photo de 50 Mpx) se lit quand même : elle sera réduite
  if (file.size > MAX_VIDEO_BYTES) throw new MediaProblem('tooBig');
  const img = await loadImage(file);
  let scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  for (let attempt = 0; attempt < 4; attempt++) {
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    const alpha = file.type !== 'image/jpeg' && hasAlpha(ctx, w, h);
    const out = alpha ? await toBlob(c, 'image/png') : await toBlob(c, 'image/jpeg', 0.9);
    if (out.size <= MAX_IMAGE_BYTES) return { kind: 'image', image: out, width: w, height: h };
    scale *= 0.7;
  }
  throw new MediaProblem('tooBig');
}

function once(el: HTMLElement, ok: string, ms: number): Promise<void> {
  return new Promise((res, rej) => {
    const done = (fn: () => void) => {
      clearTimeout(timer);
      el.removeEventListener(ok, onOk);
      el.removeEventListener('error', onErr);
      fn();
    };
    const onOk = () => done(res);
    const onErr = () => done(() => rej(new MediaProblem('unreadable')));
    const timer = setTimeout(() => done(() => rej(new MediaProblem('unreadable'))), ms);
    el.addEventListener(ok, onOk);
    el.addEventListener('error', onErr);
  });
}

async function prepareVideo(file: File): Promise<PreparedMedia> {
  const type = videoType(file)!;
  if (file.size > MAX_VIDEO_BYTES) throw new MediaProblem('tooBig');
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  try {
    video.src = url;
    await once(video, 'loadedmetadata', 20000);
    let duration = video.duration;
    if (!Number.isFinite(duration)) {
      // Certaines vidéos WebM ne donnent leur durée qu'après un saut à la fin
      video.currentTime = 1e7;
      await once(video, 'seeked', 20000);
      duration = video.duration;
    }
    if (!video.videoWidth || !video.videoHeight) throw new MediaProblem('unreadable');
    if (!Number.isFinite(duration) || duration > MAX_VIDEO_SECONDS + 0.5) throw new MediaProblem('tooLong');
    // Aperçu : une image un peu après le début (la toute première est souvent noire)
    video.currentTime = Math.min(0.5, duration / 2);
    await once(video, 'seeked', 20000);
    const k = Math.min(1, POSTER_SIDE / Math.max(video.videoWidth, video.videoHeight));
    const w = Math.round(video.videoWidth * k);
    const h = Math.round(video.videoHeight * k);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d')!.drawImage(video, 0, 0, w, h);
    const poster = await toBlob(c, 'image/jpeg', 0.85);
    const clean = type === 'video/webm' ? new Blob([file], { type }) : await stripMp4Metadata(file, type);
    return { kind: 'video', image: poster, width: w, height: h, video: clean, duration };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

// ---------- Métadonnées MP4 / MOV ----------

/** Boîtes qui contiennent d'autres boîtes, où l'on cherche les métadonnées. */
const CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf']);
/** Métadonnées : position GPS (©xyz, com.apple.quicktime.location…), appareil, logiciel, XMP. */
const METADATA = new Set(['udta', 'meta', 'uuid']);

function boxType(b: Uint8Array, at: number): string {
  return String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);
}

/**
 * Remplace les boîtes de métadonnées par des boîtes « free » de même taille, remplies de zéros :
 * aucune position dans le fichier ne bouge, la vidéo se lit à l'identique.
 * `bytes` est modifié sur place (de `from` à `to`).
 */
export function scrubBoxes(bytes: Uint8Array, from: number, to: number, depth = 0): void {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = from;
  while (at + 8 <= to) {
    let size = view.getUint32(at);
    let header = 8;
    if (size === 1) {
      if (at + 16 > to) return;
      size = Number(view.getBigUint64(at + 8));
      header = 16;
    } else if (size === 0) size = to - at;
    if (size < header || at + size > to) return; // fichier abîmé : on s'arrête là
    const type = boxType(bytes, at + 4);
    if (METADATA.has(type) && depth > 0) {
      bytes.set([0x66, 0x72, 0x65, 0x65], at + 4); // « free »
      bytes.fill(0, at + header, at + size);
    } else if (CONTAINERS.has(type)) {
      scrubBoxes(bytes, at + header, at + size, depth + 1);
    }
    at += size;
  }
}

/**
 * Retire les métadonnées d'une vidéo MP4 / MOV. Seules les petites boîtes sont lues (moov, métadonnées) :
 * les images de la vidéo (mdat) sont reprises telles quelles, sans copie.
 */
export async function stripMp4Metadata(file: Blob, type = file.type): Promise<Blob> {
  const parts: BlobPart[] = [];
  const total = file.size;
  let at = 0;
  while (at < total) {
    if (at + 8 > total) {
      parts.push(file.slice(at));
      break;
    }
    const head = await blobBytes(file.slice(at, Math.min(total, at + 16)));
    const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
    let size = view.getUint32(0);
    if (size === 1 && head.length >= 16) size = Number(view.getBigUint64(8));
    else if (size === 0) size = total - at;
    if (size < 8 || at + size > total) {
      parts.push(file.slice(at));
      break;
    }
    const kind = boxType(head, 4);
    if (kind === 'moov') {
      const box = await blobBytes(file.slice(at, at + size));
      const header = view.getUint32(0) === 1 ? 16 : 8;
      scrubBoxes(box, header, box.length, 1);
      parts.push(box as Uint8Array<ArrayBuffer>);
    } else if (METADATA.has(kind)) {
      // Boîte de métadonnées au premier niveau : remplacée par du vide de même taille
      const box = await blobBytes(file.slice(at, at + Math.min(size, 16)));
      const blank = new Uint8Array(size);
      blank.set(box.subarray(0, view.getUint32(0) === 1 ? 16 : 8));
      blank.set([0x66, 0x72, 0x65, 0x65], 4);
      parts.push(blank);
    } else {
      parts.push(file.slice(at, at + size));
    }
    at += size;
  }
  return new Blob(parts, { type });
}
