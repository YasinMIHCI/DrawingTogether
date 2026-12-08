import type { Command } from './history';
import type { Rect } from './geometry';
import { createSurface } from './canvas';
import { drawLayers } from './renderer';
import { compositeOp, type DrawingDocument, type Layer, type LayerGroup, type LayerProps } from './layers';

/**
 * Pixels transparents verrouillés : `after` garde la transparence de `before`.
 * Les couleurs nouvelles restent là où il y avait déjà quelque chose ; ailleurs rien ne change
 * (la gomme ne fait donc rien, comme dans les logiciels de dessin).
 */
export function keepAlpha(before: ImageData, after: ImageData): void {
  const b = before.data;
  const a = after.data;
  for (let i = 0; i < a.length; i += 4) {
    const alpha = b[i + 3];
    if (alpha === 0) {
      a[i] = a[i + 1] = a[i + 2] = a[i + 3] = 0;
    } else if (a[i + 3] === 0) {
      a[i] = b[i];
      a[i + 1] = b[i + 1];
      a[i + 2] = b[i + 2];
      a[i + 3] = alpha;
    } else {
      a[i + 3] = alpha;
    }
  }
}

const PAINT_LABELS = new Set(['stroke', 'fill', 'shape', 'text', 'filter']);

/** Modification de pixels d'un calque : on garde les pixels avant/après de la zone touchée. */
export class PixelPatch implements Command {
  readonly bytes: number;
  constructor(
    readonly label: string,
    private readonly layer: Layer,
    private readonly rect: Rect,
    private readonly before: ImageData,
    private readonly after: ImageData,
  ) {
    this.bytes = rect.w * rect.h * 8;
    // Les outils de dessin passent tous par ici : on y applique le verrou de transparence
    // (pas aux déplacements ni à « effacer le calque », qui doivent rester possibles)
    if (layer.alphaLock && PAINT_LABELS.has(label)) {
      keepAlpha(before, after);
      layer.surface.ctx.putImageData(after, rect.x, rect.y);
    }
  }
  undo(): void {
    this.layer.surface.ctx.putImageData(this.before, this.rect.x, this.rect.y);
  }
  affected() {
    return [{ layer: this.layer, rect: this.rect }];
  }
  redo(): void {
    this.layer.surface.ctx.putImageData(this.after, this.rect.x, this.rect.y);
  }
}

export class AddLayer implements Command {
  readonly label = 'addLayer';
  readonly bytes: number;
  constructor(
    private readonly doc: DrawingDocument,
    private readonly layer: Layer,
    private readonly index: number,
    private readonly prevActive: number,
  ) {
    this.bytes = doc.width * doc.height * 4;
  }
  redo(): void {
    this.doc.insert(this.layer, this.index);
    this.doc.activeId = this.layer.id;
  }
  undo(): void {
    this.doc.remove(this.layer.id);
    this.doc.activeId = this.prevActive;
  }
}

export class RemoveLayer implements Command {
  readonly label = 'removeLayer';
  readonly bytes: number;
  private index = -1;
  constructor(private readonly doc: DrawingDocument, private readonly layer: Layer) {
    this.bytes = doc.width * doc.height * 4;
  }
  redo(): void {
    this.index = this.doc.remove(this.layer.id)?.index ?? -1;
  }
  undo(): void {
    this.doc.insert(this.layer, this.index);
    this.doc.activeId = this.layer.id;
  }
}

export class MoveLayer implements Command {
  readonly label = 'moveLayer';
  readonly bytes = 64;
  constructor(
    private readonly doc: DrawingDocument,
    private readonly id: number,
    private readonly from: number,
    private readonly to: number,
  ) {}
  redo(): void {
    this.doc.move(this.id, this.to);
  }
  undo(): void {
    this.doc.move(this.id, this.from);
  }
}

/** Interrupteurs : chaque changement reste une étape d'annulation à part. */
const TOGGLES = new Set(['visible', 'locked', 'clip', 'alphaLock']);

/** Changement de propriétés (opacité, visibilité…). Les changements rapprochés du même réglage sont fusionnés. */
export class SetLayerProps implements Command {
  readonly label = 'layerProps';
  readonly bytes = 64;
  private time = Date.now();
  constructor(
    private readonly layer: Layer,
    private readonly before: LayerProps,
    private after: LayerProps,
  ) {}
  redo(): void {
    Object.assign(this.layer, this.after);
  }
  undo(): void {
    Object.assign(this.layer, this.before);
  }
  merge(next: Command): boolean {
    if (!(next instanceof SetLayerProps) || next.layer !== this.layer) return false;
    const keys = (p: LayerProps) => Object.keys(p).sort().join();
    if (keys(next.after) !== keys(this.after) || TOGGLES.has(keys(this.after))) {
      return false;
    }
    if (next.time - this.time > 1000) return false;
    this.after = next.after;
    this.time = next.time;
    return true;
  }
}

/** Fusionne un calque dans celui du dessous. */
export class MergeDown implements Command {
  readonly label = 'mergeDown';
  readonly bytes: number;
  private before: ImageData | null = null;
  private after: ImageData | null = null;
  private index = -1;
  constructor(
    private readonly doc: DrawingDocument,
    private readonly upper: Layer,
    private readonly lower: Layer,
  ) {
    this.bytes = doc.width * doc.height * 12;
  }
  redo(): void {
    const { width: w, height: h } = this.doc;
    const ctx = this.lower.surface.ctx;
    if (!this.before) {
      this.before = ctx.getImageData(0, 0, w, h);
      ctx.save();
      if (this.upper.clip) {
        // Calque écrêté : il ne déborde pas du calque du dessous
        const tmp = createSurface(w, h);
        tmp.ctx.drawImage(this.lower.surface.canvas, 0, 0);
        tmp.ctx.globalAlpha = this.upper.opacity;
        tmp.ctx.globalCompositeOperation = compositeOp(this.upper.blend);
        tmp.ctx.drawImage(this.upper.surface.canvas, 0, 0);
        tmp.ctx.globalAlpha = 1;
        tmp.ctx.globalCompositeOperation = 'destination-in';
        tmp.ctx.drawImage(this.lower.surface.canvas, 0, 0);
        ctx.globalCompositeOperation = 'copy';
        ctx.drawImage(tmp.canvas, 0, 0);
      } else {
        ctx.globalAlpha = this.upper.opacity;
        ctx.globalCompositeOperation = compositeOp(this.upper.blend);
        ctx.drawImage(this.upper.surface.canvas, 0, 0);
      }
      ctx.restore();
      this.after = ctx.getImageData(0, 0, w, h);
    } else {
      ctx.putImageData(this.after!, 0, 0);
    }
    this.index = this.doc.remove(this.upper.id)?.index ?? -1;
    this.doc.activeId = this.lower.id;
  }
  undo(): void {
    this.lower.surface.ctx.putImageData(this.before!, 0, 0);
    this.doc.insert(this.upper, this.index);
    this.doc.activeId = this.upper.id;
  }
}

/** Aplatit l'image : un seul calque avec le rendu de tous les calques visibles (fond non compris). */
export class FlattenImage implements Command {
  readonly label = 'flatten';
  readonly bytes: number;
  private readonly before: Layer[];
  private readonly beforeActive: number;
  private readonly flat: Layer;
  constructor(private readonly doc: DrawingDocument) {
    this.before = [...doc.layers];
    this.beforeActive = doc.activeId;
    this.flat = doc.createLayer();
    drawLayers(this.flat.surface.ctx, doc, 0, doc.layers.length);
    this.bytes = doc.width * doc.height * 4 * (doc.layers.length + 1);
  }
  redo(): void {
    this.doc.layers = [this.flat];
    this.doc.activeId = this.flat.id;
  }
  undo(): void {
    this.doc.layers = [...this.before];
    this.doc.activeId = this.beforeActive;
  }
}

/** Plusieurs commandes annulées / rétablies ensemble. */
export class CompoundCommand implements Command {
  readonly bytes: number;
  constructor(readonly label: string, private readonly parts: Command[]) {
    this.bytes = parts.reduce((n, c) => n + c.bytes, 0);
  }
  undo(): void {
    for (let i = this.parts.length - 1; i >= 0; i--) this.parts[i].undo();
  }
  redo(): void {
    for (const c of this.parts) c.redo();
  }
  affected() {
    return this.parts.flatMap((c) => c.affected?.() ?? []);
  }
}

/** État des groupes : les groupes et le groupe de chaque calque. */
export interface GroupSnapshot {
  groups: LayerGroup[];
  members: [Layer, number | null][];
}
export function groupSnapshot(doc: DrawingDocument): GroupSnapshot {
  return { groups: doc.groups.map((g) => ({ ...g })), members: doc.layers.map((l) => [l, l.group]) };
}

/** Changement des groupes de calques (créer, renommer, masquer, sortir un calque…), annulable d'un coup. */
export class SetGroups implements Command {
  readonly label = 'groups';
  readonly bytes = 256;
  private time = Date.now();
  constructor(
    private readonly doc: DrawingDocument,
    private readonly before: GroupSnapshot,
    private after: GroupSnapshot,
    /** Réglage glissé (opacité) : les changements rapprochés sont fusionnés */
    private readonly mergeKey: string | null = null,
  ) {}
  private apply(s: GroupSnapshot) {
    this.doc.setGroups(s.groups.map((g) => ({ ...g })));
    for (const [l, g] of s.members) l.group = g;
  }
  redo(): void {
    this.apply(this.after);
  }
  undo(): void {
    this.apply(this.before);
  }
  merge(next: Command): boolean {
    if (!(next instanceof SetGroups) || !this.mergeKey || next.mergeKey !== this.mergeKey || next.time - this.time > 1000) return false;
    this.after = next.after;
    this.time = next.time;
    return true;
  }
}
