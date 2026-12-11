import type { BlendMode as PsdBlendMode, Layer as PsdLayer } from 'ag-psd';
import type { BlendMode, DrawingDocument, LayerGroup } from './layers';
import { createSurface } from './canvas';
import { renderComposite } from './renderer';
import type { LayerData, ProjectData } from './project';
import { canvasLimits, fitScale } from './limits';

/**
 * Fichiers Photoshop (.psd) avec les calques : noms, opacité, visibilité, mode de fusion,
 * masque d'écrêtage, verrous et groupes. Lus et écrits par la bibliothèque ag-psd, chargée
 * seulement quand on en a besoin. Procreate, Krita, Clip Studio, ibis Paint, MediBang… savent
 * ouvrir et enregistrer ce format : c'est le pont pour l'aller-retour.
 */

const TO_PSD: Record<BlendMode, PsdBlendMode> = {
  normal: 'normal', multiply: 'multiply', screen: 'screen', overlay: 'overlay', darken: 'darken', lighten: 'lighten',
  'color-dodge': 'color dodge', 'color-burn': 'color burn', 'hard-light': 'hard light', 'soft-light': 'soft light',
  difference: 'difference', exclusion: 'exclusion', hue: 'hue', saturation: 'saturation', color: 'color',
  luminosity: 'luminosity', add: 'linear dodge',
};
/** Modes que nous n'avons pas : le plus proche. */
const APPROX: Partial<Record<PsdBlendMode, BlendMode>> = {
  'linear burn': 'color-burn', 'darker color': 'darken', 'lighter color': 'lighten', 'vivid light': 'hard-light',
  'linear light': 'hard-light', 'pin light': 'hard-light', 'hard mix': 'hard-light', subtract: 'difference',
  subtraction: 'difference', divide: 'color-dodge',
};

export function toPsdBlend(m: BlendMode): PsdBlendMode {
  return TO_PSD[m] ?? 'normal';
}

export function fromPsdBlend(m: PsdBlendMode | undefined): BlendMode {
  if (!m) return 'normal';
  const exact = (Object.keys(TO_PSD) as BlendMode[]).find((k) => TO_PSD[k] === m);
  return exact ?? APPROX[m] ?? 'normal';
}

export interface PsdNames {
  background: string;
  layer: (n: number) => string;
  group: string;
}

/** Le dessin en .psd (calques séparés, image fusionnée pour les aperçus). */
export async function docToPsd(doc: DrawingDocument, names: PsdNames): Promise<Blob> {
  const { writePsdUint8Array } = await import('ag-psd');
  const { width, height } = doc;
  const children: PsdLayer[] = [];
  if (doc.background) {
    const bg = createSurface(width, height);
    bg.ctx.fillStyle = doc.background;
    bg.ctx.fillRect(0, 0, width, height);
    children.push({ name: names.background, canvas: bg.canvas, top: 0, left: 0 });
  }
  let open = null as { id: number; node: PsdLayer } | null;
  for (const l of doc.layers) {
    const node: PsdLayer = {
      name: l.name ?? names.layer(l.number),
      canvas: l.surface.canvas,
      top: 0,
      left: 0,
      opacity: l.opacity,
      hidden: !l.visible,
      blendMode: toPsdBlend(l.blend),
      clipping: l.clip,
      transparencyProtected: l.alphaLock,
      ...(l.locked || l.alphaLock ? { protected: { transparency: l.alphaLock, composite: l.locked, position: l.locked } } : {}),
    };
    const g = doc.groupOf(l);
    if (!g) {
      open = null;
      children.push(node);
      continue;
    }
    if (open?.id !== g.id) {
      open = {
        id: g.id,
        node: { name: g.name ?? names.group, opened: !g.collapsed, hidden: !g.visible, opacity: g.opacity, blendMode: 'pass through', children: [] },
      };
      children.push(open.node);
    }
    open.node.children!.push(node);
  }
  const composite = createSurface(width, height);
  renderComposite(composite.ctx, doc, true);
  const bytes = writePsdUint8Array(
    { width, height, children, canvas: composite.canvas },
    { trimImageData: true, generateThumbnail: true, noBackground: true },
  );
  return new Blob([bytes as BlobPart], { type: 'image/vnd.adobe.photoshop' });
}

export interface FlatLayer {
  node: PsdLayer;
  group: number | null;
  visible: boolean;
  opacity: number;
}

/**
 * Arbre de calques Photoshop → pile à plat (du bas vers le haut) avec un seul niveau de groupes,
 * comme ici : un groupe dans un groupe se fond dans le premier (visibilité et opacité comprises).
 * Les calques de réglage (sans pixels) sont laissés de côté.
 */
export function flattenPsd(children: PsdLayer[]): { layers: FlatLayer[]; groups: LayerGroup[] } {
  const layers: FlatLayer[] = [];
  const groups: LayerGroup[] = [];
  const walk = (list: PsdLayer[], group: number | null, visible: boolean, opacity: number) => {
    for (const n of list) {
      if (n.children) {
        if (group === null) {
          const g: LayerGroup = { id: groups.length + 1, name: n.name ?? null, visible: !n.hidden, opacity: n.opacity ?? 1, collapsed: n.opened === false };
          groups.push(g);
          walk(n.children, g.id, true, 1);
        } else {
          walk(n.children, group, visible && !n.hidden, opacity * (n.opacity ?? 1));
        }
      } else if (!n.adjustment) {
        layers.push({ node: n, group, visible: visible && !n.hidden, opacity: opacity * (n.opacity ?? 1) });
      }
    }
  };
  walk(children, null, true, 1);
  return { layers, groups: groups.filter((g) => layers.some((l) => l.group === g.id)) };
}

const MAX_LAYERS = 200;
/** Au-delà, ce n'est pas un dessin raisonnable (ou un fichier piégé) : on refuse avant de décoder. */
const MAX_DECLARED_SIDE = 30000;

function toPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png'));
}

export interface PsdImport {
  data: ProjectData;
  /** Taille d'origine si le dessin a été réduit pour tenir dans la mémoire de l'appareil */
  scaledFrom?: { width: number; height: number };
}

/** Ouvre un .psd en projet (calques séparés), réduit si l'appareil ne peut pas le garder en entier. */
export async function psdToProject(file: Blob): Promise<PsdImport> {
  const { readPsd, getLayerCanvas, getLayerMaskCanvas, getCompositeCanvas } = await import('ag-psd');
  const psd = readPsd(await file.arrayBuffer(), { useRawData: true, useRawThumbnail: true, skipThumbnail: true, skipLinkedFilesData: true });
  if (!psd.width || !psd.height || psd.width > MAX_DECLARED_SIDE || psd.height > MAX_DECLARED_SIDE) throw new Error('PSD size');
  const scale = fitScale(psd.width, psd.height, canvasLimits());
  const W = Math.max(16, Math.round(psd.width * scale));
  const H = Math.max(16, Math.round(psd.height * scale));
  const { layers: flat, groups } = flattenPsd(psd.children ?? []);
  if (flat.length > MAX_LAYERS) throw new Error('PSD layers');

  const sane = (b: { left?: number; top?: number; right?: number; bottom?: number }) => {
    const w = (b.right ?? 0) - (b.left ?? 0);
    const h = (b.bottom ?? 0) - (b.top ?? 0);
    return w > 0 && h > 0 && w <= MAX_DECLARED_SIDE && h <= MAX_DECLARED_SIDE && w * h <= psd.width * psd.height * 4;
  };

  const layers: LayerData[] = [];
  for (const [i, f] of flat.entries()) {
    const n = f.node;
    const full = createSurface(W, H);
    if (sane(n)) {
      const src = getLayerCanvas(n) as HTMLCanvasElement | undefined;
      if (src) {
        let pixels: HTMLCanvasElement = src;
        const mask = n.mask;
        if (mask && !mask.disabled && sane(mask)) pixels = applyMask(src, n, mask, getLayerMaskCanvas(n) as HTMLCanvasElement | undefined);
        full.ctx.imageSmoothingQuality = 'high';
        full.ctx.drawImage(pixels, (n.left ?? 0) * scale, (n.top ?? 0) * scale, pixels.width * scale, pixels.height * scale);
      }
    }
    layers.push({
      name: n.name ?? null,
      number: i + 1,
      visible: f.visible,
      opacity: Math.max(0, Math.min(1, f.opacity)),
      blend: fromPsdBlend(n.blendMode),
      locked: !!(n.protected?.composite || n.protected?.all),
      clip: !!n.clipping && i > 0,
      alphaLock: !!(n.transparencyProtected || n.protected?.transparency),
      group: f.group,
      image: await toPng(full.canvas),
    });
  }
  if (!layers.length) {
    // Image sans calques (fichier aplati) : l'image fusionnée devient le seul calque
    const comp = getCompositeCanvas(psd) as HTMLCanvasElement | undefined;
    const full = createSurface(W, H);
    if (comp) full.ctx.drawImage(comp, 0, 0, W, H);
    layers.push({ name: null, number: 1, visible: true, opacity: 1, blend: 'normal', locked: false, image: await toPng(full.canvas) });
  }
  const data: ProjectData = {
    version: 1, width: W, height: H, background: null, active: layers.length - 1, layers,
    ...(groups.length ? { groups } : {}),
  };
  return scale < 1 ? { data, scaledFrom: { width: psd.width, height: psd.height } } : { data };
}

/** Masque de calque Photoshop (gris : blanc = visible, noir = caché) appliqué aux pixels du calque. */
function applyMask(src: HTMLCanvasElement, layer: PsdLayer, mask: NonNullable<PsdLayer['mask']>, maskCanvas: HTMLCanvasElement | undefined): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const m = createSurface(w, h);
  const outside = mask.defaultColor ?? 255;
  m.ctx.fillStyle = `rgb(${outside},${outside},${outside})`;
  m.ctx.fillRect(0, 0, w, h);
  if (maskCanvas) m.ctx.drawImage(maskCanvas, (mask.left ?? 0) - (layer.left ?? 0), (mask.top ?? 0) - (layer.top ?? 0));
  const out = createSurface(w, h);
  out.ctx.drawImage(src, 0, 0);
  const px = out.ctx.getImageData(0, 0, w, h);
  const mk = m.ctx.getImageData(0, 0, w, h).data;
  for (let i = 0; i < px.data.length; i += 4) px.data[i + 3] = (px.data[i + 3] * mk[i]) / 255;
  out.ctx.putImageData(px, 0, 0);
  return out.canvas;
}

