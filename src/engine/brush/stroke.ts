import { createSurface, type Surface } from '../canvas';
import { clampRect, unionRect, type Rect } from '../geometry';
import { compositeOp, type Layer } from '../layers';
import { hexToRgb, hsvToRgb, rgbToHex, rgbToHsv } from '../color';
import { keepAlpha, PixelPatch } from '../commands';
import { inDisk, rng } from '../random';
import { StrokeSampler, type Dab, type InputPoint } from './sampler';
import type { BrushSettings, GrainKind } from './settings';
import { drawTip, getTip, getTipMask, loadTipImage, tintInto, TIP_VARIANTS } from './tips';
import { grainCanvas } from './grain';
import { clipToSelection, TempSurface } from '../selection';

/** Une empreinte concrète d'un tampon (particule, dispersion…), relative au tampon. */
interface Mark {
  ox: number;
  oy: number;
  size: number;
  alpha: number;
  angle: number;
  variant: number;
  /** Pointe retournée (miroir) */
  flip: boolean;
  /** Couleur propre à cette empreinte (couleur dynamique), sinon celle du pinceau */
  color: string | null;
}

/** Une copie du trait par symétrie : rotation autour du centre, puis miroirs. */
interface Copy {
  rot: number;
  mx: boolean;
  my: boolean;
}

/** Couleur dynamique : base en TSV, couleur 2 en RVB. */
interface ColorDyn {
  rgb: [number, number, number];
  hsv: [number, number, number];
  rgb2: [number, number, number];
}

const DEG = Math.PI / 180;
/** Taille des tuiles de la photo de départ du trait. */
const TILE = 256;

/** Distance max. touchée autour du centre d'une empreinte : une pointe carrée tournée va jusqu'à size·√2/2. */
function reach(size: number): number {
  return size * 0.75 + 2;
}

/**
 * Dessine un trait sur un calque.
 * - Peindre / gommer : les tampons vont dans un tampon de trait, et le calque est recomposé
 *   à partir d'une copie prise au début : opacité uniforme, grain du papier, annulation exacte.
 * - Étaler / flouter : chaque tampon modifie directement le calque.
 */
export class StrokeRenderer {
  private _buffer: Surface | null = null;
  private _snapshot: Surface | null = null;
  private layer: Layer | null = null;
  private s: BrushSettings | null = null;
  private color = '#000000';
  private simulate = false;
  private sampler: StrokeSampler | null = null;
  private dabs: Dab[] = [];
  private marks: Mark[][] = [];
  private rand = rng(1);
  private pending: Rect | null = null;
  private total: Rect | null = null;
  private grainPatterns = new Map<GrainKind, CanvasPattern>();
  private grainTmp = new TempSurface();
  private carrier: Surface | null = null;
  private maskTmp = new TempSurface();
  private smallTmp = new TempSurface();
  private clipTmp = new TempSurface();
  private selection: HTMLCanvasElement | null = null;
  /**
   * Photo du calque au début du trait, prise par tuiles au fur et à mesure que le trait avance :
   * sur une grande toile, copier tout le calque à chaque trait ralentirait le premier contact.
   */
  private tiles: Uint8Array | null = null;
  private tileCols = 0;
  /** Zone du tampon de trait salie par le trait précédent (effacée au début du suivant ou de la fin affinée). */
  private bufferDirty: Rect | null = null;
  /**
   * Symétrie : chaque tampon est aussi dessiné en miroir (axe vertical `x`, horizontal `y`, au centre de la toile),
   * et `radial` fois autour du centre (mandala, flocon avec un miroir).
   */
  symmetry: { x: boolean; y: boolean; radial?: number } = { x: false, y: false };
  /** Couleur 2 (mélange à la pression, couleur qui va et vient le long du trait). */
  secondary = '#ffffff';
  /** Zoom de la vue (la corde du stabilisateur se règle en pixels de l'écran). */
  zoom = 1;
  /** Tampon de duplication : décalage de la source par rapport au pinceau (null = source pas encore choisie). */
  cloneOffset: { x: number; y: number } | null = null;
  private copies: Copy[] = [{ rot: 0, mx: false, my: false }];
  private dyn: ColorDyn | null = null;
  private tintSurfaces = new Map<number, Surface>();
  private sketchPts: { x: number; y: number }[] = [];
  private cloneTmp = new TempSurface();

  constructor(private readonly width: number, private readonly height: number) {}

  // Créés à la première utilisation : une grande toile partagée ne coûte pas de mémoire inutile.
  private get buffer(): Surface {
    return (this._buffer ??= createSurface(this.width, this.height));
  }
  private get snapshot(): Surface {
    return (this._snapshot ??= createSurface(this.width, this.height));
  }

  get active(): boolean {
    return this.layer !== null;
  }

  private get direct(): boolean {
    const m = this.s?.mode;
    return m === 'smudge' || m === 'blur' || m === 'clone';
  }

  /**
   * `simulatePressure` : souris ou doigt, le début et la fin du trait sont affinés artificiellement.
   * `selection` : canvas de sélection, le trait ne sort pas de la zone sélectionnée.
   */
  begin(
    layer: Layer,
    settings: BrushSettings,
    color: string,
    p: InputPoint,
    simulatePressure = false,
    selection: HTMLCanvasElement | null = null,
  ): void {
    this.layer = layer;
    this.selection = selection;
    this.s = { ...settings };
    this.simulate = simulatePressure;
    this.sampler = new StrokeSampler(this.s, simulatePressure, this.zoom);
    this.rand = rng((Math.random() * 2 ** 32) >>> 0);
    this.dabs = [];
    this.marks = [];
    this.sketchPts = [];
    this.carrier = null;
    if (this.s.tip === 'image') loadTipImage(this.s.tipImage);
    this.copies = symmetryCopies(this.symmetry);
    this.setupColor(color);
    this.clearBuffer();
    this.tileCols = Math.ceil(this.width / TILE);
    const n = this.tileCols * Math.ceil(this.height / TILE);
    if (!this.tiles || this.tiles.length !== n) this.tiles = new Uint8Array(n);
    else this.tiles.fill(0);
    this.pending = null;
    this.total = null;
    this.addDabs(this.sampler.begin(p));
  }

  add(points: InputPoint[]): void {
    if (!this.sampler) return;
    for (const p of points) this.addDabs(this.sampler.add(p));
  }

  /** Aérographe : appelé régulièrement pendant le trait, la peinture continue de sortir sur place. */
  hold(): void {
    if (!this.sampler || !this.s?.airbrush) return;
    this.addDabs(this.sampler.hold());
  }

  /** Position du pinceau (en retard sur le stylet avec la corde ou le lissage), null hors trait. */
  get brushPos(): InputPoint | null {
    return this.sampler?.brushPos ?? null;
  }

  /** Couleur du trait : fixe, tirée une fois (variation par trait) ou calculée à chaque tampon. */
  private setupColor(color: string): void {
    const s = this.s!;
    const jitter = s.hueJitter > 0 || s.satJitter > 0 || s.lightJitter > 0;
    this.dyn = null;
    this.color = color;
    if (s.mode === 'erase') return;
    const rgb = hexToRgb(color);
    const hsv = rgbToHsv(...rgb);
    if (jitter && s.jitterPerStroke) {
      this.color = rgbToHex(...this.jitterRgb(hsv));
      if (s.pressureMix > 0 || s.colorCycle > 0) this.dyn = { rgb: hexToRgb(this.color), hsv: rgbToHsv(...hexToRgb(this.color)), rgb2: hexToRgb(this.secondary) };
      return;
    }
    if (jitter || s.pressureMix > 0 || s.colorCycle > 0) this.dyn = { rgb, hsv, rgb2: hexToRgb(this.secondary) };
  }

  private jitterRgb(hsv: [number, number, number]): [number, number, number] {
    const s = this.s!;
    const r = this.rand;
    let [h, sa, v] = hsv;
    if (s.hueJitter) h = (((h + (r() - 0.5) * s.hueJitter * 360) % 360) + 360) % 360;
    if (s.satJitter) sa = Math.max(0, Math.min(1, sa + (r() - 0.5) * s.satJitter));
    if (s.lightJitter) v = Math.max(0, Math.min(1, v + (r() - 0.5) * s.lightJitter));
    return hsvToRgb(h, sa, v);
  }

  /** Couleur d'une empreinte : variation, mélange avec la couleur 2 (pression, le long du trait). */
  private dynColor(d: Dab): string {
    const s = this.s!;
    const dyn = this.dyn!;
    let rgb = s.jitterPerStroke || !(s.hueJitter || s.satJitter || s.lightJitter) ? dyn.rgb : this.jitterRgb(dyn.hsv);
    let mix = 0;
    if (s.pressureMix > 0) mix = Math.max(mix, d.pressure * s.pressureMix);
    if (s.colorCycle > 0) {
      const t = d.dist / (s.colorCycle * s.size);
      mix = Math.max(mix, 1 - Math.abs((t % 2) - 1));
    }
    if (mix > 0) rgb = [0, 1, 2].map((i) => rgb[i] + (dyn.rgb2[i] - rgb[i]) * mix) as [number, number, number];
    return rgbToHex(Math.round(rgb[0]), Math.round(rgb[1]), Math.round(rgb[2]));
  }

  private clearBuffer(): void {
    const r = this.bufferDirty ? clampRect(this.bufferDirty, this.width, this.height) : null;
    if (r) this.buffer.ctx.clearRect(r.x, r.y, r.w, r.h);
    this.bufferDirty = null;
  }

  /**
   * Copie dans la photo de départ les tuiles de `r` pas encore copiées.
   * À appeler avant de modifier ces pixels du calque, et avant de lire la photo.
   */
  private ensureSnapshot(r: Rect): void {
    const tiles = this.tiles;
    if (!tiles || !this.layer) return;
    const c = clampRect(r, this.width, this.height);
    if (!c) return;
    const snap = this.snapshot.ctx;
    const src = this.layer.surface.canvas;
    const cols = this.tileCols;
    const tx0 = Math.floor(c.x / TILE);
    const tx1 = Math.floor((c.x + c.w - 1) / TILE);
    const ty0 = Math.floor(c.y / TILE);
    const ty1 = Math.floor((c.y + c.h - 1) / TILE);
    for (let ty = ty0; ty <= ty1; ty++) {
      let tx = tx0;
      while (tx <= tx1) {
        if (tiles[ty * cols + tx]) {
          tx++;
          continue;
        }
        // Suite de tuiles à copier sur la ligne : une seule copie
        const start = tx;
        while (tx <= tx1 && !tiles[ty * cols + tx]) tiles[ty * cols + tx++] = 1;
        const x = start * TILE;
        const y = ty * TILE;
        const w = Math.min(tx * TILE, this.width) - x;
        const h = Math.min(TILE, this.height - y);
        snap.clearRect(x, y, w, h);
        snap.drawImage(src, x, y, w, h, x, y, w, h);
      }
    }
  }

  /** Applique au calque les zones modifiées depuis le dernier appel. */
  flush(): Rect | null {
    const r = this.pending;
    if (!r || !this.layer || !this.s) return null;
    this.pending = null;
    if (this.direct) {
      this.lockAlpha(r);
      return r;
    }
    this.ensureSnapshot(r);
    const ctx = this.layer.surface.ctx;
    ctx.save();
    ctx.clearRect(r.x, r.y, r.w, r.h);
    ctx.drawImage(this.snapshot.canvas, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
    let src: CanvasImageSource = this.buffer.canvas;
    let sx = r.x;
    let sy = r.y;
    if (this.s.grain > 0) {
      const tmp = this.grainTmp.get(r.w, r.h);
      tmp.ctx.drawImage(this.buffer.canvas, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
      tmp.ctx.globalCompositeOperation = 'destination-out';
      tmp.ctx.globalAlpha = this.s.grain;
      const pattern = this.getGrainPattern(tmp.ctx, this.s.grainKind ?? 'paper');
      if (pattern) {
        // Grain fixé au document : il ne bouge pas d'un trait à l'autre.
        pattern.setTransform(new DOMMatrix().translate(-r.x, -r.y).scale(this.s.grainScale));
        tmp.ctx.fillStyle = pattern;
        tmp.ctx.fillRect(0, 0, r.w, r.h);
      }
      tmp.ctx.globalAlpha = 1;
      tmp.ctx.globalCompositeOperation = 'source-over';
      src = tmp.canvas;
      sx = 0;
      sy = 0;
    }
    // Lavis : le trait ne dépasse pas son opacité ; accumulation : l'opacité est déjà dans chaque tampon
    ctx.globalAlpha = this.s.buildUp ? 1 : this.s.opacity;
    ctx.globalCompositeOperation = this.s.mode === 'erase' ? 'destination-out' : compositeOp(this.s.blend ?? 'normal');
    ctx.drawImage(src, sx, sy, r.w, r.h, r.x, r.y, r.w, r.h);
    ctx.restore();
    if (this.selection) clipToSelection(ctx, this.snapshot.canvas, this.selection, r, this.clipTmp.get(r.w, r.h));
    this.lockAlpha(r);
    return r;
  }

  /** Pixels transparents verrouillés : aperçu exact pendant le trait (la commande finale l'applique aussi). */
  private lockAlpha(r: Rect): void {
    if (!this.layer?.alphaLock) return;
    const ctx = this.layer.surface.ctx;
    const after = ctx.getImageData(r.x, r.y, r.w, r.h);
    keepAlpha(this.snapshot.ctx.getImageData(r.x, r.y, r.w, r.h), after);
    ctx.putImageData(after, r.x, r.y);
  }

  /** Termine le trait et renvoie la commande d'annulation (null si rien n'a été dessiné). */
  end(): PixelPatch | null {
    if (!this.sampler || !this.layer) return null;
    this.addDabs(this.sampler.end());
    if (!this.direct && this.s!.mode !== 'sketch' && (this.simulate || this.s!.taperPen) && this.s!.taperOut > 0) this.applyTaperOut();
    this.flush();
    const layer = this.layer;
    const r = this.total;
    // Tuiles du rectangle jamais touchées par le trait : le calque n'y a pas changé
    if (r) this.ensureSnapshot(r);
    this.reset();
    if (!r) return null;
    const before = this.snapshot.ctx.getImageData(r.x, r.y, r.w, r.h);
    const after = layer.surface.ctx.getImageData(r.x, r.y, r.w, r.h);
    return new PixelPatch('stroke', layer, r, before, after);
  }

  /** Annule le trait en cours (ex. le 2e doigt arrive : c'était un geste, pas un trait). */
  cancel(): void {
    const r = this.total;
    const layer = this.layer;
    if (r) this.ensureSnapshot(r);
    this.reset();
    if (!r || !layer) return;
    const ctx = layer.surface.ctx;
    ctx.clearRect(r.x, r.y, r.w, r.h);
    ctx.drawImage(this.snapshot.canvas, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
  }

  private reset(): void {
    this.bufferDirty = unionRect(this.bufferDirty, this.total);
    this.layer = null;
    this.sampler = null;
    this.pending = null;
    this.total = null;
    this.dabs = [];
    this.marks = [];
    this.sketchPts = [];
    this.carrier = null;
    this.selection = null;
  }

  private getGrainPattern(ctx: CanvasRenderingContext2D, kind: GrainKind): CanvasPattern | null {
    let p = this.grainPatterns.get(kind);
    if (!p) {
      p = ctx.createPattern(grainCanvas(kind), 'repeat') ?? undefined;
      if (p) this.grainPatterns.set(kind, p);
    }
    return p ?? null;
  }

  /** Les positions (et angles) d'une empreinte et de ses copies par symétrie. */
  private place(x: number, y: number, angle: number): [number, number, number][] {
    if (this.copies.length === 1) return [[x, y, angle]];
    const cx = this.width / 2;
    const cy = this.height / 2;
    return this.copies.map((c) => {
      let px = x;
      let py = y;
      let a = angle;
      if (c.rot) {
        const cos = Math.cos(c.rot);
        const sin = Math.sin(c.rot);
        const dx = x - cx;
        const dy = y - cy;
        px = cx + dx * cos - dy * sin;
        py = cy + dx * sin + dy * cos;
        a += c.rot;
      }
      if (c.mx) px = this.width - px;
      if (c.my) py = this.height - py;
      if (c.mx !== c.my) a = -a;
      return [px, py, a];
    });
  }

  /** Surface de travail pour colorier une pointe (une par résolution, toujours à la bonne taille). */
  private tintSurface(res: number): Surface {
    let t = this.tintSurfaces.get(res);
    if (!t) {
      t = createSurface(res, res);
      this.tintSurfaces.set(res, t);
    }
    return t;
  }

  private touch(x: number, y: number, size: number): void {
    const half = reach(size);
    const r = clampRect({ x: x - half, y: y - half, w: half * 2, h: half * 2 }, this.width, this.height);
    this.pending = unionRect(this.pending, r);
    this.total = unionRect(this.total, r);
  }

  private addDabs(dabs: Dab[]): void {
    if (!this.s) return;
    for (const d of dabs) {
      if (this.direct) {
        if (this.s.mode === 'blur') this.blurDab(d);
        else if (this.s.mode === 'clone') this.cloneDab(d);
        else this.smudgeDab(d);
        continue;
      }
      if (this.s.mode === 'sketch') {
        this.sketchDab(d);
        continue;
      }
      const marks = this.makeMarks(d);
      this.dabs.push(d);
      this.marks.push(marks);
      this.drawMarks(d, marks);
    }
  }

  private makeMarks(d: Dab): Mark[] {
    const s = this.s!;
    const r = this.rand;
    const out: Mark[] = [];
    for (let k = 0; k < s.count; k++) {
      const [ox, oy] = s.count > 1 ? inDisk(r, 0.5 * s.scatter) : s.scatter > 0 ? inDisk(r, s.scatter) : [0, 0];
      let angle = s.angle * DEG;
      if (s.angleMode === 'direction') angle += d.dir;
      else if (s.angleMode === 'random') angle += r() * Math.PI * 2;
      else if (s.angleMode === 'tilt') angle += d.azimuth;
      if (s.angleJitter) angle += (r() - 0.5) * s.angleJitter * DEG;
      out.push({
        ox,
        oy,
        size: (s.count > 1 ? s.particleSize : 1) * (1 - s.sizeJitter * r()),
        alpha: 1 - s.opacityJitter * r(),
        angle,
        variant: Math.floor(r() * TIP_VARIANTS[s.tip]),
        flip: s.flip && r() < 0.5,
        color: this.dyn ? this.dynColor(d) : null,
      });
    }
    return out;
  }

  private drawMarks(d: Dab, marks: Mark[]): void {
    const s = this.s!;
    const ctx = this.buffer.ctx;
    const base = s.mode === 'erase' ? '#000000' : this.color;
    const opacity = s.buildUp ? s.opacity : 1;
    for (const m of marks) {
      const raw = d.size * m.size;
      // Traits très fins : on garde 1 px et on réduit la densité, sinon le trait disparaît.
      const size = Math.max(1, raw);
      const x = d.x + m.ox * d.size;
      const y = d.y + m.oy * d.size;
      const color = m.color ?? base;
      if (s.aliased) {
        // Pixel net : pas d'anticrénelage, pas de densité partielle
        ctx.globalAlpha = Math.min(1, d.alpha * m.alpha * opacity);
        ctx.fillStyle = color;
        for (const [px, py] of this.place(x, y, 0)) {
          fillPixelTip(ctx, px, py, Math.max(1, Math.round(raw)), s.tip === 'square');
          this.touch(px, py, size);
        }
        continue;
      }
      ctx.globalAlpha = Math.min(1, d.alpha * m.alpha * opacity * Math.min(1, raw));
      const tip = m.color
        ? tintInto(this.tintSurface(getTipMask(s.tip, s.hardness, size, m.variant, s.tipImage).canvas.width), getTipMask(s.tip, s.hardness, size, m.variant, s.tipImage), color)
        : getTip(s.tip, s.hardness, size, color, m.variant, s.tipImage);
      for (const [px, py, a] of this.place(x, y, m.angle)) {
        drawTip(ctx, tip, px, py, size, a, s.roundness, m.flip);
        this.touch(px, py, size);
      }
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Croquis (moteur « Croquis » de Krita) : le trait, plus des fils fins tendus vers les points voisins
   * déjà tracés ; plus on repasse près d'un endroit, plus il se remplit, comme des hachures au crayon.
   */
  private sketchDab(d: Dab): void {
    const s = this.s!;
    const ctx = this.buffer.ctx;
    const r = this.rand;
    const pts = this.sketchPts;
    const prev = pts[pts.length - 1];
    const reachR = Math.max(4, s.size);
    const R2 = reachR * reachR;
    const width = Math.max(0.5, s.lineWidth * (s.pressureSize ? d.size / s.size : 1));
    const opacity = s.buildUp ? s.opacity : 1;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = width;
    ctx.strokeStyle = this.dyn ? this.dynColor(d) : this.color;
    // Le trait lui-même
    if (prev) {
      ctx.globalAlpha = Math.min(1, d.alpha * opacity);
      ctx.beginPath();
      for (const [[ax, ay], [bx, by]] of this.placeSegment(prev.x, prev.y, d.x, d.y)) {
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
      }
      ctx.stroke();
    }
    // Les fils vers les voisins (les plus proches ont plus de chances d'être reliés)
    ctx.globalAlpha = Math.min(1, d.alpha * opacity * 0.3);
    ctx.beginPath();
    let any = false;
    const from = Math.max(0, pts.length - 1500);
    for (let i = from; i < pts.length - 2; i++) {
      const q = pts[i];
      const dx = q.x - d.x;
      const dy = q.y - d.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= R2 || r() > (1 - d2 / R2) * 0.45) continue;
      for (const [[ax, ay], [bx, by]] of this.placeSegment(d.x + dx * 0.25, d.y + dy * 0.25, q.x - dx * 0.25, q.y - dy * 0.25)) {
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
      }
      any = true;
    }
    if (any) ctx.stroke();
    ctx.restore();
    pts.push({ x: d.x, y: d.y });
    for (const [px, py] of this.place(d.x, d.y, 0)) this.touch(px, py, 2 * reachR + width);
  }

  private placeSegment(ax: number, ay: number, bx: number, by: number): [[number, number], [number, number]][] {
    const a = this.place(ax, ay, 0);
    const b = this.place(bx, by, 0);
    return a.map((p, i) => [[p[0], p[1]], [b[i][0], b[i][1]]]);
  }

  /** Fin de trait affinée (souris/doigt) : on réduit les derniers tampons et on redessine. */
  private applyTaperOut(): void {
    const s = this.s!;
    const last = this.dabs[this.dabs.length - 1];
    if (!last) return;
    const len = s.taperOut * s.size;
    for (let i = this.dabs.length - 1; i >= 0; i--) {
      const d = this.dabs[i];
      const from = last.dist - d.dist;
      if (from >= len) break;
      d.size *= Math.max(0.08, Math.sqrt(from / len));
    }
    this.bufferDirty = unionRect(this.bufferDirty, this.total);
    this.clearBuffer();
    this.dabs.forEach((d, i) => this.drawMarks(d, this.marks[i]));
    this.pending = this.total;
  }

  // ---------- Étaler / flouter ----------

  /** Masque la surface `src` (taille S) par la pointe, puis la mélange dans le calque avec la force `a`. */
  private blendIntoLayer(src: Surface, S: number, rx: number, ry: number, d: Dab, a: number): void {
    const s = this.s!;
    const ctx = this.layer!.surface.ctx;
    const tip = getTipMask(s.tip, s.hardness, d.size, 0, s.tipImage);
    const angle = (s.angleMode === 'direction' ? d.dir : s.angleMode === 'tilt' ? d.azimuth : 0) + s.angle * DEG;
    const masked = this.maskTmp.get(S, S);
    masked.ctx.drawImage(src.canvas, 0, 0, S, S, 0, 0, S, S);
    masked.ctx.globalCompositeOperation = 'destination-in';
    drawTip(masked.ctx, tip, d.x - rx, d.y - ry, d.size, angle, s.roundness);
    masked.ctx.globalCompositeOperation = 'source-over';
    // Photo de départ prise avant de modifier ces pixels (annulation, sélection)
    const h = reach(d.size);
    this.ensureSnapshot({ x: d.x - h, y: d.y - h, w: h * 2, h: h * 2 });
    // calque = calque × (1 − a·masque) + source·a·masque
    ctx.save();
    ctx.globalAlpha = a;
    ctx.globalCompositeOperation = 'destination-out';
    drawTip(ctx, tip, d.x, d.y, d.size, angle, s.roundness);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(masked.canvas, 0, 0, S, S, rx, ry, S, S);
    ctx.restore();
    this.touch(d.x, d.y, d.size);
    if (this.selection) {
      const r = clampRect({ x: rx, y: ry, w: S, h: S }, this.width, this.height);
      if (r) clipToSelection(ctx, this.snapshot.canvas, this.selection, r, this.clipTmp.get(r.w, r.h));
    }
  }

  /** Mélange progressivement `ctx` (taille S) vers une image ou une couleur. */
  private static lerpTo(ctx: CanvasRenderingContext2D, S: number, rate: number, draw: () => void): void {
    ctx.save();
    ctx.globalAlpha = rate;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillRect(0, 0, S, S);
    ctx.globalCompositeOperation = 'lighter';
    draw();
    ctx.restore();
  }

  private smudgeDab(d: Dab): void {
    const s = this.s!;
    const layer = this.layer!;
    const S = Math.ceil(d.size) + 2;
    const rx = Math.round(d.x - S / 2);
    const ry = Math.round(d.y - S / 2);
    const pick = () => this.carrier!.ctx.drawImage(layer.surface.canvas, rx, ry, S, S, 0, 0, S, S);
    const mixColor = (rate: number) => {
      if (rate <= 0) return;
      const c = this.carrier!.ctx;
      StrokeRenderer.lerpTo(c, S, rate, () => {
        c.fillStyle = this.color;
        c.fillRect(0, 0, S, S);
      });
    };

    if (!this.carrier || this.carrier.canvas.width !== S) {
      const prev = this.carrier;
      this.carrier = createSurface(S, S);
      if (prev) {
        this.carrier.ctx.drawImage(prev.canvas, 0, 0, S, S);
      } else {
        pick();
        mixColor(s.colorMix);
        return; // le premier tampon ne fait que charger le pinceau
      }
    }
    this.blendIntoLayer(this.carrier, S, rx, ry, d, s.strength * d.alpha);
    StrokeRenderer.lerpTo(this.carrier.ctx, S, s.pickup, pick);
    mixColor(s.colorMix * 0.15);
  }

  /** Tampon de duplication : recopie la zone décalée (telle qu'elle était au début du trait). */
  private cloneDab(d: Dab): void {
    const s = this.s!;
    const off = this.cloneOffset;
    if (!off) return;
    const S = Math.ceil(d.size) + 2;
    const rx = Math.round(d.x - S / 2);
    const ry = Math.round(d.y - S / 2);
    const sx = rx + Math.round(off.x);
    const sy = ry + Math.round(off.y);
    // Source lue dans la photo de départ : le trait ne recopie pas ce qu'il vient de peindre
    this.ensureSnapshot({ x: sx, y: sy, w: S, h: S });
    const src = this.cloneTmp.get(S, S);
    src.ctx.drawImage(this.snapshot.canvas, sx, sy, S, S, 0, 0, S, S);
    this.blendIntoLayer(src, S, rx, ry, d, Math.min(1, s.opacity * d.alpha));
  }

  private blurDab(d: Dab): void {
    const s = this.s!;
    const layer = this.layer!;
    const S = Math.ceil(d.size) + 2;
    const rx = Math.round(d.x - S / 2);
    const ry = Math.round(d.y - S / 2);
    const k = Math.max(2, Math.round(S / 5));
    const small = this.smallTmp.get(k, k);
    small.ctx.imageSmoothingQuality = 'high';
    small.ctx.drawImage(layer.surface.canvas, rx, ry, S, S, 0, 0, k, k);
    const big = createBlurTarget(S);
    big.ctx.clearRect(0, 0, S, S);
    big.ctx.imageSmoothingQuality = 'high';
    big.ctx.drawImage(small.canvas, 0, 0, k, k, 0, 0, S, S);
    this.blendIntoLayer(big, S, rx, ry, d, s.strength * d.alpha);
  }
}

let blurTarget: Surface | null = null;

/** Copies d'un trait par symétrie (la première est le trait lui-même). */
export function symmetryCopies(sym: { x: boolean; y: boolean; radial?: number }): Copy[] {
  const n = Math.max(1, Math.min(32, Math.round(sym.radial ?? 1)));
  const out: Copy[] = [];
  for (let k = 0; k < n; k++) {
    const rot = (k * 2 * Math.PI) / n;
    out.push({ rot, mx: false, my: false });
    if (sym.x) out.push({ rot, mx: true, my: false });
    if (sym.y) out.push({ rot, mx: false, my: true });
    if (sym.x && sym.y) out.push({ rot, mx: true, my: true });
  }
  return out;
}

/** Disque (ou carré) de `n` pixels, sans anticrénelage, aligné sur la grille des pixels. */
const pixelRuns = new Map<number, [number, number][]>();
export function fillPixelTip(ctx: CanvasRenderingContext2D, x: number, y: number, n: number, square: boolean): void {
  const left = Math.round(x - n / 2);
  const top = Math.round(y - n / 2);
  if (square || n <= 2) {
    ctx.fillRect(left, top, n, n);
    return;
  }
  let runs = pixelRuns.get(n);
  if (!runs) {
    runs = [];
    const r = n / 2;
    for (let j = 0; j < n; j++) {
      const dy = j + 0.5 - r;
      const half = Math.sqrt(Math.max(0, r * r - dy * dy));
      const x0 = Math.round(r - half);
      runs.push([x0, Math.round(r + half) - x0]);
    }
    pixelRuns.set(n, runs);
  }
  for (let j = 0; j < runs.length; j++) if (runs[j][1] > 0) ctx.fillRect(left + runs[j][0], top + j, runs[j][1], 1);
}
function createBlurTarget(S: number): Surface {
  if (!blurTarget || blurTarget.canvas.width < S) blurTarget = createSurface(Math.max(S, 64), Math.max(S, 64));
  return blurTarget;
}
