import { DrawingDocument, Layer, BLEND_MODES, type BlendMode, type LayerGroup } from './layers';
import { createSurface } from './canvas';
import { renderComposite } from './renderer';
import { canvasLimits, fitScale, type CanvasLimits } from './limits';

export interface LayerData {
  name: string | null;
  number: number;
  visible: boolean;
  opacity: number;
  blend: BlendMode;
  locked: boolean;
  /** Masque d'écrêtage sur le calque du dessous (absent dans les anciens projets). */
  clip?: boolean;
  /** Pixels transparents verrouillés (absent dans les anciens projets). */
  alphaLock?: boolean;
  /** Groupe du calque (absent dans les anciens projets). */
  group?: number | null;
  /** Image PNG du calque. */
  image: Blob;
}

/** Projet complet (calques séparés), pour la sauvegarde locale et les fichiers .dtproj. */
export interface ProjectData {
  version: 1;
  width: number;
  height: number;
  background: string | null;
  active: number;
  layers: LayerData[];
  /** Groupes de calques (absents dans les anciens projets). */
  groups?: LayerGroup[];
}

export const PROJECT_EXTENSION = '.dtproj';

function toBlob(canvas: HTMLCanvasElement, type = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), type, quality),
  );
}

export async function saveProject(doc: DrawingDocument): Promise<ProjectData> {
  const layers: LayerData[] = [];
  for (const l of doc.layers) {
    layers.push({
      name: l.name,
      number: l.number,
      visible: l.visible,
      opacity: l.opacity,
      blend: l.blend,
      locked: l.locked,
      clip: l.clip,
      alphaLock: l.alphaLock,
      group: l.group,
      image: await toBlob(l.surface.canvas),
    });
  }
  const used = new Set(doc.layers.map((l) => l.group));
  const groups = doc.groups.filter((g) => used.has(g.id)).map((g) => ({ ...g }));
  return { version: 1, width: doc.width, height: doc.height, background: doc.background, active: doc.indexOf(doc.activeId), layers, ...(groups.length ? { groups } : {}) };
}

/** Charge les calques du projet dans un document de même taille. */
export async function loadProject(doc: DrawingDocument, data: ProjectData): Promise<void> {
  if (data.width !== doc.width || data.height !== doc.height) throw new Error('Document size mismatch');
  const layers: Layer[] = [];
  for (const ld of data.layers) {
    const layer = new Layer(doc.width, doc.height, ld.number);
    Object.assign(layer, {
      name: ld.name,
      visible: ld.visible,
      opacity: ld.opacity,
      blend: (BLEND_MODES as readonly string[]).includes(ld.blend) ? ld.blend : 'normal',
      locked: ld.locked,
      clip: !!ld.clip,
      alphaLock: !!ld.alphaLock,
      group: typeof ld.group === 'number' ? ld.group : null,
    });
    const bmp = await createImageBitmap(ld.image);
    layer.surface.ctx.drawImage(bmp, 0, 0);
    bmp.close?.();
    layers.push(layer);
  }
  doc.background = data.background;
  doc.replaceLayers(layers, data.active);
  const groups = (data.groups ?? []).filter((g) => typeof g?.id === 'number').map((g) => ({
    id: g.id, name: g.name ?? null, visible: g.visible !== false, opacity: Math.max(0, Math.min(1, Number(g.opacity ?? 1))), collapsed: !!g.collapsed,
  }));
  doc.setGroups(groups);
  // Calque d'un groupe inconnu : sans groupe
  for (const l of doc.layers) if (l.group !== null && !groups.some((g) => g.id === l.group)) l.group = null;
}

/** Image aplatie (tous les calques visibles + fond). JPEG : fond blanc si transparent. */
export async function exportImage(doc: DrawingDocument, type: 'png' | 'jpeg', quality = 0.92): Promise<Blob> {
  const s = createSurface(doc.width, doc.height);
  if (type === 'jpeg') {
    s.ctx.fillStyle = '#ffffff';
    s.ctx.fillRect(0, 0, doc.width, doc.height);
  }
  renderComposite(s.ctx, doc, true);
  return toBlob(s.canvas, `image/${type}`, quality);
}

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

/** Fichier projet (JSON, images en base64). */
export async function projectToFile(data: ProjectData): Promise<Blob> {
  const layers = await Promise.all(data.layers.map(async (l) => ({ ...l, image: await blobToDataUrl(l.image) })));
  return new Blob([JSON.stringify({ app: 'DrawingTogether', ...data, layers })], { type: 'application/json' });
}

export async function projectFromFile(file: Blob): Promise<ProjectData> {
  const json = JSON.parse(await file.text());
  if (json.app !== 'DrawingTogether' || json.version !== 1 || !Array.isArray(json.layers)) {
    throw new Error('Not a DrawingTogether project');
  }
  const layers: LayerData[] = await Promise.all(
    json.layers.map(async (l: LayerData & { image: string }) => ({ ...l, image: await (await fetch(l.image)).blob() })),
  );
  return {
    version: 1, width: json.width, height: json.height, background: json.background, active: json.active ?? 0, layers,
    ...(Array.isArray(json.groups) ? { groups: json.groups } : {}),
  };
}

/**
 * Projet trop grand pour cet appareil (ex. fait sur un ordinateur, ouvert sur un iPhone) :
 * tous les calques sont réduits pour tenir dans la mémoire. Sinon, le projet tel quel.
 */
export async function fitProject(data: ProjectData, limits: CanvasLimits = canvasLimits()): Promise<ProjectData> {
  const k = fitScale(data.width, data.height, limits);
  if (k >= 1) return data;
  const width = Math.max(16, Math.floor(data.width * k));
  const height = Math.max(16, Math.floor(data.height * k));
  const layers: LayerData[] = [];
  for (const l of data.layers) {
    const s = createSurface(width, height);
    const bmp = await createImageBitmap(l.image);
    s.ctx.imageSmoothingQuality = 'high';
    s.ctx.drawImage(bmp, 0, 0, width, height);
    bmp.close?.();
    layers.push({ ...l, image: await toBlob(s.canvas) });
  }
  return { ...data, width, height, layers };
}
