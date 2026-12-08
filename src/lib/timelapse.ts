import type { DrawingDocument } from '../engine/layers';
import { createSurface, type Surface } from '../engine/canvas';
import { renderComposite } from '../engine/renderer';
import { dbDelete, dbGet, dbSet } from './db';

/**
 * Time-lapse : une petite image du dessin est gardée après chaque action (au plus une toutes les 0,4 s),
 * avec le dessin dans la galerie. On peut ensuite l'exporter en GIF animé.
 * Au-delà de MAX_FRAMES, on garde une image sur deux : la vidéo couvre toujours tout le dessin.
 */
export const MAX_FRAMES = 360;
const SIDE = 480;
const key = (id: string) => `gallery:timelapse:${id}`;

interface Stored {
  v: 1;
  frames: Blob[];
}

export function deleteTimelapse(id: string): Promise<void> {
  return dbDelete(key(id));
}

/** Garde au plus `max` images en en retirant une sur deux (la première et la dernière restent). */
export function thinFrames<T>(frames: T[], max: number): T[] {
  if (frames.length <= max) return frames;
  const last = frames[frames.length - 1];
  const kept = frames.filter((_, i) => i % 2 === 0);
  if (kept[kept.length - 1] !== last) kept.push(last);
  return kept.length > max ? thinFrames(kept, max) : kept;
}

/** Images enregistrées du time-lapse d'un dessin de la galerie. */
export async function timelapseFrames(id: string): Promise<Blob[]> {
  const s = await dbGet<Stored>(key(id));
  return s?.v === 1 && Array.isArray(s.frames) ? s.frames : [];
}

/** Time-lapse d'un dessin de la galerie en GIF (null s'il n'y a pas assez d'images). */
export async function timelapseGif(id: string, maxFrames = 120): Promise<Blob | null> {
  const frames = await timelapseFrames(id);
  return frames.length >= 3 ? framesToGif(thinFrames(frames, maxFrames)) : null;
}

/** GIF animé : environ 12 s au plus, la dernière image reste affichée 2 s. */
export async function framesToGif(frames: Blob[]): Promise<Blob | null> {
  if (!frames.length) return null;
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
  const first = await createImageBitmap(frames[frames.length - 1]);
  const W = first.width;
  const H = first.height;
  first.close?.();
  const s = createSurface(W, H);
  const gif = GIFEncoder();
  const delay = Math.max(40, Math.min(200, Math.round(12000 / frames.length)));
  for (let i = 0; i < frames.length; i++) {
    const bmp = await createImageBitmap(frames[i]);
    // Si la toile a changé de taille entre-temps, l'image est centrée sans être déformée
    const k = Math.min(W / bmp.width, H / bmp.height);
    const dw = bmp.width * k;
    const dh = bmp.height * k;
    s.ctx.fillStyle = '#ffffff';
    s.ctx.fillRect(0, 0, W, H);
    s.ctx.drawImage(bmp, (W - dw) / 2, (H - dh) / 2, dw, dh);
    bmp.close?.();
    const data = s.ctx.getImageData(0, 0, W, H).data;
    const palette = quantize(data, 256);
    gif.writeFrame(applyPalette(data, palette), W, H, { palette, delay: i === frames.length - 1 ? 2000 : delay });
    // Laisse respirer l'interface pendant l'encodage
    if (i % 10 === 9) await new Promise((r) => setTimeout(r));
  }
  gif.finish();
  return new Blob([gif.bytes().slice()], { type: 'image/gif' });
}

export class TimelapseRecorder {
  frames: Blob[] = [];
  private surface: Surface | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private busy = false;
  private loaded: Promise<void>;

  constructor(private readonly id: string, private readonly doc: () => DrawingDocument) {
    this.loaded = dbGet<Stored>(key(id)).then((s) => {
      if (s?.v === 1 && Array.isArray(s.frames)) this.frames = [...s.frames, ...this.frames];
    });
  }

  /** À appeler après chaque changement du dessin : la capture est regroupée et différée. */
  changed(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.capture(), 400);
  }

  async capture(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const blob = await this.snapshot();
      if (!blob) return;
      await this.loaded;
      this.frames = thinFrames([...this.frames, blob], MAX_FRAMES);
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => this.save(), 2000);
    } finally {
      this.busy = false;
    }
  }

  private snapshot(): Promise<Blob | null> {
    const doc = this.doc();
    const k = Math.min(1, SIDE / Math.max(doc.width, doc.height));
    const w = Math.max(1, Math.round(doc.width * k));
    const h = Math.max(1, Math.round(doc.height * k));
    if (!this.surface || this.surface.canvas.width !== w || this.surface.canvas.height !== h) this.surface = createSurface(w, h);
    const ctx = this.surface.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    renderComposite(ctx, doc, true);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return new Promise((r) => this.surface!.canvas.toBlob((b) => r(b), 'image/jpeg', 0.85));
  }

  async save(): Promise<void> {
    clearTimeout(this.saveTimer);
    await this.loaded;
    await dbSet(key(this.id), { v: 1, frames: this.frames } satisfies Stored);
  }

  async count(): Promise<number> {
    await this.loaded;
    return this.frames.length;
  }

  /** Recommencer l'enregistrement à partir de maintenant. */
  async reset(): Promise<void> {
    await this.loaded;
    this.frames = [];
    await this.save();
  }

  /** GIF animé : environ 12 s au plus, la dernière image reste affichée 2 s. */
  async toGif(): Promise<Blob | null> {
    await this.capture();
    await this.loaded;
    return framesToGif(this.frames);
  }

  dispose(): void {
    clearTimeout(this.timer);
    if (this.saveTimer) this.save();
  }
}
