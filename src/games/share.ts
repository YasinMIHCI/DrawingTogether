import { createSurface, type Surface } from '../engine/canvas';
import { GAME_H, GAME_W, type ResultKind } from './modes';
import { composeStack, entryImage } from './media';
import type { Entry } from './game';

/**
 * La partie en vidéo (Instagram, TikTok…) ou en GIF animé : une suite d'images (« diapositives »),
 * au format vertical des réseaux. Aucune marque ni mention du site sur l'image.
 */

export interface Slide {
  canvas: HTMLCanvasElement;
  /** Durée d'affichage (ms) */
  ms: number;
  /** Fondu depuis la diapositive précédente (pas pour les images d'un flip-book) */
  fade: boolean;
}

export interface SlideOptions {
  title: string;
  /** Sous-titre (« Chaîne de Léa ») : seulement si l'on montre les pseudos */
  subtitle?: string;
  /** Pseudos des joueurs sous leurs contributions */
  names: boolean;
  nameOf: (id: string) => string;
  /** Texte d'une case vide */
  empty: string;
  /** Joueurs (générique de fin du flip-book) */
  players?: string[];
}

export const VIDEO_W = 720;
export const VIDEO_H = 1280;
export const GIF_W = 480;
export const GIF_H = 854;

const BG = '#fbf6ee';
const INK = '#1f2430';
const SOFT = '#5b6170';
const LINE = '#e3d9c8';
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let cur = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const test = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(test).width > maxW && cur) {
        lines.push(cur);
        cur = word;
      } else cur = test;
    }
    lines.push(cur);
  }
  return lines;
}

/** Fond, titre et compteur ; renvoie la zone libre pour le contenu. */
function frame(W: number, H: number, o: SlideOptions, counter?: string): { s: Surface; top: number; bottom: number } {
  const s = createSurface(W, H);
  const ctx = s.ctx;
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  ctx.font = `800 ${Math.round(W * 0.07)}px ${FONT}`;
  let y = H * 0.09;
  for (const line of wrap(ctx, o.title, W * 0.86).slice(0, 2)) {
    ctx.fillText(line, W / 2, y);
    y += W * 0.08;
  }
  if (o.subtitle) {
    ctx.fillStyle = SOFT;
    ctx.font = `600 ${Math.round(W * 0.045)}px ${FONT}`;
    ctx.fillText(o.subtitle, W / 2, y - W * 0.015);
    y += W * 0.05;
  }
  if (counter) {
    ctx.fillStyle = SOFT;
    ctx.font = `700 ${Math.round(W * 0.04)}px ${FONT}`;
    ctx.fillText(counter, W / 2, H * 0.95);
  }
  return { s, top: y + H * 0.02, bottom: H * 0.9 };
}

function roundBox(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = Math.max(2, w * 0.004);
  ctx.strokeStyle = LINE;
  ctx.stroke();
}

/** Une contribution (dessin, texte ou case vide) au centre, le pseudo dessous. */
async function entrySlide(e: Entry, W: number, H: number, o: SlideOptions, counter?: string): Promise<HTMLCanvasElement> {
  const { s, top, bottom } = frame(W, H, o, counter);
  const ctx = s.ctx;
  const pad = W * 0.06;
  const nameH = o.names && e.author ? W * 0.09 : 0;
  const room = bottom - top - nameH;
  let boxBottom: number;
  if (e.kind === 'image') {
    const img = await entryImage(e);
    const w = W - pad * 2;
    const h = Math.min(room, (w * GAME_H) / GAME_W);
    const ww = (h * GAME_W) / GAME_H;
    const x = (W - ww) / 2;
    const y = top + (room - h) / 2;
    roundBox(ctx, x, y, ww, h, W * 0.03);
    if (img) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, ww, h, W * 0.03);
      ctx.clip();
      ctx.drawImage(img, x, y, ww, h);
      ctx.restore();
    }
    boxBottom = y + h;
  } else {
    const text = e.kind === 'text' ? e.data : o.empty;
    const maxW = W - pad * 2 - W * 0.1;
    // Police aussi grande que possible tant que le texte tient
    let size = W * 0.085;
    let lines: string[] = [];
    for (; size > W * 0.035; size *= 0.9) {
      ctx.font = `700 ${Math.round(size)}px ${FONT}`;
      lines = wrap(ctx, text, maxW);
      if (lines.length * size * 1.3 + W * 0.1 <= room) break;
    }
    const lh = size * 1.3;
    const h = lines.length * lh + W * 0.1;
    const y = top + (room - h) / 2;
    roundBox(ctx, pad, y, W - pad * 2, h, W * 0.05);
    ctx.fillStyle = e.kind === 'text' ? INK : SOFT;
    ctx.textAlign = 'center';
    lines.forEach((l, i) => ctx.fillText(l, W / 2, y + W * 0.05 + size + i * lh - size * 0.15));
    boxBottom = y + h;
  }
  if (nameH) {
    ctx.fillStyle = SOFT;
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(W * 0.045)}px ${FONT}`;
    ctx.fillText(`✏️ ${o.nameOf(e.author)}`, W / 2, boxBottom + W * 0.075);
  }
  return s.canvas;
}

/** Temps de lecture d'un texte. */
function readMs(e: Entry): number {
  if (e.kind !== 'text') return 2200;
  return Math.min(5000, Math.max(2200, 1400 + e.data.length * 45));
}

/**
 * Diapositives de la partie, selon la façon dont le mode présente son résultat.
 * `loops` : nombre de tours du flip-book (une vidéo ne boucle pas toute seule ; un GIF, si).
 */
export async function gameSlides(result: ResultKind, entries: Entry[], o: SlideOptions, W = VIDEO_W, H = VIDEO_H, loops = 3): Promise<Slide[]> {
  const slides: Slide[] = [];
  if (result === 'flipbook') {
    const images = entries.filter((e) => e.kind === 'image');
    const frames: HTMLCanvasElement[] = [];
    for (const e of images) frames.push(await entrySlide({ ...e, author: '' }, W, H, { ...o, subtitle: o.subtitle }, undefined));
    for (let l = 0; l < loops; l++) frames.forEach((canvas, i) => slides.push({ canvas, ms: i === frames.length - 1 ? 700 : 300, fade: false }));
    if (o.names && o.players?.length) {
      const { s, top, bottom } = frame(W, H, o);
      const ctx = s.ctx;
      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      ctx.font = `700 ${Math.round(W * 0.055)}px ${FONT}`;
      const lh = W * 0.08;
      const start = top + (bottom - top - o.players.length * lh) / 2 + lh;
      o.players.forEach((p, i) => ctx.fillText(`✏️ ${p}`, W / 2, start + i * lh));
      slides.push({ canvas: s.canvas, ms: 2500, fade: true });
    }
  } else if (result === 'stack') {
    for (let i = 1; i <= entries.length; i++) {
      const stack = await composeStack(entries.slice(0, i));
      const { s, top, bottom } = frame(W, H, o, `${i} / ${entries.length}`);
      const k = Math.min((W * 0.88) / stack.width, (bottom - top) / stack.height);
      const w = stack.width * k;
      const h = stack.height * k;
      roundBox(s.ctx, (W - w) / 2, top, w, h, W * 0.02);
      s.ctx.drawImage(stack, (W - w) / 2, top, w, h);
      slides.push({ canvas: s.canvas, ms: i === entries.length ? 3500 : 1600, fade: true });
    }
  } else {
    for (let i = 0; i < entries.length; i++) {
      const canvas = await entrySlide(entries[i], W, H, o, entries.length > 1 ? `${i + 1} / ${entries.length}` : undefined);
      slides.push({ canvas, ms: readMs(entries[i]), fade: true });
    }
    // La fin reste un peu plus longtemps à l'écran
    if (slides.length) slides[slides.length - 1].ms += 1500;
  }
  return slides;
}

/** GIF animé : une image par diapositive (le GIF boucle tout seul). */
export async function slidesToGif(slides: Slide[]): Promise<Blob> {
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
  const gif = GIFEncoder();
  for (const sl of slides) {
    const { width: W, height: H } = sl.canvas;
    const data = sl.canvas.getContext('2d')!.getImageData(0, 0, W, H).data;
    const palette = quantize(data, 256);
    gif.writeFrame(applyPalette(data, palette), W, H, { palette, delay: sl.ms });
  }
  gif.finish();
  return new Blob([gif.bytes().slice()], { type: 'image/gif' });
}

/** Format vidéo que ce navigateur sait enregistrer (MP4 de préférence : Instagram et TikTok le lisent partout). */
export function videoFormat(): { mime: string; ext: 'mp4' | 'webm' } | null {
  if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null;
  const candidates = ['video/mp4;codecs=avc1.42E01F', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const mime = candidates.find((m) => MediaRecorder.isTypeSupported(m));
  return mime ? { mime, ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm' } : null;
}

const FPS = 30;
const FADE = 250;

/**
 * Vidéo des diapositives (enregistrée en temps réel par le navigateur : une partie de 15 s prend 15 s).
 * `progress` reçoit l'avancement de 0 à 1.
 */
export async function slidesToVideo(slides: Slide[], progress?: (p: number) => void): Promise<{ blob: Blob; ext: 'mp4' | 'webm' }> {
  const fmt = videoFormat();
  if (!fmt || !slides.length) throw new Error('video');
  const { width: W, height: H } = slides[0].canvas;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const starts: number[] = [];
  let total = 0;
  for (const sl of slides) {
    starts.push(total);
    total += sl.ms;
  }
  const draw = (t: number) => {
    let i = starts.findIndex((s, k) => t >= s && t < s + slides[k].ms);
    if (i < 0) i = slides.length - 1;
    const into = t - starts[i];
    ctx.globalAlpha = 1;
    if (i > 0 && slides[i].fade && into < FADE) {
      ctx.drawImage(slides[i - 1].canvas, 0, 0);
      ctx.globalAlpha = into / FADE;
    }
    ctx.drawImage(slides[i].canvas, 0, 0);
    ctx.globalAlpha = 1;
  };
  draw(0);
  const stream = canvas.captureStream(FPS);
  const rec = new MediaRecorder(stream, { mimeType: fmt.mime, videoBitsPerSecond: 5_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((res) => (rec.onstop = () => res()));
  rec.start(1000);
  const t0 = performance.now();
  await new Promise<void>((res) => {
    const timer = setInterval(() => {
      const t = performance.now() - t0;
      draw(Math.min(t, total - 1));
      progress?.(Math.min(1, t / total));
      if (t >= total) {
        clearInterval(timer);
        res();
      }
    }, 1000 / FPS);
  });
  rec.stop();
  await stopped;
  stream.getTracks().forEach((tr) => tr.stop());
  return { blob: new Blob(chunks, { type: fmt.mime.split(';')[0] }), ext: fmt.ext };
}
