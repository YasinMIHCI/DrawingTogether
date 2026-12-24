import type { Editor } from '../engine/editor';
import type { Room } from '../net/room';
import { createSurface } from '../engine/canvas';
import { base64ToBlob, blobToBase64, ChunkAssembler, splitChunks } from '../net/chunks';
import { GAME_H, GAME_W } from './modes';

/**
 * Dessin suivi en direct (« Devine en direct ») : aperçu du trait pendant qu'il se fait, puis les vrais pixels de la zone
 * touchée (exact pour la gomme, le remplissage, l'annulation…). `key` : tour en cours, les messages d'un autre tour sont ignorés.
 */
/** `k` : numéro du trait ; un envoi de pixels porte celui du dernier trait qu'il contient. */
interface StrokeMsg { key: string; k: number; c: string; w: number; a: number; e: boolean; p: number[] }
interface PixelsMsg { key: string; s: number; k: number; x: number; y: number; w: number; h: number; id: string; i: number; n: number; d: string; to?: string }

const LIVE_MS = 180;

const png = (c: HTMLCanvasElement) => new Promise<Blob>((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error('png'))), 'image/png'));

/** Côté dessinateur : envoie les traits de l'éditeur. Renvoie la fonction d'arrêt. */
export function sendDrawing(room: Room, editor: Editor, key: string): () => void {
  let seq = 0;
  let stroke = 0;
  let open = false;
  let buf: number[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let chain: Promise<void> = Promise.resolve();
  const canvas = editor.doc.layers[0].surface.canvas;

  const flush = (brush: { size: number; opacity: number; mode?: string }, end: boolean) => {
    clearTimeout(timer);
    timer = undefined;
    if (buf.length) {
      const m: StrokeMsg = { key, k: stroke, c: editor.color, w: brush.size, a: brush.opacity, e: brush.mode === 'erase', p: buf };
      room.send('q:line', m);
    }
    buf = end ? [] : buf.slice(-2);
  };
  const pixels = (rect: { x: number; y: number; w: number; h: number }, to?: string) => {
    const s = to ? seq : ++seq;
    const k = to && open ? stroke - 1 : stroke;
    // Copie immédiate : le dessin continue pendant l'encodage
    const tmp = createSurface(rect.w, rect.h);
    tmp.ctx.drawImage(canvas, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);
    chain = chain.then(async () => {
      if (stopped) return;
      const parts = splitChunks(await blobToBase64(await png(tmp.canvas)));
      const id = `${s}-${Math.random().toString(36).slice(2, 8)}`;
      parts.forEach((d, i) => room.send('q:px', { key, s, k, ...rect, id, i, n: parts.length, d, ...(to ? { to } : {}) } satisfies PixelsMsg));
    }).catch(() => {});
  };
  const offs = [
    editor.subscribeStroke((p, brush) => {
      if (p) {
        if (!open) stroke++;
        open = true;
        buf.push(Math.round(p.x), Math.round(p.y));
        timer ??= setTimeout(() => flush(brush, false), LIVE_MS);
      } else {
        flush(brush, true);
        open = false;
      }
    }),
    editor.subscribePixels((_layer, rect) => pixels(rect)),
    // Un joueur arrive en cours de tour : tout le dessin
    room.on('q:look', (d, from) => (d as { key: string }).key === key && pixels({ x: 0, y: 0, w: GAME_W, h: GAME_H }, from)),
  ];
  return () => {
    stopped = true;
    clearTimeout(timer);
    for (const off of offs) off();
  };
}

/** Côté devineurs : peint le dessin reçu dans `target` (960 × 720, fond blanc). Renvoie la fonction d'arrêt. */
export function watchDrawing(room: Room, target: HTMLCanvasElement, key: string, drawer: string): () => void {
  const base = createSurface(GAME_W, GAME_H);
  const ctx = target.getContext('2d')!;
  const parts = new ChunkAssembler();
  let live: { k: number; c: string; w: number; a: number; e: boolean; p: number[] }[] = [];
  let last = 0;
  let stopped = false;
  let chain: Promise<void> = Promise.resolve();
  let frame = 0;

  const paint = () => {
    frame = 0;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, GAME_W, GAME_H);
    ctx.drawImage(base.canvas, 0, 0);
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const l of live) {
      ctx.globalAlpha = l.a;
      ctx.strokeStyle = l.e ? '#ffffff' : l.c;
      ctx.lineWidth = l.w;
      ctx.beginPath();
      ctx.moveTo(l.p[0], l.p[1]);
      for (let i = 2; i < l.p.length; i += 2) ctx.lineTo(l.p[i], l.p[i + 1]);
      if (l.p.length === 2) ctx.lineTo(l.p[0] + 0.1, l.p[1]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
  const refresh = () => (frame ||= requestAnimationFrame(paint));
  const offs = [
    room.on('q:line', (d, from) => {
      const m = d as StrokeMsg;
      if (from !== drawer || m.key !== key || !Array.isArray(m.p) || m.p.length < 2) return;
      const cur = live.find((l) => l.k === m.k);
      if (cur) cur.p.push(...m.p);
      else live.push({ k: m.k, c: m.c, w: m.w, a: m.a, e: m.e, p: [...m.p] });
      refresh();
    }),
    room.on('q:px', (d, from) => {
      const m = d as PixelsMsg;
      if (from !== drawer || m.key !== key || (m.to && m.to !== room.me.id)) return;
      const data = parts.add(m.id, m.i, m.n, m.d);
      if (data === null) return;
      chain = chain.then(async () => {
        if (stopped || m.s < last) return;
        last = m.s;
        const bmp = await createImageBitmap(base64ToBlob(data));
        base.ctx.clearRect(m.x, m.y, m.w, m.h);
        base.ctx.drawImage(bmp, m.x, m.y);
        bmp.close?.();
        // Les vrais pixels remplacent l'aperçu des traits qu'ils contiennent
        live = live.filter((l) => l.k > m.k);
        refresh();
      }).catch(() => {});
    }),
  ];
  paint();
  room.send('q:look', { key });
  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    for (const off of offs) off();
  };
}
