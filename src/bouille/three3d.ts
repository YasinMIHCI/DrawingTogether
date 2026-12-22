import * as THREE from 'three';
import { FLAT_HEAD_BOX, PAINT_BOX, PAINT_SHEETS, type BouilleData, type PaintSheet } from './model';
import { toDataUrl, type Expression, type View } from './render';
import type { Pose } from './poses';
import { BODY_SHEET, BouilleV2, FLAT_BODY } from './v2';

/**
 * Bouille en 3D (three.js) : le personnage de v2.ts dans une scène, avec la caméra, le pinceau, les images fixes
 * et les planches d'animation. Repère : celui de v2.ts (unité = demi-largeur du crâne, la Bouille regarde vers +z).
 *
 * Peintures : 4 feuilles (visage, arrière de la tête, corps devant, dos), projetées de face / de dos par le shader
 * de v2.ts, et 4 calques plats (feuilles posées devant / derrière la tête et le corps).
 */

/** Pièces du corps (peintes avec les feuilles du corps) */
const BODY_PARTS = new Set(['torso', 'arm_L', 'arm_R', 'leg_L', 'leg_R']);

// ---------- Peintures ----------

export class PaintSheets {
  canvases = {} as Record<PaintSheet, HTMLCanvasElement>;
  private sources = {} as Record<PaintSheet, string | undefined>;
  constructor() {
    for (const [k, s] of Object.entries(PAINT_SHEETS) as [PaintSheet, (typeof PAINT_SHEETS)[PaintSheet]][]) {
      const c = document.createElement('canvas');
      c.width = s.w;
      c.height = s.h;
      this.canvases[k] = c;
    }
  }
  /** Charge les peintures de la Bouille (seulement celles qui ont changé). */
  async load(b: BouilleData): Promise<void> {
    for (const [k, s] of Object.entries(PAINT_SHEETS) as [PaintSheet, (typeof PAINT_SHEETS)[PaintSheet]][]) {
      const src = b[s.key as keyof BouilleData] as string | undefined;
      if (src === this.sources[k]) continue;
      this.sources[k] = src;
      const ctx = this.canvases[k].getContext('2d')!;
      ctx.clearRect(0, 0, s.w, s.h);
      if (!src) continue;
      const url = src.startsWith('data:') ? src : await toDataUrl(src).catch(() => '');
      if (!url) continue;
      const img = new Image();
      img.src = url;
      await img.decode().catch(() => {});
      ctx.drawImage(img, 0, 0, s.w, s.h);
    }
  }
  /** Contenu d'une feuille (data URL), ou undefined si elle est vide. */
  export(k: PaintSheet): string | undefined {
    const c = this.canvases[k];
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    for (let i = 3; i < d.length; i += 4) if (d[i]) return c.toDataURL('image/png');
    return undefined;
  }
  /** Retient qu'une feuille vient d'être exportée (évite de la recharger). */
  remember(k: PaintSheet, src: string | undefined) {
    this.sources[k] = src;
  }
}

export interface Brush {
  color: string | null; // null = gomme
  size: number;
  mirror: boolean;
}

export interface Options3D {
  view: View;
  expr: Expression;
}

export class Bouille3D {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  private seq = 0;
  private frame = 0;
  private view: View = 'bust';
  private ray = new THREE.Raycaster();
  sheets = new PaintSheets();
  /** Personnage (voir v2.ts) */
  private v2 = new BouilleV2(this.sheets.canvases);
  /** Rotation (radians) autour de l'axe vertical. */
  yaw = 0;
  /** Balancement automatique (désactivé pendant la peinture). */
  get idle() {
    return this.idleOn;
  }
  set idle(v: boolean) {
    if (v === this.idleOn) return;
    this.idleOn = v;
    this.frameCamera();
  }
  private idleOn = true;
  private shownYaw = 0;
  private t0 = performance.now();
  /** Navigation libre (surtout pour peindre) : zoom, inclinaison (tangage), déplacement de la vue */
  zoom = 1;
  pitch = 0;
  pan = new THREE.Vector2();
  private camBase = new THREE.Vector3();
  private lookBase = new THREE.Vector3();
  /** Revient à la vue de départ */
  resetView() {
    this.yaw = 0;
    this.zoom = 1;
    this.pitch = 0;
    this.pan.set(0, 0);
  }

  constructor(private canvas: HTMLCanvasElement, animate = true) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.scene.add(this.v2.root);
    if (!animate) return;
    const loop = () => {
      this.frame = requestAnimationFrame(loop);
      this.tick();
    };
    this.frame = requestAnimationFrame(loop);
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.frameCamera();
  }

  private frameCamera() {
    const full = this.view === 'full';
    const headOnly = this.view === 'head';
    const topY = Math.max(this.v2.top, this.v2.flatTop) + 0.06;
    const top = headOnly ? Math.min(topY, 2.2) : topY;
    const bottom = full ? this.v2.ground - 0.05 : headOnly ? this.v2.chin - 0.1 : -1.75;
    const h = top - bottom;
    const mid = (top + bottom) / 2;
    const fov = (this.camera.fov * Math.PI) / 180;
    const fitH = h / 2 / Math.tan(fov / 2);
    // Largeur : celle du corps, ou plus si la coiffure déborde (couettes, cheveux bouffants)
    const w = Math.max(full ? 3.2 : headOnly ? 2.6 : 2.7, this.v2.half * 2 + 0.3);
    const fitW = w / 2 / Math.tan(fov / 2) / this.camera.aspect;
    const d = Math.max(fitH, fitW) * 1.06 + 1;
    this.camera.position.set(0, mid + (headOnly ? 0.1 : 0.35), d);
    this.camera.lookAt(0, mid, 0);
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
    this.camBase.copy(this.camera.position);
    this.lookBase.set(0, mid, 0);
  }

  /** Applique zoom et déplacement à la caméra de base (vue interactive seulement). */
  private applyNav() {
    this.camera.zoom = this.zoom;
    this.camera.position.set(this.camBase.x + this.pan.x, this.camBase.y + this.pan.y, this.camBase.z);
    this.camera.lookAt(this.lookBase.x + this.pan.x, this.lookBase.y + this.pan.y, 0);
    this.camera.updateProjectionMatrix();
  }

  /** Rendu d'une image : le contour garde la même épaisseur à l'écran quelle que soit la taille. */
  private draw(cam: THREE.Camera = this.camera) {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    this.v2.setOutline(size.x, size.y);
    this.v2.castShadows(this.renderer, this.scene, cam);
    this.renderer.render(this.scene, cam);
  }

  /** Change la Bouille affichée ; les pièces et les peintures se chargent en parallèle. */
  async set(b: BouilleData, opt: Options3D, keepSheets = false): Promise<void> {
    const seq = ++this.seq;
    this.view = opt.view;
    await Promise.all([keepSheets ? null : this.sheets.load(b), this.v2.set(b, opt.expr)]);
    if (seq !== this.seq) return;
    this.v2.refreshPaint();
    this.frameCamera();
  }

  // ---------- Peinture directement sur le modèle ----------

  /** Point du modèle sous le doigt → feuille et pixel (même projection que l'affichage : voir v2.ts). */
  private hit(clientX: number, clientY: number): { sheet: PaintSheet; x: number; y: number } | null {
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.camera);
    const h = this.ray.intersectObjects(this.v2.targets(), false)[0];
    if (!h || h.faceIndex == null) return null;
    const p = this.v2.restPoint(h);
    if (!p) return null;
    const name = h.object.name;
    if (name === 'head' || name === 'ears' || name === 'nose') {
      const sheet: PaintSheet = name === 'head' && p.z < -0.05 ? 'head' : 'face';
      const xs = sheet === 'head' ? 100 - p.x * 62 : 100 + p.x * 62;
      const ys = 100 - p.y * 74;
      const s = PAINT_SHEETS[sheet];
      return { sheet, x: ((xs - PAINT_BOX.x) / PAINT_BOX.s) * s.w, y: ((ys - PAINT_BOX.y) / PAINT_BOX.s) * s.h };
    }
    // Cheveux, barbe, moustache, lunettes : on ne les peint pas
    if (!BODY_PARTS.has(name)) return null;
    const back = (h.face?.normal.z ?? 1) < 0;
    const sheet: PaintSheet = back ? 'back' : 'body';
    const ox = p.x * 1.244;
    const oz = (p.y + 0.86) * 1.244;
    const s = PAINT_SHEETS[sheet];
    return { sheet, x: (((back ? -ox : ox) + 1) / 2) * s.w, y: (1 - (oz + 3.15) / 3.25) * s.h };
  }

  private last: { sheet: PaintSheet; x: number; y: number } | null = null;

  private dab(sheet: PaintSheet, x: number, y: number, brush: Brush) {
    const s = PAINT_SHEETS[sheet];
    const ctx = this.sheets.canvases[sheet].getContext('2d')!;
    const put = (px: number) => {
      const x0 = Math.round(px - brush.size / 2);
      const y0 = Math.round(y - brush.size / 2);
      if (brush.color) {
        ctx.fillStyle = brush.color;
        ctx.fillRect(x0, y0, brush.size, brush.size);
      } else ctx.clearRect(x0, y0, brush.size, brush.size);
    };
    put(x);
    if (brush.mirror) put(s.w - x);
  }

  /** Peint au point touché ; renvoie la feuille modifiée (ou null si on a touché le vide). */
  paint(clientX: number, clientY: number, brush: Brush, start: boolean): PaintSheet | null {
    const p = this.hit(clientX, clientY);
    if (!p) {
      this.last = null;
      return null;
    }
    const prev = !start && this.last && this.last.sheet === p.sheet ? this.last : null;
    const steps = prev ? Math.max(1, Math.ceil(Math.hypot(p.x - prev.x, p.y - prev.y))) : 1;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      this.dab(p.sheet, prev ? prev.x + (p.x - prev.x) * t : p.x, prev ? prev.y + (p.y - prev.y) * t : p.y, brush);
    }
    this.last = p;
    this.v2.refreshPaint();
    return p.sheet;
  }
  endStroke() {
    this.last = null;
  }
  /** Redessine après une modification des feuilles (annuler, feuille 2D…). */
  refreshPaint() {
    this.v2.refreshPaint();
  }

  /** Image de la Bouille cadrée comme une feuille (fond du dessin 2D) : peinture du corps ou calques. */
  guide(sheet: 'body' | 'back' | 'flatFace' | 'flatHead' | 'flatBody' | 'flatBack'): string {
    const s = PAINT_SHEETS[sheet];
    const back = sheet === 'back' || sheet === 'flatHead' || sheet === 'flatBack';
    // Cadres : ceux où v2.ts pose chaque feuille (vue de face, ou de dos : la caméra inverse x)
    let cam: THREE.OrthographicCamera;
    if (sheet === 'flatFace' || sheet === 'flatHead') {
      const f = FLAT_HEAD_BOX;
      cam = new THREE.OrthographicCamera(-f.s / 2 / 62, f.s / 2 / 62, (100 - f.y) / 74, (100 - f.y - f.s) / 74, 0.1, 20);
    } else if (sheet === 'flatBody' || sheet === 'flatBack') {
      const f = FLAT_BODY;
      cam = new THREE.OrthographicCamera(-f.w / 2, f.w / 2, f.top, f.top - f.h, 0.1, 20);
    } else {
      const f = BODY_SHEET;
      cam = new THREE.OrthographicCamera(-f.x, f.x, f.top, f.bottom, 0.1, 20);
    }
    cam.position.set(0, 0, back ? -8 : 8);
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    const root = this.v2.root;
    const saved = {
      rot: root.rotation.clone(), y: root.position.y, size: this.renderer.getSize(new THREE.Vector2()), pr: this.renderer.getPixelRatio(),
      clear: this.renderer.getClearColor(new THREE.Color()), alpha: this.renderer.getClearAlpha(),
    };
    root.rotation.set(0, 0, 0);
    root.position.y = 0;
    // Les feuilles sont calées sur le corps d'origine : Grandeur et Carrure neutres le temps du rendu
    const shape = { ...this.v2.shape };
    this.v2.bodyShape(0, 0);
    this.v2.showFlats(false);
    // Corps : sans la tête, qui cacherait le haut de la feuille
    if (sheet === 'body' || sheet === 'back') this.v2.showHead(false);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(s.w * 3, s.h * 3, false);
    this.renderer.setClearColor(0x000000, 0);
    this.draw(cam);
    const url = this.canvas.toDataURL('image/png');
    this.v2.showHead(true);
    this.v2.showFlats(true);
    this.v2.bodyShape(shape.h, shape.w);
    root.rotation.copy(saved.rot);
    root.position.y = saved.y;
    this.renderer.setClearColor(saved.clear, saved.alpha);
    this.renderer.setPixelRatio(saved.pr);
    this.renderer.setSize(saved.size.x, saved.size.y, false);
    return url;
  }

  private tick() {
    this.shownYaw += (this.yaw - this.shownYaw) * 0.2;
    const t = (performance.now() - this.t0) / 1000;
    const sway = this.idle ? 1 : 0;
    const root = this.v2.root;
    root.rotation.y = this.shownYaw + Math.sin(t * 0.8) * 0.04 * sway;
    root.position.y = Math.sin(t * 1.6) * 0.015 * sway;
    root.rotation.x = this.pitch;
    this.applyNav();
    this.draw();
  }

  /** Image fixe (PNG en data URL) de la Bouille : vue, expression, rotation, taille en pixels. */
  async still(b: BouilleData, opt: Options3D & { yaw?: number; w: number; h: number; background?: string | null }): Promise<string> {
    await this.set(b, { view: opt.view, expr: opt.expr });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(opt.w, opt.h, false);
    this.camera.aspect = opt.w / opt.h;
    this.frameCamera();
    this.v2.root.rotation.set(0, opt.yaw ?? 0, 0);
    this.v2.root.position.y = 0;
    this.renderer.setClearColor(opt.background ?? 0x000000, opt.background ? 1 : 0);
    this.draw();
    return this.canvas.toDataURL('image/png');
  }

  /** Applique une pose (voir poses.ts) ; sans argument, revient à la pose de base. */
  private applyPose(p: Pose | null, yaw: number) {
    this.v2.root.rotation.set(0, yaw + (p?.rotY ?? 0), 0);
    this.v2.root.position.y = p?.y ?? 0;
    this.v2.pose(p);
  }

  /**
   * Planche d'animation (data URL) : une ligne par rotation, `frames` images par ligne (t = f / frames).
   * Rendue une seule fois puis jouée en CSS : rien à calculer pendant que les Bouilles bougent.
   * `above` : hauteur en plus au-dessus du cadre habituel (fraction de h), pour les sauts et les bras levés ;
   * le cadre habituel reste en bas de chaque image, à l'identique de l'image fixe.
   */
  async animSheet(
    b: BouilleData,
    opt: { expr: Expression; yaws: number[]; frames: number; w: number; h: number; above?: number; pose: (t: number, yaw: number) => Pose },
  ): Promise<string> {
    await this.set(b, { view: 'full', expr: opt.expr });
    const { w, h, frames, yaws } = opt;
    const extra = Math.round(h * (opt.above ?? 0));
    const fh = h + extra;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, fh, false);
    this.camera.aspect = w / h;
    this.frameCamera();
    if (extra) this.camera.setViewOffset(w, h, 0, -extra, w, fh);
    this.renderer.setClearColor(0x000000, 0);
    const out = document.createElement('canvas');
    out.width = w * frames;
    out.height = fh * yaws.length;
    const ctx = out.getContext('2d')!;
    try {
      yaws.forEach((yaw, row) => {
        for (let f = 0; f < frames; f++) {
          this.applyPose(opt.pose(f / frames, yaw), yaw);
          this.draw();
          ctx.drawImage(this.canvas, f * w, row * fh, w, fh);
        }
      });
    } finally {
      this.applyPose(null, 0);
      this.camera.clearViewOffset();
    }
    return out.toDataURL('image/webp');
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.v2.dispose();
    this.renderer.dispose();
  }
}

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}
